// ============================================================
// REGIONS & COUNTRIES
// ============================================================
export const REGIONS: Record<string, string[]> = {
  Europe: ["DE", "ES", "FR", "DK", "SE", "PL", "IT", "PT", "UK", "NL", "BE", "CH", "AT", "FI", "NO", "IE", "GR", "CZ", "RO", "HU"],
  Turkey: ["TR"],
  Asia: ["CN", "IN", "KR", "JP", "VN", "TH", "MY", "ID", "PH", "TW", "SG"],
  LATAM: ["BR", "AR", "CL", "MX", "CO", "PE", "EC", "UY", "PY"],
  US: ["US"],
  Canada: ["CA"],
  MEA: ["ZA", "MA", "EG", "SA", "AE", "QA", "IL", "NG", "KE"],
};

export const COUNTRY_NAMES: Record<string, string> = {
  // Europe
  DE: "Germany", ES: "Spain", FR: "France", DK: "Denmark", SE: "Sweden",
  PL: "Poland", IT: "Italy", PT: "Portugal", UK: "United Kingdom", NL: "Netherlands",
  TR: "Turkey", BE: "Belgium", CH: "Switzerland", AT: "Austria", FI: "Finland", 
  NO: "Norway", IE: "Ireland", GR: "Greece", CZ: "Czech Republic", RO: "Romania", HU: "Hungary",
  // Asia
  CN: "China", IN: "India", KR: "South Korea", JP: "Japan", VN: "Vietnam",
  TH: "Thailand", MY: "Malaysia", ID: "Indonesia", PH: "Philippines", TW: "Taiwan", SG: "Singapore",
  // LATAM
  BR: "Brazil", AR: "Argentina", CL: "Chile", MX: "Mexico", CO: "Colombia",
  PE: "Peru", EC: "Ecuador", UY: "Uruguay", PY: "Paraguay",
  // North America
  US: "United States", CA: "Canada",
  // MEA
  ZA: "South Africa", MA: "Morocco", EG: "Egypt", SA: "Saudi Arabia", 
  AE: "United Arab Emirates", QA: "Qatar", IL: "Israel", NG: "Nigeria", KE: "Kenya",
};

// ============================================================
// STATUS LABELS
// ============================================================
import type { ProjectStatus } from "./types";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "Draft",
  cao: "CAO",
  pre_release: "Pre-Release",
  pre_approved: "Pre-Approved",
  approved: "Approved",
  sourcing_rejected: "Sourcing Rejected",
  delivered: "Delivered",
  fo: "Firm Order",
};

export const PROJECT_STATUS_COLORS: Record<ProjectStatus, string> = {
  draft: "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300",
  cao: "bg-info/10 text-info border-info/30",
  pre_release: "bg-warning/10 text-warning border-warning/30",
  pre_approved: "bg-primary/10 text-primary border-primary/30",
  approved: "bg-success/10 text-success border-success/30",
  sourcing_rejected: "bg-danger/10 text-danger border-danger/30",
  delivered: "bg-muted text-muted-foreground border-border",
  fo: "bg-blue-600/10 text-blue-600 border-blue-600/30",
};

// ============================================================
// INCOTERMS CLASSIFICATION
// ============================================================
export const INCOTERMS = ["EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP", "FAS", "FOB", "CFR", "CIF"] as const;
export const INCOTERMS_WITH_FREIGHT = ["DAP", "DDP", "DPU", "CPT", "CIP", "CFR", "CIF"];
export const incotermIncludesFreight = (incoterm?: string): boolean => {
  if (!incoterm) return false;
  return INCOTERMS_WITH_FREIGHT.includes(incoterm.trim().toUpperCase());
};

export const isManufacturerInRegion = (m: any, regionName?: string): boolean => {
  if (!regionName || !m) return false;
  const mReg = (m.region || "").trim().toLowerCase();
  const mCountry = (m.country || "").trim().toLowerCase();
  const rReg = regionName.trim().toLowerCase();

  if (rReg === "global") return true;

  // Turkey is strictly its own region - never include in Europe
  if (rReg === "turkey" || rReg === "tur") {
    return mReg === "turkey" || mReg === "tur" || mCountry === "turkey" || mCountry === "tr";
  }

  // If region is Europe, Turkey is explicitly excluded
  if (rReg === "europe") {
    if (mReg === "turkey" || mReg === "tur" || mCountry === "turkey" || mCountry === "tr") {
      return false;
    }
    return mReg === "europe" || (REGIONS.Europe || []).map(c => COUNTRY_NAMES[c]?.toLowerCase()).includes(mCountry);
  }

  if (mReg === rReg) return true;
  if (rReg === "asia" && (mReg === "china" || mReg === "india" || mReg === "apac")) return true;

  return false;
};

