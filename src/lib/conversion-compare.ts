import {
  normalizeRfqInternalsList,
  summarizeRfqInternals,
  type NormalizedInternalsRow,
  type RfqInternalsAllocationRecord,
  type RfqInternalsSummary,
} from "./conversion-internals-view";
import type { SupplierScheduleProposal } from "./schedule-proposal";
import {
  sanitizeAdditionalCosts,
  summarizeAdditionalCosts,
  type AdditionalCostItem,
  type AdditionalCostsSummary,
} from "./additional-costs";

export interface CompareConversionItemInput {
  id?: string;
  name: string;
  cost?: number;
  comments?: string | null;
}

export interface CompareBomItemInput {
  type?: string;
  totalPrice?: number;
}

export interface CompareMatrixEntryInput {
  source?: string;
  baselinePrice?: number;
  surcharges?: number;
  currency?: string;
  exchangeRate?: number;
  logisticCost?: number;
  contractIncoterm?: string;
  deliveryIncoterm?: string;
  handlingFeePct?: number | null;
  antiDumpingPct?: number | null;
  tariffPct?: number | null;
  quantity?: number;
}

export interface CompareRfqInput {
  id: string;
  project: string;
  manufacturer: string;
  status: string;
  qty?: number;
  steel?: number;
  grossSteel?: number;
  scrapRate?: number;
  offeredIncoterm?: string;
  conversionContract?: string;
  conversionCurrency?: string;
  conversionTargetCurrency?: string;
  conversionExchangeRate?: number;
  handlingFeeRate?: number;
  handlingFeeAmount?: number;
  towerTransportCost?: number;
  towerCost?: number;
  totalLandedCost?: number;
  hasDiscount?: boolean;
  discountTerms?: string;
  variantLabel?: string;
  submittedAt?: string | null;
  quoteValidityDays?: number | null;
  quoteValidUntil?: string | null;
  proposedSchedule?: SupplierScheduleProposal | null;
  additionalCosts?: AdditionalCostItem[];
  consolidatedBOM?: CompareBomItemInput[];
  conversionItems?: CompareConversionItemInput[];
  steelContracts?: CompareMatrixEntryInput[];
  flangesContracts?: CompareMatrixEntryInput[];
  doorFramesContracts?: CompareMatrixEntryInput[];
  internalsContracts?: RfqInternalsAllocationRecord[];
}

export interface CompareStandardCategory {
  id: string;
  number: number;
  name: string;
  keys: ReadonlyArray<string>;
}

export const COMPARE_STANDARD_CATEGORIES: ReadonlyArray<CompareStandardCategory> = [
  {
    id: "workshop",
    number: 1,
    name: "Workshop Materials",
    keys: [
      "Material - Oil Platform",
      "Material - Heavy Boiling Area",
      "Material - Painting Area",
      "Material - Painting System",
      "Material - Welding Parts",
    ],
  },
  {
    id: "cutting_welding",
    number: 2,
    name: "Cutting, Bevelling & Welding",
    keys: [
      "Labour - Cutting, Bevelling & Rolling",
      "Labour - Longitudinal welding",
      "Labour - Fit up and Circular Welding",
      "Labour - Internals Welding - Bushings and NC100/NC112 treatment",
    ],
  },
  {
    id: "surface_qc",
    number: 3,
    name: "Surface Treatment, Assembly & QC",
    keys: [
      "Labour - Blasting and TSM",
      "Labour - Painting",
      "Labour - Mounting the tower interiors",
      "Labour - Final inspection",
    ],
  },
  {
    id: "overheads",
    number: 4,
    name: "Overheads & Margin",
    keys: ["Mark-up, Profit, Overheads"],
  },
];

const STANDARD_ITEM_KEYS_LOWER = new Set(
  COMPARE_STANDARD_CATEGORIES.flatMap((c) => c.keys.map((k) => k.trim().toLowerCase()))
);

export interface CompareOtherLine {
  label: string;
  cost: number;
  comments: string;
}

export interface CompareOthersBreakdown {
  lines: CompareOtherLine[];
  subtotal: number;
}

export interface CompareScheduleSummary {
  status: "on_schedule" | "shifted" | "not_provided";
  shiftWeeks: number;
  proposedFirstExw: string | null;
}

