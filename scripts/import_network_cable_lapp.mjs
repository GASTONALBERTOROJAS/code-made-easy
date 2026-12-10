/**
 * Import multi-country Lapp Network Cable price list Excel into PostgreSQL.
 *
 * Usage:
 *   node scripts/import_network_cable_lapp.mjs <path-to-lapp-network-cable.xlsx>
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

const COUNTRY_NAME_ALIASES = {
  germany: "Germany",
  poland: "Poland",
  spain: "Spain",
  "czech republic": "Czech Republic",
  denmark: "Denmark",
  portugal: "Portugal",
  italy: "Italy",
  turkey: "Turkey",
  greece: "Greece",
  china: "China",
  indonesia: "Indonesia",
  vietnam: "Vietnam",
  usa: "USA",
  canada: "Canada",
  mexico: "Mexico",
  mexiko: "Mexico",
};

const STANDARD_INCOTERMS = [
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
];

function normalizeIncoterm(raw) {
  if (!raw) return "TBD";
  const cleaned = String(raw).trim().toUpperCase();
  if (!cleaned || cleaned === "N.N." || cleaned === "N/A" || cleaned === "NN" || cleaned === "-" || cleaned === "TBD") {
    return "TBD";
  }
  const firstToken = cleaned.split(/[\s\-/,;:]+/)[0];
  if (STANDARD_INCOTERMS.includes(firstToken)) return firstToken;
  for (const code of STANDARD_INCOTERMS) {
    if (new RegExp(`\\b${code}\\b`).test(cleaned)) return code;
  }
  return "TBD";
}

const US_CSA_SUFFIX_RE = /\s+(US|UL)\/CSA$/i;

function matchExcelTowerToMasterSchedule(excelTower, msPairs, allExcelTowerKeys) {
  const raw = String(excelTower || "").trim();
  if (!raw || msPairs.length === 0) return [];
  const rawLower = raw.toLowerCase();

  const directFull = msPairs.filter((p) => p.fullTower.toLowerCase() === rawLower);
  if (directFull.length > 0) return directFull;

  if (US_CSA_SUFFIX_RE.test(raw)) {
    const base = raw.replace(US_CSA_SUFFIX_RE, "").trim().toLowerCase();
    return msPairs.filter(
      (p) => p.shortTower.toLowerCase() === base && /\b60\s*HZ\b/i.test(p.fullTower)
    );
  }

  const exactShort = msPairs.filter((p) => p.shortTower.toLowerCase() === rawLower);
  if (exactShort.length > 0) {
    const hasUsCsaSibling =
      allExcelTowerKeys.has(`${rawLower} us/csa`) || allExcelTowerKeys.has(`${rawLower} ul/csa`);
    if (hasUsCsaSibling) {
      const non60 = exactShort.filter((p) => !/\b60\s*HZ\b/i.test(p.fullTower));
      if (non60.length > 0) return non60;
    }
    return exactShort;
  }

  if (/^TCS164B-/i.test(raw)) {
    const canonicalShort = raw.replace(/^TCS164B-/i, "TCS164-").toLowerCase();
    const aliasMatches = msPairs.filter((p) => p.shortTower.toLowerCase() === canonicalShort);
    if (aliasMatches.length > 0) return aliasMatches;
  }

  return [];
}

function parseTowerFamily(rawTower) {
  const cleaned = String(rawTower || "").replace(/\u00a0/g, " ").trim();
  if (!cleaned) return null;
  const isUsCsa = US_CSA_SUFFIX_RE.test(cleaned);
  const withoutUs = cleaned.replace(US_CSA_SUFFIX_RE, "").trim();
  const hasAtSuffix = /\bAT$/i.test(withoutUs);
  const withoutAt = withoutUs.replace(/\s+AT$/i, "").replace(/\s*\(N\d+\)\s*/gi, "").trim();

  const m = withoutAt.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;

  return {
    baseFamily: `${m[1].toUpperCase()}${m[2].replace(",", ".")}`,
    subVariant: (m[3] || "").toUpperCase(),
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
    hasAtSuffix,
    isUsCsa,
  };
}

