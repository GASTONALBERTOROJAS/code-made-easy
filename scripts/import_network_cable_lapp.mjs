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

  const sapCode = sapIdx >= 0 && row[sapIdx] ? String(row[sapIdx]).trim() : null;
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

  // 1. Ensure country_prices column exists
  await client.query(`
    ALTER TABLE "03_entrega"."db_internals_pricelist_items"
    ADD COLUMN IF NOT EXISTS "country_prices" jsonb;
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

  // 5. Insert clean Lapp Network Cable Price List header (normalized ICC Incoterm)
  const pricelistId = "PL-2027-LAPP-NETWORK_CABLE";
  await client.query(
    `INSERT INTO "03_entrega"."db_internals_pricelists"
      (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, notes)
     VALUES ($1, 'SUP-lapp', 'U.I. Lapp GmbH', 'Germany', 'Network Cable', 2027, 'Final / Awarded', 'EUR', 'active', true, 1.0, 'Stuttgart [Germany]', 'DAP', 'Multi-country price matrix (15 countries, Master Schedule canonical towers only)')`,
    [pricelistId]
  );

  // 6. Insert ONLY exact Master Schedule matched towers (1 row per canonical MS Full Tower)
  const matchedExcelRows = [];
  const unmatchedExcelRows = [];
  const seenFullTowers = new Set();
  let insertedRows = 0;

  for (const it of parsedItems) {
    const msMatches = matchExcelTowerToMasterSchedule(it.towerModel, msPairs, allExcelTowerKeys);
    if (msMatches.length === 0) {
      unmatchedExcelRows.push({ tower: it.towerModel, sapCode: it.sapCode || "-" });
      continue;
    }
    matchedExcelRows.push({ tower: it.towerModel, sapCode: it.sapCode || "-", msCount: msMatches.length });

    const de = it.countryPrices["Germany"]?.price ?? Object.values(it.countryPrices)[0].price;
    const es = it.countryPrices["Spain"]?.price ?? null;
    const tr = it.countryPrices["Turkey"]?.price ?? null;
    const cn = it.countryPrices["China"]?.price ?? null;
    const inc = normalizeIncoterm(it.countryPrices["Germany"]?.incoterm ?? "DAP");

    for (const match of msMatches) {
      if (seenFullTowers.has(match.fullTower)) continue;
      seenFullTowers.add(match.fullTower);

      await client.query(
        `INSERT INTO "03_entrega"."db_internals_pricelist_items"
          (id, pricelist_id, tower_model, full_tower_name, component_name, sap_code, norm,
           hollow_price, unit_price_exw, fca_price,
           sales_price_dap_germany, sales_price_dap_spain, sales_price_dap_turkey, sales_price_dap_china,
           quantity, manufacturing_site, incoterm, country_prices)
         VALUES ($1, $2, $3, $4, 'Network Cable', $5, $6,
                 $7, $7, $7,
                 $7, $8, $9, $10,
                 1, 'Stuttgart [Germany]', $11, $12::jsonb)`,
        [
          crypto.randomUUID(),
          pricelistId,
          match.shortTower,
          match.fullTower,
          it.sapCode,
          it.norm,
          de,
          es,
          tr,
          cn,
          inc,
          JSON.stringify(it.countryPrices),
        ]
      );
      insertedRows++;
    }
  }

  await client.query("COMMIT");
  console.log(`Normalized country Incoterms: ${countryCols.map((c) => `${c.country}=${c.incoterm}`).join(", ")}`);
  console.log(`Matched ${matchedExcelRows.length} Excel rows -> inserted ${insertedRows} canonical Master Schedule Full Towers into ${pricelistId}.`);
  console.log(`Excluded ${unmatchedExcelRows.length} non-Master-Schedule Excel rows:`);
  for (const u of unmatchedExcelRows) {
    console.log(`  - ${u.tower} | SAP: ${u.sapCode}`);
  }
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
