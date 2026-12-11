import { normalizeIncotermCode } from "./internals-country-matrix";

export type TowerDoorSecurityClass = "RC2" | "RC4";
export type TowerDoorPanicDevice =
  | "Panic Handle"
  | "Horizontal Panic Bar"
  | "Vertical Panic Bar";
export type TowerDoorLockType = "Single Lock" | "Double Lock";
export type TowerDoorScope = "Steel & Hybrid" | "Steel Only" | "Hybrid (Bögl)";

export type TowerDoorVariantCode =
  | "A1"
  | "A2"
  | "B1"
  | "B2"
  | "C1"
  | "C2"
  | "D1"
  | "D2"
  | "E1"
  | "E2"
  | "F1"
  | "F2"
  | "BOGL-STD"
  | "BOGL-OPT";

export interface TowerDoorVariantDef {
  code: TowerDoorVariantCode;
  canonicalLabel: string;
  securityClass: TowerDoorSecurityClass;
  panicDevice: TowerDoorPanicDevice;
  lockType: TowerDoorLockType;
  towerScope: TowerDoorScope;
  sortOrder: number;
}

/**
 * Official normalized Tower Door variants in Steel Towers scope (TS & TCS only).
 * Pure Concrete tower doors are explicitly out of Steel Towers scope and excluded.
 */
export const CANONICAL_TOWER_DOOR_VARIANTS: readonly TowerDoorVariantDef[] = [
  {
    code: "A1",
    canonicalLabel: "A1 - RC2, panic handle, single lock",
    securityClass: "RC2",
    panicDevice: "Panic Handle",
    lockType: "Single Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 1,
  },
  {
    code: "A2",
    canonicalLabel: "A2 - RC4, panic handle, single lock",
    securityClass: "RC4",
    panicDevice: "Panic Handle",
    lockType: "Single Lock",
    towerScope: "Steel Only",
    sortOrder: 2,
  },
  {
    code: "B1",
    canonicalLabel: "B1 - RC2, panic handle, double lock",
    securityClass: "RC2",
    panicDevice: "Panic Handle",
    lockType: "Double Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 3,
  },
  {
    code: "B2",
    canonicalLabel: "B2 - RC4, panic handle, double lock",
    securityClass: "RC4",
    panicDevice: "Panic Handle",
    lockType: "Double Lock",
    towerScope: "Steel Only",
    sortOrder: 4,
  },
  {
    code: "C1",
    canonicalLabel: "C1 - RC2, horizontal panic bar, single lock",
    securityClass: "RC2",
    panicDevice: "Horizontal Panic Bar",
    lockType: "Single Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 5,
  },
  {
    code: "C2",
    canonicalLabel: "C2 - RC4, horizontal panic bar, single lock",
    securityClass: "RC4",
    panicDevice: "Horizontal Panic Bar",
    lockType: "Single Lock",
    towerScope: "Steel Only",
    sortOrder: 6,
  },
  {
    code: "D1",
    canonicalLabel: "D1 - RC2, horizontal panic bar, double lock",
    securityClass: "RC2",
    panicDevice: "Horizontal Panic Bar",
    lockType: "Double Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 7,
  },
  {
    code: "D2",
    canonicalLabel: "D2 - RC4, horizontal panic bar, double lock",
    securityClass: "RC4",
    panicDevice: "Horizontal Panic Bar",
    lockType: "Double Lock",
    towerScope: "Steel Only",
    sortOrder: 8,
  },
  {
    code: "E1",
    canonicalLabel: "E1 - RC2, vertical panic bar, single lock",
    securityClass: "RC2",
    panicDevice: "Vertical Panic Bar",
    lockType: "Single Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 9,
  },
  {
    code: "E2",
    canonicalLabel: "E2 - RC4, vertical panic bar, single lock",
    securityClass: "RC4",
    panicDevice: "Vertical Panic Bar",
    lockType: "Single Lock",
    towerScope: "Steel Only",
    sortOrder: 10,
  },
  {
    code: "F1",
    canonicalLabel: "F1 - RC2, vertical panic bar, double lock",
    securityClass: "RC2",
    panicDevice: "Vertical Panic Bar",
    lockType: "Double Lock",
    towerScope: "Steel & Hybrid",
    sortOrder: 11,
  },
  {
    code: "F2",
    canonicalLabel: "F2 - RC4, vertical panic bar, double lock",
    securityClass: "RC4",
    panicDevice: "Vertical Panic Bar",
    lockType: "Double Lock",
    towerScope: "Steel Only",
    sortOrder: 12,
  },
  {
    code: "BOGL-STD",
    canonicalLabel: "Hybrid tower (Bögl) standard door: RC2, panic handle, single lock",
    securityClass: "RC2",
    panicDevice: "Panic Handle",
    lockType: "Single Lock",
    towerScope: "Hybrid (Bögl)",
    sortOrder: 13,
  },
  {
    code: "BOGL-OPT",
    canonicalLabel: "Hybrid tower (Bögl) optional door: RC2, panic handle, double lock",
    securityClass: "RC2",
    panicDevice: "Panic Handle",
    lockType: "Double Lock",
    towerScope: "Hybrid (Bögl)",
    sortOrder: 14,
  },
];

