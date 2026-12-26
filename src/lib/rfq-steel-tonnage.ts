export const RFQ_DEFAULT_SCRAP_PCT = 3.0;
export const RFQ_DEFAULT_SCRAP_FACTOR = 1 + RFQ_DEFAULT_SCRAP_PCT / 100;

/**
 * Generates ordered canonical Nordex tower-code candidates for matching Master Schedule
 * tower names against Engineering MTF records (`db_tower_engineering_master`).
 * Handles hybrid concrete/steel variants (`TCS164-03` <-> `TCS164B-03` / `TCS164N-03` / `TCS164H-03`)
 * and `-00` revision suffixes cleanly.
 */
export function buildMtfTowerCodeCandidates(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return [];

  const candidates: string[] = [];
  const seen = new Set<string>();
  const push = (val: string) => {
    const v = val.trim().toUpperCase();
    if (v && !seen.has(v)) {
      seen.add(v);
      candidates.push(v);
    }
  };

  push(cleaned);

  const withoutParens = cleaned.replace(/\s*\([^)]*\)/g, "").trim();
  if (withoutParens) push(withoutParens);

  const match = cleaned.match(
    /\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:\.\d+)?(?:-\d+)?|TC\d+[A-Z]?(?:-\d+)?|R\d+(?:-\d+)?)\b/
  );
  const base = match ? match[1] : withoutParens || cleaned;

  const addCodeVariants = (code: string) => {
    push(code);
    if (code.endsWith("-00")) {
      push(code.slice(0, -3));
    } else if (!code.includes("-")) {
      push(`${code}-00`);
    }

    // TCS164B-03 -> also try TCS164-03
    const hybridWithLetter = code.match(/^(TCS\d+)[A-Z](-\d+)?$/);
    if (hybridWithLetter) {
      const stripped = `${hybridWithLetter[1]}${hybridWithLetter[2] || ""}`;
      push(stripped);
      if (!stripped.includes("-")) push(`${stripped}-00`);
    }

    // TCS164-03 -> also try TCS164B-03, TCS164N-03, TCS164H-03 (B first: standard Nordex concrete hybrid)
    const hybridNoLetter = code.match(/^(TCS\d+)(-\d+)?$/);
    if (hybridNoLetter) {
      for (const letter of ["B", "N", "H"]) {
        const withLetter = `${hybridNoLetter[1]}${letter}${hybridNoLetter[2] || ""}`;
        push(withLetter);
        if (!withLetter.includes("-")) push(`${withLetter}-00`);
      }
    }
  };

  addCodeVariants(base);
  return candidates;
}

/**
 * Computes default Gross Steel tonnage from Net Steel tonnage using the agreed 3% scrap factor.
 * Fail-closed: returns 0 when Net Steel is 0 or missing (never invents 250t).
 */
export function computeDefaultGrossSteel(
  netSteelTonnage: number | null | undefined,
  scrapPct: number = RFQ_DEFAULT_SCRAP_PCT
): number {
  const net = Number(netSteelTonnage) || 0;
  if (!Number.isFinite(net) || net <= 0) return 0;
  const factor = 1 + Math.max(0, scrapPct) / 100;
  return Math.round(net * factor);
}

/**
 * Validates/sanitizes an incoming Gross Steel tonnage against the RFQ's Net Steel tonnage.
 * Guarantees Gross >= Net whenever Net > 0, preventing historical baseline copies from
 * corrupting a larger lot with a smaller RFQ's gross tonnage.
 */
export function sanitizeRfqGrossSteel(
  netSteelTonnage: number | null | undefined,
  candidateGrossSteel: number | null | undefined
): number {
  const net = Number(netSteelTonnage) || 0;
  const gross = Number(candidateGrossSteel) || 0;

  if (!Number.isFinite(net) || net <= 0) {
    return Number.isFinite(gross) && gross > 0 ? Math.round(gross) : 0;
  }

  if (Number.isFinite(gross) && gross >= net) {
    return Math.round(gross);
  }

  return computeDefaultGrossSteel(net);
}

export interface ProjectTowerSteelSpec {
  model: string;
  count: number;
  netSteelPerTowerMt?: number | null;
}

/**
 * Resolves exact per-tower net steel tonnage (MT) for a specific tower model inside a project.
 * Fail-closed: returns 0 when MTF plate weight is missing (never invents 250t and never
 * averages steel across different tower models in a multi-model project).
 */
