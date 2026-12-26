export interface TowerLogCostItemLike {
  id: string;
  supplierName: string;
  pol: string;
  pod: string;
  transportMode: string;
  comment: string;
  pricePerTower: number;
  projectTotal: number;
}

export interface TowerLogEvaluationLike {
  id: string;
  projectCode: string;
  projectName: string;
  projectSize: number;
  towerType: string;
  currency: string;
  exchangeRateToEur?: number | null;
  status: string;
  requestSource?: string | null;
  notifiedAt?: string | null;
  completedAt?: string | null;
  updatedAt?: string | null;
  items: readonly TowerLogCostItemLike[];
}

export interface AwardedRfqLike {
  manufacturer?: string | null;
  manufacturerName?: string | null;
  qty?: number | null;
  status?: string | null;
}

export type ProjectTowerLogCostState =
  | "assigned"
  | "single_quote"
  | "multi_quoted"
  | "pending"
  | "not_requested";

export interface ProjectTowerLogCostSummary {
  state: ProjectTowerLogCostState;
  evaluationId: string | null;
  projectName: string;
  currency: string;
  exchangeRateToEur: number;
  /** Assigned or quoted cost per tower normalized to EUR (null when pending/not_requested). */
  perTowerEur: number | null;
  /** Total project cost normalized to EUR (null when pending/not_requested or multi-origin). */
  projectTotalEur: number | null;
  /** Lowest quoted origin per tower in EUR (populated when multi_quoted). */
  minPerTowerEur: number | null;
  /** Awarded manufacturer name(s) or single quoted origin name. */
  supplierLabel: string | null;
  /** Awarded manufacturer count (for dual-award splits). */
  awardedManufacturerCount: number;
  quotedOriginCount: number;
  totalOriginCount: number;
  requestSource: string | null;
  evaluationStatus: string | null;
  lastUpdatedAt: string | null;
  evaluatedProjectSize: number | null;
  isScopeChanged: boolean;
  needsLogisticsUpdate: boolean;
  updateStatusReason: string | null;
  items: readonly TowerLogCostItemLike[];
}

