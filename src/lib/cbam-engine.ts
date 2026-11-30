/**
 * Official European Commission CBAM Formula Engine
 * Shared by Awarding (Forecast / Scenario Simulation) and Financial Dept (Actual Customs Control).
 *
 * Core EU Formula:
 *   Chargeable tCO2e = max(0, Mass_tonnes * (Specific_EE - EU_Benchmark * CBAM_Factor_year))
 *   CBAM Cost (EUR)  = Chargeable tCO2e * max(0, EU_ETS_Price - Foreign_Carbon_Price)
 */

export interface CbamParameterRow {
  id: string;
  hsCode: string;
  materialLabel: string;
  countryCode: string;
  specificEmbeddedEmissions: number;
  euBenchmark: number;
  foreignCarbonPriceEur: number;
  sourceNote?: string | null;
}

export interface CbamEtsPriceRow {
  periodKey: string;
  year: number;
  periodType: string;
  priceEurPerTco2: number;
  cbamFactor: number;
  sourceNote?: string | null;
}

export type CbamBorderCase = "non_eu_project" | "non_eu_mfr_tower" | "eu_mfr_materials";

export interface CbamComponentResult {
  applicable: boolean;
  hsCode: string;
  originCountry: string;
  massTonnes: number;
  specificEe: number;
  euBenchmark: number;
  cbamFactor: number;
  netFactorTco2PerTonne: number;
  chargeableTco2: number;
  etsPriceEur: number;
  foreignCarbonPriceEur: number;
  costEur: number;
}

export interface BidderCbamEvaluation {
  borderCase: CbamBorderCase;
  isProjectInEu: boolean;
  isManufacturerInEu: boolean;
  manufacturerCountry: string;
  steelOriginCountry: string;
  flangeOriginCountry: string;
  year: number;
  cbamFactor: number;
  etsPriceEur: number;
  steel: CbamComponentResult;
  flange: CbamComponentResult;
  tower: CbamComponentResult;
  totalTco2: number;
  totalEur: number;
}

/**
 * Official EU Commission CBAM Free Allocation phase-out schedule (2026–2034).
 * Represents the % of EU ETS Benchmark deducted as Free Allocation Adjustment (FAA).
 */
export const OFFICIAL_EU_CBAM_FACTORS: Record<number, number> = {
  2026: 0.975,
  2027: 0.95,
  2028: 0.9,
  2029: 0.775,
  2030: 0.515,
  2031: 0.39,
  2032: 0.265,
  2033: 0.14,
  2034: 0.0,
};

export function getOfficialCbamFactor(year: number): number {
  if (year <= 2025) return 1.0;
  if (year >= 2034) return 0.0;
  return OFFICIAL_EU_CBAM_FACTORS[year] ?? 0.95;
}

/**
 * Default master parameters calibrated directly to Nordex / Welcon 2026 Q1–Q3 verified customs declarations:
 *   - HS 7208 (KR): 2.3298 - 1.370 * 0.975 = 0.99405 tCO2/t
 *   - HS 7308 (CN): 6.67165 - 1.525 * 0.975 = 5.184775 tCO2/t
 *   - HS 73269098 (CN): 3.41675 - 1.525 * 0.975 = 1.929875 tCO2/t
 *   - HS 76169990 (CN): 6.143175 - 1.514 * 0.975 = 4.667025 tCO2/t
 */