export function resolvePerModelNetSteelMt(params: {
  modelName: string;
  towers?: ReadonlyArray<ProjectTowerSteelSpec> | null;
  singleModelProjectTotalSteel?: number | null;
  singleModelProjectQty?: number | null;
}): { netSteelPerTowerMt: number; hasMtfWeight: boolean } {
  const target = (params.modelName || "").trim().toLowerCase();
  const towers = params.towers || [];

  if (target && towers.length > 0) {
    const matched = towers.find((t) => (t.model || "").trim().toLowerCase() === target);
    if (matched && typeof matched.netSteelPerTowerMt === "number") {
      if (matched.netSteelPerTowerMt > 0) {
        return {
          netSteelPerTowerMt: Number(matched.netSteelPerTowerMt.toFixed(2)),
          hasMtfWeight: true,
        };
      }
      // Explicitly known to have no MTF weight -> fail-closed 0
      return { netSteelPerTowerMt: 0, hasMtfWeight: false };
    }
  }

  // Only fall back to project total / qty if the project has a single model and real steel > 0
  if (towers.length <= 1) {
    const total = Number(params.singleModelProjectTotalSteel) || 0;
    const qty = Number(params.singleModelProjectQty) || 0;
    if (total > 0 && qty > 0) {
      return {
        netSteelPerTowerMt: Number((total / qty).toFixed(2)),
        hasMtfWeight: true,
      };
    }
  }

  return { netSteelPerTowerMt: 0, hasMtfWeight: false };
}

export interface SavedSteelAllocationLike {
  id?: string;
  supplierName?: string;
  contractId?: string;
  allocatedQty?: number;
  portOfEntry?: string;
  exchangeRate?: number;
  logisticCost?: number;
  incoterm?: string;
  handlingFeeRate?: number;
  antiDumping?: number;
  antiDumpingPct?: number | null;
  tariff?: string;
}

export interface PortalSteelDefaultRowInput {
  perTowerGrossMt: number;
  rfqTotalQty: number;
  steelContracts?: ReadonlyArray<SavedSteelAllocationLike> | null;
  steelProvider?: string | null;
  steelContract?: string | null;
  steelPortOfEntry?: string | null;
  steelIncoterm?: string | null;
  steelExchangeRate?: number | null;
  steelLogisticCost?: number | null;
  steelHandlingFeeRate?: number | null;
  steelAntiDumping?: number | null;
  steelTariff?: string | null;
}

export interface PortalSteelDefaultRow {
  id: string;
  component: string;
  contract: string;
  baselinePrice: number;
  currency: string;
  surcharges: number;
  contractIncoterm: string;
  portOfEntry: string;
  exchangeRate: number;
  logisticCost: number;
  deliveryIncoterm: string;
  handlingFeePct: number;
  antiDumpingPct: number;
  tariffPct: number;
  quantity: number;
}

function parsePercentLike(raw: string | number | null | undefined): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const cleaned = String(raw).replace("%", "").trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Converts stored Anti-Dumping rate (0..1 decimal fraction from Conversion, e.g. 0.15 for 15%,
 * or explicit `antiDumpingPct` in 0..100 from Portal) into a 0..100 percentage number.
 */
export function normalizeAntiDumpingToPercent(
  antiDumpingPct: number | string | null | undefined,
  antiDumpingFraction: number | string | null | undefined
): number {
  if (
    antiDumpingPct !== undefined &&
    antiDumpingPct !== null &&
    String(antiDumpingPct).trim() !== ""
  ) {
    const p = Number(antiDumpingPct);
    if (Number.isFinite(p) && p >= 0) return Number(p.toFixed(2));
  }
  if (
    antiDumpingFraction !== undefined &&
    antiDumpingFraction !== null &&
    String(antiDumpingFraction).trim() !== ""
  ) {
    const f = Number(antiDumpingFraction);
    if (Number.isFinite(f) && f >= 0) {
      const pct = f > 1 ? f : f * 100;
      return Number(pct.toFixed(2));
    }
  }
  return 0;
}

/**
 * Converts a 0..100 Anti-Dumping percentage (e.g. 15) into a 0..1 decimal fraction (e.g. 0.15)
 * for consistent storage alongside `handlingFeeRate` in Conversion allocations.
 */
export function antiDumpingPercentToFraction(
  antiDumpingPct: number | string | null | undefined
): number {
  if (
    antiDumpingPct === undefined ||
    antiDumpingPct === null ||
    String(antiDumpingPct).trim() === ""
  ) {
    return 0;
  }
  const p = Number(antiDumpingPct);
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.round((p / 100) * 1000000) / 1000000;
}

/**
 * Hydrates initial 1-tower Steel Matrix rows in the Supplier Portal from the RFQ's real
 * assigned Direct Buy steel allocations instead of hardcoded mock steel mills.
 */
