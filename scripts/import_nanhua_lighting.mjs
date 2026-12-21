/**
 * Import structured Nanhua Tower Lighting (LED) prices from the master Lift, Ladder & LED Excel
 * into PostgreSQL:
 *  - Sheet 1 ("Lift, ladder&LED"): Col P ("Nanhua EXW") -> flat EXW price across volume tiers
 *  - Sheet "Nanhua": Table 1 (< 5 sets) & Table 2 (>= 5 sets) -> FCA Shanghai + 17 DAP routes
 *    differentiated by Country and Tower Manufacturer, with Lead Time (days) and fixed FX
 *    conversion for USD-only Indonesia (Kenertec): 1 EUR = 7.87 CNY, 1 USD = 6.80 CNY.
 *
 * Consolidates Nanhua into a single active Tower Lighting pricelist linked to SUP-nanhua
 * without modifying any other supplier (Weidmuller, Wieland, etc.).
 *
 * Usage:
 *   node scripts/import_nanhua_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

const FX_EUR_CNY = 7.87;
const FX_USD_CNY = 6.8;

function convertUsdToEur(usd) {
  return Number(((usd * FX_USD_CNY) / FX_EUR_CNY).toFixed(2));
}

function parsePositiveNumber(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : null;
  }
  const s = String(val)
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, "")
    .replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized = s;
  if (lastComma > lastDot && lastDot >= 0) {
    // e.g. 1.234,56 (European decimal comma)
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma >= 0) {
    // e.g. 1,234.56 (US decimal dot)
    normalized = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // Comma only: "2,441" (thousands separator) vs "2,44" (decimal comma)
    if (/^\d{1,3}(?:,\d{3})+$/.test(s)) {
      normalized = s.replace(/,/g, "");
    } else {
      normalized = s.replace(",", ".");
    }
  } else if (lastDot >= 0 && /^\d{1,3}(?:\.\d{3})+$/.test(s)) {
    // Dot only with 3-digit thousands groups: "2.441"
    normalized = s.replace(/\./g, "");
  }
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function parseLeadTimeDays(val, fallbackDays) {
  if (val === null || val === undefined) return fallbackDays;
  const match = String(val).match(/(\d+(?:\.\d+)?)/);
  if (!match) return fallbackDays;
  const n = Math.round(Number(match[1]));
  return Number.isFinite(n) && n > 0 ? n : fallbackDays;
}

function normalizeFullTower(raw) {
  return String(raw || "")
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

function expandNanhuaTowerTokens(rawTowerCode) {
  const cleaned = String(rawTowerCode || "")
    .replace(/\u00a0/g, " ")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return [];

  const commaMatch = cleaned.match(/^([A-Z]+\d+[A-Z]?)-(\d{2}(?:,\d{2})+)$/);
  if (commaMatch) {
    const prefix = commaMatch[1];
    return commaMatch[2].split(",").map((rev) => `${prefix}-${rev}`);
  }

  const bareMatch = cleaned.match(/^(TS|TCS)(\d+[A-Z]?)$/);
  if (bareMatch) {
    return [`${bareMatch[1]}${bareMatch[2]}-00`];
  }

  return [cleaned];
}

function parseTowerFamily(rawTower) {
  const cleaned = String(rawTower || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  const withoutMarket = cleaned
    .replace(/\s+(?:US|UL|NZ\/AU)(?:\/CSA)?$/i, "")
    .replace(/\s+AT$/i, "")
    .replace(/\s*\(N\d+\)\s*/gi, "")
    .replace(/\s+/g, "")
    .trim();
  const m = withoutMarket.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;
  return {
    baseFamily: `${m[1].toUpperCase()}${m[2].replace(",", ".")}`,
    subVariant: (m[3] || "").toUpperCase(),
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
  };
}

/**
 * Classifies a Nanhua sheet column header into a canonical destination key, incoterm,
 * currency, and default lead time. Ignores CNY duplicate columns when a EUR column exists.
 */
