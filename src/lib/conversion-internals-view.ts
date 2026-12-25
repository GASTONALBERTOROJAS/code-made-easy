import {
  filterPricelistsForComponent,
  resolveLogisticsAgreementForLot,
  resolveMaterialCostForTower,
  resolveTowerLightingMaterialCostForTower,
  type CatalogLogisticsAgreement,
  type CatalogPricelistOption,
} from "./internals-assignment-engine";

export interface RfqInternalsSubSpec {
  label: string;
  value: string;
}

/**
 * Unified persisted shape for `db_conversion_rfqs.internals_contracts` entries.
 * Supports both the detailed Financial/BOM component snapshot (`component`, `contract`,
 * `baselinePrice`, `logisticCost`) and legacy single-package allocations (`packageCategory`,
 * `supplierName`, `contractId`).
 */
export interface RfqInternalsAllocationRecord {
  id?: string;
  // Detailed per-component fields (persisted by Financial / RFQ builder)
  component?: string;
  contract?: string;
  currency?: string;
  quantity?: number;
  baselinePrice?: number;
  towerManufacturerPrice?: number | null;
  logisticCost?: number;
  exchangeRate?: number;
  tariffPct?: number;
  antiDumpingPct?: number;
  handlingFeePct?: number;
  contractIncoterm?: string;
  deliveryIncoterm?: string;
  hasNordexLogisticsAgreement?: boolean;
  nordexLogisticsIncoterm?: string | null;
  nordexLogisticsCostEur?: number;
  comments?: string;
  subSpecs?: RfqInternalsSubSpec[];
  subComponents?: unknown[];
  // Legacy package fields (kept in sync for backwards compatibility)
  supplierName?: string;
  contractId?: string;
  packageCategory?: string;
  assignedQty?: number;
}

export interface NormalizedInternalsRow {
  key: string;
  component: string;
  supplierName: string;
  supplierOrContract: string;
  incoterm: string;
  currency: string;
  quantityPerTower: number;
  nordexPriceEur: number;
  towerManufacturerPriceEur: number | null;
  hasPriceDeviation: boolean;
  priceDeviationEur: number;
  deviationReason: string;
  materialUnitCost: number;
  logisticsUnitCost: number;
  unitCostEur: number;
  hasPrice: boolean;
  specsSummary: string;
  source: RfqInternalsAllocationRecord;
}

export const DELIVERED_TO_TM_INCOTERMS = new Set(["DAP", "DDP", "DPU"]);

export type InternalsLogisticsCoverageMode =
  | "included_in_pricelist"
  | "covered_by_logistics_dap"
  | "partial_logistics_port_only"
  | "tm_quotes_full_logistics";

export interface InternalsLogisticsEditability {
  canTmEditLogistics: boolean;
  mode: InternalsLogisticsCoverageMode;
  effectiveIncoterm: string;
  lockedValueEur: number | null;
  nordexLogisticsCostEur: number;
  nordexLogisticsIncoterm: string | null;
  badgeLabel: string;
  helperTooltip: string;
}

/**
 * Returns true only for ICC Incoterms where the seller/Nordex delivers all the way
 * to the Tower Manufacturer's workshop/plant (DAP, DDP, DPU).
 * Port/origin Incoterms (EXW, FCA, FAS, FOB, CFR, CIF, CPT, CIP) do NOT cover delivery to the TM plant.
 */
export function isDeliveredToTmIncoterm(incoterm: string | null | undefined): boolean {
  const norm = (incoterm || "").trim().toUpperCase().split(/\s+/)[0] || "";
  return DELIVERED_TO_TM_INCOTERMS.has(norm);
}

/**
 * Determines whether the Tower Manufacturer can quote logistics cost for an Internals
 * component row in the Supplier Portal based on Price List Incoterm + Nordex Logistics Agreement:
 * - Locked (€0) when Price List Incoterm is DAP / DDP / DPU (delivery included).
 * - Locked (Nordex rate) when an active Nordex Logistics Agreement covers DAP / DDP / DPU to TM plant.
 * - Editable when Incoterm is EXW / FCA / FOB / CIF / CFR / CPT / CIP without a DAP/DDP/DPU agreement
 *   (including partial port-only agreements such as CIF where inland transport to TM plant is still needed).
 */
