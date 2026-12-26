import crypto from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  dbAwardingAllocations,
  dbAwardingAuditLog,
  dbAwardingDecisions,
  dbConversionRfqAuditLog,
  dbConversionRfqBomItems,
  dbConversionRfqConversionItems,
  dbConversionRfqs,
  dbRfqCostDeviations,
  dbUserNotifications,
  dbUsers,
} from "@/db/migrations/schema";
import { sanitizeAdditionalCosts, summarizeAdditionalCosts } from "@/lib/additional-costs";
import {
  buildInitialGsmReviewsForScopes,
  computeDeviationBeforeAfterDiff,
  formatDeviationScopeLabel,
  normalizeScopeList,
  resolveInitialDeviationStatus,
  resolvePostGsmReviewStatus,
  resolvePostTmSubmissionStatus,
  type CostDeviationFinancialSnapshot,
  type CostDeviationRecord,
  type CostDeviationStatus,
  type DeviationGsmReviewEntry,
  type DirectBuyReviewModule,
} from "@/lib/cost-deviations";
import { listQuoteVersionsForRfq } from "@/server/rfq-quote-versions";

let costDeviationsTableReady = false;

export async function ensureCostDeviationsSchema(): Promise<void> {
  if (costDeviationsTableReady) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_rfq_cost_deviations" (
        "id" text PRIMARY KEY NOT NULL,
        "rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,
        "project_key" text,
        "project_name" text NOT NULL,
        "manufacturer_name" text NOT NULL,
        "tower_model" text,
        "wtg_qty" integer NOT NULL DEFAULT 1,
        "is_post_award" boolean NOT NULL DEFAULT false,
        "status" text NOT NULL DEFAULT 'pending_vp_unlock',
        "unlocked_scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "conversion_justification" text NOT NULL,
        "requested_by" text NOT NULL,
        "requested_at" timestamp NOT NULL DEFAULT now(),
        "vp_unlock_by" text,
        "vp_unlock_at" timestamp,
        "vp_unlock_notes" text,
        "baseline_snapshot" jsonb NOT NULL,
        "revised_snapshot" jsonb,
        "tm_submitted_at" timestamp,
        "tm_version_number" integer,
        "tm_notes" text,
        "gsm_reviews" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "vp_final_by" text,
        "vp_final_at" timestamp,
        "vp_final_notes" text,
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "idx_rfq_cost_deviations_rfq_id"
        ON "03_entrega"."db_rfq_cost_deviations" ("rfq_id");
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "idx_rfq_cost_deviations_project"
        ON "03_entrega"."db_rfq_cost_deviations" ("project_name", "status");
    `);
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_rfqs"
        ADD COLUMN IF NOT EXISTS "active_deviation_id" text,
        ADD COLUMN IF NOT EXISTS "unlocked_edit_scopes" jsonb;
    `);
    costDeviationsTableReady = true;
  } catch (err: unknown) {
    console.warn(
      "[cost-deviation-service] Could not ensure schema:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function sumMatrixRowsLandedEur(rows: unknown, zeroLogisticOnDap = false): number {
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  let total = 0;
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const baseRaw = (Number(r.baselinePrice) || 0) + (Number(r.surcharges) || 0);
    const fx = Number(r.exchangeRate) > 0 ? Number(r.exchangeRate) : 1;
    const currency = String(r.currency || "EUR").toUpperCase();
    const baseEur = currency === "USD" ? baseRaw / fx : baseRaw;
    const ad = Number(r.antiDumpingPct ?? r.antiDumping) || 0;
    const adPct = r.antiDumpingPct !== undefined && r.antiDumpingPct !== null ? ad : ad > 1 ? ad : ad * 100;
    const tarPct = Number(r.tariffPct) || 0;
    const isDap =
      String(r.deliveryIncoterm || r.contractIncoterm || "")
        .trim()
        .toUpperCase() === "DAP";
    const logistic = zeroLogisticOnDap && isDap ? 0 : Number(r.logisticCost) || 0;
    const hdlPct = Number(r.handlingFeePct) || (Number(r.handlingFeeRate) || 0) * 100;
    const handling = (baseEur + logistic) * (hdlPct / 100);
    const eachEur = baseEur * (1 + (adPct + tarPct) / 100) + logistic + handling;
    const qty = Number(r.quantity ?? r.allocatedQty) || 0;
    total += eachEur * qty;
  }
  return round2(total);
}