const VARIANT_BY_CODE = new Map<string, TowerDoorVariantDef>(
  CANONICAL_TOWER_DOOR_VARIANTS.map((v) => [v.code.toUpperCase(), v])
);

export function getTowerDoorVariantByCode(
  code: string | null | undefined
): TowerDoorVariantDef | null {
  if (!code) return null;
  const cleaned = code.trim().toUpperCase();
  const direct = VARIANT_BY_CODE.get(cleaned);
  if (direct) return direct;

  // Allow matching from full canonical label or Excel header containing the code (e.g. "Steel tower: C2 - RC4...")
  const codeMatch = cleaned.match(/\b([A-F][12])\b/);
  if (codeMatch) {
    return VARIANT_BY_CODE.get(codeMatch[1]) || null;
  }
  if (cleaned.includes("BÖGL") || cleaned.includes("BOGL") || cleaned.includes("BOEGL")) {
    if (cleaned.includes("OPT") || cleaned.includes("DOUBLE LOCK")) {
      return VARIANT_BY_CODE.get("BOGL-OPT") || null;
    }
    return VARIANT_BY_CODE.get("BOGL-STD") || null;
  }
  return null;
}

export type TowerDoorTcoResolutionStatus =
  | "resolved"
  | "pending_tco"
  | "incompatible_tcs_rc4"
  | "out_of_scope_concrete"
  | "unrecognized";

export interface TowerDoorTcoResolution {
  status: TowerDoorTcoResolutionStatus;
  variantCode: TowerDoorVariantCode | null;
  variant: TowerDoorVariantDef | null;
  rawText: string;
  warning: string | null;
}

function isTcsTowerModel(towerModel: string | null | undefined): boolean {
  if (!towerModel) return false;
  return /\bTCS\d+/i.test(towerModel);
}

/**
 * Normalizes a TCO `specs.doorLock` string into one of the 14 canonical TS/TCS Tower Door variants.
 * Strictly fail-closed:
 * - Never invents a default variant when TCO is missing, unspecified, or a generic placeholder.
 * - Explicitly flags Concrete tower doors as out of Steel Towers scope.
 * - Explicitly flags RC4 requested on a TCS hybrid tower as incompatible (RC4 is Steel Only).
 */
