import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { notifyLogisticsTeam, LOGISTICS_TEAM_RECIPIENTS } from "./logistics";
import {
  dbConversionRfqs,
  dbConversionRfqBomItems,
  dbConversionRfqConversionItems,
  dbConversionRfqAuditLog,
  dbConversionProjects,
  dbConversionManufacturerContacts,
  dbMasterSchedule03Entrega,
  dbProjectTowerProductionSchedules,
  dbFlangesContracts,
  dbInternalsContracts,
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbInternalsLogisticsContracts,
  dbInternalsLogisticsTiers,
  dbInternalsMarketIndices,
  dbUserNotifications,
} from "@/db/migrations/schema";
import { eq, desc, and, asc, or, sql } from "drizzle-orm";
import { z } from "zod";
import { lookupTcoRecord } from "./tco";
import { BASE_CONVERSION_ITEMS, ensureCanonicalConversionItems } from "@/lib/constants";
import { computeQuoteValidUntil, parseQuoteValidityDays } from "@/lib/quote-validity";
import { shouldDispatchLogisticsForRfq } from "@/lib/rfq-dispatch-mode";
import { ensureLogisticsRfqRoutingSchema } from "@/server/tower-logistics-service";
import {
  MAX_ADDITIONAL_COST_LINES,
  sanitizeAdditionalCosts,
  summarizeAdditionalCosts,
  type AdditionalCostItem,
} from "@/lib/additional-costs";
import {
  buildDrawingSnapshotFromMap,
  compareSnapshotsAgainstCurrentCatalog,
  extractModelNamesFromRfqModelString,
  formatDrawingSnapshotSummary,
  isRfqSnapshotFrozen,
  lookupDrawingInSnapshot,
  resolveImmutableSnapshotsOnSave,
  type RfqDrawingSnapshot,
  type TcoSnapshotLike,
} from "@/lib/rfq-snapshots";
import { getSteelContracts } from "./steel-contracts";
import {
  resolveTowerDrawingsByModelNames,
  type TowerDrawingResolution,
} from "@/server/tower-drawings";
import {
  backfillLegacySubmittedQuotations,
  getQuoteVersionCountsByRfqId,
  listAllSubmittedQuotationVersions,
  listQuoteVersionsForRfq,
  recordSubmittedQuotationVersion,
} from "@/server/rfq-quote-versions";
import {
  completeTmDeviationSubmission,
  ensureCostDeviationsSchema,
  getActiveDeviationForRfq,
} from "@/server/cost-deviation-service";
import type { RfqQuotationVersionRecord } from "@/lib/rfq-quote-versions";
import { loadMtfPlateWeightsMap, resolveMtfPlateWeight } from "@/server/steel-mtf-weights";
import {
  antiDumpingPercentToFraction,
  computeDefaultGrossSteel,
  sanitizeRfqGrossSteel,
} from "@/lib/rfq-steel-tonnage";
import { sendMailWithFallback } from "@/server/mailer";
import {
  filterPricelistsForComponent,
  resolveLogisticsAgreementForLot,
  resolveMaterialCostForTower,
  resolveTowerLightingMaterialCostForTower,
  type CatalogLogisticsAgreement,
  type CatalogPricelistOption,
} from "@/lib/internals-assignment-engine";
import { isDeliveredToTmIncoterm } from "@/lib/conversion-internals-view";
import {
  generateQuotationPdf,
  buildQuotationReceiptEmailHtml,
  type QuotationPdfInternalRow,
  type QuotationPdfTcoRow,
  type QuotationPdfDoorDirectives,
  type QuotationPdfConsolidatedTotal,
} from "@/server/quotation-pdf";
import type { SupplierScheduleProposal } from "@/lib/schedule-proposal";

let quoteEmailColumnsEnsured = false;

async function ensureQuoteEmailColumns(): Promise<void> {
  if (quoteEmailColumnsEnsured) return;
  try {
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "dispatched_to_email" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "submitted_copy_email" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "supplier_erp_ref" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "draft_saved_at" timestamp`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "model_quotes" jsonb`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "proposed_schedule" jsonb`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "extension_requested_at" timestamp`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "extension_requested_days" integer`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "extension_request_reason" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "extension_request_status" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "quote_validity_days" integer`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "quote_valid_until" text`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "additional_costs" jsonb`
    );
    await db.execute(
      sql`ALTER TABLE "03_entrega"."db_conversion_rfqs" ADD COLUMN IF NOT EXISTS "drawing_snapshot" jsonb`
    );
    quoteEmailColumnsEnsured = true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[conversion-rfqs] Could not ensure email columns:", msg);
  }
}

async function resolveManufacturerEmails(
  manufacturerId: string | null | undefined,
  extraEmails: Array<string | null | undefined>
): Promise<string[]> {
  const collected: string[] = [];

  if (manufacturerId) {
    const contacts = await db
      .select({
        email: dbConversionManufacturerContacts.email,
        receivesRfq: dbConversionManufacturerContacts.receivesRfq,
      })
      .from(dbConversionManufacturerContacts)
      .where(eq(dbConversionManufacturerContacts.manufacturerId, manufacturerId));

    const rfqContacts = contacts.filter((c) => c.receivesRfq && c.email && c.email.trim());
    const chosen = rfqContacts.length > 0 ? rfqContacts : contacts.filter((c) => c.email && c.email.trim());
    for (const c of chosen) {
      if (c.email) collected.push(c.email.trim());
    }
  }

  for (const extra of extraEmails) {
    if (!extra) continue;
    for (const part of extra.split(/[,;]+/)) {
      const cleaned = part.trim();
      if (cleaned && cleaned.includes("@")) {
        collected.push(cleaned);
      }
    }
  }

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const email of collected) {
    const key = email.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(email);
    }
  }
  return unique;
}

export const getConversionRfqs = createServerFn({ method: "GET" }).handler(async () => {
  await ensureQuoteEmailColumns();
  await ensureCostDeviationsSchema();
  await ensureLogisticsRfqRoutingSchema();
  const [rfqs, projs] = await Promise.all([
    db.select().from(dbConversionRfqs).orderBy(desc(dbConversionRfqs.createdAt)),
    db.select({ projectName: dbConversionProjects.projectName, qtyTowers: dbConversionProjects.qtyTowers }).from(dbConversionProjects),
  ]);
  const projsMap = new Map(projs.map((p) => [p.projectName, p.qtyTowers]));

  const bomItems = await db.select().from(dbConversionRfqBomItems);
  const convItems = await db.select().from(dbConversionRfqConversionItems);
  await backfillLegacySubmittedQuotations().catch(() => 0);
  const quoteVersionCounts = await getQuoteVersionCountsByRfqId().catch(
    () => new Map<string, number>()
  );

  const allModelNames = Array.from(
    new Set(rfqs.flatMap((rfq) => extractModelNamesFromRfqModelString(rfq.model)))
  );
  const currentDrawingsMap = await resolveTowerDrawingsByModelNames(allModelNames).catch(() => ({}));

  return rfqs.map((rfq) => {
    const projectMaxTowers = projsMap.get(rfq.project ?? "") ?? null;
    const safeQty = projectMaxTowers !== null && projectMaxTowers > 0
      ? Math.min(rfq.qty ?? 0, projectMaxTowers)
      : (rfq.qty ?? 0);

    const frozen = isRfqSnapshotFrozen(rfq);
    const liveTco = rfq.project ? lookupTcoRecord(rfq.project) : null;
    const frozenTco = (rfq.tcoSnapshot as TcoSnapshotLike | null) ?? null;
    const rfqModelNames = extractModelNamesFromRfqModelString(rfq.model);
    const liveDrawing = buildDrawingSnapshotFromMap(rfqModelNames, currentDrawingsMap);
    const frozenDrawing = (rfq.drawingSnapshot as RfqDrawingSnapshot | null) ?? null;
    const effectiveDrawing = frozenDrawing ?? liveDrawing;
    const catalogUpdateAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: frozen,
      sentTco: frozenTco,
      currentTco: liveTco,
      sentDrawing: frozenDrawing,
      currentDrawing: liveDrawing,
    });

    return {
      id: rfq.id,
      project: rfq.project ?? "",
      manufacturer: rfq.manufacturerName ?? "",
      manufacturerId: rfq.manufacturerId ?? "",
      status: rfq.status ?? "Pendiente",
      capable: rfq.capable ?? null,
      date: rfq.date ?? "",
      rejectionReason: rfq.rejectionReason ?? undefined,
      model: rfq.model ?? "",
      qty: safeQty,
    steel: rfq.steelTonnage ?? 0,
    grossSteel: sanitizeRfqGrossSteel(rfq.steelTonnage, rfq.grossSteelTonnage),
    scrapRate: rfq.steelTonnage && rfq.steelTonnage > 0
      ? Number(
          (
            ((sanitizeRfqGrossSteel(rfq.steelTonnage, rfq.grossSteelTonnage) - rfq.steelTonnage) /
              rfq.steelTonnage) *
            100
          ).toFixed(1)
        )
      : 3.0,
    flanges: rfq.flangesTonnage ?? 0,
    flangeCurrency: rfq.flangeCurrency ?? "EUR",
    flangeExchangeRate: rfq.flangeExchangeRate ?? 1.0,
    steelProvider: rfq.steelProvider ?? "",
    steelContract: rfq.steelContract ?? "",
    steelContracts: (rfq.steelContracts as any[]) ?? [],
    flangesProvider: rfq.flangesProvider ?? "",
    flangesContract: rfq.flangesContract ?? "",
    flangesContracts: (rfq.flangesContracts as any[]) ?? [],
    doorFramesProvider: rfq.doorFramesProvider ?? "",
    doorFramesContract: rfq.doorFramesContract ?? "",
    doorFramesContracts: (rfq.doorFramesContracts as any[]) ?? [],
    internalsProvider: rfq.internalsProvider ?? "",
    internalsContract: rfq.internalsContract ?? "",
    internalsContracts: (rfq.internalsContracts as any[]) ?? [],
    conversionContract: rfq.conversionContract ?? "SPOT",
    conversionCurrency: rfq.conversionCurrency ?? "EUR",
    conversionTargetCurrency: rfq.conversionTargetCurrency ?? "EUR",
    conversionExchangeRate: Number(rfq.conversionExchangeRate) || 1.0,
    steelPortOfEntry: rfq.steelPortOfEntry ?? "Rotterdam / Bilbao Port",
    steelExchangeRate: rfq.steelExchangeRate ?? 1.0,
    steelLogisticCost: rfq.steelLogisticCost ?? 200.0,
    steelIncoterm: rfq.steelIncoterm ?? "FCA",
    steelHandlingFeeRate: rfq.steelHandlingFeeRate ?? 0.02,
    steelAntiDumping: rfq.steelAntiDumping ?? 0.0,
    steelTariff: rfq.steelTariff ?? "0.0%",
    logisticsCostLadder: rfq.logisticsCostLadder ?? 0,
    logisticsCostPlatform: rfq.logisticsCostPlatform ?? 0,
    logisticsCostLift: rfq.logisticsCostLift ?? 0,
    handlingFeeRate: Number(rfq.handlingFeeRate) || 0.02,
    handlingFeeAmount: Number(rfq.handlingFeeAmount) || 0,
    towerTransportCost: Number(rfq.towerTransportCost) || 0,
    destinationPort: rfq.destinationPort ?? "",
    offeredIncoterm: rfq.offeredIncoterm ?? "FCA",
    discountTerms: rfq.discountTerms ?? "",
    hasDiscount: Boolean(rfq.hasDiscount),
    paintingSystem: rfq.paintingSystem ?? "C4",
    partialScopeNotes: rfq.partialScopeNotes ?? "",
    towerCost: Number(rfq.towerCost) || 0,
    totalLandedCost: Number(rfq.totalLandedCost) || 0,
    variantLabel: rfq.variantLabel ?? undefined,
    variantGroupId: rfq.variantGroupId ?? undefined,
    prefillMatchTier: rfq.prefillMatchTier ?? undefined,
    prefillSourceRfqId: rfq.prefillSourceRfqId ?? undefined,
    prefillSourceProject: rfq.prefillSourceProject ?? undefined,
    prefillSourceDate: rfq.prefillSourceDate ?? undefined,
    consolidatedBOM: bomItems.filter((b) => b.rfqId === rfq.id).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map((b) => ({ id: b.id, name: b.name, type: b.type, qty: b.qty ?? 0, unitPrice: b.unitPrice ?? 0, totalPrice: b.totalPrice ?? 0, currency: b.currency ?? "EUR", assignedContractId: b.assignedContractId ?? undefined })),
    conversionItems: ensureCanonicalConversionItems(
      convItems
        .filter((c) => c.rfqId === rfq.id)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((c) => ({ id: c.id, name: c.name, cost: c.cost ?? 0, comments: c.comments ?? null })),
      rfq.id
    ),
    tcoData: (rfq.tcoSnapshot as any) ?? liveTco,
    tcoSnapshot: (rfq.tcoSnapshot as any) ?? undefined,
    drawingSnapshot: effectiveDrawing,
    drawingSummary: formatDrawingSnapshotSummary(effectiveDrawing),
    isSnapshotFrozen: frozen,
    catalogUpdateAlert,
    accessToken: rfq.accessToken ?? undefined,
    tokenExpiresAt: rfq.tokenExpiresAt ?? undefined,
    extensionRequestedAt: rfq.extensionRequestedAt ?? undefined,
    extensionRequestedDays: rfq.extensionRequestedDays ?? undefined,
    extensionRequestReason: rfq.extensionRequestReason ?? undefined,
    extensionRequestStatus: rfq.extensionRequestStatus ?? undefined,
    dispatchedToEmail: rfq.dispatchedToEmail ?? undefined,
    submittedAt: rfq.submittedAt ?? undefined,
    quoteValidityDays: rfq.quoteValidityDays ?? null,
    quoteValidUntil: rfq.quoteValidUntil ?? null,
    additionalCosts: sanitizeAdditionalCosts(
      (rfq.additionalCosts as AdditionalCostItem[] | null | undefined) ?? []
    ),
    proposedSchedule: (rfq.proposedSchedule as SupplierScheduleProposal | null) ?? null,
    quoteVersionCount: quoteVersionCounts.get(rfq.id) ?? 0,
    activeDeviationId: rfq.activeDeviationId ?? null,
    unlockedEditScopes: Array.isArray(rfq.unlockedEditScopes) ? rfq.unlockedEditScopes : null,
    includeLogistics: rfq.includeLogistics !== false,
    };
  });
});

export interface HistoricalBaselineResult {
  found: boolean;
  tier?: "cra" | "spot" | "exact" | "workshop";
  contractReference?: string;
  sourceRfqId?: string;
  sourceProject?: string;
  sourceDate?: string;
  grossSteelTonnage?: number;
  flangeCurrency?: string;
  flangeExchangeRate?: number;
  offeredIncoterm?: string;
  hasDiscount?: boolean;
  discountTerms?: string;
  conversionItems?: { id?: string; name: string; cost: number; sortOrder?: number }[];
  totalConversionCostPerTower?: number;
  explanation?: string;
}

