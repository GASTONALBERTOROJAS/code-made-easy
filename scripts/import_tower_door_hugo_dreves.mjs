/**
 * Import normalized Tower Door variant prices (TS & TCS scope) into PostgreSQL.
 *
 * Usage:
 *   node scripts/import_tower_door_hugo_dreves.mjs <path-to-tower-door.xlsx>
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

const CANONICAL_LABELS = {
  A1: "A1 - RC2, panic handle, single lock",
  A2: "A2 - RC4, panic handle, single lock",
  B1: "B1 - RC2, panic handle, double lock",
  B2: "B2 - RC4, panic handle, double lock",
  C1: "C1 - RC2, horizontal panic bar, single lock",
  C2: "C2 - RC4, horizontal panic bar, single lock",
  D1: "D1 - RC2, horizontal panic bar, double lock",
  D2: "D2 - RC4, horizontal panic bar, double lock",
  E1: "E1 - RC2, vertical panic bar, single lock",
  E2: "E2 - RC4, vertical panic bar, single lock",
  F1: "F1 - RC2, vertical panic bar, double lock",
  F2: "F2 - RC4, vertical panic bar, double lock",
  "BOGL-STD": "Hybrid tower (Bögl) standard door: RC2, panic handle, single lock",
  "BOGL-OPT": "Hybrid tower (Bögl) optional door: RC2, panic handle, double lock",
};

const excelPath = process.argv[2] || process.env.TOWER_DOOR_EXCEL_PATH;
if (!excelPath) {
  console.error("Usage: node scripts/import_tower_door_hugo_dreves.mjs <path-to-tower-door.xlsx>");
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
const sheetName =
  wb.SheetNames.find((s) => s.toLowerCase() === "tower_door_prices" || s.toLowerCase() === "matrix_benchmark") ||
  wb.SheetNames[0];
const ws = wb.Sheets[sheetName];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

const headerRow = rows[0] || [];
const firstDataRow = rows[1] || [];

const items = [];
for (let c = 0; c < headerRow.length; c++) {
  const rawHeader = String(headerRow[c] ?? "").trim();
  if (!rawHeader) continue;
  const lower = rawHeader.toLowerCase();
  if (!lower.includes("rc2") && !lower.includes("rc4")) continue;
  const m = rawHeader.match(/\b([A-F][12])\b/i);
  if (!m) continue;
  const code = m[1].toUpperCase();
  const canonicalLabel = CANONICAL_LABELS[code];
  if (!canonicalLabel) continue;

  const rawVal = firstDataRow[c];
  const isNotAvailText =
    lower.includes("not available") ||
    String(rawVal ?? "").trim().toLowerCase().includes("not available");
  const numVal = typeof rawVal === "number" ? rawVal : Number(String(rawVal ?? "").replace(/[^\d.-]/g, ""));
  const hasValidPrice = !isNotAvailText && Number.isFinite(numVal) && numVal > 0;

  items.push({
    code,
    canonicalLabel,
    priceEur: hasValidPrice ? Math.round(numVal * 100) / 100 : null,
    notAvailable: !hasValidPrice && isNotAvailText,
  });
}

if (items.length === 0) {
  throw new Error(`No Tower Door variants detected in sheet "${sheetName}".`);
}

console.log(`Parsed ${items.length} Tower Door variants from "${sheetName}":`);
for (const it of items) {
  console.log(`  ${it.code.padEnd(8)} | ${it.priceEur !== null ? `${it.priceEur.toFixed(2)} EUR` : "Not available"} | ${it.canonicalLabel}`);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // 1. Find or create Hugo Dreves supplier under Tower Door
  const supRes = await client.query(`
    SELECT id, name FROM "03_entrega"."db_internals_suppliers"
    WHERE LOWER(name) = 'hugo dreves'
    LIMIT 1
  `);
  let supplierId = supRes.rows[0]?.id;
  if (!supplierId) {
    supplierId = "SUP-hugo-dreves";
    await client.query(
      `INSERT INTO "03_entrega"."db_internals_suppliers" (id, name, country, categories, incoterm, status)
       VALUES ($1, 'Hugo Dreves', 'Germany', '["Tower Door"]', 'EXW', 'active')`,
      [supplierId]
    );
  } else {
    await client.query(
      `UPDATE "03_entrega"."db_internals_suppliers"
       SET country = 'Germany', incoterm = 'EXW', status = 'active'
       WHERE id = $1`,
      [supplierId]
    );
  }

  // 2. Find or create Hugo Dreves Tower Door pricelist header (reuse existing PL if present)
  const plRes = await client.query(`
    SELECT id FROM "03_entrega"."db_internals_pricelists"
    WHERE LOWER(category) = 'tower door' AND LOWER(supplier_name) = 'hugo dreves'
    ORDER BY year DESC, updated_at DESC NULLS LAST
    LIMIT 1
  `);
  let pricelistId = plRes.rows[0]?.id;
  if (!pricelistId) {
    pricelistId = "PL-2027-HUGO_DREVES-TOWER_DOOR";
    await client.query(
      `INSERT INTO "03_entrega"."db_internals_pricelists"
        (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, production_time_weeks, production_time_label, notes)
       VALUES ($1, $2, 'Hugo Dreves', 'Germany', 'Tower Door', 2027, 'Final / Awarded', 'EUR', 'active', true, 1.0, 'Germany', 'EXW', 12, 'Prod: 10–12 wks', 'Normalized TS & TCS Tower Door variants (A1-F2). Standard lead time: 10-12 weeks.')`,
      [pricelistId, supplierId]
    );
  } else {
    await client.query(
      `UPDATE "03_entrega"."db_internals_pricelists"
       SET supplier_id = $2,
           supplier_country = 'Germany',
           category = 'Tower Door',
           year = 2027,
           currency = 'EUR',
           status = 'active',
           is_awarded = true,
           awarded_sow = 1.0,
           manufacturing_site = 'Germany',
           incoterm = 'EXW',
           production_time_weeks = 12,
           production_time_label = 'Prod: 10–12 wks',
           notes = 'Normalized TS & TCS Tower Door variants (A1-F2). Standard lead time: 10-12 weeks.',
           updated_at = NOW()
       WHERE id = $1`,
      [pricelistId, supplierId]
    );
  }

  // 3. Replace ONLY this pricelist's items with clean canonical variant rows
  await client.query(
    `DELETE FROM "03_entrega"."db_internals_pricelist_items" WHERE pricelist_id = $1`,
    [pricelistId]
  );

  for (const it of items) {
    const isAvailable = it.priceEur !== null && it.priceEur > 0;
    await client.query(
      `INSERT INTO "03_entrega"."db_internals_pricelist_items"
        (id, pricelist_id, tower_model, full_tower_name, component_name, sap_code, norm,
         cu_content_kg, hollow_price, unit_price_exw, fca_price,
         quantity, manufacturing_site, incoterm, comments,
         production_time_min_weeks, production_time_max_weeks)
       VALUES ($1, $2, $3, $4, 'Tower Door', NULL, 'IEC',
               0, $5, $6, NULL,
               1, 'Germany', 'EXW', $7,
               $8, $9)`,
      [
        crypto.randomUUID(),
        pricelistId,
        it.code,
        it.canonicalLabel,
        it.priceEur ?? 0,
        it.priceEur,
        it.notAvailable ? "Not available" : null,
        isAvailable ? 10 : null,
        isAvailable ? 12 : null,
      ]
    );
  }

  await client.query("COMMIT");
  console.log(`Successfully imported ${items.length} canonical Tower Door variants for Hugo Dreves into ${pricelistId} (EXW).`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