function classifyNanhuaColumnHeader(rawHeader) {
  const text = String(rawHeader || "")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const lower = text.toLowerCase();
  const compact = lower.replace(/\s+/g, "");
  if (!compact) return null;

  const isEur = compact.includes("eur") || compact.includes("€");
  const isUsd = compact.includes("usd") || compact.includes("$");
  const isCny = compact.includes("cny") || compact.includes("rmb") || compact.includes("¥");

  // Indonesia Kenertec is quoted in USD only in Nanhua's sheet -> convert to EUR
  if (compact.includes("indonesia")) {
    if (!isUsd && !isEur) return null;
    return {
      key: "id_kenertec",
      incoterm: "DAP",
      currency: isEur ? "EUR" : "USD",
      defaultLeadTimeDays: 80,
      header: text,
    };
  }

  // Skip CNY/RMB/USD duplicate columns
  if (isCny || (isUsd && !isEur)) return null;

  // China domestic & FCA Shanghai have CNY/USD sibling columns without "(EUR)", so require isEur
  if (compact.includes("fca") && compact.includes("shanghai")) {
    if (!isEur) return null;
    return { key: "fca_shanghai", incoterm: "FCA", currency: "EUR", defaultLeadTimeDays: 50, header: text };
  }
  if (compact.includes("penglai") || compact.includes("dajin")) {
    if (!isEur) return null;
    return { key: "cn_penglai_dajin", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 50, header: text };
  }
  if (compact.includes("lianyungang")) {
    if (!isEur) return null;
    return { key: "cn_lianyungang_cswind", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 50, header: text };
  }
  if (compact.includes("shanghai") && !compact.includes("fca")) {
    if (!isEur) return null;
    return { key: "cn_shanghai_tsp", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 50, header: text };
  }

  // Istanbul has no currency tag in its header cell, and is EUR-only (formatted €)
  if (compact.includes("istanbul") || compact.includes("cimtas") || compact.includes("gemlik")) {
    return { key: "tr_istanbul_cimtas_cswind", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("bandirma") || compact.includes("gesbey") || compact.includes("ates")) {
    return { key: "tr_bandirma_gesbey_ates", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("vietnam") || compact.includes("cswindvt")) {
    if (!isEur) return null;
    return { key: "vn_cswind", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 112, header: text };
  }
  if (compact.includes("korea") || compact.includes("dongkuk") || compact.includes("win&p")) {
    if (!isEur) return null;
    return { key: "kr_dongkuk_winp", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 112, header: text };
  }
  if (compact.includes("portugal") || compact.includes("cswindpt")) {
    return { key: "pt_cswind", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("spain") || compact.includes("eiffage")) {
    return { key: "es_eiffage", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("greece") || compact.includes("emek")) {
    return { key: "gr_emek", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("germany") || compact.includes("kgw") || compact.includes("siag")) {
    return { key: "de_kgw_siag", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("usa") || (compact.includes("kenertec") && isEur)) {
    if (!isEur) return null;
    return { key: "us_kenertec", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 120, header: text };
  }
  if (compact.includes("denmark") || compact.includes("welcon")) {
    return { key: "dk_welcon", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 140, header: text };
  }
  if (compact.includes("poland") || compact.includes("baltic")) {
    return { key: "pl_baltic", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 110, header: text };
  }
  if (compact.includes("italy") || compact.includes("pugliese")) {
    return { key: "it_pugliese", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 120, header: text };
  }
  if (compact.includes("mexico") || compact.includes("windar")) {
    if (!isEur) return null;
    return { key: "mx_windar", incoterm: "DAP", currency: "EUR", defaultLeadTimeDays: 120, header: text };
  }

  return null;
}

function parseCliArgs(argv) {
  let filePath = process.env.TOWER_LIGHTING_EXCEL_PATH || "";
  let dryRun = false;
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--file" && argv[i + 1]) {
      filePath = argv[++i];
    } else if (!arg.startsWith("--") && !filePath) {
      filePath = arg;
    }
  }
  return { filePath, dryRun };
}

const { filePath, dryRun } = parseCliArgs(process.argv);
if (!filePath) {
  console.error("Usage: node scripts/import_nanhua_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]");
  process.exit(1);
}
if (!fs.existsSync(filePath)) {
  console.error(`File not found: ${filePath}`);
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL environment variable is required.");
  process.exit(1);
}

const wb = XLSX.readFile(filePath);

// 1. Parse Sheet 1 ("Lift, ladder&LED") for Nanhua EXW prices
const mainSheetName =
  wb.SheetNames.find((n) => n.toLowerCase().includes("lift") && n.toLowerCase().includes("led")) ||
  wb.SheetNames[0];
const mainRows = XLSX.utils.sheet_to_json(wb.Sheets[mainSheetName], { header: 1, defval: null });

let mainHeaderIdx = -1;
let colNanhuaExw = -1;
for (let r = 0; r < Math.min(15, mainRows.length); r++) {
  const row = mainRows[r] || [];
  const idx = row.findIndex((c) => {
    const s = String(c ?? "").toLowerCase().replace(/\s+/g, " ");
    return s.includes("nanhua") && s.includes("exw");
  });
  if (idx !== -1) {
    mainHeaderIdx = r;
    colNanhuaExw = idx;
    break;
  }
}
if (mainHeaderIdx === -1 || colNanhuaExw === -1) {
  console.error(`Could not locate "Nanhua EXW" column in sheet "${mainSheetName}".`);
  process.exit(1);
}

const exwRows = [];
for (let r = mainHeaderIdx + 1; r < mainRows.length; r++) {
  const row = mainRows[r] || [];
  const fullName = String(row[0] ?? "").trim();
  const shortTower = String(row[1] ?? "").trim();
  const exwEur = parsePositiveNumber(row[colNanhuaExw]);
  if (!fullName && !shortTower) continue;
  if (exwEur === null) continue;
  exwRows.push({
    fullName,
    shortTower,
    exwEur,
    frequency: String(row[5] ?? "").trim(),
    climate: String(row[6] ?? "").trim().toUpperCase(),
  });
}

// 2. Parse "Nanhua" sheet (Table 1: < 5 sets, Table 2: >= 5 sets)
const nanhuaSheetName = wb.SheetNames.find((n) => n.trim().toLowerCase() === "nanhua");
if (!nanhuaSheetName) {
  console.error('Could not find sheet "Nanhua" in workbook.');
  process.exit(1);
}
const nanhuaRows = XLSX.utils.sheet_to_json(wb.Sheets[nanhuaSheetName], { header: 1, defval: null });

// Locate header rows for both tables (rows that contain "Penglai" and "FCA Shanghai" or "Tower")
const tableHeaderIndices = [];
for (let r = 0; r < nanhuaRows.length; r++) {
  const row = nanhuaRows[r] || [];
  const joined = row.map((c) => String(c ?? "").toLowerCase()).join(" | ");
  if (joined.includes("penglai") && (joined.includes("shanghai") || joined.includes("istanbul"))) {
    tableHeaderIndices.push(r);
  }
}
if (tableHeaderIndices.length < 2) {
  console.error(`Expected 2 Nanhua volume tables (<5 and >=5), found ${tableHeaderIndices.length}.`);
  process.exit(1);
}

function parseNanhuaTable(headerRowIdx, endRowExclusive) {
  const headerRow = nanhuaRows[headerRowIdx] || [];
  const leadTimeRow = nanhuaRows[headerRowIdx + 1] || [];

  // Find tower column (usually index 1 = Col B)
  let colTower = headerRow.findIndex((c) => {
    const s = String(c ?? "").toLowerCase();
    return s.includes("tower") || s.includes("type");
  });
  if (colTower === -1) colTower = 1;

  const colDefs = [];
  for (let c = 0; c < headerRow.length; c++) {
    if (c === colTower) continue;
    const classified = classifyNanhuaColumnHeader(headerRow[c]);
    if (!classified) continue;
    // Avoid overwriting an already-mapped destination key
    if (colDefs.some((d) => d.key === classified.key)) continue;
    const leadTimeDays = parseLeadTimeDays(leadTimeRow[c], classified.defaultLeadTimeDays);
    colDefs.push({ ...classified, colIdx: c, leadTimeDays });
  }

  const rowsParsed = [];
  for (let r = headerRowIdx + 2; r < endRowExclusive; r++) {
    const row = nanhuaRows[r] || [];
    const rawTower = String(row[colTower] ?? "").trim();
    if (!rawTower) continue;
    if (/^(no\.?|item|tower|remark|note|for\s+orders|exchange|1\s+eur)/i.test(rawTower)) continue;

    const prices = {};
    for (const col of colDefs) {
      const rawPrice = parsePositiveNumber(row[col.colIdx]);
      if (rawPrice === null) continue;
      if (col.currency === "USD") {
        prices[col.key] = {
          priceEur: convertUsdToEur(rawPrice),
          incoterm: col.incoterm,
          leadTimeDays: col.leadTimeDays,
          currency: "USD",
          originalPrice: rawPrice,
        };
      } else {
        prices[col.key] = {
          priceEur: rawPrice,
          incoterm: col.incoterm,
          leadTimeDays: col.leadTimeDays,
          currency: "EUR",
        };
      }
    }

    if (Object.keys(prices).length === 0) continue;

    const tokens = expandNanhuaTowerTokens(rawTower);
    rowsParsed.push({
      excelRow: r + 1,
      rawTower,
      tokens,
      prices,
    });
  }

  return { colDefs, rowsParsed };
}

const t1Start = tableHeaderIndices[0];
const t2Start = tableHeaderIndices[1];
const tableLt5 = parseNanhuaTable(t1Start, t2Start - 1);
const tableGte5 = parseNanhuaTable(t2Start, nanhuaRows.length);

// Build token -> tier price maps
const lt5ByToken = new Map();
for (const row of tableLt5.rowsParsed) {
  for (const tok of row.tokens) {
    lt5ByToken.set(tok, { rawTower: row.rawTower, prices: row.prices });
  }
}
const gte5ByToken = new Map();
for (const row of tableGte5.rowsParsed) {
  for (const tok of row.tokens) {
    gte5ByToken.set(tok, { rawTower: row.rawTower, prices: row.prices });
  }
}

function matchExwForMsTower(msEntry) {
  const msNormFull = normalizeFullTower(msEntry.fullTower);
  const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);
  const msIsCcv = /\bCCV\b/i.test(msEntry.fullTower);
  const msShortClean = msEntry.shortTower.trim().toUpperCase().replace(/\s+/g, "");
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  // 1. Exact Full Tower match
  const exactFull = exwRows.find((r) => {
    if (normalizeFullTower(r.fullName) !== msNormFull) return false;
    const rFam = parseTowerFamily(r.shortTower);
    return !rFam || rFam.baseFamily === msFam.baseFamily;
  });
  if (exactFull) return exactFull.exwEur;

  // 2. Family match (exact short tower, or same baseFamily with closest revision — same logic as Service Lift)
  const candidates = [];
  for (let i = 0; i < exwRows.length; i++) {
    const r = exwRows[i];
    const rShortClean = r.shortTower
      .replace(/\s+(?:US|NZ\/AU|AT)$/i, "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "");
    const rFam = parseTowerFamily(rShortClean);
    if (!rFam || rFam.baseFamily !== msFam.baseFamily) continue;

    const sameShort =
      rShortClean === msShortClean ||
      `${rShortClean}-00` === msShortClean ||
      rShortClean === `${msShortClean}-00` ||
      rShortClean.replace(/^TCS164B-/, "TCS164-") === msShortClean ||
      msShortClean.replace(/^TCS164B-/, "TCS164-") === rShortClean;
    const revDist = Math.abs((rFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));

    const nameHas60 = /\b60\s*HZ\b/i.test(r.fullName);
    const nameHas50 = /\b50\s*HZ\b/i.test(r.fullName);
    const rIs60 = nameHas60 ? true : nameHas50 ? false : r.frequency.includes("60") || /\s+US$/i.test(r.shortTower);
    const nameHasCcv = /\bCCV\b/i.test(r.fullName);
    const nameHasNcv = /\bNCV\b/i.test(r.fullName);
    const rIsCcv = nameHasCcv ? true : nameHasNcv ? false : r.climate === "CCV";

    const penalty =
      (sameShort ? 0 : 12 + revDist) +
      (rIs60 === msIs60Hz ? 0 : 4) +
      (rIsCcv === msIsCcv ? 0 : 2) +
      (msFam.subVariant && rFam.subVariant !== msFam.subVariant ? 3 : 0);

    candidates.push({ exwEur: r.exwEur, penalty, idx: i });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.penalty !== b.penalty ? a.penalty - b.penalty : a.idx - b.idx));
  return candidates[0].exwEur;
}

function matchTierForMsTower(msShortTower, tierMap) {
  const clean = String(msShortTower || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");
  if (!clean) return null;

  // 1. Exact token match (e.g. TS105-01, TS133-00, TCS164-00)
  if (tierMap.has(clean)) {
    return tierMap.get(clean);
  }

  // 2. Strip optional B/N sub-variant if exact token not present (e.g. TCS164B-00 -> TCS164-00)
  const noSub = clean.replace(/^(TCS|TS)(\d+)[BN](-\d+)$/, "$1$2$3");
  if (noSub !== clean && tierMap.has(noSub)) {
    return tierMap.get(noSub);
  }

  // 3. Same exact baseFamily (e.g. TS105) closest revision ONLY if another revision of same family exists in Nanhua table
  const msFam = parseTowerFamily(clean);
  if (!msFam) return null;

  let best = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const [tok, val] of tierMap.entries()) {
    const tFam = parseTowerFamily(tok);
    if (!tFam || tFam.baseFamily !== msFam.baseFamily) continue;
    const dist = Math.abs((tFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
    if (dist < bestDist) {
      bestDist = dist;
      best = val;
    }
  }
  return best;
}

async function run() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    const msRes = await client.query(`
      SELECT DISTINCT
        TRIM("Full Tower") AS full_tower
      FROM "03_entrega".db_master_schedule
      WHERE "Full Tower" IS NOT NULL AND TRIM("Full Tower") <> ''
      ORDER BY TRIM("Full Tower")
    `);

    const msEntries = msRes.rows.map((r) => {
      const fullTower = String(r.full_tower || "").trim();
      const shortMatch = fullTower.match(/\b((?:TCS|TS|TC|R)\d+(?:[.,]\d+)?[BN]?(?:-\d+(?:opt)?)?)\b/i);
      const shortTower = shortMatch ? shortMatch[1].toUpperCase() : fullTower;
      return {
        shortTower,
        fullTower,
      };
    });

    const matchedItems = [];
    const unmatchedMsTowers = [];
    const usedNanhuaTokens = new Set();

    for (const ms of msEntries) {
      const exwEur = matchExwForMsTower(ms);
      const lt5Match = matchTierForMsTower(ms.shortTower, lt5ByToken);
      const gte5Match = matchTierForMsTower(ms.shortTower, gte5ByToken);

      if (lt5Match) {
        for (const t of expandNanhuaTowerTokens(lt5Match.rawTower)) usedNanhuaTokens.add(t);
      }
      if (gte5Match) {
        for (const t of expandNanhuaTowerTokens(gte5Match.rawTower)) usedNanhuaTokens.add(t);
      }

      if (exwEur === null && !lt5Match && !gte5Match) {
        unmatchedMsTowers.push(`${ms.shortTower} | ${ms.fullTower}`);
        continue;
      }

      const lt5Prices = lt5Match?.prices || {};
      const gte5Prices = gte5Match?.prices || {};
      const hasDapOrFca = Object.keys(lt5Prices).length > 0 || Object.keys(gte5Prices).length > 0;

      const representativePrice =
        gte5Prices["de_kgw_siag"]?.priceEur ??
        lt5Prices["de_kgw_siag"]?.priceEur ??
        gte5Prices["es_eiffage"]?.priceEur ??
        exwEur ??
        Object.values(gte5Prices)[0]?.priceEur ??
        Object.values(lt5Prices)[0]?.priceEur ??
        0;

      matchedItems.push({
        towerModel: ms.shortTower,
        fullTowerName: ms.fullTower,
        exwEur,
        representativePrice: Number(representativePrice.toFixed(2)),
        incoterm: hasDapOrFca ? "DAP" : "EXW",
        lightingPrices: {
          exwEur,
          tiers: {
            lt5: lt5Prices,
            gte5: gte5Prices,
          },
        },
      });
    }

    const unusedNanhuaRows = [];
    for (const row of tableLt5.rowsParsed) {
      if (!row.tokens.some((t) => usedNanhuaTokens.has(t))) {
        unusedNanhuaRows.push(row.rawTower);
      }
    }

    console.log("=== Nanhua Tower Lighting Import Summary ===");
    console.log(`Excel Main Sheet: ${mainSheetName} (Col ${colNanhuaExw + 1} Nanhua EXW: ${exwRows.length} rows)`);
    console.log(`Excel Nanhua Sheet: T1 (<5) = ${tableLt5.rowsParsed.length} rows, ${tableLt5.colDefs.length} destinations`);
    console.log(`Excel Nanhua Sheet: T2 (>=5) = ${tableGte5.rowsParsed.length} rows, ${tableGte5.colDefs.length} destinations`);
    console.log("Detected T1 Destinations:");
    for (const d of tableLt5.colDefs) {
      console.log(`  - Col ${d.colIdx + 1}: ${d.key} [${d.incoterm}, ${d.currency}, L/T ${d.leadTimeDays}d] <= "${d.header}"`);
    }
    console.log(`Master Schedule distinct Full Towers: ${msEntries.length}`);
    console.log(`Matched MS Towers (with EXW and/or DAP): ${matchedItems.length}`);
    console.log(`  - With EXW: ${matchedItems.filter((i) => i.exwEur !== null).length}`);
    console.log(`  - With <5 DAP/FCA: ${matchedItems.filter((i) => Object.keys(i.lightingPrices.tiers.lt5).length > 0).length}`);
    console.log(`  - With >=5 DAP/FCA: ${matchedItems.filter((i) => Object.keys(i.lightingPrices.tiers.gte5).length > 0).length}`);
    console.log(`Unmatched MS Towers (fail-closed excluded): ${unmatchedMsTowers.length}`);
    if (unmatchedMsTowers.length > 0) {
      console.log("  Sample unmatched MS towers:", unmatchedMsTowers.slice(0, 15));
    }
    console.log(`Nanhua Excel towers not in Master Schedule (excluded): ${unusedNanhuaRows.length}`, unusedNanhuaRows);

    const sampleItem = matchedItems.find(
      (i) => i.exwEur !== null && Object.keys(i.lightingPrices.tiers.lt5).length >= 15,
    );
    if (sampleItem) {
      console.log("Sample matched item:", {
        towerModel: sampleItem.towerModel,
        fullTowerName: sampleItem.fullTowerName,
        exwEur: sampleItem.exwEur,
        lt5_de: sampleItem.lightingPrices.tiers.lt5["de_kgw_siag"],
        gte5_de: sampleItem.lightingPrices.tiers.gte5["de_kgw_siag"],
        lt5_id_kenertec: sampleItem.lightingPrices.tiers.lt5["id_kenertec"],
        gte5_id_kenertec: sampleItem.lightingPrices.tiers.gte5["id_kenertec"],
      });
    }

    if (dryRun) {
      console.log("\n[DRY RUN] No database changes were applied.");
      return;
    }

    // Live transactional upsert into PostgreSQL (strictly Nanhua in Tower Lighting)
    await client.query("BEGIN");

    // Ensure SUP-nanhua exists
    const supCheck = await client.query(
      `SELECT id FROM "03_entrega".db_internals_suppliers WHERE id = $1 OR lower(name) LIKE '%nanhua%' LIMIT 1`,
      ["SUP-nanhua"],
    );
    const supplierId = supCheck.rows[0]?.id || "SUP-nanhua";

    // Remove legacy split Nanhua pricelists in Tower Lighting ONLY (never touch Wieland / Weidmuller)
    const oldNanhuaPls = await client.query(
      `SELECT id, supplier_name, incoterm FROM "03_entrega".db_internals_pricelists
       WHERE lower(category) IN ('tower lighting', 'lighting')
         AND lower(supplier_name) LIKE '%nanhua%'`,
    );
    const targetPlId = "PL-2027-nanhua-tower-lighting";

    for (const pl of oldNanhuaPls.rows) {
      await client.query(
        `DELETE FROM "03_entrega".db_internals_pricelist_items WHERE pricelist_id = $1`,
        [pl.id],
      );
      if (pl.id !== targetPlId) {
        await client.query(
          `DELETE FROM "03_entrega".db_internals_pricelists WHERE id = $1`,
          [pl.id],
        );
      }
    }

    // Upsert the single unified Nanhua Tower Lighting pricelist
    await client.query(
      `INSERT INTO "03_entrega".db_internals_pricelists (
         id, supplier_id, supplier_name, supplier_country, category, year, round,
         currency, status, is_awarded, awarded_sow, incoterm, production_time_weeks,
         notes, updated_at
       ) VALUES (
         $1, $2, 'Nanhua', 'China', 'Tower Lighting', 2027, 'Round 1',
         'EUR', 'active', false, 0, 'DAP', 7,
         $3, NOW()
       )
       ON CONFLICT (id) DO UPDATE SET
         supplier_id = EXCLUDED.supplier_id,
         supplier_name = EXCLUDED.supplier_name,
         supplier_country = EXCLUDED.supplier_country,
         category = EXCLUDED.category,
         year = EXCLUDED.year,
         currency = EXCLUDED.currency,
         status = 'active',
         incoterm = 'DAP',
         production_time_weeks = 7,
         notes = EXCLUDED.notes,
         updated_at = NOW()`,
      [
        targetPlId,
        supplierId,
        "Unified Nanhua Tower Lighting pricelist: EXW (flat) + FCA Shanghai & 17 DAP Country/TM routes for <5 sets and >=5 sets (FX: 1 EUR=7.87 CNY, 1 USD=6.80 CNY).",
      ],
    );

    // Clear existing items on targetPlId just in case and bulk insert matched MS towers
    await client.query(
      `DELETE FROM "03_entrega".db_internals_pricelist_items WHERE pricelist_id = $1`,
      [targetPlId],
    );

    for (const item of matchedItems) {
      const id = crypto.randomUUID();
      await client.query(
        `INSERT INTO "03_entrega".db_internals_pricelist_items (
           id, pricelist_id, tower_model, full_tower_name, component_name,
           norm, cu_content_kg, hollow_price, unit_price_exw, freight_cost,
           tariff_rate, quantity, incoterm, lighting_prices,
           sales_price_dap_germany, sales_price_dap_spain,
           sales_price_dap_turkey, sales_price_dap_china
         ) VALUES (
           $1, $2, $3, $4, 'Tower Lighting',
           'IEC', 0, $5, $6, 0,
           0, 1, $7, $8::jsonb,
           $9, $10, $11, $12
         )`,
        [
          id,
          targetPlId,
          item.towerModel,
          item.fullTowerName,
          item.representativePrice,
          item.exwEur,
          item.incoterm,
          JSON.stringify(item.lightingPrices),
          item.lightingPrices.tiers.gte5["de_kgw_siag"]?.priceEur ??
            item.lightingPrices.tiers.lt5["de_kgw_siag"]?.priceEur ??
            null,
          item.lightingPrices.tiers.gte5["es_eiffage"]?.priceEur ??
            item.lightingPrices.tiers.lt5["es_eiffage"]?.priceEur ??
            null,
          item.lightingPrices.tiers.gte5["tr_istanbul_cimtas_cswind"]?.priceEur ??
            item.lightingPrices.tiers.lt5["tr_istanbul_cimtas_cswind"]?.priceEur ??
            null,
          item.lightingPrices.tiers.gte5["cn_penglai_dajin"]?.priceEur ??
            item.lightingPrices.tiers.lt5["cn_penglai_dajin"]?.priceEur ??
            null,
        ],
      );
    }

    await client.query("COMMIT");
    console.log(`\nCommitted ${matchedItems.length} Master Schedule towers into ${targetPlId}.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