export const DEFAULT_CBAM_PARAMETERS: CbamParameterRow[] = [
  {
    id: "cbam-7208-KR",
    hsCode: "7208",
    materialLabel: "Steel Plates (Hot-Rolled)",
    countryCode: "KR",
    specificEmbeddedEmissions: 2.3298,
    euBenchmark: 1.37,
    foreignCarbonPriceEur: 0,
    sourceNote: "Calibrated to Nordex 2026 Q1–Q3 Customs (0.99405 net tCO2/t @ 97.5%)",
  },
  {
    id: "cbam-7208-CN",
    hsCode: "7208",
    materialLabel: "Steel Plates (Hot-Rolled)",
    countryCode: "CN",
    specificEmbeddedEmissions: 2.55,
    euBenchmark: 1.37,
    foreignCarbonPriceEur: 0,
    sourceNote: "EU Default / China BF-BOF Steel Plate Reference",
  },
  {
    id: "cbam-7208-TR",
    hsCode: "7208",
    materialLabel: "Steel Plates (Hot-Rolled)",
    countryCode: "TR",
    specificEmbeddedEmissions: 2.15,
    euBenchmark: 1.37,
    foreignCarbonPriceEur: 0,
    sourceNote: "Turkey Steel Plate Reference",
  },
  {
    id: "cbam-7208-DEFAULT",
    hsCode: "7208",
    materialLabel: "Steel Plates (Hot-Rolled)",
    countryCode: "DEFAULT",
    specificEmbeddedEmissions: 2.45,
    euBenchmark: 1.37,
    foreignCarbonPriceEur: 0,
    sourceNote: "Non-EU Steel Plate Default Benchmark",
  },
  {
    id: "cbam-7308-CN",
    hsCode: "7308",
    materialLabel: "Tower Flanges / Steel Structures",
    countryCode: "CN",
    specificEmbeddedEmissions: 6.67165,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Calibrated to Nordex 2026 Q1–Q3 Customs (5.184775 net tCO2/t @ 97.5%)",
  },
  {
    id: "cbam-7308-KR",
    hsCode: "7308",
    materialLabel: "Tower Flanges / Steel Structures",
    countryCode: "KR",
    specificEmbeddedEmissions: 3.1,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "South Korea Forged Flanges Reference",
  },
  {
    id: "cbam-7308-DEFAULT",
    hsCode: "7308",
    materialLabel: "Tower Flanges / Steel Structures",
    countryCode: "DEFAULT",
    specificEmbeddedEmissions: 4.2,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Non-EU Flanges Default Benchmark",
  },
  {
    id: "cbam-73082000-TR",
    hsCode: "73082000",
    materialLabel: "Complete Steel Tower (Non-EU Mfr)",
    countryCode: "TR",
    specificEmbeddedEmissions: 2.4,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Turkey Complete Steel Tower Reference (0.913125 net tCO2/t @ 97.5%)",
  },
  {
    id: "cbam-73082000-CN",
    hsCode: "73082000",
    materialLabel: "Complete Steel Tower (Non-EU Mfr)",
    countryCode: "CN",
    specificEmbeddedEmissions: 3.6,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "China Complete Steel Tower Reference",
  },
  {
    id: "cbam-73082000-VN",
    hsCode: "73082000",
    materialLabel: "Complete Steel Tower (Non-EU Mfr)",
    countryCode: "VN",
    specificEmbeddedEmissions: 2.85,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Vietnam Complete Steel Tower Reference",
  },
  {
    id: "cbam-73082000-DEFAULT",
    hsCode: "73082000",
    materialLabel: "Complete Steel Tower (Non-EU Mfr)",
    countryCode: "DEFAULT",
    specificEmbeddedEmissions: 2.65,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Non-EU Complete Steel Tower Default",
  },
  {
    id: "cbam-73269098-CN",
    hsCode: "73269098",
    materialLabel: "Steel Internals / Door Frames",
    countryCode: "CN",
    specificEmbeddedEmissions: 3.41675,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
    sourceNote: "Calibrated to Nordex 2026 Q1–Q3 Customs (1.929875 net tCO2/t @ 97.5%)",
  },
  {
    id: "cbam-76169990-CN",
    hsCode: "76169990",
    materialLabel: "Aluminium Internals / Ladders",
    countryCode: "CN",
    specificEmbeddedEmissions: 6.143175,
    euBenchmark: 1.514,
    foreignCarbonPriceEur: 0,
    sourceNote: "Calibrated to Nordex 2026 Q1–Q3 Customs (4.667025 net tCO2/t @ 97.5%)",
  },
];

export const DEFAULT_CBAM_ETS_PRICES: CbamEtsPriceRow[] = [
  {
    periodKey: "2026-Q1",
    year: 2026,
    periodType: "quarterly",
    priceEurPerTco2: 75.36,
    cbamFactor: 0.975,
    sourceNote: "Official EU ETS 2026 Q1 Average (Nordex CBAM Excel)",
  },
  {
    periodKey: "2026-Q2",
    year: 2026,
    periodType: "quarterly",
    priceEurPerTco2: 75.28,
    cbamFactor: 0.975,
    sourceNote: "Official EU ETS 2026 Q2 Average (Nordex CBAM Excel)",
  },
  {
    periodKey: "2026-Q3",
    year: 2026,
    periodType: "quarterly",
    priceEurPerTco2: 82.32,
    cbamFactor: 0.975,
    sourceNote: "Official EU ETS 2026 Q3 Average (Nordex CBAM Excel)",
  },
  {
    periodKey: "2026-Q4",
    year: 2026,
    periodType: "quarterly",
    priceEurPerTco2: 82.32,
    cbamFactor: 0.975,
    sourceNote: "2026 Q4 Carry-Forward Estimate",
  },
  {
    periodKey: "2027-FORECAST",
    year: 2027,
    periodType: "forecast",
    priceEurPerTco2: 85.0,
    cbamFactor: 0.95,
    sourceNote: "2027 Weekly EU ETS Forecast Baseline (95% Free Allocation)",
  },
  {
    periodKey: "2028-FORECAST",
    year: 2028,
    periodType: "forecast",
    priceEurPerTco2: 90.0,
    cbamFactor: 0.9,
    sourceNote: "2028 Weekly EU ETS Forecast Baseline (90% Free Allocation)",
  },
];