export interface CompareRfqMetrics<T extends CompareRfqInput = CompareRfqInput> {
  r: T;
  steelCost: number;
  flangesCost: number;
  doorFramesCost: number;
  internalsCost: number;
  internalsRows: NormalizedInternalsRow[];
  internalsSummary: RfqInternalsSummary;
  internalsDeviations: NormalizedInternalsRow[];
  directBuyTotal: number;
  standardConversionMap: Map<string, { cost: number; comments: string }>;
  others: CompareOthersBreakdown;
  quotedConversionTotal: number;
  handlingFeeRate: number;
  handlingFeeAmount: number;
  towerTransportCost: number;
  additionalLogisticsCost: number;
  totalLogisticsCost: number;
  towerCost: number;
  totalLandedCost: number;
  isVerified: boolean;
  schedule: CompareScheduleSummary;
  conversionCurrency: string;
  conversionExchangeRate: number;
  additionalCosts: AdditionalCostItem[];
  additionalCostsSummary: AdditionalCostsSummary;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Extracts supplier-defined `5. Others` lines (excluding standard items and empty
 * zero-cost placeholder `OTHERS` rows) and computes the exact `Others` subtotal.
 */
export function extractCompareOthersLines(
  conversionItems: ReadonlyArray<CompareConversionItemInput> | null | undefined
): CompareOthersBreakdown {
  if (!Array.isArray(conversionItems) || conversionItems.length === 0) {
    return { lines: [], subtotal: 0 };
  }

  const lines: CompareOtherLine[] = [];
  for (const item of conversionItems) {
    const rawName = (item.name || "").trim();
    const normName = rawName.toLowerCase();
    if (!rawName || STANDARD_ITEM_KEYS_LOWER.has(normName)) continue;

    const cost = Math.max(0, Number(item.cost) || 0);
    const comments = (item.comments || "").trim();

    // Skip untouched legacy "OTHERS" placeholder when both cost and comments are empty
    if (normName === "others" && cost === 0 && !comments) {
      continue;
    }

    const cleanLabel = rawName.replace(/^OTHERS\s*[—–-]\s*/i, "").trim() || "Other additional item";
    lines.push({
      label: cleanLabel,
      cost: round2(cost),
      comments,
    });
  }

  const subtotal = round2(lines.reduce((sum, l) => sum + l.cost, 0));
  return { lines, subtotal };
}

/**
 * Computes landed EUR total from portal matrix rows (Steel, Flanges, Door Frames)
 * when the supplier submitted detailed portal matrix values; returns null if no
 * portal matrix prices are present so callers can fall back to reference BOM.
 */
export function computePortalMatrixLandedEur(
  entries: ReadonlyArray<CompareMatrixEntryInput> | null | undefined,
  zeroLogisticOnDap: boolean
): number | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const hasPortalMatrix = entries.some(
    (e) =>
      e &&
      (e.source === "portal_matrix" ||
        (typeof e.baselinePrice === "number" && e.baselinePrice > 0 && typeof e.quantity === "number"))
  );
  if (!hasPortalMatrix) return null;

  let total = 0;
  for (const row of entries) {
    const qty = Number(row.quantity) || 0;
    if (qty <= 0) continue;
    const fx = row.exchangeRate && row.exchangeRate > 0 ? row.exchangeRate : 1.0;
    const basePlusSurch = (Number(row.baselinePrice) || 0) + (Number(row.surcharges) || 0);
    const baseEur = (row.currency || "EUR").toUpperCase() === "USD" ? basePlusSurch / fx : basePlusSurch;
    const isDap =
      zeroLogisticOnDap &&
      ((row.contractIncoterm || "").toUpperCase() === "DAP" ||
        (row.deliveryIncoterm || "").toUpperCase() === "DAP");
    const logisticEur = isDap ? 0 : Number(row.logisticCost) || 0;
    const dutiesPct = ((Number(row.antiDumpingPct) || 0) + (Number(row.tariffPct) || 0)) / 100;
    const handlingEur = (baseEur + logisticEur) * ((Number(row.handlingFeePct) || 0) / 100);
    const eachEur = baseEur * (1 + dutiesPct) + logisticEur + handlingEur;
    total += eachEur * qty;
  }

  return round2(total);
}

export function formatCostDelta(
  val: number,
  min: number
): { diffEur: number; pct: number | null } | null {
  const diffEur = round2(val - min);
  if (diffEur <= 0) return null;
  if (min <= 0) {
    return { diffEur, pct: null };
  }
  return {
    diffEur,
    pct: Math.round((diffEur / min) * 100),
  };
}

