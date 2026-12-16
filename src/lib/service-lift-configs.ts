import {
  normalizeIncotermCode,
  parseTowerFamily,
  type MasterScheduleTowerEntry,
} from "./internals-country-matrix";

export const SERVICE_LIFT_COUNTRIES = [
  "United States",
  "Australia",
  "New Zealand",
] as const;

export type ServiceLiftCountryOption = (typeof SERVICE_LIFT_COUNTRIES)[number];

export type ServiceLiftNormMode = "en81_44" | "standard" | ServiceLiftCountryOption;

export const SERVICE_LIFT_NORMS: ReadonlyArray<{
  key: ServiceLiftNormMode;
  label: string;
  shortLabel: string;
  isCountryOption?: boolean;
}> = [
  { key: "en81_44", label: "EN 81-44", shortLabel: "EN 81-44" },
  { key: "standard", label: "Standard (Non-EN81-44)", shortLabel: "Standard" },
  { key: "United States", label: "United States", shortLabel: "United States", isCountryOption: true },
  { key: "Australia", label: "Australia", shortLabel: "Australia", isCountryOption: true },
  { key: "New Zealand", label: "New Zealand", shortLabel: "New Zealand", isCountryOption: true },
];

export type ServiceLiftAddonKey =
  | "signalingAndSound"
  | "emergencyPullCord"
  | "callFunction";

export type CanonicalServiceLiftOptionLabel =
  | "Signaling & Sound"
  | "Emergency Pull Cord"
  | "Call Function (Bottom & Top)"
  | "None";

export type CanonicalServiceLiftSupplier =
  | "Hailo"
  | "3S"
  | "Indifferent"
  | "Customer Scope"
  | "Concrete (Out of Scope)";

export const SERVICE_LIFT_OPTION_LABEL_TO_KEY: Record<
  Exclude<CanonicalServiceLiftOptionLabel, "None">,
  ServiceLiftAddonKey
> = {
  "Signaling & Sound": "signalingAndSound",
  "Emergency Pull Cord": "emergencyPullCord",
  "Call Function (Bottom & Top)": "callFunction",
};

export interface ServiceLiftAddonPrices {
  signalingAndSound: number | null;
  emergencyPullCord: number | null;
  callFunction: number | null;
}

export interface ServiceLiftPriceConfig {
  baseStandard: number | null;
  baseEn8144: number | null;
  countryBases?: Record<string, number | null> | null;
  signalingAndSound: number | null;
  emergencyPullCord: number | null;
  callFunction: number | null;
  countryAddons?: Record<string, ServiceLiftAddonPrices | null> | null;
}

export const SERVICE_LIFT_ADDONS: ReadonlyArray<{
  key: ServiceLiftAddonKey;
  label: Exclude<CanonicalServiceLiftOptionLabel, "None">;
  shortLabel: string;
}> = [
  { key: "signalingAndSound", label: "Signaling & Sound", shortLabel: "Signaling" },
  { key: "emergencyPullCord", label: "Emergency Pull Cord", shortLabel: "Pull Cord" },
  { key: "callFunction", label: "Call Function (Bottom & Top)", shortLabel: "Call Panel" },
];

/**
 * Normalizes any raw Service Lift option text extracted from a TCO Word document or Excel
 * into the canonical label shared 1-to-1 with the Service Lift Price List.
 */
export function normalizeTcoServiceLiftOption(
  rawOptionName: string | null | undefined
): Exclude<CanonicalServiceLiftOptionLabel, "None"> | null {
  const opt = (rawOptionName || "").trim().toLowerCase();
  if (!opt) return null;
  if (opt === "signaling & sound" || opt === "signal & sound" || opt === "signalling & sound") {
    return "Signaling & Sound";
  }
  if (opt === "emergency pull cord" || opt === "emergency pull chord") {
    return "Emergency Pull Cord";
  }
  if (
    opt === "call function (bottom & top)" ||
    opt === 'call function" control panel bottom & top' ||
    opt === "call function control panel bottom & top"
  ) {
    return "Call Function (Bottom & Top)";
  }
  // TCO full option lines (e.g. "Tower service lift option signaling & sound")
  if (!opt.includes("lift") && !opt.includes("elevator")) return null;
  if (/signal/i.test(opt)) return "Signaling & Sound";
  if (/emergency\s+pull\s+ch?ord/i.test(opt)) return "Emergency Pull Cord";
  if (/call\s+function/i.test(opt)) return "Call Function (Bottom & Top)";
  return null;
}