function resolveBatchMatches(excelItems, msPairs) {
  const allExcelKeys = new Set(excelItems.map((it) => it.towerModel.replace(/\u00a0/g, " ").trim().toLowerCase()));
  const claimedFullTowers = new Set();
  const matched = [];
  const usedExcelIndices = new Set();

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

  const parsedExcel = excelItems.map((item, idx) => ({
    idx,
    item,
    family: parseTowerFamily(item.towerModel),
  }));

  const uncoveredMsTowers = [];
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
      if (!msIs60Hz && c.family.isUsCsa) return false;
      return true;
    });
    if (candidates.length === 0) {
      uncoveredMsTowers.push(msEntry);
      continue;
    }
    candidates.sort((a, b) => {
      const fa = a.family;
      const fb = b.family;
      if (msIs60Hz && fa.isUsCsa !== fb.isUsCsa) return fa.isUsCsa ? -1 : 1;
      const subA = msFam.subVariant ? (fa.subVariant === msFam.subVariant ? 0 : 1) : (fa.subVariant === "B" ? 0 : 1);
      const subB = msFam.subVariant ? (fb.subVariant === msFam.subVariant ? 0 : 1) : (fb.subVariant === "B" ? 0 : 1);
      if (subA !== subB) return subA - subB;
      const distA = Math.abs((fa.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      const distB = Math.abs((fb.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      if (distA !== distB) return distA - distB;
      if (fa.hasAtSuffix !== fb.hasAtSuffix) return fa.hasAtSuffix === msFam.hasAtSuffix ? -1 : 1;
      return a.idx - b.idx;
    });
    const winner = candidates[0];
    claimedFullTowers.add(msEntry.fullTower);
    matched.push({ item: winner.item, msEntry, matchType: "similar_revision" });
    usedExcelIndices.add(winner.idx);
  }

  const msBaseFamilies = new Set(msPairs.map((p) => parseTowerFamily(p.shortTower)?.baseFamily).filter(Boolean));
  const unmatchedExcelItems = [];
  for (let i = 0; i < excelItems.length; i++) {
    const item = excelItems[i];
    const fam = parseTowerFamily(item.towerModel);
    if (!usedExcelIndices.has(i) && (!fam || !msBaseFamilies.has(fam.baseFamily))) {
      unmatchedExcelItems.push(item);
    }
  }

  return { matched, unmatchedExcelItems, uncoveredMsTowers };
}

function normalizeCountry(raw) {
  if (!raw) return null;
  return COUNTRY_NAME_ALIASES[String(raw).trim().toLowerCase()] || null;
}

const excelPath = process.argv[2] || process.env.NETWORK_CABLE_EXCEL_PATH;
if (!excelPath) {
  console.error("Usage: node scripts/import_network_cable_lapp.mjs <path-to-lapp-network-cable.xlsx>");
  process.exit(1);
}
if (!fs.existsSync(excelPath)) {
  console.error(`File not found: ${excelPath}`);
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL environment variable is required.");
  process.exit(1);
}

const wb = XLSX.readFile(excelPath);
const sheetName = wb.SheetNames.includes("MASTER") ? "MASTER" : wb.SheetNames[0];
const ws = wb.Sheets[sheetName];
const range = XLSX.utils.decode_range(ws["!ref"]);

// Build true 0-based grid preserving empty leading columns (e.g. when !ref starts at B1)
const rows = [];
for (let r = 0; r <= range.e.r; r++) {
  const row = [];
  for (let c = 0; c <= range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r, c });
    row.push(ws[addr] ? ws[addr].v : null);
  }
  rows.push(row);
}

let headerRowIdx = -1;
let towerIdx = -1;
let sapIdx = -1;
let normIdx = -1;
let obsoleteIdx = -1;
let countryCols = [];

for (let r = 0; r < Math.min(rows.length, 10); r++) {
  const row = rows[r];
  let tCol = -1;
  let sCol = -1;
  let nCol = -1;
  let oCol = -1;
  const detected = [];

  for (let c = 0; c < row.length; c++) {
    const raw = String(row[c] ?? "").trim();
    if (!raw) continue;
    const lower = raw.toLowerCase();
    if (tCol < 0 && lower === "tower") tCol = c;
    else if (sCol < 0 && lower.includes("sap-no")) sCol = c;
    else if (nCol < 0 && lower === "norm") nCol = c;
    else if (oCol < 0 && lower === "obsolete") oCol = c;
    else {
      const mapped = normalizeCountry(raw);
      if (mapped && raw.length <= 24) detected.push({ colIdx: c, country: mapped });
    }
  }

  if (tCol >= 0 && detected.length >= 3) {
    headerRowIdx = r;
    towerIdx = tCol;
    sapIdx = sCol;
    normIdx = nCol;
    obsoleteIdx = oCol;
    const subRow = rows[r + 1] || [];
    countryCols = detected.map((d) => ({
      colIdx: d.colIdx,
      country: d.country,
      incoterm: normalizeIncoterm(subRow[d.colIdx]),
    }));
    break;
  }
}