export function evaluateInternalsLogisticsEditability(params: {
  contractIncoterm?: string | null;
  hasNordexLogisticsAgreement?: boolean;
  nordexLogisticsIncoterm?: string | null;
  nordexLogisticsCostEur?: number | null;
}): InternalsLogisticsEditability {
  const plIncoterm = (params.contractIncoterm || "").trim().toUpperCase();
  const hasAgreement = Boolean(params.hasNordexLogisticsAgreement);
  const logCost = Math.max(0, Number(params.nordexLogisticsCostEur ?? 0) || 0);
  const logIncoterm = (params.nordexLogisticsIncoterm || "").trim().toUpperCase() || null;

  if (isDeliveredToTmIncoterm(plIncoterm)) {
    return {
      canTmEditLogistics: false,
      mode: "included_in_pricelist",
      effectiveIncoterm: plIncoterm,
      lockedValueEur: 0,
      nordexLogisticsCostEur: 0,
      nordexLogisticsIncoterm: null,
      badgeLabel: `Included (${plIncoterm})`,
      helperTooltip: `Price List Incoterm ${plIncoterm} already includes delivery to the Tower Manufacturer — logistics cannot be quoted separately.`,
    };
  }

  if (hasAgreement && isDeliveredToTmIncoterm(logIncoterm)) {
    const fixedCost = round2(logCost);
    return {
      canTmEditLogistics: false,
      mode: "covered_by_logistics_dap",
      effectiveIncoterm: logIncoterm!,
      lockedValueEur: fixedCost,
      nordexLogisticsCostEur: fixedCost,
      nordexLogisticsIncoterm: logIncoterm,
      badgeLabel: `Nordex Logistics (${logIncoterm})`,
      helperTooltip: `Delivery to Tower Manufacturer plant is covered by Nordex Logistics Agreement (${logIncoterm}: €${fixedCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) — read-only.`,
    };
  }

  if (hasAgreement && logIncoterm && !isDeliveredToTmIncoterm(logIncoterm)) {
    const portCost = round2(logCost);
    return {
      canTmEditLogistics: true,
      mode: "partial_logistics_port_only",
      effectiveIncoterm: logIncoterm,
      lockedValueEur: null,
      nordexLogisticsCostEur: portCost,
      nordexLogisticsIncoterm: logIncoterm,
      badgeLabel: `${logIncoterm} port · quote to plant`,
      helperTooltip: `Nordex Logistics Agreement only covers ${logIncoterm} (€${portCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) — does not include delivery to Tower Manufacturer plant. Enter total logistics cost to plant.`,
    };
  }

  const displayIncoterm = plIncoterm || "EXW";
  return {
    canTmEditLogistics: true,
    mode: "tm_quotes_full_logistics",
    effectiveIncoterm: displayIncoterm,
    lockedValueEur: null,
    nordexLogisticsCostEur: 0,
    nordexLogisticsIncoterm: null,
    badgeLabel: `Quote logistics (${displayIncoterm})`,
    helperTooltip: `Incoterm ${displayIncoterm} does not include delivery to the Tower Manufacturer — enter logistics cost to your plant.`,
  };
}

/**
 * Strips contract/year suffixes (e.g. " (2027)", " (2026)", "-NX2026") so UI displays
 * the clean supplier name only (Internals is managed by Price Lists, not contracts).
 */
export function formatCleanInternalsSupplierName(raw: string | null | undefined): string {
  const s = (raw || "").trim();
  if (!s || s === "—") return "—";
  const cleaned = s
    .replace(/\s*\(\s*20\d{2}\s*\)\s*$/i, "")
    .replace(/[-_\s]+NX20\d{2}\b/gi, "")
    .trim();
  return cleaned || "—";
}