function normalizeModelName(m?: string | null): string {
  if (!m) return "";
  return m
    .toLowerCase()
    .replace(/^tower\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function lookupConversionHistoricalBaselineInternal(criteria: {
  manufacturerId?: string | null;
  manufacturerName?: string | null;
  model?: string | null;
  paintingSystem?: string | null;
  destinationPort?: string | null;
  project?: string | null;
  excludeRfqId?: string | null;
}): Promise<HistoricalBaselineResult> {
  const modelToMatch = criteria.model?.trim();
  if (!modelToMatch) {
    return { found: false };
  }
  const normTargetModel = normalizeModelName(modelToMatch);

  // 1. Fetch all potential matching quotes for this supplier
  // Status must be real completed or in-review quote: 'Cotizado', 'Adjudicado', or 'En Revisión'
  const allRfqs = await db.select().from(dbConversionRfqs)
    .orderBy(desc(dbConversionRfqs.submittedAt), desc(dbConversionRfqs.date), desc(dbConversionRfqs.createdAt));

  const validStatuses = new Set(["Cotizado", "Adjudicado", "En Revisión"]);
  const mId = criteria.manufacturerId?.trim().toLowerCase();
  const mName = criteria.manufacturerName?.trim().toLowerCase();
  const targetPaint = (criteria.paintingSystem || "C4").trim().toUpperCase();

  const candidateRfqs = allRfqs.filter((r) => {
    if (criteria.excludeRfqId && r.id === criteria.excludeRfqId) return false;
    if (!validStatuses.has(r.status ?? "")) return false;

    // Model comparison (exact or normalized match)
    const normCandModel = normalizeModelName(r.model);
    if (normCandModel !== normTargetModel && r.model !== modelToMatch) {
      return false;
    }

    // Supplier match
    const candId = r.manufacturerId?.trim().toLowerCase();
    const candName = r.manufacturerName?.trim().toLowerCase();
    const sameId = mId && candId && candId === mId;
    const sameName = mName && candName && candName === mName;
    if (!sameId && !sameName) return false;

    // Painting spec comparison (C3/C4 vs C4/C5M)
    const candPaint = (r.paintingSystem || "C4").trim().toUpperCase();
    if (candPaint !== targetPaint) return false;

    // Check age: ignore quotes older than 12 months (365 days)
    if (r.date) {
      const quoteTime = new Date(r.date).getTime();
      const ageDays = (Date.now() - quoteTime) / (1000 * 3600 * 24);
      if (!isNaN(ageDays) && ageDays > 365) return false;
    }

    return true;
  });

  if (candidateRfqs.length === 0) {
    return { found: false };
  }

  // 2. Select best candidate: prioritize active CRA contract rates, otherwise latest SPOT quote
  // Per stakeholder specification:
  // - Delivery is strictly FCA at fabricator's workshop gate; destination country is irrelevant.
  // - Conversion cost is based on contracts (CRA) or SPOT reference.
  const craCandidate = candidateRfqs.find((c) => c.conversionContract && c.conversionContract.toUpperCase().startsWith("CRA"));
  const bestCandidate = craCandidate || candidateRfqs[0];
  const isCra = Boolean(craCandidate);
  const contractRef = bestCandidate.conversionContract || (isCra ? "CRA Contract" : "SPOT");

  // Fetch conversion items for the matched baseline quote
  const rawConvItems = await db.select().from(dbConversionRfqConversionItems)
    .where(eq(dbConversionRfqConversionItems.rfqId, bestCandidate.id))
    .orderBy(dbConversionRfqConversionItems.sortOrder);

  // All conversion fabrication concepts are 100% prefilled under Incoterm FCA
  const processedItems = rawConvItems.map((item) => ({
    name: item.name,
    cost: Number(item.cost) || 0,
    sortOrder: Number(item.sortOrder) || 0
  }));

  const totalConv = processedItems.reduce((acc, it) => acc + it.cost, 0);

  return {
    found: true,
    tier: isCra ? "cra" : "spot",
    contractReference: contractRef,
    sourceRfqId: bestCandidate.id,
    sourceProject: bestCandidate.project ?? undefined,
    sourceDate: bestCandidate.date ?? undefined,
    grossSteelTonnage: Number(bestCandidate.grossSteelTonnage) || undefined,
    flangeCurrency: bestCandidate.flangeCurrency ?? undefined,
    flangeExchangeRate: Number(bestCandidate.flangeExchangeRate) || undefined,
    offeredIncoterm: "FCA",
    hasDiscount: Boolean(bestCandidate.hasDiscount),
    discountTerms: bestCandidate.discountTerms ?? undefined,
    conversionItems: processedItems,
    totalConversionCostPerTower: totalConv,
    explanation: isCra
      ? `CRA Agreement baseline (${contractRef}): 100% pre-filled from active contract rates for ${modelToMatch} (${targetPaint}) — Delivery FCA (Workshop Gate).`
      : `Historical SPOT baseline (${bestCandidate.project}, ${bestCandidate.date}): 100% pre-filled for ${modelToMatch} (${targetPaint}) — Delivery FCA (Workshop Gate).`
  };
}

export const findConversionHistoricalBaseline = createServerFn({ method: "POST" })
  .inputValidator((d: {
    manufacturerId?: string;
    manufacturerName?: string;
    model: string;
    paintingSystem?: string;
    destinationPort?: string;
    project?: string;
    excludeRfqId?: string;
  }) => d)
  .handler(async ({ data }) => {
    return await lookupConversionHistoricalBaselineInternal(data);
  });

export const createConversionRfq = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  await ensureLogisticsRfqRoutingSchema();
  const isDraft = data.status === "Borrador";
  let requestedQty = Number(data.qty) || 0;
  if (!isDraft && requestedQty <= 0) {
    throw new Error("Cannot create RFQ: quantity must be at least 1 WTG.");
  }
  const projectRecord = (await db.select().from(dbConversionProjects).where(eq(dbConversionProjects.projectName, data.project)).limit(1))[0];
  if (projectRecord && projectRecord.qtyTowers && projectRecord.qtyTowers > 0) {
    if (requestedQty > projectRecord.qtyTowers) {
      throw new Error(`Cannot create RFQ: requested quantity (${requestedQty} WTG) cannot exceed total project volume (${projectRecord.qtyTowers} WTG).`);
    }
  }

  const valuesToSave: any = {
    id: data.id,
    project: data.project,
    manufacturerId: data.manufacturerId ?? null,
    manufacturerName: data.manufacturerName || (isDraft ? "Draft (Pending Supplier)" : "Pending Supplier"),
    status: data.status || "Pendiente",
    capable: null,
    date: data.date || new Date().toISOString().split("T")[0],
    model: data.model ?? null,
    qty: requestedQty,
    steelTonnage: data.steelTonnage ?? 0,
    grossSteelTonnage: sanitizeRfqGrossSteel(data.steelTonnage, data.grossSteelTonnage),
    flangesTonnage: data.flangesTonnage ?? 0,
    flangeCurrency: data.flangeCurrency ?? "EUR",
    flangeExchangeRate: data.flangeExchangeRate ?? 1.0,
    steelProvider: data.steelProvider ?? null,
    steelContract: data.steelContract ?? null,
    steelContracts: data.steelContracts ?? null,
    flangesProvider: data.flangesProvider ?? null,
    flangesContract: data.flangesContract ?? null,
    flangesContracts: data.flangesContracts ?? null,
    doorFramesProvider: data.doorFramesProvider ?? null,
    doorFramesContract: data.doorFramesContract ?? null,
    doorFramesContracts: data.doorFramesContracts ?? null,
    internalsProvider: data.internalsProvider ?? null,
    internalsContract: data.internalsContract ?? null,
    internalsContracts: data.internalsContracts ?? null,
    logisticsCostLadder: data.logisticsCostLadder ?? 0,
    logisticsCostPlatform: data.logisticsCostPlatform ?? 0,
    logisticsCostLift: data.logisticsCostLift ?? 0,
    handlingFeeRate: data.handlingFeeRate ?? 0.02,
    handlingFeeAmount: data.handlingFeeAmount ?? 0,
    towerTransportCost: data.towerTransportCost ?? 0,
    destinationPort: data.destinationPort ?? null,
    conversionContract: data.conversionContract ?? "SPOT",
    steelPortOfEntry: data.steelPortOfEntry ?? "Rotterdam / Bilbao Port",
    steelExchangeRate: data.steelExchangeRate ?? 1.0,
    steelLogisticCost: data.steelLogisticCost ?? 200.0,
    steelIncoterm: data.steelIncoterm ?? "FCA",
    steelHandlingFeeRate: data.steelHandlingFeeRate ?? 0.02,
    steelAntiDumping: data.steelAntiDumping ?? 0.0,
    steelTariff: data.steelTariff ?? "0.0%",
    offeredIncoterm: data.offeredIncoterm ?? "FCA",
    discountTerms: data.discountTerms ?? null,
    hasDiscount: data.hasDiscount ?? false,
    paintingSystem: data.paintingSystem ?? "C4",
    partialScopeNotes: data.partialScopeNotes ?? null,
    variantLabel: data.variantLabel ?? null,
    variantGroupId: data.variantGroupId ?? null,
    prefillMatchTier: data.prefillMatchTier ?? null,
    prefillSourceRfqId: data.prefillSourceRfqId ?? null,
    prefillSourceProject: data.prefillSourceProject ?? null,
    prefillSourceDate: data.prefillSourceDate ?? null,
    towerCost: data.towerCost ?? 0,
    totalLandedCost: data.totalLandedCost ?? 0,
    includeLogistics: data.includeLogistics !== false,
    tcoSnapshot: data.tcoSnapshot ?? (data.project ? lookupTcoRecord(data.project) : null),
    createdAt: new Date().toISOString().split("T")[0]
  };

  // Organic Historical Baseline Auto-Prefill:
  // If conversion items are unquoted (0 total cost) and not explicitly disabled, search historical bids
  const incomingConvItems: any[] = data.conversionItems || [];
  const currentTotalConv = incomingConvItems.reduce((sum: number, c: any) => sum + (Number(c.cost) || 0), 0);

  if (currentTotalConv === 0 && valuesToSave.model && valuesToSave.manufacturerName && !valuesToSave.prefillMatchTier) {
    try {
      const baseline = await lookupConversionHistoricalBaselineInternal({
        manufacturerId: valuesToSave.manufacturerId,
        manufacturerName: valuesToSave.manufacturerName,
        model: valuesToSave.model,
        paintingSystem: valuesToSave.paintingSystem,
        destinationPort: valuesToSave.destinationPort,
        project: valuesToSave.project,
        excludeRfqId: valuesToSave.id,
      });

      if (baseline.found && baseline.conversionItems && baseline.conversionItems.length > 0) {
        valuesToSave.prefillMatchTier = baseline.tier;
        valuesToSave.prefillSourceRfqId = baseline.sourceRfqId || null;
        valuesToSave.prefillSourceProject = baseline.sourceProject || null;
        valuesToSave.prefillSourceDate = baseline.sourceDate || null;
        if (baseline.contractReference && baseline.contractReference !== "SPOT") {
          valuesToSave.conversionContract = baseline.contractReference;
        }

        const baselineMap = new Map(baseline.conversionItems.map((b) => [b.name.trim().toLowerCase(), b.cost]));
        for (const it of incomingConvItems) {
          const matched = baselineMap.get((it.name || "").trim().toLowerCase());
          if (matched !== undefined) {
            it.cost = matched;
          }
        }

        // Never copy grossSteelTonnage from a different historical RFQ lot (prevents Gross < Net corruption)
        valuesToSave.grossSteelTonnage = sanitizeRfqGrossSteel(
          valuesToSave.steelTonnage,
          valuesToSave.grossSteelTonnage
        );
        if (baseline.flangeCurrency && (!data.flangeCurrency || data.flangeCurrency === "EUR")) {
          valuesToSave.flangeCurrency = baseline.flangeCurrency;
        }
        if (baseline.flangeExchangeRate && (!data.flangeExchangeRate || data.flangeExchangeRate === 1.0)) {
          valuesToSave.flangeExchangeRate = baseline.flangeExchangeRate;
        }
        if (baseline.offeredIncoterm && (!data.offeredIncoterm || data.offeredIncoterm === "EXW")) {
          valuesToSave.offeredIncoterm = baseline.offeredIncoterm;
        }

        const directBuyTotal = (data.bomItems || []).reduce((sum: number, b: any) => sum + (Number(b.totalPrice) || 0), 0);
        const handlingFee = directBuyTotal * (Number(valuesToSave.handlingFeeRate) || 0.02);
        const prefilledConvTotal = incomingConvItems.reduce((sum: number, c: any) => sum + (Number(c.cost) || 0), 0);
        valuesToSave.towerCost = directBuyTotal + handlingFee + prefilledConvTotal;
        valuesToSave.totalLandedCost = valuesToSave.towerCost + (Number(valuesToSave.towerTransportCost) || 0);
        valuesToSave.handlingFeeAmount = handlingFee;
      }
    } catch (e) {
      console.warn("Could not lookup historical baseline for RFQ:", e);
    }
  }

  const existingRfqRow = (await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.id)).limit(1))[0];
  const isUpdateOfExisting = Boolean(existingRfqRow && !isDraft);
  const existingIsFrozen = isRfqSnapshotFrozen(existingRfqRow);

  // Resolve current engineering drawing snapshot when creating a new/draft RFQ
  // or when backfilling a legacy RFQ without one. Never overwrite frozen snapshots.
  let incomingDrawingSnapshot: RfqDrawingSnapshot | null = null;
  if (!existingIsFrozen || !existingRfqRow?.drawingSnapshot) {
    const modelNames = extractModelNamesFromRfqModelString(valuesToSave.model);
    if (modelNames.length > 0) {
      const resolvedDrawings = await resolveTowerDrawingsByModelNames(modelNames).catch(() => ({}));
      incomingDrawingSnapshot = buildDrawingSnapshotFromMap(modelNames, resolvedDrawings);
    }
  }

  const resolvedSnapshots = resolveImmutableSnapshotsOnSave({
    existingRfq: existingRfqRow
      ? {
          accessToken: existingRfqRow.accessToken,
          dispatchedToEmail: existingRfqRow.dispatchedToEmail,
          submittedAt: existingRfqRow.submittedAt,
          status: existingRfqRow.status,
          tcoSnapshot: existingRfqRow.tcoSnapshot,
          drawingSnapshot: existingRfqRow.drawingSnapshot,
        }
      : null,
    incomingTco: valuesToSave.tcoSnapshot,
    incomingDrawing: incomingDrawingSnapshot,
  });

  const finalValuesToSave = {
    ...valuesToSave,
    tcoSnapshot: resolvedSnapshots.tcoSnapshot,
    drawingSnapshot: resolvedSnapshots.drawingSnapshot,
  };

  await db.insert(dbConversionRfqs).values(finalValuesToSave).onConflictDoUpdate({
    target: dbConversionRfqs.id,
    set: {
      project: finalValuesToSave.project,
      manufacturerId: finalValuesToSave.manufacturerId,
      manufacturerName: finalValuesToSave.manufacturerName,
      status: finalValuesToSave.status,
      date: finalValuesToSave.date,
      model: finalValuesToSave.model,
      qty: finalValuesToSave.qty,
      steelTonnage: finalValuesToSave.steelTonnage,
      grossSteelTonnage: finalValuesToSave.grossSteelTonnage,
      flangesTonnage: finalValuesToSave.flangesTonnage,
      flangeCurrency: finalValuesToSave.flangeCurrency,
      flangeExchangeRate: finalValuesToSave.flangeExchangeRate,
      steelProvider: finalValuesToSave.steelProvider,
      steelContract: finalValuesToSave.steelContract,
      steelContracts: finalValuesToSave.steelContracts,
      steelPortOfEntry: finalValuesToSave.steelPortOfEntry,
      steelExchangeRate: finalValuesToSave.steelExchangeRate,
      steelLogisticCost: finalValuesToSave.steelLogisticCost,
      steelIncoterm: finalValuesToSave.steelIncoterm,
      steelHandlingFeeRate: finalValuesToSave.steelHandlingFeeRate,
      steelAntiDumping: finalValuesToSave.steelAntiDumping,
      steelTariff: finalValuesToSave.steelTariff,
      flangesProvider: finalValuesToSave.flangesProvider,
      flangesContract: finalValuesToSave.flangesContract,
      flangesContracts: finalValuesToSave.flangesContracts,
      doorFramesProvider: finalValuesToSave.doorFramesProvider,
      doorFramesContract: finalValuesToSave.doorFramesContract,
      doorFramesContracts: finalValuesToSave.doorFramesContracts,
      internalsProvider: finalValuesToSave.internalsProvider,
      internalsContract: finalValuesToSave.internalsContract,
      internalsContracts: finalValuesToSave.internalsContracts,
      handlingFeeRate: finalValuesToSave.handlingFeeRate,
      handlingFeeAmount: finalValuesToSave.handlingFeeAmount,
      towerTransportCost: finalValuesToSave.towerTransportCost,
      destinationPort: finalValuesToSave.destinationPort,
      paintingSystem: finalValuesToSave.paintingSystem,
      partialScopeNotes: finalValuesToSave.partialScopeNotes,
      variantLabel: finalValuesToSave.variantLabel,
      variantGroupId: finalValuesToSave.variantGroupId,
      prefillMatchTier: finalValuesToSave.prefillMatchTier,
      prefillSourceRfqId: finalValuesToSave.prefillSourceRfqId,
      prefillSourceProject: finalValuesToSave.prefillSourceProject,
      prefillSourceDate: finalValuesToSave.prefillSourceDate,
      includeLogistics: finalValuesToSave.includeLogistics,
      towerCost: finalValuesToSave.towerCost,
      totalLandedCost: finalValuesToSave.totalLandedCost,
      tcoSnapshot: resolvedSnapshots.tcoSnapshot,
      drawingSnapshot: resolvedSnapshots.drawingSnapshot,
    }
  });

  if (data.bomItems) {
    await db.delete(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, data.id));
    if (data.bomItems.length > 0) {
      await db.insert(dbConversionRfqBomItems).values(data.bomItems.map((b: any, i: number) => ({ id: b.id || crypto.randomUUID(), rfqId: data.id, name: b.name, type: b.type, qty: Number(b.qty) || 0, unitPrice: b.unitPrice ?? 0, totalPrice: b.totalPrice ?? 0, currency: b.currency ?? "EUR", assignedContractId: b.assignedContractId ?? null, sortOrder: i })));
    }
  }
  if (incomingConvItems.length > 0) {
    await db.delete(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, data.id));
    await db.insert(dbConversionRfqConversionItems).values(incomingConvItems.map((c: any, i: number) => ({ id: c.id || crypto.randomUUID(), rfqId: data.id, name: c.name, cost: Number(c.cost) || 0, sortOrder: i })));
  }
  
  let supplierNotified = false;
  let updateNotificationPreviewUrl: string | undefined;

  if (isUpdateOfExisting && existingRfqRow?.accessToken) {
    try {
      const mfrId = existingRfqRow.manufacturerId || valuesToSave.manufacturerId;
      let recipientEmails: string[] = [];
      if (mfrId) {
        const contacts = await db
          .select()
          .from(dbConversionManufacturerContacts)
          .where(eq(dbConversionManufacturerContacts.manufacturerId, mfrId));
        recipientEmails = contacts
          .filter((c) => c.receivesRfq !== false && c.email)
          .map((c) => c.email as string);
      }

      if (recipientEmails.length > 0) {
        const notifyRes = await sendMailWithFallback({
          from: '"Nordex Energy Procurement" <rfq@nordex-online.com>',
          to: recipientEmails.join(", "),
          subject: `[UPDATED SCOPE] Nordex RFQ ${data.id} — ${valuesToSave.project}`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px;">
              <h2 style="color: #0D3A6B;">RFQ Scope Updated — ${valuesToSave.project}</h2>
              <p>Dear ${valuesToSave.manufacturerName || "Partner"},</p>
              <p>Please note that the technical or material scope for <strong>${data.id}</strong> (${valuesToSave.qty} WTG, ${valuesToSave.model || "Tower"}) has been updated by Nordex Procurement.</p>
              <p>Your existing portal link automatically reflects the latest quantities, contracts, and specifications. Please review the updated details before submitting your quotation.</p>
              <p style="font-size: 12px; color: #64748b;">Nordex Global Supply Chain Management</p>
            </div>
          `,
        });
        supplierNotified = notifyRes.sent;
        updateNotificationPreviewUrl = notifyRes.previewUrl;
      }
    } catch (notifyErr) {
      console.warn("Failed to dispatch RFQ scope update notification:", notifyErr);
    }
  }

  await db.insert(dbConversionRfqAuditLog).values({
    id: crypto.randomUUID(),
    rfqId: data.id,
    action: isDraft ? "Draft Saved" : isUpdateOfExisting ? "RFQ Scope Updated" : "RFQ Dispatched",
    newValue: isUpdateOfExisting
      ? `Updated scope (${valuesToSave.qty} WTG, ${valuesToSave.model || "N/A"})${supplierNotified ? " — Supplier notified" : ""}`
      : valuesToSave.prefillMatchTier
      ? `Status: ${valuesToSave.status} (Pre-filled ${valuesToSave.prefillMatchTier === 'cra' ? 'CRA Agreement' : 'SPOT Baseline'} from ${valuesToSave.prefillSourceProject || valuesToSave.conversionContract})`
      : `Status: ${valuesToSave.status}`,
    justification: isUpdateOfExisting
      ? (existingRfqRow?.accessToken
          ? "RFQ scope updated after dispatch; active portal link automatically reflects changes"
          : "RFQ scope updated prior to portal dispatch")
      : valuesToSave.prefillMatchTier
      ? (valuesToSave.prefillMatchTier === 'cra'
          ? `Pre-filled under CRA frame contract (${valuesToSave.conversionContract}) — Incoterm FCA`
          : `Pre-filled organically from previous SPOT supplier quote on ${valuesToSave.prefillSourceProject} — Incoterm FCA`)
      : "Automatic System",
    userName: "Nordex Supply Chain"
  });
  
  return { 
    success: true, 
    id: data.id,
    updatedExisting: isUpdateOfExisting,
    supplierNotified,
    updateNotificationPreviewUrl,
    conversionContract: valuesToSave.conversionContract,
    prefillMatchTier: valuesToSave.prefillMatchTier ?? undefined,
    prefillSourceRfqId: valuesToSave.prefillSourceRfqId ?? undefined,
    prefillSourceProject: valuesToSave.prefillSourceProject ?? undefined,
    prefillSourceDate: valuesToSave.prefillSourceDate ?? undefined,
    conversionItems: incomingConvItems,
    drawingSnapshot: resolvedSnapshots.drawingSnapshot,
    drawingSummary: formatDrawingSnapshotSummary(resolvedSnapshots.drawingSnapshot),
    snapshotsFrozen: resolvedSnapshots.preservedFrozen,
  };
});

export const submitRfqPortalQuote = createServerFn({ method: "POST" })
  .inputValidator((d: { 
    rfqId: string; 
    grossSteelTonnage?: number; 
    flangeCurrency?: string; 
    flangeExchangeRate?: number; 
    offeredIncoterm?: string;
    discountTerms?: string;
    hasDiscount?: boolean;
    steelTariff?: string;
    conversionCurrency?: string;
    conversionTargetCurrency?: string;
    conversionExchangeRate?: number;
    conversionItems: { id: string; cost: number; comments?: string | null }[] 
  }) => d)
  .handler(async ({ data }) => {
    const existing = await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.rfqId));
    const rfq = existing[0];
    if (!rfq) throw new Error("RFQ not found");

    const currentBom = await db.select().from(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, rfq.id));
    const directBuyTotal = currentBom.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
    const feeRate = Number(rfq.handlingFeeRate) || 0.02;
    const handlingFeeAmount = directBuyTotal * feeRate;
    const conversionTotal = data.conversionItems.reduce((sum, item) => sum + (Number(item.cost) || 0), 0);
    const towerCost = directBuyTotal + handlingFeeAmount + conversionTotal;
    const transportCost = Number(rfq.towerTransportCost) || 0;
    const totalLandedCost = towerCost + transportCost;

    const updatePayload: any = { 
      status: "En Revisión", 
      capable: true,
      handlingFeeAmount,
      towerCost,
      totalLandedCost
    };

    if (data.grossSteelTonnage !== undefined && data.grossSteelTonnage !== null) {
      updatePayload.grossSteelTonnage = Number(data.grossSteelTonnage);
    }
    if (data.flangeCurrency) {
      updatePayload.flangeCurrency = data.flangeCurrency;
    }
    if (data.flangeExchangeRate !== undefined && data.flangeExchangeRate !== null) {
      updatePayload.flangeExchangeRate = Number(data.flangeExchangeRate);
    }
    if (data.offeredIncoterm) {
      updatePayload.offeredIncoterm = data.offeredIncoterm;
    }
    if (data.discountTerms !== undefined) {
      updatePayload.discountTerms = data.discountTerms;
    }
    if (data.hasDiscount !== undefined) {
      updatePayload.hasDiscount = data.hasDiscount;
    }
    if (data.steelTariff !== undefined) {
      updatePayload.steelTariff = data.steelTariff;
    }
    if (data.conversionCurrency) {
      updatePayload.conversionCurrency = data.conversionCurrency;
    }
    if (data.conversionTargetCurrency) {
      updatePayload.conversionTargetCurrency = data.conversionTargetCurrency;
    }
    if (data.conversionExchangeRate !== undefined && data.conversionExchangeRate !== null) {
      updatePayload.conversionExchangeRate = Number(data.conversionExchangeRate);
    }

    await db.update(dbConversionRfqs).set(updatePayload).where(eq(dbConversionRfqs.id, data.rfqId));
    for (const item of data.conversionItems) {
      const updated = await db
        .update(dbConversionRfqConversionItems)
        .set({
          cost: item.cost,
          ...(item.comments !== undefined ? { comments: item.comments } : {}),
        })
        .where(eq(dbConversionRfqConversionItems.id, item.id))
        .returning({ id: dbConversionRfqConversionItems.id });

      if (updated.length === 0 && item.id.endsWith("-material-painting-system")) {
        await db.insert(dbConversionRfqConversionItems).values({
          id: crypto.randomUUID(),
          rfqId: data.rfqId,
          name: "Material - Painting System",
          cost: Number(item.cost) || 0,
          comments: item.comments ?? null,
          sortOrder: 3,
        });
      } else if (updated.length === 0 && item.id.endsWith("-material-welding-parts")) {
        await db.insert(dbConversionRfqConversionItems).values({
          id: crypto.randomUUID(),
          rfqId: data.rfqId,
          name: "Material - Welding Parts",
          cost: Number(item.cost) || 0,
          comments: item.comments ?? null,
          sortOrder: 4,
        });
      }
    }
  
    const updatedConvItems = await db
      .select()
      .from(dbConversionRfqConversionItems)
      .where(eq(dbConversionRfqConversionItems.rfqId, data.rfqId))
      .orderBy(asc(dbConversionRfqConversionItems.sortOrder));

    const recordedVer = await recordSubmittedQuotationVersion({
      rfqId: data.rfqId,
      submittedAtIso: new Date().toISOString(),
      submittedBy: "Nordex Supply Chain (Internal Simulator)",
      submissionSource: "internal_simulator",
      revisionNote: "Submitted via Internal Quotation Simulator",
      supplierErpRef: rfq.supplierErpRef ?? null,
      offeredIncoterm: data.offeredIncoterm ?? rfq.offeredIncoterm ?? null,
      conversionCurrency: data.conversionCurrency ?? rfq.conversionCurrency ?? "EUR",
      conversionTargetCurrency:
        data.conversionTargetCurrency ?? rfq.conversionTargetCurrency ?? "EUR",
      conversionExchangeRate:
        data.conversionExchangeRate ?? rfq.conversionExchangeRate ?? 1.0,
      flangeCurrency: data.flangeCurrency ?? rfq.flangeCurrency ?? "EUR",
      flangeExchangeRate: data.flangeExchangeRate ?? rfq.flangeExchangeRate ?? 1.0,
      quoteValidityDays: rfq.quoteValidityDays ?? null,
      quoteValidUntil: rfq.quoteValidUntil ?? null,
      directBuyTotal,
      handlingFeeAmount,
      conversionTotal,
      towerCost,
      totalLandedCost,
      conversionItems: updatedConvItems.map((c) => ({
        name: c.name,
        cost: Number(c.cost) || 0,
        comments: c.comments ?? null,
      })),
      additionalCosts: sanitizeAdditionalCosts(
        (rfq.additionalCosts as AdditionalCostItem[] | null | undefined) ?? []
      ),
      internalsContracts: rfq.internalsContracts,
      proposedSchedule: (rfq.proposedSchedule as SupplierScheduleProposal | null) ?? null,
      grossSteelTonnage:
        data.grossSteelTonnage !== undefined && data.grossSteelTonnage !== null
          ? Number(data.grossSteelTonnage)
          : rfq.grossSteelTonnage ?? null,
      hasDiscount: Boolean(data.hasDiscount ?? rfq.hasDiscount),
      discountTerms: data.discountTerms ?? rfq.discountTerms ?? null,
      steelTariff: data.steelTariff ?? rfq.steelTariff ?? null,
      project: rfq.project || "Unknown Project",
      manufacturer: rfq.manufacturerName || "Unknown Supplier",
      model: rfq.model || "Unknown Model",
      qty: Number(rfq.qty) || 1,
      drawingSnapshot: (rfq.drawingSnapshot as RfqDrawingSnapshot | null) ?? null,
      tcoSnapshot: rfq.tcoSnapshot ?? null,
    });

    await completeTmDeviationSubmission({
      rfqId: rfq.id,
      versionNumber: recordedVer.versionNumber,
      submittedAtIso: new Date().toISOString(),
    }).catch((e) => console.warn("[submitRfqPortalQuote] completeTmDeviationSubmission failed:", e));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: data.rfqId,
      action: `Internal Simulator Quotation (v${recordedVer.versionNumber})`,
      newValue: `Status: Under Review · v${recordedVer.versionNumber} (Landed Cost: €${Math.round(totalLandedCost).toLocaleString()})`,
      justification: "Quotation entered with standardized Landed Cost and Handling Fee calculation",
      userName: "Nordex Supply Chain"
    });

    return { success: true, versionNumber: recordedVer.versionNumber };
  });

export const updateRfqStatus = createServerFn({ method: "POST" }).inputValidator((d: { rfqId: string; status: string; rejectionReason?: string; capable?: boolean; awardedQty?: number; justification?: string }) => d).handler(async ({ data }) => {
  const updateData: any = { 
    status: data.status, 
    capable: data.capable ?? null, 
    rejectionReason: data.rejectionReason ?? null 
  };
  
  if (data.awardedQty !== undefined && data.awardedQty !== null) {
    const requestedQty = Number(data.awardedQty);
    const rfqRecord = (await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.rfqId)).limit(1))[0];
    if (rfqRecord && rfqRecord.project) {
      const proj = (await db.select().from(dbConversionProjects).where(eq(dbConversionProjects.projectName, rfqRecord.project)).limit(1))[0];
      if (proj && proj.qtyTowers && proj.qtyTowers > 0 && requestedQty > proj.qtyTowers) {
        throw new Error(`Cannot update RFQ: quantity (${requestedQty} WTG) cannot exceed total project towers (${proj.qtyTowers} WTG).`);
      }
    }
    updateData.qty = requestedQty;
  }
  
  // If a justification is provided, it means this is an exceptional edit (e.g. unlocking an awarded RFQ)
  if (data.justification) {
    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: data.rfqId,
      action: "Status/Quantity Edit",
      newValue: `Status: ${data.status}, Qty: ${data.awardedQty ?? 'N/A'}`,
      justification: data.justification
    });
  }
  
  await db.update(dbConversionRfqs).set(updateData).where(eq(dbConversionRfqs.id, data.rfqId));
  return { success: true };
});

export const deleteConversionRfq = createServerFn({ method: "POST" }).inputValidator((d: { rfqId: string }) => d).handler(async ({ data }) => {
  await db.delete(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, data.rfqId));
  await db.delete(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, data.rfqId));
  await db.delete(dbConversionRfqAuditLog).where(eq(dbConversionRfqAuditLog.rfqId, data.rfqId));
  await db.delete(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.rfqId));
  return { success: true };
});

export const generateRfqToken = createServerFn({ method: "POST" })
  .inputValidator((d: { rfqId: string; email: string; deadlineDays: number; origin: string; includeLogistics?: boolean }) => d)
  .handler(async ({ data }) => {
    await ensureQuoteEmailColumns();
    await ensureLogisticsRfqRoutingSchema();
    const effectiveDays = Number(data.deadlineDays) > 0 ? Math.round(Number(data.deadlineDays)) : 14;
    const token = crypto.randomUUID();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + effectiveDays);
    
    // Query RFQ & Project details first so the email Subject & Body use the full official format and we freeze TCO + Drawing snapshots
    const rfqQuery = await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.rfqId));
    const rfq = rfqQuery[0];
    const snapshotToSave = rfq?.tcoSnapshot ?? (rfq?.project ? lookupTcoRecord(rfq.project) : null);

    let drawingSnapshotToSave: RfqDrawingSnapshot | null = rfq?.drawingSnapshot ?? null;
    if (!drawingSnapshotToSave && rfq?.model) {
      const dispatchModelNames = extractModelNamesFromRfqModelString(rfq.model);
      if (dispatchModelNames.length > 0) {
        const resolvedDrawings = await resolveTowerDrawingsByModelNames(dispatchModelNames).catch(() => ({}));
        drawingSnapshotToSave = buildDrawingSnapshotFromMap(dispatchModelNames, resolvedDrawings);
      }
    }

    await db.update(dbConversionRfqs)
      .set({ 
        accessToken: token, 
        tokenExpiresAt: expiresAt.toISOString(),
        extensionRequestedAt: null,
        extensionRequestedDays: null,
        extensionRequestReason: null,
        extensionRequestStatus: null,
        submittedAt: null,
        dispatchedToEmail: data.email || null,
        ...(snapshotToSave && !rfq?.tcoSnapshot ? { tcoSnapshot: snapshotToSave } : {}),
        ...(drawingSnapshotToSave && !rfq?.drawingSnapshot ? { drawingSnapshot: drawingSnapshotToSave } : {})
      })
      .where(eq(dbConversionRfqs.id, data.rfqId));
      
    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: data.rfqId,
      action: "Portal Links Dispatched",
      newValue: `Expires in: ${effectiveDays} days`,
      justification: "Official external RFQ & Logistics portal links dispatched (TCO & Drawing Baseline frozen)",
      userName: "Nordex Supply Chain"
    });
      
    const magicLink = `${data.origin}/portal/quote?token=${token}`;
    const projectName = rfq?.project || data.rfqId;
    const manufacturerName = rfq?.manufacturerName || "Tower Manufacturer";

    // Resolve Country & Tower Models from Conversion Projects / Master Schedule / Capa Planning
    let rawCountry = "";
    let msRows: Array<{ projectId: string | null; country: string | null; fullTower: string | null; wtgTotal: number | null }> = [];
    if (rfq?.project) {
      const [convProjs, msMatches] = await Promise.all([
        db
          .select({
            location: dbConversionProjects.location,
            installationCountry: dbConversionProjects.installationCountry,
            towerModel: dbConversionProjects.towerModel,
          })
          .from(dbConversionProjects)
          .where(eq(dbConversionProjects.projectName, rfq.project))
          .limit(1),
        db
          .select({
            projectId: dbMasterSchedule03Entrega.projectId,
            country: dbMasterSchedule03Entrega.country,
            fullTower: dbMasterSchedule03Entrega.fullTower,
            wtgTotal: dbMasterSchedule03Entrega.wtgTotal,
          })
          .from(dbMasterSchedule03Entrega)
          .where(
            or(
              eq(dbMasterSchedule03Entrega.projectName, rfq.project),
              eq(dbMasterSchedule03Entrega.projectKey, rfq.project),
              eq(dbMasterSchedule03Entrega.projectId, rfq.project)
            )
          ),
      ]);
      msRows = msMatches;
      rawCountry =
        convProjs[0]?.installationCountry ||
        convProjs[0]?.location ||
        msMatches.find((m) => m.country)?.country ||
        "";
    }

    const toCountryIsoCode = (countryStr: string): string => {
      const norm = (countryStr || "").trim().toLowerCase();
      if (!norm) return "EU";
      const map: Record<string, string> = {
        spain: "ES",
        españa: "ES",
        espana: "ES",
        esp: "ES",
        germany: "DE",
        deutschland: "DE",
        alemania: "DE",
        deu: "DE",
        france: "FR",
        francia: "FR",
        fra: "FR",
        sweden: "SE",
        suecia: "SE",
        swe: "SE",
        finland: "FI",
        finlandia: "FI",
        fin: "FI",
        turkey: "TR",
        türkiye: "TR",
        turquia: "TR",
        turquía: "TR",
        tur: "TR",
        poland: "PL",
        polonia: "PL",
        pol: "PL",
        italy: "IT",
        italia: "IT",
        ita: "IT",
        portugal: "PT",
        prt: "PT",
        "united kingdom": "GB",
        uk: "GB",
        gbr: "GB",
        netherlands: "NL",
        nld: "NL",
        belgium: "BE",
        bel: "BE",
        denmark: "DK",
        dnk: "DK",
        norway: "NO",
        nor: "NO",
        lithuania: "LT",
        ltu: "LT",
        estonia: "EE",
        est: "EE",
        latvia: "LV",
        lva: "LV",
        greece: "GR",
        grc: "GR",
        romania: "RO",
        rou: "RO",
        ireland: "IE",
        irl: "IE",
        usa: "US",
        "united states": "US",
        brazil: "BR",
        brasil: "BR",
        chile: "CL",
        "south africa": "ZA",
        india: "IN",
        china: "CN",
        australia: "AU",
      };
      if (map[norm]) return map[norm];
      if (norm.length === 2) return norm.toUpperCase();
      return norm.slice(0, 2).toUpperCase();
    };

    const extractShortTowerModel = (rawModel: string): string => {
      const m = (rawModel || "").trim();
      if (!m) return "TS";
      const tsMatch = m.match(/\b(TS\d{2,3}|TCS\d{2,3}|TH\d{2,3})\b/i);
      if (tsMatch) return tsMatch[1].toUpperCase();
      return m;
    };

    const countryIso = toCountryIsoCode(rawCountry);
    const rfqTotalQty = Math.max(1, Number(rfq?.qty) || 1);

    // Build QTY x TOWER MODEL breakdown (supports single model or multi-model projects)
    let modelsBreakdown = "";
    const rawRfqModel = (rfq?.model || "").trim();

    if (rawRfqModel.includes("|")) {
      // e.g. "Tower ... TS110 (1) | Tower ... TS125 (2)"
      const parts = rawRfqModel
        .split("|")
        .map((seg) => {
          const countMatch = seg.match(/\((\d+(?:\.\d+)?)\)/);
          const count = countMatch ? Math.round(Number(countMatch[1])) : 1;
          const shortM = extractShortTowerModel(seg);
          return `${count} x ${shortM}`;
        })
        .filter(Boolean);
      modelsBreakdown = parts.join(" - ");
    } else if (rfq?.project) {
      // Check if Capa Planning or Master Schedule has multiple distinct tower models for this project
      const capaRows = await db
        .select({
          towerModel: dbProjectTowerProductionSchedules.towerModel,
          totalWtg: dbProjectTowerProductionSchedules.totalWtg,
        })
        .from(dbProjectTowerProductionSchedules)
        .where(eq(dbProjectTowerProductionSchedules.projectName, rfq.project));

      const modelCounts = new Map<string, number>();
      if (capaRows.length > 1) {
        for (const r of capaRows) {
          const sm = extractShortTowerModel(r.towerModel || "");
          const w = Math.round(Number(r.totalWtg) || 0);
          if (w > 0) {
            modelCounts.set(sm, (modelCounts.get(sm) || 0) + w);
          }
        }
      }

      if (modelCounts.size > 1) {
        const totalProjectWtg = Array.from(modelCounts.values()).reduce((a, b) => a + b, 0);
        const ratio = totalProjectWtg > 0 ? rfqTotalQty / totalProjectWtg : 1;
        modelsBreakdown = Array.from(modelCounts.entries())
          .map(([sm, count]) => `${Math.max(1, Math.round(count * ratio))} x ${sm}`)
          .join(" - ");
      }
    }

    if (!modelsBreakdown) {
      const shortModel = extractShortTowerModel(rawRfqModel);
      modelsBreakdown = `${rfqTotalQty} x ${shortModel}`;
    }

    const rfqEmailTitle = `RFQ - ${projectName} - ${manufacturerName} - ${countryIso} - ${modelsBreakdown}`;

    const mailRes = await sendMailWithFallback({
      from: '"Nordex Supply Chain" <no-reply@nordex-online.com>',
      to: data.email,
      subject: rfqEmailTitle,
      text: `${rfqEmailTitle}\n\nPlease submit your quote (${data.rfqId}) by clicking this link: ${magicLink}`,
      html: `<b>Hello,</b><br/>Nordex has requested a quote for <b>${rfqEmailTitle}</b> <span style="color:#64748b;font-size:12px;">(${data.rfqId})</span>.<br/><br/>Please click the link below to submit your conversion costs securely:<br/><br/><a href="${magicLink}">${magicLink}</a><br/><br/>Note: This link will expire in ${data.deadlineDays} days.`,
    });

    if (mailRes.sent) {
      console.log("Message sent: %s", mailRes.messageId);
      if (mailRes.previewUrl) {
        console.log("Preview URL: %s", mailRes.previewUrl);
      }
    } else {
      console.warn("[generateRfqToken] Email delivery failed (portal link still generated):", mailRes.error);
    }

    // Notify Logistics team only when this RFQ is configured to include TOWER LOG
    const shouldNotifyLogistics = shouldDispatchLogisticsForRfq(
      rfq?.includeLogistics,
      data.includeLogistics
    );
    let logisticsUrl: string | undefined = undefined;
    let logisticsPreviewUrl: string | undefined = undefined;
    if (shouldNotifyLogistics && rfq?.project) {
      logisticsUrl = `${data.origin}/portal/logistics?project=${encodeURIComponent(rfq.project)}`;
      try {
        const sapProjectCode = msRows.find((m) => m.projectId)?.projectId || rfq.project;

        const logRes = await notifyLogisticsTeam({
          data: {
            projectCode: sapProjectCode,
            projectName: rfq.project,
            wtgCount: Number(rfq.qty) || 2,
            towerModel: rfq.model || "TS125-04",
            origin: data.origin,
          },
        });
        if (logRes?.previewUrl) {
          logisticsPreviewUrl = logRes.previewUrl;
        }
      } catch (err) {
        console.error("Error triggering logistics email:", err);
      }
    }

    return { 
      success: true, 
      previewUrl: mailRes.previewUrl || false,
      emailSent: mailRes.sent,
      emailError: mailRes.error,
      magicLink,
      logisticsUrl,
      logisticsPreviewUrl,
      logisticsSkipped: !shouldNotifyLogistics,
      projectName: rfq?.project,
      logisticsTargetEmail: shouldNotifyLogistics ? LOGISTICS_TEAM_RECIPIENTS.join(", ") : undefined
    };
  });

export const getRfqByToken = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await ensureQuoteEmailColumns();
    await ensureCostDeviationsSchema();
    const rfqQuery = await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.accessToken, data.token));
    const rfq = rfqQuery[0];
    if (!rfq) throw new Error("Invalid token");
    
    // Check expiry
    if (rfq.tokenExpiresAt && new Date(rfq.tokenExpiresAt) < new Date()) {
      throw new Error("Token expired");
    }
    
    // Check 24h grace period if already submitted
    if (rfq.submittedAt) {
      const submittedDate = new Date(rfq.submittedAt);
      const now = new Date();
      const diffHours = (now.getTime() - submittedDate.getTime()) / (1000 * 60 * 60);
      if (diffHours > 24) {
        throw new Error("Submission locked (24h grace period expired)");
      }
    }

    const bomItems = await db.select().from(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, rfq.id)).orderBy(asc(dbConversionRfqBomItems.sortOrder));
    let convItems = await db.select().from(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, rfq.id)).orderBy(asc(dbConversionRfqConversionItems.sortOrder));

    // Ensure RFQ conversion items strictly match the official items
    if (!convItems || convItems.length !== BASE_CONVERSION_ITEMS.length || !convItems.every((c, i) => c.name === BASE_CONVERSION_ITEMS[i])) {
      const existingCosts = new Map((convItems || []).map((c) => [c.name.trim().toLowerCase(), Number(c.cost) || 0]));
      const existingComments = new Map((convItems || []).map((c) => [c.name.trim().toLowerCase(), c.comments || ""]));
      await db.delete(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, rfq.id));
      const newItems = BASE_CONVERSION_ITEMS.map((name, i) => ({
        id: crypto.randomUUID(),
        rfqId: rfq.id,
        name,
        cost: existingCosts.get(name.trim().toLowerCase()) || 0,
        comments: existingComments.get(name.trim().toLowerCase()) || null,
        sortOrder: i,
      }));
      await db.insert(dbConversionRfqConversionItems).values(newItems);
      convItems = await db.select().from(dbConversionRfqConversionItems).where(eq(dbConversionRfqConversionItems.rfqId, rfq.id)).orderBy(asc(dbConversionRfqConversionItems.sortOrder));
    }

    // Use frozen contractual TCO snapshot if available, otherwise fallback to lookup
    const frozenTco = (rfq.tcoSnapshot as any) ?? lookupTcoRecord(rfq.project);

    // If RFQ didn't have snapshot persisted yet, save it now to freeze it permanently
    if (!rfq.tcoSnapshot && frozenTco) {
      db.update(dbConversionRfqs)
        .set({ tcoSnapshot: frozenTco })
        .where(eq(dbConversionRfqs.id, rfq.id))
        .catch((e) => console.warn("Could not backfill tcoSnapshot on RFQ:", e));
    }

    const [
      tcoData,
      steelContractsDB,
      flangesContractsDB,
      internalsContractsDB,
      manufacturerEmails,
      msMatches,
      prodSchedRows,
      internalsPls,
      internalsItems,
      internalsLogisticsRows,
      internalsLogisticsTierRows,
      marketIdx,
    ] = await Promise.all([
        Promise.resolve(frozenTco),
        getSteelContracts().catch(() => []),
        db
          .select({
            id: dbFlangesContracts.id,
            contractName: dbFlangesContracts.contractName,
            status: dbFlangesContracts.status,
          })
          .from(dbFlangesContracts)
          .catch(() => []),
        db
          .select({
            id: dbInternalsContracts.id,
            contractName: dbInternalsContracts.contractName,
            status: dbInternalsContracts.status,
          })
          .from(dbInternalsContracts)
          .catch(() => []),
        resolveManufacturerEmails(rfq.manufacturerId, [rfq.dispatchedToEmail]),
        rfq.project
          ? db
              .select({
                projectKey: dbMasterSchedule03Entrega.projectKey,
                projectId: dbMasterSchedule03Entrega.projectId,
                country: dbMasterSchedule03Entrega.country,
                orderIntakeDate: dbMasterSchedule03Entrega.orderIntakeDate,
                acInstallationStart: dbMasterSchedule03Entrega.acInstallationStart,
                installationStartDate: dbMasterSchedule03Entrega.installationStartDate,
                substComplDate: dbMasterSchedule03Entrega.substComplDate,
                milestone: dbMasterSchedule03Entrega.milestone,
                towerManufacturer: dbMasterSchedule03Entrega.towerManufacturer,
                towerManufacturerCountry: dbMasterSchedule03Entrega.towerManufacturerCountry,
              })
              .from(dbMasterSchedule03Entrega)
              .where(
                or(
                  eq(dbMasterSchedule03Entrega.projectName, rfq.project),
                  eq(dbMasterSchedule03Entrega.projectKey, rfq.project)
                )
              )
              .limit(5)
              .catch(() => [])
          : Promise.resolve([]),
        rfq.project
          ? db
              .select()
              .from(dbProjectTowerProductionSchedules)
              .where(
                or(
                  sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${rfq.project.trim()})`,
                  sql`${rfq.project.trim()} ILIKE ('%' || ${dbProjectTowerProductionSchedules.projectName} || '%')`,
                  sql`${dbProjectTowerProductionSchedules.projectName} ILIKE ('%' || ${rfq.project.trim()} || '%')`
                )
              )
              .catch(() => [])
          : Promise.resolve([]),
        db.select().from(dbInternalsPricelists).catch(() => []),
        db.select().from(dbInternalsPricelistItems).catch(() => []),
        db.select().from(dbInternalsLogisticsContracts).catch(() => []),
        db.select().from(dbInternalsLogisticsTiers).catch(() => []),
        db.select().from(dbInternalsMarketIndices).catch(() => []),
      ]);

    const msPrimary = msMatches[0] || null;

    // Match the exact Capacity Planning records used in RFQ tab 4 ("4. Capacity Planning")
    const cleanProjName = (rfq.project || "").trim().toLowerCase();
    let matchedProdRows = prodSchedRows;
    if (cleanProjName) {
      const exactProj = prodSchedRows.filter(
        (r) => (r.projectName || "").trim().toLowerCase() === cleanProjName
      );
      if (exactProj.length > 0) {
        matchedProdRows = exactProj;
      }
    }
    const cleanMfrName = (rfq.manufacturerName || "").trim().toLowerCase();
    if (cleanMfrName && matchedProdRows.length > 1) {
      const mfrExact = matchedProdRows.filter((r) => {
        const s = (r.supplierName || "").trim().toLowerCase();
        return s === cleanMfrName || s.includes(cleanMfrName) || cleanMfrName.includes(s);
      });
      if (mfrExact.length > 0) {
        matchedProdRows = mfrExact;
      }
    }

    const weeklyByDate = new Map<string, { cw: number; date: string; sections: number }>();
    const scheduleLines: PortalPlanningScheduleLine[] = matchedProdRows.map((ps) => {
      const lineWeekly = (Array.isArray(ps.weeklySchedule) ? ps.weeklySchedule : [])
        .filter((w) => w && w.date && Number(w.sections) > 0)
        .map((w) => ({
          cw: Number(w.cw) || 0,
          date: String(w.date),
          sections: Number(w.sections) || 0,
        }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

      for (const w of lineWeekly) {
        const existing = weeklyByDate.get(w.date);
        if (existing) {
          existing.sections += w.sections;
        } else {
          weeklyByDate.set(w.date, { ...w });
        }
      }

      const lineTotalSections =
        Number(ps.totalSections) ||
        lineWeekly.reduce((sum, w) => sum + w.sections, 0);
      const lineTotalWtg = Number(ps.totalWtg) || Number(rfq.qty) || 1;
      const lineSecPerTower =
        Number(ps.sectionsPerTower) ||
        (lineTotalWtg > 0 ? Number((lineTotalSections / lineTotalWtg).toFixed(2)) : 0);

      return {
        id: ps.id,
        towerModel: ps.towerModel || rfq.model || "Tower",
        supplierName: ps.supplierName || rfq.manufacturerName || "",
        pspElement: ps.pspElement || null,
        firstExwDate: ps.firstExwDate || lineWeekly[0]?.date || null,
        totalWtg: lineTotalWtg,
        sectionsPerTower: lineSecPerTower,
        totalSections: lineTotalSections,
        weeklySchedule: lineWeekly,
      };
    });

    const consolidatedWeekly = Array.from(weeklyByDate.values()).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    const validExwDates = scheduleLines
      .map((l) => l.firstExwDate)
      .filter((d): d is string => Boolean(d && d.trim() !== ""))
      .sort();
    const totalSections = scheduleLines.reduce((sum, l) => sum + l.totalSections, 0);
    const totalWtgFromCapa = scheduleLines.reduce((sum, l) => sum + l.totalWtg, 0) || Number(rfq.qty) || 1;
    const sectionsPerTower =
      totalWtgFromCapa > 0 ? Number((totalSections / totalWtgFromCapa).toFixed(2)) : 0;
    const pspElements = Array.from(
      new Set(scheduleLines.map((l) => l.pspElement).filter((p): p is string => Boolean(p)))
    );

    const planningSchedule: PortalPlanningSchedule = {
      milestone: msPrimary?.milestone || null,
      pspElement: pspElements.join(", ") || null,
      firstExwDate: validExwDates[0] || consolidatedWeekly[0]?.date || null,
      totalWtg: totalWtgFromCapa,
      sectionsPerTower,
      totalSections,
      weeklySchedule: consolidatedWeekly,
      lines: scheduleLines,
    };

    // Build live Internals Price List lookup for this RFQ's tower model
    const copperRow = marketIdx.find((m) => m.id === "copper_lme");
    const copperEurPerKg = copperRow ? Number(copperRow.rate) / 100 : 8.5;
    const eurUsdRow = marketIdx.find((m) => m.id === "eur_usd");
    const eurCnyRow = marketIdx.find((m) => m.id === "eur_rmb");
    const fxRates = {
      eurUsd: eurUsdRow && Number(eurUsdRow.rate) > 0 ? Number(eurUsdRow.rate) : 1.16,
      eurCny: eurCnyRow && Number(eurCnyRow.rate) > 0 ? Number(eurCnyRow.rate) : 7.9,
    };

    const itemsByPl = new Map<string, CatalogPricelistOption["items"]>();
    for (const it of internalsItems) {
      if (!it.pricelistId) continue;
      const arr = itemsByPl.get(it.pricelistId) || [];
      arr.push({
        towerModel: it.towerModel || "",
        fullTowerName: it.fullTowerName || null,
        componentName: it.componentName || "",
        cuContentKg: Number(it.cuContentKg) || 0,
        hollowPrice: Number(it.hollowPrice) || 0,
        unitPriceExw: it.unitPriceExw !== null ? Number(it.unitPriceExw) : null,
        fcaPrice: it.fcaPrice !== null ? Number(it.fcaPrice) : null,
        freightCost: Number(it.freightCost) || 0,
        quantity: Number(it.quantity) > 0 ? Number(it.quantity) : 1,
        salesPriceDapGermany: it.salesPriceDapGermany !== null ? Number(it.salesPriceDapGermany) : null,
        salesPriceDapSpain: it.salesPriceDapSpain !== null ? Number(it.salesPriceDapSpain) : null,
        salesPriceDapTurkey: it.salesPriceDapTurkey !== null ? Number(it.salesPriceDapTurkey) : null,
        salesPriceDapChina: it.salesPriceDapChina !== null ? Number(it.salesPriceDapChina) : null,
        unitPriceUsd: it.unitPriceUsd !== null && it.unitPriceUsd !== undefined ? Number(it.unitPriceUsd) : null,
        unitPriceCny: it.unitPriceCny !== null && it.unitPriceCny !== undefined ? Number(it.unitPriceCny) : null,
        liftPrices: it.liftPrices ?? null,
        fireSystemPrices: it.fireSystemPrices ?? null,
        lightingPrices: it.lightingPrices ?? null,
      });
      itemsByPl.set(it.pricelistId, arr);
    }

    const catalogPricelists: CatalogPricelistOption[] = internalsPls.map((pl) => ({
      id: pl.id,
      supplierId: pl.supplierId || null,
      supplierName: pl.supplierName,
      supplierCountry: pl.supplierCountry || null,
      category: pl.category,
      year: Number(pl.year) || 2026,
      round: pl.round || "Final",
      currency: pl.currency || "EUR",
      status: pl.status || "active",
      isAwarded: Boolean(pl.isAwarded),
      awardedSow: Number(pl.awardedSow) || 0,
      incoterm: pl.incoterm || "DAP",
      manufacturingSite: pl.manufacturingSite || null,
      items: itemsByPl.get(pl.id) || [],
    }));

    const tiersByLogisticsContract = new Map<string, CatalogLogisticsAgreement["tiers"]>();
    for (const tier of internalsLogisticsTierRows) {
      if (!tier.logisticsContractId) continue;
      const list = tiersByLogisticsContract.get(tier.logisticsContractId) || [];
      list.push({
        id: tier.id,
        minQuantity: Number(tier.minQuantity) || 1,
        maxQuantity: tier.maxQuantity !== null ? Number(tier.maxQuantity) : null,
        costPerSet: Number(tier.costPerSet) || 0,
        currency: tier.currency || "EUR",
        notes: tier.notes || null,
      });
      tiersByLogisticsContract.set(tier.logisticsContractId, list);
    }

    const catalogLogisticsAgreements: CatalogLogisticsAgreement[] = internalsLogisticsRows.map((lc) => ({
      id: lc.id,
      supplierId: lc.supplierId || null,
      supplierName: lc.supplierName,
      category: lc.category || null,
      logisticsProvider: lc.logisticsProvider,
      incoterm: lc.incoterm || "DAP",
      deliveryDestinationType: lc.deliveryDestinationType || "to_tower_manufacturer",
      destinationName: lc.destinationName,
      originCountry: lc.originCountry || null,
      destinationCountry: lc.destinationCountry || null,
      transitTimeWeeks: lc.transitTimeWeeks !== null ? Number(lc.transitTimeWeeks) : null,
      currency: lc.currency || "EUR",
      exchangeRate: lc.exchangeRate !== null ? Number(lc.exchangeRate) : 1,
      status: lc.status || "active",
      notes: lc.notes || null,
      tiers: tiersByLogisticsContract.get(lc.id) || [],
    }));

    const targetCategories: Array<{ key: string; category: string; preferredSupplier?: string }> = [
      { key: "int-mech", category: "Interior Mechanical Internals" },
      { key: "int-small", category: "Small Parts", preferredSupplier: "Resolux" },
      { key: "int-supply-cable", category: "Supply Cable (LV)" },
      { key: "int-net-cable", category: "Network Cable", preferredSupplier: "Lapp" },
      { key: "int-lighting", category: "Tower Lighting" },
      { key: "int-clamps", category: "Powercable Clamps", preferredSupplier: "ID Technik" },
      { key: "int-lift", category: "Service Lift", preferredSupplier: "Hailo" },
      { key: "int-ladder", category: "Ladder", preferredSupplier: "3S" },
      { key: "int-door", category: "Tower Door" },
      { key: "int-aviation", category: "Tower Aviation Light" },
      { key: "int-tarpaulins", category: "Tarpaulins", preferredSupplier: "Hans Aa" },
      { key: "int-fire", category: "Fire Detection System", preferredSupplier: "Lapp" },
    ];

    const rfqModelStr = rfq.model || "";
    const rfqTotalQty = Math.max(1, Number(rfq.qty) || 1);
    const rfqTmName = (rfq.manufacturerName || msPrimary?.towerManufacturer || "").trim();
    const rfqTmCountry = (msPrimary?.towerManufacturerCountry || msPrimary?.country || "").trim();
    const destHint = `${rfq.manufacturerName || ""} ${msPrimary?.country || ""}`.trim();

    const resolveInternalsForModel = (
      targetModel: string
    ): Record<string, PortalInternalsPricelistMatch> => {
      const resolved: Record<string, PortalInternalsPricelistMatch> = {};
      for (const tc of targetCategories) {
        const candidates = filterPricelistsForComponent(catalogPricelists, tc.category);
        const scored = candidates
          .map((pl) => {
            if (tc.category === "Tower Lighting") {
              const lightingMatch = resolveTowerLightingMaterialCostForTower(pl, targetModel, {
                towerQty: rfqTotalQty,
                tmName: rfqTmName || null,
                tmCountry: rfqTmCountry || null,
              });
              return {
                pl,
                match: {
                  materialCostPerSet: lightingMatch.found ? lightingMatch.materialCostPerSet : 0,
                  currency: pl.currency || "EUR",
                  matchQuality: lightingMatch.found ? ("exact" as const) : ("none" as const),
                  matchedTowerModel: lightingMatch.found ? targetModel : null,
                  incoterm: lightingMatch.incoterm || pl.incoterm || "DAP",
                },
              };
            }
            const match = resolveMaterialCostForTower(pl, targetModel, copperEurPerKg, destHint, fxRates);
            return { pl, match };
          })
          .filter((x) => x.match.matchQuality !== "none" && x.match.materialCostPerSet > 0);

        if (scored.length > 0) {
          scored.sort((a, b) => {
            if (tc.preferredSupplier) {
              const aPref = a.pl.supplierName.toLowerCase().includes(tc.preferredSupplier.toLowerCase());
              const bPref = b.pl.supplierName.toLowerCase().includes(tc.preferredSupplier.toLowerCase());
              if (aPref !== bPref) return aPref ? -1 : 1;
            }
            if (a.pl.isAwarded !== b.pl.isAwarded) return a.pl.isAwarded ? -1 : 1;
            return a.match.materialCostPerSet - b.match.materialCostPerSet;
          });
          const best = scored[0];
          const plIncoterm = (best.match.incoterm || best.pl.incoterm || "FCA").toUpperCase();
          let logisticsCostEur = 0;
          let hasNordexLogisticsAgreement = false;
          let nordexLogisticsIncoterm: string | null = null;

          if (!isDeliveredToTmIncoterm(plIncoterm) && catalogLogisticsAgreements.length > 0) {
            const logMatch = resolveLogisticsAgreementForLot({
              supplierName: best.pl.supplierName,
              category: tc.category,
              deliveryDestination: "Tower Manufacturer",
              towerManufacturer: rfqTmName,
              towerManufacturerCountry: rfqTmCountry,
              projectCountry: msPrimary?.country || rfqTmCountry,
              setsAssigned: rfqTotalQty,
              towerModel: targetModel,
              logisticsAgreements: catalogLogisticsAgreements,
            });
            if (logMatch.found && logMatch.costPerSet > 0) {
              logisticsCostEur = Number(logMatch.costPerSet.toFixed(2));
              hasNordexLogisticsAgreement = true;
              nordexLogisticsIncoterm = (logMatch.incoterm || "DAP").toUpperCase();
            }
          }

          resolved[tc.key] = {
            supplierName: best.pl.supplierName,
            contractLabel: `${best.pl.supplierName} (${best.pl.year})`,
            baselinePrice: best.match.materialCostPerSet,
            currency: best.match.currency,
            incoterm: plIncoterm,
            sourcePricelistId: best.pl.id,
            logisticsCostEur,
            hasNordexLogisticsAgreement,
            nordexLogisticsIncoterm,
          };
        }
      }
      return resolved;
    };

    // Build per-model breakdown (supports single-model and multi-model RFQs in one portal link)
    const rfqTotalNetSteel = Number(rfq.steelTonnage) || 0;
    const rawModelSpecs: Array<{
      key: string;
      modelName: string;
      shortLabel: string;
      qty: number;
      sectionsPerTower: number | null;
      firstExwDate: string | null;
    }> = [];

    // 1. Check if Capacity Planning schedule lines contain multiple distinct tower models
    const groupedByModel = new Map<
      string,
      { modelName: string; qty: number; sectionsPerTower: number | null; firstExwDate: string | null }
    >();
    for (const line of scheduleLines) {
      const mName = (line.towerModel || "").trim();
      if (!mName) continue;
      const mKey = mName.toUpperCase();
      const existing = groupedByModel.get(mKey);
      if (existing) {
        existing.qty += Number(line.totalWtg) || 0;
        if (
          line.firstExwDate &&
          (!existing.firstExwDate || line.firstExwDate < existing.firstExwDate)
        ) {
          existing.firstExwDate = line.firstExwDate;
        }
      } else {
        groupedByModel.set(mKey, {
          modelName: mName,
          qty: Number(line.totalWtg) || 0,
          sectionsPerTower: line.sectionsPerTower > 0 ? line.sectionsPerTower : null,
          firstExwDate: line.firstExwDate,
        });
      }
    }

    if (groupedByModel.size > 1) {
      for (const [mKey, info] of groupedByModel.entries()) {
        const exactQty = Math.max(1, Math.round(info.qty));
        rawModelSpecs.push({
          key: mKey,
          modelName: info.modelName,
          shortLabel: info.modelName,
          qty: exactQty,
          sectionsPerTower: info.sectionsPerTower,
          firstExwDate: info.firstExwDate,
        });
      }
    } else if (rfqModelStr.includes("|")) {
      // 2. Fallback: pipe-delimited multi-model string e.g. "Tower ... TS110 (1) | Tower ... TS125 (2)"
      const segments = rfqModelStr
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean);
      segments.forEach((seg, idx) => {
        const countMatch = seg.match(/\((\d+(?:\.\d+)?)\)\s*$/);
        const qty = countMatch ? Math.max(1, Math.round(Number(countMatch[1]))) : 1;
        const cleanName = seg.replace(/\(\d+(?:\.\d+)?\)\s*$/, "").trim() || `Model ${idx + 1}`;
        const shortMatch = cleanName.match(/\b(TCS\d+[A-Z0-9-]*|TS\d+[A-Z0-9-]*|TH\d+[A-Z0-9-]*)\b/i);
        rawModelSpecs.push({
          key: (shortMatch ? shortMatch[1] : cleanName).toUpperCase(),
          modelName: cleanName,
          shortLabel: shortMatch ? shortMatch[1].toUpperCase() : cleanName,
          qty,
          sectionsPerTower: scheduleLines[0]?.sectionsPerTower || null,
          firstExwDate: scheduleLines[0]?.firstExwDate || null,
        });
      });
    }

    if (rawModelSpecs.length === 0) {
      const fallbackName = rfqModelStr || scheduleLines[0]?.towerModel || "Tower";
      const shortMatch = fallbackName.match(/\b(TCS\d+[A-Z0-9-]*|TS\d+[A-Z0-9-]*|TH\d+[A-Z0-9-]*)\b/i);
      rawModelSpecs.push({
        key: (shortMatch ? shortMatch[1] : fallbackName).toUpperCase(),
        modelName: fallbackName,
        shortLabel: shortMatch ? shortMatch[1].toUpperCase() : fallbackName,
        qty: rfqTotalQty,
        sectionsPerTower: scheduleLines[0]?.sectionsPerTower || null,
        firstExwDate: scheduleLines[0]?.firstExwDate || null,
      });
    }

    const mtfWeightsMap = await loadMtfPlateWeightsMap().catch(() => new Map());

    // Strictly use frozen drawing snapshot when persisted so supplier portal never mutates
    // after dispatch. Only backfill once for legacy RFQs created prior to drawing snapshots.
    let activeDrawingSnapshot: RfqDrawingSnapshot | null = rfq.drawingSnapshot ?? null;
    if (!activeDrawingSnapshot) {
      const liveDrawingMap = await resolveTowerDrawingsByModelNames(
        rawModelSpecs.map((spec) => spec.modelName)
      );
      activeDrawingSnapshot = buildDrawingSnapshotFromMap(
        rawModelSpecs.map((spec) => spec.modelName),
        liveDrawingMap
      );
      if (activeDrawingSnapshot) {
        db.update(dbConversionRfqs)
          .set({ drawingSnapshot: activeDrawingSnapshot })
          .where(eq(dbConversionRfqs.id, rfq.id))
          .catch((e) => console.warn("Could not backfill drawingSnapshot on RFQ:", e));
      }
    }

    const isSingleModelRfq = rawModelSpecs.length === 1;
    const towerModels: PortalTowerModelSpec[] = rawModelSpecs.map((spec) => {
      const drw = lookupDrawingInSnapshot(activeDrawingSnapshot, spec.modelName);
      const mtfHit = resolveMtfPlateWeight(spec.modelName, mtfWeightsMap);
      let netSteelPerTower = 0;
      let hasMtfSteelWeight = false;

      if (mtfHit && mtfHit.platesNetMt > 0) {
        netSteelPerTower = Number(mtfHit.platesNetMt.toFixed(2));
        hasMtfSteelWeight = true;
      } else if (isSingleModelRfq && rfqTotalNetSteel > 0) {
        netSteelPerTower = Number((rfqTotalNetSteel / Math.max(1, spec.qty)).toFixed(2));
        hasMtfSteelWeight = true;
      }

      return {
        key: spec.key,
        modelName: spec.modelName,
        shortLabel: spec.shortLabel,
        qty: spec.qty,
        sectionsPerTower: spec.sectionsPerTower,
        firstExwDate: spec.firstExwDate,
        netSteelPerTower,
        hasMtfSteelWeight,
        internalsPricelistResolved: resolveInternalsForModel(spec.modelName),
        drawingNoIec: drw?.drawingNoIec ?? null,
        drawingNoDibt: drw?.drawingNoDibt ?? null,
        drawingRevision: drw?.drawingRevision ?? null,
        towerStatusCode: drw?.statusCode ?? null,
        towerStatusLabel: drw?.statusLabel ?? null,
        anchorCageDrawing: drw?.anchorCageDrawing ?? null,
      };
    });

    const sanitizedPortalGrossSteel = sanitizeRfqGrossSteel(
      rfq.steelTonnage,
      rfq.grossSteelTonnage
    );
    const rfqForPortal = {
      ...rfq,
      grossSteelTonnage:
        sanitizedPortalGrossSteel || computeDefaultGrossSteel(rfq.steelTonnage),
    };

    const internalsPricelistResolved = towerModels[0]?.internalsPricelistResolved || {};

    // Build unified UUID -> standard contractName lookup & exclude deleted contracts
    const isDeletedStatus = (status?: string | null): boolean => {
      const s = (status || "").trim().toLowerCase();
      return s === "eliminado" || s === "deleted";
    };

    const contractNameMap: Record<string, string> = {};
    const deletedContractKeys = new Set<string>();
    const activeSteelContractsDB = (steelContractsDB || []).filter((sc) => {
      if (isDeletedStatus(sc.status)) {
        if (sc.id) deletedContractKeys.add(sc.id.trim().toLowerCase());
        if (sc.contractName) deletedContractKeys.add(sc.contractName.trim().toLowerCase());
        return false;
      }
      if (sc.id && sc.contractName) contractNameMap[sc.id] = sc.contractName;
      return true;
    });
    for (const fc of flangesContractsDB || []) {
      if (isDeletedStatus(fc.status)) {
        if (fc.id) deletedContractKeys.add(fc.id.trim().toLowerCase());
        if (fc.contractName) deletedContractKeys.add(fc.contractName.trim().toLowerCase());
      } else if (fc.id && fc.contractName) {
        contractNameMap[fc.id] = fc.contractName;
      }
    }
    for (const ic of internalsContractsDB || []) {
      if (isDeletedStatus(ic.status)) {
        if (ic.id) deletedContractKeys.add(ic.id.trim().toLowerCase());
        if (ic.contractName) deletedContractKeys.add(ic.contractName.trim().toLowerCase());
      } else if (ic.id && ic.contractName) {
        contractNameMap[ic.id] = ic.contractName;
      }
    }

    const isDeletedRef = (raw: string | null | undefined): boolean => {
      if (!raw) return false;
      return deletedContractKeys.has(raw.trim().toLowerCase());
    };

    const resolveContractLabel = (raw: string | null | undefined): string | null => {
      if (!raw) return null;
      const trimmed = raw.trim();
      if (isDeletedRef(trimmed)) return null;
      return contractNameMap[trimmed] || trimmed;
    };

    const resolveMatrixContracts = (
      rows: unknown
    ): Array<Record<string, any>> | null => {
      if (!Array.isArray(rows)) return null;
      return rows
        .filter((row) => {
          if (!row || typeof row !== "object") return false;
          const r = row as Record<string, any>;
          if (r.isSpot) return true;
          if (typeof r.contract === "string" && isDeletedRef(r.contract)) return false;
          if (typeof r.contractId === "string" && isDeletedRef(r.contractId)) return false;
          return true;
        })
        .map((row) => {
          const r = row as Record<string, any>;
          return {
            ...r,
            ...(typeof r.contract === "string"
              ? { contract: resolveContractLabel(r.contract) || r.contract }
              : {}),
            ...(typeof r.contractId === "string"
              ? { contractId: resolveContractLabel(r.contractId) || r.contractId }
              : {}),
          };
        });
    };

    const rawModelQuotes = (rfq.modelQuotes as Record<string, PortalSavedModelQuote> | null) ?? null;
    const resolvedModelQuotes: Record<string, PortalSavedModelQuote> | null = rawModelQuotes
      ? Object.fromEntries(
          Object.entries(rawModelQuotes).map(([k, mq]) => [
            k,
            {
              ...mq,
              steelContracts: (resolveMatrixContracts(mq.steelContracts) as PortalContractMatrixEntry[] | null) ?? mq.steelContracts,
              flangesContracts: (resolveMatrixContracts(mq.flangesContracts) as PortalContractMatrixEntry[] | null) ?? mq.flangesContracts,
              doorFramesContracts: (resolveMatrixContracts(mq.doorFramesContracts) as PortalContractMatrixEntry[] | null) ?? mq.doorFramesContracts,
            },
          ])
        )
      : null;

    const activeDeviation = await getActiveDeviationForRfq(
      rfq.id,
      rfq.activeDeviationId ?? null
    );
    const unlockedEditScopes =
      activeDeviation && activeDeviation.status === "open_for_tm"
        ? activeDeviation.unlockedScopes
        : Array.isArray(rfq.unlockedEditScopes) && rfq.unlockedEditScopes.length > 0
          ? rfq.unlockedEditScopes
          : null;

    return {
      rfq: {
        ...rfqForPortal,
        steelContract: resolveContractLabel(rfq.steelContract),
        flangesContract: resolveContractLabel(rfq.flangesContract),
        doorFramesContract: resolveContractLabel(rfq.doorFramesContract),
        internalsContract: resolveContractLabel(rfq.internalsContract),
        steelContracts: resolveMatrixContracts(rfq.steelContracts),
        flangesContracts: resolveMatrixContracts(rfq.flangesContracts),
        doorFramesContracts: resolveMatrixContracts(rfq.doorFramesContracts),
        internalsContracts: (rfq.internalsContracts as Array<Record<string, any>> | null) ?? null,
        modelQuotes: resolvedModelQuotes,
        proposedSchedule: (rfq.proposedSchedule as SupplierScheduleProposal | null) ?? null,
        tcoSnapshot: (rfq.tcoSnapshot as Record<string, any> | null) ?? null,
        activeDeviationId: rfq.activeDeviationId ?? null,
        unlockedEditScopes,
      },
      activeDeviation,
      unlockedEditScopes,
      tcoData,
      bomItems,
      conversionItems: convItems,
      steelContractsDB: activeSteelContractsDB,
      contractNameMap,
      deletedContractKeys: Array.from(deletedContractKeys),
      manufacturerEmails,
      planningSchedule,
      internalsPricelistResolved,
      towerModels,
    };
  });