/**
 * Extracts and deduplicates canonical Service Lift option labels from TCO activeOptions.
 * Returns ["None"] when no Service Lift add-on is marked YES in the TCO.
 */
export function extractNormalizedTcoServiceLiftOptions(
  activeOptionNames?: ReadonlyArray<string> | null
): CanonicalServiceLiftOptionLabel[] {
  const found = new Set<Exclude<CanonicalServiceLiftOptionLabel, "None">>();
  for (const raw of activeOptionNames || []) {
    const canonical = normalizeTcoServiceLiftOption(raw);
    if (canonical) found.add(canonical);
  }
  if (found.size === 0) return ["None"];
  return SERVICE_LIFT_ADDONS.map((a) => a.label).filter((lbl) => found.has(lbl));
}

/**
 * Normalizes the TCO elevator supplier text into a canonical supplier scope value.
 */
export function normalizeTcoServiceLiftSupplier(
  elevatorSpec?: string | null
): CanonicalServiceLiftSupplier {
  const raw = (elevatorSpec || "").trim();
  if (!raw) return "Indifferent";
  if (/installed by the customer|supplied by procurement na/i.test(raw)) {
    return "Customer Scope";
  }
  if (/jaso\s*\(concrete tower/i.test(raw)) {
    return "Concrete (Out of Scope)";
  }
  if (!/indifferent/i.test(raw)) {
    const hasHailo = /\bhailo\b/i.test(raw);
    const has3s = /\b3s\b/i.test(raw);
    if (hasHailo && !has3s) return "Hailo";
    if (has3s && !hasHailo) return "3S";
  }
  return "Indifferent";
}

/**
 * Parses numbers including European decimals with stray internal whitespace (e.g. "1 .778,97", "7.168,60 €").
 * Returns null when empty, zero, or non-numeric.
 */
export function parseSpacedEuroNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null;
  }
  const s = String(val).replace(/\u00a0/g, " ").replace(/\s+/g, "").replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized = s;
  if (lastComma > lastDot) {
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    normalized = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = s.replace(",", ".");
  }
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export interface ComputedServiceLiftQuote {
  isOffered: boolean;
  basePrice: number | null;
  addonsTotal: number;
  totalPrice: number;
  includedAddons: Array<{ key: ServiceLiftAddonKey; price: number }>;
  missingAddons: ServiceLiftAddonKey[];
}

export function getServiceLiftBaseForNorm(
  config: ServiceLiftPriceConfig | null | undefined,
  normMode: ServiceLiftNormMode
): number | null {
  if (!config) return null;
  if (normMode === "en81_44") return config.baseEn8144 ?? null;
  if (normMode === "standard") return config.baseStandard ?? null;
  return config.countryBases?.[normMode] ?? null;
}

/**
 * Computes the effective Service Lift price for a given norm or normalized country
 * ("en81_44" | "standard" | "United States" | "Australia" | "New Zealand") and selected project add-ons.
 * Fail-closed: if the supplier does NOT offer the base lift for the selected option on that tower,
 * returns isOffered = false and totalPrice = 0.
 */
