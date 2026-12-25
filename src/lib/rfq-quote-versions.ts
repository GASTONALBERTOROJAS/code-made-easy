import type { AdditionalCostItem } from "@/lib/additional-costs";
import type { SupplierScheduleProposal } from "@/lib/schedule-proposal";

export type QuotationLifecycleEvent =
  | "dispatch"
  | "save_draft"
  | "request_revision"
  | "submit_portal_quote"
  | "submit_internal_quote";

export interface RfqQuoteVersionConversionItem {
  name: string;
  category?: string | null;
  localCost?: number | null;
  cost: number;
  comments?: string | null;
  isDynamicOther?: boolean;
}

export interface RfqQuoteVersionInternalsDeviation {
  component: string;
  supplier: string;
  nordexPriceEur: number;
  tmPriceEur: number;
  deltaEur: number;
  justification?: string | null;
}

export interface RfqQuoteVersionSnapshot {
  project: string;
  manufacturer: string;
  model: string;
  qty: number;
  grossSteelTonnage: number | null;
  hasDiscount: boolean;
  discountTerms: string | null;
  steelTariff: string | null;
  conversionItems: RfqQuoteVersionConversionItem[];
  additionalCosts: AdditionalCostItem[];
  internalsDeviations: RfqQuoteVersionInternalsDeviation[];
  proposedSchedule: SupplierScheduleProposal | null;
  drawingSummary: string | null;
  tcoFile: string | null;
}

export interface RfqQuotationVersionRecord {
  id: string;
  rfqId: string;
  versionNumber: number;
  isLatest: boolean;
  submittedAt: string;
  submittedBy: string | null;
  submissionSource: string;
  revisionNote: string | null;
  supplierErpRef: string | null;
  offeredIncoterm: string | null;
  conversionCurrency: string | null;
  conversionTargetCurrency: string | null;
  conversionExchangeRate: number | null;
  flangeCurrency: string | null;
  flangeExchangeRate: number | null;
  quoteValidityDays: number | null;
  quoteValidUntil: string | null;
  directBuyTotal: number;
  handlingFeeAmount: number;
  conversionTotal: number;
  additionalCostsTotal: number;
  towerCost: number;
  totalLandedCost: number;
  snapshot: RfqQuoteVersionSnapshot;
  // Enriched parent RFQ context for overview rendering
  project: string;
  manufacturer: string;
  model: string;
  qty: number;
  rfqStatus: string;
  totalVersionsForRfq: number;
}

export interface RfqQuoteVersionLineChange {
  name: string;
  previousCost: number;
  currentCost: number;
  delta: number;
}

export interface RfqQuotationVersionDelta {
  previousVersionNumber: number;
  conversionDelta: number;
  additionalCostsDelta: number;
  landedDelta: number;
  validityDaysDelta: number | null;
  previousIncoterm: string | null;
  currentIncoterm: string | null;
  incotermChanged: boolean;
  previousScheduleDeltaWeeks: number | null;
  currentScheduleDeltaWeeks: number | null;
  scheduleChanged: boolean;
  changedConversionLines: RfqQuoteVersionLineChange[];
}

/**
 * Enforces strict version retention rules:
 * Dispatches, drafts, and revision requests NEVER create quotation versions.
 * Only an official quotation submission by the supplier (or internal simulator) creates a version.
 */
export function shouldRecordQuotationVersion(event: QuotationLifecycleEvent): boolean {
  return event === "submit_portal_quote" || event === "submit_internal_quote";
}

/**
 * Computes the next sequential quotation version number (1, 2, 3...) for a given RFQ.
 */
export function computeNextQuotationVersionNumber(existingVersionNumbers: number[]): number {
  if (!Array.isArray(existingVersionNumbers) || existingVersionNumbers.length === 0) {
    return 1;
  }
  const maxVersion = existingVersionNumbers.reduce(
    (max, n) => (Number.isFinite(n) && n > max ? Math.floor(n) : max),
    0
  );
  return maxVersion + 1;
}

/**
 * Extracts supplier-reported Tower Manufacturer Price deviations from persisted internals rows.
 */