function extractInternalsBreakdownFromRfq(
  internalsContracts: unknown
): {
  totalEur: number;
  rows: Array<{ component: string; supplier: string; costPerTowerEur: number; comments?: string | null }>;
} {
  if (!Array.isArray(internalsContracts) || internalsContracts.length === 0) {
    return { totalEur: 0, rows: [] };
  }
  const rows: Array<{
    component: string;
    supplier: string;
    costPerTowerEur: number;
    comments?: string | null;
  }> = [];
  let sum = 0;

  for (const raw of internalsContracts) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    if (r.notRequired) continue;
    const fx = Number(r.exchangeRate) > 0 ? Number(r.exchangeRate) : 1;
    const currency = String(r.currency || "EUR").toUpperCase();
    const tmRaw = r.towerManufacturerPrice ?? r.tmPriceEur;
    const hasTm = tmRaw !== null && tmRaw !== undefined && String(tmRaw).trim() !== "" && Number.isFinite(Number(tmRaw));
    const effectiveRaw = hasTm ? Math.max(0, Number(tmRaw)) : Number(r.baselinePrice) || 0;
    const baseEur = currency === "USD" ? effectiveRaw / fx : effectiveRaw;
    const adPct = Number(r.antiDumpingPct) || 0;
    const tarPct = Number(r.tariffPct) || 0;
    const duties = baseEur * ((adPct + tarPct) / 100);
    const logistic = Number(r.logisticCost) || 0;
    const hdlPct = Number(r.handlingFeePct) || 0;
    const handling = (baseEur + logistic) * (hdlPct / 100);
    const qty = Number(r.quantity) || 1;
    const costPerTowerEur = round2((baseEur + duties + logistic + handling) * qty);
    sum += costPerTowerEur;
    rows.push({
      component: String(r.component || r.category || r.name || "Component"),
      supplier: String(r.contract || r.supplier || r.supplierName || "—"),
      costPerTowerEur,
      comments: typeof r.comments === "string" && r.comments.trim() ? r.comments.trim() : null,
    });
  }

  return { totalEur: round2(sum), rows };
}

/**
 * Captures a complete, self-contained financial snapshot for an RFQ from live PostgreSQL tables.
 */
export async function captureRfqFinancialSnapshot(
  rfqId: string,
  versionNumber: number | null = null
): Promise<CostDeviationFinancialSnapshot> {
  const [rfqRows, bomRows, convRows] = await Promise.all([
    db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.id, rfqId)).limit(1),
    db.select().from(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, rfqId)),
    db.select().from(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, rfqId)),
  ]);

  const rfq = rfqRows[0];
  if (!rfq) throw new Error(`RFQ ${rfqId} not found`);

  const wtgQty = Math.max(1, Number(rfq.qty) || 1);
  const bomByType = (t: string) =>
    round2(
      bomRows
        .filter((b) => String(b.type || "").toLowerCase() === t)
        .reduce((s, b) => s + (Number(b.totalPrice) || 0), 0)
    );

  const steelMatrixSum = sumMatrixRowsLandedEur(rfq.steelContracts, false);
  const flangesMatrixSum = sumMatrixRowsLandedEur(rfq.flangesContracts, true);
  const doorFramesMatrixSum = sumMatrixRowsLandedEur(rfq.doorFramesContracts, false);
  const internalsInfo = extractInternalsBreakdownFromRfq(rfq.internalsContracts);

  const steelPerTowerEur = steelMatrixSum > 0 ? steelMatrixSum : bomByType("steel");
  const flangesPerTowerEur = flangesMatrixSum > 0 ? flangesMatrixSum : bomByType("flanges");
  const doorFramesPerTowerEur =
    doorFramesMatrixSum > 0 ? doorFramesMatrixSum : bomByType("door_frame") || bomByType("doorframes");
  const internalsPerTowerEur =
    internalsInfo.totalEur > 0 ? internalsInfo.totalEur : bomByType("internals");

  const directBuyPerTowerEur = round2(
    steelPerTowerEur + flangesPerTowerEur + doorFramesPerTowerEur + internalsPerTowerEur
  );
  const handlingFeeRate = Number(rfq.handlingFeeRate) || 0.02;
  const handlingFeePerTowerEur =
    rfq.handlingFeeAmount !== null && rfq.handlingFeeAmount !== undefined && Number(rfq.handlingFeeAmount) > 0
      ? round2(Number(rfq.handlingFeeAmount))
      : round2(directBuyPerTowerEur * handlingFeeRate);

  const conversionPerTowerEur = round2(
    convRows.reduce((s, c) => s + (Number(c.cost) || 0), 0)
  );
  const towerCostPerTowerEur = round2(
    directBuyPerTowerEur + handlingFeePerTowerEur + conversionPerTowerEur
  );
  const towerTransportPerTowerEur = round2(Number(rfq.towerTransportCost) || 0);
  const addSummary = summarizeAdditionalCosts(
    sanitizeAdditionalCosts(
      (rfq.additionalCosts as Parameters<typeof sanitizeAdditionalCosts>[0]) ?? []
    ),
    wtgQty
  );
  const additionalLogisticsPerTowerEur = addSummary.logisticsPerTower;
  const totalLandedPerTowerEur = round2(
    towerCostPerTowerEur + towerTransportPerTowerEur + additionalLogisticsPerTowerEur
  );

  return {
    capturedAt: new Date().toISOString(),
    versionNumber,
    steelPerTowerEur,
    flangesPerTowerEur,
    doorFramesPerTowerEur,
    internalsPerTowerEur,
    directBuyPerTowerEur,
    handlingFeePerTowerEur,
    conversionPerTowerEur,
    towerCostPerTowerEur,
    towerTransportPerTowerEur,
    additionalLogisticsPerTowerEur,
    totalLandedPerTowerEur,
    totalProjectEur: round2(totalLandedPerTowerEur * wtgQty),
    wtgQty,
    internalsBreakdown: internalsInfo.rows,
  };
}