export function formatTowerLogDateDmy(isoOrSqlDate: string | null | undefined): string | null {
  if (!isoOrSqlDate) return null;
  const trimmed = isoOrSqlDate.trim();
  if (!trimmed) return null;
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) {
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return null;
  }
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function normalizeLookupKey(value: string | null | undefined): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizeSupplierName(value: string | null | undefined): string {
  return (value || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

function suppliersMatch(itemSupplier: string, awardedManufacturer: string): boolean {
  const a = normalizeSupplierName(itemSupplier);
  const b = normalizeSupplierName(awardedManufacturer);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const aFirst = a.split(" ")[0];
  const bFirst = b.split(" ")[0];
  return aFirst.length >= 3 && aFirst === bFirst;
}

export function convertLogisticsAmountToEur(
  amount: number,
  currency: string | null | undefined,
  exchangeRateToEur: number | null | undefined
): number {
  const safeAmount = Number(amount);
  if (!Number.isFinite(safeAmount) || safeAmount <= 0) return 0;
  const normCurr = (currency || "EUR").trim().toUpperCase();
  if (normCurr === "EUR") return Math.round(safeAmount * 100) / 100;
  const rate = Number(exchangeRateToEur);
  if (!Number.isFinite(rate) || rate <= 0) {
    return Math.round(safeAmount * 100) / 100;
  }
  // Portal Logistics defines "Exchange Rate to 1 EUR: 1 EUR = X <currency>"
  return Math.round((safeAmount / rate) * 100) / 100;
}

export function findLogisticsEvaluationForProject(
  project: {
    projectName?: string | null;
    projectCode?: string | null;
    psp?: string | null;
    sapId?: string | null;
  },
  evaluations: readonly TowerLogEvaluationLike[]
): TowerLogEvaluationLike | null {
  if (!evaluations || evaluations.length === 0) return null;

  const candidateCodes = [project.sapId, project.projectCode, project.psp]
    .map(normalizeLookupKey)
    .filter(Boolean);
  const targetName = normalizeLookupKey(project.projectName);

  for (const ev of evaluations) {
    const evCode = normalizeLookupKey(ev.projectCode);
    const evName = normalizeLookupKey(ev.projectName);
    if (evName && targetName && evName === targetName) return ev;
    if (evCode && candidateCodes.includes(evCode)) return ev;
    if (evCode && targetName && evCode === targetName) return ev;
  }

  return null;
}

export function resolveProjectTowerLogCost(params: {
  projectName: string;
  projectCode?: string | null;
  psp?: string | null;
  sapId?: string | null;
  qtyTowers: number;
  awardedRfqs: readonly AwardedRfqLike[];
  evaluations: readonly TowerLogEvaluationLike[];
}): ProjectTowerLogCostSummary {
  const qtyTowers = Math.max(1, Number(params.qtyTowers) || 1);
  const evaluation = findLogisticsEvaluationForProject(params, params.evaluations);

  if (!evaluation) {
    return {
      state: "not_requested",
      evaluationId: null,
      projectName: params.projectName,
      currency: "EUR",
      exchangeRateToEur: 1,
      perTowerEur: null,
      projectTotalEur: null,
      minPerTowerEur: null,
      supplierLabel: null,
      awardedManufacturerCount: 0,
      quotedOriginCount: 0,
      totalOriginCount: 0,
      requestSource: null,
      evaluationStatus: null,
      lastUpdatedAt: null,
      evaluatedProjectSize: null,
      isScopeChanged: false,
      needsLogisticsUpdate: true,
      updateStatusReason: "No TOWER LOG cost evaluation has been requested or updated yet.",
      items: [],
    };
  }

  const currency = (evaluation.currency || "EUR").toUpperCase();
  const fx = Number(evaluation.exchangeRateToEur) > 0 ? Number(evaluation.exchangeRateToEur) : 1;
  const items = evaluation.items || [];
  const quotedItems = items.filter((it) => (Number(it.pricePerTower) || 0) > 0);
  const lastUpdatedAt =
    quotedItems.length > 0 ? (evaluation.completedAt || evaluation.updatedAt || null) : null;
  const evaluatedProjectSize =
    Number(evaluation.projectSize) > 0 ? Number(evaluation.projectSize) : null;
  const isScopeChanged =
    quotedItems.length > 0 &&
    evaluatedProjectSize !== null &&
    evaluatedProjectSize !== qtyTowers;
  const scopeChangedReason = isScopeChanged
    ? `Project volume changed (${evaluatedProjectSize} WTG quoted vs ${qtyTowers} WTG current) — logistics cost re-confirmation recommended.`
    : null;

  const awardedList = (params.awardedRfqs || [])
    .filter((r) => (r.status || "").trim() === "Adjudicado")
    .map((r) => ({
      manufacturer: (r.manufacturer || r.manufacturerName || "").trim(),
      qty: Math.max(1, Number(r.qty) || 1),
    }))
    .filter((r) => r.manufacturer.length > 0);

  // 1. Project is awarded -> show strictly the assigned/awarded manufacturer(s) logistics cost (fail-closed)
  if (awardedList.length > 0) {
    let weightedSumEur = 0;
    let totalAwardedQty = 0;
    const matchedSuppliers: string[] = [];

    for (const awarded of awardedList) {
      const matchedItem = quotedItems.find((it) =>
        suppliersMatch(it.supplierName, awarded.manufacturer)
      );
      if (matchedItem) {
        const perTowerEur = convertLogisticsAmountToEur(
          matchedItem.pricePerTower,
          currency,
          fx
        );
        weightedSumEur += perTowerEur * awarded.qty;
        totalAwardedQty += awarded.qty;
        if (!matchedSuppliers.includes(awarded.manufacturer)) {
          matchedSuppliers.push(awarded.manufacturer);
        }
      }
    }

    if (totalAwardedQty > 0) {
      const avgPerTowerEur = Math.round((weightedSumEur / totalAwardedQty) * 100) / 100;
      const effectiveProjectTotal = Math.round(weightedSumEur * 100) / 100;
      return {
        state: "assigned",
        evaluationId: evaluation.id,
        projectName: evaluation.projectName || params.projectName,
        currency,
        exchangeRateToEur: fx,
        perTowerEur: avgPerTowerEur,
        projectTotalEur: effectiveProjectTotal,
        minPerTowerEur: null,
        supplierLabel:
          matchedSuppliers.length === 1
            ? matchedSuppliers[0]
            : `${matchedSuppliers.length} mfr.`,
        awardedManufacturerCount: matchedSuppliers.length,
        quotedOriginCount: quotedItems.length,
        totalOriginCount: items.length,
        requestSource: evaluation.requestSource ?? null,
        evaluationStatus: evaluation.status ?? null,
        lastUpdatedAt,
        evaluatedProjectSize,
        isScopeChanged,
        needsLogisticsUpdate: isScopeChanged,
        updateStatusReason: scopeChangedReason,
        items,
      };
    }

    // Fail-closed: awarded manufacturer has no quoted logistics cost yet -> pending for that supplier
    const pendingAwardedLabel = awardedList.map((a) => a.manufacturer).join(", ");
    return {
      state: "pending",
      evaluationId: evaluation.id,
      projectName: evaluation.projectName || params.projectName,
      currency,
      exchangeRateToEur: fx,
      perTowerEur: null,
      projectTotalEur: null,
      minPerTowerEur: null,
      supplierLabel: pendingAwardedLabel,
      awardedManufacturerCount: awardedList.length,
      quotedOriginCount: quotedItems.length,
      totalOriginCount: items.length,
      requestSource: evaluation.requestSource ?? null,
      evaluationStatus: evaluation.status ?? null,
      lastUpdatedAt: null,
      evaluatedProjectSize,
      isScopeChanged: false,
      needsLogisticsUpdate: true,
      updateStatusReason: `TOWER LOG cost pending for awarded manufacturer (${pendingAwardedLabel}).`,
      items,
    };
  }

  // 2. Not awarded yet, exactly 1 origin quoted -> display that direct quote
  if (quotedItems.length === 1) {
    const only = quotedItems[0];
    const perTowerEur = convertLogisticsAmountToEur(only.pricePerTower, currency, fx);
    const totalFromItem = convertLogisticsAmountToEur(only.projectTotal, currency, fx);
    const projectTotalEur =
      totalFromItem > 0 ? totalFromItem : Math.round(perTowerEur * qtyTowers * 100) / 100;

    return {
      state: "single_quote",
      evaluationId: evaluation.id,
      projectName: evaluation.projectName || params.projectName,
      currency,
      exchangeRateToEur: fx,
      perTowerEur,
      projectTotalEur,
      minPerTowerEur: perTowerEur,
      supplierLabel: only.supplierName,
      awardedManufacturerCount: 0,
      quotedOriginCount: 1,
      totalOriginCount: items.length,
      requestSource: evaluation.requestSource ?? null,
      evaluationStatus: evaluation.status ?? null,
      lastUpdatedAt,
      evaluatedProjectSize,
      isScopeChanged,
      needsLogisticsUpdate: isScopeChanged,
      updateStatusReason: scopeChangedReason,
      items,
    };
  }

  // 3. Not awarded yet, multiple candidate origins quoted -> show clean badge + lowest reference
  if (quotedItems.length > 1) {
    const perTowerValuesEur = quotedItems.map((it) =>
      convertLogisticsAmountToEur(it.pricePerTower, currency, fx)
    );
    const minPerTowerEur = Math.min(...perTowerValuesEur);

    return {
      state: "multi_quoted",
      evaluationId: evaluation.id,
      projectName: evaluation.projectName || params.projectName,
      currency,
      exchangeRateToEur: fx,
      perTowerEur: null,
      projectTotalEur: null,
      minPerTowerEur,
      supplierLabel: null,
      awardedManufacturerCount: 0,
      quotedOriginCount: quotedItems.length,
      totalOriginCount: items.length,
      requestSource: evaluation.requestSource ?? null,
      evaluationStatus: evaluation.status ?? null,
      lastUpdatedAt,
      evaluatedProjectSize,
      isScopeChanged,
      needsLogisticsUpdate: isScopeChanged,
      updateStatusReason: scopeChangedReason,
      items,
    };
  }

  // 4. Evaluation exists but 0 origins have prices yet -> pending
  return {
    state: "pending",
    evaluationId: evaluation.id,
    projectName: evaluation.projectName || params.projectName,
    currency,
    exchangeRateToEur: fx,
    perTowerEur: null,
    projectTotalEur: null,
    minPerTowerEur: null,
    supplierLabel: null,
    awardedManufacturerCount: 0,
    quotedOriginCount: 0,
    totalOriginCount: items.length,
    requestSource: evaluation.requestSource ?? null,
    evaluationStatus: evaluation.status ?? null,
    lastUpdatedAt: null,
    evaluatedProjectSize,
    isScopeChanged: false,
    needsLogisticsUpdate: true,
    updateStatusReason: `TOWER LOG requested — awaiting Logistics team update (0/${items.length} origins quoted).`,
    items,
  };
}
