import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { dbUsers, dbUserSessions } from "@/db/migrations/schema";
import {
  buildMicrosoftAuthorizeUrl,
  clearCurrentSession,
  computeInitials,
  createSessionForUser,
  ensureAuthSchema,
  exchangeMicrosoftCode,
  getDefaultRouteForRole,
  getEntraConfig,
  getServerSessionUser,
  type AuthenticatedUser,
} from "@/server/entra-auth";
import type { RoleId } from "@/lib/role";

export type { AuthenticatedUser };

export interface AuthStatusResponse {
  ssoConfigured: boolean;
  authMode: "entra_id" | "local_dev";
  provider: string | null;
  user: AuthenticatedUser | null;
  passwordResetUrl: string;
  redirectUri: string;
  allowedDomains: string[];
}

export interface ErpUserRecord extends AuthenticatedUser {
  createdAt: string;
  updatedAt: string;
}

const VALID_ROLE_ENUM = z.enum([
  "director",
  "steel",
  "flanges",
  "internals",
  "conversion",
  "awarding",
  "financial",
]);

function mapErpUserRecord(row: typeof dbUsers.$inferSelect): ErpUserRecord {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    roleId: row.roleId as RoleId,
    roleTitle: row.roleTitle,
    department: row.department,
    initials: row.initials,
    isLead: row.isLead,
    isVp: row.isVp,
    isAdmin: row.isAdmin,
    isActive: row.isActive,
    azureOid: row.azureOid ?? null,
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const getAuthStatus = createServerFn({ method: "GET" }).handler(async (): Promise<AuthStatusResponse> => {
  await ensureAuthSchema();
  const cfg = getEntraConfig();
  const session = await getServerSessionUser();
  return {
    ssoConfigured: cfg.isConfigured || session.provider === "azure_easy_auth",
    authMode: session.authMode,
    provider: session.provider,
    user: session.user,
    passwordResetUrl: cfg.passwordResetUrl,
    redirectUri: cfg.redirectUri,
    allowedDomains: cfg.allowedDomains,
  };
});

const startLoginSchema = z.object({
  redirectTo: z.string().optional(),
});

export const startMicrosoftLogin = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof startLoginSchema>) => startLoginSchema.parse(d))
  .handler(async ({ data }): Promise<{ authorizeUrl: string }> => {
    const authorizeUrl = await buildMicrosoftAuthorizeUrl(data.redirectTo);
    return { authorizeUrl };
  });

const callbackSchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
});

export const completeMicrosoftCallback = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof callbackSchema>) => callbackSchema.parse(d))
  .handler(async ({ data }): Promise<{ user: AuthenticatedUser; redirectTo: string }> => {
    return exchangeMicrosoftCode(data.code, data.state);
  });

const devSignInSchema = z.object({
  email: z.string().email(),
});

export const devSignInByEmail = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof devSignInSchema>) => devSignInSchema.parse(d))
  .handler(async ({ data }): Promise<{ user: AuthenticatedUser; redirectTo: string }> => {
    await ensureAuthSchema();
    const cfg = getEntraConfig();
    if (cfg.isConfigured) {
      throw new Error("Local dev sign-in is disabled when Microsoft Entra ID SSO is enabled.");
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    const rows = await db
      .select()
      .from(dbUsers)
      .where(eq(dbUsers.email, normalizedEmail))
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw new Error(`No user registered with email ${normalizedEmail}.`);
    }
    if (!row.isActive) {
      throw new Error(`Account ${normalizedEmail} is deactivated.`);
    }

    await createSessionForUser(row.id, "local_dev");

    const user: AuthenticatedUser = {
      id: row.id,
      email: row.email,
      name: row.name,
      roleId: row.roleId as RoleId,
      roleTitle: row.roleTitle,
      department: row.department,
      initials: row.initials,
      isLead: row.isLead,
      isVp: row.isVp,
      isAdmin: row.isAdmin,
      isActive: row.isActive,
      azureOid: row.azureOid ?? null,
      lastLoginAt: new Date().toISOString(),
    };

    return { user, redirectTo: getDefaultRouteForRole(user.roleId) };
  });

export const logoutSession = createServerFn({ method: "POST" }).handler(
  async (): Promise<{ success: boolean; microsoftLogoutUrl: string | null }> => {
    const cfg = getEntraConfig();
    await clearCurrentSession();
    const postLogoutRedirect = cfg.redirectUri.replace(/\/auth\/callback$/, "/login");
    const microsoftLogoutUrl = cfg.isConfigured
      ? `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/logout?post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirect)}`
      : null;
    return { success: true, microsoftLogoutUrl };
  }
);