async function notifyRolesInApp(params: {
  roles: string[];
  authorName: string;
  authorRole: string;
  projectKey: string;
  projectName: string;
  content: string;
}): Promise<number> {
  const uniqueRoles = Array.from(new Set(params.roles.filter(Boolean)));
  if (uniqueRoles.length === 0) return 0;

  const recipients = await db
    .select({ id: dbUsers.id, roleId: dbUsers.roleId })
    .from(dbUsers)
    .where(and(inArray(dbUsers.roleId, uniqueRoles), eq(dbUsers.isActive, true)));

  let count = 0;
  for (const r of recipients) {
    await db.insert(dbUserNotifications).values({
      id: `NOT-DEV-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipientUserId: r.id,
      recipientRoleId: r.roleId,
      authorName: params.authorName,
      authorRole: params.authorRole,
      projectKey: params.projectKey,
      projectName: params.projectName,
      commentContent: params.content,
      isRead: false,
    });
    count++;
  }
  return count;
}

function mapDeviationRow(
  r: typeof dbRfqCostDeviations.$inferSelect
): CostDeviationRecord {
  return {
    id: r.id,
    rfqId: r.rfqId,
    projectKey: r.projectKey ?? null,
    projectName: r.projectName,
    manufacturerName: r.manufacturerName,
    towerModel: r.towerModel ?? null,
    wtgQty: Number(r.wtgQty) || 1,
    isPostAward: Boolean(r.isPostAward),
    status: (r.status as CostDeviationStatus) || "pending_vp_unlock",
    unlockedScopes: Array.isArray(r.unlockedScopes) ? r.unlockedScopes : [],
    conversionJustification: r.conversionJustification,
    requestedBy: r.requestedBy,
    requestedAt: String(r.requestedAt),
    vpUnlockBy: r.vpUnlockBy ?? null,
    vpUnlockAt: r.vpUnlockAt ? String(r.vpUnlockAt) : null,
    vpUnlockNotes: r.vpUnlockNotes ?? null,
    baselineSnapshot: r.baselineSnapshot as CostDeviationFinancialSnapshot,
    revisedSnapshot: (r.revisedSnapshot as CostDeviationFinancialSnapshot | null) ?? null,
    tmSubmittedAt: r.tmSubmittedAt ? String(r.tmSubmittedAt) : null,
    tmVersionNumber: r.tmVersionNumber ?? null,
    tmNotes: r.tmNotes ?? null,
    gsmReviews: Array.isArray(r.gsmReviews) ? (r.gsmReviews as DeviationGsmReviewEntry[]) : [],
    vpFinalBy: r.vpFinalBy ?? null,
    vpFinalAt: r.vpFinalAt ? String(r.vpFinalAt) : null,
    vpFinalNotes: r.vpFinalNotes ?? null,
    updatedAt: String(r.updatedAt),
  };
}

async function detectPostAwardProject(rfq: typeof dbConversionRfqs.$inferSelect): Promise<{
  isPostAward: boolean;
  projectKey: string | null;
}> {
  const rfqAwarded = rfq.status === "Adjudicado";
  if (!rfq.project) {
    return { isPostAward: rfqAwarded, projectKey: null };
  }

  const decisions = await db
    .select()
    .from(dbAwardingDecisions)
    .where(eq(dbAwardingDecisions.projectName, rfq.project))
    .limit(1);

  const dec = decisions[0];
  if (dec) {
    const isAwardedDecision =
      dec.status === "awarded" ||
      dec.status === "awarded_conditional" ||
      dec.status === "approved" ||
      dec.vpStatus === "vp_approved";
    return {
      isPostAward: isAwardedDecision || rfqAwarded,
      projectKey: dec.projectKey,
    };
  }

  return { isPostAward: rfqAwarded, projectKey: null };
}

/**
 * Step 1 (Conversion): Request a scoped cost deviation on an RFQ.
 * - Pre-award: unlocks portal immediately ONLY for the selected components.
 * - Post-award (VP already approved): queues for VP Unlock Authorization first.
 */
export async function createCostDeviationRequest(params: {
  rfqId: string;
  unlockedScopes: string[];
  conversionJustification: string;
  requestedBy: string;
  deadlineDays?: number;
}): Promise<{ deviation: CostDeviationRecord; notifiedUsersCount: number }> {
  await ensureCostDeviationsSchema();

  const cleanScopes = normalizeScopeList(params.unlockedScopes);
  if (cleanScopes.length === 0) {
    throw new Error("Select at least one component/section to unlock for deviation.");
  }

  const rfqRows = await db
    .select()
    .from(dbConversionRfqs)
    .where(eq(dbConversionRfqs.id, params.rfqId))
    .limit(1);
  const rfq = rfqRows[0];
  if (!rfq) throw new Error("RFQ not found");

  const { isPostAward, projectKey } = await detectPostAwardProject(rfq);
  const existingVersions = await listQuoteVersionsForRfq(rfq.id).catch(() => []);
  const latestVersionNum = existingVersions[0]?.versionNumber ?? null;
  const baselineSnapshot = await captureRfqFinancialSnapshot(rfq.id, latestVersionNum);

  const initialStatus = resolveInitialDeviationStatus(isPostAward);
  const gsmReviews = buildInitialGsmReviewsForScopes(cleanScopes);
  const nowIso = new Date().toISOString();
  const id = `DEV-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  await db.insert(dbRfqCostDeviations).values({
    id,
    rfqId: rfq.id,
    projectKey,
    projectName: rfq.project || rfq.id,
    manufacturerName: rfq.manufacturerName || "Tower Manufacturer",
    towerModel: rfq.model ?? null,
    wtgQty: Math.max(1, Number(rfq.qty) || 1),
    isPostAward,
    status: initialStatus,
    unlockedScopes: cleanScopes,
    conversionJustification: params.conversionJustification.trim(),
    requestedBy: params.requestedBy,
    requestedAt: nowIso,
    baselineSnapshot,
    revisedSnapshot: null,
    gsmReviews,
    updatedAt: nowIso,
  });

  const scopesSummary = cleanScopes.map(formatDeviationScopeLabel).join(", ");
  let notifiedUsersCount = 0;

  if (initialStatus === "open_for_tm") {
    // Pre-award: unlock portal immediately strictly for the selected scopes
    const days = Math.max(1, Math.min(60, Math.round(params.deadlineDays || 7)));
    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + days);
    const token = rfq.accessToken || crypto.randomUUID();

    await db
      .update(dbConversionRfqs)
      .set({
        accessToken: token,
        tokenExpiresAt: newExpiry.toISOString(),
        submittedAt: null,
        status: "En Re-negociación",
        activeDeviationId: id,
        unlockedEditScopes: cleanScopes,
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: `Scoped Cost Deviation Opened (${id})`,
      newValue: `Unlocked for TM: ${scopesSummary}`,
      justification: params.conversionJustification.trim(),
      userName: params.requestedBy,
    });
  } else {
    // Post-award: keep portal locked until VP authorizes unlock
    await db
      .update(dbConversionRfqs)
      .set({
        activeDeviationId: id,
        unlockedEditScopes: null,
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: `Post-Award Deviation Unlock Requested (${id})`,
      newValue: `Pending VP Unlock · Scopes: ${scopesSummary}`,
      justification: params.conversionJustification.trim(),
      userName: params.requestedBy,
    });

    if (projectKey) {
      await db.insert(dbAwardingAuditLog).values({
        id: crypto.randomUUID(),
        projectKey,
        projectName: rfq.project || rfq.id,
        action: "Post-Award Deviation Requested",
        actorUserId: params.requestedBy,
        actorName: params.requestedBy,
        actorRole: "conversion",
        previousStatus: "awarded",
        newStatus: "pending_vp_unlock",
        details: `Deviation ${id} (${rfq.manufacturerName}) — Scopes: ${scopesSummary}. Reason: ${params.conversionJustification.trim()}`,
      });
    }

    notifiedUsersCount = await notifyRolesInApp({
      roles: ["director"],
      authorName: params.requestedBy,
      authorRole: "Conversion",
      projectKey: projectKey || rfq.id,
      projectName: rfq.project || rfq.id,
      content: `[VP Unlock Required] Post-award cost deviation ${id} requested for ${rfq.project} (${rfq.manufacturerName}). Scopes: ${scopesSummary}. Reason: ${params.conversionJustification.trim()}`,
    });
  }

  const created = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, id))
    .limit(1);

  return {
    deviation: mapDeviationRow(created[0]),
    notifiedUsersCount,
  };
}

