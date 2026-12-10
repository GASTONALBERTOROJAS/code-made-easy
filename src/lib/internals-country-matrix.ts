export interface CountryPriceEntry {
  price: number;
  incoterm: string;
}

export type CountryPricesMap = Record<string, CountryPriceEntry>;

export const CANONICAL_MATRIX_COUNTRIES = [
  "Germany",
  "Poland",
  "Spain",
  "Czech Republic",
  "Denmark",
  "Portugal",
  "Italy",
  "Turkey",
  "Greece",
  "China",
  "Indonesia",
  "Vietnam",
  "USA",
  "Canada",
  "Mexico",
] as const;

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  germany: "Germany",
  deutschland: "Germany",
  de: "Germany",
  deu: "Germany",
  "deu/dnk": "Germany",
  poland: "Poland",
  polen: "Poland",
  pl: "Poland",
  pol: "Poland",
  spain: "Spain",
  spanien: "Spain",
  es: "Spain",
  esp: "Spain",
  "esp/prt": "Spain",
  "czech republic": "Czech Republic",
  czechia: "Czech Republic",
  "czech rep": "Czech Republic",
  cz: "Czech Republic",
  cze: "Czech Republic",
  denmark: "Denmark",
  daenemark: "Denmark",
  "dänemark": "Denmark",
  dk: "Denmark",
  dnk: "Denmark",
  portugal: "Portugal",
  pt: "Portugal",
  prt: "Portugal",
  italy: "Italy",
  italien: "Italy",
  it: "Italy",
  ita: "Italy",
  turkey: "Turkey",
  tuerkei: "Turkey",
  "türkei": "Turkey",
  "türkiye": "Turkey",
  tr: "Turkey",
  tur: "Turkey",
  greece: "Greece",
  griechenland: "Greece",
  gr: "Greece",
  grc: "Greece",
  china: "China",
  cn: "China",
  chn: "China",
  indonesia: "Indonesia",
  indonesien: "Indonesia",
  id: "Indonesia",
  idn: "Indonesia",
  vietnam: "Vietnam",
  vn: "Vietnam",
  vnm: "Vietnam",
  usa: "USA",
  "united states": "USA",
  us: "USA",
  canada: "Canada",
  kanada: "Canada",
  ca: "Canada",
  can: "Canada",
  mexico: "Mexico",
  mexiko: "Mexico",
  mx: "Mexico",
  mex: "Mexico",
};

export const STANDARD_INCOTERMS = [
  "EXW",
  "FCA",
  "CPT",
  "CIP",
  "DAP",
  "DPU",
  "DDP",
  "FAS",
  "FOB",
  "CFR",
  "CIF",
] as const;

export type StandardIncoterm = (typeof STANDARD_INCOTERMS)[number] | "TBD";

export function normalizeIncotermCode(raw: string | null | undefined): StandardIncoterm {
  if (!raw) return "TBD";
  const cleaned = raw.trim().toUpperCase();
  if (
    !cleaned ||
    cleaned === "N.N." ||
    cleaned === "N/A" ||
    cleaned === "NN" ||
    cleaned === "-" ||
    cleaned === "TBD"
  ) {
    return "TBD";
  }
  const firstToken = cleaned.split(/[\s\-/,;:]+/)[0];
  if ((STANDARD_INCOTERMS as readonly string[]).includes(firstToken)) {
    return firstToken as StandardIncoterm;
  }
  for (const code of STANDARD_INCOTERMS) {
    if (new RegExp(`\\b${code}\\b`).test(cleaned)) {
      return code;
    }
  }
  return "TBD";
}

export interface MasterScheduleTowerEntry {
  shortTower: string;
  fullTower: string;
}

const US_CSA_SUFFIX_RE = /\s+(US|UL)\/CSA$/i;