export function computeServiceLiftConfiguredPrice(
  config: ServiceLiftPriceConfig | null | undefined,
  normMode: ServiceLiftNormMode,
  selectedAddons: ReadonlyArray<ServiceLiftAddonKey>
): ComputedServiceLiftQuote {
  if (!config) {
    return {
      isOffered: false,
      basePrice: null,
      addonsTotal: 0,
      totalPrice: 0,
      includedAddons: [],
      missingAddons: [],
    };
  }

  const basePrice = getServiceLiftBaseForNorm(config, normMode);
  if (basePrice === null || basePrice === undefined || basePrice <= 0) {
    return {
      isOffered: false,
      basePrice: null,
      addonsTotal: 0,
      totalPrice: 0,
      includedAddons: [],
      missingAddons: [],
    };
  }

  let addonsTotal = 0;
  const includedAddons: Array<{ key: ServiceLiftAddonKey; price: number }> = [];
  const missingAddons: ServiceLiftAddonKey[] = [];

  const addonSource: ServiceLiftAddonPrices | null =
    normMode === "en81_44" || normMode === "standard"
      ? config
      : (config.countryAddons?.[normMode] ?? null);

  for (const key of selectedAddons) {
    const addonVal = addonSource ? addonSource[key] : null;
    if (addonVal !== null && addonVal !== undefined && addonVal > 0) {
      addonsTotal += addonVal;
      includedAddons.push({ key, price: addonVal });
    } else {
      missingAddons.push(key);
    }
  }

  const roundedAddons = Math.round(addonsTotal * 100) / 100;
  const totalPrice = Math.round((basePrice + roundedAddons) * 100) / 100;

  return {
    isOffered: true,
    basePrice,
    addonsTotal: roundedAddons,
    totalPrice,
    includedAddons,
    missingAddons,
  };
}

export interface ServiceLiftTcoProjectInput {
  elevatorSpec?: string | null;
  activeOptionNames?: ReadonlyArray<string> | null;
  serviceLiftOptions?: ReadonlyArray<CanonicalServiceLiftOptionLabel> | null;
  serviceLiftSupplier?: CanonicalServiceLiftSupplier | null;
}

export interface ServiceLiftProjectResolution {
  status: "resolved" | "customer_scope" | "out_of_scope_concrete";
  normMode: ServiceLiftNormMode;
  addons: ServiceLiftAddonKey[];
  normalizedOptions: CanonicalServiceLiftOptionLabel[];
  normalizedSupplier: CanonicalServiceLiftSupplier;
  requiredSupplierKeyword: "hailo" | "3s" | null;
  hasTcoData: boolean;
  summaryLabel: string;
}

/**
 * Resolves the required Service Lift option by exact 1-to-1 Master Schedule Country match
 * ("United States" | "Australia" | "New Zealand", otherwise "en81_44") plus normalized TCO options.
 */
