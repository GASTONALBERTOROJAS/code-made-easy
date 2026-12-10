import crypto from "node:crypto";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import {
  deleteCookie,
  getCookie,
  getRequestHeader,
  getRequestHost,
  getRequestIP,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";
import { db } from "@/db";
import { dbAuthOauthStates, dbUsers, dbUserSessions } from "@/db/migrations/schema";
import type { RoleId } from "@/lib/role";

export const SESSION_COOKIE_NAME = "vega_session";
export const MICROSOFT_PASSWORD_RESET_URL = "https://passwordreset.microsoftonline.com/";

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  roleId: RoleId;
  roleTitle: string;
  department: string;
  initials: string;
  isLead: boolean;
  isVp: boolean;
  isAdmin: boolean;
  isActive: boolean;
  azureOid: string | null;
  lastLoginAt: string | null;
}

export interface EntraConfigStatus {
  isConfigured: boolean;
  tenantId: string;
  clientId: string;
  redirectUri: string;
  allowedDomains: string[];
  passwordResetUrl: string;
}

export interface ServerSessionContext {
  user: AuthenticatedUser | null;
  ssoConfigured: boolean;
  authMode: "entra_id" | "local_dev";
  provider: string | null;
}

const VALID_ROLES = new Set<RoleId>([
  "director",
  "steel",
  "flanges",
  "internals",
  "conversion",
  "awarding",
  "financial",
]);

function normalizeRoleId(value: string): RoleId {
  return VALID_ROLES.has(value as RoleId) ? (value as RoleId) : "conversion";
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function sha256Base64Url(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("base64url");
}

export function computeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "NX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getDefaultRouteForRole(roleId: RoleId): string {
  switch (roleId) {
    case "director":
      return "/dashboard";
    case "steel":
      return "/steel";
    case "flanges":
      return "/flanges";
    case "internals":
      return "/internals";
    case "conversion":
      return "/conversion";
    case "awarding":
      return "/awarding";
    case "financial":
      return "/financial";
  }
}

export function resolveRequestOrigin(): string {
  const configuredAppUrl = process.env.APP_URL?.trim();
  if (configuredAppUrl) {
    return configuredAppUrl.replace(/\/+$/, "");
  }
  try {
    const protoHeader = getRequestHeader("x-forwarded-proto");
    const proto = (protoHeader?.split(",")[0]?.trim() || getRequestProtocol() || "http").replace(/:$/, "");
    const hostHeader = getRequestHeader("x-forwarded-host") || getRequestHeader("host") || getRequestHost();
    if (hostHeader) {
      return `${proto}://${hostHeader.split(",")[0].trim()}`;
    }
  } catch {
    // Outside request lifecycle fallback
  }
  const port = process.env.PORT || "8080";
  return `http://localhost:${port}`;
}

