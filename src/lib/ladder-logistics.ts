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

export interface LogisticsSimulationResult {
  tier: InternalsLogisticsTier | null;
  unitCostEur: number | null;
  totalShipmentEur: number | null;
  tierLabel: string;
  isZeroCostIncluded: boolean;
  usesMaxTierUnitRate: boolean;
}

/**
 * Computes unit cost (€/tower) and total shipment cost (€) for a given tower quantity.
 * - For 1..8 sets on Hailo EMEA ladder tiers: returns exact Excel shipment cost and exact cost/qty.
 * - For > 8 sets: applies the 8+ tier unit cost per tower (`unitCostEur * qty`).
 * - Preserves 0.00 EUR active routes (e.g. CS Wind TR "no additional costs") without treating them as missing.
 */
export function simulateLogisticsContractCost(
  contract: Pick<InternalsLogisticsContract, "currency" | "exchangeRate" | "tiers" | "notes">,
  quantity: number
): LogisticsSimulationResult {
  const tiers = Array.isArray(contract.tiers) ? [...contract.tiers].sort((a, b) => a.minQuantity - b.minQuantity) : [];
  if (tiers.length === 0) {
    return {
      tier: null,
      unitCostEur: null,
      totalShipmentEur: null,
      tierLabel: "-",
      isZeroCostIncluded: false,
      usesMaxTierUnitRate: false,
    };
  }

  const safeQty = Math.max(1, Math.round(quantity));
  const matchingTier =
    tiers.find(
      (t) => safeQty >= t.minQuantity && (t.maxQuantity === null || t.maxQuantity === undefined || safeQty <= t.maxQuantity)
    ) || tiers[tiers.length - 1];

  const rawCurrency = (contract.currency || "EUR").toUpperCase();
  const rawFx = Number(contract.exchangeRate) || 1.0;
  const isForeign = rawCurrency !== "EUR" && rawFx > 0 && rawFx !== 1.0;

  const rawCost = Number(matchingTier.costPerSet);
  const unitCostEur = Number.isFinite(rawCost)
    ? isForeign
      ? rawCost / rawFx
      : rawCost
    : null;

  const exactShipmentFromNote = parseTierExactShipmentEur(matchingTier.notes);
  const isOpenEndedMaxTier = matchingTier.maxQuantity === null || matchingTier.maxQuantity === undefined;
  const usesMaxTierUnitRate = isOpenEndedMaxTier && safeQty > matchingTier.minQuantity;

  let totalShipmentEur: number | null = null;
  if (unitCostEur !== null) {
    if (
      !isForeign &&
      exactShipmentFromNote !== null &&
      safeQty === matchingTier.minQuantity
    ) {
      totalShipmentEur = exactShipmentFromNote;
    } else if (
      !isForeign &&
      exactShipmentFromNote !== null &&
      isOpenEndedMaxTier &&
      safeQty > matchingTier.minQuantity
    ) {
      // Exact unit rate from full truck (e.g. 525 / 8 * qty) to prevent rounding drift
      totalShipmentEur = (exactShipmentFromNote / matchingTier.minQuantity) * safeQty;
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
    unitCostEur !== null &&
    unitCostEur === 0 &&
    ((matchingTier.notes || "").toLowerCase().includes("no additional cost") ||
      (contract.notes || "").toLowerCase().includes("no additional cost") ||
      matchingTier.costPerSet === 0);

  return {
    tier: matchingTier,
    unitCostEur,
    totalShipmentEur,
    tierLabel,
    isZeroCostIncluded,
    usesMaxTierUnitRate,
  };
}