async function requireAdminIfSsoConfigured(): Promise<void> {
  const session = await getServerSessionUser();
  if (!session.ssoConfigured) return;
  if (!session.user) {
    throw new Error("Authentication required.");
  }
  if (!session.user.isAdmin && session.user.roleId !== "director") {
    throw new Error("Only ERP Administrators can manage users and roles.");
  }
}

export const listErpUsers = createServerFn({ method: "GET" }).handler(async (): Promise<ErpUserRecord[]> => {
  await ensureAuthSchema();
  const rows = await db.select().from(dbUsers).orderBy(asc(dbUsers.name));
  return rows.map(mapErpUserRecord);
});

const upsertUserSchema = z.object({
  id: z.string().optional(),
  email: z.string().trim().email("Enter a valid corporate email address."),
  name: z.string().trim().min(2, "Full name is required."),
  roleId: VALID_ROLE_ENUM,
  roleTitle: z.string().trim().min(2, "Role title is required."),
  department: z.string().trim().min(2, "Department is required."),
  isLead: z.boolean().default(false),
  isVp: z.boolean().default(false),
  isAdmin: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export type UpsertErpUserInput = z.infer<typeof upsertUserSchema>;

export const upsertErpUser = createServerFn({ method: "POST" })
  .inputValidator((d: UpsertErpUserInput) => upsertUserSchema.parse(d))
  .handler(async ({ data }): Promise<ErpUserRecord> => {
    await ensureAuthSchema();
    await requireAdminIfSsoConfigured();

    const now = new Date().toISOString();
    const normalizedEmail = data.email.trim().toLowerCase();
    const initials = computeInitials(data.name);

    if (data.id) {
      const existingById = await db
        .select()
        .from(dbUsers)
        .where(eq(dbUsers.id, data.id))
        .limit(1);

      if (existingById.length > 0) {
        const emailOwner = await db
          .select()
          .from(dbUsers)
          .where(eq(dbUsers.email, normalizedEmail))
          .limit(1);

        if (emailOwner[0] && emailOwner[0].id !== data.id) {
          throw new Error(`Email ${normalizedEmail} is already assigned to another user.`);
        }

        const emailChanged = existingById[0].email !== normalizedEmail;

        await db
          .update(dbUsers)
          .set({
            email: normalizedEmail,
            name: data.name,
            roleId: data.roleId,
            roleTitle: data.roleTitle,
            department: data.department,
            initials,
            isLead: data.isLead,
            isVp: data.isVp,
            isAdmin: data.isAdmin,
            isActive: data.isActive,
            azureOid: emailChanged ? null : existingById[0].azureOid,
            updatedAt: now,
          })
          .where(eq(dbUsers.id, data.id));

        if (!data.isActive) {
          await db.delete(dbUserSessions).where(eq(dbUserSessions.userId, data.id));
        }

        const updated = await db.select().from(dbUsers).where(eq(dbUsers.id, data.id)).limit(1);
        return mapErpUserRecord(updated[0]);
      }
    }

    const duplicate = await db
      .select()
      .from(dbUsers)
      .where(eq(dbUsers.email, normalizedEmail))
      .limit(1);

    if (duplicate.length > 0) {
      throw new Error(`A user with email ${normalizedEmail} already exists.`);
    }

    const newId =
      data.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 36) +
      "-" +
      crypto.randomBytes(3).toString("hex");

    await db.insert(dbUsers).values({
      id: newId,
      email: normalizedEmail,
      name: data.name,
      roleId: data.roleId,
      roleTitle: data.roleTitle,
      department: data.department,
      initials,
      isLead: data.isLead,
      isVp: data.isVp,
      isAdmin: data.isAdmin,
      isActive: data.isActive,
      azureOid: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const created = await db.select().from(dbUsers).where(eq(dbUsers.id, newId)).limit(1);
    return mapErpUserRecord(created[0]);
  });

const toggleActiveSchema = z.object({
  userId: z.string().min(1),
  isActive: z.boolean(),
});

export const toggleErpUserActive = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof toggleActiveSchema>) => toggleActiveSchema.parse(d))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    await ensureAuthSchema();
    await requireAdminIfSsoConfigured();

    const now = new Date().toISOString();
    await db
      .update(dbUsers)
      .set({ isActive: data.isActive, updatedAt: now })
      .where(eq(dbUsers.id, data.userId));

    if (!data.isActive) {
      await db.delete(dbUserSessions).where(eq(dbUserSessions.userId, data.userId));
    }

    return { success: true };
  });

const revokeSessionsSchema = z.object({
  userId: z.string().min(1),
});

export const revokeUserSessions = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof revokeSessionsSchema>) => revokeSessionsSchema.parse(d))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    await ensureAuthSchema();
    await requireAdminIfSsoConfigured();

    await db.delete(dbUserSessions).where(eq(dbUserSessions.userId, data.userId));
    return { success: true };
  });
