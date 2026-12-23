import type { InternalsLogisticsContract, InternalsLogisticsTier } from "./types";

export type LogisticsRegionGroup =
  | "Germany"
  | "Europe"
  | "Turkey"
  | "Asia-Pacific"
  | "Americas"
  | "Other";

const REGION_SORT_ORDER: Record<LogisticsRegionGroup, number> = {
  Germany: 1,
  Europe: 2,
  Turkey: 3,
  "Asia-Pacific": 4,
  Americas: 5,
  Other: 6,
};

const EUROPE_COUNTRIES = new Set([
  "spain",
  "portugal",
  "poland",
  "denmark",
  "italy",
  "greece",
  "france",
  "sweden",
  "finland",
  "norway",
  "austria",
  "netherlands",
  "belgium",
  "czech republic",
  "united kingdom",
  "ireland",
  "romania",
  "croatia",
  "europe",
]);

const APAC_COUNTRIES = new Set([
  "china",
  "vietnam",
  "indonesia",
  "south korea",
  "korea",
  "india",
  "japan",
  "australia",
  "asia-pacific",
  "asia",
]);

const AMERICAS_COUNTRIES = new Set([
  "united states",
  "usa",
  "canada",
  "mexico",
  "brazil",
  "argentina",
  "north america",
  "latin america",
]);

export function classifyLogisticsRegion(
  contract: Pick<InternalsLogisticsContract, "destinationCountry" | "destinationName" | "notes">
): LogisticsRegionGroup {
  const notesMatch = (contract.notes || "").match(/Region:\s*(Germany|Europe|Turkey|Asia-Pacific|Americas)/i);
  if (notesMatch) {
    const raw = notesMatch[1].toLowerCase();
    if (raw === "germany") return "Germany";
    if (raw === "europe") return "Europe";
    if (raw === "turkey") return "Turkey";
    if (raw === "asia-pacific") return "Asia-Pacific";
    if (raw === "americas") return "Americas";
  }

  const country = (contract.destinationCountry || contract.destinationName || "").trim().toLowerCase();
  if (!country) return "Other";
  if (country === "germany" || country.includes("germany") || country.includes("deutschland")) {
    return "Germany";
  }
  if (country === "turkey" || country.includes("turkey") || country.includes("türkiye") || country.includes("turkiye")) {
    return "Turkey";
  }
  if (EUROPE_COUNTRIES.has(country) || Array.from(EUROPE_COUNTRIES).some((c) => country.includes(c))) {
    return "Europe";
  }
  if (APAC_COUNTRIES.has(country) || Array.from(APAC_COUNTRIES).some((c) => country.includes(c))) {
    return "Asia-Pacific";
  }
  if (AMERICAS_COUNTRIES.has(country) || Array.from(AMERICAS_COUNTRIES).some((c) => country.includes(c))) {
    return "Americas";
  }
  return "Other";
}

export function compareLogisticsRegions(a: LogisticsRegionGroup, b: LogisticsRegionGroup): number {
  return (REGION_SORT_ORDER[a] ?? 99) - (REGION_SORT_ORDER[b] ?? 99);
}

/**
 * Extracts a concise product/scope variant label (e.g. "With Avanti rail",
 * "With / without rail", "Without rail", "TOPlift Z2") for supplier column headers.
 */
export function extractLogisticsVariantLabel(
  contract: Pick<InternalsLogisticsContract, "notes" | "category" | "originCountry">
): string | null {
  const notes = contract.notes || "";
  const explicitMatch = notes.match(/Variant:\s*([^|]+)/i);
  if (explicitMatch && explicitMatch[1].trim()) {
    return explicitMatch[1].trim();
  }
  if (/Hailo EMEA Ladder/i.test(notes)) {
    return "With Avanti rail";
  }
  if (/Hailo APAC Ladder/i.test(notes)) {
    return "With / without rail";
  }
  if (/Hailo US Ladder/i.test(notes)) {
    return "Without rail";
  }
  if (/TOPlift Z2/i.test(notes)) {
    return "TOPlift Z2";
  }
  return null;
}

export function getLogisticsSupplierColumnKey(
  contract: Pick<InternalsLogisticsContract, "supplierName" | "notes" | "category" | "originCountry">
): string {
  const variant = extractLogisticsVariantLabel(contract);
  return variant ? `${contract.supplierName}::${variant}` : contract.supplierName;
}

/**
 * Splits a normalized destination name (e.g. "KGW — Schwerin") into separate
 * Tower Manufacturer and Location columns for clean tabular display.
 */
export function splitDestinationLabel(
  destName: string,
  country: string
): { manufacturer: string; location: string } {
  const cleanName = (destName || "").trim();
  const cleanCountry = (country || "").trim();
  const sepIdx = cleanName.indexOf("—");

  if (sepIdx !== -1) {
    const manufacturer = cleanName.slice(0, sepIdx).trim();
    const city = cleanName.slice(sepIdx + 1).trim();
    if (!city) {
      return { manufacturer: manufacturer || cleanName, location: cleanCountry || "-" };
    }
    if (!cleanCountry || city.toLowerCase() === cleanCountry.toLowerCase()) {
      return { manufacturer, location: city };
    }
    return { manufacturer, location: `${city}, ${cleanCountry}` };
  }

  return {
    manufacturer: cleanName || "-",
    location: cleanCountry || "-",
  };
}