export function resolveTowerDoorVariantFromTco(
  rawDoorLock: string | null | undefined,
  towerModel?: string | null
): TowerDoorTcoResolution {
  const raw = String(rawDoorLock ?? "").trim();
  const lower = raw.toLowerCase();

  if (
    !raw ||
    lower === "-" ||
    lower === "not specified in tco" ||
    lower === "tower door variant" ||
    lower.includes("rc2 security cylinder & panic latch")
  ) {
    return {
      status: "pending_tco",
      variantCode: null,
      variant: null,
      rawText: raw,
      warning: "Tower door variant not specified in TCO.",
    };
  }

  // Concrete tower doors are out of Steel Towers scope
  if (lower.includes("concrete tower door") || lower.includes("padlock")) {
    return {
      status: "out_of_scope_concrete",
      variantCode: null,
      variant: null,
      rawText: raw,
      warning: "Concrete tower door is outside Steel Towers scope.",
    };
  }

  // Match explicit A1..F2 codes
  const codeMatch = raw.match(/\b([A-F][12])\b/i);
  if (codeMatch) {
    const def = VARIANT_BY_CODE.get(codeMatch[1].toUpperCase()) || null;
    if (def) {
      if (def.securityClass === "RC4" && isTcsTowerModel(towerModel)) {
        return {
          status: "incompatible_tcs_rc4",
          variantCode: def.code,
          variant: def,
          rawText: raw,
          warning: `${def.code} (${def.securityClass}) applies to Steel towers only — incompatible with TCS hybrid tower.`,
        };
      }
      return {
        status: "resolved",
        variantCode: def.code,
        variant: def,
        rawText: raw,
        warning: null,
      };
    }
  }

  // Match Bögl hybrid standard / optional door
  if (lower.includes("bögl") || lower.includes("bogl") || lower.includes("boegl")) {
    const isOpt = lower.includes("optional") || lower.includes("double lock");
    const def = VARIANT_BY_CODE.get(isOpt ? "BOGL-OPT" : "BOGL-STD")!;
    return {
      status: "resolved",
      variantCode: def.code,
      variant: def,
      rawText: raw,
      warning: null,
    };
  }

  // Fail-closed for legacy/non-standard strings (e.g. A0 - RC1 or free comments)
  return {
    status: "unrecognized",
    variantCode: null,
    variant: null,
    rawText: raw,
    warning: `Unrecognized TCO door specification: "${raw}". Manual buyer confirmation required.`,
  };
}

export type TowerDoorItemAvailability = "available" | "not_available" | "not_offered";

export interface ParsedTowerDoorOfferItem {
  variantCode: TowerDoorVariantCode;
  canonicalLabel: string;
  priceEur: number | null;
  availability: TowerDoorItemAvailability;
  incoterm: string;
}

export interface TowerDoorExcelParseResult {
  isTowerDoorFormat: boolean;
  detectedLayout: "vertical_template" | "horizontal_benchmark" | null;
  items: ParsedTowerDoorOfferItem[];
}

function parseExcelPrice(val: unknown): { price: number | null; isExplicitNotAvailable: boolean } {
  if (val === null || val === undefined) {
    return { price: null, isExplicitNotAvailable: false };
  }
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0
      ? { price: Math.round(val * 100) / 100, isExplicitNotAvailable: false }
      : { price: null, isExplicitNotAvailable: false };
  }
  const s = String(val).trim();
  if (!s || s === "-") return { price: null, isExplicitNotAvailable: false };
  const lower = s.toLowerCase();
  if (lower.includes("not available") || lower === "n/a" || lower === "na") {
    return { price: null, isExplicitNotAvailable: true };
  }
  if (lower.includes("not offered")) {
    return { price: null, isExplicitNotAvailable: false };
  }
  const cleaned = s.replace(/[^\d.,-]/g, "").trim();
  if (!cleaned) return { price: null, isExplicitNotAvailable: false };
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma) {
    normalized = cleaned.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = cleaned.replace(",", ".");
  }
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n > 0
    ? { price: Math.round(n * 100) / 100, isExplicitNotAvailable: false }
    : { price: null, isExplicitNotAvailable: false };
}

/**
 * Parses either:
 * 1) VEGA's clean vertical Tower Door template (1 row per variant A1..F2 / BOGL-STD / BOGL-OPT), or
 * 2) Horizontal benchmark spreadsheets (where columns represent A1..F2 variants, e.g. Hugo Dreves export).
 */