// ============================================================
// OFFICIAL CONVERSION ITEMS & PROCESS CATEGORIES
// ============================================================
export const BASE_CONVERSION_ITEMS = [
  "Material - Oil Platform",
  "Material - Heavy Boiling Area",
  "Material - Painting Area",
  "Material - Painting System",
  "Material - Welding Parts",
  "Labour - Cutting, Bevelling & Rolling",
  "Labour - Longitudinal welding",
  "Labour - Fit up and Circular Welding",
  "Labour - Internals Welding - Bushings and NC100/NC112 treatment",
  "Labour - Blasting and TSM",
  "Labour - Painting",
  "Labour - Mounting the tower interiors",
  "Labour - Final inspection",
  "Mark-up, Profit, Overheads",
  "OTHERS",
] as const;

export type BaseConversionItemName = typeof BASE_CONVERSION_ITEMS[number];

export const CONVERSION_CATEGORIES = [
  {
    category: "Workshop Materials",
    description: "Workshop materials & consumables",
    items: [
      "Material - Oil Platform",
      "Material - Heavy Boiling Area",
      "Material - Painting Area",
      "Material - Painting System",
      "Material - Welding Parts",
    ],
  },
  {
    category: "Cutting, Bevelling & Welding",
    description: "Cutting, bevelling, forming & welding",
    items: [
      "Labour - Cutting, Bevelling & Rolling",
      "Labour - Longitudinal welding",
      "Labour - Fit up and Circular Welding",
      "Labour - Internals Welding - Bushings and NC100/NC112 treatment",
    ],
  },
  {
    category: "Surface Treatment, Assembly & QC",
    description: "Surface treatment, assembly & quality control",
    items: [
      "Labour - Blasting and TSM",
      "Labour - Painting",
      "Labour - Mounting the tower interiors",
      "Labour - Final inspection",
    ],
  },
  {
    category: "Overheads & Margin",
    description: "General overheads, mark-up & commercial margin",
    items: [
      "Mark-up, Profit, Overheads",
      "OTHERS",
    ],
  },
] as const;

export interface ConversionItemCostRow {
  id: string;
  name: string;
  cost: number;
  comments?: string | null;
}

/**
 * Ensures an RFQ's conversion items list includes `"Material - Painting System"`
 * and `"Material - Welding Parts"` immediately after `"Material - Painting Area"`
 * without discarding existing costs, order, or custom supplier items.
 */
export function ensureCanonicalConversionItems<T extends ConversionItemCostRow>(
  items: ReadonlyArray<T>,
  rfqKey = "rfq"
): Array<T | ConversionItemCostRow> {
  if (!items || items.length === 0) return [];
  const result: Array<T | ConversionItemCostRow> = [...items];

  const ensureAfter = (targetName: string, afterName: string, slug: string) => {
    const exists = result.some(
      (item) => item.name.trim().toLowerCase() === targetName.toLowerCase()
    );
    if (exists) return;
    const afterIdx = result.findIndex(
      (item) => item.name.trim().toLowerCase() === afterName.toLowerCase()
    );
    const entry: ConversionItemCostRow = {
      id: `${rfqKey}-${slug}`,
      name: targetName,
      cost: 0,
    };
    if (afterIdx >= 0) {
      result.splice(afterIdx + 1, 0, entry);
    } else {
      result.push(entry);
    }
  };

  ensureAfter("Material - Painting System", "Material - Painting Area", "material-painting-system");
  ensureAfter("Material - Welding Parts", "Material - Painting System", "material-welding-parts");
  return result;
}


export const AVAILABLE_STEEL_GRADES = [
  "S355M",
  "S355ML",
  "S420M",
  "S460M",
  "S500M",
  "S355J2+N",
  "S355NL",
] as const;
