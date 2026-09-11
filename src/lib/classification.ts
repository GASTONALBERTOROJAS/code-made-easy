/**
 * classification.ts
 * -----------------
 * Centralized Domestic / Export classification utility.
 *
 * Business Rule (as specified by stakeholders):
 *   The classification is determined EXCLUSIVELY by:
 *     1. Tower Manufacturing Country (Tower Factory Country)
 *     2. Final Project Installation Country
 *
 *   IF Installation Country === Tower Factory Country → DOMESTIC
 *   IF Installation Country !== Tower Factory Country → EXPORT
 *
 *   The flange supplier country, flange origin, or sourcing location
 *   MUST NOT influence this classification under any circumstances.
 *
 * Examples:
 *   Tower Factory = Turkey, Installation = Turkey  → "Turkey Domestic"
 *   Tower Factory = Turkey, Installation = Germany → "Turkey Export"
 *   Tower Factory = Spain,  Installation = Spain   → "Spain Domestic"
 *   Tower Factory = Spain,  Installation = France  → "Spain Export"
 */

// ----------------------------------------------------------------
// Country name lookup
// ----------------------------------------------------------------
const ISO2_TO_NAME: Record<string, string> = {
  TR: "Turkey", DE: "Germany", ES: "Spain", FR: "France", DK: "Denmark",
  SE: "Sweden", PL: "Poland", IT: "Italy", PT: "Portugal", UK: "United Kingdom",
  NL: "Netherlands", BE: "Belgium", CH: "Switzerland", AT: "Austria",
  FI: "Finland", NO: "Norway", IE: "Ireland", GR: "Greece", CZ: "Czech Republic",
  RO: "Romania", HU: "Hungary", CN: "China", IN: "India", KR: "South Korea",
  JP: "Japan", VN: "Vietnam", TH: "Thailand", MY: "Malaysia", ID: "Indonesia",
  PH: "Philippines", TW: "Taiwan", SG: "Singapore", BR: "Brazil", AR: "Argentina",
  CL: "Chile", MX: "Mexico", CO: "Colombia", PE: "Peru", EC: "Ecuador",
  UY: "Uruguay", PY: "Paraguay", US: "United States", CA: "Canada",
  ZA: "South Africa", MA: "Morocco", EG: "Egypt", SA: "Saudi Arabia",
  AE: "United Arab Emirates", QA: "Qatar", IL: "Israel", NG: "Nigeria", KE: "Kenya",
};

const NAME_TO_ISO2: Record<string, string> = Object.fromEntries(
  Object.entries(ISO2_TO_NAME).map(([iso2, name]) => [name.toLowerCase(), iso2])
);

// Additional aliases commonly found in Master Schedule data
const ALIASES: Record<string, string> = {
  "czechia": "CZ",
  "usa": "US",
  "korea": "KR",
  "south korea": "KR",
  "uae": "AE",
  "uk": "UK",
  "united kingdom": "UK",
};

/**
 * Resolve a raw country string (ISO2 or full name) to a normalised ISO2 + display name.
 */
export function normalizeCountry(countryRaw?: string | null): { iso2: string; name: string } {
  if (!countryRaw || countryRaw.trim() === "" || countryRaw === "-") {
    return { iso2: "", name: "" };
  }

  const trimmed = countryRaw.trim();

  // Already ISO2 (2-letter code)
  if (trimmed.length === 2) {
    const iso2 = trimmed.toUpperCase();
    return { iso2, name: ISO2_TO_NAME[iso2] || iso2 };
  }

  const lowerTrimmed = trimmed.toLowerCase();

  // Try aliases first
  const aliasIso2 = ALIASES[lowerTrimmed];
  if (aliasIso2) {
    return { iso2: aliasIso2, name: ISO2_TO_NAME[aliasIso2] || trimmed };
  }

  // Try full-name lookup
  const iso2FromName = NAME_TO_ISO2[lowerTrimmed];
  if (iso2FromName) {
    return { iso2: iso2FromName, name: ISO2_TO_NAME[iso2FromName] || trimmed };
  }

  // Fallback: return the raw string
  return { iso2: trimmed.toUpperCase(), name: trimmed };
}

// ----------------------------------------------------------------
// Result type
// ----------------------------------------------------------------
export type DomesticExportClassification = {
  /** True when installation country === tower factory country */
  isDomestic: boolean;
  /** "domestic" | "export" — mirrors FlangeRuleCondition.marketType */
  marketType: "domestic" | "export";
  /** Human-readable label, e.g. "Turkey Domestic" or "Turkey Export" */
  classification: string;
  /** Display name of the tower factory country, e.g. "Turkey" */
  towerFactoryCountry: string;
  /** ISO2 of the tower factory country, e.g. "TR" */
  towerFactoryCountryISO2: string;
  /** Display name of the project installation country, e.g. "Germany" */
  projectInstallationCountry: string;
  /** ISO2 of the project installation country, e.g. "DE" */
  projectInstallationCountryISO2: string;
};

/**
 * Core classification function.
 *
 * @param projectInstallationCountryRaw  Raw country from Master Schedule "Country" column
 * @param towerFactoryCountryRaw        Raw country from "Tower_Manufacturer_Country" column
 */
export function calculateDomesticExportClassification(
  projectInstallationCountryRaw?: string | null,
  towerFactoryCountryRaw?: string | null
): DomesticExportClassification {
  const installationCountry = normalizeCountry(projectInstallationCountryRaw);
  const factoryCountry = normalizeCountry(towerFactoryCountryRaw);

  if (!factoryCountry.iso2) {
    return {
      isDomestic: false,
      marketType: "export",
      classification: "Unknown",
      towerFactoryCountry: "",
      towerFactoryCountryISO2: "",
      projectInstallationCountry: installationCountry.name || projectInstallationCountryRaw || "",
      projectInstallationCountryISO2: installationCountry.iso2 || "",
    };
  }

  const isDomestic =
    !!installationCountry.iso2 && installationCountry.iso2 === factoryCountry.iso2;
  const marketType: "domestic" | "export" = isDomestic ? "domestic" : "export";
  const label = isDomestic ? "Domestic" : "Export";
  const classification = `${factoryCountry.name} ${label}`;

  return {
    isDomestic,
    marketType,
    classification,
    towerFactoryCountry: factoryCountry.name,
    towerFactoryCountryISO2: factoryCountry.iso2,
    projectInstallationCountry: installationCountry.name || projectInstallationCountryRaw || "",
    projectInstallationCountryISO2: installationCountry.iso2 || "",
  };
}
