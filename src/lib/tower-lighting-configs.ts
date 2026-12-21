import { normalizeIncotermCode } from "./internals-country-matrix";

export type TowerLightingVolumeTier = "lt5" | "gte5" | "gte10";

export interface TowerLightingDestinationPrice {
  priceEur: number;
  incoterm: string;
  leadTimeDays: number | null;
  currency?: string;
  originalPrice?: number | null;
  surchargePct?: number | null;
}

export interface TowerLightingPriceConfig {
  exwEur: number | null;
  tiers: {
    lt5: Record<string, TowerLightingDestinationPrice>;
    gte5: Record<string, TowerLightingDestinationPrice>;
    gte10?: Record<string, TowerLightingDestinationPrice>;
  };
}

export interface TowerLightingDestinationDef {
  key: string;
  label: string;
  shortLabel: string;
  country: string;
  countryAliases: readonly string[];
  towerManufacturers: readonly string[];
  incoterm: "EXW" | "FCA" | "DAP";
  defaultLeadTimeDays: number;
  excelColumnHeader: string;
}

export const NANHUA_FX_EUR_CNY = 7.87;
export const NANHUA_FX_USD_CNY = 6.8;

export function convertNanhuaUsdToEur(usdAmount: number): number {
  return Number(((usdAmount * NANHUA_FX_USD_CNY) / NANHUA_FX_EUR_CNY).toFixed(2));
}

export const NANHUA_EXW_DESTINATION_KEY = "exw";

