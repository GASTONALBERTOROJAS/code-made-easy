/**
 * Import structured Service Lift prices (Hailo & 3S: Base Standard, Base EN81-44, Base US, Base NZ/AU,
 * and project add-ons) from the master Lift & Ladder Excel into PostgreSQL, cleaning malformed
 * option-as-supplier records.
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
  const withoutMarket = cleaned
    .replace(/\s+(?:US|UL|NZ\/AU)(?:\/CSA)?$/i, "")
    .replace(/\s+AT$/i, "")
    .replace(/\s*\(N\d+\)\s*/gi, "")
    .trim();
  const m = withoutMarket.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;
  return {
    baseFamily: `${m[1].toUpperCase()}${m[2].replace(",", ".")}`,
    subVariant: (m[3] || "").toUpperCase(),
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
  };
}

function matchMsTowerToBucket(msEntry, bucketRows) {
  if (!bucketRows || bucketRows.length === 0) return null;

  const msNormFull = normalizeFullTower(msEntry.fullTower);
  const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);
  const msIsCcv = /\bCCV\b/i.test(msEntry.fullTower);
  const msShortClean = msEntry.shortTower.trim().toUpperCase();
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  // 1. Direct Full Tower match, guarded by family consistency between Col A and Col B
  const exactFull = bucketRows.find((r) => {
    if (normalizeFullTower(r.fullName) !== msNormFull) return false;
    const rFam = parseTowerFamily(r.shortTower);
    return !rFam || rFam.baseFamily === msFam.baseFamily;
  });
  if (exactFull) return exactFull;

  // 2. Family match scored by 50Hz/60Hz, NCV/CCV (parsed from Full Name first), and revision distance
  const candidates = bucketRows
    .map((row, idx) => {
      const rowShortClean = row.shortTower
        .replace(/\s+(?:US|NZ\/AU)$/i, "")
        .trim()
        .toUpperCase();
      const rowFam = parseTowerFamily(rowShortClean);
      if (!rowFam || rowFam.baseFamily !== msFam.baseFamily) return null;

      const nameHas60 = /\b60\s*HZ\b/i.test(row.fullName);
      const nameHas50 = /\b50\s*HZ\b/i.test(row.fullName);
      const rowIs60 = nameHas60
        ? true
        : nameHas50
          ? false
          : row.frequency.includes("60") || /\s+US$/i.test(row.shortTower);

      const nameHasCcv = /\bCCV\b/i.test(row.fullName);
      const nameHasNcv = /\bNCV\b/i.test(row.fullName);
      const rowIsCcv = nameHasCcv ? true : nameHasNcv ? false : row.climate === "CCV";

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
  candidates.sort((a, b) =>
    a.totalPenalty !== b.totalPenalty ? a.totalPenalty - b.totalPenalty : a.idx - b.idx
  );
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

let headerIdx = rows.findIndex(
  (r) => Array.isArray(r) && r.some((c) => String(c ?? "").toLowerCase().includes("hailo lift"))
);
if (headerIdx < 0) headerIdx = 7;

const hailoBuckets = { iec: [], us: [], nzAu: [] };
const s3Buckets = { iec: [], us: [], nzAu: [] };

for (let r = headerIdx + 1; r < rows.length; r++) {
  const row = rows[r] || [];
  const fullName = String(row[0] ?? "").trim();
  const shortTower = String(row[1] ?? "").trim();
  if (!fullName && !shortTower) continue;

  const frequency = String(row[5] ?? "").trim().toUpperCase();
  const climate = String(row[6] ?? "").trim().toUpperCase();
  const isUsRow = /\s+US$/i.test(shortTower);
  const isNzAuRow = /\s+NZ\/AU$/i.test(shortTower);

  // Hailo: Cols 7..11
  const hStd = parseSpacedEuroNumber(row[7]);
  const hEn = parseSpacedEuroNumber(row[8]);
  const hSig = parseSpacedEuroNumber(row[9]);
  const hPull = parseSpacedEuroNumber(row[10]);
  const hCall = parseSpacedEuroNumber(row[11]);

  if (hStd !== null || hEn !== null) {
    const entry = {
      fullName,
      shortTower,
      frequency,
      climate,
      baseStandard: hStd,
      baseEn8144: hEn,
      regionalPrice: hEn ?? hStd,
      signalingAndSound: hSig,
      emergencyPullCord: hPull,
      callFunction: hCall,
    };
    if (isUsRow) hailoBuckets.us.push(entry);
    else if (isNzAuRow) hailoBuckets.nzAu.push(entry);
    else hailoBuckets.iec.push(entry);
  }

  // 3S: Cols 12..15
  const sStd = parseSpacedEuroNumber(row[12]);
  const sEn = parseSpacedEuroNumber(row[13]);
  const sPull = parseSpacedEuroNumber(row[14]);
  const sCall = parseSpacedEuroNumber(row[15]);

  if (sStd !== null || sEn !== null) {
    const entry = {
      fullName,
      shortTower,
      frequency,
      climate,
      baseStandard: sStd,
      baseEn8144: sEn,
      regionalPrice: sEn ?? sStd,
      signalingAndSound: null,
      emergencyPullCord: sPull,
      callFunction: sCall,
    };
    if (isUsRow) s3Buckets.us.push(entry);
    else if (isNzAuRow) s3Buckets.nzAu.push(entry);
    else s3Buckets.iec.push(entry);
  }
}

console.log(
  `Parsed Excel rows -> Hailo (IEC:${hailoBuckets.iec.length}, US:${hailoBuckets.us.length}, NZ/AU:${hailoBuckets.nzAu.length}), 3S (IEC:${s3Buckets.iec.length}, US:${s3Buckets.us.length}, NZ/AU:${s3Buckets.nzAu.length})`
);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query("BEGIN");

  await client.query(`
    ALTER TABLE "03_entrega"."db_internals_pricelist_items"
    ADD COLUMN IF NOT EXISTS "lift_prices" jsonb;
  `);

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

  const suppliersToInsert = [
    {
      pricelistId: "PL-2027-HAILO-SERVICE_LIFT",
      supplierId: "SUP-hailo",
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      supplierCountry: "Germany",
      site: "Haiger [Germany]",
      buckets: hailoBuckets,
    },
    {
      pricelistId: "PL-2027-3S-SERVICE_LIFT",
      supplierId: "SUP-3s",
      supplierName: "3S",
      supplierCountry: "China",
      site: "Beijing [China]",
      buckets: s3Buckets,
    },
  ];

  for (const sup of suppliersToInsert) {
    await client.query(
      `INSERT INTO "03_entrega"."db_internals_pricelists"
        (id, supplier_id, supplier_name, supplier_country, category, year, round, currency, status, is_awarded, awarded_sow, manufacturing_site, incoterm, notes)
       VALUES ($1, $2, $3, $4, 'Service Lift', 2027, 'Final / Awarded', 'EUR', 'active', false, 0, $5, 'FCA', 'Structured Service Lift matrix: Standard, EN81-44, US, NZ/AU + project add-ons')`,
      [sup.pricelistId, sup.supplierId, sup.supplierName, sup.supplierCountry, sup.site]
    );

    let inserted = 0;
    let withUsCount = 0;
    let withNzAuCount = 0;

    for (const ms of msPairs) {
      const msIs60Hz = /\b60\s*HZ\b/i.test(ms.fullTower);
      const iecMatch = matchMsTowerToBucket(ms, sup.buckets.iec);
      const usMatch = msIs60Hz ? matchMsTowerToBucket(ms, sup.buckets.us) : null;
      const nzAuMatch = !msIs60Hz ? matchMsTowerToBucket(ms, sup.buckets.nzAu) : null;

      if (!iecMatch && !usMatch && !nzAuMatch) continue;

      const usAddonObj = usMatch
        ? {
            signalingAndSound: usMatch.signalingAndSound ?? null,
            emergencyPullCord: usMatch.emergencyPullCord ?? null,
            callFunction: usMatch.callFunction ?? null,
          }
        : null;
      const nzAuAddonObj = nzAuMatch
        ? {
            signalingAndSound: nzAuMatch.signalingAndSound ?? null,
            emergencyPullCord: nzAuMatch.emergencyPullCord ?? null,
            callFunction: nzAuMatch.callFunction ?? null,
          }
        : null;

      const liftPrices = {
        baseStandard: iecMatch?.baseStandard ?? null,
        baseEn8144: iecMatch?.baseEn8144 ?? null,
        countryBases: {
          "United States": usMatch?.regionalPrice ?? null,
          Australia: nzAuMatch?.regionalPrice ?? null,
          "New Zealand": nzAuMatch?.regionalPrice ?? null,
        },
        signalingAndSound: iecMatch?.signalingAndSound ?? null,
        emergencyPullCord: iecMatch?.emergencyPullCord ?? null,
        callFunction: iecMatch?.callFunction ?? null,
        countryAddons: {
          "United States": usAddonObj,
          Australia: nzAuAddonObj,
          "New Zealand": nzAuAddonObj,
        },
      };

      if (liftPrices.countryBases["United States"] !== null) withUsCount++;
      if (liftPrices.countryBases["New Zealand"] !== null) withNzAuCount++;

      const defaultBase =
        liftPrices.baseEn8144 ??
        liftPrices.baseStandard ??
        liftPrices.countryBases["United States"] ??
        liftPrices.countryBases["Australia"] ??
        liftPrices.countryBases["New Zealand"] ??
        0;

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
          JSON.stringify(liftPrices),
        ]
      );
      inserted++;
    }
    console.log(
      `Inserted ${inserted} / ${msPairs.length} MS towers into ${sup.pricelistId} (${sup.supplierName}) [US norms: ${withUsCount}, NZ/AU norms: ${withNzAuCount}].`
    );
  }

  await client.query("COMMIT");
  console.log("Service Lift import with US & NZ/AU regional norms completed successfully.");
} catch (err) {
  await client.query("ROLLBACK");
  console.error("Import failed, rolled back:", err);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