export function getEntraConfig(): EntraConfigStatus {
  const tenantId = (process.env.AZURE_AD_TENANT_ID || "").trim();
  const clientId = (process.env.AZURE_AD_CLIENT_ID || "").trim();
  const clientSecret = (process.env.AZURE_AD_CLIENT_SECRET || "").trim();
  const redirectUri =
    (process.env.AZURE_AD_REDIRECT_URI || "").trim() || `${resolveRequestOrigin()}/auth/callback`;
  const allowedDomains = (process.env.AZURE_AD_ALLOWED_DOMAINS || "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);

  return {
    isConfigured: Boolean(tenantId && clientId && clientSecret),
    tenantId,
    clientId,
    redirectUri,
    allowedDomains,
    passwordResetUrl: MICROSOFT_PASSWORD_RESET_URL,
  };
}

interface SeedUserDef {
  id: string;
  email: string;
  name: string;
  roleId: RoleId;
  roleTitle: string;
  department: string;
  initials: string;
  isLead: boolean;
  isVp: boolean;
  isAdmin: boolean;
}

const INITIAL_CORPORATE_USERS: SeedUserDef[] = [
  {
    id: "roberto-de-castro-awarding",
    email: "rdecastro@nordex-online.com",
    name: "Roberto De Castro",
    roleId: "director",
    roleTitle: "Vice President, Steel Towers",
    department: "Executive Procurement Board",
    initials: "RC",
    isLead: true,
    isVp: true,
    isAdmin: true,
  },
  {
    id: "oriol-arana",
    email: "oarana@nordex-online.com",
    name: "Oriol Arana",
    roleId: "conversion",
    roleTitle: "Tower Conversion Lead",
    department: "Tower Conversion & Fabrication",
    initials: "OA",
    isLead: true,
    isVp: false,
    isAdmin: true,
  },
  {
    id: "alisherov-mahmudjon",
    email: "malisherov@nordex-online.com",
    name: "Alisherov Mahmudjon",
    roleId: "conversion",
    roleTitle: "Conversion Sourcing Specialist",
    department: "Tower Conversion & Fabrication",
    initials: "AM",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "khor-ai-ling",
    email: "akhor@nordex-online.com",
    name: "Khor Ai Ling",
    roleId: "conversion",
    roleTitle: "Tower Conversion Procurement Specialist",
    department: "Tower Conversion & Fabrication",
    initials: "KL",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "torunergil-kuscan-betuel",
    email: "btorunergil@nordex-online.com",
    name: "Torunergil Kuscan Betuel",
    roleId: "conversion",
    roleTitle: "Tower Conversion Commodity Manager",
    department: "Tower Conversion & Fabrication",
    initials: "TB",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "kim-yeha",
    email: "ykim@nordex-online.com",
    name: "Kim Yeha",
    roleId: "conversion",
    roleTitle: "Tower Conversion Procurement Engineer",
    department: "Tower Conversion & Fabrication",
    initials: "KY",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "pasquin-rosillo-pablo",
    email: "ppasquin@nordex-online.com",
    name: "Pasquin Rosillo Pablo",
    roleId: "steel",
    roleTitle: "Global Commodity Lead, Steel Plates",
    department: "Raw Materials Procurement",
    initials: "PP",
    isLead: true,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "zhao-yaru",
    email: "yzhao@nordex-online.com",
    name: "Zhao Yaru",
    roleId: "flanges",
    roleTitle: "Flanges & Door Frames Lead",
    department: "Forgings & Door Frames",
    initials: "ZY",
    isLead: true,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "zhang-xueting",
    email: "xzhang@nordex-online.com",
    name: "Zhang Xueting",
    roleId: "flanges",
    roleTitle: "Flanges Sourcing Specialist",
    department: "Forgings & Door Frames",
    initials: "ZX",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "jonas-woehl",
    email: "jwoehl@nordex-online.com",
    name: "Jonas Woehl",
    roleId: "internals",
    roleTitle: "Tower Internals Lead",
    department: "Internal Systems & Tower Kits",
    initials: "JW",
    isLead: true,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "ogunleye-azeez",
    email: "aogunleye@nordex-online.com",
    name: "Ogunleye Azeez",
    roleId: "internals",
    roleTitle: "Internals Procurement Specialist",
    department: "Internal Systems & Tower Kits",
    initials: "OA",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "qian-xun",
    email: "xqian@nordex-online.com",
    name: "Qian Xun",
    roleId: "internals",
    roleTitle: "Internals Technical Buyer",
    department: "Internal Systems & Tower Kits",
    initials: "QX",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "petersen-henning",
    email: "hpetersen@nordex-online.com",
    name: "Petersen Henning",
    roleId: "internals",
    roleTitle: "Internals Sourcing Manager",
    department: "Internal Systems & Tower Kits",
    initials: "HP",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "a-raveendran",
    email: "araveendran@nordex-online.com",
    name: "A. Raveendran",
    roleId: "internals",
    roleTitle: "Internals Procurement Specialist",
    department: "Internal Systems & Tower Kits",
    initials: "AR",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "senosiain-rodriguez-beatriz",
    email: "bsenosiain@nordex-online.com",
    name: "Senosiain Rodriguez Beatriz",
    roleId: "financial",
    roleTitle: "Head of Project Finance & CapEx",
    department: "Financial Controlling & CapEx",
    initials: "BS",
    isLead: true,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "vishnu-sunderdas",
    email: "vsunderdas@nordex-online.com",
    name: "Vishnu Sunderdas",
    roleId: "director",
    roleTitle: "Project Manager",
    department: "Tower Project Management",
    initials: "VS",
    isLead: true,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "r-yap-cotas",
    email: "ryapcotas@nordex-online.com",
    name: "R. Yap Cotas",
    roleId: "financial",
    roleTitle: "CBAM Analyst",
    department: "Financial Controlling & CBAM",
    initials: "RY",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
  {
    id: "m-ansoain",
    email: "mansoain@nordex-online.com",
    name: "M. Ansoain",
    roleId: "financial",
    roleTitle: "CBAM Analyst",
    department: "Financial Controlling & CBAM",
    initials: "MA",
    isLead: false,
    isVp: false,
    isAdmin: false,
  },
];

let authSchemaEnsured = false;

export async function ensureAuthSchema(): Promise<void> {
  if (authSchemaEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_users" (
        "id" text PRIMARY KEY,
        "email" text NOT NULL UNIQUE,
        "name" text NOT NULL,
        "role_id" text NOT NULL,
        "role_title" text NOT NULL,
        "department" text NOT NULL,
        "initials" text NOT NULL,
        "is_lead" boolean NOT NULL DEFAULT false,
        "is_vp" boolean NOT NULL DEFAULT false,
        "is_admin" boolean NOT NULL DEFAULT false,
        "is_active" boolean NOT NULL DEFAULT true,
        "azure_oid" text,
        "last_login_at" text,
        "created_at" text NOT NULL,
        "updated_at" text NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_user_sessions" (
        "id" text PRIMARY KEY,
        "user_id" text NOT NULL,
        "token_hash" text NOT NULL UNIQUE,
        "auth_provider" text NOT NULL DEFAULT 'entra_id',
        "expires_at" text NOT NULL,
        "ip_address" text,
        "user_agent" text,
        "created_at" text NOT NULL
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_auth_oauth_states" (
        "state" text PRIMARY KEY,
        "code_verifier" text NOT NULL,
        "redirect_to" text NOT NULL DEFAULT '/dashboard',
        "expires_at" text NOT NULL,
        "created_at" text NOT NULL
      )
    `);

    const existingCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dbUsers);

    if ((existingCount[0]?.count ?? 0) === 0) {
      const now = new Date().toISOString();
      for (const u of INITIAL_CORPORATE_USERS) {
        await db
          .insert(dbUsers)
          .values({
            ...u,
            email: u.email.toLowerCase(),
            isActive: true,
            azureOid: null,
            lastLoginAt: null,
            createdAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    }

    authSchemaEnsured = true;
  } catch (err: unknown) {
    console.warn("[auth] ensureAuthSchema failed:", err instanceof Error ? err.message : String(err));
  }
}

function mapUserRow(row: typeof dbUsers.$inferSelect): AuthenticatedUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    roleId: normalizeRoleId(row.roleId),
    roleTitle: row.roleTitle,
    department: row.department,
    initials: row.initials,
    isLead: row.isLead,
    isVp: row.isVp,
    isAdmin: row.isAdmin,
    isActive: row.isActive,
    azureOid: row.azureOid ?? null,
    lastLoginAt: row.lastLoginAt ?? null,
  };
}

function getSessionTtlHours(): number {
  const parsed = Number(process.env.AUTH_SESSION_TTL_HOURS || "12");
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 168 ? parsed : 12;
}

function isSecureRequest(): boolean {
  try {
    const protoHeader = getRequestHeader("x-forwarded-proto");
    const proto = (protoHeader?.split(",")[0]?.trim() || getRequestProtocol() || "http").toLowerCase();
    return proto === "https" || process.env.NODE_ENV === "production";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export async function createSessionForUser(
  userId: string,
  authProvider: "entra_id" | "azure_easy_auth" | "local_dev"
): Promise<void> {
  await ensureAuthSchema();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const ttlHours = getSessionTtlHours();
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000);

  let ipAddress: string | null = null;
  let userAgent: string | null = null;
  try {
    ipAddress = getRequestIP({ xForwardedFor: true }) || null;
    userAgent = getRequestHeader("user-agent") || null;
  } catch {
    // Ignore when header unavailable
  }

  await db.insert(dbUserSessions).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash,
    authProvider,
    expiresAt: expiresAt.toISOString(),
    ipAddress,
    userAgent,
    createdAt: now.toISOString(),
  });

  await db
    .update(dbUsers)
    .set({ lastLoginAt: now.toISOString(), updatedAt: now.toISOString() })
    .where(eq(dbUsers.id, userId));

  setCookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(),
    path: "/",
    maxAge: ttlHours * 60 * 60,
  });
}

export async function clearCurrentSession(): Promise<void> {
  await ensureAuthSchema();
  try {
    const rawToken = getCookie(SESSION_COOKIE_NAME);
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      await db.delete(dbUserSessions).where(eq(dbUserSessions.tokenHash, tokenHash));
    }
  } catch {
    // Ignore cookie read failures
  }
  try {
    deleteCookie(SESSION_COOKIE_NAME, { path: "/" });
  } catch {
    // Ignore
  }
}

async function resolveEasyAuthUser(): Promise<AuthenticatedUser | null> {
  try {
    const principalName = getRequestHeader("x-ms-client-principal-name")?.trim().toLowerCase();
    const principalId = getRequestHeader("x-ms-client-principal-id")?.trim() || null;
    if (!principalName || !principalName.includes("@")) return null;

    const rows = await db
      .select()
      .from(dbUsers)
      .where(and(eq(dbUsers.email, principalName), eq(dbUsers.isActive, true)))
      .limit(1);

    const userRow = rows[0];
    if (!userRow) return null;

    if (principalId && !userRow.azureOid) {
      await db
        .update(dbUsers)
        .set({ azureOid: principalId, lastLoginAt: new Date().toISOString() })
        .where(eq(dbUsers.id, userRow.id));
    }

    return mapUserRow(userRow);
  } catch {
    return null;
  }
}

export async function getServerSessionUser(): Promise<ServerSessionContext> {
  await ensureAuthSchema();
  const cfg = getEntraConfig();
  const authMode: "entra_id" | "local_dev" = cfg.isConfigured ? "entra_id" : "local_dev";

  try {
    const rawToken = getCookie(SESSION_COOKIE_NAME);
    if (rawToken) {
      const tokenHash = sha256Hex(rawToken);
      const nowIso = new Date().toISOString();

      const sessionRows = await db
        .select()
        .from(dbUserSessions)
        .where(and(eq(dbUserSessions.tokenHash, tokenHash), gt(dbUserSessions.expiresAt, nowIso)))
        .limit(1);

      const session = sessionRows[0];
      if (session) {
        const userRows = await db
          .select()
          .from(dbUsers)
          .where(and(eq(dbUsers.id, session.userId), eq(dbUsers.isActive, true)))
          .limit(1);

        if (userRows[0]) {
          return {
            user: mapUserRow(userRows[0]),
            ssoConfigured: cfg.isConfigured,
            authMode,
            provider: session.authProvider,
          };
        }
      }
    }
  } catch {
    // Ignore cookie read outside request context
  }

  // Fallback: Azure App Service Built-in Easy Auth header (if IT enables Easy Auth)
  const easyAuthUser = await resolveEasyAuthUser();
  if (easyAuthUser) {
    return {
      user: easyAuthUser,
      ssoConfigured: true,
      authMode: "entra_id",
      provider: "azure_easy_auth",
    };
  }

  return {
    user: null,
    ssoConfigured: cfg.isConfigured,
    authMode,
    provider: null,
  };
}

export async function buildMicrosoftAuthorizeUrl(redirectTo?: string): Promise<string> {
  await ensureAuthSchema();
  const cfg = getEntraConfig();
  if (!cfg.isConfigured) {
    throw new Error(
      "Microsoft Entra ID is not configured yet. Set AZURE_AD_TENANT_ID, AZURE_AD_CLIENT_ID, and AZURE_AD_CLIENT_SECRET in your environment."
    );
  }

  // Opportunistic cleanup of expired states
  const nowIso = new Date().toISOString();
  await db.delete(dbAuthOauthStates).where(lt(dbAuthOauthStates.expiresAt, nowIso)).catch(() => {});

  const state = crypto.randomBytes(24).toString("base64url");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = sha256Base64Url(codeVerifier);
  const safeRedirect = redirectTo && redirectTo.startsWith("/") && !redirectTo.startsWith("//")
    ? redirectTo
    : "/dashboard";
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  await db.insert(dbAuthOauthStates).values({
    state,
    codeVerifier,
    redirectTo: safeRedirect,
    expiresAt,
    createdAt: nowIso,
  });

  const params = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: "code",
    redirect_uri: cfg.redirectUri,
    response_mode: "query",
    scope: "openid profile email User.Read",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  return `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/authorize?${params.toString()}`;
}

interface EntraTokenResponse {
  access_token?: string;
  id_token?: string;
  error?: string;
  error_description?: string;
}

interface EntraIdClaims {
  oid?: string;
  sub?: string;
  email?: string;
  preferred_username?: string;
  upn?: string;
  name?: string;
  tid?: string;
}

function decodeJwtPayload(jwtToken: string): EntraIdClaims {
  const parts = jwtToken.split(".");
  if (parts.length < 2) return {};
  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    return JSON.parse(json) as EntraIdClaims;
  } catch {
    return {};
  }
}

export async function exchangeMicrosoftCode(
  code: string,
  state: string
): Promise<{ user: AuthenticatedUser; redirectTo: string }> {
  await ensureAuthSchema();
  const cfg = getEntraConfig();
  const clientSecret = (process.env.AZURE_AD_CLIENT_SECRET || "").trim();

  if (!cfg.isConfigured || !clientSecret) {
    throw new Error("Microsoft Entra ID environment variables are not configured on the server.");
  }

  const nowIso = new Date().toISOString();
  const stateRows = await db
    .select()
    .from(dbAuthOauthStates)
    .where(and(eq(dbAuthOauthStates.state, state), gt(dbAuthOauthStates.expiresAt, nowIso)))
    .limit(1);

  const oauthState = stateRows[0];
  if (!oauthState) {
    throw new Error("Invalid or expired Microsoft sign-in state. Please try signing in again.");
  }

  // Single-use state: delete immediately
  await db.delete(dbAuthOauthStates).where(eq(dbAuthOauthStates.state, state));

  // Exchange authorization code + PKCE verifier with Microsoft Entra ID v2.0 token endpoint
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: clientSecret,
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
    code_verifier: oauthState.codeVerifier,
  });

  const tokenRes = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const tokenJson = (await tokenRes.json()) as EntraTokenResponse;
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || tokenJson.error || "Failed to exchange Microsoft authorization code.");
  }

  // Decode id_token claims and corroborate against Microsoft OIDC userinfo endpoint
  const idClaims = tokenJson.id_token ? decodeJwtPayload(tokenJson.id_token) : {};
  let graphEmail: string | undefined;
  let graphName: string | undefined;
  let graphOid: string | undefined;

  try {
    const userInfoRes = await fetch("https://graph.microsoft.com/oidc/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (userInfoRes.ok) {
      const ui = (await userInfoRes.json()) as {
        email?: string;
        preferred_username?: string;
        name?: string;
        sub?: string;
      };
      graphEmail = ui.email || ui.preferred_username;
      graphName = ui.name;
    }
  } catch {
    // Fallback to id_token claims returned directly from Microsoft token endpoint over TLS
  }

  try {
    const meRes = await fetch("https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (meRes.ok) {
      const me = (await meRes.json()) as {
        id?: string;
        displayName?: string;
        mail?: string;
        userPrincipalName?: string;
      };
      graphOid = me.id || graphOid;
      graphEmail = me.mail || me.userPrincipalName || graphEmail;
      graphName = me.displayName || graphName;
    }
  } catch {
    // Optional Graph profile enhancement
  }

  const rawEmail = (graphEmail || idClaims.email || idClaims.preferred_username || idClaims.upn || "")
    .trim()
    .toLowerCase();
  const azureOid = graphOid || idClaims.oid || idClaims.sub || null;
  const displayName = (graphName || idClaims.name || "").trim();

  if (!rawEmail) {
    throw new Error("Microsoft Entra ID did not return a corporate email address for this account.");
  }

  if (cfg.allowedDomains.length > 0) {
    const domain = rawEmail.split("@")[1] || "";
    if (!cfg.allowedDomains.includes(domain)) {
      throw new Error(
        `Corporate domain @${domain} is not permitted. Allowed domains: ${cfg.allowedDomains.join(", ")}.`
      );
    }
  }

  // Match authorized user in db_users by azure_oid first, then email
  let userRow: typeof dbUsers.$inferSelect | undefined;
  if (azureOid) {
    const byOid = await db.select().from(dbUsers).where(eq(dbUsers.azureOid, azureOid)).limit(1);
    userRow = byOid[0];
  }
  if (!userRow) {
    const byEmail = await db.select().from(dbUsers).where(eq(dbUsers.email, rawEmail)).limit(1);
    userRow = byEmail[0];
  }

  if (!userRow) {
    throw new Error(
      `The account ${rawEmail} is authenticated by Microsoft, but is not yet registered in VEGA ERP. Ask an ERP Administrator to add your email under Users & Access.`
    );
  }

  if (!userRow.isActive) {
    throw new Error(`The account ${rawEmail} has been deactivated in VEGA ERP. Contact an ERP Administrator.`);
  }

  const now = new Date().toISOString();
  await db
    .update(dbUsers)
    .set({
      azureOid: azureOid || userRow.azureOid,
      name: userRow.name || displayName || rawEmail.split("@")[0],
      lastLoginAt: now,
      updatedAt: now,
    })
    .where(eq(dbUsers.id, userRow.id));

  await createSessionForUser(userRow.id, "entra_id");

  const updatedUser: AuthenticatedUser = {
    ...mapUserRow(userRow),
    azureOid: azureOid || userRow.azureOid,
    lastLoginAt: now,
  };

  const targetRedirect =
    oauthState.redirectTo && oauthState.redirectTo !== "/" && oauthState.redirectTo !== "/login"
      ? oauthState.redirectTo
      : getDefaultRouteForRole(updatedUser.roleId);

  return { user: updatedUser, redirectTo: targetRedirect };
}