interface ParsedTowerFamily {
  baseFamily: string;       // e.g. "TS162", "TCS164", "TCS179"
  subVariant: string;       // e.g. "B" or "N" for TCS179B / TCS179N, "" otherwise
  revisionNum: number | null; // e.g. 0 for -00, 1 for -01, null if no -XX revision
  hasAtSuffix: boolean;
  isUsCsa: boolean;
}

/**
 * Parses a tower short identifier (Excel or Master Schedule) into its base family
 * and revision metadata so similar revisions (e.g. TS162-00 <-> TS162-01, TS100 <-> TS100-00,
 * TCS162B <-> TCS162-00, TCS179N-00 <-> TCS179N-03) can be matched deterministically.
 */
export function parseTowerFamily(rawTower: string): ParsedTowerFamily | null {
  const cleaned = rawTower.replace(/\u00a0/g, " ").trim();
  if (!cleaned) return null;
  const isUsCsa = US_CSA_SUFFIX_RE.test(cleaned);
  const withoutUs = cleaned.replace(US_CSA_SUFFIX_RE, "").trim();
  const hasAtSuffix = /\bAT$/i.test(withoutUs);
  const withoutAt = withoutUs.replace(/\s+AT$/i, "").replace(/\s*\(N\d+\)\s*/gi, "").trim();

  // Match e.g. TCS164B-01, TCS179N-03, TCS162B, TS162-00, TS100, TS107,5, TC100N, R70
  const m = withoutAt.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;

  const prefix = m[1].toUpperCase();
  const height = m[2].replace(",", ".");
  const subVariant = (m[3] || "").toUpperCase();
  const revisionNum = m[4] !== undefined ? parseInt(m[4], 10) : null;

  return {
    baseFamily: `${prefix}${height}`,
    subVariant,
    revisionNum,
    hasAtSuffix,
    isUsCsa,
  };
}

export interface BatchMasterScheduleMatch<T> {
  item: T;
  msEntry: MasterScheduleTowerEntry;
  matchType: "exact" | "similar_revision";
}

export interface BatchMasterScheduleResult<T> {
  matched: Array<BatchMasterScheduleMatch<T>>;
  /** Excel rows matched via exact OR similar-revision mapping (or absorbed by a sibling exact revision in the same family) */
  coveredExcelItems: T[];
  /** Excel rows whose tower family does NOT exist in Master Schedule at all */
  unmatchedExcelItems: T[];
  /** Master Schedule Full Towers that still have no matching tower family in the Excel */
  uncoveredMsTowers: MasterScheduleTowerEntry[];
}

/**
 * 2-pass deterministic Master Schedule matching for a batch of Excel rows:
 * - Pass 1 (Exact): locks every MS Full Tower with an exact shortTower / 60Hz / TCS164B match.
 * - Pass 2 (Similar revision): for MS Full Towers still uncovered after Pass 1, assigns the
 *   closest revision within the exact same tower family (e.g. TS100 -> TS100-00, TS90 -> TS90-00,
 *   TS106 -> TS106-01, TS142-02 -> TS142-03, TCS162B -> TCS162-00, TCS179N-00 -> TCS179N-03/04),
 *   respecting 50Hz vs 60Hz (US/CSA) and preferring matching sub-variant (B vs N).
 * Rows whose tower family does not exist in Master Schedule remain fail-closed in unmatchedExcelItems.
 */