/**
 * Extracts exact Excel total shipment EUR stored in tier notes (`shipment_eur=1041.78`).
 */
export function parseTierExactShipmentEur(notes: string | null | undefined): number | null {
  if (!notes) return null;
  const match = notes.match(/shipment_eur=([0-9]+(?:\.[0-9]+)?)/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Extracts fixed TS-only sea-freight packaging cost per tower (e.g. `packaging_ts_eur=327.20`).
 * Returns 0 when not applicable.
 */
export function parseTsOnlyPackagingEur(notes: string | null | undefined): number {
  if (!notes) return 0;
  const match = notes.match(/packaging_ts_eur=([0-9]+(?:\.[0-9]+)?)/i);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Extracts fixed USD sea-freight packaging cost per lift (e.g. `packaging_usd=1229.00`).
 * Returns 0 when not applicable.
 */
export function parseFixedPackagingUsd(notes: string | null | undefined): number {
  if (!notes) return 0;
  const match = notes.match(/packaging_usd=([0-9]+(?:\.[0-9]+)?)/i);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Extracts minimum quantity threshold below which manual quote by Internals is mandatory
 * (e.g. `min_qty_quote_required=17` for Hailo US -> APAC ocean freight).
 */
export function parseMinQtyQuoteRequired(notes: string | null | undefined): number | null {
  if (!notes) return null;
  const match = notes.match(/min_qty_quote_required=(\d+)/i);
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/**
 * Returns true if the tower model string refers to a TCS concrete hybrid tower
 * (which is exempt from TS-only sea-freight packaging cost).
 */
export function isTcsTowerModel(towerModel: string | null | undefined): boolean {
  if (!towerModel) return false;
  return /\bTCS\d*/i.test(towerModel.trim());
}

export interface LogisticsSimulationResult {
  tier: InternalsLogisticsTier | null;
  nativeCurrency: string;
  requiresManualQuote: boolean;
  minQtyRequired: number | null;
  needsFxRate: boolean;
  freightOnlyNative: number | null;
  packagingNative: number;
  unitCostNative: number | null;
  freightOnlyEur: number | null;
  packagingCostEur: number;
  hasTsOnlyPackaging: boolean;
  unitCostEur: number | null;
  totalShipmentEur: number | null;
  tierLabel: string;
  isZeroCostIncluded: boolean;
  usesMaxTierUnitRate: boolean;
}

/**
 * Computes unit cost (€/tower and native currency) for a given tower quantity.
 * - Enforces `min_qty_quote_required` fail-closed (returns `requiresManualQuote: true` when qty < min).
 * - Applies fixed TS-only sea-freight packaging cost (327.20 EUR) when `towerType === "TS"` and exempts "TCS".
 * - Applies fixed USD IPPC packaging cost (1,229 USD) on USD APAC ocean freight routes.
 * - For USD contracts, converts to EUR ONLY when buyer explicitly supplies `usdToEurRate > 0`;
 *   otherwise keeps `unitCostEur: null` and `needsFxRate: true` while exposing exact `unitCostNative` in USD.
 */
export function simulateLogisticsContractCost(
  contract: Pick<InternalsLogisticsContract, "currency" | "exchangeRate" | "tiers" | "notes">,
  quantity: number,
  options?: { towerType?: "TS" | "TCS"; usdToEurRate?: number | null }
): LogisticsSimulationResult {
  const nativeCurrency = (contract.currency || "EUR").toUpperCase();
  const safeQty = Math.max(1, Math.round(quantity));
  const minQtyRequired = parseMinQtyQuoteRequired(contract.notes);
  const tsPackagingEur = parseTsOnlyPackagingEur(contract.notes);
  const usdPackaging = parseFixedPackagingUsd(contract.notes);
  const hasTsOnlyPackaging = tsPackagingEur > 0;
  const isTcs = options?.towerType === "TCS";
  const appliedPackagingNative =
    nativeCurrency === "USD"
      ? usdPackaging
      : hasTsOnlyPackaging && !isTcs
        ? tsPackagingEur
        : 0;

  if (minQtyRequired !== null && safeQty < minQtyRequired) {
    return {
      tier: null,
      nativeCurrency,
      requiresManualQuote: true,
      minQtyRequired,
      needsFxRate: false,
      freightOnlyNative: null,
      packagingNative: appliedPackagingNative,
      unitCostNative: null,
      freightOnlyEur: null,
      packagingCostEur: nativeCurrency === "EUR" ? appliedPackagingNative : 0,
      hasTsOnlyPackaging,
      unitCostEur: null,
      totalShipmentEur: null,
      tierLabel: `< ${minQtyRequired} (manual quote)`,
      isZeroCostIncluded: false,
      usesMaxTierUnitRate: false,
    };
  }

  const tiers = Array.isArray(contract.tiers)
    ? [...contract.tiers].sort((a, b) => a.minQuantity - b.minQuantity)
    : [];
  if (tiers.length === 0) {
    return {
      tier: null,
      nativeCurrency,
      requiresManualQuote: false,
      minQtyRequired,
      needsFxRate: false,
      freightOnlyNative: null,
      packagingNative: appliedPackagingNative,
      unitCostNative: null,
      freightOnlyEur: null,
      packagingCostEur: nativeCurrency === "EUR" ? appliedPackagingNative : 0,
      hasTsOnlyPackaging,
      unitCostEur: null,
      totalShipmentEur: null,
      tierLabel: "-",
      isZeroCostIncluded: false,
      usesMaxTierUnitRate: false,
    };
  }

  const matchingTier =
    tiers.find(
      (t) =>
        safeQty >= t.minQuantity &&
        (t.maxQuantity === null || t.maxQuantity === undefined || safeQty <= t.maxQuantity)
    ) || tiers[tiers.length - 1];

  const rawCost = Number(matchingTier.costPerSet);
  const freightOnlyNative = Number.isFinite(rawCost) ? rawCost : null;
  const unitCostNative =
    freightOnlyNative !== null ? freightOnlyNative + appliedPackagingNative : null;

  let freightOnlyEur: number | null = null;
  let packagingCostEur = 0;
  let unitCostEur: number | null = null;
  let needsFxRate = false;

  if (nativeCurrency === "EUR") {
    freightOnlyEur = freightOnlyNative;
    packagingCostEur = appliedPackagingNative;
    unitCostEur = unitCostNative;
  } else if (nativeCurrency === "USD") {
    const buyerFx =
      options?.usdToEurRate !== null &&
      options?.usdToEurRate !== undefined &&
      Number.isFinite(options.usdToEurRate) &&
      options.usdToEurRate > 0
        ? options.usdToEurRate
        : null;
    if (buyerFx !== null && freightOnlyNative !== null && unitCostNative !== null) {
      freightOnlyEur = freightOnlyNative / buyerFx;
      packagingCostEur = appliedPackagingNative / buyerFx;
      unitCostEur = unitCostNative / buyerFx;
    } else {
      needsFxRate = true;
    }
  } else {
    const rawFx = Number(contract.exchangeRate) || 1.0;
    const divisor = rawFx > 0 && rawFx !== 1.0 ? rawFx : 1.0;
    freightOnlyEur = freightOnlyNative !== null ? freightOnlyNative / divisor : null;
    packagingCostEur = appliedPackagingNative / divisor;
    unitCostEur = unitCostNative !== null ? unitCostNative / divisor : null;
  }

  const exactShipmentFromNote = parseTierExactShipmentEur(matchingTier.notes);
  const isOpenEndedMaxTier =
    matchingTier.maxQuantity === null || matchingTier.maxQuantity === undefined;
  const usesMaxTierUnitRate = isOpenEndedMaxTier && safeQty > matchingTier.minQuantity;

  let totalShipmentEur: number | null = null;
  if (unitCostEur !== null && freightOnlyEur !== null) {
    if (
      nativeCurrency === "EUR" &&
      exactShipmentFromNote !== null &&
      safeQty === matchingTier.minQuantity
    ) {
      totalShipmentEur = exactShipmentFromNote + packagingCostEur * safeQty;
    } else if (
      nativeCurrency === "EUR" &&
      exactShipmentFromNote !== null &&
      isOpenEndedMaxTier &&
      safeQty > matchingTier.minQuantity
    ) {
      totalShipmentEur =
        (exactShipmentFromNote / matchingTier.minQuantity + packagingCostEur) * safeQty;
    } else {
      totalShipmentEur = unitCostEur * safeQty;
    }
  }

  const tierLabel = isOpenEndedMaxTier
    ? `${matchingTier.minQuantity}+ sets`
    : matchingTier.minQuantity === matchingTier.maxQuantity
      ? `${matchingTier.minQuantity} set${matchingTier.minQuantity === 1 ? "" : "s"}`
      : `${matchingTier.minQuantity}–${matchingTier.maxQuantity} sets`;

  const isZeroCostIncluded =
    unitCostNative !== null &&
    unitCostNative === 0 &&
    ((matchingTier.notes || "").toLowerCase().includes("no additional cost") ||
      (contract.notes || "").toLowerCase().includes("no additional cost") ||
      matchingTier.costPerSet === 0);

  return {
    tier: matchingTier,
    nativeCurrency,
    requiresManualQuote: false,
    minQtyRequired,
    needsFxRate,
    freightOnlyNative,
    packagingNative: appliedPackagingNative,
    unitCostNative,
    freightOnlyEur,
    packagingCostEur,
    hasTsOnlyPackaging,
    unitCostEur,
    totalShipmentEur,
    tierLabel,
    isZeroCostIncluded,
    usesMaxTierUnitRate,
  };
}