const EU_ISO2 = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  // EEA countries integrated in EU ETS (exempt from CBAM border levy)
  "NO", "IS", "LI", "CH",
]);

const EU_COUNTRY_KEYWORDS = [
  "austria", "belgium", "bulgaria", "croatia", "cyprus", "czech", "denmark",
  "estonia", "finland", "france", "germany", "deutschland", "greece", "hungary",
  "ireland", "italy", "italia", "latvia", "lithuania", "luxembourg", "malta",
  "netherlands", "holland", "poland", "polska", "portugal", "romania", "slovakia",
  "slovenia", "spain", "españa", "espana", "sweden", "norway", "switzerland",
  "iceland", "liechtenstein", "eu", "europe",
];

export function isEuCustomsTerritory(country?: string | null): boolean {
  if (!country) return false;
  const trimmed = country.trim();
  if (!trimmed) return false;
  const upper = trimmed.toUpperCase();
  if (EU_ISO2.has(upper)) return true;
  const lower = trimmed.toLowerCase();
  return EU_COUNTRY_KEYWORDS.some((kw) => lower.includes(kw));
}

/**
 * Infers ISO2 country code of a Tower Manufacturer from its name or explicit country field.
 */
export function inferManufacturerCountry(supplierName: string, explicitCountry?: string | null): string {
  if (explicitCountry && explicitCountry.trim() && explicitCountry.trim().toUpperCase() !== "TBD") {
    const c = explicitCountry.trim();
    const u = c.toUpperCase();
    if (u.length === 2) return u;
    const l = c.toLowerCase();
    if (l.includes("turkey") || l.includes("türkiye") || l.includes("turkiye")) return "TR";
    if (l.includes("portugal")) return "PT";
    if (l.includes("spain") || l.includes("españa")) return "ES";
    if (l.includes("denmark")) return "DK";
    if (l.includes("germany")) return "DE";
    if (l.includes("france")) return "FR";
    if (l.includes("poland")) return "PL";
    if (l.includes("vietnam")) return "VN";
    if (l.includes("china")) return "CN";
    if (l.includes("korea")) return "KR";
    if (l.includes("indonesia")) return "ID";
    if (l.includes("india")) return "IN";
    if (l.includes("italy")) return "IT";
  }

  const s = supplierName.toLowerCase();
  if (s.includes("cswtr") || s.includes("cswind tr") || s.includes("turkey") || s.includes("gesbey") || s.includes("ates") || s.includes("kalyon") || s.includes("gri tr")) {
    return "TR";
  }
  if (s.includes("cswpt") || s.includes("cswind pt") || s.includes("portugal") || s.includes("asm")) {
    return "PT";
  }
  if (s.includes("welcon") || s.includes("varde") || s.includes("denmark")) return "DK";
  if (s.includes("kgw") || s.includes("germany") || s.includes("rostock")) return "DE";
  if (s.includes("windar") || s.includes("gri spain") || s.includes("spain") || s.includes("haizea")) return "ES";
  if (s.includes("baltic") || s.includes("gsg") || s.includes("poland")) return "PL";
  if (s.includes("vietnam") || s.includes("cswvn")) return "VN";
  if (s.includes("china") || s.includes("titan") || s.includes("tsingtao") || s.includes("dajin")) return "CN";
  if (s.includes("indonesia")) return "ID";
  if (s.includes("india")) return "IN";
  return "EU";
}

/**
 * Infers ISO2 origin country of Steel Plates from mill/CRA name.
 */
export function inferSteelOriginCountry(steelMill?: string | null): string {
  const m = (steelMill || "").toLowerCase();
  if (!m || m === "tbd" || m === "—") return "EU";
  if (m.includes("posco") || m.includes("samsung") || m.includes("hyundai") || m.includes("dongkuk") || m.includes("korea")) {
    return "KR";
  }
  if (m.includes("xc") || m.includes("xiangtan") || m.includes("baosteel") || m.includes("shougang") || m.includes("nanjing") || m.includes("china") || m.includes("wuyang")) {
    return "CN";
  }
  if (m.includes("erdemir") || m.includes("turkey")) return "TR";
  if (m.includes("arcelor") || m.includes("dillinger") || m.includes("salzgitter") || m.includes("ssab") || m.includes("voestalpine") || m.includes("ilsenburg") || m.includes("nlmk") || m.includes("eu")) {
    return "EU";
  }
  return "EU";
}