export interface PortalWeeklySlot {
  cw: number;
  date: string;
  sections: number;
}

export interface PortalPlanningScheduleLine {
  id: string;
  towerModel: string;
  supplierName: string;
  pspElement: string | null;
  firstExwDate: string | null;
  totalWtg: number;
  sectionsPerTower: number;
  totalSections: number;
  weeklySchedule: PortalWeeklySlot[];
}

export interface PortalPlanningSchedule {
  milestone: string | null;
  pspElement: string | null;
  firstExwDate: string | null;
  totalWtg: number;
  sectionsPerTower: number;
  totalSections: number;
  weeklySchedule: PortalWeeklySlot[];
  lines: PortalPlanningScheduleLine[];
}

export interface PortalInternalsPricelistMatch {
  supplierName: string;
  contractLabel: string;
  baselinePrice: number;
  currency: string;
  incoterm: string;
  sourcePricelistId: string;
  logisticsCostEur?: number;
  hasNordexLogisticsAgreement?: boolean;
  nordexLogisticsIncoterm?: string | null;
}

export interface PortalTowerModelSpec {
  key: string;
  modelName: string;
  shortLabel: string;
  qty: number;
  sectionsPerTower: number | null;
  firstExwDate: string | null;
  netSteelPerTower: number;
  hasMtfSteelWeight?: boolean;
  internalsPricelistResolved: Record<string, PortalInternalsPricelistMatch>;
  drawingNoIec?: string | null;
  drawingNoDibt?: string | null;
  drawingRevision?: string | null;
  towerStatusCode?: string | null;
  towerStatusLabel?: string | null;
  anchorCageDrawing?: string | null;
}

