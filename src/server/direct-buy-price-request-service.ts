import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  dbConversionRfqAuditLog,
  dbDirectBuyPriceRequests,
  dbUserNotifications,
  dbUsers,
} from "@/db/migrations/schema";
import {
  computeDirectBuyDueAtIso,
  filterPriceRequestsForRole,
  formatPriceRequestNotificationContent,
  getDirectBuyModuleLabel,
  getDirectBuyTargetRole,
  type DirectBuyModuleType,
  type DirectBuyPriceRequestStatus,
  type DirectBuyPriceRequestSummary,
  type DirectBuySlaDays,
  type DirectBuyTargetRoleId,
} from "@/lib/direct-buy-price-alerts";

let priceRequestsTableEnsured = false;

export async function ensureDirectBuyPriceRequestsTable(): Promise<void> {
  if (priceRequestsTableEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_direct_buy_price_requests" (
        "id" text PRIMARY KEY,
        "project_id" text NOT NULL,
        "project_name" text NOT NULL,
        "rfq_id" text,
        "tower_model" text NOT NULL,
        "module_type" text NOT NULL,
        "target_role_id" text NOT NULL,
        "missing_items" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "urgency_level" text NOT NULL DEFAULT 'standard',
        "sla_days" integer NOT NULL DEFAULT 2,
        "due_at" timestamp NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "requested_by" text NOT NULL,
        "requested_by_role" text,
        "notes" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "resolved_at" timestamp,
        "resolved_by" text
      )
    `);
    priceRequestsTableEnsured = true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[direct-buy-price-request-service] Could not ensure table:", msg);
  }
}

function mapRowToSummary(
  r: typeof dbDirectBuyPriceRequests.$inferSelect
): DirectBuyPriceRequestSummary {
  return {
    id: r.id,
    projectId: r.projectId,
    projectName: r.projectName,
    rfqId: r.rfqId ?? null,
    towerModel: r.towerModel,
    moduleType: (r.moduleType as DirectBuyModuleType) || "internals",
    targetRoleId: (r.targetRoleId as DirectBuyTargetRoleId) || "internals",
    missingItems: Array.isArray(r.missingItems) ? r.missingItems : [],
    urgencyLevel: r.urgencyLevel || "standard",
    slaDays: r.slaDays === 1 ? 1 : 2,
    dueAt: r.dueAt ? new Date(r.dueAt).toISOString() : new Date().toISOString(),
    status: (r.status as DirectBuyPriceRequestStatus) || "pending",
    requestedBy: r.requestedBy,
    requestedByRole: r.requestedByRole ?? null,
    notes: r.notes ?? null,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
    resolvedAt: r.resolvedAt ? new Date(r.resolvedAt).toISOString() : null,
    resolvedBy: r.resolvedBy ?? null,
  };
}

export async function listDirectBuyPriceRequests(options?: {
  roleId?: string | null;
  isAdmin?: boolean;
}): Promise<DirectBuyPriceRequestSummary[]> {
  await ensureDirectBuyPriceRequestsTable();
  const rows = await db
    .select()
    .from(dbDirectBuyPriceRequests)
    .orderBy(desc(dbDirectBuyPriceRequests.createdAt));

  const mapped = rows.map(mapRowToSummary);
  if (options?.roleId !== undefined) {
    return filterPriceRequestsForRole(mapped, options.roleId, Boolean(options.isAdmin));
  }
  return mapped;
}

export interface CreateDirectBuyPriceRequestGapInput {
  moduleType: DirectBuyModuleType;
  missingItems: string[];
  notes?: string | null;
}

export interface CreateDirectBuyPriceRequestsInput {
  projectId: string;
  projectName: string;
  rfqId?: string | null;
  towerModel: string;
  urgencyLevel?: string | null;
  slaDays: DirectBuySlaDays;
  requestedBy: string;
  requestedByRole?: string | null;
  gaps: CreateDirectBuyPriceRequestGapInput[];
}

const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Persists missing Direct Buy price list requests and notifies responsible stakeholders
 * strictly in-app via `db_user_notifications` (no email). Deduplicates open requests
 * created within the last 24h for the same project + tower model + module.
 */
export async function createDirectBuyPriceRequestsAndNotifyInApp(
  input: CreateDirectBuyPriceRequestsInput
): Promise<{
  createdRequests: DirectBuyPriceRequestSummary[];
  deduplicatedCount: number;
  notifiedUsersCount: number;
  notifiedModules: string[];
}> {
  await ensureDirectBuyPriceRequestsTable();

  if (input.gaps.length === 0) {
    return {
      createdRequests: [],
      deduplicatedCount: 0,
      notifiedUsersCount: 0,
      notifiedModules: [],
    };
  }

  const existingPending = await db
    .select()
    .from(dbDirectBuyPriceRequests)
    .where(
      and(
        eq(dbDirectBuyPriceRequests.projectName, input.projectName),
        eq(dbDirectBuyPriceRequests.towerModel, input.towerModel),
        eq(dbDirectBuyPriceRequests.status, "pending")
      )
    );

  const now = new Date();
  const dueAtIso = computeDirectBuyDueAtIso(input.slaDays, now);
  const createdRequests: DirectBuyPriceRequestSummary[] = [];
  const notifiedModules: string[] = [];
  let deduplicatedCount = 0;
  let notifiedUsersCount = 0;

  for (const gap of input.gaps) {
    const cleanItems = Array.from(
      new Set(gap.missingItems.map((i) => i.trim()).filter(Boolean))
    );
    if (cleanItems.length === 0) continue;

    // Avoid duplicate notifications if an open request for the same project/model/module exists within 24h
    const recentMatch = existingPending.find((r) => {
      if (r.moduleType !== gap.moduleType) return false;
      const createdMs = r.createdAt ? new Date(r.createdAt).getTime() : 0;
      return now.getTime() - createdMs < DEDUPE_WINDOW_MS;
    });

    if (recentMatch) {
      deduplicatedCount += 1;
      continue;
    }

    const targetRoleId = getDirectBuyTargetRole(gap.moduleType);
    const moduleLabel = getDirectBuyModuleLabel(gap.moduleType);
    const requestId = `PRQ-${gap.moduleType.toUpperCase()}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    await db.insert(dbDirectBuyPriceRequests).values({
      id: requestId,
      projectId: input.projectId,
      projectName: input.projectName,
      rfqId: input.rfqId ?? null,
      towerModel: input.towerModel,
      moduleType: gap.moduleType,
      targetRoleId,
      missingItems: cleanItems,
      urgencyLevel: input.urgencyLevel || (input.slaDays === 1 ? "critical" : "standard"),
      slaDays: input.slaDays,
      dueAt: dueAtIso,
      status: "pending",
      requestedBy: input.requestedBy,
      requestedByRole: input.requestedByRole || "Conversion",
      notes: gap.notes ?? null,
      createdAt: now.toISOString(),
    });

    createdRequests.push({
      id: requestId,
      projectId: input.projectId,
      projectName: input.projectName,
      rfqId: input.rfqId ?? null,
      towerModel: input.towerModel,
      moduleType: gap.moduleType,
      targetRoleId,
      missingItems: cleanItems,
      urgencyLevel: input.urgencyLevel || (input.slaDays === 1 ? "critical" : "standard"),
      slaDays: input.slaDays,
      dueAt: dueAtIso,
      status: "pending",
      requestedBy: input.requestedBy,
      requestedByRole: input.requestedByRole || "Conversion",
      notes: gap.notes ?? null,
      createdAt: now.toISOString(),
      resolvedAt: null,
      resolvedBy: null,
    });
    notifiedModules.push(moduleLabel);

    // Record in RFQ Activity Timeline if linked to an RFQ ID
    if (input.rfqId) {
      try {
        await db.insert(dbConversionRfqAuditLog).values({
          id: crypto.randomUUID(),
          rfqId: input.rfqId,
          action: `Direct Buy Price List Requested (${moduleLabel})`,
          newValue: `${cleanItems.join(", ")} — SLA: ${input.slaDays} business ${
            input.slaDays === 1 ? "day" : "days"
          } (due ${dueAtIso.slice(0, 10)})`,
          justification: "Non-blocking in-app alert sent to responsible Direct Buy team",
          userName: input.requestedBy,
        });
      } catch (auditErr: unknown) {
        const msg = auditErr instanceof Error ? auditErr.message : String(auditErr);
        console.warn("[direct-buy-price-request-service] Audit log insert failed:", msg);
      }
    }

    // Notify all active VEGA users owning this Direct Buy module strictly in-app (no email)
    const recipients = await db
      .select({
        id: dbUsers.id,
        roleId: dbUsers.roleId,
      })
      .from(dbUsers)
      .where(and(eq(dbUsers.roleId, targetRoleId), eq(dbUsers.isActive, true)));

    const notifContent = formatPriceRequestNotificationContent({
      moduleType: gap.moduleType,
      projectName: input.projectName,
      towerModel: input.towerModel,
      rfqId: input.rfqId,
      missingItems: cleanItems,
      slaDays: input.slaDays,
      dueAtIso,
    });

    for (const recipient of recipients) {
      await db.insert(dbUserNotifications).values({
        id: `NOT-PRQ-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recipientUserId: recipient.id,
        recipientRoleId: recipient.roleId,
        authorName: input.requestedBy,
        authorRole: input.requestedByRole || "Conversion",
        projectKey: input.rfqId || input.projectId,
        projectName: input.projectName,
        commentContent: notifContent,
        isRead: false,
      });
      notifiedUsersCount += 1;
    }
  }

  return {
    createdRequests,
    deduplicatedCount,
    notifiedUsersCount,
    notifiedModules,
  };
}

export async function resolveDirectBuyPriceRequest(params: {
  requestId: string;
  resolvedBy: string;
}): Promise<{ success: boolean }> {
  await ensureDirectBuyPriceRequestsTable();
  const nowIso = new Date().toISOString();
  await db
    .update(dbDirectBuyPriceRequests)
    .set({
      status: "resolved",
      resolvedAt: nowIso,
      resolvedBy: params.resolvedBy,
    })
    .where(eq(dbDirectBuyPriceRequests.id, params.requestId));

  return { success: true };
}