export function resolveServiceLiftConfigForProject(
  projectCountry: string | null | undefined,
  tco: ServiceLiftTcoProjectInput | null | undefined
): ServiceLiftProjectResolution {
  const elevatorRaw = (tco?.elevatorSpec || "").trim();
  const normalizedSupplier: CanonicalServiceLiftSupplier =
    tco?.serviceLiftSupplier ?? normalizeTcoServiceLiftSupplier(elevatorRaw);
  const normalizedOptions: CanonicalServiceLiftOptionLabel[] =
    tco?.serviceLiftOptions && tco.serviceLiftOptions.length > 0
      ? [...tco.serviceLiftOptions]
      : extractNormalizedTcoServiceLiftOptions(tco?.activeOptionNames);

  const hasTcoData =
    Boolean(elevatorRaw) ||
    Boolean(tco?.serviceLiftSupplier) ||
    Boolean(tco?.serviceLiftOptions && tco.serviceLiftOptions.length > 0) ||
    Boolean(tco?.activeOptionNames && tco.activeOptionNames.length > 0);

  if (normalizedSupplier === "Customer Scope") {
    return {
      status: "customer_scope",
      normMode: "United States",
      addons: [],
      normalizedOptions: ["None"],
      normalizedSupplier,
      requiredSupplierKeyword: null,
      hasTcoData: true,
      summaryLabel: "Customer / NA Scope (TCO)",
    };
  }

  if (normalizedSupplier === "Concrete (Out of Scope)") {
    return {
      status: "out_of_scope_concrete",
      normMode: "en81_44",
      addons: [],
      normalizedOptions: ["None"],
      normalizedSupplier,
      requiredSupplierKeyword: null,
      hasTcoData: true,
      summaryLabel: "Concrete tower lift (Out of scope)",
    };
  }

  // 1. Direct exact country name match against Master Schedule Country
  const trimmedCountry = (projectCountry || "").trim();
  const exactCountryMatch = SERVICE_LIFT_COUNTRIES.find((c) => c === trimmedCountry);
  const normMode: ServiceLiftNormMode = exactCountryMatch
    ? exactCountryMatch
    : /\bcsa\b/i.test(elevatorRaw)
      ? "United States"
      : "en81_44";

  // 2. Direct 1-to-1 mapping from canonical TCO option labels to Service Lift Price List keys
  const addons: ServiceLiftAddonKey[] = [];
  for (const label of normalizedOptions) {
    if (label === "None") continue;
    const key = SERVICE_LIFT_OPTION_LABEL_TO_KEY[label];
    if (key && !addons.includes(key)) {
      addons.push(key);
    }
  }

  // 3. Direct 1-to-1 supplier restriction from canonical TCO supplier
  const requiredSupplierKeyword: "hailo" | "3s" | null =
    normalizedSupplier === "Hailo" ? "hailo" : normalizedSupplier === "3S" ? "3s" : null;

  const normLabel = SERVICE_LIFT_NORMS.find((n) => n.key === normMode)?.shortLabel || "EN 81-44";
  const parts: string[] = [normLabel];
  if (addons.length > 0) {
    const shortAddons = SERVICE_LIFT_ADDONS.filter((a) => addons.includes(a.key)).map((a) => `+${a.shortLabel}`);
    parts.push(shortAddons.join(" "));
  }
  if (requiredSupplierKeyword) {
    parts.push(`Only ${normalizedSupplier}`);
  }

  return {
    status: "resolved",
    normMode,
    addons,
    normalizedOptions,
    normalizedSupplier,
    requiredSupplierKeyword,
    hasTcoData,
    summaryLabel: parts.join(" · "),
  };
}

