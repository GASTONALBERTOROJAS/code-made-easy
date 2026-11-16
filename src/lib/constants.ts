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
  draft: "Borrador",
  cao: "CAO",
  pre_release: "Pre-Release",
  pre_approved: "Pre-Aprobado",
  approved: "Aprobado",
  sourcing_rejected: "Sourcing Rechazado",
  delivered: "Entregado",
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

export const MOCK_NOTIFICATIONS: any[] = [];
export const MOCK_MARKET_DATA = {
  indices: [
    { name: "MEPS", value: 850, previousValue: 815, date: "2026-05-27", trend: "up" as const, changePct: 4.3 },
    { name: "LME_HRC", value: 942.65, previousValue: 940.10, date: "2026-05-27", trend: "up" as const, changePct: 0.27 },
    { name: "Mysteel", value: 3850, previousValue: 3900, date: "2026-05-27", trend: "down" as const, changePct: -1.28 },
  ],
  forex: [
    { pair: "EUR/USD", rate: 1.10, previousRate: 1.12, date: "2026-05-27", trend: "down" as const, changePct: -1.78 },
    { pair: "EUR/CNY", rate: 7.62, previousRate: 7.55, date: "2026-05-27", trend: "up" as const, changePct: 0.92 },
  ],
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


export const AVAILABLE_STEEL_GRADES = [
  "S355M",
  "S355ML",
  "S420M",
  "S460M",
  "S500M",
  "S355J2+N",
  "S355NL",
] as const;
