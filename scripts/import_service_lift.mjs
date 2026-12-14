/**
 * Import structured Service Lift prices (Hailo & 3S: Base Standard, Base EN81-44, and project add-ons)
 * from the master Lift & Ladder Excel into PostgreSQL, cleaning malformed option-as-supplier records.
 *
 * Usage:
 *   node scripts/import_service_lift.mjs <path-to-lift-and-ladder-prices.xlsx>
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

function parseSpacedEuroNumber(val) {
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

function parseTowerFamily(rawTower) {
  const cleaned = String(rawTower || "").replace(/\u00a0/g, " ").trim();
  if (!cleaned) return null;
  const withoutUs = cleaned.replace(/\s+(?:US|UL)(?:\/CSA)?$/i, "").trim();
  const withoutAt = withoutUs.replace(/\s+AT$/i, "").replace(/\s*\(N\d+\)\s*/gi, "").trim();
  const m = withoutAt.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;
  return {
    baseFamily: `${m[1].toUpperCase()}${m[2].replace(",", ".")}`,
    subVariant: (m[3] || "").toUpperCase(),
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
  };
}

function matchMsTowerToSupplierRows(msEntry, sourceRows) {
  const msNormFull = normalizeFullTower(msEntry.fullTower);
  const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);
  const msIsCcv = /\bCCV\b/i.test(msEntry.fullTower);

  // Only consider source rows where the supplier actually offers a Base Lift (Standard or EN81-44)
  const offeredRows = sourceRows.filter(
    (r) => r.liftPrices.baseEn8144 !== null || r.liftPrices.baseStandard !== null
  );
  if (offeredRows.length === 0) return null;

  const exactFull = offeredRows.find((r) => normalizeFullTower(r.fullName) === msNormFull);
  if (exactFull) return exactFull;

  const msShortClean = msEntry.shortTower.trim().toUpperCase();
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  const candidates = offeredRows
    .map((row, idx) => {
      const rowShortClean = row.shortTower.replace(/\s+US$/i, "").trim().toUpperCase();
      const rowFam = parseTowerFamily(rowShortClean);
      if (!rowFam || rowFam.baseFamily !== msFam.baseFamily) return null;

      const rowIs60 =
        row.frequency.includes("60") ||
        /\b60\s*HZ\b/i.test(row.fullName) ||
        /\s+US$/i.test(row.shortTower);
      const rowIsCcv = row.climate === "CCV" || /\bCCV\b/i.test(row.fullName);
      const exactShort =
        rowShortClean === msShortClean ||
        rowShortClean.replace(/^TCS164B-/, "TCS164-") === msShortClean;

      const revDist = Math.abs((rowFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      const freqPenalty = rowIs60 === msIs60Hz ? 0 : 10;
      const climPenalty = rowIsCcv === msIsCcv ? 0 : 4;
      const subPenalty = msFam.subVariant && rowFam.subVariant !== msFam.subVariant ? 6 : 0;
      const totalPenalty = (exactShort ? 0 : 15) + freqPenalty + climPenalty + subPenalty + revDist;

      return { row, totalPenalty, idx };
    })
    .filter(Boolean);

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.totalPenalty !== b.totalPenalty ? a.totalPenalty - b.totalPenalty : a.idx - b.idx));
  return candidates[0].row;
}