export function resolveMasterScheduleBatchMatches<T extends { towerModel: string }>(
  excelItems: readonly T[],
  msPairs: readonly MasterScheduleTowerEntry[]
): BatchMasterScheduleResult<T> {
  const allExcelKeys = new Set(excelItems.map((it) => it.towerModel.replace(/\u00a0/g, " ").trim().toLowerCase()));
  const claimedFullTowers = new Set<string>();
  const matched: Array<BatchMasterScheduleMatch<T>> = [];
  const usedExcelIndices = new Set<number>();

  // Pass 1: Exact matches
  for (let i = 0; i < excelItems.length; i++) {
    const item = excelItems[i];
    const exactHits = matchExcelTowerToMasterSchedule(item.towerModel, msPairs, allExcelKeys);
    for (const msEntry of exactHits) {
      if (claimedFullTowers.has(msEntry.fullTower)) continue;
      claimedFullTowers.add(msEntry.fullTower);
      matched.push({ item, msEntry, matchType: "exact" });
      usedExcelIndices.add(i);
    }
  }

  // Pre-parse Excel families for Pass 2
  const parsedExcel = excelItems.map((item, idx) => ({
    idx,
    item,
    family: parseTowerFamily(item.towerModel),
  }));

  // Pass 2: Similar revision fallback for uncovered MS Full Towers
  const uncoveredMsTowers: MasterScheduleTowerEntry[] = [];
  for (const msEntry of msPairs) {
    if (claimedFullTowers.has(msEntry.fullTower)) continue;

    const msFam = parseTowerFamily(msEntry.shortTower);
    if (!msFam) {
      uncoveredMsTowers.push(msEntry);
      continue;
    }

    const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);

    const candidates = parsedExcel.filter((c) => {
      if (!c.family) return false;
      if (c.family.baseFamily !== msFam.baseFamily) return false;
      // 50Hz MS towers must never take a 60Hz US/CSA cable
      if (!msIs60Hz && c.family.isUsCsa) return false;
      return true;
    });

    if (candidates.length === 0) {
      uncoveredMsTowers.push(msEntry);
      continue;
    }

    // Score candidates: prefer frequency match, exact subVariant (B/N), exact revision, then closest revision
    candidates.sort((a, b) => {
      const fa = a.family!;
      const fb = b.family!;

      // 1. For 60Hz MS towers, prefer US/CSA rows
      if (msIs60Hz) {
        if (fa.isUsCsa !== fb.isUsCsa) return fa.isUsCsa ? -1 : 1;
      }

      // 2. Match subVariant (e.g. TCS179N vs TCS179B)
      const subA = msFam.subVariant ? (fa.subVariant === msFam.subVariant ? 0 : 1) : (fa.subVariant === "B" ? 0 : 1);
      const subB = msFam.subVariant ? (fb.subVariant === msFam.subVariant ? 0 : 1) : (fb.subVariant === "B" ? 0 : 1);
      if (subA !== subB) return subA - subB;

      // 3. Revision distance (smallest numeric delta wins)
      const revA = fa.revisionNum ?? 0;
      const revB = fb.revisionNum ?? 0;
      const targetRev = msFam.revisionNum ?? 0;
      const distA = Math.abs(revA - targetRev);
      const distB = Math.abs(revB - targetRev);
      if (distA !== distB) return distA - distB;

      // 4. Prefer non-AT over AT if MS is not AT, and vice versa
      if (fa.hasAtSuffix !== fb.hasAtSuffix) {
        return fa.hasAtSuffix === msFam.hasAtSuffix ? -1 : 1;
      }

      return a.idx - b.idx;
    });

    const winner = candidates[0];
    claimedFullTowers.add(msEntry.fullTower);
    matched.push({ item: winner.item, msEntry, matchType: "similar_revision" });
    usedExcelIndices.add(winner.idx);
  }

  // Determine which Excel rows belong to a tower family present in Master Schedule vs truly absent
  const msBaseFamilies = new Set(
    msPairs.map((p) => parseTowerFamily(p.shortTower)?.baseFamily).filter((f): f is string => Boolean(f))
  );

  const coveredExcelItems: T[] = [];
  const unmatchedExcelItems: T[] = [];
  for (let i = 0; i < excelItems.length; i++) {
    const item = excelItems[i];
    const fam = parseTowerFamily(item.towerModel);
    if (usedExcelIndices.has(i) || (fam && msBaseFamilies.has(fam.baseFamily))) {
      coveredExcelItems.push(item);
    } else {
      unmatchedExcelItems.push(item);
    }
  }

  return {
    matched,
    coveredExcelItems,
    unmatchedExcelItems,
    uncoveredMsTowers,
  };
}