export interface PortalSavedModelQuote {
  modelKey: string;
  modelName: string;
  qty: number;
  grossSteelPerTower?: number;
  scrapPct?: string;
  conversionCurrency?: string;
  conversionTargetCurrency?: string;
  conversionExchangeRate?: number;
  steelContracts?: PortalContractMatrixEntry[];
  flangesContracts?: PortalContractMatrixEntry[];
  doorFramesContracts?: PortalContractMatrixEntry[];
  internalsContracts?: QuotationPdfInternalRow[];
  costs?: Record<string, number>;
  conversionComments?: Record<string, string>;
  otherConversionLines?: Array<{ id: string; description: string; cost: number; comments?: string }>;
  directProcurementPerTowerEur?: number;
  conversionPerTowerEur?: number;
  totalPerTowerEur?: number;
  totalModelEur?: number;
}

async function syncPortalConversionItems(
  rfqId: string,
  items: Array<{ id: string; name?: string; cost: number; comments?: string | null; isDynamicOther?: boolean }>
): Promise<void> {
  const existingRows = await db
    .select({ id: dbConversionRfqConversionItems.id, name: dbConversionRfqConversionItems.name })
    .from(dbConversionRfqConversionItems)
    .where(eq(dbConversionRfqConversionItems.rfqId, rfqId));

  const existingIds = new Set(existingRows.map((r) => r.id));
  const incomingDynamicIds = new Set<string>();

  for (const item of items) {
    const isDynamic = Boolean(item.isDynamicOther) || item.id.startsWith("other-");
    if (isDynamic) {
      const dbId = item.id.startsWith(`${rfqId}-`) ? item.id : `${rfqId}-${item.id}`;
      incomingDynamicIds.add(dbId);
      const itemName = item.name?.trim() ? `OTHERS: ${item.name.trim()}` : "OTHERS";
      if (existingIds.has(dbId)) {
        await db
          .update(dbConversionRfqConversionItems)
          .set({
            name: itemName,
            cost: item.cost,
            comments: item.comments ?? "",
          })
          .where(eq(dbConversionRfqConversionItems.id, dbId));
      } else {
        await db.insert(dbConversionRfqConversionItems).values({
          id: dbId,
          rfqId,
          name: itemName,
          cost: item.cost,
          comments: item.comments ?? "",
        });
      }
    } else if (existingIds.has(item.id)) {
      await db
        .update(dbConversionRfqConversionItems)
        .set({
          cost: item.cost,
          ...(item.comments !== undefined ? { comments: item.comments } : {}),
        })
        .where(eq(dbConversionRfqConversionItems.id, item.id));
    }
  }

  // Delete removed dynamic "OTHERS" rows for this RFQ
  for (const row of existingRows) {
    if (row.id.includes("-other-") && !incomingDynamicIds.has(row.id)) {
      await db
        .delete(dbConversionRfqConversionItems)
        .where(eq(dbConversionRfqConversionItems.id, row.id));
    }
  }
}

