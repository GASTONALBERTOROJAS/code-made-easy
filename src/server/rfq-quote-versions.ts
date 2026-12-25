import crypto from "node:crypto";
import { db } from "@/db";
import {
  dbConversionRfqs,
  dbConversionRfqBomItems,
  dbConversionRfqConversionItems,
  dbConversionRfqQuoteVersions,
} from "@/db/migrations/schema";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { summarizeAdditionalCosts, type AdditionalCostItem } from "@/lib/additional-costs";
import { formatDrawingSnapshotSummary, type RfqDrawingSnapshot } from "@/lib/rfq-snapshots";
import type { SupplierScheduleProposal } from "@/lib/schedule-proposal";
import {
  computeNextQuotationVersionNumber,
  extractInternalsDeviationsFromContracts,
  type RfqQuotationVersionRecord,
  type RfqQuoteVersionConversionItem,
  type RfqQuoteVersionSnapshot,
} from "@/lib/rfq-quote-versions";

let quoteVersionsTableReady = false;

export async function ensureRfqQuoteVersionsTable(): Promise<void> {
  if (quoteVersionsTableReady) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_rfq_quote_versions" (
        "id" text PRIMARY KEY NOT NULL,
        "rfq_id" text NOT NULL REFERENCES "03_entrega"."db_conversion_rfqs"("id") ON DELETE CASCADE,
        "version_number" integer NOT NULL,
        "is_latest" boolean NOT NULL DEFAULT true,
        "submitted_at" timestamp NOT NULL DEFAULT now(),
        "submitted_by" text,
        "submission_source" text NOT NULL DEFAULT 'supplier_portal',
        "revision_note" text,
        "supplier_erp_ref" text,
        "offered_incoterm" text,
        "conversion_currency" text DEFAULT 'EUR',
        "conversion_target_currency" text DEFAULT 'EUR',
        "conversion_exchange_rate" real DEFAULT 1,
        "flange_currency" text DEFAULT 'EUR',
        "flange_exchange_rate" real DEFAULT 1,
        "quote_validity_days" integer,
        "quote_valid_until" text,
        "direct_buy_total" real NOT NULL DEFAULT 0,
        "handling_fee_amount" real NOT NULL DEFAULT 0,
        "conversion_total" real NOT NULL DEFAULT 0,
        "additional_costs_total" real NOT NULL DEFAULT 0,
        "tower_cost" real NOT NULL DEFAULT 0,
        "total_landed_cost" real NOT NULL DEFAULT 0,
        "snapshot" jsonb NOT NULL
      );
    `);
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS "idx_rfq_quote_versions_rfq_ver"
        ON "03_entrega"."db_conversion_rfq_quote_versions" ("rfq_id", "version_number");
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS "idx_rfq_quote_versions_submitted_at"
        ON "03_entrega"."db_conversion_rfq_quote_versions" ("submitted_at" DESC);
    `);
    quoteVersionsTableReady = true;
  } catch (err) {
    console.warn("Could not ensure db_conversion_rfq_quote_versions table:", err);
  }
}

export interface RecordQuotationVersionInput {
  rfqId: string;
  submittedAtIso: string;
  submittedBy: string | null;
  submissionSource: "supplier_portal" | "internal_simulator" | "legacy_backfill";
  revisionNote?: string | null;
  supplierErpRef?: string | null;
  offeredIncoterm?: string | null;
  conversionCurrency?: string | null;
  conversionTargetCurrency?: string | null;
  conversionExchangeRate?: number | null;
  flangeCurrency?: string | null;
  flangeExchangeRate?: number | null;
  quoteValidityDays?: number | null;
  quoteValidUntil?: string | null;
  directBuyTotal: number;
  handlingFeeAmount: number;
  conversionTotal: number;
  towerCost: number;
  totalLandedCost: number;
  conversionItems: RfqQuoteVersionConversionItem[];
  additionalCosts: AdditionalCostItem[];
  internalsContracts?: unknown;
  proposedSchedule?: SupplierScheduleProposal | null;
  grossSteelTonnage?: number | null;
  hasDiscount?: boolean;
  discountTerms?: string | null;
  steelTariff?: string | null;
  project: string;
  manufacturer: string;
  model: string;
  qty: number;
  drawingSnapshot?: RfqDrawingSnapshot | null;
  tcoSnapshot?: unknown;
}

function extractTcoFile(tcoSnapshot: unknown): string | null {
  if (!tcoSnapshot || typeof tcoSnapshot !== "object") return null;
  const tcoFile = (tcoSnapshot as { tcoFile?: unknown }).tcoFile;
  return typeof tcoFile === "string" && tcoFile.trim() ? tcoFile.trim() : null;
}