/**
 * Infers ISO2 origin country of Flanges from flange CRA/supplier name.
 */
export function inferFlangeOriginCountry(flangeInfo?: string | null, supplierName?: string): string {
  const f = (flangeInfo || "").toLowerCase();
  const s = (supplierName || "").toLowerCase();
  if (s.includes("eu flange") || f.includes("euskal") || f.includes("sidenor") || f.includes("eu flange") || f.includes("spain") || f.includes("germany")) {
    return "EU";
  }
  if (f.includes("wuxi") || f.includes("paike") || f.includes("iraeta") || f.includes("hengrun") || f.includes("dalian") || f.includes("china")) {
    return "CN";
  }
  if (f.includes("taewoong") || f.includes("korea")) return "KR";
  // Most European tower manufacturers import Chinese forged flanges unless explicitly EU-sourced
  return "CN";
}

export function lookupCbamParameter(
  hsCode: string,
  countryCode: string,
  parameters: CbamParameterRow[] = DEFAULT_CBAM_PARAMETERS
): CbamParameterRow {
  const normHs = hsCode.trim();
  const normCountry = countryCode.trim().toUpperCase();

  const exact = parameters.find(
    (p) => p.hsCode === normHs && p.countryCode.toUpperCase() === normCountry
  );
  if (exact) return exact;

  const fallbackDefault = parameters.find(
    (p) => p.hsCode === normHs && p.countryCode.toUpperCase() === "DEFAULT"
  );
  if (fallbackDefault) return fallbackDefault;

  // Hard fallback if custom HS code passed
  return {
    id: `fallback-${normHs}`,
    hsCode: normHs,
    materialLabel: "Steel Product",
    countryCode: normCountry || "DEFAULT",
    specificEmbeddedEmissions: 2.5,
    euBenchmark: 1.525,
    foreignCarbonPriceEur: 0,
  };
}

export function calculateComponentCbam(input: {
  applicable: boolean;
  hsCode: string;
  originCountry: string;
  massTonnes: number;
  year: number;
  etsPriceEur: number;
  cbamFactorOverride?: number;
  parameters?: CbamParameterRow[];
}): CbamComponentResult {
  const cbamFactor = input.cbamFactorOverride ?? getOfficialCbamFactor(input.year);
  if (!input.applicable || input.massTonnes <= 0) {
    return {
      applicable: false,
      hsCode: input.hsCode,
      originCountry: input.originCountry,
      massTonnes: Math.max(0, input.massTonnes),
      specificEe: 0,
      euBenchmark: 0,
      cbamFactor,
      netFactorTco2PerTonne: 0,
      chargeableTco2: 0,
      etsPriceEur: input.etsPriceEur,
      foreignCarbonPriceEur: 0,
      costEur: 0,
    };
  }

  const param = lookupCbamParameter(input.hsCode, input.originCountry, input.parameters);
  const netFactor = Math.max(0, Number((param.specificEmbeddedEmissions - param.euBenchmark * cbamFactor).toFixed(6)));
  const chargeableTco2 = Number((input.massTonnes * netFactor).toFixed(4));
  const effectivePrice = Math.max(0, input.etsPriceEur - param.foreignCarbonPriceEur);
  const costEur = Math.round(chargeableTco2 * effectivePrice);

  return {
    applicable: true,
    hsCode: input.hsCode,
    originCountry: input.originCountry,
    massTonnes: Number(input.massTonnes.toFixed(2)),
    specificEe: param.specificEmbeddedEmissions,
    euBenchmark: param.euBenchmark,
    cbamFactor,
    netFactorTco2PerTonne: netFactor,
    chargeableTco2: Number(chargeableTco2.toFixed(2)),
    etsPriceEur: input.etsPriceEur,
    foreignCarbonPriceEur: param.foreignCarbonPriceEur,
    costEur,
  };
}

/**
 * Evaluates full CBAM Forecast for a single bidder column in the Awarding matrix.
 */