const excelPath = process.argv[2] || process.env.SERVICE_LIFT_EXCEL_PATH;
if (!excelPath) {
  console.error("Usage: node scripts/import_service_lift.mjs <path-to-lift-and-ladder-prices.xlsx>");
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
const ws = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

// Locate header row (contains "Name", "Tower", "Hailo LIFT")
let headerIdx = rows.findIndex((r) =>
  Array.isArray(r) && r.some((c) => String(c ?? "").toLowerCase().includes("hailo lift"))
);
if (headerIdx < 0) headerIdx = 7;

const hailoRows = [];
const s3Rows = [];

for (let r = headerIdx + 1; r < rows.length; r++) {
  const row = rows[r] || [];
  const fullName = String(row[0] ?? "").trim();
  const shortTower = String(row[1] ?? "").trim();
  if (!fullName && !shortTower) continue;

  const frequency = String(row[5] ?? "").trim().toUpperCase();
  const climate = String(row[6] ?? "").trim().toUpperCase();

  // Hailo: Cols 7..11
  const hLiftPrices = {
    baseStandard: parseSpacedEuroNumber(row[7]),
    baseEn8144: parseSpacedEuroNumber(row[8]),
    signalingAndSound: parseSpacedEuroNumber(row[9]),
    emergencyPullCord: parseSpacedEuroNumber(row[10]),
    callFunction: parseSpacedEuroNumber(row[11]),
  };
  if (hLiftPrices.baseStandard !== null || hLiftPrices.baseEn8144 !== null) {
    hailoRows.push({ fullName, shortTower, frequency, climate, liftPrices: hLiftPrices });
  }

  // 3S: Cols 12..15 (3S has no separate Signaling & Sound add-on column in the workbook)
  const sLiftPrices = {
    baseStandard: parseSpacedEuroNumber(row[12]),
    baseEn8144: parseSpacedEuroNumber(row[13]),
    signalingAndSound: null,
    emergencyPullCord: parseSpacedEuroNumber(row[14]),
    callFunction: parseSpacedEuroNumber(row[15]),
  };
  if (sLiftPrices.baseStandard !== null || sLiftPrices.baseEn8144 !== null) {
    s3Rows.push({ fullName, shortTower, frequency, climate, liftPrices: sLiftPrices });
  }
}

console.log(`Parsed Excel base lift rows -> Hailo: ${hailoRows.length}, 3S: ${s3Rows.length}`);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query("BEGIN");

  // 1. Ensure lift_prices column exists
  await client.query(`
    ALTER TABLE "03_entrega"."db_internals_pricelist_items"
    ADD COLUMN IF NOT EXISTS "lift_prices" jsonb;
  `);

  // 2. Load canonical Master Schedule (Tower, Full Tower) pairs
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

  // 3. Remove previous Service Lift pricelists & items (leaving Ladder completely untouched)
  const oldPls = await client.query(`
    SELECT id FROM "03_entrega"."db_internals_pricelists"
    WHERE LOWER(category) = 'service lift'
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

  // 4. Delete the 5 fake add-on suppliers & remove Service Lift from Avanti (which has 0 Service Lift data)
  const fakeSupplierIds = [
    "SUP-signalig-sound",
    "SUP-emergency-pull-chord",
    "SUP-emergency-pull-chord2",
    "SUP-call-function-control-panel-bottom-top",
    "SUP-call-function-control-panel-bottom-top3",
  ];
  await client.query(
    `DELETE FROM "03_entrega"."db_internals_suppliers" WHERE id = ANY($1::text[])`,
    [fakeSupplierIds]
  );

  // Update Avanti categories to remove "Service Lift" while preserving other categories
  const avantiRes = await client.query(
    `SELECT id, categories FROM "03_entrega"."db_internals_suppliers" WHERE id = 'S-AVANTI' OR LOWER(name) LIKE 'avanti%'`
  );
  for (const av of avantiRes.rows) {
    let cats = [];
    try {
      cats = JSON.parse(av.categories || "[]");
    } catch {
      cats = [];
    }
    const filtered = cats.filter((c) => String(c).toLowerCase() !== "service lift");
    if (filtered.length === 0) {
      await client.query(`DELETE FROM "03_entrega"."db_internals_suppliers" WHERE id = $1`, [av.id]);
    } else {
      await client.query(
        `UPDATE "03_entrega"."db_internals_suppliers" SET categories = $2 WHERE id = $1`,
        [av.id, JSON.stringify(filtered)]
      );
    }
  }

  // 5. Ensure clean Hailo & 3S supplier records (preserving both Service Lift and Ladder)
  await client.query(`
    INSERT INTO "03_entrega"."db_internals_suppliers" (id, name, country, categories, incoterm, status)
    VALUES ('SUP-hailo', 'Hailo Wind Systems GmbH & Co. KG', 'Germany', '["Service Lift","Ladder"]', 'FCA', 'active')
    ON CONFLICT (id) DO UPDATE SET
      name = 'Hailo Wind Systems GmbH & Co. KG',
      country = 'Germany',
      categories = '["Service Lift","Ladder"]',
      incoterm = 'FCA',
      status = 'active'
  `);

  await client.query(`
    INSERT INTO "03_entrega"."db_internals_suppliers" (id, name, country, categories, incoterm, status)
    VALUES ('SUP-3s', '3S', 'China', '["Service Lift","Ladder"]', 'FCA', 'active')
    ON CONFLICT (id) DO UPDATE SET
      name = '3S',
      country = 'China',
      categories = '["Service Lift","Ladder"]',
      incoterm = 'FCA',
      status = 'active'
  `);

  // 6. Insert clean Hailo & 3S Service Lift Price Lists and canonical MS items
  const suppliersToInsert = [
    {
      pricelistId: "PL-2027-HAILO-SERVICE_LIFT",
      supplierId: "SUP-hailo",
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      supplierCountry: "Germany",
      site: "Haiger [Germany]",
      rows: hailoRows,
    },
    {
      pricelistId: "PL-2027-3S-SERVICE_LIFT",
      supplierId: "SUP-3s",
      supplierName: "3S",
      supplierCountry: "China",
      site: "Beijing [China]",
      rows: s3Rows,
    },
  ];

  for (const sup of suppliersToInsert) {
    await client.query(
      `INSERT INTO "03_entrega"."db_internals_pricelists"
        (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, notes)
       VALUES ($1, $2, $3, $4, 'Service Lift', 2027, 'Final / Awarded', 'EUR', 'active', false, 0, $5, 'FCA', 'Structured Service Lift matrix: Standard & EN81-44 base + project add-ons')`,
      [sup.pricelistId, sup.supplierId, sup.supplierName, sup.supplierCountry, sup.site]
    );

    let inserted = 0;
    for (const ms of msPairs) {
      const matched = matchMsTowerToSupplierRows(ms, sup.rows);
      if (!matched) continue;

      const defaultBase = matched.liftPrices.baseEn8144 ?? matched.liftPrices.baseStandard ?? 0;
      await client.query(
        `INSERT INTO "03_entrega"."db_internals_pricelist_items"
          (id, pricelist_id, tower_model, full_tower_name, component_name, sap_code, norm,
           cu_content_kg, hollow_price, unit_price_exw, fca_price,
           quantity, manufacturing_site, incoterm, lift_prices)
         VALUES ($1, $2, $3, $4, 'Service Lift', NULL, 'EN81-44',
                 0, $5, NULL, $5,
                 1, $6, 'FCA', $7::jsonb)`,
        [
          crypto.randomUUID(),
          sup.pricelistId,
          ms.shortTower,
          ms.fullTower,
          defaultBase,
          sup.site,
          JSON.stringify(matched.liftPrices),
        ]
      );
      inserted++;
    }
    console.log(`Inserted ${inserted} / ${msPairs.length} canonical Master Schedule towers into ${sup.pricelistId} (${sup.supplierName}).`);
  }

  await client.query("COMMIT");
  console.log("Service Lift clean import and fake supplier purge completed successfully.");
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