/**
 * Persists an immutable submitted quotation version (v1, v2, v3...) in PostgreSQL.
 * MUST ONLY be called when an official quotation is actually submitted — NEVER on dispatch,
 * draft save, or revision request.
 */
export async function recordSubmittedQuotationVersion(
  input: RecordQuotationVersionInput
): Promise<{ id: string; versionNumber: number }> {
  await ensureRfqQuoteVersionsTable();

  const existingRows = await db
    .select({
      id: dbConversionRfqQuoteVersions.id,
      versionNumber: dbConversionRfqQuoteVersions.versionNumber,
    })
    .from(dbConversionRfqQuoteVersions)
    .where(eq(dbConversionRfqQuoteVersions.rfqId, input.rfqId));

  const nextVersion = computeNextQuotationVersionNumber(
    existingRows.map((r) => Number(r.versionNumber) || 0)
  );

  if (existingRows.length > 0) {
    await db
      .update(dbConversionRfqQuoteVersions)
      .set({ isLatest: false })
      .where(eq(dbConversionRfqQuoteVersions.rfqId, input.rfqId));
  }

  const additionalSummary = summarizeAdditionalCosts(
    input.additionalCosts,
    Math.max(1, Number(input.qty) || 1)
  );
  const internalsDeviations = extractInternalsDeviationsFromContracts(input.internalsContracts);

  const snapshot: RfqQuoteVersionSnapshot = {
    project: input.project,
    manufacturer: input.manufacturer,
    model: input.model,
    qty: Math.max(1, Number(input.qty) || 1),
    grossSteelTonnage:
      input.grossSteelTonnage !== undefined && input.grossSteelTonnage !== null
        ? Number(input.grossSteelTonnage)
        : null,
    hasDiscount: Boolean(input.hasDiscount),
    discountTerms: input.discountTerms ?? null,
    steelTariff: input.steelTariff ?? null,
    conversionItems: input.conversionItems.map((item) => ({
      name: item.name,
      category: item.category ?? null,
      localCost: item.localCost !== undefined && item.localCost !== null ? Number(item.localCost) : null,
      cost: Number(item.cost) || 0,
      comments: item.comments ?? null,
      isDynamicOther: Boolean(item.isDynamicOther),
    })),
    additionalCosts: input.additionalCosts,
    internalsDeviations,
    proposedSchedule: input.proposedSchedule ?? null,
    drawingSummary: formatDrawingSnapshotSummary(input.drawingSnapshot ?? null),
    tcoFile: extractTcoFile(input.tcoSnapshot),
  };

  const id = crypto.randomUUID();

  await db.insert(dbConversionRfqQuoteVersions).values({
    id,
    rfqId: input.rfqId,
    versionNumber: nextVersion,
    isLatest: true,
    submittedAt: input.submittedAtIso,
    submittedBy: input.submittedBy ?? null,
    submissionSource: input.submissionSource,
    revisionNote: input.revisionNote ?? null,
    supplierErpRef: input.supplierErpRef ?? null,
    offeredIncoterm: input.offeredIncoterm ?? null,
    conversionCurrency: input.conversionCurrency ?? "EUR",
    conversionTargetCurrency: input.conversionTargetCurrency ?? "EUR",
    conversionExchangeRate:
      input.conversionExchangeRate !== undefined && input.conversionExchangeRate !== null
        ? Number(input.conversionExchangeRate)
        : 1.0,
    flangeCurrency: input.flangeCurrency ?? "EUR",
    flangeExchangeRate:
      input.flangeExchangeRate !== undefined && input.flangeExchangeRate !== null
        ? Number(input.flangeExchangeRate)
        : 1.0,
    quoteValidityDays: input.quoteValidityDays ?? null,
    quoteValidUntil: input.quoteValidUntil ?? null,
    directBuyTotal: Number(input.directBuyTotal) || 0,
    handlingFeeAmount: Number(input.handlingFeeAmount) || 0,
    conversionTotal: Number(input.conversionTotal) || 0,
    additionalCostsTotal: additionalSummary.totalPerTower,
    towerCost: Number(input.towerCost) || 0,
    totalLandedCost: Number(input.totalLandedCost) || 0,
    snapshot,
  });

  return { id, versionNumber: nextVersion };
}

/**
 * Backfills legacy already-submitted RFQs (status in Cotizado/Adjudicado or submittedAt != null)
 * as v1 strictly if they do not yet have any version record. Pending/Draft RFQs are NEVER backfilled.
 */