/**
 * Matches an Excel tower identifier strictly against canonical Master Schedule (Tower, Full Tower) pairs.
 * - Direct exact match on canonical Full Tower (re-imports from VEGA templates)
 * - Exact match on Master Schedule short Tower (splitting 50HZ vs 60HZ when a US/CSA sibling exists)
 * - US/CSA or UL/CSA Excel entries only match 60HZ Master Schedule Full Towers for that exact base tower
 * - Canonical TCS164B-0x (N2x) notation maps strictly to TCS164-0x (N2x) with identical revision/variant
 * Returns [] when no exact Master Schedule equivalent exists (fail-closed, never falls back to another revision).
 */
export function matchExcelTowerToMasterSchedule(
  excelTower: string,
  msPairs: readonly MasterScheduleTowerEntry[],
  allExcelTowers?: ReadonlySet<string>
): MasterScheduleTowerEntry[] {
  const raw = excelTower.trim();
  if (!raw || msPairs.length === 0) return [];
  const rawLower = raw.toLowerCase();

  // 1. Direct exact match against canonical Full Tower
  const directFull = msPairs.filter((p) => p.fullTower.trim().toLowerCase() === rawLower);
  if (directFull.length > 0) return directFull;

  // 2. US/CSA or UL/CSA suffix -> must match exact base shortTower on 60HZ Full Towers only
  if (US_CSA_SUFFIX_RE.test(raw)) {
    const base = raw.replace(US_CSA_SUFFIX_RE, "").trim().toLowerCase();
    return msPairs.filter(
      (p) =>
        p.shortTower.trim().toLowerCase() === base &&
        /\b60\s*HZ\b/i.test(p.fullTower)
    );
  }

  // 3. Exact shortTower match
  const exactShort = msPairs.filter((p) => p.shortTower.trim().toLowerCase() === rawLower);
  if (exactShort.length > 0) {
    const hasUsCsaSibling =
      allExcelTowers !== undefined &&
      (allExcelTowers.has(`${rawLower} us/csa`) || allExcelTowers.has(`${rawLower} ul/csa`));
    if (hasUsCsaSibling) {
      const non60 = exactShort.filter((p) => !/\b60\s*HZ\b/i.test(p.fullTower));
      if (non60.length > 0) return non60;
    }
    return exactShort;
  }

  // 4. Canonical TCS164B-<rev> <-> TCS164-<rev> alias (exact revision & suffix match only)
  if (/^TCS164B-/i.test(raw)) {
    const canonicalShort = raw.replace(/^TCS164B-/i, "TCS164-").toLowerCase();
    const aliasMatches = msPairs.filter((p) => p.shortTower.trim().toLowerCase() === canonicalShort);
    if (aliasMatches.length > 0) return aliasMatches;
  }

  return [];
}

export function normalizeMatrixCountryName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const key = raw.trim().toLowerCase();
  return COUNTRY_NAME_ALIASES[key] || null;
}

export function resolveCountryPriceEntry(
  countryPrices: CountryPricesMap | null | undefined,
  destinationRegionOrCountry: string | null | undefined
): { country: string; price: number; incoterm: string } | null {
  if (!countryPrices || Object.keys(countryPrices).length === 0) return null;
  const canonical = normalizeMatrixCountryName(destinationRegionOrCountry) || destinationRegionOrCountry?.trim() || "";
  if (canonical && countryPrices[canonical] && countryPrices[canonical].price > 0) {
    return {
      country: canonical,
      price: countryPrices[canonical].price,
      incoterm: normalizeIncotermCode(countryPrices[canonical].incoterm),
    };
  }
  const ciHit = Object.entries(countryPrices).find(
    ([k, v]) => k.toLowerCase() === canonical.toLowerCase() && v && v.price > 0
  );
  if (ciHit) {
    return {
      country: ciHit[0],
      price: ciHit[1].price,
      incoterm: normalizeIncotermCode(ciHit[1].incoterm),
    };
  }
  return null;
}