export function parseTowerDoorPricelistRows(
  rows: unknown[][],
  defaultIncoterm = "EXW"
): TowerDoorExcelParseResult {
  const safeDefaultInc = normalizeIncotermCode(defaultIncoterm);

  // Format 1: Vertical template (header row with "Variant Code" + price column)
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const row = rows[r] || [];
    const lowerCells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const codeIdx = lowerCells.findIndex(
      (c) => c === "variant code" || c === "door code" || c === "code"
    );
    const priceIdx = lowerCells.findIndex(
      (c) =>
        !c.includes("incoterm") &&
        (c.includes("offered price") || c.includes("price eur") || c === "price")
    );
    if (codeIdx >= 0 && priceIdx >= 0) {
      const incIdx = lowerCells.findIndex((c) => c.includes("incoterm"));
      const availIdx = lowerCells.findIndex((c) => c.includes("availability") || c.includes("status"));
      const parsedMap = new Map<TowerDoorVariantCode, ParsedTowerDoorOfferItem>();

      for (let i = r + 1; i < rows.length; i++) {
        const dataRow = rows[i] || [];
        const rawCode = String(dataRow[codeIdx] ?? "").trim();
        const def = getTowerDoorVariantByCode(rawCode);
        if (!def) continue;

        const incVal =
          incIdx >= 0 && dataRow[incIdx]
            ? normalizeIncotermCode(String(dataRow[incIdx]))
            : safeDefaultInc;
        const availRaw = availIdx >= 0 ? String(dataRow[availIdx] ?? "").trim().toLowerCase() : "";
        const { price, isExplicitNotAvailable } = parseExcelPrice(dataRow[priceIdx]);

        const availability: TowerDoorItemAvailability =
          price !== null
            ? "available"
            : isExplicitNotAvailable || availRaw.includes("not available")
              ? "not_available"
              : "not_offered";

        if (availability === "not_offered") continue;

        parsedMap.set(def.code, {
          variantCode: def.code,
          canonicalLabel: def.canonicalLabel,
          priceEur: price,
          availability,
          incoterm: incVal,
        });
      }

      if (parsedMap.size > 0) {
        return {
          isTowerDoorFormat: true,
          detectedLayout: "vertical_template",
          items: Array.from(parsedMap.values()),
        };
      }
    }
  }

  // Format 2: Horizontal benchmark (columns whose headers contain A1..F2 door specs)
  for (let r = 0; r < Math.min(rows.length, 6); r++) {
    const row = rows[r] || [];
    const variantCols: Array<{ colIdx: number; def: TowerDoorVariantDef; headerNotAvail: boolean }> = [];
    for (let c = 0; c < row.length; c++) {
      const header = String(row[c] ?? "").trim();
      if (!header) continue;
      const lower = header.toLowerCase();
      if (!lower.includes("rc2") && !lower.includes("rc4")) continue;
      const def = getTowerDoorVariantByCode(header);
      if (def) {
        variantCols.push({
          colIdx: c,
          def,
          headerNotAvail: lower.includes("not available"),
        });
      }
    }

    if (variantCols.length >= 4) {
      const firstDataRow = rows[r + 1] || [];
      const items: ParsedTowerDoorOfferItem[] = [];
      for (const vc of variantCols) {
        const { price, isExplicitNotAvailable } = parseExcelPrice(firstDataRow[vc.colIdx]);
        const availability: TowerDoorItemAvailability =
          price !== null
            ? "available"
            : vc.headerNotAvail || isExplicitNotAvailable
              ? "not_available"
              : "not_offered";
        if (availability === "not_offered") continue;
        items.push({
          variantCode: vc.def.code,
          canonicalLabel: vc.def.canonicalLabel,
          priceEur: price,
          availability,
          incoterm: safeDefaultInc,
        });
      }

      if (items.length > 0) {
        return {
          isTowerDoorFormat: true,
          detectedLayout: "horizontal_benchmark",
          items,
        };
      }
    }
  }

  return {
    isTowerDoorFormat: false,
    detectedLayout: null,
    items: [],
  };
}