export function buildPortalSteelMatrixDefaults(
  input: PortalSteelDefaultRowInput
): PortalSteelDefaultRow[] {
  const safePerTowerGross =
    Number.isFinite(input.perTowerGrossMt) && input.perTowerGrossMt > 0
      ? Math.round(input.perTowerGrossMt)
      : 0;
  const safeQty = Math.max(1, Number(input.rfqTotalQty) || 1);
  const defaultHandlingPct = Number(((Number(input.steelHandlingFeeRate) || 0.02) * 100).toFixed(2));
  const defaultAntiDumpingPct = normalizeAntiDumpingToPercent(null, input.steelAntiDumping);
  const defaultTariffPct = parsePercentLike(input.steelTariff);
  const defaultFx = Number(input.steelExchangeRate) > 0 ? Number(input.steelExchangeRate) : 1;
  const defaultLogistic = Number(input.steelLogisticCost) || 0;
  const defaultIncoterm = (input.steelIncoterm || "FCA").trim() || "FCA";
  const defaultPort = (input.steelPortOfEntry || "").trim();

  const validAllocs = (input.steelContracts || []).filter(
    (a) =>
      a &&
      typeof a === "object" &&
      ((a.supplierName && a.supplierName.trim().length > 0) ||
        (a.contractId && a.contractId.trim().length > 0))
  );

  if (validAllocs.length > 0) {
    const totalAllocQty = validAllocs.reduce(
      (sum, a) => sum + (Number(a.allocatedQty) > 0 ? Number(a.allocatedQty) : 0),
      0
    );

    let assignedSoFar = 0;
    return validAllocs.map((a, idx) => {
      const isLast = idx === validAllocs.length - 1;
      let rowQtyPerTower = 0;
      if (safePerTowerGross > 0) {
        if (isLast) {
          rowQtyPerTower = Math.max(0, safePerTowerGross - assignedSoFar);
        } else if (totalAllocQty > 0 && Number(a.allocatedQty) > 0) {
          const share = Number(a.allocatedQty) / totalAllocQty;
          rowQtyPerTower = Math.round(safePerTowerGross * share);
        } else {
          rowQtyPerTower = Math.round(safePerTowerGross / validAllocs.length);
        }
        assignedSoFar += rowQtyPerTower;
      } else if (Number(a.allocatedQty) > 0) {
        rowQtyPerTower = Math.round(Number(a.allocatedQty) / safeQty);
      }

      const handlingPct =
        a.handlingFeeRate !== undefined && a.handlingFeeRate !== null
          ? Number((Number(a.handlingFeeRate) * 100).toFixed(2))
          : defaultHandlingPct;

      return {
        id: a.id || `steel-${idx + 1}`,
        component: (a.supplierName || "").trim() || `Steel Mill ${idx + 1}`,
        contract: (a.contractId || "").trim() || "—",
        baselinePrice: 0,
        currency: "EUR",
        surcharges: 0,
        contractIncoterm: (a.incoterm || defaultIncoterm).trim() || "FCA",
        portOfEntry: (a.portOfEntry || defaultPort).trim(),
        exchangeRate: Number(a.exchangeRate) > 0 ? Number(a.exchangeRate) : defaultFx,
        logisticCost:
          a.logisticCost !== undefined && a.logisticCost !== null
            ? Number(a.logisticCost) || 0
            : defaultLogistic,
        deliveryIncoterm: "DAP",
        handlingFeePct: handlingPct,
        antiDumpingPct:
          a.antiDumpingPct !== undefined && a.antiDumpingPct !== null
            ? normalizeAntiDumpingToPercent(a.antiDumpingPct, null)
            : a.antiDumping !== undefined && a.antiDumping !== null
              ? normalizeAntiDumpingToPercent(null, a.antiDumping)
              : defaultAntiDumpingPct,
        tariffPct: a.tariff !== undefined ? parsePercentLike(a.tariff) : defaultTariffPct,
        quantity: rowQtyPerTower,
      };
    });
  }

  return [
    {
      id: "steel-1",
      component: (input.steelProvider || "").trim() || "Steel Plates",
      contract: (input.steelContract || "").trim() || "—",
      baselinePrice: 0,
      currency: "EUR",
      surcharges: 0,
      contractIncoterm: defaultIncoterm,
      portOfEntry: defaultPort,
      exchangeRate: defaultFx,
      logisticCost: defaultLogistic,
      deliveryIncoterm: "DAP",
      handlingFeePct: defaultHandlingPct,
      antiDumpingPct: defaultAntiDumpingPct,
      tariffPct: defaultTariffPct,
      quantity: safePerTowerGross,
    },
  ];
}
