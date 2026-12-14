import {
  normalizeIncotermCode,
  parseTowerFamily,
  type MasterScheduleTowerEntry,
} from "./internals-country-matrix";

export type ServiceLiftNormMode = "en81_44" | "standard" | "us" | "nz_au";

export const SERVICE_LIFT_NORMS: ReadonlyArray<{
  key: ServiceLiftNormMode;
  label: string;
  shortLabel: string;
}> = [
  { key: "en81_44", label: "EN 81-44", shortLabel: "EN 81-44" },
  { key: "standard", label: "Standard (Non-EN81-44)", shortLabel: "Standard" },
  { key: "us", label: "US (UL / ASME)", shortLabel: "US" },
  { key: "nz_au", label: "NZ / AU", shortLabel: "NZ/AU" },
];

export type ServiceLiftAddonKey =
  | "signalingAndSound"
  | "emergencyPullCord"
  | "callFunction";

export interface ServiceLiftAddonPrices {
  signalingAndSound: number | null;
  emergencyPullCord: number | null;
  callFunction: number | null;
}

export interface ServiceLiftPriceConfig {
  baseStandard: number | null;
  baseEn8144: number | null;
  baseUs?: number | null;
  baseNzAu?: number | null;
  signalingAndSound: number | null;
  emergencyPullCord: number | null;
  callFunction: number | null;
  usAddons?: ServiceLiftAddonPrices | null;
  nzAuAddons?: ServiceLiftAddonPrices | null;
}

export const SERVICE_LIFT_ADDONS: ReadonlyArray<{
  key: ServiceLiftAddonKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "signalingAndSound", label: "Signaling & Sound", shortLabel: "Signaling" },
  { key: "emergencyPullCord", label: "Emergency Pull Cord", shortLabel: "Pull Cord" },
  { key: "callFunction", label: "Call Function (Bottom & Top)", shortLabel: "Call Panel" },
];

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
  switch (normMode) {
    case "en81_44":
      return config.baseEn8144 ?? null;
    case "standard":
      return config.baseStandard ?? null;
    case "us":
      return config.baseUs ?? null;
    case "nz_au":
      return config.baseNzAu ?? null;
  }
}

/**
 * Computes the effective Service Lift price for a given norm ("en81_44" | "standard" | "us" | "nz_au")
 * and selected project add-ons.
 * Fail-closed: if the supplier does NOT offer the base lift for the selected norm on that tower,
 * returns isOffered = false and totalPrice = 0 (never quotes standalone add-ons as a complete lift).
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

  // Strict row-level isolation: US and NZ/AU norms only use add-ons explicitly quoted on their own Excel rows
  const addonSource: ServiceLiftAddonPrices | null =
    normMode === "us"
      ? (config.usAddons ?? null)
      : normMode === "nz_au"
        ? (config.nzAuAddons ?? null)
        : config;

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
}

export interface ServiceLiftProjectResolution {
  status: "resolved" | "customer_scope" | "out_of_scope_concrete";
  normMode: ServiceLiftNormMode;
  addons: ServiceLiftAddonKey[];
  requiredSupplierKeyword: "hailo" | "3s" | null;
  hasTcoData: boolean;
  summaryLabel: string;
}

export function isUsServiceLiftCountry(country: string | null | undefined): boolean {
  const norm = (country || "").trim().toLowerCase();
  return (
    norm === "us" ||
    norm === "usa" ||
    norm === "united states" ||
    norm === "united states of america"
  );
}

export function isNzAuServiceLiftCountry(country: string | null | undefined): boolean {
  const norm = (country || "").trim().toLowerCase();
  return (
    norm === "au" ||
    norm === "aus" ||
    norm === "australia" ||
    norm === "nz" ||
    norm === "nzl" ||
    norm === "new zealand"
  );
}

/**
 * Resolves the required Service Lift norm, optional add-ons, and mandatory supplier
 * for a project by combining Master Schedule Country + Project TCO specifications.
 */