export interface TowerDoorTemplateRowInput {
  variantCode: TowerDoorVariantCode;
  priceEur: number | null;
  availability: TowerDoorItemAvailability;
  incoterm?: string | null;
}

export interface TowerDoorTemplateWorkbookData {
  sheetRows: Array<Array<string | number | null>>;
  instructionRows: Array<Array<string>>;
  columnWidths: Array<{ wch: number }>;
}

export function buildTowerDoorTemplateSheetData(params: {
  supplierName: string;
  incoterm?: string | null;
  existingByCode: Map<string, TowerDoorTemplateRowInput>;
  generatedDate?: string;
}): TowerDoorTemplateWorkbookData {
  const dateStr = params.generatedDate || new Date().toISOString().split("T")[0];
  const defaultInc = normalizeIncotermCode(params.incoterm || "EXW");

  const titleRow: Array<string | number | null> = [
    "Nordex ERP (VEGA) — Tower Door Price List (TS & TCS Scope)",
    `Supplier: ${params.supplierName}`,
    "Currency: EUR",
    `Default Incoterm: ${defaultInc}`,
    `Generated: ${dateStr}`,
  ];
  const hintRow: Array<string | number | null> = [
    'Edit "Offered Price EUR" (numeric) or write "Not available" where a configuration is not manufactured. Leave blank for Not Offered. Upload back via Import Excel.',
  ];
  const headerRow: Array<string | number | null> = [
    "Variant Code",
    "Canonical TCO Variant",
    "Security",
    "Panic Device",
    "Lock Type",
    "Tower Scope",
    "Incoterm",
    "Offered Price EUR",
    "Availability",
  ];

  const dataRows: Array<Array<string | number | null>> = CANONICAL_TOWER_DOOR_VARIANTS.map((v) => {
    const existing = params.existingByCode.get(v.code);
    const inc = normalizeIncotermCode(existing?.incoterm || defaultInc);
    const avail = existing?.availability || "not_offered";
    const priceCell: string | number | null =
      existing && existing.priceEur !== null && existing.priceEur > 0
        ? Math.round(existing.priceEur * 100) / 100
        : avail === "not_available"
          ? "Not available"
          : null;
    const availLabel =
      avail === "available"
        ? "Available"
        : avail === "not_available"
          ? "Not available"
          : "Not offered";

    return [
      v.code,
      v.canonicalLabel,
      v.securityClass,
      v.panicDevice,
      v.lockType,
      v.towerScope,
      inc,
      priceCell,
      availLabel,
    ];
  });

  const instructionRows: Array<Array<string>> = [
    ["Column", "How to edit before re-uploading to VEGA"],
    ["Variant Code (Col A)", "Official TCO Tower Door code (A1–F2, BOGL-STD, BOGL-OPT). Keep exact codes so VEGA matches TCOs automatically."],
    ["Canonical TCO Variant (Col B)", "Standardized Nordex TCO specification (TS & TCS towers only; Concrete doors excluded)."],
    ["Incoterm (Col G)", "Standard ICC Incoterm: EXW, FCA, DAP, CPT, DDP."],
    ["Offered Price EUR (Col H)", 'Enter unit price in EUR (e.g. 1280), type "Not available" if supplier cannot manufacture it, or leave blank if not offered.'],
  ];

  const columnWidths: Array<{ wch: number }> = [
    { wch: 14 },
    { wch: 58 },
    { wch: 10 },
    { wch: 22 },
    { wch: 13 },
    { wch: 16 },
    { wch: 10 },
    { wch: 18 },
    { wch: 15 },
  ];

  return {
    sheetRows: [titleRow, hintRow, headerRow, ...dataRows],
    instructionRows,
    columnWidths,
  };
}