export function extractInternalsDeviationsFromContracts(
  internalsContracts: unknown
): RfqQuoteVersionInternalsDeviation[] {
  if (!Array.isArray(internalsContracts)) return [];
  const deviations: RfqQuoteVersionInternalsDeviation[] = [];

  for (const raw of internalsContracts) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const nordexRaw =
      row.totalEur ??
      row.nordexTotalEur ??
      row.materialCostEur ??
      row.unitPrice ??
      row.totalPrice;
    const tmRaw = row.tmPriceEur ?? row.towerManufacturerPrice;
    if (tmRaw === null || tmRaw === undefined || tmRaw === "") continue;
    const nordexPriceEur = Number(nordexRaw) || 0;
    const tmPriceEur = Number(tmRaw);
    if (!Number.isFinite(tmPriceEur)) continue;
    const deltaEur = Math.round((tmPriceEur - nordexPriceEur) * 100) / 100;
    if (Math.abs(deltaEur) < 0.01) continue;

    deviations.push({
      component: String(row.component || row.category || row.name || "Component"),
      supplier: String(row.supplier || row.supplierName || "—"),
      nordexPriceEur,
      tmPriceEur,
      deltaEur,
      justification:
        typeof row.tmPriceJustification === "string" && row.tmPriceJustification.trim()
          ? row.tmPriceJustification.trim()
          : typeof row.justification === "string" && row.justification.trim()
            ? row.justification.trim()
            : null,
    });
  }

  return deviations;
}

/**
 * Computes exact per-tower deltas and line-by-line conversion differences between
 * a quotation version and the immediately preceding version.
 */
export function computeQuotationVersionDelta(
  current: RfqQuotationVersionRecord,
  previous: RfqQuotationVersionRecord | null | undefined
): RfqQuotationVersionDelta | null {
  if (!previous) return null;

  const round2 = (v: number): number => Math.round(v * 100) / 100;
  const prevItems = new Map<string, number>();
  for (const item of previous.snapshot.conversionItems || []) {
    const key = item.name.trim();
    prevItems.set(key, (prevItems.get(key) || 0) + (Number(item.cost) || 0));
  }

  const currItems = new Map<string, number>();
  for (const item of current.snapshot.conversionItems || []) {
    const key = item.name.trim();
    currItems.set(key, (currItems.get(key) || 0) + (Number(item.cost) || 0));
  }

  const allNames = Array.from(new Set([...prevItems.keys(), ...currItems.keys()]));
  const changedConversionLines: RfqQuoteVersionLineChange[] = [];
  for (const name of allNames) {
    const previousCost = round2(prevItems.get(name) || 0);
    const currentCost = round2(currItems.get(name) || 0);
    const delta = round2(currentCost - previousCost);
    if (Math.abs(delta) >= 0.01) {
      changedConversionLines.push({ name, previousCost, currentCost, delta });
    }
  }

  const prevValidity = previous.quoteValidityDays;
  const currValidity = current.quoteValidityDays;
  const validityDaysDelta =
    prevValidity !== null && currValidity !== null ? currValidity - prevValidity : null;

  const prevIncoterm = previous.offeredIncoterm?.trim() || null;
  const currIncoterm = current.offeredIncoterm?.trim() || null;

  const prevSchedDelta = previous.snapshot.proposedSchedule?.deltaWeeks ?? null;
  const currSchedDelta = current.snapshot.proposedSchedule?.deltaWeeks ?? null;

  return {
    previousVersionNumber: previous.versionNumber,
    conversionDelta: round2(current.conversionTotal - previous.conversionTotal),
    additionalCostsDelta: round2(current.additionalCostsTotal - previous.additionalCostsTotal),
    landedDelta: round2(current.totalLandedCost - previous.totalLandedCost),
    validityDaysDelta,
    previousIncoterm: prevIncoterm,
    currentIncoterm: currIncoterm,
    incotermChanged: prevIncoterm !== currIncoterm,
    previousScheduleDeltaWeeks: prevSchedDelta,
    currentScheduleDeltaWeeks: currSchedDelta,
    scheduleChanged: prevSchedDelta !== currSchedDelta,
    changedConversionLines,
  };
}

/**
 * Filters and sorts submitted quotation versions for the Submitted Quotations Overview.
 */
export function filterSubmittedQuotationsOverview(
  versions: RfqQuotationVersionRecord[],
  options: {
    latestOnly: boolean;
    searchQuery?: string;
    rfqStatusFilter?: string;
  }
): RfqQuotationVersionRecord[] {
  const q = (options.searchQuery || "").trim().toLowerCase();
  const statusFilter = (options.rfqStatusFilter || "all").trim();

  return versions
    .filter((v) => {
      if (options.latestOnly && !v.isLatest) return false;
      if (statusFilter !== "all" && v.rfqStatus !== statusFilter) return false;
      if (q) {
        const hay = [
          v.rfqId,
          `v${v.versionNumber}`,
          v.project,
          v.manufacturer,
          v.model,
          v.supplierErpRef,
          v.offeredIncoterm,
          v.rfqStatus,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const timeDiff = Date.parse(b.submittedAt) - Date.parse(a.submittedAt);
      if (Number.isFinite(timeDiff) && timeDiff !== 0) return timeDiff;
      return b.versionNumber - a.versionNumber;
    });
}