export const NANHUA_LIGHTING_DESTINATIONS: readonly TowerLightingDestinationDef[] = [
  {
    key: "fca_shanghai",
    label: "FCA Shanghai",
    shortLabel: "FCA Shanghai",
    country: "China",
    countryAliases: ["china", "cn", "shanghai"],
    towerManufacturers: [],
    incoterm: "FCA",
    defaultLeadTimeDays: 50,
    excelColumnHeader: "FCA Shanghai (EUR)",
  },
  {
    key: "cn_penglai_dajin",
    label: "China — Penglai (Dajin)",
    shortLabel: "CN Penglai (Dajin)",
    country: "China",
    countryAliases: ["china", "cn"],
    towerManufacturers: ["dajin", "penglai"],
    incoterm: "DAP",
    defaultLeadTimeDays: 50,
    excelColumnHeader: "DAP China Penglai — Dajin (EUR)",
  },
  {
    key: "cn_lianyungang_cswind",
    label: "China — Lianyungang (CSWind China)",
    shortLabel: "CN Lianyungang (CSWind)",
    country: "China",
    countryAliases: ["china", "cn"],
    towerManufacturers: ["cswind china", "cs wind china", "cs wind cn", "lianyungang"],
    incoterm: "DAP",
    defaultLeadTimeDays: 50,
    excelColumnHeader: "DAP China Lianyungang — CSWind CN (EUR)",
  },
  {
    key: "cn_shanghai_tsp",
    label: "China — Shanghai (TSP)",
    shortLabel: "CN Shanghai (TSP)",
    country: "China",
    countryAliases: ["china", "cn"],
    towerManufacturers: ["tsp", "titan", "shanghai"],
    incoterm: "DAP",
    defaultLeadTimeDays: 50,
    excelColumnHeader: "DAP China Shanghai — TSP (EUR)",
  },
  {
    key: "tr_istanbul_cimtas_cswind",
    label: "Turkey — Istanbul (Cimtas / CSWind TR / Ates)",
    shortLabel: "TR Istanbul (Cimtas/CSWind/Ates)",
    country: "Turkey",
    countryAliases: ["turkey", "türkiye", "turkiye", "tr"],
    towerManufacturers: [
      "cimtas",
      "çimtaş",
      "gemlik",
      "cswind tr",
      "cs wind tr",
      "cswind turkey",
      "cs wind turkey",
      "ates",
      "ateş",
      "istanbul",
    ],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Turkey Istanbul — Cimtas/CSWind TR/Ates (EUR)",
  },
  {
    key: "tr_bandirma_gesbey_ates",
    label: "Turkey — Bandirma (Gesbey)",
    shortLabel: "TR Bandirma (Gesbey)",
    country: "Turkey",
    countryAliases: ["turkey", "türkiye", "turkiye", "tr"],
    towerManufacturers: ["gesbey", "bandirma", "bandırma"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Turkey Bandirma — Gesbey (EUR)",
  },
  {
    key: "vn_cswind",
    label: "Vietnam — CSWind Vietnam",
    shortLabel: "VN (CSWind VT)",
    country: "Vietnam",
    countryAliases: ["vietnam", "vn"],
    towerManufacturers: ["cswind vietnam", "cs wind vietnam", "cswind vt", "cs wind vt"],
    incoterm: "DAP",
    defaultLeadTimeDays: 112,
    excelColumnHeader: "DAP Vietnam — CSWind VT (EUR)",
  },
  {
    key: "kr_dongkuk_winp",
    label: "South Korea — Dongkuk / Win&P",
    shortLabel: "KR (Dongkuk/Win&P)",
    country: "South Korea",
    countryAliases: ["south korea", "korea", "kr"],
    towerManufacturers: ["dongkuk", "win&p", "winp", "win & p"],
    incoterm: "DAP",
    defaultLeadTimeDays: 112,
    excelColumnHeader: "DAP South Korea — Dongkuk/Win&P (EUR)",
  },
  {
    key: "id_kenertec",
    label: "Indonesia — Kenertec",
    shortLabel: "ID (Kenertec)",
    country: "Indonesia",
    countryAliases: ["indonesia", "id"],
    towerManufacturers: ["kenertec"],
    incoterm: "DAP",
    defaultLeadTimeDays: 80,
    excelColumnHeader: "DAP Indonesia — Kenertec (EUR)",
  },
  {
    key: "pt_cswind",
    label: "Portugal — CSWind PT",
    shortLabel: "PT (CSWind PT)",
    country: "Portugal",
    countryAliases: ["portugal", "pt"],
    towerManufacturers: ["cswind pt", "cs wind pt", "cswind portugal", "cs wind portugal", "asm"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Portugal — CSWind PT (EUR)",
  },
  {
    key: "es_eiffage",
    label: "Spain — Eiffage / Spanish TMs",
    shortLabel: "ES (Eiffage / Spanish TMs)",
    country: "Spain",
    countryAliases: ["spain", "españa", "es"],
    towerManufacturers: ["eiffage", "haizea", "windar", "gri", "daniel alonso"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Spain — Eiffage / Spanish TMs (EUR)",
  },
  {
    key: "gr_emek",
    label: "Greece — Emek",
    shortLabel: "GR (Emek)",
    country: "Greece",
    countryAliases: ["greece", "gr"],
    towerManufacturers: ["emek"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Greece — Emek (EUR)",
  },
  {
    key: "de_kgw_siag",
    label: "Germany — KGW / SIAG",
    shortLabel: "DE (KGW/SIAG)",
    country: "Germany",
    countryAliases: ["germany", "deutschland", "de"],
    towerManufacturers: ["kgw", "siag", "ambau"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Germany — KGW/SIAG (EUR)",
  },
  {
    key: "dk_welcon",
    label: "Denmark — Welcon",
    shortLabel: "DK (Welcon)",
    country: "Denmark",
    countryAliases: ["denmark", "dk"],
    towerManufacturers: ["welcon"],
    incoterm: "DAP",
    defaultLeadTimeDays: 140,
    excelColumnHeader: "DAP Denmark — Welcon (EUR)",
  },
  {
    key: "pl_baltic",
    label: "Poland — Baltic",
    shortLabel: "PL (Baltic)",
    country: "Poland",
    countryAliases: ["poland", "pl"],
    towerManufacturers: ["baltic", "gsg", "windar poland"],
    incoterm: "DAP",
    defaultLeadTimeDays: 110,
    excelColumnHeader: "DAP Poland — Baltic (EUR)",
  },
  {
    key: "it_pugliese",
    label: "Italy — Pugliese",
    shortLabel: "IT (Pugliese)",
    country: "Italy",
    countryAliases: ["italy", "italia", "it"],
    towerManufacturers: ["pugliese"],
    incoterm: "DAP",
    defaultLeadTimeDays: 120,
    excelColumnHeader: "DAP Italy — Pugliese (EUR)",
  },
  {
    key: "us_kenertec",
    label: "United States — USA TMs (Arcosa / CSWind US / Marmen)",
    shortLabel: "US (Arcosa/CSWind US/Marmen)",
    country: "United States",
    countryAliases: ["united states", "usa", "us"],
    towerManufacturers: [
      "arcosa",
      "arcossa",
      "cswind us",
      "cs wind us",
      "marmen",
      "broadwind",
      "kenertec",
    ],
    incoterm: "DAP",
    defaultLeadTimeDays: 120,
    excelColumnHeader: "DAP USA — Arcosa/CSWind US/Marmen (EUR)",
  },
  {
    key: "mx_windar",
    label: "Mexico — Windar",
    shortLabel: "MX (Windar)",
    country: "Mexico",
    countryAliases: ["mexico", "méxico", "mx"],
    towerManufacturers: ["windar", "speco"],
    incoterm: "DAP",
    defaultLeadTimeDays: 120,
    excelColumnHeader: "DAP Mexico — Windar (EUR)",
  },
] as const;

export const NANHUA_DESTINATION_BY_KEY: Record<string, TowerLightingDestinationDef> =
  Object.fromEntries(NANHUA_LIGHTING_DESTINATIONS.map((d) => [d.key, d]));

export type TowerLightingIncotermMode = "DAP" | "EXW" | "FCA";

export interface TowerLightingCountryGroup {
  country: string;
  routes: ReadonlyArray<{
    key: string;
    hubLabel: string;
    leadTimeDays: number;
  }>;
}

const HUB_LABEL_BY_KEY: Record<string, string> = {
  cn_penglai_dajin: "Penglai (Dajin)",
  cn_lianyungang_cswind: "Lianyungang (CSWind CN)",
  cn_shanghai_tsp: "Shanghai (TSP)",
  tr_istanbul_cimtas_cswind: "Istanbul (Cimtas / CSWind TR / Ates)",
  tr_bandirma_gesbey_ates: "Bandirma (Gesbey)",
};

export const TOWER_LIGHTING_COUNTRY_GROUPS: readonly TowerLightingCountryGroup[] = (() => {
  const byCountry = new Map<string, Array<{ key: string; hubLabel: string; leadTimeDays: number }>>();
  const orderedCountries = [
    "Germany",
    "Spain",
    "Portugal",
    "Denmark",
    "Poland",
    "Italy",
    "Greece",
    "Turkey",
    "China",
    "Vietnam",
    "South Korea",
    "Indonesia",
    "United States",
    "Mexico",
  ];
  for (const c of orderedCountries) byCountry.set(c, []);

  for (const dest of NANHUA_LIGHTING_DESTINATIONS) {
    if (dest.incoterm !== "DAP") continue;
    const list = byCountry.get(dest.country) ?? [];
    list.push({
      key: dest.key,
      hubLabel: HUB_LABEL_BY_KEY[dest.key] || dest.shortLabel,
      leadTimeDays: dest.defaultLeadTimeDays,
    });
    byCountry.set(dest.country, list);
  }

  return Array.from(byCountry.entries())
    .filter(([, routes]) => routes.length > 0)
    .map(([country, routes]) => ({ country, routes }));
})();

export function resolveLightingDestinationKeyFromFilter(
  incotermMode: TowerLightingIncotermMode,
  country: string,
  hubKey: string | null,
): string {
  if (incotermMode === "EXW") return NANHUA_EXW_DESTINATION_KEY;
  if (incotermMode === "FCA") return "fca_shanghai";
  const group =
    TOWER_LIGHTING_COUNTRY_GROUPS.find((g) => g.country === country) ??
    TOWER_LIGHTING_COUNTRY_GROUPS[0];
  if (!group) return "de_kgw_siag";
  if (hubKey && group.routes.some((r) => r.key === hubKey)) {
    return hubKey;
  }
  return group.routes[0].key;
}

export function isTowerLightingCategory(category: string | null | undefined): boolean {
  const norm = (category || "").trim().toLowerCase();
  return norm === "tower lighting" || norm === "lighting" || norm.includes("tower lighting");
}

export function isNanhuaSupplier(supplierName: string | null | undefined): boolean {
  return (supplierName || "").trim().toLowerCase().includes("nanhua");
}

export function isWielandSupplier(supplierName: string | null | undefined): boolean {
  return (supplierName || "").trim().toLowerCase().includes("wieland");
}

export function isWeidmullerSupplier(supplierName: string | null | undefined): boolean {
  const norm = (supplierName || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
  return norm.includes("weidmuller") || norm.includes("weidmueller");
}

export function resolveLightingVolumeTier(towerQty: number | null | undefined): TowerLightingVolumeTier {
  if (typeof towerQty === "number" && Number.isFinite(towerQty)) {
    if (towerQty >= 10) return "gte10";
    if (towerQty >= 5) return "gte5";
  }
  return "lt5";
}

function normalizeMatchText(raw: string | null | undefined): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9&]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveNanhuaDestinationKey(params: {
  tmName?: string | null;
  tmCountry?: string | null;
}): string | null {
  const tmNorm = normalizeMatchText(params.tmName);
  const countryNorm = normalizeMatchText(params.tmCountry);
  const combined = `${tmNorm} ${countryNorm}`.trim();
  if (!combined) return null;

  const dapDestinations = NANHUA_LIGHTING_DESTINATIONS.filter((d) => d.incoterm === "DAP");

  const countryMatches = (dest: TowerLightingDestinationDef, text: string): boolean => {
    if (!text) return false;
    const tokens = text.split(" ");
    return dest.countryAliases.some((alias) => {
      const a = normalizeMatchText(alias);
      if (a.length <= 2) return tokens.includes(a);
      return text.includes(a);
    });
  };

  const tmMatches = (dest: TowerLightingDestinationDef, text: string): boolean => {
    if (!text) return false;
    return dest.towerManufacturers.some((tm) => {
      const t = normalizeMatchText(tm);
      return t.length > 0 && text.includes(t);
    });
  };

  // Pass 1: Both Tower Manufacturer and Country match (critical for multi-country TMs like Kenertec ID/US, CSWind CN/TR/VN/PT, Windar ES/MX)
  for (const dest of dapDestinations) {
    if (tmMatches(dest, combined) && countryMatches(dest, combined)) {
      return dest.key;
    }
  }

  // Pass 2: Specific TM match when unambiguous (e.g. Dajin, Gesbey, Cimtas, Welcon, Eiffage, Emek, Pugliese, Baltic, Dongkuk, KGW, SIAG)
  const tmCandidates = dapDestinations.filter((dest) => tmMatches(dest, tmNorm || combined));
  if (tmCandidates.length === 1) {
    return tmCandidates[0].key;
  }

  // Pass 3: Single-destination country fallback (only when a country has exactly one DAP destination)
  const countryCandidates = dapDestinations.filter((dest) =>
    countryMatches(dest, countryNorm || combined),
  );
  if (countryCandidates.length === 1) {
    return countryCandidates[0].key;
  }

  return null;
}

export interface TowerLightingPriceResolution {
  available: boolean;
  priceEur: number | null;
  incoterm: string | null;
  leadTimeDays: number | null;
  surchargePct: number | null;
  volumeTier: TowerLightingVolumeTier;
  destinationKey: string | null;
  destinationLabel: string | null;
  missingReason?: string;
}

function getTierMapForVolume(
  config: TowerLightingPriceConfig,
  tier: TowerLightingVolumeTier,
): Record<string, TowerLightingDestinationPrice> {
  if (tier === "gte10") {
    return config.tiers?.gte10 && Object.keys(config.tiers.gte10).length > 0
      ? config.tiers.gte10
      : config.tiers?.gte5 || {};
  }
  return config.tiers?.[tier] || {};
}

function formatTierLabel(tier: TowerLightingVolumeTier): string {
  if (tier === "lt5") return "1-4 sets";
  if (tier === "gte10") return ">= 10 sets";
  return "5-9 sets";
}

export function computeTowerLightingConfiguredPrice(
  config: TowerLightingPriceConfig | null | undefined,
  options: {
    towerQty?: number | null;
    volumeTier?: TowerLightingVolumeTier | null;
    destinationKey?: string | null;
    tmName?: string | null;
    tmCountry?: string | null;
    preferredIncoterm?: "DAP" | "EXW" | "FCA" | null;
  } = {},
): TowerLightingPriceResolution {
  const tier: TowerLightingVolumeTier =
    options.volumeTier ?? resolveLightingVolumeTier(options.towerQty);

  if (!config) {
    return {
      available: false,
      priceEur: null,
      incoterm: null,
      leadTimeDays: null,
      surchargePct: null,
      volumeTier: tier,
      destinationKey: null,
      destinationLabel: null,
      missingReason: "No Tower Lighting prices configured for this tower.",
    };
  }

  const explicitKey = (options.destinationKey || "").trim().toLowerCase();

  // Explicit EXW mode (flat price across all volume tiers)
  if (explicitKey === NANHUA_EXW_DESTINATION_KEY || options.preferredIncoterm === "EXW") {
    if (typeof config.exwEur === "number" && Number.isFinite(config.exwEur) && config.exwEur > 0) {
      const fcaLt = config.tiers?.lt5?.["fca_shanghai"]?.leadTimeDays ?? null;
      return {
        available: true,
        priceEur: Number(config.exwEur.toFixed(2)),
        incoterm: "EXW",
        leadTimeDays: fcaLt,
        surchargePct: 0,
        volumeTier: tier,
        destinationKey: NANHUA_EXW_DESTINATION_KEY,
        destinationLabel: "EXW (Base Material)",
      };
    }
    return {
      available: false,
      priceEur: null,
      incoterm: "EXW",
      leadTimeDays: null,
      surchargePct: null,
      volumeTier: tier,
      destinationKey: NANHUA_EXW_DESTINATION_KEY,
      destinationLabel: "EXW (Base Material)",
      missingReason: "EXW price not available for this tower.",
    };
  }

  const tierMap = getTierMapForVolume(config, tier);

  // Explicit FCA Shanghai mode
  if (explicitKey === "fca_shanghai" || options.preferredIncoterm === "FCA") {
    const entry = tierMap["fca_shanghai"];
    if (entry && Number.isFinite(entry.priceEur) && entry.priceEur > 0) {
      return {
        available: true,
        priceEur: Number(entry.priceEur.toFixed(2)),
        incoterm: normalizeIncotermCode(entry.incoterm) || "FCA",
        leadTimeDays: entry.leadTimeDays ?? null,
        surchargePct: entry.surchargePct ?? null,
        volumeTier: tier,
        destinationKey: "fca_shanghai",
        destinationLabel: NANHUA_DESTINATION_BY_KEY["fca_shanghai"]?.label || "FCA Shanghai",
      };
    }
    return {
      available: false,
      priceEur: null,
      incoterm: "FCA",
      leadTimeDays: null,
      surchargePct: null,
      volumeTier: tier,
      destinationKey: "fca_shanghai",
      destinationLabel: "FCA Shanghai",
      missingReason: `FCA Shanghai price not available for tier ${formatTierLabel(tier)}.`,
    };
  }

  // Destination key (explicit or resolved from TM / country)
  const resolvedKey =
    explicitKey && explicitKey !== "all"
      ? explicitKey
      : resolveNanhuaDestinationKey({ tmName: options.tmName, tmCountry: options.tmCountry });

  if (!resolvedKey) {
    return {
      available: false,
      priceEur: null,
      incoterm: null,
      leadTimeDays: null,
      surchargePct: null,
      volumeTier: tier,
      destinationKey: null,
      destinationLabel: null,
      missingReason: "Tower Manufacturer / destination could not be matched to a DAP route.",
    };
  }

  const entry = tierMap[resolvedKey];
  const destMeta = NANHUA_DESTINATION_BY_KEY[resolvedKey];
  if (!entry || !Number.isFinite(entry.priceEur) || entry.priceEur <= 0) {
    return {
      available: false,
      priceEur: null,
      incoterm: destMeta?.incoterm ?? "DAP",
      leadTimeDays: null,
      surchargePct: null,
      volumeTier: tier,
      destinationKey: resolvedKey,
      destinationLabel: destMeta?.label ?? resolvedKey,
      missingReason: `No price available for ${destMeta?.label ?? resolvedKey} (${formatTierLabel(tier)}).`,
    };
  }

  return {
    available: true,
    priceEur: Number(entry.priceEur.toFixed(2)),
    incoterm: normalizeIncotermCode(entry.incoterm) || destMeta?.incoterm || "DAP",
    leadTimeDays: entry.leadTimeDays ?? null,
    surchargePct: entry.surchargePct ?? null,
    volumeTier: tier,
    destinationKey: resolvedKey,
    destinationLabel: destMeta?.label ?? resolvedKey,
  };
}

/**
 * Expands Nanhua tower model notation into normalized short tower codes.
 * Handles:
 * - Stray spaces: "TS 133-00" -> ["TS133-00"]
 * - Missing "-00" revision: "TS100" -> ["TS100-00"]
 * - Comma-grouped revisions: "TS105-00,01,02" -> ["TS105-00", "TS105-01", "TS105-02"]
 */
export function expandNanhuaTowerTokens(rawTowerCode: string): string[] {
  const cleaned = (rawTowerCode || "")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return [];

  // e.g. TS105-00,01,02 or TS125-01,02 or TS155-00,02
  const commaMatch = cleaned.match(/^([A-Z]+\d+[A-Z]?)-(\d{2}(?:,\d{2})+)$/);
  if (commaMatch) {
    const prefix = commaMatch[1];
    const revisions = commaMatch[2].split(",");
    return revisions.map((rev) => `${prefix}-${rev}`);
  }

  // e.g. TS100 (missing -00)
  const bareMatch = cleaned.match(/^(TS|TCS)(\d+[A-Z]?)$/);
  if (bareMatch) {
    return [`${bareMatch[1]}${bareMatch[2]}-00`];
  }

  return [cleaned];
}

export interface NanhuaLightingTemplateInputRow {
  towerModel: string;
  lightingPrices?: TowerLightingPriceConfig | null;
}

export interface NanhuaWorkbookSheetDef {
  sheetName: string;
  rows: Array<Array<string | number>>;
}

export const NANHUA_SHEET_LT5 = "Nanhua_Less_Than_5";
export const NANHUA_SHEET_GTE5 = "Nanhua_5_Plus";

export function buildNanhuaLightingWorkbookSheets(params: {
  supplierName: string;
  rows: NanhuaLightingTemplateInputRow[];
}): NanhuaWorkbookSheetDef[] {
  const buildSheet = (tier: TowerLightingVolumeTier, sheetName: string): NanhuaWorkbookSheetDef => {
    const tierTitle = tier === "lt5" ? "< 5 sets (1–4 towers)" : ">= 5 sets (5+ towers)";
    const headerRow: string[] = [
      "Full Tower",
      "EXW (EUR)",
      ...NANHUA_LIGHTING_DESTINATIONS.map((d) => d.excelColumnHeader),
    ];
    const leadTimeRow: Array<string | number> = [
      "Lead Time (days)",
      50,
      ...NANHUA_LIGHTING_DESTINATIONS.map((d) => d.defaultLeadTimeDays),
    ];

    const dataRows: Array<Array<string | number>> = params.rows.map((r) => {
      const lp = r.lightingPrices ?? null;
      const tierMap =
      tier === "gte10"
        ? lp?.tiers?.gte10 || lp?.tiers?.gte5 || {}
        : lp?.tiers?.[tier] || {};
      return [
        r.towerModel,
        lp?.exwEur !== null && lp?.exwEur !== undefined ? lp.exwEur : "",
        ...NANHUA_LIGHTING_DESTINATIONS.map((d) => {
          const val = tierMap[d.key]?.priceEur;
          return val !== undefined && val !== null && Number.isFinite(val) ? val : "";
        }),
      ];
    });

    return {
      sheetName,
      rows: [
        [
          `VEGA Tower Lighting Price List — ${params.supplierName}`,
          `Volume Tier: ${tierTitle}`,
          "Currency: EUR (Indonesia USD converted @ 6.80 / 7.87)",
          "Leave blank if not offered",
        ],
        headerRow,
        leadTimeRow,
        ...dataRows,
      ],
    };
  };

  return [
    buildSheet("lt5", NANHUA_SHEET_LT5),
    buildSheet("gte5", NANHUA_SHEET_GTE5),
  ];
}

function parseNullableNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? Number(raw.toFixed(2)) : null;
  }
  const str = String(raw).trim();
  if (!str || str === "-" || str === "—" || str.toLowerCase() === "n/a") return null;
  const cleaned = str.replace(/[€$£\s]/g, "");
  if (!cleaned) return null;
  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma !== -1) {
    normalized = /^\d{1,3}(?:,\d{3})+$/.test(cleaned)
      ? cleaned.replace(/,/g, "")
      : cleaned.replace(",", ".");
  } else if (lastDot !== -1 && /^\d{1,3}(?:\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, "");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : null;
}

function matchDestinationColumnHeader(headerCell: string): TowerLightingDestinationDef | null {
  const norm = normalizeMatchText(headerCell);
  if (!norm) return null;
  for (const dest of NANHUA_LIGHTING_DESTINATIONS) {
    if (normalizeMatchText(dest.excelColumnHeader) === norm) return dest;
  }
  // Fallback matching on key tokens
  if (norm.includes("fca") && norm.includes("shanghai")) {
    return NANHUA_DESTINATION_BY_KEY["fca_shanghai"];
  }
  for (const dest of NANHUA_LIGHTING_DESTINATIONS) {
    if (dest.key === "fca_shanghai") continue;
    const labelNorm = normalizeMatchText(dest.label);
    if (norm === labelNorm || norm.includes(normalizeMatchText(dest.shortLabel))) {
      return dest;
    }
  }
  return null;
}

export interface ParsedNanhuaLightingRow {
  towerModel: string;
  incoterm: string;
  lightingPrices: TowerLightingPriceConfig;
  unitPrice: number;
}

export function isNanhuaLightingWorkbook(sheetNames: string[]): boolean {
  const lower = sheetNames.map((s) => s.trim().toLowerCase());
  const hasLt5 = lower.some((s) => s.includes("nanhua") && (s.includes("less") || s.includes("lt5") || s.includes("<5")));
  const hasGte5 = lower.some((s) => s.includes("nanhua") && (s.includes("5_plus") || s.includes("5+") || s.includes("gte5")));
  return hasLt5 || hasGte5;
}

export function parseNanhuaLightingWorkbook(
  sheets: Array<{ sheetName: string; rows: unknown[][] }>,
): ParsedNanhuaLightingRow[] {
  const byTower = new Map<
    string,
    {
      towerModel: string;
      exwEur: number | null;
      lt5: Record<string, TowerLightingDestinationPrice>;
      gte5: Record<string, TowerLightingDestinationPrice>;
    }
  >();

  for (const sheet of sheets) {
    const sLower = sheet.sheetName.trim().toLowerCase();
    let tier: TowerLightingVolumeTier | null = null;
    if (sLower.includes("less") || sLower.includes("lt5") || sLower.includes("<5")) {
      tier = "lt5";
    } else if (sLower.includes("5_plus") || sLower.includes("5+") || sLower.includes("gte5") || sLower.includes("plus")) {
      tier = "gte5";
    }
    if (!tier) continue;

    let headerIdx = -1;
    let colTower = -1;
    let colExw = -1;
    const destColMap = new Map<number, TowerLightingDestinationDef>();

    for (let i = 0; i < Math.min(8, sheet.rows.length); i++) {
      const row = sheet.rows[i];
      if (!Array.isArray(row)) continue;
      const cells = row.map((c) => String(c ?? "").trim());
      const lowerCells = cells.map((c) => c.toLowerCase());
      const tIdx = lowerCells.findIndex(
        (c) => c.includes("full tower") || c === "tower" || c.includes("tower model"),
      );
      if (tIdx === -1) continue;

      const tempDestMap = new Map<number, TowerLightingDestinationDef>();
      let tempExw = -1;
      for (let c = 0; c < cells.length; c++) {
        if (c === tIdx) continue;
        if (lowerCells[c].startsWith("exw")) {
          tempExw = c;
          continue;
        }
        const matchedDest = matchDestinationColumnHeader(cells[c]);
        if (matchedDest) {
          tempDestMap.set(c, matchedDest);
        }
      }

      if (tempDestMap.size > 0 || tempExw !== -1) {
        headerIdx = i;
        colTower = tIdx;
        colExw = tempExw;
        for (const [colIdx, dest] of tempDestMap.entries()) {
          destColMap.set(colIdx, dest);
        }
        break;
      }
    }

    if (headerIdx === -1 || colTower === -1) continue;

    // Optional Lead Time row right after header
    const leadTimesByCol = new Map<number, number>();
    let dataStartIdx = headerIdx + 1;
    const maybeLtRow = sheet.rows[dataStartIdx];
    if (
      Array.isArray(maybeLtRow) &&
      String(maybeLtRow[colTower] ?? "").trim().toLowerCase().includes("lead time")
    ) {
      for (const [colIdx, dest] of destColMap.entries()) {
        const ltRaw = Number(String(maybeLtRow[colIdx] ?? "").replace(/[^0-9.]/g, ""));
        leadTimesByCol.set(
          colIdx,
          Number.isFinite(ltRaw) && ltRaw > 0 ? Math.round(ltRaw) : dest.defaultLeadTimeDays,
        );
      }
      dataStartIdx += 1;
    }

    for (let r = dataStartIdx; r < sheet.rows.length; r++) {
      const row = sheet.rows[r];
      if (!Array.isArray(row)) continue;
      const towerModel = String(row[colTower] ?? "").trim();
      if (!towerModel || towerModel.toLowerCase().startsWith("lead time")) continue;

      const key = towerModel.toUpperCase();
      const existing = byTower.get(key) ?? {
        towerModel,
        exwEur: null,
        lt5: {},
        gte5: {},
      };

      if (colExw !== -1) {
        const exwVal = parseNullableNumber(row[colExw]);
        if (exwVal !== null) {
          existing.exwEur = exwVal;
        }
      }

      const targetTierMap = tier === "lt5" ? existing.lt5 : existing.gte5;
      for (const [colIdx, dest] of destColMap.entries()) {
        const val = parseNullableNumber(row[colIdx]);
        if (val !== null) {
          targetTierMap[dest.key] = {
            priceEur: val,
            incoterm: dest.incoterm,
            leadTimeDays: leadTimesByCol.get(colIdx) ?? dest.defaultLeadTimeDays,
            currency: "EUR",
          };
        }
      }

      byTower.set(key, existing);
    }
  }

  const results: ParsedNanhuaLightingRow[] = [];
  for (const entry of byTower.values()) {
    const hasAnyTierPrice =
      Object.keys(entry.lt5).length > 0 || Object.keys(entry.gte5).length > 0;
    if (entry.exwEur === null && !hasAnyTierPrice) continue;

    const representativePrice =
      entry.gte5["de_kgw_siag"]?.priceEur ??
      entry.lt5["de_kgw_siag"]?.priceEur ??
      entry.gte5["es_eiffage"]?.priceEur ??
      entry.exwEur ??
      Object.values(entry.gte5)[0]?.priceEur ??
      Object.values(entry.lt5)[0]?.priceEur ??
      0;

    results.push({
      towerModel: entry.towerModel,
      incoterm: hasAnyTierPrice ? "DAP" : "EXW",
      lightingPrices: {
        exwEur: entry.exwEur,
        tiers: {
          lt5: entry.lt5,
          gte5: entry.gte5,
        },
      },
      unitPrice: Number(representativePrice.toFixed(2)),
    });
  }

  return results;
}

// --- WIELAND TOWER LIGHTING (EXW + REGIONAL DAP FACTORS) ---

export type WielandRegionBucket = "de" | "eu" | "tr" | "seafreight";

export const WIELAND_DAP_FACTORS = {
  de: { lt5: 1.0, gte5: 1.0, gte10: 1.0, surcharge: { lt5: 0, gte5: 0, gte10: 0 } },
  eu: { lt5: 1.03, gte5: 1.03, gte10: 1.03, surcharge: { lt5: 3, gte5: 3, gte10: 3 } },
  tr: { lt5: 1.12, gte5: 1.09, gte10: 1.06, surcharge: { lt5: 12, gte5: 9, gte10: 6 } },
  seafreight: {
    lt5: 1.15,
    gte5: 1.12,
    gte10: 1.1,
    surcharge: { lt5: 15, gte5: 12, gte10: 10 },
  },
} as const;

export const WIELAND_BUCKET_BY_DEST_KEY: Record<string, WielandRegionBucket> = {
  de_kgw_siag: "de",
  es_eiffage: "eu",
  pt_cswind: "eu",
  dk_welcon: "eu",
  pl_baltic: "eu",
  it_pugliese: "eu",
  gr_emek: "eu",
  tr_istanbul_cimtas_cswind: "tr",
  tr_bandirma_gesbey_ates: "tr",
  cn_penglai_dajin: "seafreight",
  cn_lianyungang_cswind: "seafreight",
  cn_shanghai_tsp: "seafreight",
  vn_cswind: "seafreight",
  kr_dongkuk_winp: "seafreight",
  id_kenertec: "seafreight",
  us_kenertec: "seafreight",
  mx_windar: "seafreight",
};

export interface WielandRegionalPrices {
  exwEur: number;
  dapDeEur?: number | null;
  dapEuEur?: number | null;
  dapTr1_4Eur?: number | null;
  dapTr5_9Eur?: number | null;
  dapTr10PlusEur?: number | null;
  dapSea1_4Eur?: number | null;
  dapSea5_9Eur?: number | null;
  dapSea10PlusEur?: number | null;
}

export function buildWielandLightingPriceConfig(
  input: WielandRegionalPrices,
): TowerLightingPriceConfig {
  const round2 = (n: number): number => Number(n.toFixed(2));
  const exw = round2(input.exwEur);

  const regional: Record<WielandRegionBucket, { lt5: number; gte5: number; gte10: number }> = {
    de: {
      lt5: round2(input.dapDeEur ?? exw * WIELAND_DAP_FACTORS.de.lt5),
      gte5: round2(input.dapDeEur ?? exw * WIELAND_DAP_FACTORS.de.gte5),
      gte10: round2(input.dapDeEur ?? exw * WIELAND_DAP_FACTORS.de.gte10),
    },
    eu: {
      lt5: round2(input.dapEuEur ?? exw * WIELAND_DAP_FACTORS.eu.lt5),
      gte5: round2(input.dapEuEur ?? exw * WIELAND_DAP_FACTORS.eu.gte5),
      gte10: round2(input.dapEuEur ?? exw * WIELAND_DAP_FACTORS.eu.gte10),
    },
    tr: {
      lt5: round2(input.dapTr1_4Eur ?? exw * WIELAND_DAP_FACTORS.tr.lt5),
      gte5: round2(input.dapTr5_9Eur ?? exw * WIELAND_DAP_FACTORS.tr.gte5),
      gte10: round2(input.dapTr10PlusEur ?? exw * WIELAND_DAP_FACTORS.tr.gte10),
    },
    seafreight: {
      lt5: round2(input.dapSea1_4Eur ?? exw * WIELAND_DAP_FACTORS.seafreight.lt5),
      gte5: round2(input.dapSea5_9Eur ?? exw * WIELAND_DAP_FACTORS.seafreight.gte5),
      gte10: round2(input.dapSea10PlusEur ?? exw * WIELAND_DAP_FACTORS.seafreight.gte10),
    },
  };

  const lt5: Record<string, TowerLightingDestinationPrice> = {};
  const gte5: Record<string, TowerLightingDestinationPrice> = {};
  const gte10: Record<string, TowerLightingDestinationPrice> = {};

  for (const [destKey, bucket] of Object.entries(WIELAND_BUCKET_BY_DEST_KEY)) {
    const sur = WIELAND_DAP_FACTORS[bucket].surcharge;
    lt5[destKey] = {
      priceEur: regional[bucket].lt5,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.lt5,
    };
    gte5[destKey] = {
      priceEur: regional[bucket].gte5,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.gte5,
    };
    gte10[destKey] = {
      priceEur: regional[bucket].gte10,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.gte10,
    };
  }

  return {
    exwEur: exw,
    tiers: { lt5, gte5, gte10 },
  };
}

export const WIELAND_SHEET_NAME = "Wieland_Tower_Lighting";

export function buildWielandLightingWorkbookSheet(params: {
  supplierName: string;
  rows: NanhuaLightingTemplateInputRow[];
}): NanhuaWorkbookSheetDef {
  const headerRow = [
    "Full Tower",
    "EXW (EUR)",
    "DAP DE Truck (+0%)",
    "DAP EU Truck (+3%)",
    "DAP TR Truck 1-4 Sets (+12%)",
    "DAP TR Truck 5-9 Sets (+9%)",
    "DAP TR Truck >=10 Sets (+6%)",
    "DAP APAC/CN/US 1-4 Sets (+15%)",
    "DAP APAC/CN/US 5-9 Sets (+12%)",
    "DAP APAC/CN/US >=10 Sets (+10%)",
  ];

  const factorRow: Array<string | number> = [
    "Factor vs EXW",
    1.0,
    1.0,
    1.03,
    1.12,
    1.09,
    1.06,
    1.15,
    1.12,
    1.1,
  ];

  const dataRows: Array<Array<string | number>> = params.rows.map((r) => {
    const lp = r.lightingPrices ?? null;
    const val = (v: number | null | undefined): number | "" =>
      v !== null && v !== undefined && Number.isFinite(v) ? v : "";
    return [
      r.towerModel,
      val(lp?.exwEur),
      val(lp?.tiers?.lt5?.["de_kgw_siag"]?.priceEur),
      val(lp?.tiers?.lt5?.["es_eiffage"]?.priceEur),
      val(lp?.tiers?.lt5?.["tr_istanbul_cimtas_cswind"]?.priceEur),
      val(lp?.tiers?.gte5?.["tr_istanbul_cimtas_cswind"]?.priceEur),
      val((lp?.tiers?.gte10 ?? lp?.tiers?.gte5)?.["tr_istanbul_cimtas_cswind"]?.priceEur),
      val(lp?.tiers?.lt5?.["id_kenertec"]?.priceEur),
      val(lp?.tiers?.gte5?.["id_kenertec"]?.priceEur),
      val((lp?.tiers?.gte10 ?? lp?.tiers?.gte5)?.["id_kenertec"]?.priceEur),
    ];
  });

  return {
    sheetName: WIELAND_SHEET_NAME,
    rows: [
      [
        `VEGA Tower Lighting Price List — ${params.supplierName}`,
        "Currency: EUR",
        "Material + DAP Logistics Factor per Tower",
        "Leave DAP cells blank to auto-calculate from EXW",
      ],
      headerRow,
      factorRow,
      ...dataRows,
    ],
  };
}

export function isWielandLightingWorkbook(sheetNames: string[]): boolean {
  return sheetNames.some((s) => {
    const lower = s.trim().toLowerCase();
    return lower === "wieland_tower_lighting" || lower === "wieland";
  });
}

export function parseWielandLightingWorkbook(
  sheets: Array<{ sheetName: string; rows: unknown[][] }>,
): ParsedNanhuaLightingRow[] {
  const targetSheet =
    sheets.find((s) => s.sheetName.trim().toLowerCase() === "wieland_tower_lighting") ||
    sheets.find((s) => s.sheetName.trim().toLowerCase() === "wieland");
  if (!targetSheet) return [];

  let headerIdx = -1;
  let colTower = -1;
  let colExw = -1;
  let colDe = -1;
  let colEu = -1;
  let colTr1 = -1;
  let colTr2 = -1;
  let colTr3 = -1;
  let colSea1 = -1;
  let colSea2 = -1;
  let colSea3 = -1;

  for (let i = 0; i < Math.min(8, targetSheet.rows.length); i++) {
    const row = targetSheet.rows[i];
    if (!Array.isArray(row)) continue;
    const lowerCells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const tIdx = lowerCells.findIndex(
      (c) => c.includes("full tower") || c === "tower" || c.includes("tower model") || c === "description",
    );
    const eIdx = lowerCells.findIndex((c) => c.includes("exw"));
    if (tIdx !== -1 && eIdx !== -1) {
      headerIdx = i;
      colTower = tIdx;
      colExw = eIdx;
      colDe = lowerCells.findIndex((c) => c.includes("dap de"));
      colEu = lowerCells.findIndex((c) => c.includes("dap eu"));
      colTr1 = lowerCells.findIndex((c) => (c.includes("dap tr") || c.includes("dap tur")) && c.includes("1-4"));
      colTr2 = lowerCells.findIndex((c) => (c.includes("dap tr") || c.includes("dap tur")) && c.includes("5-9"));
      colTr3 = lowerCells.findIndex(
        (c) => (c.includes("dap tr") || c.includes("dap tur")) && (c.includes("10") || c.includes(">")),
      );
      colSea1 = lowerCells.findIndex(
        (c) => (c.includes("apac") || c.includes("dap id") || c.includes("seafreight")) && c.includes("1-4"),
      );
      colSea2 = lowerCells.findIndex(
        (c) => (c.includes("apac") || c.includes("dap id") || c.includes("seafreight")) && c.includes("5-9"),
      );
      colSea3 = lowerCells.findIndex(
        (c) => (c.includes("apac") || c.includes("dap id") || c.includes("seafreight")) && (c.includes("10") || c.includes(">")),
      );
      break;
    }
  }

  if (headerIdx === -1 || colTower === -1 || colExw === -1) return [];

  const results: ParsedNanhuaLightingRow[] = [];
  for (let r = headerIdx + 1; r < targetSheet.rows.length; r++) {
    const row = targetSheet.rows[r];
    if (!Array.isArray(row)) continue;
    const towerModel = String(row[colTower] ?? "").trim();
    if (!towerModel || /^factor\s+vs/i.test(towerModel) || /^tower\s+type/i.test(towerModel)) continue;

    const exwEur = parseNullableNumber(row[colExw]);
    if (exwEur === null) continue;

    const lightingPrices = buildWielandLightingPriceConfig({
      exwEur,
      dapDeEur: colDe !== -1 ? parseNullableNumber(row[colDe]) : null,
      dapEuEur: colEu !== -1 ? parseNullableNumber(row[colEu]) : null,
      dapTr1_4Eur: colTr1 !== -1 ? parseNullableNumber(row[colTr1]) : null,
      dapTr5_9Eur: colTr2 !== -1 ? parseNullableNumber(row[colTr2]) : null,
      dapTr10PlusEur: colTr3 !== -1 ? parseNullableNumber(row[colTr3]) : null,
      dapSea1_4Eur: colSea1 !== -1 ? parseNullableNumber(row[colSea1]) : null,
      dapSea5_9Eur: colSea2 !== -1 ? parseNullableNumber(row[colSea2]) : null,
      dapSea10PlusEur: colSea3 !== -1 ? parseNullableNumber(row[colSea3]) : null,
    });

    results.push({
      towerModel,
      incoterm: "DAP",
      lightingPrices,
      unitPrice: Number(exwEur.toFixed(2)),
    });
  }

  return results;
}

// --- WEIDMULLER TOWER LIGHTING (FLAT DAP BY REGION) ---

export type WeidmullerRegionBucket = "eu_tr" | "apac" | "us_ca";

export const WEIDMULLER_BUCKET_BY_DEST_KEY: Record<string, WeidmullerRegionBucket> = {
  de_kgw_siag: "eu_tr",
  es_eiffage: "eu_tr",
  pt_cswind: "eu_tr",
  dk_welcon: "eu_tr",
  pl_baltic: "eu_tr",
  it_pugliese: "eu_tr",
  gr_emek: "eu_tr",
  tr_istanbul_cimtas_cswind: "eu_tr",
  tr_bandirma_gesbey_ates: "eu_tr",
  vn_cswind: "apac",
  id_kenertec: "apac",
  cn_penglai_dajin: "apac",
  cn_lianyungang_cswind: "apac",
  cn_shanghai_tsp: "apac",
  kr_dongkuk_winp: "apac",
  us_kenertec: "us_ca",
};

export interface WeidmullerRegionalPrices {
  dapEuTrEur: number | null;
  dapApacEur: number | null;
  dapUsCaEur: number | null;
}

export function buildWeidmullerLightingPriceConfig(
  input: WeidmullerRegionalPrices,
): TowerLightingPriceConfig {
  const roundOrNull = (v: number | null | undefined): number | null =>
    typeof v === "number" && Number.isFinite(v) && v > 0 ? Number(v.toFixed(2)) : null;

  const byBucket: Record<WeidmullerRegionBucket, number | null> = {
    eu_tr: roundOrNull(input.dapEuTrEur),
    apac: roundOrNull(input.dapApacEur),
    us_ca: roundOrNull(input.dapUsCaEur),
  };

  const tierMap: Record<string, TowerLightingDestinationPrice> = {};
  for (const [destKey, bucket] of Object.entries(WEIDMULLER_BUCKET_BY_DEST_KEY)) {
    const price = byBucket[bucket];
    if (price === null) continue;
    tierMap[destKey] = {
      priceEur: price,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: null,
    };
  }

  // Flat across 1-4, 5-9, and >=10 sets
  return {
    exwEur: null,
    tiers: {
      lt5: { ...tierMap },
      gte5: { ...tierMap },
      gte10: { ...tierMap },
    },
  };
}

export const WEIDMULLER_SHEET_NAME = "Weidmuller_Tower_Lighting";

export function buildWeidmullerLightingWorkbookSheet(params: {
  supplierName: string;
  rows: NanhuaLightingTemplateInputRow[];
}): NanhuaWorkbookSheetDef {
  const headerRow = [
    "Full Tower",
    "DAP EU / TR (EUR)",
    "DAP VN / ID / CN / KR (EUR)",
    "DAP US / Canada (EUR)",
  ];

  const dataRows: Array<Array<string | number>> = params.rows.map((r) => {
    const lp = r.lightingPrices ?? null;
    const t = lp?.tiers?.lt5 || {};
    const val = (v: number | null | undefined): number | "" =>
      v !== null && v !== undefined && Number.isFinite(v) ? v : "";
    return [
      r.towerModel,
      val(t["de_kgw_siag"]?.priceEur),
      val(t["cn_penglai_dajin"]?.priceEur ?? t["vn_cswind"]?.priceEur),
      val(t["us_kenertec"]?.priceEur),
    ];
  });

  return {
    sheetName: WEIDMULLER_SHEET_NAME,
    rows: [
      [
        `VEGA Tower Lighting Price List — ${params.supplierName}`,
        "Currency: EUR | Incoterm: DAP",
        "Flat across volume tiers",
        "Leave blank if not offered",
      ],
      headerRow,
      ...dataRows,
    ],
  };
}

export function isWeidmullerLightingWorkbook(sheetNames: string[]): boolean {
  return sheetNames.some((s) => {
    const lower = s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
    return lower === "weidmuller_tower_lighting" || lower === "weidmuller";
  });
}

export function parseWeidmullerLightingWorkbook(
  sheets: Array<{ sheetName: string; rows: unknown[][] }>,
): ParsedNanhuaLightingRow[] {
  const targetSheet = sheets.find((s) => {
    const lower = s.sheetName
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
    return lower === "weidmuller_tower_lighting" || lower === "weidmuller";
  });
  if (!targetSheet) return [];

  let headerIdx = -1;
  let colTower = -1;
  let colEuTr = -1;
  let colApac = -1;
  let colUsCa = -1;

  for (let i = 0; i < Math.min(8, targetSheet.rows.length); i++) {
    const row = targetSheet.rows[i];
    if (!Array.isArray(row)) continue;
    const lowerCells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const tIdx = lowerCells.findIndex(
      (c) => c.includes("full tower") || c === "tower" || c.includes("tower model"),
    );
    const euIdx = lowerCells.findIndex((c) => c.includes("eu") && c.includes("tr"));
    const apacIdx = lowerCells.findIndex(
      (c) => c.includes("vn") || c.includes("cn") || c.includes("apac") || c.includes("ind"),
    );
    const usIdx = lowerCells.findIndex((c) => c.includes("us") || c.includes("canada"));

    if (tIdx !== -1 && (euIdx !== -1 || apacIdx !== -1 || usIdx !== -1)) {
      headerIdx = i;
      colTower = tIdx;
      colEuTr = euIdx;
      colApac = apacIdx;
      colUsCa = usIdx;
      break;
    }
  }

  if (headerIdx === -1 || colTower === -1) return [];

  const results: ParsedNanhuaLightingRow[] = [];
  for (let r = headerIdx + 1; r < targetSheet.rows.length; r++) {
    const row = targetSheet.rows[r];
    if (!Array.isArray(row)) continue;
    const towerModel = String(row[colTower] ?? "").trim();
    if (!towerModel) continue;

    const dapEuTrEur = colEuTr !== -1 ? parseNullableNumber(row[colEuTr]) : null;
    const dapApacEur = colApac !== -1 ? parseNullableNumber(row[colApac]) : null;
    const dapUsCaEur = colUsCa !== -1 ? parseNullableNumber(row[colUsCa]) : null;

    if (dapEuTrEur === null && dapApacEur === null && dapUsCaEur === null) continue;

    const lightingPrices = buildWeidmullerLightingPriceConfig({
      dapEuTrEur,
      dapApacEur,
      dapUsCaEur,
    });
    const representative = dapEuTrEur ?? dapApacEur ?? dapUsCaEur ?? 0;

    results.push({
      towerModel,
      incoterm: "DAP",
      lightingPrices,
      unitPrice: Number(representative.toFixed(2)),
    });
  }

  return results;
}