export interface ParsedMultiCountryRow {
  towerModel: string;
  fullTowerName: string | null;
  sapCode: string | null;
  norm: string;
  countryPrices: CountryPricesMap;
  defaultPrice: number;
  defaultIncoterm: string;
  productionTimeMinWeeks: number | null;
  productionTimeMaxWeeks: number | null;
}

export function parseLeadTimeRange(raw: unknown): { min: number | null; max: number | null } {
  if (raw === null || raw === undefined) return { min: null, max: null };
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 104) {
    const v = Math.round(raw);
    return { min: v, max: v };
  }
  const s = String(raw).trim();
  if (!s) return { min: null, max: null };
  const rangeMatch = s.match(/(\d+)\s*[-–—]\s*(\d+)/);
  if (rangeMatch) {
    const a = parseInt(rangeMatch[1], 10);
    const b = parseInt(rangeMatch[2], 10);
    if (!Number.isNaN(a) && !Number.isNaN(b) && a >= 0 && b <= 104) {
      return { min: Math.min(a, b), max: Math.max(a, b) };
    }
  }
  const singleMatch = s.match(/\b(\d+)\b/);
  if (singleMatch) {
    const v = parseInt(singleMatch[1], 10);
    if (!Number.isNaN(v) && v >= 0 && v <= 104) {
      return { min: v, max: v };
    }
  }
  return { min: null, max: null };
}

export interface MultiCountryTemplateRowInput {
  fullTowerName: string;
  sapCode?: string | null;
  norm?: string | null;
  productionTimeMinWeeks?: number | null;
  productionTimeMaxWeeks?: number | null;
  countryPrices: CountryPricesMap;
}

export interface MultiCountryTemplateWorkbookData {
  priceListRows: Array<Array<string | number | null>>;
  instructionRows: Array<Array<string>>;
  columnWidths: Array<{ wch: number }>;
}

/**
 * Builds a clean, user-friendly, round-trip-editable multi-country Excel layout
 * (used for both direct Export Excel and Download Template in the Import modal).
 */
