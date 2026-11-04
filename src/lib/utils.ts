import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const COUNTRY_MAP: Record<string, string> = {
  // Alpha-2
  CN: "China",
  DE: "Germany",
  ES: "Spain",
  IT: "Italy",
  NO: "Norway",
  IN: "India",
  TR: "Turkey",
  PL: "Poland",
  US: "United States",
  DK: "Denmark",
  KR: "South Korea",
  CZ: "Czech Republic",
  FR: "France",
  BR: "Brazil",
  UK: "United Kingdom",
  GB: "United Kingdom",
  PT: "Portugal",
  CA: "Canada",
  MX: "Mexico",
  SE: "Sweden",
  FI: "Finland",
  NL: "Netherlands",
  BE: "Belgium",
  AT: "Austria",
  AU: "Australia",
  ZA: "South Africa",

  // Alpha-3
  CHN: "China",
  DEU: "Germany",
  ESP: "Spain",
  ITA: "Italy",
  NOR: "Norway",
  IND: "India",
  TUR: "Turkey",
  POL: "Poland",
  USA: "United States",
  DNK: "Denmark",
  KOR: "South Korea",
  CZE: "Czech Republic",
  FRA: "France",
  BRA: "Brazil",
  GBR: "United Kingdom",
  PRT: "Portugal",
  CAN: "Canada",
  MEX: "Mexico",
  SWE: "Sweden",
  FIN: "Finland",
  NLD: "Netherlands",
  BEL: "Belgium",
  AUT: "Austria",
  AUS: "Australia",
  ZAF: "South Africa",

  // Regions / Common
  APAC: "Asia-Pacific",
  EMEA: "EMEA",
  LATAM: "Latin America",
  EU: "Europe",
  NA: "North America",
};

export function normalizeCountryOrSite(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw.trim();
  const upper = s.toUpperCase();
  if (COUNTRY_MAP[upper]) {
    return COUNTRY_MAP[upper];
  }
  s = s.replace(/\[([A-Z]{2,3})\]/g, (_, code) => {
    return COUNTRY_MAP[code] ? `[${COUNTRY_MAP[code]}]` : `[${code}]`;
  });
  s = s.replace(/\bTR\b/g, "Turkey");
  s = s.replace(/\bCN\b/g, "China");
  return s;
}

/**
 * Normalizes logistics destination names and compounds.
 * e.g. "DEU/DNK" -> "Germany y Denmark"
 *      "ESP/PRT" -> "Spain y Portugal"
 *      "Germany / Denmark (DEU/DNK)" -> "Germany y Denmark"
 *      "Turkey (TUR)" -> "Turkey"
 *      "TUR" -> "Turkey"
 *      "APAC" -> "Asia-Pacific"
 */
export function normalizeDestinationName(raw: string | null | undefined): string {
  if (!raw) return "";
  let s = raw.trim();

  // Strip trailing uppercase acronym parentheses like "(DEU/DNK)", "(ESP/PRT)", "(TUR)", "(CA)"
  s = s.replace(/\s*\([A-Z0-9/ -]{2,10}\)\s*$/, "").trim();

  // If already directly mapped (e.g. "DEU", "ESP", "TUR", "APAC")
  if (COUNTRY_MAP[s.toUpperCase()]) {
    return COUNTRY_MAP[s.toUpperCase()];
  }

  // Check if string contains compound separators (/, &, y, and, comma)
  const tokens = s.split(/\s*[/,&]\s*|\s+y\s+|\s+and\s+/i)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  if (tokens.length <= 1) {
    const single = tokens[0] || s;
    return COUNTRY_MAP[single.toUpperCase()] || single;
  }

  // Map each token to normalized country name if available
  const mapped = tokens.map((token) => COUNTRY_MAP[token.toUpperCase()] || token);

  // Combine compounds nicely: 2 elements -> "A y B", 3+ -> "A, B y C"
  if (mapped.length === 2) {
    return `${mapped[0]} y ${mapped[1]}`;
  }
  return `${mapped.slice(0, -1).join(", ")} y ${mapped[mapped.length - 1]}`;
}