export interface RfqInternalsSummary {
  componentCount: number;
  pricedCount: number;
  unquotedCount: number;
  deviationCount: number;
  totalNordexMaterialPerTower: number;
  totalMaterialPerTower: number;
  totalDeviationPerTower: number;
  totalLogisticsPerTower: number;
  totalPerTower: number;
  totalForProject: number;
  grandTotalWithExtra: number;
}

export interface InternalsDeviationCheckRow {
  component: string;
  baselinePrice?: number | string | null;
  towerManufacturerPrice?: number | string | null;
  comments?: string | null;
}

/**
 * Returns component names that have a non-zero Tower Manufacturer Price deviation
 * without a justification in `comments`. Used to enforce full price-deviation traceability.
 */
export function findUnjustifiedInternalsDeviations(
  rows: ReadonlyArray<InternalsDeviationCheckRow>
): string[] {
  const missing: string[] = [];
  for (const row of rows) {
    const rawTm = row.towerManufacturerPrice;
    if (rawTm === null || rawTm === undefined || String(rawTm).trim() === "") continue;
    const tmPrice = Number(rawTm);
    if (!Number.isFinite(tmPrice)) continue;
    const baseline = Number(row.baselinePrice ?? 0);
    const safeBaseline = Number.isFinite(baseline) ? baseline : 0;
    if (Math.abs(round2(tmPrice - safeBaseline)) >= 0.01) {
      if (!(row.comments || "").trim()) {
        missing.push(row.component || "Component");
      }
    }
  }
  return missing;
}

export const CANONICAL_RFQ_INTERNALS_COMPONENTS: ReadonlyArray<{
  key: string;
  component: string;
  category: string;
  preferredSupplier?: string;
}> = [
  { key: "int-mech", component: "Interior mechanical internals", category: "Interior Mechanical Internals" },
  { key: "int-small", component: "Small parts", category: "Small Parts", preferredSupplier: "Resolux" },
  { key: "int-supply-cable", component: "Supply cable (LV)", category: "Supply Cable (LV)" },
  { key: "int-net-cable", component: "Network cable", category: "Network Cable", preferredSupplier: "Lapp" },
  { key: "int-lighting", component: "Tower Lighting", category: "Tower Lighting" },
  { key: "int-clamps", component: "Powercable clamps (ID Technik)", category: "Powercable Clamps", preferredSupplier: "ID Technik" },
  { key: "int-lift", component: "Service lift", category: "Service Lift", preferredSupplier: "Hailo" },
  { key: "int-ladder", component: "Ladder", category: "Ladder", preferredSupplier: "3S" },
  { key: "int-door", component: "Tower door", category: "Tower Door" },
  { key: "int-aviation", component: "Tower Aviation Light (TAVL)", category: "Tower Aviation Light" },
  { key: "int-tarpaulins", component: "Tarpaulins", category: "Tarpaulins", preferredSupplier: "Hans Aa" },
  { key: "int-fire", component: "Fire Detection System", category: "Fire Detection System", preferredSupplier: "Lapp" },
];

function toFiniteNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeRfqInternalsRow(
  raw: RfqInternalsAllocationRecord,
  idx: number,
  resolveContractName?: (contractId: string) => string
): NormalizedInternalsRow {
  const component =
    (raw.component || raw.packageCategory || "").trim() || `Component #${idx + 1}`;

  const rawContractLabel = (raw.contract || "").trim();
  const rawSupplier = (raw.supplierName || "").trim();
  const rawContractId = (raw.contractId || "").trim();

  let supplierOrContract = rawContractLabel;
  if (!supplierOrContract) {
    const resolvedContract =
      rawContractId && resolveContractName ? resolveContractName(rawContractId) : rawContractId;
    if (rawSupplier && resolvedContract && resolvedContract !== rawSupplier) {
      supplierOrContract = `${rawSupplier} · ${resolvedContract}`;
    } else {
      supplierOrContract = rawSupplier || resolvedContract || "—";
    }
  }

  const incoterm = (raw.deliveryIncoterm || raw.contractIncoterm || "").trim().toUpperCase() || "—";
  const currency = (raw.currency || "EUR").trim().toUpperCase() || "EUR";
  const quantityPerTower = Math.max(1, toFiniteNumber(raw.quantity, 1));
  const fx = toFiniteNumber(raw.exchangeRate, 1) || 1;

  const rawBaseline = Math.max(0, toFiniteNumber(raw.baselinePrice, 0));
  const rawTmValue = raw.towerManufacturerPrice;
  const hasTmOverride =
    rawTmValue !== null &&
    rawTmValue !== undefined &&
    String(rawTmValue).trim() !== "" &&
    Number.isFinite(Number(rawTmValue));
  const rawTmPrice = hasTmOverride ? Math.max(0, Number(rawTmValue)) : null;

  const rawLogistics = Math.max(0, toFiniteNumber(raw.logisticCost, 0));
  const nordexPriceEur = round2(rawBaseline * quantityPerTower * fx);
  const towerManufacturerPriceEur =
    rawTmPrice !== null ? round2(rawTmPrice * quantityPerTower * fx) : null;
  const priceDeviationEur =
    towerManufacturerPriceEur !== null ? round2(towerManufacturerPriceEur - nordexPriceEur) : 0;
  const hasPriceDeviation =
    towerManufacturerPriceEur !== null && Math.abs(priceDeviationEur) >= 0.01;
  const deviationReason = (raw.comments || "").trim();

  const materialUnitCost =
    towerManufacturerPriceEur !== null ? towerManufacturerPriceEur : nordexPriceEur;
  const logisticsUnitCost = round2(rawLogistics * quantityPerTower * fx);
  const unitCostEur = round2(materialUnitCost + logisticsUnitCost);

  const specsSummary = Array.isArray(raw.subSpecs)
    ? raw.subSpecs
        .filter((s) => s && typeof s.label === "string" && s.value !== undefined && String(s.value).trim() !== "")
        .map((s) => `${s.label}: ${s.value}`)
        .join(" · ")
    : "";

  const cleanSupplierName = formatCleanInternalsSupplierName(
    rawSupplier || rawContractLabel || supplierOrContract
  );

  return {
    key: raw.id || `${component.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`,
    component,
    supplierName: cleanSupplierName,
    supplierOrContract,
    incoterm,
    currency,
    quantityPerTower,
    nordexPriceEur,
    towerManufacturerPriceEur,
    hasPriceDeviation,
    priceDeviationEur,
    deviationReason,
    materialUnitCost,
    logisticsUnitCost,
    unitCostEur,
    hasPrice: unitCostEur > 0 || nordexPriceEur > 0,
    specsSummary,
    source: raw,
  };
}

export function normalizeRfqInternalsList(
  rawList: ReadonlyArray<RfqInternalsAllocationRecord> | null | undefined,
  resolveContractName?: (contractId: string) => string
): NormalizedInternalsRow[] {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  return rawList.map((row, idx) => normalizeRfqInternalsRow(row, idx, resolveContractName));
}

export function summarizeRfqInternals(
  rows: ReadonlyArray<NormalizedInternalsRow>,
  wtgQty: number,
  extraBomTotal = 0
): RfqInternalsSummary {
  const safeQty = Math.max(0, Number.isFinite(wtgQty) ? wtgQty : 0);
  const totalNordexMaterialPerTower = round2(rows.reduce((sum, r) => sum + r.nordexPriceEur, 0));
  const totalMaterialPerTower = round2(rows.reduce((sum, r) => sum + r.materialUnitCost, 0));
  const totalDeviationPerTower = round2(totalMaterialPerTower - totalNordexMaterialPerTower);
  const totalLogisticsPerTower = round2(rows.reduce((sum, r) => sum + r.logisticsUnitCost, 0));
  const totalPerTower = round2(totalMaterialPerTower + totalLogisticsPerTower);
  const totalForProject = round2(totalPerTower * safeQty);
  const safeExtra = Number.isFinite(extraBomTotal) ? extraBomTotal : 0;

  return {
    componentCount: rows.length,
    pricedCount: rows.filter((r) => r.hasPrice).length,
    unquotedCount: rows.filter((r) => !r.hasPrice).length,
    deviationCount: rows.filter((r) => r.hasPriceDeviation).length,
    totalNordexMaterialPerTower,
    totalMaterialPerTower,
    totalDeviationPerTower,
    totalLogisticsPerTower,
    totalPerTower,
    totalForProject,
    grandTotalWithExtra: round2(totalForProject + safeExtra),
  };
}