export function resolveServiceLiftConfigForProject(
  projectCountry: string | null | undefined,
  tco: ServiceLiftTcoProjectInput | null | undefined
): ServiceLiftProjectResolution {
  const elevatorRaw = (tco?.elevatorSpec || "").trim();
  const optionNames = (tco?.activeOptionNames || []).filter(Boolean);
  const hasTcoData = Boolean(elevatorRaw) || optionNames.length > 0;

  if (/installed by the customer|supplied by procurement na/i.test(elevatorRaw)) {
    return {
      status: "customer_scope",
      normMode: "us",
      addons: [],
      requiredSupplierKeyword: null,
      hasTcoData: true,
      summaryLabel: "Customer / NA Scope (TCO)",
    };
  }

  if (/jaso\s*\(concrete tower/i.test(elevatorRaw)) {
    return {
      status: "out_of_scope_concrete",
      normMode: "en81_44",
      addons: [],
      requiredSupplierKeyword: null,
      hasTcoData: true,
      summaryLabel: "Concrete tower lift (Out of scope)",
    };
  }

  // 1. Determine base norm strictly from Country + explicit TCO compliance (no cross-norm fallback)
  let normMode: ServiceLiftNormMode = "en81_44";
  if (isUsServiceLiftCountry(projectCountry) || /\bcsa\b/i.test(elevatorRaw)) {
    normMode = "us";
  } else if (isNzAuServiceLiftCountry(projectCountry)) {
    normMode = "nz_au";
  }

  // 2. Extract active project add-ons from TCO activeOptions
  const addonSet = new Set<ServiceLiftAddonKey>();
  for (const rawOpt of optionNames) {
    const opt = rawOpt.toLowerCase();
    if (!opt.includes("lift") && !opt.includes("elevator")) continue;
    if (/signaling|signalling/.test(opt)) {
      addonSet.add("signalingAndSound");
    }
    if (/emergency\s+pull\s+ch?ord/.test(opt)) {
      addonSet.add("emergencyPullCord");
    }
    if (/call\s+function/.test(opt)) {
      addonSet.add("callFunction");
    }
  }
  const addons = SERVICE_LIFT_ADDONS.map((a) => a.key).filter((k) => addonSet.has(k));

  // 3. Determine mandatory supplier if specified in TCO (unless TCO explicitly says indifferent)
  let requiredSupplierKeyword: "hailo" | "3s" | null = null;
  if (elevatorRaw && !/indifferent/i.test(elevatorRaw)) {
    const hasHailo = /\bhailo\b/i.test(elevatorRaw);
    const has3s = /\b3s\b/i.test(elevatorRaw);
    if (hasHailo && !has3s) {
      requiredSupplierKeyword = "hailo";
    } else if (has3s && !hasHailo) {
      requiredSupplierKeyword = "3s";
    }
  }

  const normLabel = SERVICE_LIFT_NORMS.find((n) => n.key === normMode)?.shortLabel || "EN 81-44";
  const parts: string[] = [normLabel];
  if (addons.length > 0) {
    const shortAddons = SERVICE_LIFT_ADDONS.filter((a) => addons.includes(a.key)).map((a) => `+${a.shortLabel}`);
    parts.push(shortAddons.join(" "));
  }
  if (requiredSupplierKeyword) {
    parts.push(`Only ${requiredSupplierKeyword === "hailo" ? "Hailo" : "3S"}`);
  }

  return {
    status: "resolved",
    normMode,
    addons,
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
 * (Full Tower | Incoterm | Base Lift Standard | Base Lift EN81-44 | Base Lift US | Base Lift NZ/AU | Signaling & Sound | Emergency Pull Cord | Call Function).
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
    const usIdx = lowerCells.findIndex((c) => c.includes("base lift us"));
    const nzAuIdx = lowerCells.findIndex((c) => c.includes("base lift nz/au") || c.includes("base lift nz"));

    if (towerIdx >= 0 && (stdIdx >= 0 || enIdx >= 0 || usIdx >= 0 || nzAuIdx >= 0)) {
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
        const baseNzAuVal = nzAuIdx >= 0 ? parseSpacedEuroNumber(dRow[nzAuIdx]) : null;
        const sigVal = sigIdx >= 0 ? parseSpacedEuroNumber(dRow[sigIdx]) : null;
        const pullVal = pullIdx >= 0 ? parseSpacedEuroNumber(dRow[pullIdx]) : null;
        const callVal = callIdx >= 0 ? parseSpacedEuroNumber(dRow[callIdx]) : null;

        const liftPrices: ServiceLiftPriceConfig = {
          baseStandard: stdIdx >= 0 ? parseSpacedEuroNumber(dRow[stdIdx]) : null,
          baseEn8144: enIdx >= 0 ? parseSpacedEuroNumber(dRow[enIdx]) : null,
          baseUs: baseUsVal,
          baseNzAu: baseNzAuVal,
          signalingAndSound: sigVal,
          emergencyPullCord: pullVal,
          callFunction: callVal,
          usAddons: null,
          nzAuAddons:
            baseNzAuVal !== null
              ? {
                  signalingAndSound: sigVal,
                  emergencyPullCord: pullVal,
                  callFunction: callVal,
                }
              : null,
        };

        const hasAny =
          liftPrices.baseStandard !== null ||
          liftPrices.baseEn8144 !== null ||
          liftPrices.baseUs !== null ||
          liftPrices.baseNzAu !== null ||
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

  // 1. Direct normalized Full Tower match (verifying Col B family agrees with Col A to guard against Excel typos)
  const exactFull = sourceRows.find((r) => {
    if (normalizeFullTowerForComparison(r.fullName) !== msNormFull) return false;
    const rClean = r.shortTower.replace(/\s+(?:US|NZ\/AU)$/i, "").trim().toUpperCase();
    const rFam = parseTowerFamily(rClean);
    return !rFam || rFam.baseFamily === msFam.baseFamily;
  });
  if (exactFull) return exactFull;

  // 2. Match by shortTower / family, scoring frequency (50/60Hz), climate (NCV/CCV), and revision closeness
  const candidates = sourceRows
    .map((row, idx) => {
      const rowShortClean = row.shortTower.replace(/\s+(?:US|NZ\/AU)$/i, "").trim().toUpperCase();
      const rowFam = parseTowerFamily(rowShortClean);
      if (!rowFam || rowFam.baseFamily !== msFam.baseFamily) return null;

      // Prefer frequency/climate parsed from Full Name when present (guards against scrambled Col F/G in US rows)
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
      const baseOfferPenalty =
        row.liftPrices.baseEn8144 !== null ||
        row.liftPrices.baseStandard !== null ||
        (row.liftPrices.baseUs ?? null) !== null ||
        (row.liftPrices.baseNzAu ?? null) !== null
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
    "Edit Base Lift prices (Standard / EN81-44 / US / NZ-AU) and optional project add-ons in EUR. Leave blank where an option or tower is not offered. Upload back via Import Excel.",
  ];
  const headerRow: Array<string | number | null> = [
    "Full Tower",
    "Incoterm",
    "Base Lift Standard (EUR)",
    "Base Lift EN81-44 (EUR)",
    "Base Lift US (EUR)",
    "Base Lift NZ/AU (EUR)",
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
      lp?.baseUs ?? null,
      lp?.baseNzAu ?? null,
      lp?.signalingAndSound ?? null,
      lp?.emergencyPullCord ?? null,
      lp?.callFunction ?? null,
    ];
  });

  const instructionRows: Array<Array<string>> = [
    ["Column", "How to edit before re-uploading to VEGA"],
    ["Full Tower (Col A)", "Canonical Master Schedule tower name (includes 50Hz/60Hz and NCV/CCV climate variant)."],
    ["Incoterm (Col B)", "Standard ICC Incoterm (e.g. FCA, EXW, DAP)."],
    ["Base Lift Standard / EN81-44 / US / NZ-AU (Cols C–F)", "Base Service Lift price in EUR by regional standard without optional add-ons. Leave empty if not offered."],
    ["Project Add-ons — EN81-44 / NZ-AU (Cols G–I)", "Additional unit price in EUR for Signaling & Sound, Emergency Pull Cord, and Call Function (not applied to US lifts unless quoted on US rows)."],
  ];

  const columnWidths: Array<{ wch: number }> = [
    { wch: 46 },
    { wch: 11 },
    { wch: 24 },
    { wch: 24 },
    { wch: 22 },
    { wch: 22 },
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
