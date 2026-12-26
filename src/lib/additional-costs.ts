export const MAX_ADDITIONAL_COST_LINES = 10;

export type AdditionalCostCategory = "logistics" | "other";

export interface AdditionalCostItem {
  id: string;
  itemNumber: number;
  category?: AdditionalCostCategory;
  description: string;
  costPerTower: number;
  notes?: string;
}

export interface AdditionalCostsSummary {
  count: number;
  totalPerTower: number;
  totalPerProject: number;
  logisticsCount: number;
  logisticsPerTower: number;
  logisticsPerProject: number;
  otherCount: number;
  otherPerTower: number;
  otherPerProject: number;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export function normalizeAdditionalCostCategory(
  raw: string | null | undefined
): AdditionalCostCategory {
  return String(raw || "").trim().toLowerCase() === "logistics" ? "logistics" : "other";
}

/**
 * Normalizes and validates supplier additional/optional cost rows (strictly capped at 10).
 * Keeps non-empty rows numbered sequentially 1..N with non-negative EUR/tower amounts
 * and explicit classification ("logistics" vs "other").
 */
export function sanitizeAdditionalCosts(
  raw: ReadonlyArray<{
    id?: string;
    category?: string | null;
    description?: string | null;
    costPerTower?: number | string | null;
    notes?: string | null;
  }> | null | undefined,
  options?: { keepEmpty?: boolean }
): AdditionalCostItem[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const keepEmpty = Boolean(options?.keepEmpty);

  const normalized: AdditionalCostItem[] = [];
  for (let i = 0; i < raw.length && normalized.length < MAX_ADDITIONAL_COST_LINES; i++) {
    const entry = raw[i];
    if (!entry) continue;
    const category = normalizeAdditionalCostCategory(entry.category);
    const description = String(entry.description ?? "").trim();
    const notes = String(entry.notes ?? "").trim();
    const parsedCost = Number(entry.costPerTower ?? 0);
    const costPerTower = Number.isFinite(parsedCost) ? round2(Math.max(0, parsedCost)) : 0;

    if (!keepEmpty && !description && costPerTower === 0 && !notes) {
      continue;
    }

    normalized.push({
      id: (entry.id && String(entry.id).trim()) || `add-cost-${normalized.length + 1}`,
      itemNumber: normalized.length + 1,
      category,
      description,
      costPerTower,
      notes,
    });
  }

  return normalized;
}

/**
 * Computes total additional/optional costs per tower and across the full WTG lot,
 * strictly separating items classified under Logistics from Other / Optional items.
 */
export function summarizeAdditionalCosts(
  items: ReadonlyArray<Pick<AdditionalCostItem, "costPerTower" | "category">> | null | undefined,
  wtgQty: number
): AdditionalCostsSummary {
  if (!Array.isArray(items) || items.length === 0) {
    return {
      count: 0,
      totalPerTower: 0,
      totalPerProject: 0,
      logisticsCount: 0,
      logisticsPerTower: 0,
      logisticsPerProject: 0,
      otherCount: 0,
      otherPerTower: 0,
      otherPerProject: 0,
    };
  }
  const safeQty = Math.max(0, Number.isFinite(wtgQty) ? wtgQty : 0);

  let logisticsCount = 0;
  let logisticsRaw = 0;
  let otherCount = 0;
  let otherRaw = 0;

  for (const item of items) {
    const n = Number(item.costPerTower) || 0;
    const safeCost = Number.isFinite(n) ? Math.max(0, n) : 0;
    if (normalizeAdditionalCostCategory(item.category) === "logistics") {
      logisticsCount++;
      logisticsRaw += safeCost;
    } else {
      otherCount++;
      otherRaw += safeCost;
    }
  }

  const logisticsPerTower = round2(logisticsRaw);
  const logisticsPerProject = round2(logisticsPerTower * safeQty);
  const otherPerTower = round2(otherRaw);
  const otherPerProject = round2(otherPerTower * safeQty);
  const totalPerTower = round2(logisticsPerTower + otherPerTower);
  const totalPerProject = round2(totalPerTower * safeQty);

  return {
    count: items.length,
    totalPerTower,
    totalPerProject,
    logisticsCount,
    logisticsPerTower,
    logisticsPerProject,
    otherCount,
    otherPerTower,
    otherPerProject,
  };
}
