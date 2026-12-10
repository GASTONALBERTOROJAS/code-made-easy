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
      incoterm: String(subRow[d.colIdx] ?? "").trim() || "DAP",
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

  // 2. Load canonical Master Schedule full tower names for lookup
  const msRes = await client.query(`
    SELECT DISTINCT "Full Tower" AS full_tower
    FROM "03_entrega"."db_master_schedule"
    WHERE "Full Tower" IS NOT NULL
    ORDER BY "Full Tower"
  `);
  const fullTowers = msRes.rows.map((r) => r.full_tower);

  const resolveFullTower = (towerModel) => {
    const exactHit = fullTowers.find((ft) => ft.includes(` ${towerModel} `));
    if (exactHit) return exactHit;
    const cleanBase = towerModel.replace(/B-0/i, "-0").split(" ")[0];
    const baseHit = fullTowers.find((ft) => ft.includes(` ${cleanBase} `));
    return baseHit || null;
  };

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

  // 5. Insert clean Lapp Network Cable Price List header
  const pricelistId = "PL-2027-LAPP-NETWORK_CABLE";
  await client.query(
    `INSERT INTO "03_entrega"."db_internals_pricelists"
      (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, notes)
     VALUES ($1, 'SUP-lapp', 'U.I. Lapp GmbH', 'Germany', 'Network Cable', 2027, 'Final / Awarded', 'EUR', 'active', true, 1.0, 'Stuttgart [Germany]', 'DAP Germany', 'Multi-country price matrix (15 countries)')`,
    [pricelistId]
  );

  // 6. Insert all 82 active tower items
  for (const it of parsedItems) {
    const de = it.countryPrices["Germany"]?.price ?? Object.values(it.countryPrices)[0].price;
    const es = it.countryPrices["Spain"]?.price ?? null;
    const tr = it.countryPrices["Turkey"]?.price ?? null;
    const cn = it.countryPrices["China"]?.price ?? null;
    const inc = it.countryPrices["Germany"]?.incoterm ?? "DAP Germany";
    const fullTowerName = resolveFullTower(it.towerModel);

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
        it.towerModel,
        fullTowerName,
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
  }

  await client.query("COMMIT");
  console.log(`Successfully imported ${parsedItems.length} active Network Cable items into ${pricelistId}.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