if (headerRowIdx < 0) {
  throw new Error("Could not detect multi-country header row in workbook.");
}

const parsedItems = [];
let skippedObsolete = 0;

for (let r = headerRowIdx + 2; r < rows.length; r++) {
  const row = rows[r];
  const towerModel = String(row[towerIdx] ?? "").trim();
  if (!towerModel) continue;

  const obs = obsoleteIdx >= 0 ? String(row[obsoleteIdx] ?? "").trim().toLowerCase() : "";
  if (obs === "x") {
    skippedObsolete++;
    continue;
  }

  const sapCode = sapIdx >= 0 && row[sapIdx] ? String(row[sapIdx]).replace(/\u00a0/g, " ").trim() : null;
  const norm = normIdx >= 0 && row[normIdx] ? String(row[normIdx]).trim() : "IEC";

  const countryPrices = {};
  for (const cc of countryCols) {
    const num = Number(row[cc.colIdx]);
    if (Number.isFinite(num) && num > 0) {
      countryPrices[cc.country] = {
        price: Math.round(num * 100) / 100,
        incoterm: cc.incoterm,
      };
    }
  }
  if (Object.keys(countryPrices).length === 0) continue;

  parsedItems.push({ towerModel, sapCode, norm, countryPrices });
}

console.log(`Parsed ${parsedItems.length} active rows (${skippedObsolete} obsolete rows excluded) across ${countryCols.length} countries.`);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // 1. Ensure country_prices and lead-time range columns exist
  await client.query(`
    ALTER TABLE "03_entrega"."db_internals_pricelists"
    ADD COLUMN IF NOT EXISTS "production_time_label" text;
  `);
  await client.query(`
    ALTER TABLE "03_entrega"."db_internals_pricelist_items"
    ADD COLUMN IF NOT EXISTS "country_prices" jsonb,
    ADD COLUMN IF NOT EXISTS "production_time_min_weeks" integer,
    ADD COLUMN IF NOT EXISTS "production_time_max_weeks" integer;
  `);

  // 2. Load canonical Master Schedule (Tower, Full Tower) pairs for strict matching
  const msRes = await client.query(`
    SELECT DISTINCT "Tower" AS short_tower, "Full Tower" AS full_tower
    FROM "02_procesado"."db_master_schedule_cleaned"
    WHERE "Tower" IS NOT NULL AND "Full Tower" IS NOT NULL
    ORDER BY "Tower", "Full Tower"
  `);
  const msPairs = msRes.rows.map((r) => ({
    shortTower: String(r.short_tower).trim(),
    fullTower: String(r.full_tower).trim(),
  }));
  const allExcelTowerKeys = new Set(parsedItems.map((it) => it.towerModel.trim().toLowerCase()));

  // 3. Remove previous Network Cable pricelists (including garbage Spalte1 and incomplete 2026 rows)
  const oldPls = await client.query(`
    SELECT id FROM "03_entrega"."db_internals_pricelists"
    WHERE LOWER(category) = 'network cable'
  `);
  const oldPlIds = oldPls.rows.map((r) => r.id);
  if (oldPlIds.length > 0) {
    await client.query(
      `DELETE FROM "03_entrega"."db_internals_pricelist_items" WHERE pricelist_id = ANY($1::text[])`,
      [oldPlIds]
    );
    await client.query(
      `DELETE FROM "03_entrega"."db_internals_pricelists" WHERE id = ANY($1::text[])`,
      [oldPlIds]
    );
  }
  await client.query(`
    DELETE FROM "03_entrega"."db_internals_suppliers"
    WHERE id = 'SUP-spalte1' OR LOWER(name) = 'spalte1'
  `);

  // 4. Ensure U.I. Lapp GmbH exists under Network Cable
  await client.query(`
    INSERT INTO "03_entrega"."db_internals_suppliers" (id, name, country, categories, incoterm, status)
    VALUES ('SUP-lapp', 'U.I. Lapp GmbH', 'Germany', '["Network Cable"]', 'DAP', 'active')
    ON CONFLICT (id) DO UPDATE
    SET categories = '["Network Cable"]', status = 'active'
  `);

  // 5. Insert clean Lapp Network Cable Price List header (normalized ICC Incoterm + standard lead time)
  const pricelistId = "PL-2027-LAPP-NETWORK_CABLE";
  await client.query(
    `INSERT INTO "03_entrega"."db_internals_pricelists"
      (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, production_time_weeks, production_time_label, notes)
     VALUES ($1, 'SUP-lapp', 'U.I. Lapp GmbH', 'Germany', 'Network Cable', 2027, 'Final / Awarded', 'EUR', 'active', true, 1.0, 'Stuttgart [Germany]', 'DAP', 10, 'IEC: 8–10 wks · UL: 16–20 wks', 'Multi-country price matrix (15 countries, Master Schedule canonical towers only). Standard Lapp lead time: 8-10 weeks (IEC), 16-20 weeks (UL).')`,
    [pricelistId]
  );

  // 6. Insert exact + similar-revision Master Schedule matched towers (1 row per canonical MS Full Tower)
  const batchResult = resolveBatchMatches(parsedItems, msPairs);
  let exactCount = 0;
  let similarCount = 0;
  const similarMappings = [];

  for (const { item: it, msEntry: match, matchType } of batchResult.matched) {
    if (matchType === "exact") exactCount++;
    else {
      similarCount++;
      similarMappings.push(`${it.towerModel} (${it.sapCode || "-"}) -> ${match.fullTower}`);
    }

    const de = it.countryPrices["Germany"]?.price ?? Object.values(it.countryPrices)[0].price;
    const es = it.countryPrices["Spain"]?.price ?? null;
    const tr = it.countryPrices["Turkey"]?.price ?? null;
    const cn = it.countryPrices["China"]?.price ?? null;
    const inc = normalizeIncoterm(it.countryPrices["Germany"]?.incoterm ?? "DAP");
    const isUlCable = /\bUL\b/i.test(it.norm || "") || /\b(US|UL)\/CSA\b/i.test(it.towerModel || "");
    const leadMinWeeks = isUlCable ? 16 : 8;
    const leadMaxWeeks = isUlCable ? 20 : 10;

    await client.query(
      `INSERT INTO "03_entrega"."db_internals_pricelist_items"
        (id, pricelist_id, tower_model, full_tower_name, component_name, sap_code, norm,
         hollow_price, unit_price_exw, fca_price,
         sales_price_dap_germany, sales_price_dap_spain, sales_price_dap_turkey, sales_price_dap_china,
         quantity, manufacturing_site, incoterm, country_prices,
         production_time_min_weeks, production_time_max_weeks)
       VALUES ($1, $2, $3, $4, 'Network Cable', $5, $6,
               $7, $7, $7,
               $7, $8, $9, $10,
               1, 'Stuttgart [Germany]', $11, $12::jsonb,
               $13, $14)`,
      [
        crypto.randomUUID(),
        pricelistId,
        match.shortTower,
        match.fullTower,
        it.sapCode,
        isUlCable ? "UL" : "IEC",
        de,
        es,
        tr,
        cn,
        inc,
        JSON.stringify(it.countryPrices),
        leadMinWeeks,
        leadMaxWeeks,
      ]
    );
  }

  await client.query("COMMIT");
  console.log(`Normalized country Incoterms: ${countryCols.map((c) => `${c.country}=${c.incoterm}`).join(", ")}`);
  console.log(`Inserted ${batchResult.matched.length} / ${msPairs.length} canonical Master Schedule Full Towers (${exactCount} exact, ${similarCount} via similar revision) into ${pricelistId}.`);
  console.log(`Similar-revision mappings applied (${similarMappings.length}):`);
  for (const m of similarMappings) console.log(`  ~ ${m}`);
  console.log(`Excluded Excel rows with NO tower family in Master Schedule (${batchResult.unmatchedExcelItems.length}):`);
  for (const u of batchResult.unmatchedExcelItems) {
    console.log(`  - ${u.towerModel} | SAP: ${u.sapCode || "-"}`);
  }
  console.log(`Master Schedule Full Towers with NO Lapp equivalent (${batchResult.uncoveredMsTowers.length}):`);
  for (const u of batchResult.uncoveredMsTowers) {
    console.log(`  ! ${u.shortTower} | ${u.fullTower}`);
  }
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
