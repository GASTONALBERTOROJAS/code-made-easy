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
  cao: "CAO",
  pre_release: "Pre-Release",
  pre_approved: "Pre-Aprobado",
  approved: "Aprobado",
  sourcing_rejected: "Sourcing Rechazado",
  delivered: "Entregado",
  fo: "Firm Order",
};

export const PROJECT_STATUS_COLORS: Record<ProjectStatus, string> = {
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