export function buildMultiCountryTemplateSheetData(params: {
  category: string;
  supplierName: string;
  countries: ReadonlyArray<{ country: string; incoterm: string }>;
  rows: ReadonlyArray<MultiCountryTemplateRowInput>;
  generatedDate?: string;
}): MultiCountryTemplateWorkbookData {
  const dateStr = params.generatedDate || new Date().toISOString().split("T")[0];
  const countries =
    params.countries.length > 0
      ? params.countries
      : CANONICAL_MATRIX_COUNTRIES.map((c) => ({ country: c, incoterm: "DAP" }));

  const titleRow: Array<string | number | null> = [
    `Nordex ERP (VEGA) — ${params.category} Price List`,
    `Supplier: ${params.supplierName}`,
    "Currency: EUR",
    `Generated: ${dateStr}`,
  ];
  const hintRow: Array<string | number | null> = [
    "Edit prices per country (EUR), SAP-No., Lead Time (e.g. 8-10 or 16-20), or Row 4 Incoterms (DAP/EXW/CPT/FCA/TBD), then upload back via Import Excel.",
  ];
  const headerRow: Array<string | number | null> = [
    "Full Tower",
    "SAP-No.",
    "Norm",
    "Lead Time (Weeks)",
    ...countries.map((c) => c.country),
  ];
  const incotermRow: Array<string | number | null> = [
    null,
    null,
    null,
    null,
    ...countries.map((c) => normalizeIncotermCode(c.incoterm)),
  ];

  const dataRows: Array<Array<string | number | null>> = params.rows.map((r) => {
    const leadStr =
      r.productionTimeMinWeeks != null && r.productionTimeMaxWeeks != null
        ? r.productionTimeMinWeeks === r.productionTimeMaxWeeks
          ? `${r.productionTimeMinWeeks}`
          : `${r.productionTimeMinWeeks}-${r.productionTimeMaxWeeks}`
        : "";
    return [
      r.fullTowerName,
      r.sapCode && r.sapCode !== "-" ? r.sapCode : "",
      (r.norm || "IEC").toUpperCase(),
      leadStr,
      ...countries.map((c) => {
        const entry = r.countryPrices[c.country];
        return entry && entry.price > 0 ? Math.round(entry.price * 100) / 100 : null;
      }),
    ];
  });

  const instructionRows: Array<Array<string>> = [
    ["Field / Row", "How to edit before re-uploading to VEGA"],
    ["Full Tower (Column A)", "Canonical Master Schedule tower name. Keep exact names so VEGA updates the right rows automatically."],
    ["SAP-No. (Column B)", "Nordex SAP material number (e.g. 8021615-00)."],
    ["Norm (Column C)", "Cable standard: IEC or UL."],
    ["Lead Time (Weeks) (Column D)", "Manufacturing lead time range (e.g. 8-10 for IEC, 16-20 for UL) or a single number of weeks."],
    ["Row 4 (Incoterms)", "Standard ICC Incoterm per destination country: DAP, EXW, CPT, FCA, DDP, or TBD."],
    ["Country Columns (E onwards)", "Unit price in EUR per tower set. Leave empty if not offered for that country."],
  ];

  const columnWidths: Array<{ wch: number }> = [
    { wch: 46 },
    { wch: 15 },
    { wch: 9 },
    { wch: 18 },
    ...countries.map((c) => ({ wch: Math.max(13, c.country.length + 3) })),
  ];

  return {
    priceListRows: [titleRow, hintRow, headerRow, incotermRow, ...dataRows],
    instructionRows,
    columnWidths,
  };
}

export interface MultiCountryParseResult {
  isMultiCountryFormat: boolean;
  countries: Array<{ country: string; incoterm: string }>;
  items: ParsedMultiCountryRow[];
  skippedObsoleteCount: number;
}