export const saveDraftByToken = createServerFn({ method: "POST" })
  .inputValidator((d: {
    token: string;
    supplierErpRef?: string | null;
    grossSteelTonnage?: number;
    offeredIncoterm?: string;
    discountTerms?: string;
    hasDiscount?: boolean;
    conversionCurrency?: string;
    conversionTargetCurrency?: string;
    conversionExchangeRate?: number;
    submittedCopyEmail?: string;
    quoteValidityDays?: number | null;
    additionalCosts?: AdditionalCostItem[];
    steelContracts?: PortalContractMatrixEntry[];
    flangesContracts?: PortalContractMatrixEntry[];
    doorFramesContracts?: PortalContractMatrixEntry[];
    internalsContracts?: QuotationPdfInternalRow[];
    modelQuotes?: Record<string, PortalSavedModelQuote>;
    proposedSchedule?: SupplierScheduleProposal | null;
    conversionItems: { id: string; name?: string; cost: number; comments?: string | null; isDynamicOther?: boolean }[];
  }) => d)
  .handler(async ({ data }): Promise<{ success: true; draftSavedAt: string }> => {
    await ensureQuoteEmailColumns();
    const rfqQuery = await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.accessToken, data.token));
    const rfq = rfqQuery[0];
    if (!rfq) throw new Error("Invalid token");
    if (rfq.tokenExpiresAt && new Date(rfq.tokenExpiresAt) < new Date()) {
      throw new Error("Token expired");
    }

    const dynamicOtherCount = data.conversionItems.filter((item) => item.isDynamicOther).length;
    if (dynamicOtherCount > 2) {
      throw new Error("Maximum 2 additional lines allowed under Others.");
    }

    const draftSavedAtIso = new Date().toISOString();
    const updateFields: Record<string, unknown> = {
      draftSavedAt: draftSavedAtIso,
    };
    if (data.supplierErpRef !== undefined) {
      updateFields.supplierErpRef = data.supplierErpRef ? data.supplierErpRef.trim() : null;
    }
    if (data.submittedCopyEmail !== undefined) {
      updateFields.submittedCopyEmail = data.submittedCopyEmail.trim() || null;
    }
    if (data.quoteValidityDays !== undefined) {
      updateFields.quoteValidityDays = parseQuoteValidityDays(data.quoteValidityDays);
    }
    if (Array.isArray(data.additionalCosts)) {
      if (data.additionalCosts.length > MAX_ADDITIONAL_COST_LINES) {
        throw new Error(`Maximum ${MAX_ADDITIONAL_COST_LINES} additional cost lines allowed.`);
      }
      updateFields.additionalCosts = sanitizeAdditionalCosts(data.additionalCosts, { keepEmpty: true });
    }
    if (data.grossSteelTonnage !== undefined && data.grossSteelTonnage !== null) {
      updateFields.grossSteelTonnage = Number(data.grossSteelTonnage);
    }
    if (data.offeredIncoterm) updateFields.offeredIncoterm = data.offeredIncoterm;
    if (data.discountTerms !== undefined) updateFields.discountTerms = data.discountTerms;
    if (data.hasDiscount !== undefined) updateFields.hasDiscount = data.hasDiscount;
    if (data.conversionCurrency) updateFields.conversionCurrency = data.conversionCurrency;
    if (data.conversionTargetCurrency) updateFields.conversionTargetCurrency = data.conversionTargetCurrency;
    if (data.conversionExchangeRate !== undefined) updateFields.conversionExchangeRate = Number(data.conversionExchangeRate);
    if (Array.isArray(data.steelContracts)) updateFields.steelContracts = data.steelContracts;
    if (Array.isArray(data.flangesContracts)) updateFields.flangesContracts = data.flangesContracts;
    if (Array.isArray(data.doorFramesContracts)) updateFields.doorFramesContracts = data.doorFramesContracts;
    if (Array.isArray(data.internalsContracts)) updateFields.internalsContracts = data.internalsContracts;
    if (data.modelQuotes && typeof data.modelQuotes === "object") {
      updateFields.modelQuotes = data.modelQuotes;
    }
    if (data.proposedSchedule !== undefined) {
      updateFields.proposedSchedule = data.proposedSchedule;
    }

    await db.update(dbConversionRfqs).set(updateFields).where(eq(dbConversionRfqs.id, rfq.id));

    await syncPortalConversionItems(rfq.id, data.conversionItems);

    return { success: true, draftSavedAt: draftSavedAtIso };
  });