/**
 * Step 2 (VP Authorization #1): Authorize or reject unlocking a Post-Award RFQ for scoped TM revision.
 */
export async function reviewDeviationVpUnlock(params: {
  deviationId: string;
  approve: boolean;
  vpName: string;
  vpUserId?: string;
  notes?: string;
  deadlineDays?: number;
}): Promise<CostDeviationRecord> {
  await ensureCostDeviationsSchema();

  const rows = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, params.deviationId))
    .limit(1);
  const dev = rows[0];
  if (!dev) throw new Error("Cost deviation not found");
  if (dev.status !== "pending_vp_unlock") {
    throw new Error(`Cannot review unlock in status "${dev.status}".`);
  }

  const nowIso = new Date().toISOString();
  const notesText = params.notes?.trim() || (params.approve ? "VP authorized scoped modification" : "VP rejected unlock request");

  const rfqRows = await db
    .select()
    .from(dbConversionRfqs)
    .where(eq(dbConversionRfqs.id, dev.rfqId))
    .limit(1);
  const rfq = rfqRows[0];
  if (!rfq) throw new Error("Linked RFQ not found");

  if (params.approve) {
    const days = Math.max(1, Math.min(60, Math.round(params.deadlineDays || 7)));
    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + days);
    const token = rfq.accessToken || crypto.randomUUID();
    const scopes = Array.isArray(dev.unlockedScopes) ? dev.unlockedScopes : [];

    await db
      .update(dbRfqCostDeviations)
      .set({
        status: "open_for_tm",
        vpUnlockBy: params.vpName,
        vpUnlockAt: nowIso,
        vpUnlockNotes: notesText,
        updatedAt: nowIso,
      })
      .where(eq(dbRfqCostDeviations.id, dev.id));

    await db
      .update(dbConversionRfqs)
      .set({
        accessToken: token,
        tokenExpiresAt: newExpiry.toISOString(),
        submittedAt: null,
        activeDeviationId: dev.id,
        unlockedEditScopes: scopes,
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: `VP Authorized Scoped Deviation Unlock (${dev.id})`,
      newValue: `Portal unlocked for TM until ${newExpiry.toISOString().slice(0, 10)} · Scopes: ${scopes.map(formatDeviationScopeLabel).join(", ")}`,
      justification: notesText,
      userName: params.vpName,
    });

    if (dev.projectKey) {
      await db.insert(dbAwardingAuditLog).values({
        id: crypto.randomUUID(),
        projectKey: dev.projectKey,
        projectName: dev.projectName,
        action: "VP Authorized Deviation Unlock",
        actorUserId: params.vpUserId || params.vpName,
        actorName: params.vpName,
        actorRole: "director",
        previousStatus: "pending_vp_unlock",
        newStatus: "open_for_tm",
        details: `Deviation ${dev.id} unlocked for ${dev.manufacturerName}. Note: ${notesText}`,
      });
    }

    await notifyRolesInApp({
      roles: ["conversion", "awarding"],
      authorName: params.vpName,
      authorRole: "VP / Director",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[VP Unlock Approved] ${dev.id} for ${dev.projectName} (${dev.manufacturerName}) is now open for Tower Manufacturer scoped revision.`,
    });
  } else {
    await db
      .update(dbRfqCostDeviations)
      .set({
        status: "vp_unlock_rejected",
        vpUnlockBy: params.vpName,
        vpUnlockAt: nowIso,
        vpUnlockNotes: notesText,
        updatedAt: nowIso,
      })
      .where(eq(dbRfqCostDeviations.id, dev.id));

    await db
      .update(dbConversionRfqs)
      .set({
        activeDeviationId: null,
        unlockedEditScopes: null,
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: `VP Rejected Deviation Unlock (${dev.id})`,
      newValue: "Awarded baseline remains locked",
      justification: notesText,
      userName: params.vpName,
    });

    await notifyRolesInApp({
      roles: ["conversion", "awarding"],
      authorName: params.vpName,
      authorRole: "VP / Director",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[VP Unlock Rejected] ${dev.id} for ${dev.projectName} (${dev.manufacturerName}) was rejected. Reason: ${notesText}`,
    });
  }

  const updated = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, dev.id))
    .limit(1);
  return mapDeviationRow(updated[0]);
}