function parseNum(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
  if (val === null || val === undefined) return 0;
  const cleaned = String(val).replace(/[^\d.,-]/g, "").trim();
  if (!cleaned) return 0;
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
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/**
 * Detects and parses multi-country supplier price matrices (such as Lapp Network Cable MASTER sheet),
 * where a header row defines Tower, SAP-No., obsolete, and multiple Country columns,
 * followed by an optional Incoterm sub-header row right beneath the country names.
 */
export function parseMultiCountryPricelistRows(rows: unknown[][]): MultiCountryParseResult {
  let headerRowIdx = -1;
  let towerIdx = -1;
  let towerIsFullName = false;
  let sapIdx = -1;
  let normIdx = -1;
  let obsoleteIdx = -1;
  let leadTimeIdx = -1;
  let countryCols: Array<{ colIdx: number; country: string; incoterm: string }> = [];

  for (let r = 0; r < Math.min(rows.length, 12); r++) {
    const row = rows[r] || [];
    let tCol = -1;
    let tIsFull = false;
    let sCol = -1;
    let nCol = -1;
    let oCol = -1;
    let lCol = -1;
    const detectedCountries: Array<{ colIdx: number; country: string }> = [];

    for (let c = 0; c < row.length; c++) {
      const rawCell = String(row[c] ?? "").trim();
      if (!rawCell) continue;
      const lower = rawCell.toLowerCase();

      if (tCol < 0 && (lower === "full tower" || lower === "full tower name")) {
        tCol = c;
        tIsFull = true;
        continue;
      }
      if (tCol < 0 && (lower === "tower" || lower === "tower model")) {
        tCol = c;
        continue;
      }
      if (sCol < 0 && (lower.includes("sap-no") || lower.includes("sap no") || lower === "sap")) {
        sCol = c;
        continue;
      }
      if (nCol < 0 && lower === "norm") {
        nCol = c;
        continue;
      }
      if (oCol < 0 && lower === "obsolete") {
        oCol = c;
        continue;
      }
      if (lCol < 0 && (lower.includes("lead time") || lower.includes("production time"))) {
        lCol = c;
        continue;
      }

      const mappedCountry = normalizeMatrixCountryName(rawCell);
      if (mappedCountry && rawCell.length <= 24) {
        detectedCountries.push({ colIdx: c, country: mappedCountry });
      }
    }

    if (tCol >= 0 && detectedCountries.length >= 3) {
      headerRowIdx = r;
      towerIdx = tCol;
      towerIsFullName = tIsFull;
      sapIdx = sCol;
      normIdx = nCol;
      obsoleteIdx = oCol;
      leadTimeIdx = lCol;

      const subRow = rows[r + 1] || [];
      const subTowerEmpty = !String(subRow[tCol] ?? "").trim();
      countryCols = detectedCountries.map((dc) => {
        const rawInc = subTowerEmpty ? String(subRow[dc.colIdx] ?? "").trim() : "";
        return {
          colIdx: dc.colIdx,
          country: dc.country,
          incoterm: normalizeIncotermCode(rawInc),
        };
      });
      break;
    }
  }

  if (headerRowIdx < 0 || countryCols.length < 3) {
    return {
      isMultiCountryFormat: false,
      countries: [],
      items: [],
      skippedObsoleteCount: 0,
    };
  }

  const subRow = rows[headerRowIdx + 1] || [];
  const hasIncotermSubRow = !String(subRow[towerIdx] ?? "").trim();
  const dataStartIdx = hasIncotermSubRow ? headerRowIdx + 2 : headerRowIdx + 1;

  const items: ParsedMultiCountryRow[] = [];
  let skippedObsoleteCount = 0;

  for (let r = dataStartIdx; r < rows.length; r++) {
    const row = rows[r] || [];
    const towerModel = String(row[towerIdx] ?? "").trim();
    if (!towerModel || towerModel.toLowerCase().includes("total")) continue;

    if (obsoleteIdx >= 0) {
      const obsVal = String(row[obsoleteIdx] ?? "").trim().toLowerCase();
      if (obsVal === "x" || obsVal === "yes" || obsVal === "true" || obsVal === "1" || obsVal === "obsolete") {
        skippedObsoleteCount++;
        continue;
      }
    }

    const sapCode = sapIdx >= 0 && row[sapIdx] !== null && row[sapIdx] !== undefined
      ? String(row[sapIdx]).replace(/\u00a0/g, " ").trim() || null
      : null;
    const norm = normIdx >= 0 && row[normIdx] ? String(row[normIdx]).trim() : "IEC";
    const leadRange = leadTimeIdx >= 0 ? parseLeadTimeRange(row[leadTimeIdx]) : { min: null, max: null };

    const countryPrices: CountryPricesMap = {};
    for (const cc of countryCols) {
      const p = parseNum(row[cc.colIdx]);
      if (p > 0) {
        countryPrices[cc.country] = {
          price: p,
          incoterm: cc.incoterm,
        };
      }
    }

    if (Object.keys(countryPrices).length === 0) continue;

    const germanyEntry = countryPrices["Germany"] || Object.values(countryPrices)[0];

    items.push({
      towerModel,
      fullTowerName: towerIsFullName ? towerModel : null,
      sapCode,
      norm,
      countryPrices,
      defaultPrice: germanyEntry.price,
      defaultIncoterm: germanyEntry.incoterm,
      productionTimeMinWeeks: leadRange.min,
      productionTimeMaxWeeks: leadRange.max,
    });
  }

  return {
    isMultiCountryFormat: true,
    countries: countryCols.map((c) => ({ country: c.country, incoterm: c.incoterm })),
    items,
    skippedObsoleteCount,
  };
}
