import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  dbContractOverrideNotifications,
  dbConversionRfqAuditLog,
  dbUserNotifications,
  dbUsers,
} from "@/db/migrations/schema";
import {
  filterOverridesForRole,
  formatOverrideNotificationContent,
  getOverrideComponentLabel,
  getTargetRoleForOverrideComponent,
  type OverrideComponentType,
  type OverrideNotificationSummary,
  type OverrideReviewStatus,
} from "@/lib/rfq-override-helpers";

let overrideDetailColumnsEnsured = false;

export async function ensureOverrideDetailColumns(): Promise<void> {
  if (overrideDetailColumnsEnsured) return;
  try {
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_contract_override_notifications"
          ADD COLUMN IF NOT EXISTS "rfq_id" text,
          ADD COLUMN IF NOT EXISTS "manufacturer_name" text,
          ADD COLUMN IF NOT EXISTS "change_summary" text`,
    );
    overrideDetailColumnsEnsured = true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[conversion-override-service] Could not ensure columns:", msg);
  }
}

export async function listOverrideNotifications(options?: {
  roleId?: string | null;
  isAdmin?: boolean;
}): Promise<OverrideNotificationSummary[]> {
  await ensureOverrideDetailColumns();
  const records = await db
    .select()
    .from(dbContractOverrideNotifications)
    .orderBy(desc(dbContractOverrideNotifications.createdAt));

  const mapped: OverrideNotificationSummary[] = records.map((r) => ({
    id: r.id,
    projectId: r.projectId,
    projectName: r.projectName,
    rfqId: r.rfqId ?? null,
    manufacturerName: r.manufacturerName ?? null,
    componentType: (r.componentType as OverrideComponentType) || "steel",
    originalContractId: r.originalContractId,
    overriddenContractId: r.overriddenContractId,
    changeSummary: r.changeSummary ?? null,
    status: (r.status as OverrideReviewStatus) || "pending",
    changedBy: r.changedBy,
    reason: r.reason,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
    reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
    reviewedBy: r.reviewedBy,
  }));

  if (options?.roleId !== undefined) {
    return filterOverridesForRole(mapped, options.roleId, Boolean(options.isAdmin));
  }

  return mapped;
}

export interface FinalizeRfqOverrideItemInput {
  componentType: OverrideComponentType;
  originalSummary: string;
  finalSummary: string;
  reason: string;
  changeSummary?: string | null;
}

export interface FinalizeRfqOverridesInput {
  rfqId: string;
  projectId: string;
  projectName: string;
  manufacturerName: string;
  changedBy: string;
  changedByRole?: string;
  overrides: FinalizeRfqOverrideItemInput[];
}

export async function finalizeRfqOverridesAndNotifyInApp(
  input: FinalizeRfqOverridesInput,
): Promise<{
  createdOverrides: OverrideNotificationSummary[];
  notifiedUsersCount: number;
}> {
  await ensureOverrideDetailColumns();

  if (input.overrides.length === 0) {
    return { createdOverrides: [], notifiedUsersCount: 0 };
  }

  const createdOverrides: OverrideNotificationSummary[] = [];
  let notifiedUsersCount = 0;

  for (const item of input.overrides) {
    const now = new Date();
    const overrideId = `OVR-${item.componentType.toUpperCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const summaryText =
      item.changeSummary && item.changeSummary.trim().length > 0
        ? item.changeSummary.trim()
        : `${item.originalSummary} → ${item.finalSummary}`;

    await db.insert(dbContractOverrideNotifications).values({
      id: overrideId,
      projectId: input.projectId,
      projectName: input.projectName,
      rfqId: input.rfqId,
      manufacturerName: input.manufacturerName,
      componentType: item.componentType,
      originalContractId: item.originalSummary,
      overriddenContractId: item.finalSummary,
      changeSummary: summaryText,
      status: "pending",
      changedBy: input.changedBy,
      reason: item.reason,
      createdAt: now,
    });

    createdOverrides.push({
      id: overrideId,
      projectId: input.projectId,
      projectName: input.projectName,
      rfqId: input.rfqId,
      manufacturerName: input.manufacturerName,
      componentType: item.componentType,
      originalContractId: item.originalSummary,
      overriddenContractId: item.finalSummary,
      changeSummary: summaryText,
      status: "pending",
      changedBy: input.changedBy,
      reason: item.reason,
      createdAt: now.toISOString(),
      reviewedAt: null,
      reviewedBy: null,
    });

    // Record detailed before -> after entry in the RFQ's own audit log
    try {
      await db.insert(dbConversionRfqAuditLog).values({
        id: crypto.randomUUID(),
        rfqId: input.rfqId,
        action: `Contract Override (${getOverrideComponentLabel(item.componentType)})`,
        previousValue: item.originalSummary,
        newValue: item.finalSummary,
        justification: item.reason,
        userName: input.changedBy,
      });
    } catch (auditErr: unknown) {
      const msg = auditErr instanceof Error ? auditErr.message : String(auditErr);
      console.warn("[conversion-override-service] Audit log insert failed:", msg);
    }

    // Notify all active VEGA users owning that component module (in-app only, no email)
    const targetRole = getTargetRoleForOverrideComponent(item.componentType);
    const recipients = await db
      .select({
        id: dbUsers.id,
        roleId: dbUsers.roleId,
      })
      .from(dbUsers)
      .where(and(eq(dbUsers.roleId, targetRole), eq(dbUsers.isActive, true)));

    const content = formatOverrideNotificationContent({
      componentType: item.componentType,
      rfqId: input.rfqId,
      manufacturerName: input.manufacturerName,
      originalSummary: item.originalSummary,
      finalSummary: item.finalSummary,
      reason: item.reason,
    });

    for (const recipient of recipients) {
      await db.insert(dbUserNotifications).values({
        id: `NOT-OVR-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recipientUserId: recipient.id,
        recipientRoleId: recipient.roleId,
        authorName: input.changedBy,
        authorRole: input.changedByRole || "Conversion",
        projectKey: input.rfqId,
        projectName: input.projectName,
        commentContent: content,
        isRead: false,
      });
      notifiedUsersCount += 1;
    }
  }

  return { createdOverrides, notifiedUsersCount };
}