export interface PortalContractMatrixEntry {
  id: string;
  source?: "portal_matrix";
  isSpot?: boolean;
  component: string;
  contract: string;
  supplierName?: string;
  contractId?: string;
  baselinePrice: number | null;
  currency: string;
  surcharges: number | null;
  contractIncoterm: string;
  portOfEntry: string;
  exchangeRate: number | null;
  logisticCost: number | null;
  deliveryIncoterm: string;
  incoterm?: string;
  handlingFeePct: number | null;
  handlingFeeRate?: number;
  antiDumpingPct: number | null;
  antiDumping?: number;
  tariffPct: number | null;
  quantity: number | null;
  allocatedQty?: number;
}

export interface SubmitQuoteReceiptResult {
  success: true;
  receiptEmailSent: boolean;
  receiptRecipients: string[];
  receiptPreviewUrl: string | null;
  receiptError?: string;
  pdfBase64: string;
  pdfFilename: string;
}

export const submitQuoteByToken = createServerFn({ method: "POST" })
  .inputValidator((d: { 
    token: string; 
    supplierErpRef?: string | null;
    netSteelTonnage?: number;
    scrapPct?: number;
    grossSteelTonnage?: number; 
    sapProjectCode?: string | null;
    milestone?: string | null;
    towerVariant?: string | null;
    drawingNoIec?: string | null;
    drawingNoDibt?: string | null;
    drawingRevision?: string | null;
    flangeCurrency?: string; 
    flangeExchangeRate?: number; 
    offeredIncoterm?: string;
    discountTerms?: string;
    hasDiscount?: boolean;
    steelTariff?: string;
    conversionCurrency?: string;
    conversionTargetCurrency?: string;
    conversionExchangeRate?: number;
    submittedCopyEmail?: string;
    quoteValidityDays: number;
    additionalCosts?: AdditionalCostItem[];
    steelContracts?: PortalContractMatrixEntry[];
    flangesContracts?: PortalContractMatrixEntry[];
    doorFramesContracts?: PortalContractMatrixEntry[];
    doorFrameDirectives?: QuotationPdfDoorDirectives;
    internalsContracts?: QuotationPdfInternalRow[];
    modelQuotes?: Record<string, PortalSavedModelQuote>;
    proposedSchedule?: SupplierScheduleProposal | null;
    tcoRows?: QuotationPdfTcoRow[];
    consolidatedTotals?: QuotationPdfConsolidatedTotal[];
    conversionTotalLocalPerTower?: number;
    conversionTotalPerTower?: number;
    conversionTotalProject?: number;
    grandTotalPerTowerEur?: number;
    grandTotalProjectEur?: number;
    conversionItems: { id: string; name?: string; category?: string; localCost?: number; cost: number; comments?: string | null; isDynamicOther?: boolean }[] 
  }) => d)
  .handler(async ({ data }): Promise<SubmitQuoteReceiptResult> => {
    await ensureQuoteEmailColumns();
    // Re-verify token
    const rfqQuery = await db.select().from(dbConversionRfqs).where(eq(dbConversionRfqs.accessToken, data.token));
    const rfq = rfqQuery[0];
    if (!rfq) throw new Error("Invalid token");
    
    if (rfq.tokenExpiresAt && new Date(rfq.tokenExpiresAt) < new Date()) {
      throw new Error("Token expired");
    }
    
    if (rfq.submittedAt) {
      const submittedDate = new Date(rfq.submittedAt);
      const now = new Date();
      const diffHours = (now.getTime() - submittedDate.getTime()) / (1000 * 60 * 60);
      if (diffHours > 24) {
        throw new Error("Submission locked (24h grace period expired)");
      }
    }

    const currentBom = await db.select().from(dbConversionRfqBomItems).where(eq(dbConversionRfqBomItems.rfqId, rfq.id));
    const directBuyTotal = currentBom.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0);
    const feeRate = Number(rfq.handlingFeeRate) || 0.02;
    const handlingFeeAmount = directBuyTotal * feeRate;
    const conversionTotal = data.conversionItems.reduce((sum, item) => sum + (Number(item.cost) || 0), 0);
    const towerCost = directBuyTotal + handlingFeeAmount + conversionTotal;
    const transportCost = Number(rfq.towerTransportCost) || 0;

    const validDays = parseQuoteValidityDays(data.quoteValidityDays);
    if (validDays === null) {
      throw new Error("Quotation validity days is required (1 to 365 calendar days).");
    }

    const dynamicOtherCount = data.conversionItems.filter((item) => item.isDynamicOther).length;
    if (dynamicOtherCount > 2) {
      throw new Error("Maximum 2 additional lines allowed under Others.");
    }
    if (Array.isArray(data.additionalCosts) && data.additionalCosts.length > MAX_ADDITIONAL_COST_LINES) {
      throw new Error(`Maximum ${MAX_ADDITIONAL_COST_LINES} additional cost lines allowed.`);
    }
    const sanitizedAdditionalCosts = sanitizeAdditionalCosts(data.additionalCosts);
    const additionalCostsSummary = summarizeAdditionalCosts(
      sanitizedAdditionalCosts,
      Math.max(1, Number(rfq.qty) || 1)
    );
    // Additional Logistics entered by the TM is classified under Logistics (added to Landed Cost), never under Conversion
    const totalLandedCost = towerCost + transportCost + additionalCostsSummary.logisticsPerTower;

    const submittedAtIso = new Date().toISOString();
    const quoteValidUntil = computeQuoteValidUntil(validDays, new Date(submittedAtIso));
    // Process update
    const updateFields: Record<string, unknown> = { 
      status: "Cotizado", 
      capable: true,
      submittedAt: submittedAtIso,
      quoteValidityDays: validDays,
      quoteValidUntil,
      additionalCosts: sanitizedAdditionalCosts,
      handlingFeeAmount,
      towerCost,
      totalLandedCost
    };
    if (data.submittedCopyEmail !== undefined) {
      updateFields.submittedCopyEmail = data.submittedCopyEmail.trim() || null;
    }
    if (data.supplierErpRef !== undefined) {
      updateFields.supplierErpRef = data.supplierErpRef ? data.supplierErpRef.trim() : null;
    }
    if (data.grossSteelTonnage !== undefined && data.grossSteelTonnage !== null) {
      updateFields.grossSteelTonnage = Number(data.grossSteelTonnage);
    }
    if (data.flangeCurrency) {
      updateFields.flangeCurrency = data.flangeCurrency;
    }
    if (data.flangeExchangeRate !== undefined && data.flangeExchangeRate !== null) {
      updateFields.flangeExchangeRate = Number(data.flangeExchangeRate);
    }
    if (data.offeredIncoterm) {
      updateFields.offeredIncoterm = data.offeredIncoterm;
    }
    if (data.discountTerms !== undefined) {
      updateFields.discountTerms = data.discountTerms;
    }
    if (data.hasDiscount !== undefined) {
      updateFields.hasDiscount = data.hasDiscount;
    }
    if (data.steelTariff !== undefined) {
      updateFields.steelTariff = data.steelTariff;
    }
    if (data.conversionCurrency) {
      updateFields.conversionCurrency = data.conversionCurrency;
    }
    if (data.conversionTargetCurrency) {
      updateFields.conversionTargetCurrency = data.conversionTargetCurrency;
    }
    if (data.conversionExchangeRate !== undefined && data.conversionExchangeRate !== null) {
      updateFields.conversionExchangeRate = Number(data.conversionExchangeRate);
    }

    const normalizeMatrixEntries = (
      entries?: PortalContractMatrixEntry[]
    ): PortalContractMatrixEntry[] | undefined => {
      if (!Array.isArray(entries)) return undefined;
      return entries.map((entry) => ({
        ...entry,
        source: "portal_matrix",
        contract: entry.isSpot ? "SPOT" : entry.contract,
        contractId: entry.isSpot ? "SPOT" : (entry.contractId || entry.contract),
        supplierName: entry.component,
        allocatedQty: entry.quantity ?? 0,
        incoterm: entry.deliveryIncoterm || entry.contractIncoterm || "",
        handlingFeeRate: entry.handlingFeePct !== null ? entry.handlingFeePct / 100 : 0,
        antiDumping: antiDumpingPercentToFraction(entry.antiDumpingPct),
      }));
    };

    const normalizedSteel = normalizeMatrixEntries(data.steelContracts);
    if (normalizedSteel) {
      updateFields.steelContracts = normalizedSteel;
    }
    const normalizedFlanges = normalizeMatrixEntries(data.flangesContracts);
    if (normalizedFlanges) {
      updateFields.flangesContracts = normalizedFlanges;
    }
    const normalizedDoorFrames = normalizeMatrixEntries(data.doorFramesContracts);
    if (normalizedDoorFrames) {
      updateFields.doorFramesContracts = normalizedDoorFrames;
    }
    if (Array.isArray(data.internalsContracts) && data.internalsContracts.length > 0) {
      updateFields.internalsContracts = data.internalsContracts;
    }
    if (data.modelQuotes && typeof data.modelQuotes === "object") {
      updateFields.modelQuotes = data.modelQuotes;
    }
    if (data.proposedSchedule !== undefined) {
      updateFields.proposedSchedule = data.proposedSchedule;
    }

    await db.update(dbConversionRfqs)
      .set(updateFields)
      .where(eq(dbConversionRfqs.id, rfq.id));
      
    await syncPortalConversionItems(rfq.id, data.conversionItems);

    const isBaselineAcceptance = Boolean(rfq.prefillMatchTier && data.conversionItems.length > 0);
    const justificationText = isBaselineAcceptance
      ? `Supplier accepted the pre-filled baseline quotation (${rfq.prefillMatchTier === 'cra' ? 'CRA Agreement' : 'Historical SPOT'}) in the Supplier Portal (Incoterm FCA)`
      : "Supplier submitted their costs via the Supplier Portal";

    const recordedVer = await recordSubmittedQuotationVersion({
      rfqId: rfq.id,
      submittedAtIso,
      submittedBy:
        data.submittedCopyEmail?.trim() ||
        rfq.dispatchedToEmail ||
        rfq.manufacturerName ||
        "Supplier (External)",
      submissionSource: "supplier_portal",
      revisionNote: isBaselineAcceptance
        ? `Baseline accepted (${rfq.prefillMatchTier === "cra" ? "CRA" : "Historical SPOT"})`
        : "Submitted via Supplier Portal",
      supplierErpRef: data.supplierErpRef ?? rfq.supplierErpRef ?? null,
      offeredIncoterm: data.offeredIncoterm ?? rfq.offeredIncoterm ?? null,
      conversionCurrency: data.conversionCurrency ?? rfq.conversionCurrency ?? "EUR",
      conversionTargetCurrency:
        data.conversionTargetCurrency ?? rfq.conversionTargetCurrency ?? "EUR",
      conversionExchangeRate:
        data.conversionExchangeRate !== undefined && data.conversionExchangeRate !== null
          ? Number(data.conversionExchangeRate)
          : rfq.conversionExchangeRate ?? 1.0,
      flangeCurrency: data.flangeCurrency ?? rfq.flangeCurrency ?? "EUR",
      flangeExchangeRate:
        data.flangeExchangeRate !== undefined && data.flangeExchangeRate !== null
          ? Number(data.flangeExchangeRate)
          : rfq.flangeExchangeRate ?? 1.0,
      quoteValidityDays: validDays,
      quoteValidUntil,
      directBuyTotal,
      handlingFeeAmount,
      conversionTotal,
      towerCost,
      totalLandedCost,
      conversionItems: data.conversionItems.map((it, idx) => ({
        name: it.name || `Operation ${idx + 1}`,
        category: it.category ?? null,
        localCost: it.localCost !== undefined ? Number(it.localCost) : null,
        cost: Number(it.cost) || 0,
        comments: it.comments ?? null,
        isDynamicOther: Boolean(it.isDynamicOther),
      })),
      additionalCosts: sanitizedAdditionalCosts,
      internalsContracts:
        Array.isArray(data.internalsContracts) && data.internalsContracts.length > 0
          ? data.internalsContracts
          : rfq.internalsContracts,
      proposedSchedule:
        data.proposedSchedule !== undefined
          ? data.proposedSchedule
          : (rfq.proposedSchedule as SupplierScheduleProposal | null) ?? null,
      grossSteelTonnage:
        data.grossSteelTonnage !== undefined && data.grossSteelTonnage !== null
          ? Number(data.grossSteelTonnage)
          : rfq.grossSteelTonnage ?? null,
      hasDiscount: Boolean(data.hasDiscount ?? rfq.hasDiscount),
      discountTerms: data.discountTerms ?? rfq.discountTerms ?? null,
      steelTariff: data.steelTariff ?? rfq.steelTariff ?? null,
      project: rfq.project || "Unknown Project",
      manufacturer: rfq.manufacturerName || "Unknown Supplier",
      model: rfq.model || "Unknown Model",
      qty: Number(rfq.qty) || 1,
      drawingSnapshot: (rfq.drawingSnapshot as RfqDrawingSnapshot | null) ?? null,
      tcoSnapshot: rfq.tcoSnapshot ?? null,
    });

    await completeTmDeviationSubmission({
      rfqId: rfq.id,
      versionNumber: recordedVer.versionNumber,
      submittedAtIso,
    }).catch((e) => console.warn("[submitQuoteByToken] completeTmDeviationSubmission failed:", e));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: isBaselineAcceptance
        ? `Baseline Accepted (v${recordedVer.versionNumber} · External Portal)`
        : `Quotation Received (v${recordedVer.versionNumber} · External Portal)`,
      newValue: `Status: Quoted · v${recordedVer.versionNumber} (Landed Cost: €${Math.round(totalLandedCost).toLocaleString()})`,
      justification: justificationText,
      userName: "Supplier (External)"
    });

    // Build official PDF receipt and dispatch email copy to manufacturer contacts + copy email
    const wtgCount = Math.max(1, Number(rfq.qty) || 1);
    const receiptRecipients = await resolveManufacturerEmails(rfq.manufacturerId, [
      rfq.dispatchedToEmail,
      data.submittedCopyEmail,
    ]);

    const pdfConversionItems = data.conversionItems.map((it, idx) => ({
      name: it.name || `Operation ${idx + 1}`,
      category: it.category || "Conversion",
      localCost: it.localCost !== undefined ? Number(it.localCost) : undefined,
      cost: Number(it.cost) || 0,
      comments: it.comments ?? null,
    }));

    const convPerTower =
      data.conversionTotalPerTower !== undefined ? data.conversionTotalPerTower : conversionTotal;
    const convProject =
      data.conversionTotalProject !== undefined ? data.conversionTotalProject : convPerTower * wtgCount;
    const grandPerTower =
      data.grandTotalPerTowerEur !== undefined ? data.grandTotalPerTowerEur : totalLandedCost;
    const grandProject =
      data.grandTotalProjectEur !== undefined ? data.grandTotalProjectEur : grandPerTower * wtgCount;

    const frozenPdfDrawing = rfq.drawingSnapshot
      ? lookupDrawingInSnapshot(rfq.drawingSnapshot, rfq.model || "")
      : null;
    const legacyResolvedDrawings: Record<string, TowerDrawingResolution> =
      !frozenPdfDrawing && rfq.model
        ? await resolveTowerDrawingsByModelNames([rfq.model]).catch(
            (): Record<string, TowerDrawingResolution> => ({})
          )
        : {};
    const dbDrawing = frozenPdfDrawing ?? (rfq.model ? legacyResolvedDrawings[rfq.model] : undefined);

    const pdfInput = {
      offerId: rfq.id,
      supplierErpRef: data.supplierErpRef ?? rfq.supplierErpRef ?? null,
      projectName: rfq.project || rfq.id,
      sapProjectCode: data.sapProjectCode ?? null,
      milestone: data.milestone ?? null,
      manufacturerName: rfq.manufacturerName || "Tower Manufacturer",
      towerModel: rfq.model || "—",
      towerVariant: data.towerVariant ?? null,
      drawingNoIec: frozenPdfDrawing?.drawingNoIec ?? data.drawingNoIec ?? dbDrawing?.drawingNoIec ?? null,
      drawingNoDibt: frozenPdfDrawing?.drawingNoDibt ?? data.drawingNoDibt ?? dbDrawing?.drawingNoDibt ?? null,
      drawingRevision: frozenPdfDrawing?.drawingRevision ?? data.drawingRevision ?? dbDrawing?.drawingRevision ?? null,
      wtgCount,
      netSteelTonnage: data.netSteelTonnage ?? (rfq.steelTonnage ? Number(rfq.steelTonnage) : undefined),
      scrapPct: data.scrapPct,
      grossSteelTonnage: Number(data.grossSteelTonnage ?? rfq.grossSteelTonnage ?? rfq.steelTonnage ?? 0),
      offeredIncoterm: data.offeredIncoterm || rfq.offeredIncoterm || "EXW",
      hasDiscount: Boolean(data.hasDiscount ?? rfq.hasDiscount),
      discountTerms: data.discountTerms ?? rfq.discountTerms ?? null,
      conversionCurrency: data.conversionCurrency || rfq.conversionCurrency || "EUR",
      conversionTargetCurrency: data.conversionTargetCurrency || rfq.conversionTargetCurrency || "EUR",
      conversionExchangeRate: Number(data.conversionExchangeRate ?? rfq.conversionExchangeRate ?? 1.0),
      submittedAtIso,
      quoteValidityDays: validDays,
      quoteValidUntil,
      additionalCosts: sanitizedAdditionalCosts,
      recipients: receiptRecipients,
      steelContracts: normalizedSteel || [],
      flangesContracts: normalizedFlanges || [],
      doorFramesContracts: normalizedDoorFrames || [],
      doorFrameDirectives: data.doorFrameDirectives ?? null,
      internalsContracts: data.internalsContracts || [],
      conversionItems: pdfConversionItems,
      conversionTotalLocalPerTower: data.conversionTotalLocalPerTower,
      conversionTotalPerTower: convPerTower,
      conversionTotalProject: convProject,
      tcoRows: data.tcoRows || [],
      consolidatedTotals: data.consolidatedTotals || [],
      grandTotalPerTowerEur: grandPerTower,
      grandTotalProjectEur: grandProject,
    };

    const { buffer: pdfBuffer, filename: pdfFilename } = await generateQuotationPdf(pdfInput);

    let receiptEmailSent = false;
    let receiptPreviewUrl: string | null = null;
    let receiptError: string | undefined;

    if (receiptRecipients.length > 0) {
      const emailHtml = buildQuotationReceiptEmailHtml(pdfInput);
      const receiptMail = await sendMailWithFallback({
        to: receiptRecipients,
        subject: `Nordex Partner Portal — Quotation Copy (${pdfInput.projectName} · ${pdfInput.offerId})`,
        html: emailHtml,
        attachments: [
          {
            filename: pdfFilename,
            content: pdfBuffer,
            contentType: "application/pdf",
          },
        ],
      });
      receiptEmailSent = receiptMail.sent;
      receiptPreviewUrl = receiptMail.previewUrl || null;
      receiptError = receiptMail.error;
      if (receiptPreviewUrl) {
        console.log(`[Quotation Receipt] Preview URL for ${receiptRecipients.join(", ")}: ${receiptPreviewUrl}`);
      } else if (receiptError) {
        console.error("[Quotation Receipt] Failed to send confirmation email:", receiptError);
      }
    }

    return {
      success: true,
      receiptEmailSent,
      receiptRecipients,
      receiptPreviewUrl,
      receiptError,
      pdfBase64: pdfBuffer.toString("base64"),
      pdfFilename,
    };
  });