export function computeCompareRfqMetrics<T extends CompareRfqInput>(
  r: T
): CompareRfqMetrics<T> {
  const wtgQty = Math.max(1, Number(r.qty) || 1);

  const bomByType = (type: string) =>
    round2(
      (r.consolidatedBOM || [])
        .filter((i) => i.type === type)
        .reduce((acc, curr) => acc + (Number(curr.totalPrice) || 0), 0)
    );

  // Use supplier-quoted portal matrix totals when present; otherwise reference BOM (per tower)
  const portalSteel = computePortalMatrixLandedEur(r.steelContracts, false);
  const portalFlanges = computePortalMatrixLandedEur(r.flangesContracts, true);
  const portalDoorFrames = computePortalMatrixLandedEur(r.doorFramesContracts, true);

  const steelCost = portalSteel !== null ? portalSteel : bomByType("steel");
  const flangesCost = portalFlanges !== null ? portalFlanges : bomByType("flanges");
  const doorFramesCost = portalDoorFrames !== null ? portalDoorFrames : bomByType("doorframes");

  const internalsRows = normalizeRfqInternalsList(r.internalsContracts);
  const internalsSummary = summarizeRfqInternals(internalsRows, wtgQty, 0);
  const internalsDeviations = internalsRows.filter((row) => row.hasPriceDeviation);
  const internalsCost =
    internalsSummary.totalPerTower > 0 ? internalsSummary.totalPerTower : bomByType("internals");

  const directBuyTotal = round2(steelCost + flangesCost + doorFramesCost + internalsCost);

  const standardConversionMap = new Map<string, { cost: number; comments: string }>();
  for (const item of r.conversionItems || []) {
    const key = (item.name || "").trim().toLowerCase();
    if (STANDARD_ITEM_KEYS_LOWER.has(key)) {
      standardConversionMap.set(key, {
        cost: round2(Math.max(0, Number(item.cost) || 0)),
        comments: (item.comments || "").trim(),
      });
    }
  }

  const standardSum = round2(
    Array.from(standardConversionMap.values()).reduce((sum, entry) => sum + entry.cost, 0)
  );
  const others = extractCompareOthersLines(r.conversionItems);
  const quotedConversionTotal = round2(standardSum + others.subtotal);

  const additionalCosts = sanitizeAdditionalCosts(r.additionalCosts);
  const additionalCostsSummary = summarizeAdditionalCosts(additionalCosts, wtgQty);
  const additionalLogisticsCost = additionalCostsSummary.logisticsPerTower;

  const handlingFeeRate = r.handlingFeeRate ?? 0.02;
  const handlingFeeAmount =
    r.handlingFeeAmount && r.handlingFeeAmount > 0
      ? round2(r.handlingFeeAmount)
      : round2(directBuyTotal * handlingFeeRate);
  const towerTransportCost = round2(Number(r.towerTransportCost) || 0);
  const totalLogisticsCost = round2(towerTransportCost + additionalLogisticsCost);
  const towerCost = round2(directBuyTotal + handlingFeeAmount + quotedConversionTotal);
  const calculatedLandedCost = round2(towerCost + totalLogisticsCost);
  const persistedLanded = Number(r.totalLandedCost) || 0;
  const totalLandedCost = calculatedLandedCost > 0 ? calculatedLandedCost : persistedLanded;
  const isVerified = persistedLanded <= 0 || Math.abs(calculatedLandedCost - persistedLanded) < 5;

  let schedule: CompareScheduleSummary = {
    status: "not_provided",
    shiftWeeks: 0,
    proposedFirstExw: null,
  };
  if (r.proposedSchedule) {
    const shift = Number(r.proposedSchedule.deltaWeeks) || 0;
    schedule = {
      status: shift === 0 && r.proposedSchedule.status === "confirmed" ? "on_schedule" : shift === 0 ? "on_schedule" : "shifted",
      shiftWeeks: shift,
      proposedFirstExw: r.proposedSchedule.proposedFirstExwDate || null,
    };
  }

  return {
    r,
    steelCost,
    flangesCost,
    doorFramesCost,
    internalsCost,
    internalsRows,
    internalsSummary,
    internalsDeviations,
    directBuyTotal,
    standardConversionMap,
    others,
    quotedConversionTotal,
    handlingFeeRate,
    handlingFeeAmount,
    towerTransportCost,
    additionalLogisticsCost,
    totalLogisticsCost,
    towerCost,
    totalLandedCost,
    isVerified,
    schedule,
    conversionCurrency: (r.conversionCurrency || "EUR").toUpperCase(),
    conversionExchangeRate: Number(r.conversionExchangeRate) || 1.0,
    additionalCosts,
    additionalCostsSummary,
  };
}
