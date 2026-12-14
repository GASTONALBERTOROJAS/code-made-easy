import {
  normalizeIncotermCode,
  parseTowerFamily,
  type MasterScheduleTowerEntry,
} from "./internals-country-matrix";

export type ServiceLiftNormMode = "en81_44" | "standard";

export type ServiceLiftAddonKey =
  | "signalingAndSound"
  | "emergencyPullCord"
  | "callFunction";

export interface ServiceLiftPriceConfig {
  baseStandard: number | null;
  baseEn8144: number | null;
  signalingAndSound: number | null;
  emergencyPullCord: number | null;
  callFunction: number | null;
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

/**
 * Computes the effective Service Lift price for a given norm ("en81_44" | "standard")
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

  const basePrice = normMode === "en81_44" ? config.baseEn8144 : config.baseStandard;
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

  for (const key of selectedAddons) {
    const addonVal = config[key];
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
 * (Full Tower | Incoterm | Base Lift Standard | Base Lift EN81-44 | Signaling & Sound | Emergency Pull Cord | Call Function).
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

    if (towerIdx >= 0 && (stdIdx >= 0 || enIdx >= 0)) {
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

        const liftPrices: ServiceLiftPriceConfig = {
          baseStandard: stdIdx >= 0 ? parseSpacedEuroNumber(dRow[stdIdx]) : null,
          baseEn8144: enIdx >= 0 ? parseSpacedEuroNumber(dRow[enIdx]) : null,
          signalingAndSound: sigIdx >= 0 ? parseSpacedEuroNumber(dRow[sigIdx]) : null,
          emergencyPullCord: pullIdx >= 0 ? parseSpacedEuroNumber(dRow[pullIdx]) : null,
          callFunction: callIdx >= 0 ? parseSpacedEuroNumber(dRow[callIdx]) : null,
        };

        const hasAny =
          liftPrices.baseStandard !== null ||
          liftPrices.baseEn8144 !== null ||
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

  // 1. Direct normalized Full Tower match
  const exactFull = sourceRows.find(
    (r) => normalizeFullTowerForComparison(r.fullName) === msNormFull
  );
  if (exactFull) return exactFull;

  // 2. Match by shortTower / family, scoring frequency (50/60Hz), climate (NCV/CCV), and revision closeness
  const msShortClean = msEntry.shortTower.trim().toUpperCase();
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  const candidates = sourceRows
    .map((row, idx) => {
      const rowShortClean = row.shortTower.replace(/\s+US$/i, "").trim().toUpperCase();
      const rowFam = parseTowerFamily(rowShortClean);
      if (!rowFam || rowFam.baseFamily !== msFam.baseFamily) return null;

      const rowIs60 = row.frequency.includes("60") || /\b60\s*HZ\b/i.test(row.fullName) || /\bUS$/i.test(row.shortTower);
      const rowIsCcv = row.climate === "CCV" || /\bCCV\b/i.test(row.fullName);
      const exactShort =
        rowShortClean === msShortClean ||
        rowShortClean.replace(/^TCS164B-/, "TCS164-") === msShortClean;

      const revDist = Math.abs((rowFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      const freqPenalty = rowIs60 === msIs60Hz ? 0 : 10;
      const climPenalty = rowIsCcv === msIsCcv ? 0 : 4;
      const subPenalty =
        msFam.subVariant && rowFam.subVariant !== msFam.subVariant ? 6 : 0;
      // Prefer candidates that actually offer a base lift (EN81-44 or Standard)
      const baseOfferPenalty =
        row.liftPrices.baseEn8144 !== null || row.liftPrices.baseStandard !== null ? 0 : 20;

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
    "Edit Base Lift prices (Standard / EN81-44) and optional project add-ons in EUR. Leave blank where an option or tower is not offered. Upload back via Import Excel.",
  ];
  const headerRow: Array<string | number | null> = [
    "Full Tower",
    "Incoterm",
    "Base Lift Standard (EUR)",
    "Base Lift EN81-44 (EUR)",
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
      lp?.signalingAndSound ?? null,
      lp?.emergencyPullCord ?? null,
      lp?.callFunction ?? null,
    ];
  });

  const instructionRows: Array<Array<string>> = [
    ["Column", "How to edit before re-uploading to VEGA"],
    ["Full Tower (Col A)", "Canonical Master Schedule tower name (includes 50Hz/60Hz and NCV/CCV climate variant)."],
    ["Incoterm (Col B)", "Standard ICC Incoterm (e.g. FCA, EXW, DAP)."],
    ["Base Lift Standard / EN81-44 (Cols C–D)", "Base Service Lift price in EUR without optional add-ons. Leave empty if not offered."],
    ["Project Add-ons (Cols E–G)", "Additional unit price in EUR for Signaling & Sound, Emergency Pull Cord, and Call Function (Bottom & Top)."],
  ];

  const columnWidths: Array<{ wch: number }> = [
    { wch: 46 },
    { wch: 11 },
    { wch: 24 },
    { wch: 24 },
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