export function normalizeFullTowerForComparison(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .toUpperCase()
    .replace(/\b4\.8\b/g, "4800")
    .replace(/\b3\.6\b/g, "3600")
    .replace(/\b3\.9\b/g, "3900")
    .replace(/\b3\.0\b/g, "3000")
    .replace(/\bIEC\s+S\b/g, "IECS")
    .replace(/\bIEC\s+IIIA\b/g, "IECIIIA")
    .replace(/\bIEC\s+IIA\b/g, "IECIIA")
    .replace(/\bIEC\s+IIB\b/g, "IECIIB")
    .replace(/\bDIBT\s+S\b/g, "DIBTS")
    .replace(/\s*\(N\d+\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ParsedServiceLiftTemplateRow {
  towerModel: string;
  fullTowerName: string | null;
  incoterm: string;
  liftPrices: ServiceLiftPriceConfig;
}

export interface ServiceLiftExcelParseResult {
  isServiceLiftFormat: boolean;
  items: ParsedServiceLiftTemplateRow[];
}

/**
 * Parses VEGA's clean single-supplier Service Lift Excel template
 * (Full Tower | Incoterm | Base Lift Standard | Base Lift EN81-44 | Base Lift United States | Base Lift Australia | Base Lift New Zealand | Add-ons).
 */
export function parseServiceLiftSupplierTemplateRows(
  rows: unknown[][],
  defaultIncoterm = "FCA"
): ServiceLiftExcelParseResult {
  const safeDefaultInc = normalizeIncotermCode(defaultIncoterm);

  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const row = rows[r] || [];
    const lowerCells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const towerIdx = lowerCells.findIndex(
      (c) => c === "full tower" || c === "full tower name" || c === "tower" || c === "tower model"
    );
    const stdIdx = lowerCells.findIndex((c) => c.includes("base lift standard"));
    const enIdx = lowerCells.findIndex((c) => c.includes("base lift en81-44") || c.includes("base lift en 81-44"));
    const usIdx = lowerCells.findIndex(
      (c) => c.includes("base lift united states") || c.includes("base lift us")
    );
    const auIdx = lowerCells.findIndex((c) => c.includes("base lift australia"));
    const nzIdx = lowerCells.findIndex((c) => c.includes("base lift new zealand"));

    if (towerIdx >= 0 && (stdIdx >= 0 || enIdx >= 0 || usIdx >= 0 || auIdx >= 0 || nzIdx >= 0)) {
      const towerIsFull = lowerCells[towerIdx].includes("full");
      const incIdx = lowerCells.findIndex((c) => c.includes("incoterm"));
      const sigIdx = lowerCells.findIndex((c) => c.includes("signaling") || c.includes("signalig"));
      const pullIdx = lowerCells.findIndex((c) => c.includes("pull cord") || c.includes("pull chord"));
      const callIdx = lowerCells.findIndex((c) => c.includes("call function"));

      const items: ParsedServiceLiftTemplateRow[] = [];
      for (let i = r + 1; i < rows.length; i++) {
        const dRow = rows[i] || [];
        const rawTower = String(dRow[towerIdx] ?? "").trim();
        if (!rawTower || rawTower.toLowerCase().includes("total")) continue;

        const baseUsVal = usIdx >= 0 ? parseSpacedEuroNumber(dRow[usIdx]) : null;
        const baseAuVal = auIdx >= 0 ? parseSpacedEuroNumber(dRow[auIdx]) : null;
        const baseNzVal = nzIdx >= 0 ? parseSpacedEuroNumber(dRow[nzIdx]) : null;
        const sigVal = sigIdx >= 0 ? parseSpacedEuroNumber(dRow[sigIdx]) : null;
        const pullVal = pullIdx >= 0 ? parseSpacedEuroNumber(dRow[pullIdx]) : null;
        const callVal = callIdx >= 0 ? parseSpacedEuroNumber(dRow[callIdx]) : null;

        const countryBases: Record<string, number | null> = {
          "United States": baseUsVal,
          Australia: baseAuVal,
          "New Zealand": baseNzVal,
        };

        const rowAddonGroup: ServiceLiftAddonPrices = {
          signalingAndSound: sigVal,
          emergencyPullCord: pullVal,
          callFunction: callVal,
        };

        const countryAddons: Record<string, ServiceLiftAddonPrices | null> = {
          "United States": null,
          Australia: baseAuVal !== null ? rowAddonGroup : null,
          "New Zealand": baseNzVal !== null ? rowAddonGroup : null,
        };

        const liftPrices: ServiceLiftPriceConfig = {
          baseStandard: stdIdx >= 0 ? parseSpacedEuroNumber(dRow[stdIdx]) : null,
          baseEn8144: enIdx >= 0 ? parseSpacedEuroNumber(dRow[enIdx]) : null,
          countryBases,
          signalingAndSound: sigVal,
          emergencyPullCord: pullVal,
          callFunction: callVal,
          countryAddons,
        };

        const hasAny =
          liftPrices.baseStandard !== null ||
          liftPrices.baseEn8144 !== null ||
          baseUsVal !== null ||
          baseAuVal !== null ||
          baseNzVal !== null ||
          liftPrices.signalingAndSound !== null ||
          liftPrices.emergencyPullCord !== null ||
          liftPrices.callFunction !== null;
        if (!hasAny) continue;

        const inc =
          incIdx >= 0 && dRow[incIdx]
            ? normalizeIncotermCode(String(dRow[incIdx]))
            : safeDefaultInc;

        items.push({
          towerModel: rawTower,
          fullTowerName: towerIsFull ? rawTower : null,
          incoterm: inc,
          liftPrices,
        });
      }

      return {
        isServiceLiftFormat: true,
        items,
      };
    }
  }

  return {
    isServiceLiftFormat: false,
    items: [],
  };
}

export interface ServiceLiftExcelSourceRow {
  fullName: string;
  shortTower: string;
  frequency: string; // "50HZ" | "60HZ"
  climate: string;   // "NCV" | "CCV"
  liftPrices: ServiceLiftPriceConfig;
}

/**
 * Matches a canonical Master Schedule (shortTower, fullTower) entry to the best-matching
 * Service Lift source row, preserving exact 50Hz/60Hz and NCV/CCV pricing (e.g. +450 EUR CCV delta)
 * and supporting same-family similar revisions without inventing prices for absent families.
 */
export function matchMasterScheduleTowerToLiftRow(
  msEntry: MasterScheduleTowerEntry,
  sourceRows: ReadonlyArray<ServiceLiftExcelSourceRow>
): ServiceLiftExcelSourceRow | null {
  const msNormFull = normalizeFullTowerForComparison(msEntry.fullTower);
  const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);
  const msIsCcv = /\bCCV\b/i.test(msEntry.fullTower);
  const msShortClean = msEntry.shortTower.trim().toUpperCase();
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  const exactFull = sourceRows.find((r) => {
    if (normalizeFullTowerForComparison(r.fullName) !== msNormFull) return false;
    const rClean = r.shortTower.replace(/\s+(?:US|NZ\/AU)$/i, "").trim().toUpperCase();
    const rFam = parseTowerFamily(rClean);
    return !rFam || rFam.baseFamily === msFam.baseFamily;
  });
  if (exactFull) return exactFull;

  const candidates = sourceRows
    .map((row, idx) => {
      const rowShortClean = row.shortTower.replace(/\s+(?:US|NZ\/AU)$/i, "").trim().toUpperCase();
      const rowFam = parseTowerFamily(rowShortClean);
      if (!rowFam || rowFam.baseFamily !== msFam.baseFamily) return null;

      const nameHas60 = /\b60\s*HZ\b/i.test(row.fullName);
      const nameHas50 = /\b50\s*HZ\b/i.test(row.fullName);
      const rowIs60 = nameHas60 ? true : nameHas50 ? false : (row.frequency.includes("60") || /\bUS$/i.test(row.shortTower));

      const nameHasCcv = /\bCCV\b/i.test(row.fullName);
      const nameHasNcv = /\bNCV\b/i.test(row.fullName);
      const rowIsCcv = nameHasCcv ? true : nameHasNcv ? false : row.climate === "CCV";

      const exactShort =
        rowShortClean === msShortClean ||
        rowShortClean.replace(/^TCS164B-/, "TCS164-") === msShortClean;

      const revDist = Math.abs((rowFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      const freqPenalty = rowIs60 === msIs60Hz ? 0 : 10;
      const climPenalty = rowIsCcv === msIsCcv ? 0 : 4;
      const subPenalty =
        msFam.subVariant && rowFam.subVariant !== msFam.subVariant ? 6 : 0;
      const hasAnyCountryBase = Boolean(
        row.liftPrices.countryBases &&
          Object.values(row.liftPrices.countryBases).some((v) => v !== null && v !== undefined)
      );
      const baseOfferPenalty =
        row.liftPrices.baseEn8144 !== null ||
        row.liftPrices.baseStandard !== null ||
        hasAnyCountryBase
          ? 0
          : 20;

      const totalPenalty =
        (exactShort ? 0 : 15) + baseOfferPenalty + freqPenalty + climPenalty + subPenalty + revDist;

      return { row, totalPenalty, idx };
    })
    .filter((x): x is { row: ServiceLiftExcelSourceRow; totalPenalty: number; idx: number } => x !== null);

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (a.totalPenalty !== b.totalPenalty) return a.totalPenalty - b.totalPenalty;
    return a.idx - b.idx;
  });

  return candidates[0].row;
}

export interface ServiceLiftTemplateWorkbookData {
  sheetRows: Array<Array<string | number | null>>;
  instructionRows: Array<Array<string>>;
  columnWidths: Array<{ wch: number }>;
}

export function buildServiceLiftSupplierTemplateData(params: {
  supplierName: string;
  incoterm?: string | null;
  rows: ReadonlyArray<{
    fullTowerName: string;
    incoterm?: string | null;
    liftPrices: ServiceLiftPriceConfig | null | undefined;
  }>;
  generatedDate?: string;
}): ServiceLiftTemplateWorkbookData {
  const dateStr = params.generatedDate || new Date().toISOString().split("T")[0];
  const defaultInc = normalizeIncotermCode(params.incoterm || "FCA");

  const titleRow: Array<string | number | null> = [
    "Nordex ERP (VEGA) — Service Lift Supplier Price List",
    `Supplier: ${params.supplierName}`,
    "Currency: EUR",
    `Default Incoterm: ${defaultInc}`,
    `Generated: ${dateStr}`,
  ];
  const hintRow: Array<string | number | null> = [
    "Edit Base Lift prices (Standard, EN81-44, United States, Australia, New Zealand) and optional project add-ons in EUR. Leave blank where not offered. Upload back via Import Excel.",
  ];
  const headerRow: Array<string | number | null> = [
    "Full Tower",
    "Incoterm",
    "Base Lift Standard (EUR)",
    "Base Lift EN81-44 (EUR)",
    "Base Lift United States (EUR)",
    "Base Lift Australia (EUR)",
    "Base Lift New Zealand (EUR)",
    "Option: Signaling & Sound (EUR)",
    "Option: Emergency Pull Cord (EUR)",
    "Option: Call Function Bottom & Top (EUR)",
  ];

  const dataRows: Array<Array<string | number | null>> = params.rows.map((r) => {
    const lp = r.liftPrices;
    return [
      r.fullTowerName,
      normalizeIncotermCode(r.incoterm || defaultInc),
      lp?.baseStandard ?? null,
      lp?.baseEn8144 ?? null,
      lp?.countryBases?.["United States"] ?? null,
      lp?.countryBases?.["Australia"] ?? null,
      lp?.countryBases?.["New Zealand"] ?? null,
      lp?.signalingAndSound ?? null,
      lp?.emergencyPullCord ?? null,
      lp?.callFunction ?? null,
    ];
  });

  const instructionRows: Array<Array<string>> = [
    ["Column", "How to edit before re-uploading to VEGA"],
    ["Full Tower (Col A)", "Canonical Master Schedule tower name (includes 50Hz/60Hz and NCV/CCV climate variant)."],
    ["Incoterm (Col B)", "Standard ICC Incoterm (e.g. FCA, EXW, DAP)."],
    ["Base Lift Standard / EN81-44 (Cols C–D)", "General base Service Lift prices in EUR without optional add-ons."],
    ["Base Lift United States / Australia / New Zealand (Cols E–G)", "Country-specific base Service Lift prices in EUR matching exact Master Schedule country names."],
    ["Project Add-ons (Cols H–J)", "Additional unit price in EUR for Signaling & Sound, Emergency Pull Cord, and Call Function (Bottom & Top)."],
  ];

  const columnWidths: Array<{ wch: number }> = [
    { wch: 46 },
    { wch: 11 },
    { wch: 24 },
    { wch: 24 },
    { wch: 28 },
    { wch: 24 },
    { wch: 26 },
    { wch: 28 },
    { wch: 30 },
    { wch: 34 },
  ];

  return {
    sheetRows: [titleRow, hintRow, headerRow, ...dataRows],
    instructionRows,
    columnWidths,
  };
}