export const getRfqAuditLogs = createServerFn({ method: "GET" })
  .inputValidator((d: { rfqId: string }) => d)
  .handler(async ({ data }) => {
    const logs = await db.select()
      .from(dbConversionRfqAuditLog)
      .where(eq(dbConversionRfqAuditLog.rfqId, data.rfqId))
      .orderBy(desc(dbConversionRfqAuditLog.timestamp));
    return logs;
  });

const requestExtensionSchema = z.object({
  token: z.string().min(1),
  requestedDays: z.number().int().min(1).max(30).default(7),
  reason: z.string().min(3, "Please provide a brief reason for the extension request.").max(600),
});

export type RequestExtensionInput = z.infer<typeof requestExtensionSchema>;

/**
 * Supplier-side action: submits a validity extension request to Nordex GSMs.
 * IMPORTANT: Suppliers CANNOT extend the deadline themselves — only GSMs can approve and extend it.
 */
export const requestRfqValidityExtension = createServerFn({ method: "POST" })
  .inputValidator((d: RequestExtensionInput) => requestExtensionSchema.parse(d))
  .handler(async ({ data }) => {
    await ensureQuoteEmailColumns();
    const rfqQuery = await db
      .select()
      .from(dbConversionRfqs)
      .where(eq(dbConversionRfqs.accessToken, data.token))
      .limit(1);

    const rfq = rfqQuery[0];
    if (!rfq) {
      throw new Error("Invalid RFQ token.");
    }

    const nowIso = new Date().toISOString();
    const cleanedReason = data.reason.trim();

    await db
      .update(dbConversionRfqs)
      .set({
        extensionRequestedAt: nowIso,
        extensionRequestedDays: data.requestedDays,
        extensionRequestReason: cleanedReason,
        extensionRequestStatus: "pending",
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: "Validity Extension Requested (Supplier)",
      previousValue: rfq.tokenExpiresAt ? rfq.tokenExpiresAt.slice(0, 10) : "No expiry set",
      newValue: `+${data.requestedDays} days requested (Pending GSM approval)`,
      justification: cleanedReason,
      userName: rfq.manufacturerName || "External Supplier",
    });

    // Notify Conversion GSMs in-app so they can review & extend validity
    const gsmRecipients = [
      "oriol-arana",
      "alisherov-mahmudjon",
      "khor-ai-ling",
      "torunergil-kuscan-betuel",
      "kim-yeha",
    ];
    for (const userId of gsmRecipients) {
      await db
        .insert(dbUserNotifications)
        .values({
          id: crypto.randomUUID(),
          recipientUserId: userId,
          recipientRoleId: "conversion",
          authorName: rfq.manufacturerName || "Tower Manufacturer",
          authorRole: "External Supplier",
          projectKey: rfq.id,
          projectName: rfq.project || rfq.id,
          commentContent: `Requested +${data.requestedDays} days RFQ validity extension for ${rfq.project || rfq.id} (${rfq.id}). Reason: ${cleanedReason}`,
          isRead: false,
          createdAt: nowIso,
        })
        .catch(() => {});
    }

    return {
      success: true,
      requestedAt: nowIso,
      requestedDays: data.requestedDays,
      status: "pending" as const,
    };
  });