export async function backfillLegacySubmittedQuotations(): Promise<number> {
  await ensureRfqQuoteVersionsTable();

  const allRfqs = await db.select().from(dbConversionRfqs);
  const existingVersionRfqRows = await db
    .select({ rfqId: dbConversionRfqQuoteVersions.rfqId })
    .from(dbConversionRfqQuoteVersions);
  const rfqsWithVersions = new Set(existingVersionRfqRows.map((r) => r.rfqId));

  const legacySubmitted = allRfqs.filter((r) => {
    if (rfqsWithVersions.has(r.id)) return false;
    const isSubmittedStatus = r.status === "Cotizado" || r.status === "Adjudicado";
    const hasSubmittedTimestamp = Boolean(r.submittedAt && String(r.submittedAt).trim());
    return isSubmittedStatus || hasSubmittedTimestamp;
  });

  if (legacySubmitted.length === 0) return 0;

  const targetIds = legacySubmitted.map((r) => r.id);
  const [bomRows, convRows] = await Promise.all([
    db
      .select()
      .from(dbConversionRfqBomItems)
      .where(inArray(dbConversionRfqBomItems.rfqId, targetIds)),
    db
      .select()
      .from(dbConversionRfqConversionItems)
      .where(inArray(dbConversionRfqConversionItems.rfqId, targetIds))
      .orderBy(asc(dbConversionRfqConversionItems.sortOrder)),
  ]);

  let inserted = 0;
  for (const rfq of legacySubmitted) {
    const rfqBom = bomRows.filter((b) => b.rfqId === rfq.id);
    const rfqConv = convRows.filter((c) => c.rfqId === rfq.id);
    const directBuyTotal = rfqBom.reduce((s, b) => s + (Number(b.totalPrice) || 0), 0);
    const conversionTotal = rfqConv.reduce((s, c) => s + (Number(c.cost) || 0), 0);
    const feeRate = Number(rfq.handlingFeeRate) || 0.02;
    const handlingFeeAmount =
      rfq.handlingFeeAmount !== null && rfq.handlingFeeAmount !== undefined
        ? Number(rfq.handlingFeeAmount)
        : directBuyTotal * feeRate;
    const towerCost =
      rfq.towerCost !== null && rfq.towerCost !== undefined
        ? Number(rfq.towerCost)
        : directBuyTotal + handlingFeeAmount + conversionTotal;
    const totalLandedCost =
      rfq.totalLandedCost !== null && rfq.totalLandedCost !== undefined
        ? Number(rfq.totalLandedCost)
        : towerCost + (Number(rfq.towerTransportCost) || 0);

    const submittedAtIso =
      rfq.submittedAt && String(rfq.submittedAt).trim()
        ? new Date(rfq.submittedAt).toISOString()
        : rfq.date
          ? new Date(rfq.date).toISOString()
          : new Date().toISOString();

    await recordSubmittedQuotationVersion({
      rfqId: rfq.id,
      submittedAtIso,
      submittedBy: rfq.dispatchedToEmail || rfq.manufacturerName || "Supplier (External)",
      submissionSource: "legacy_backfill",
      revisionNote: "Initial submitted quotation (retained baseline)",
      supplierErpRef: rfq.supplierErpRef ?? null,
      offeredIncoterm: rfq.offeredIncoterm ?? null,
      conversionCurrency: rfq.conversionCurrency ?? "EUR",
      conversionTargetCurrency: rfq.conversionTargetCurrency ?? "EUR",
      conversionExchangeRate: rfq.conversionExchangeRate ?? 1.0,
      flangeCurrency: rfq.flangeCurrency ?? "EUR",
      flangeExchangeRate: rfq.flangeExchangeRate ?? 1.0,
      quoteValidityDays: rfq.quoteValidityDays ?? null,
      quoteValidUntil: rfq.quoteValidUntil ?? null,
      directBuyTotal,
      handlingFeeAmount,
      conversionTotal,
      towerCost,
      totalLandedCost,
      conversionItems: rfqConv.map((c) => ({
        name: c.name,
        cost: Number(c.cost) || 0,
        comments: c.comments ?? null,
      })),
      additionalCosts: Array.isArray(rfq.additionalCosts) ? rfq.additionalCosts : [],
      internalsContracts: rfq.internalsContracts,
      proposedSchedule: (rfq.proposedSchedule as SupplierScheduleProposal | null) ?? null,
      grossSteelTonnage: rfq.grossSteelTonnage ?? null,
      hasDiscount: Boolean(rfq.hasDiscount),
      discountTerms: rfq.discountTerms ?? null,
      steelTariff: rfq.steelTariff ?? null,
      project: rfq.project || "Unknown Project",
      manufacturer: rfq.manufacturerName || "Unknown Supplier",
      model: rfq.model || "Unknown Model",
      qty: Number(rfq.qty) || 1,
      drawingSnapshot: (rfq.drawingSnapshot as RfqDrawingSnapshot | null) ?? null,
      tcoSnapshot: rfq.tcoSnapshot ?? null,
    });
    inserted++;
  }

  return inserted;
}