/**
 * Step 3 (Called automatically inside submitQuoteByToken):
 * When the Tower Manufacturer submits a scoped revision on an active deviation:
 * - Captures After snapshot
 * - Re-locks the portal (clears unlockedEditScopes)
 * - Routes to affected Direct Buy GSM(s) or directly to VP Final Approval
 */
export async function completeTmDeviationSubmission(params: {
  rfqId: string;
  versionNumber: number;
  submittedAtIso: string;
}): Promise<CostDeviationRecord | null> {
  await ensureCostDeviationsSchema();

  const rfqRows = await db
    .select({
      id: dbConversionRfqs.id,
      activeDeviationId: dbConversionRfqs.activeDeviationId,
      status: dbConversionRfqs.status,
    })
    .from(dbConversionRfqs)
    .where(eq(dbConversionRfqs.id, params.rfqId))
    .limit(1);

  const rfq = rfqRows[0];
  if (!rfq?.activeDeviationId) return null;

  const devRows = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, rfq.activeDeviationId))
    .limit(1);
  const dev = devRows[0];
  if (!dev || dev.status !== "open_for_tm") return null;

  const revisedSnapshot = await captureRfqFinancialSnapshot(rfq.id, params.versionNumber);
  const gsmReviews = Array.isArray(dev.gsmReviews)
    ? (dev.gsmReviews as DeviationGsmReviewEntry[])
    : [];
  const nextStatus = resolvePostTmSubmissionStatus({
    isPostAward: Boolean(dev.isPostAward),
    gsmReviews,
  });

  await db
    .update(dbRfqCostDeviations)
    .set({
      status: nextStatus,
      revisedSnapshot,
      tmSubmittedAt: params.submittedAtIso,
      tmVersionNumber: params.versionNumber,
      updatedAt: params.submittedAtIso,
    })
    .where(eq(dbRfqCostDeviations.id, dev.id));

  // Immediately re-lock scoped editing on the RFQ so TM cannot keep editing
  await db
    .update(dbConversionRfqs)
    .set({
      unlockedEditScopes: null,
      ...(nextStatus === "approved" ? { activeDeviationId: null } : {}),
    })
    .where(eq(dbConversionRfqs.id, rfq.id));

  const diff = computeDeviationBeforeAfterDiff(
    dev.baselineSnapshot as CostDeviationFinancialSnapshot,
    revisedSnapshot
  );
  const deltaStr = diff
    ? `${diff.deltaLandedPerTowerEur >= 0 ? "+" : ""}€${Math.round(diff.deltaLandedPerTowerEur).toLocaleString()}/TW (${diff.deltaProjectEur >= 0 ? "+" : ""}€${Math.round(diff.deltaProjectEur).toLocaleString()} project)`
    : "Submitted";

  if (nextStatus === "pending_gsm_review") {
    const gsmRoles = gsmReviews.map((g) => g.module);
    await notifyRolesInApp({
      roles: gsmRoles,
      authorName: dev.manufacturerName,
      authorRole: "Tower Manufacturer",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[Direct Buy Check Required] ${dev.manufacturerName} submitted revised pricing (v${params.versionNumber}) on ${dev.projectName} (${dev.id}). Delta: ${deltaStr}. Please verify and submit feedback.`,
    });
    await notifyRolesInApp({
      roles: ["conversion"],
      authorName: dev.manufacturerName,
      authorRole: "Tower Manufacturer",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[Deviation Submitted] ${dev.manufacturerName} submitted v${params.versionNumber} for ${dev.projectName} (${deltaStr}). Routed to Direct Buy GSM(s) for verification.`,
    });
  } else if (nextStatus === "pending_vp_final_approval") {
    await notifyRolesInApp({
      roles: ["director", "awarding"],
      authorName: dev.manufacturerName,
      authorRole: "Tower Manufacturer",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[VP Final Approval Required] ${dev.manufacturerName} submitted post-award deviation v${params.versionNumber} on ${dev.projectName} (${deltaStr}). Ready for Before vs After confirmation.`,
    });
  }

  const updated = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, dev.id))
    .limit(1);
  return mapDeviationRow(updated[0]);
}

/**
 * Step 3b (Direct Buy GSM): Verify/flag the TM's revised Direct Buy component price and leave feedback.
 */
export async function submitDirectBuyGsmDeviationFeedback(params: {
  deviationId: string;
  module: DirectBuyReviewModule;
  status: "verified" | "flagged";
  feedback: string;
  reviewedBy: string;
}): Promise<CostDeviationRecord> {
  await ensureCostDeviationsSchema();

  const rows = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, params.deviationId))
    .limit(1);
  const dev = rows[0];
  if (!dev) throw new Error("Cost deviation not found");
  if (dev.status !== "pending_gsm_review") {
    throw new Error(`Direct Buy GSM feedback is only accepted in "pending_gsm_review" (current: "${dev.status}").`);
  }

  const nowIso = new Date().toISOString();
  const currentReviews = Array.isArray(dev.gsmReviews)
    ? (dev.gsmReviews as DeviationGsmReviewEntry[])
    : [];

  let matched = false;
  const updatedReviews: DeviationGsmReviewEntry[] = currentReviews.map((entry) => {
    if (entry.module === params.module) {
      matched = true;
      return {
        ...entry,
        status: params.status,
        feedback: params.feedback.trim(),
        reviewedBy: params.reviewedBy,
        reviewedAt: nowIso,
      };
    }
    return entry;
  });

  if (!matched) {
    throw new Error(`Module "${params.module}" is not part of this deviation's Direct Buy review scope.`);
  }

  const nextStatus = resolvePostGsmReviewStatus({
    isPostAward: Boolean(dev.isPostAward),
    gsmReviews: updatedReviews,
  });

  await db
    .update(dbRfqCostDeviations)
    .set({
      gsmReviews: updatedReviews,
      status: nextStatus,
      updatedAt: nowIso,
    })
    .where(eq(dbRfqCostDeviations.id, dev.id));

  if (nextStatus === "approved") {
    await db
      .update(dbConversionRfqs)
      .set({ activeDeviationId: null, unlockedEditScopes: null })
      .where(eq(dbConversionRfqs.id, dev.rfqId));
  }

  await db.insert(dbConversionRfqAuditLog).values({
    id: crypto.randomUUID(),
    rfqId: dev.rfqId,
    action: `Direct Buy GSM ${params.status === "verified" ? "Verified" : "Flagged"} Deviation (${params.module.toUpperCase()})`,
    newValue: `Next status: ${nextStatus}`,
    justification: params.feedback.trim(),
    userName: params.reviewedBy,
  });

  if (nextStatus === "pending_vp_final_approval") {
    await notifyRolesInApp({
      roles: ["director", "awarding", "conversion"],
      authorName: params.reviewedBy,
      authorRole: `${params.module.toUpperCase()} GSM`,
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[VP Final Approval Ready] Direct Buy GSM reviewed ${dev.id} on ${dev.projectName} (${dev.manufacturerName}): "${params.feedback.trim()}". Ready for VP Before vs After approval.`,
    });
  } else if (nextStatus === "approved") {
    await notifyRolesInApp({
      roles: ["conversion", "awarding"],
      authorName: params.reviewedBy,
      authorRole: `${params.module.toUpperCase()} GSM`,
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[Pre-Award Deviation Verified] Direct Buy GSM reviewed ${dev.id} on ${dev.projectName}: "${params.feedback.trim()}".`,
    });
  }

  const refreshed = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, dev.id))
    .limit(1);
  return mapDeviationRow(refreshed[0]);
}

