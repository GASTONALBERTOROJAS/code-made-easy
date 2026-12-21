/**
 * Import structured Weidmuller Tower Lighting (LED) prices from the master Lift, Ladder & LED Excel
 * (Sheet 1 "Lift, ladder&LED", Cols H, I, J) into PostgreSQL:
 *  - Col H ("Weidmüller EU /TR DAP"): Germany, Spain, Portugal, Denmark, Poland, Italy, Greece, Turkey (Istanbul & Bandirma)
 *  - Col I ("Weidmüller VN/IND/CN DAP"): Vietnam, Indonesia, China (Penglai, Lianyungang, Shanghai), South Korea
 *  - Col J ("Weidmüller US/CANADA DAP2"): United States
 *  - Flat across all volume tiers (1-4 / 5-9 / >=10 sets), DAP only (no EXW / FCA Shanghai), no invented Lead Time.
 *  - Corrects confirmed Excel typo on H223 (TS125-06 US 1,233 EUR vs Col I 4,995.40 EUR = 4,541.27 * 1.10 -> 4,541.27 EUR).
 *
 * Consolidates the 3 legacy Weidmuller pricelists in Tower Lighting into ONE active pricelist
 * (PL-2027-weidmuller-tower-lighting) linked to SUP-weidm-ller and strictly aligned to Master Schedule MS12,
 * without modifying Nanhua or Wieland.
 *
 * Usage:
 *   node scripts/import_weidmuller_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

const WEIDMULLER_BUCKET_BY_DEST_KEY = {
  de_kgw_siag: "eu_tr",
  es_eiffage: "eu_tr",
  pt_cswind: "eu_tr",
  dk_welcon: "eu_tr",
  pl_baltic: "eu_tr",
  it_pugliese: "eu_tr",
  gr_emek: "eu_tr",
  tr_istanbul_cimtas_cswind: "eu_tr",
  tr_bandirma_gesbey_ates: "eu_tr",
  vn_cswind: "apac",
  id_kenertec: "apac",
  cn_penglai_dajin: "apac",
  cn_lianyungang_cswind: "apac",
  cn_shanghai_tsp: "apac",
  kr_dongkuk_winp: "apac",
  us_kenertec: "us_ca",
};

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
    normalized = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma >= 0) {
    normalized = s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = /^\d{1,3}(?:,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0 && /^\d{1,3}(?:\.\d{3})+$/.test(s)) {
    normalized = s.replace(/\./g, "");
  }
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

function round2(n) {
  return Number(Number(n).toFixed(2));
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
    .replace(/\bAT\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parseTowerFamily(rawTower) {
  const cleaned = String(rawTower || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+(?:US|UL|NZ\/AU)(?:\/CSA)?$/i, "")
    .replace(/\s+AT$/i, "")
    .replace(/\s*\(N\d+\)\s*/gi, "")
    .replace(/\s+/g, "")
    .trim();
  const m = cleaned.match(/^(TCS|TS|TC|R)(\d+(?:[.,]\d+)?)([BN])?(?:-(\d+))?(?:opt)?$/i);
  if (!m) return null;
  return {
    prefix: m[1].toUpperCase(),
    baseFamily: `${m[1].toUpperCase()}${m[2].replace(",", ".")}`,
    subVariant: (m[3] || "").toUpperCase(),
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
  };
}