function mapVersionRow(
  row: typeof dbConversionRfqQuoteVersions.$inferSelect,
  rfqMap: Map<string, typeof dbConversionRfqs.$inferSelect>,
  countByRfq: Map<string, number>
): RfqQuotationVersionRecord {
  const parent = rfqMap.get(row.rfqId);
  const snap = row.snapshot as RfqQuoteVersionSnapshot;
  return {
    id: row.id,
    rfqId: row.rfqId,
    versionNumber: Number(row.versionNumber) || 1,
    isLatest: Boolean(row.isLatest),
    submittedAt: String(row.submittedAt),
    submittedBy: row.submittedBy ?? null,
    submissionSource: row.submissionSource || "supplier_portal",
    revisionNote: row.revisionNote ?? null,
    supplierErpRef: row.supplierErpRef ?? null,
    offeredIncoterm: row.offeredIncoterm ?? null,
    conversionCurrency: row.conversionCurrency ?? "EUR",
    conversionTargetCurrency: row.conversionTargetCurrency ?? "EUR",
    conversionExchangeRate: row.conversionExchangeRate ?? 1.0,
    flangeCurrency: row.flangeCurrency ?? "EUR",
    flangeExchangeRate: row.flangeExchangeRate ?? 1.0,
    quoteValidityDays: row.quoteValidityDays ?? null,
    quoteValidUntil: row.quoteValidUntil ?? null,
    directBuyTotal: Number(row.directBuyTotal) || 0,
    handlingFeeAmount: Number(row.handlingFeeAmount) || 0,
    conversionTotal: Number(row.conversionTotal) || 0,
    additionalCostsTotal: Number(row.additionalCostsTotal) || 0,
    towerCost: Number(row.towerCost) || 0,
    totalLandedCost: Number(row.totalLandedCost) || 0,
    snapshot: snap,
    project: parent?.project || snap?.project || "—",
    manufacturer: parent?.manufacturerName || snap?.manufacturer || "—",
    model: parent?.model || snap?.model || "—",
    qty: Number(parent?.qty || snap?.qty || 1),
    rfqStatus: parent?.status || "Cotizado",
    totalVersionsForRfq: countByRfq.get(row.rfqId) || 1,
  };
}

export async function listQuoteVersionsForRfq(
  rfqId: string
): Promise<RfqQuotationVersionRecord[]> {
  await backfillLegacySubmittedQuotations();

  const [rows, parentRows] = await Promise.all([
    db
      .select()
      .from(dbConversionRfqQuoteVersions)
      .where(eq(dbConversionRfqQuoteVersions.rfqId, rfqId))
      .orderBy(desc(dbConversionRfqQuoteVersions.versionNumber)),
    db
      .select()
      .from(dbConversionRfqs)
      .where(eq(dbConversionRfqs.id, rfqId))
      .limit(1),
  ]);

  const rfqMap = new Map<string, typeof dbConversionRfqs.$inferSelect>();
  if (parentRows[0]) rfqMap.set(parentRows[0].id, parentRows[0]);
  const countByRfq = new Map<string, number>([[rfqId, rows.length]]);

  return rows.map((r) => mapVersionRow(r, rfqMap, countByRfq));
}

export async function listAllSubmittedQuotationVersions(): Promise<RfqQuotationVersionRecord[]> {
  await backfillLegacySubmittedQuotations();

  const [rows, allRfqs] = await Promise.all([
    db
      .select()
      .from(dbConversionRfqQuoteVersions)
      .orderBy(
        desc(dbConversionRfqQuoteVersions.submittedAt),
        desc(dbConversionRfqQuoteVersions.versionNumber)
      ),
    db.select().from(dbConversionRfqs),
  ]);

  const rfqMap = new Map<string, typeof dbConversionRfqs.$inferSelect>(
    allRfqs.map((r) => [r.id, r])
  );
  const countByRfq = new Map<string, number>();
  for (const r of rows) {
    countByRfq.set(r.rfqId, (countByRfq.get(r.rfqId) || 0) + 1);
  }

  return rows.map((r) => mapVersionRow(r, rfqMap, countByRfq));
}

export async function getQuoteVersionCountsByRfqId(): Promise<Map<string, number>> {
  await ensureRfqQuoteVersionsTable();
  const rows = await db
    .select({
      rfqId: dbConversionRfqQuoteVersions.rfqId,
    })
    .from(dbConversionRfqQuoteVersions);

  const counts = new Map<string, number>();
  for (const r of rows) {
    counts.set(r.rfqId, (counts.get(r.rfqId) || 0) + 1);
  }
  return counts;
}