/**
 * Step 4 (VP Authorization #2): Review Before vs After and either approve & re-approve the project
 * with the updated deviation applied, or reject (preserving the original awarded baseline).
 */
export async function reviewDeviationVpFinal(params: {
  deviationId: string;
  approve: boolean;
  vpName: string;
  vpUserId?: string;
  notes?: string;
}): Promise<CostDeviationRecord> {
  await ensureCostDeviationsSchema();

  const rows = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, params.deviationId))
    .limit(1);
  const dev = rows[0];
  if (!dev) throw new Error("Cost deviation not found");
  if (dev.status !== "pending_vp_final_approval" && dev.status !== "pending_gsm_review") {
    throw new Error(`Cannot perform final VP decision in status "${dev.status}".`);
  }

  const nowIso = new Date().toISOString();
  const notesText =
    params.notes?.trim() ||
    (params.approve
      ? "VP confirmed Before vs After cost deviation and re-approved awarded project"
      : "VP rejected cost deviation — original awarded baseline retained");

  const finalStatus: CostDeviationStatus = params.approve ? "approved" : "rejected";
  const baseline = dev.baselineSnapshot as CostDeviationFinancialSnapshot;
  const revised = (dev.revisedSnapshot as CostDeviationFinancialSnapshot | null) ?? null;
  const diff = computeDeviationBeforeAfterDiff(baseline, revised);

  await db
    .update(dbRfqCostDeviations)
    .set({
      status: finalStatus,
      vpFinalBy: params.vpName,
      vpFinalAt: nowIso,
      vpFinalNotes: notesText,
      updatedAt: nowIso,
    })
    .where(eq(dbRfqCostDeviations.id, dev.id));

  if (params.approve && revised) {
    // Re-confirm RFQ as Adjudicado with the revised costs active and clear lock markers
    await db
      .update(dbConversionRfqs)
      .set({
        status: dev.isPostAward ? "Adjudicado" : "Cotizado",
        activeDeviationId: null,
        unlockedEditScopes: null,
        towerCost: revised.towerCostPerTowerEur,
        totalLandedCost: revised.totalLandedPerTowerEur,
      })
      .where(eq(dbConversionRfqs.id, dev.rfqId));

    // Re-approve Awarding decision and sync awarded allocation unit/total cost
    if (dev.projectKey) {
      await db
        .update(dbAwardingDecisions)
        .set({
          status: "awarded",
          vpStatus: "vp_approved",
          vpApprovedByUserId: params.vpUserId || params.vpName,
          vpApprovedByName: params.vpName,
          vpApprovedAt: nowIso,
          vpNotes: `Re-approved after Cost Deviation ${dev.id}: ${notesText}`,
          updatedAt: nowIso,
        })
        .where(eq(dbAwardingDecisions.projectKey, dev.projectKey));

      const allocs = await db
        .select()
        .from(dbAwardingAllocations)
        .where(eq(dbAwardingAllocations.projectKey, dev.projectKey));

      for (const alloc of allocs) {
        if (
          alloc.supplierName.trim().toLowerCase() === dev.manufacturerName.trim().toLowerCase()
        ) {
          const qty = Math.max(1, Number(alloc.wtgCount) || dev.wtgQty);
          await db
            .update(dbAwardingAllocations)
            .set({
              unitCostEur: revised.totalLandedPerTowerEur,
              totalCostEur: round2(revised.totalLandedPerTowerEur * qty),
            })
            .where(eq(dbAwardingAllocations.id, alloc.id));
        }
      }

      await db.insert(dbAwardingAuditLog).values({
        id: crypto.randomUUID(),
        projectKey: dev.projectKey,
        projectName: dev.projectName,
        action: "VP Approved Cost Deviation & Re-Approved Project",
        actorUserId: params.vpUserId || params.vpName,
        actorName: params.vpName,
        actorRole: "director",
        previousStatus: "pending_vp_final_approval",
        newStatus: "awarded",
        details: `Deviation ${dev.id} (${dev.manufacturerName}) approved. Before: €${Math.round(baseline.totalLandedPerTowerEur).toLocaleString()}/TW → After: €${Math.round(revised.totalLandedPerTowerEur).toLocaleString()}/TW (Delta: ${diff ? `${diff.deltaLandedPerTowerEur >= 0 ? "+" : ""}€${Math.round(diff.deltaLandedPerTowerEur).toLocaleString()}/TW` : "—"}). Note: ${notesText}`,
      });
    }

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: dev.rfqId,
      action: `VP Approved Cost Deviation (${dev.id})`,
      previousValue: `€${Math.round(baseline.totalLandedPerTowerEur).toLocaleString()}/TW`,
      newValue: `€${Math.round(revised.totalLandedPerTowerEur).toLocaleString()}/TW · Project Re-Approved`,
      justification: notesText,
      userName: params.vpName,
    });

    await notifyRolesInApp({
      roles: ["conversion", "awarding", ...(dev.gsmReviews || []).map((g) => g.module)],
      authorName: params.vpName,
      authorRole: "VP / Director",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[Deviation Approved] VP approved ${dev.id} on ${dev.projectName} (${dev.manufacturerName}) and re-approved the project. New Landed Cost: €${Math.round(revised.totalLandedPerTowerEur).toLocaleString()}/TW.`,
    });
  } else {
    // Reject: restore original baseline costs on the RFQ and preserve original awarded decision
    await db
      .update(dbConversionRfqs)
      .set({
        status: dev.isPostAward ? "Adjudicado" : "Cotizado",
        activeDeviationId: null,
        unlockedEditScopes: null,
        towerCost: baseline.towerCostPerTowerEur,
        totalLandedCost: baseline.totalLandedPerTowerEur,
      })
      .where(eq(dbConversionRfqs.id, dev.rfqId));

    if (dev.projectKey) {
      await db.insert(dbAwardingAuditLog).values({
        id: crypto.randomUUID(),
        projectKey: dev.projectKey,
        projectName: dev.projectName,
        action: "VP Rejected Cost Deviation",
        actorUserId: params.vpUserId || params.vpName,
        actorName: params.vpName,
        actorRole: "director",
        previousStatus: dev.status,
        newStatus: "awarded",
        details: `Deviation ${dev.id} rejected; original baseline €${Math.round(baseline.totalLandedPerTowerEur).toLocaleString()}/TW retained. Note: ${notesText}`,
      });
    }

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: dev.rfqId,
      action: `VP Rejected Cost Deviation (${dev.id})`,
      newValue: `Original baseline €${Math.round(baseline.totalLandedPerTowerEur).toLocaleString()}/TW retained`,
      justification: notesText,
      userName: params.vpName,
    });

    await notifyRolesInApp({
      roles: ["conversion", "awarding"],
      authorName: params.vpName,
      authorRole: "VP / Director",
      projectKey: dev.projectKey || dev.rfqId,
      projectName: dev.projectName,
      content: `[Deviation Rejected] VP rejected ${dev.id} on ${dev.projectName} (${dev.manufacturerName}). Original awarded baseline preserved. Note: ${notesText}`,
    });
  }

  const refreshed = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(eq(dbRfqCostDeviations.id, dev.id))
    .limit(1);
  return mapDeviationRow(refreshed[0]);
}

export async function listCostDeviations(filter?: {
  rfqId?: string | null;
  projectName?: string | null;
  roleId?: string | null;
  isAdmin?: boolean;
}): Promise<CostDeviationRecord[]> {
  await ensureCostDeviationsSchema();

  const rows = await db
    .select()
    .from(dbRfqCostDeviations)
    .orderBy(desc(dbRfqCostDeviations.updatedAt));

  let mapped = rows.map(mapDeviationRow);

  if (filter?.rfqId) {
    mapped = mapped.filter((d) => d.rfqId === filter.rfqId);
  }
  if (filter?.projectName) {
    const target = filter.projectName.trim().toLowerCase();
    mapped = mapped.filter((d) => d.projectName.trim().toLowerCase() === target);
  }
  if (filter?.roleId && !filter.isAdmin) {
    const role = filter.roleId.trim().toLowerCase();
    if (role === "steel" || role === "flanges" || role === "internals") {
      // Fail-closed: Direct Buy GSMs only see deviations that touch their module
      mapped = mapped.filter((d) => d.gsmReviews.some((g) => g.module === role));
    } else if (role === "director") {
      // VP sees all post-award deviations (plus any needing VP action)
      mapped = mapped.filter((d) => d.isPostAward);
    }
  }

  return mapped;
}

export async function getActiveDeviationForRfq(
  rfqId: string,
  activeDeviationId: string | null | undefined
): Promise<CostDeviationRecord | null> {
  if (!activeDeviationId) return null;
  await ensureCostDeviationsSchema();
  const rows = await db
    .select()
    .from(dbRfqCostDeviations)
    .where(and(eq(dbRfqCostDeviations.id, activeDeviationId), eq(dbRfqCostDeviations.rfqId, rfqId)))
    .limit(1);
  return rows[0] ? mapDeviationRow(rows[0]) : null;
}