export function isDetailedComponentBreakdown(
  rawList: ReadonlyArray<RfqInternalsAllocationRecord> | null | undefined
): boolean {
  if (!Array.isArray(rawList) || rawList.length === 0) return false;
  return rawList.some((r) => Boolean(r.component && r.component.trim().length > 0));
}

/**
 * Resolves the complete 12-component Tower Internals breakdown for an RFQ from
 * live PostgreSQL Price Lists + Logistics Agreements. Strictly fail-closed:
 * components without a valid quote for the tower/destination keep price = 0
 * and supplier = "—" without inventing values.
 */
export function resolveTowerInternalsForRfq(params: {
  towerModel: string;
  towerQty: number;
  towerManufacturer?: string | null;
  towerManufacturerCountry?: string | null;
  projectCountry?: string | null;
  pricelists: ReadonlyArray<CatalogPricelistOption>;
  logisticsAgreements: ReadonlyArray<CatalogLogisticsAgreement>;
  copperEurPerKg?: number;
}): RfqInternalsAllocationRecord[] {
  const {
    towerModel,
    towerQty,
    towerManufacturer = null,
    towerManufacturerCountry = null,
    projectCountry = null,
    pricelists,
    logisticsAgreements,
    copperEurPerKg = 8.5,
  } = params;

  const safeQty = Math.max(1, Number.isFinite(towerQty) ? towerQty : 1);
  const destHint = `${towerManufacturer || ""} ${towerManufacturerCountry || ""} ${projectCountry || ""}`.trim();
  const mutablePricelists = pricelists as CatalogPricelistOption[];
  const mutableLogistics = logisticsAgreements as CatalogLogisticsAgreement[];

  return CANONICAL_RFQ_INTERNALS_COMPONENTS.map((spec) => {
    const candidates = filterPricelistsForComponent(mutablePricelists, spec.category);

    const scored = candidates
      .map((pl) => {
        if (spec.category === "Tower Lighting") {
          const lm = resolveTowerLightingMaterialCostForTower(pl, towerModel, {
            towerQty: safeQty,
            tmName: towerManufacturer,
            tmCountry: towerManufacturerCountry || projectCountry,
          });
          return {
            pl,
            materialCost: lm.found ? lm.materialCostPerSet : 0,
            incoterm: lm.incoterm || pl.incoterm || "DAP",
            matched: lm.found && lm.materialCostPerSet > 0,
          };
        }

        const mat = resolveMaterialCostForTower(pl, towerModel, copperEurPerKg, destHint);
        return {
          pl,
          materialCost: mat.matchQuality !== "none" ? mat.materialCostPerSet : 0,
          incoterm: mat.incoterm || pl.incoterm || "FCA",
          matched: mat.matchQuality !== "none" && mat.materialCostPerSet > 0,
        };
      })
      .filter((entry) => entry.matched);

    if (scored.length === 0) {
      return {
        id: spec.key,
        component: spec.component,
        packageCategory: spec.component,
        contract: "",
        supplierName: "",
        contractId: "",
        currency: "EUR",
        quantity: 1,
        baselinePrice: 0,
        logisticCost: 0,
        exchangeRate: 1,
        tariffPct: 0,
        antiDumpingPct: 0,
        handlingFeePct: 0,
        contractIncoterm: "",
        deliveryIncoterm: "",
        comments: "",
        subSpecs: [],
        subComponents: [],
      };
    }

    scored.sort((a, b) => {
      if (spec.preferredSupplier) {
        const aPref = a.pl.supplierName.toLowerCase().includes(spec.preferredSupplier.toLowerCase());
        const bPref = b.pl.supplierName.toLowerCase().includes(spec.preferredSupplier.toLowerCase());
        if (aPref !== bPref) return aPref ? -1 : 1;
      }
      if (a.pl.isAwarded !== b.pl.isAwarded) return a.pl.isAwarded ? -1 : 1;
      return a.materialCost - b.materialCost;
    });

    const winner = scored[0];
    const contractIncoterm = (winner.incoterm || "FCA").toUpperCase();

    // Resolve logistics cost strictly for the winning supplier & category (never cross-supplier)
    let logisticCost = 0;
    let deliveryIncoterm = contractIncoterm;
    let hasNordexLogisticsAgreement = false;
    let nordexLogisticsIncoterm: string | null = null;
    if (!isDeliveredToTmIncoterm(contractIncoterm) && mutableLogistics.length > 0) {
      const logMatch = resolveLogisticsAgreementForLot({
        supplierName: winner.pl.supplierName,
        category: spec.category,
        deliveryDestination: "Tower Manufacturer",
        towerManufacturer: towerManufacturer || "",
        towerManufacturerCountry: towerManufacturerCountry || projectCountry || "",
        projectCountry: projectCountry || "",
        setsAssigned: safeQty,
        towerModel,
        logisticsAgreements: mutableLogistics,
      });
      if (logMatch.found && logMatch.costPerSet > 0) {
        logisticCost = round2(logMatch.costPerSet);
        deliveryIncoterm = (logMatch.incoterm || "DAP").toUpperCase();
        hasNordexLogisticsAgreement = true;
        nordexLogisticsIncoterm = deliveryIncoterm;
      }
    }

    const contractLabel = winner.pl.year
      ? `${winner.pl.supplierName} (${winner.pl.year})`
      : winner.pl.supplierName;

    return {
      id: spec.key,
      component: spec.component,
      packageCategory: spec.component,
      contract: contractLabel,
      supplierName: winner.pl.supplierName,
      contractId: winner.pl.id,
      currency: "EUR",
      quantity: 1,
      baselinePrice: round2(winner.materialCost),
      logisticCost,
      exchangeRate: 1,
      tariffPct: 0,
      antiDumpingPct: 0,
      handlingFeePct: 0,
      contractIncoterm,
      deliveryIncoterm,
      hasNordexLogisticsAgreement,
      nordexLogisticsIncoterm,
      nordexLogisticsCostEur: logisticCost,
      comments: "",
      subSpecs: [],
      subComponents: [],
    };
  });
}

/**
 * Formats a concise human-readable supplier/contract summary for persistence on
 * legacy summary columns (`internals_provider` / `internals_contract`) without
 * discarding the full `internals_contracts` component breakdown array.
 */
export function buildInternalsSummaryFields(
  rawList: ReadonlyArray<RfqInternalsAllocationRecord>,
  fallbackProvider: string,
  fallbackContract: string
): { internalsProvider: string; internalsContract: string } {
  const rows = normalizeRfqInternalsList(rawList);
  const pricedSuppliers = Array.from(
    new Set(
      rows
        .filter((r) => r.supplierOrContract !== "—")
        .map((r) => (r.source.supplierName || r.supplierOrContract).trim())
        .filter(Boolean)
    )
  );
  const contractIds = Array.from(
    new Set(
      rawList
        .map((r) => (r.contractId || r.contract || "").trim())
        .filter(Boolean)
    )
  );

  return {
    internalsProvider:
      pricedSuppliers.length > 0 ? pricedSuppliers.slice(0, 4).join(", ") : fallbackProvider,
    internalsContract:
      contractIds.length > 0 ? contractIds.slice(0, 4).join(", ") : fallbackContract,
  };
}
