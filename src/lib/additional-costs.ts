export const MAX_ADDITIONAL_COST_LINES = 10;

export interface AdditionalCostItem {
  id: string;
  itemNumber: number;
  description: string;
  costPerTower: number;
  notes?: string;
}

export interface AdditionalCostsSummary {
  count: number;
  totalPerTower: number;
  totalPerProject: number;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Normalizes and validates supplier additional/optional cost rows (strictly capped at 10).
 * Keeps non-empty rows numbered sequentially 1..N with non-negative EUR/tower amounts.
 */
export function sanitizeAdditionalCosts(
  raw: ReadonlyArray<{
    id?: string;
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
      description,
      costPerTower,
      notes,
    });
  }

  return normalized;
}

/**
 * Computes total additional/optional costs per tower and across the full WTG lot.
 */
export function summarizeAdditionalCosts(
  items: ReadonlyArray<Pick<AdditionalCostItem, "costPerTower">> | null | undefined,
  wtgQty: number
): AdditionalCostsSummary {
  if (!Array.isArray(items) || items.length === 0) {
    return { count: 0, totalPerTower: 0, totalPerProject: 0 };
  }
  const safeQty = Math.max(0, Number.isFinite(wtgQty) ? wtgQty : 0);
  const totalPerTower = round2(
    items.reduce((sum, item) => {
      const n = Number(item.costPerTower) || 0;
      return sum + (Number.isFinite(n) ? Math.max(0, n) : 0);
    }, 0)
  );
  const totalPerProject = round2(totalPerTower * safeQty);

  return {
    count: items.length,
    totalPerTower,
    totalPerProject,
  };
}