export function evaluateBidderCbam(input: {
  projectCountry: string;
  supplierName: string;
  manufacturerCountry?: string | null;
  steelMill?: string | null;
  flangeSource?: string | null;
  steelGrossWeightTonnes: number;
  flangeWeightTonnes: number;
  year: number;
  etsPriceEur: number;
  cbamFactorOverride?: number;
  parameters?: CbamParameterRow[];
}): BidderCbamEvaluation {
  const isProjectInEu = isEuCustomsTerritory(input.projectCountry);
  const manufacturerCountry = inferManufacturerCountry(input.supplierName, input.manufacturerCountry);
  const isManufacturerInEu = isEuCustomsTerritory(manufacturerCountry);
  const steelOriginCountry = inferSteelOriginCountry(input.steelMill);
  const flangeOriginCountry = inferFlangeOriginCountry(input.flangeSource, input.supplierName);
  const cbamFactor = input.cbamFactorOverride ?? getOfficialCbamFactor(input.year);
  const params = input.parameters && input.parameters.length > 0 ? input.parameters : DEFAULT_CBAM_PARAMETERS;

  const borderCase: CbamBorderCase = !isProjectInEu
    ? "non_eu_project"
    : !isManufacturerInEu
      ? "non_eu_mfr_tower"
      : "eu_mfr_materials";

  const steelApplies = borderCase === "eu_mfr_materials" && !isEuCustomsTerritory(steelOriginCountry);
  const flangeApplies = borderCase === "eu_mfr_materials" && !isEuCustomsTerritory(flangeOriginCountry);
  const towerApplies = borderCase === "non_eu_mfr_tower";

  const totalTowerMassTonnes = Math.max(0, input.steelGrossWeightTonnes) + Math.max(0, input.flangeWeightTonnes);

  const steel = calculateComponentCbam({
    applicable: steelApplies,
    hsCode: "7208",
    originCountry: steelOriginCountry,
    massTonnes: input.steelGrossWeightTonnes,
    year: input.year,
    etsPriceEur: input.etsPriceEur,
    cbamFactorOverride: cbamFactor,
    parameters: params,
  });

  const flange = calculateComponentCbam({
    applicable: flangeApplies,
    hsCode: "7308",
    originCountry: flangeOriginCountry,
    massTonnes: input.flangeWeightTonnes,
    year: input.year,
    etsPriceEur: input.etsPriceEur,
    cbamFactorOverride: cbamFactor,
    parameters: params,
  });

  const tower = calculateComponentCbam({
    applicable: towerApplies,
    hsCode: "73082000",
    originCountry: manufacturerCountry,
    massTonnes: totalTowerMassTonnes,
    year: input.year,
    etsPriceEur: input.etsPriceEur,
    cbamFactorOverride: cbamFactor,
    parameters: params,
  });

  const totalTco2 = Number((steel.chargeableTco2 + flange.chargeableTco2 + tower.chargeableTco2).toFixed(2));
  const totalEur = steel.costEur + flange.costEur + tower.costEur;

  return {
    borderCase,
    isProjectInEu,
    isManufacturerInEu,
    manufacturerCountry,
    steelOriginCountry,
    flangeOriginCountry,
    year: input.year,
    cbamFactor,
    etsPriceEur: input.etsPriceEur,
    steel,
    flange,
    tower,
    totalTco2,
    totalEur,
  };
}

/**
 * Extracts target import year & default period key from a project's EXW / delivery date string.
 */
export function resolveProjectCbamPeriod(
  deliveryDate: string | null | undefined,
  etsPrices: CbamEtsPriceRow[] = DEFAULT_CBAM_ETS_PRICES
): { year: number; periodKey: string; etsPriceEur: number; cbamFactor: number } {
  let year = 2026;
  let quarter = 3; // Default to latest 2026-Q3 verified customs quarter

  if (deliveryDate) {
    const yearMatch = deliveryDate.match(/\b(202[6-9]|203[0-4])\b/);
    if (yearMatch) {
      year = parseInt(yearMatch[1], 10);
    }
    const qMatch = deliveryDate.match(/Q([1-4])/i);
    if (qMatch) {
      quarter = parseInt(qMatch[1], 10);
    } else {
      const isoMatch = deliveryDate.match(/\b20\d{2}-(\d{2})-/);
      if (isoMatch) {
        const m = parseInt(isoMatch[1], 10);
        if (m >= 1 && m <= 12) quarter = Math.ceil(m / 3);
      }
    }
  }

  const preferredKey = year === 2026 ? `2026-Q${quarter}` : `${year}-FORECAST`;
  const matched =
    etsPrices.find((p) => p.periodKey === preferredKey) ||
    etsPrices.find((p) => p.year === year) ||
    etsPrices.find((p) => p.periodKey === "2026-Q3") ||
    DEFAULT_CBAM_ETS_PRICES[2];

  return {
    year,
    periodKey: matched.periodKey,
    etsPriceEur: matched.priceEurPerTco2,
    cbamFactor: getOfficialCbamFactor(year),
  };
}