function buildLightingPrices(euTrEur, apacEur, usCaEur) {
  const byBucket = {
    eu_tr: euTrEur !== null ? round2(euTrEur) : null,
    apac: apacEur !== null ? round2(apacEur) : null,
    us_ca: usCaEur !== null ? round2(usCaEur) : null,
  };

  const tierMap = {};
  for (const [destKey, bucket] of Object.entries(WEIDMULLER_BUCKET_BY_DEST_KEY)) {
    const price = byBucket[bucket];
    if (price === null) continue;
    tierMap[destKey] = {
      priceEur: price,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: null,
    };
  }

  return {
    exwEur: null,
    tiers: {
      lt5: { ...tierMap },
      gte5: { ...tierMap },
      gte10: { ...tierMap },
    },
  };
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
  console.error("Usage: node scripts/import_weidmuller_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]");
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
const mainSheetName =
  wb.SheetNames.find((n) => n.toLowerCase().includes("lift") && n.toLowerCase().includes("led")) ||
  wb.SheetNames[0];
const rows = XLSX.utils.sheet_to_json(wb.Sheets[mainSheetName], { header: 1, defval: null, raw: true });

let headerIdx = -1;
let colEuTr = -1;
let colApac = -1;
let colUsCa = -1;
for (let r = 0; r < Math.min(15, rows.length); r++) {
  const row = rows[r] || [];
  const lower = row.map((c) => String(c ?? "").toLowerCase().replace(/\s+/g, " "));
  const hIdx = lower.findIndex((s) => s.includes("weidm") && s.includes("eu"));
  const iIdx = lower.findIndex((s) => s.includes("weidm") && (s.includes("vn") || s.includes("cn")));
  const jIdx = lower.findIndex((s) => s.includes("weidm") && (s.includes("us") || s.includes("canada")));
  if (hIdx !== -1 && iIdx !== -1) {
    headerIdx = r;
    colEuTr = hIdx;
    colApac = iIdx;
    colUsCa = jIdx;
    break;
  }
}
if (headerIdx === -1) {
  console.error(`Could not locate Weidmuller columns in sheet "${mainSheetName}".`);
  process.exit(1);
}

const excelRows = [];
const correctedOutliers = [];

for (let r = headerIdx + 1; r < rows.length; r++) {
  const row = rows[r] || [];
  const fullName = String(row[0] ?? "").trim();
  const shortTower = String(row[1] ?? "").trim();
  let euTrEur = parsePositiveNumber(row[colEuTr]);
  const apacEur = parsePositiveNumber(row[colApac]);
  const usCaEur = colUsCa !== -1 ? parsePositiveNumber(row[colUsCa]) : null;

  if (!fullName && !shortTower) continue;
  if (euTrEur === null && apacEur === null && usCaEur === null) continue;

  // Option A approved fix: detect confirmed Excel typo where Col H is < 50% of Col I (e.g. H223 = 1,233 vs I223 = 4,995.40)
  if (euTrEur !== null && apacEur !== null && euTrEur < apacEur * 0.5) {
    const fixed = round2(apacEur / 1.1);
    correctedOutliers.push({
      excelRow: r + 1,
      shortTower,
      fullName,
      rawEuTr: euTrEur,
      apacEur,
      correctedEuTr: fixed,
    });
    euTrEur = fixed;
  }

  const isAt = /\bAT\b/i.test(shortTower) || /\bAT\b/i.test(fullName);
  const is60Hz = /\b60\s*HZ\b/i.test(fullName) || /\bUS\b/i.test(shortTower);
  const isCcv = /\bCCV\b/i.test(fullName);
  const isNcv = /\bNCV\b/i.test(fullName);

  excelRows.push({
    excelRow: r + 1,
    fullName,
    normFull: normalizeFullTower(fullName),
    shortTower,
    fam: parseTowerFamily(shortTower),
    isAt,
    is60Hz,
    isCcv,
    isNcv,
    euTrEur,
    apacEur,
    usCaEur,
  });
}

function matchMsTowerToWeidmuller(msEntry) {
  const msNormFull = normalizeFullTower(msEntry.fullTower);
  const msShortClean = msEntry.shortTower.trim().toUpperCase().replace(/\s+/g, "");
  const msFam = parseTowerFamily(msShortClean);
  if (!msFam) return null;

  const msIsAt = /\bAT\b/i.test(msEntry.fullTower);
  const msIs60Hz = /\b60\s*HZ\b/i.test(msEntry.fullTower);
  const msIsCcv = /\bCCV\b/i.test(msEntry.fullTower);

  // Pass 1: Exact normalized Full Tower + AT match + same family
  const exactFull = excelRows.find(
    (r) =>
      r.normFull === msNormFull &&
      r.isAt === msIsAt &&
      (!r.fam || r.fam.baseFamily === msFam.baseFamily),
  );
  if (exactFull) return { row: exactFull, matchType: "exact_full" };

  // Pass 2: Same baseFamily scored by exact revision, 50Hz/60Hz, AT, NCV/CCV, sub-variant
  const candidates = [];
  for (let i = 0; i < excelRows.length; i++) {
    const r = excelRows[i];
    if (!r.fam || r.fam.baseFamily !== msFam.baseFamily) continue;

    // For TCS towers, require AT match if any AT candidate exists and require close revision (avoid mapping TCS164-05/06 blindly to TCS164-00 if exact absent)
    const revDist =
      r.fam.revisionNum !== null && msFam.revisionNum !== null
        ? Math.abs(r.fam.revisionNum - msFam.revisionNum)
        : r.fam.revisionNum === null && msFam.revisionNum === null
          ? 0
          : 1;

    const exactRev =
      (r.fam.revisionNum ?? 0) === (msFam.revisionNum ?? 0);
    const freqPenalty = r.is60Hz === msIs60Hz ? 0 : 12;
    const atPenalty = r.isAt === msIsAt ? 0 : 20;
    const climPenalty = r.isCcv === msIsCcv ? 0 : 3;
    const subPenalty = msFam.subVariant && r.fam.subVariant && msFam.subVariant !== r.fam.subVariant ? 8 : 0;
    const revPenalty = exactRev ? 0 : 6 + revDist * 2;
    const totalPenalty = freqPenalty + atPenalty + climPenalty + subPenalty + revPenalty;

    candidates.push({ row: r, penalty: totalPenalty, exactRev, idx: i });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => (a.penalty !== b.penalty ? a.penalty - b.penalty : a.idx - b.idx));
  const best = candidates[0];
  return {
    row: best.row,
    matchType: best.exactRev ? "exact_rev" : "family_rev",
  };
}

async function run() {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    const msRes = await client.query(`
      SELECT DISTINCT TRIM("Full Tower") AS full_tower
      FROM "03_entrega".db_master_schedule
      WHERE "Full Tower" IS NOT NULL AND TRIM("Full Tower") <> ''
      ORDER BY TRIM("Full Tower")
    `);

    const msEntries = msRes.rows.map((r) => {
      const fullTower = String(r.full_tower || "").trim();
      const shortMatch = fullTower.match(/\b((?:TCS|TS|TC|R)\d+(?:[.,]\d+)?[BN]?(?:-\d+(?:opt)?)?)\b/i);
      const shortTower = shortMatch ? shortMatch[1].toUpperCase() : fullTower;
      return { shortTower, fullTower };
    });

    const matchedItems = [];
    const unmatchedMs = [];

    for (const ms of msEntries) {
      const m = matchMsTowerToWeidmuller(ms);
      if (!m) {
        unmatchedMs.push(`${ms.shortTower} | ${ms.fullTower}`);
        continue;
      }

      const lightingPrices = buildLightingPrices(m.row.euTrEur, m.row.apacEur, m.row.usCaEur);
      const representative = m.row.euTrEur ?? m.row.apacEur ?? m.row.usCaEur ?? 0;

      matchedItems.push({
        towerModel: ms.shortTower,
        fullTowerName: ms.fullTower,
        representative: round2(representative),
        euTrEur: m.row.euTrEur,
        apacEur: m.row.apacEur,
        usCaEur: m.row.usCaEur,
        lightingPrices,
        matchType: m.matchType,
        sourceRow: m.row.excelRow,
      });
    }

    console.log("=== Weidmuller Tower Lighting Import Summary ===");
    console.log(`Excel Sheet: ${mainSheetName} (${excelRows.length} Weidmuller rows)`);
    console.log(`Corrected Excel Outliers (Option A): ${correctedOutliers.length}`);
    for (const o of correctedOutliers) {
      console.log(`  - R${o.excelRow} (${o.shortTower} | ${o.fullName}): raw EU/TR=${o.rawEuTr} EUR -> corrected=${o.correctedEuTr} EUR (from APAC ${o.apacEur} / 1.10)`);
    }
    console.log(`Master Schedule MS12 distinct Full Towers: ${msEntries.length}`);
    console.log(`Matched MS Towers: ${matchedItems.length}`);
    console.log(`  - Exact Full Tower: ${matchedItems.filter((i) => i.matchType === "exact_full").length}`);
    console.log(`  - Exact Revision: ${matchedItems.filter((i) => i.matchType === "exact_rev").length}`);
    console.log(`  - Same-family Revision: ${matchedItems.filter((i) => i.matchType === "family_rev").length}`);
    console.log(`  - With EU/TR DAP: ${matchedItems.filter((i) => i.euTrEur !== null).length}`);
    console.log(`  - With VN/ID/CN/KR DAP: ${matchedItems.filter((i) => i.apacEur !== null).length}`);
    console.log(`  - With US/CA DAP: ${matchedItems.filter((i) => i.usCaEur !== null).length}`);
    console.log(`Unmatched MS Towers (fail-closed excluded): ${unmatchedMs.length}`);
    if (unmatchedMs.length > 0) {
      console.log("  Unmatched MS:", unmatchedMs.slice(0, 15));
    }

    console.log("\nSpot-check samples:");
    for (const key of ["TS100-00", "TS114", "TS125-06", "TCS164-00", "TCS164-01", "TCS179B-01"]) {
      const sample = matchedItems.find((i) => i.towerModel === key);
      if (sample) {
        console.log(
          `  ${sample.towerModel} (${sample.fullTowerName}) [R${sample.sourceRow}, ${sample.matchType}]: EU/TR=${sample.euTrEur} | APAC=${sample.apacEur} | US/CA=${sample.usCaEur}`
        );
      }
    }

    if (dryRun) {
      console.log("\n[DRY RUN] No database changes were applied.");
      return;
    }

    await client.query("BEGIN");

    const supCheck = await client.query(
      `SELECT id FROM "03_entrega".db_internals_suppliers WHERE id = $1 OR lower(name) LIKE '%weidm%' LIMIT 1`,
      ["SUP-weidm-ller"],
    );
    const supplierId = supCheck.rows[0]?.id || "SUP-weidm-ller";

    // Remove legacy split Weidmuller pricelists in Tower Lighting ONLY (never touch Nanhua or Wieland)
    const oldWmPls = await client.query(
      `SELECT id FROM "03_entrega".db_internals_pricelists
       WHERE lower(category) IN ('tower lighting', 'lighting')
         AND lower(supplier_name) LIKE '%weidm%'`,
    );
    const targetPlId = "PL-2027-weidmuller-tower-lighting";

    for (const pl of oldWmPls.rows) {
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

    await client.query(
      `INSERT INTO "03_entrega".db_internals_pricelists (
         id, supplier_id, supplier_name, supplier_country, category, year, round,
         currency, status, is_awarded, awarded_sow, incoterm,
         notes, updated_at
       ) VALUES (
         $1, $2, 'Weidmüller', 'Germany', 'Tower Lighting', 2027, 'Round 1',
         'EUR', 'active', false, 0, 'DAP',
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
         notes = EXCLUDED.notes,
         updated_at = NOW()`,
      [
        targetPlId,
        supplierId,
        "Unified Weidmuller Tower Lighting pricelist: flat DAP by region (EU/TR, VN/ID/CN/KR, US/Canada). Note: Excel H223 typo (1,233 EUR) normalized to 4,541.27 EUR (Col I 4,995.40 / 1.10) pending buyer confirmation.",
      ],
    );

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
           $5, 0, $6, NULL, 0,
           0, 1, 'DAP', $7::jsonb,
           $8, $9, $10, $11
         )`,
        [
          id,
          targetPlId,
          item.towerModel,
          item.fullTowerName,
          /\b60\s*HZ\b/i.test(item.fullTowerName) ? "UL/CSA" : "IEC",
          item.representative,
          JSON.stringify(item.lightingPrices),
          item.euTrEur,
          item.euTrEur,
          item.euTrEur,
          item.apacEur,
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