const extendValiditySchema = z.object({
  rfqId: z.string().min(1),
  additionalDays: z.number().int().min(1).max(90),
  gsmUserName: z.string().min(1).default("Conversion GSM"),
  gsmNote: z.string().max(500).optional(),
  origin: z.string().optional(),
});

export type ExtendValidityInput = z.infer<typeof extendValiditySchema>;

/**
 * GSM-only action: manually extends the validity date of an RFQ portal link
 * and emails the supplier with the updated deadline.
 */
export const extendRfqValidity = createServerFn({ method: "POST" })
  .inputValidator((d: ExtendValidityInput) => extendValiditySchema.parse(d))
  .handler(async ({ data }) => {
    await ensureQuoteEmailColumns();
    const rfqQuery = await db
      .select()
      .from(dbConversionRfqs)
      .where(eq(dbConversionRfqs.id, data.rfqId))
      .limit(1);

    const rfq = rfqQuery[0];
    if (!rfq) {
      throw new Error("RFQ not found.");
    }

    const token = rfq.accessToken || crypto.randomUUID();
    const now = new Date();
    const currentExpiry = rfq.tokenExpiresAt ? new Date(rfq.tokenExpiresAt) : now;
    // Extend from the later of now or existing expiry so expired links get full additionalDays from today
    const baseDate = currentExpiry > now ? currentExpiry : now;
    const newExpiry = new Date(baseDate.getTime());
    newExpiry.setDate(newExpiry.getDate() + data.additionalDays);
    const newExpiryIso = newExpiry.toISOString();

    await db
      .update(dbConversionRfqs)
      .set({
        accessToken: token,
        tokenExpiresAt: newExpiryIso,
        extensionRequestStatus: "approved",
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: "Validity Extended by GSM",
      previousValue: rfq.tokenExpiresAt ? rfq.tokenExpiresAt.slice(0, 10) : "None",
      newValue: `${newExpiryIso.slice(0, 10)} (+${data.additionalDays} days)`,
      justification:
        (data.gsmNote && data.gsmNote.trim()) ||
        `GSM extended portal link validity by ${data.additionalDays} days.`,
      userName: data.gsmUserName,
    });

    // Notify supplier via email with updated deadline & same portal link
    const recipients = await resolveManufacturerEmails(rfq.manufacturerId, [
      rfq.dispatchedToEmail,
      rfq.submittedCopyEmail,
    ]);

    const appOrigin = (data.origin || process.env.APP_URL || "http://localhost:8080").replace(/\/+$/, "");
    const magicLink = `${appOrigin}/portal/quote?token=${token}`;
    let emailSent = false;
    let previewUrl: string | null = null;

    if (recipients.length > 0) {
      const deadlineLabel = newExpiryIso.slice(0, 10);
      const noteHtml =
        data.gsmNote && data.gsmNote.trim()
          ? `<p style="margin:12px 0;padding:10px 14px;background:#F8FAFC;border-left:3px solid #0D3A6B;font-size:13px;color:#334155;"><strong>Note from Nordex GSM:</strong> ${data.gsmNote.trim()}</p>`
          : "";
      const mailRes = await sendMailWithFallback({
        to: recipients.join(", "),
        subject: `Nordex RFQ Validity Extended — ${rfq.project || rfq.id} (New Deadline: ${deadlineLabel})`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #CBD5E1;border-radius:10px;overflow:hidden;">
            <div style="background:#0D3A6B;color:#FFFFFF;padding:20px 24px;">
              <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#93C5FD;">Nordex Global Supply Chain</div>
              <h2 style="margin:6px 0 0;font-size:18px;">RFQ Portal Validity Extended</h2>
            </div>
            <div style="padding:22px 24px;color:#0F172A;font-size:14px;line-height:1.55;">
              <p>Dear <strong>${rfq.manufacturerName || "Partner"}</strong> Team,</p>
              <p>Your quotation portal link for project <strong>${rfq.project || rfq.id}</strong> (RFQ <code>${rfq.id}</code>) has been extended by <strong>${data.additionalDays} days</strong>.</p>
              <p><strong>New Expiration Date:</strong> ${deadlineLabel}</p>
              ${noteHtml}
              <p style="margin:20px 0;">
                <a href="${magicLink}" style="display:inline-block;padding:11px 20px;background:#0D3A6B;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600;">
                  Open Nordex Quotation Portal
                </a>
              </p>
              <p style="font-size:12px;color:#64748B;">Approved by: ${data.gsmUserName}</p>
            </div>
          </div>
        `,
      });
      emailSent = mailRes.sent;
      previewUrl = mailRes.previewUrl || null;
    }

    return {
      success: true,
      rfqId: rfq.id,
      newExpiresAt: newExpiryIso,
      additionalDays: data.additionalDays,
      emailSent,
      recipients,
      previewUrl,
    };
  });

const retrieveLatestRfqDrawingsSchema = z.object({
  modelNames: z.array(z.string().min(1)).min(1),
  rfqId: z.string().nullable().optional(),
});

export type RetrieveLatestRfqDrawingsInput = z.infer<typeof retrieveLatestRfqDrawingsSchema>;

export interface RetrieveLatestRfqDrawingsResult {
  snapshot: RfqDrawingSnapshot | null;
  refreshed: boolean;
  isFrozen: boolean;
}

export const retrieveLatestRfqDrawings = createServerFn({ method: "POST" })
  .inputValidator((d: RetrieveLatestRfqDrawingsInput) => retrieveLatestRfqDrawingsSchema.parse(d))
  .handler(async ({ data }): Promise<RetrieveLatestRfqDrawingsResult> => {
    const cleanModels = Array.from(
      new Set(
        data.modelNames
          .flatMap((m) => extractModelNamesFromRfqModelString(m))
          .map((m) => m.trim())
          .filter(Boolean)
      )
    );
    if (cleanModels.length === 0) {
      return { snapshot: null, refreshed: false, isFrozen: false };
    }

    if (data.rfqId) {
      const existingRows = await db
        .select({
          id: dbConversionRfqs.id,
          status: dbConversionRfqs.status,
          accessToken: dbConversionRfqs.accessToken,
          dispatchedToEmail: dbConversionRfqs.dispatchedToEmail,
          submittedAt: dbConversionRfqs.submittedAt,
          drawingSnapshot: dbConversionRfqs.drawingSnapshot,
        })
        .from(dbConversionRfqs)
        .where(eq(dbConversionRfqs.id, data.rfqId))
        .limit(1);

      const existing = existingRows[0];
      if (existing && isRfqSnapshotFrozen(existing)) {
        return {
          snapshot: (existing.drawingSnapshot as RfqDrawingSnapshot | null) ?? null,
          refreshed: false,
          isFrozen: true,
        };
      }
    }

    const resolvedMap = await resolveTowerDrawingsByModelNames(cleanModels);
    const freshSnapshot = buildDrawingSnapshotFromMap(cleanModels, resolvedMap);

    if (data.rfqId && freshSnapshot) {
      await db
        .update(dbConversionRfqs)
        .set({ drawingSnapshot: freshSnapshot })
        .where(eq(dbConversionRfqs.id, data.rfqId));
    }

    return {
      snapshot: freshSnapshot,
      refreshed: true,
      isFrozen: false,
    };
  });

const rfqQuoteVersionsInputSchema = z.object({
  rfqId: z.string().min(1),
});

export type RfqQuoteVersionsInput = z.infer<typeof rfqQuoteVersionsInputSchema>;

export const getRfqQuoteVersions = createServerFn({ method: "GET" })
  .inputValidator((d: RfqQuoteVersionsInput) => rfqQuoteVersionsInputSchema.parse(d))
  .handler(async ({ data }): Promise<RfqQuotationVersionRecord[]> => {
    return listQuoteVersionsForRfq(data.rfqId);
  });

export const getSubmittedQuotationsOverview = createServerFn({ method: "GET" }).handler(
  async (): Promise<RfqQuotationVersionRecord[]> => {
    return listAllSubmittedQuotationVersions();
  }
);

const requestRevisedQuoteSchema = z.object({
  rfqId: z.string().min(1),
  additionalDays: z.number().int().min(1).max(60).default(7),
  reason: z.string().max(600).optional(),
  origin: z.string().optional(),
  requestedBy: z.string().min(1).max(120).default("Nordex Conversion GSM"),
});

export type RequestRevisedQuoteInput = z.infer<typeof requestRevisedQuoteSchema>;

export interface RequestRevisedQuoteResult {
  success: boolean;
  rfqId: string;
  retainedVersionCount: number;
  newExpiresAt: string;
  magicLink: string;
  emailSent: boolean;
  recipients: string[];
}

/**
 * Re-opens the supplier portal for a revised quotation round (e.g. BAFO) while retaining
 * all previously submitted versions (v1, v2...) intact and immutable.
 * Does NOT create a new version row — a new version is only recorded when the supplier submits.
 */
export const requestRevisedQuote = createServerFn({ method: "POST" })
  .inputValidator((d: RequestRevisedQuoteInput) => requestRevisedQuoteSchema.parse(d))
  .handler(async ({ data }): Promise<RequestRevisedQuoteResult> => {
    await ensureQuoteEmailColumns();
    const rfqRows = await db
      .select()
      .from(dbConversionRfqs)
      .where(eq(dbConversionRfqs.id, data.rfqId))
      .limit(1);
    const rfq = rfqRows[0];
    if (!rfq) throw new Error("RFQ not found");
    if (rfq.status === "Adjudicado") {
      throw new Error("Cannot request a revised quotation on an already awarded RFQ.");
    }

    const existingVersions = await listQuoteVersionsForRfq(rfq.id);
    if (existingVersions.length === 0) {
      throw new Error(
        "A revised quotation can only be requested after the supplier has submitted at least one official quotation."
      );
    }

    const token = rfq.accessToken || crypto.randomUUID();
    const newExpiry = new Date();
    newExpiry.setDate(newExpiry.getDate() + data.additionalDays);
    const newExpiryIso = newExpiry.toISOString();
    const reasonText =
      data.reason?.trim() || "Revised quotation round requested by Nordex Procurement";

    await db
      .update(dbConversionRfqs)
      .set({
        accessToken: token,
        tokenExpiresAt: newExpiryIso,
        submittedAt: null,
        status: "En Re-negociación",
        extensionRequestStatus: null,
      })
      .where(eq(dbConversionRfqs.id, rfq.id));

    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: rfq.id,
      action: `Revised Quotation Requested (v${existingVersions.length} retained)`,
      previousValue: `Status: ${rfq.status} (v${existingVersions.length})`,
      newValue: `Status: Under Negotiation · Portal reopened until ${newExpiryIso.slice(0, 10)}`,
      justification: reasonText,
      userName: data.requestedBy,
    });

    const recipients = await resolveManufacturerEmails(rfq.manufacturerId, [
      rfq.dispatchedToEmail,
      rfq.submittedCopyEmail,
    ]);
    const appOrigin = (data.origin || process.env.APP_URL || "http://localhost:8080").replace(
      /\/+$/,
      ""
    );
    const magicLink = `${appOrigin}/portal/quote?token=${token}`;
    let emailSent = false;

    if (recipients.length > 0) {
      const deadlineLabel = newExpiryIso.slice(0, 10);
      const mailRes = await sendMailWithFallback({
        to: recipients.join(", "),
        subject: `Nordex RFQ Revised Quotation Request — ${rfq.project || rfq.id} (Deadline: ${deadlineLabel})`,
        html: `
          <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;border:1px solid #CBD5E1;border-radius:10px;overflow:hidden;">
            <div style="background:#0D3A6B;color:#FFFFFF;padding:20px 24px;">
              <div style="font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#93C5FD;">Nordex Global Supply Chain</div>
              <h2 style="margin:6px 0 0;font-size:18px;">Revised Quotation Requested (Next Round)</h2>
            </div>
            <div style="padding:22px 24px;color:#0F172A;font-size:14px;line-height:1.55;">
              <p>Dear <strong>${rfq.manufacturerName || "Partner"}</strong> Team,</p>
              <p>Nordex has reopened the quotation portal for project <strong>${rfq.project || rfq.id}</strong> (RFQ <code>${rfq.id}</code>) so you can submit a revised offer. Your previous quotation (<strong>v${existingVersions.length}</strong>) has been preserved for audit traceability.</p>
              <p style="margin:12px 0;padding:10px 14px;background:#F8FAFC;border-left:3px solid #0D3A6B;font-size:13px;color:#334155;"><strong>Note from Nordex:</strong> ${reasonText}</p>
              <p><strong>Submission Deadline:</strong> ${deadlineLabel}</p>
              <p style="margin:20px 0;">
                <a href="${magicLink}" style="display:inline-block;padding:11px 20px;background:#0D3A6B;color:#FFFFFF;text-decoration:none;border-radius:6px;font-weight:600;">
                  Open Nordex Quotation Portal
                </a>
              </p>
            </div>
          </div>
        `,
      });
      emailSent = mailRes.sent;
    }

    return {
      success: true,
      rfqId: rfq.id,
      retainedVersionCount: existingVersions.length,
      newExpiresAt: newExpiryIso,
      magicLink,
      emailSent,
      recipients,
    };
  });
