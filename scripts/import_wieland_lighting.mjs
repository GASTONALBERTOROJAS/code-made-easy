/**
 * Import structured Wieland Tower Lighting (LED) prices from the master Lift, Ladder & LED Excel
 * ("Wieland" sheet) into PostgreSQL:
 *  - Base EXW (Col B) + exact DAP factors per region and volume tier:
 *    - DAP DE Truck (+0% = x1.00)
 *    - DAP EU Truck (+3% = x1.03)
 *    - DAP TUR Truck: 1-4 sets (+12% = x1.12), 5-9 sets (+9% = x1.09), >=10 sets (+6% = x1.06)
 *    - DAP APAC/CHINA/US Seafreight: 1-4 sets (+15% = x1.15), 5-9 sets (+12% = x1.12), >=10 sets (+10% = x1.10)
 *  - Strictly isolates the 3 tower blocks in Wieland's sheet:
 *    1. IEC 50Hz TS towers (R6-R44) -> matched ONLY to 50Hz TS Master Schedule towers
 *    2. US/CA 60Hz towers (R46-R53) -> matched ONLY to 60Hz Master Schedule towers
 *    3. TCS hybrid towers (R55-R61) -> matched ONLY to TCS Master Schedule towers (R62-R68 empty -> fail-closed)
 *
 * Consolidates legacy Wieland pricelists in Tower Lighting into ONE active pricelist
 * (PL-2027-wieland-tower-lighting) linked to SUP-wieland without modifying Nanhua or Weidmuller.
 *
 * Usage:
 *   node scripts/import_wieland_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]
 */

import fs from "node:fs";
import crypto from "node:crypto";
import "dotenv/config";
import pg from "pg";
import XLSX from "xlsx";

const WIELAND_BUCKET_BY_DEST_KEY = {
  de_kgw_siag: "de",
  es_eiffage: "eu",
  pt_cswind: "eu",
  dk_welcon: "eu",
  pl_baltic: "eu",
  it_pugliese: "eu",
  gr_emek: "eu",
  tr_istanbul_cimtas_cswind: "tr",
  tr_bandirma_gesbey_ates: "tr",
  cn_penglai_dajin: "seafreight",
  cn_lianyungang_cswind: "seafreight",
  cn_shanghai_tsp: "seafreight",
  vn_cswind: "seafreight",
  kr_dongkuk_winp: "seafreight",
  id_kenertec: "seafreight",
  us_kenertec: "seafreight",
  mx_windar: "seafreight",
};

const WIELAND_SURCHARGE_BY_BUCKET = {
  de: { lt5: 0, gte5: 0, gte10: 0 },
  eu: { lt5: 3, gte5: 3, gte10: 3 },
  tr: { lt5: 12, gte5: 9, gte10: 6 },
  seafreight: { lt5: 15, gte5: 12, gte10: 10 },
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

function extractTowerTokens(rawName) {
  const cleaned = String(rawName || "")
    .replace(/[\u200b\u00a0]/g, " ")
    .replace(/\r?\n/g, " ")
    .toUpperCase();
  const matches = [...cleaned.matchAll(/((?:TCS|TS)\d+[BN]?(?:-\d{2})?)/g)].map((m) => m[1]);
  return [...new Set(matches)];
}

function parseTowerFamily(token) {
  const clean = String(token || "").trim().toUpperCase();
  const m = clean.match(/^(TCS|TS)(\d+)([BN])?(?:-(\d+))?$/);
  if (!m) return null;
  return {
    prefix: m[1],
    height: m[2],
    baseFamily: `${m[1]}${m[2]}`,
    subVariant: m[3] || "",
    revisionNum: m[4] !== undefined ? parseInt(m[4], 10) : null,
  };
}

function buildLightingPricesFromRow(wRow) {
  const exw = round2(wRow.exwEur);
  const regional = {
    de: {
      lt5: round2(wRow.dapDe ?? exw * 1.0),
      gte5: round2(wRow.dapDe ?? exw * 1.0),
      gte10: round2(wRow.dapDe ?? exw * 1.0),
    },
    eu: {
      lt5: round2(wRow.dapEu ?? exw * 1.03),
      gte5: round2(wRow.dapEu ?? exw * 1.03),
      gte10: round2(wRow.dapEu ?? exw * 1.03),
    },
    tr: {
      lt5: round2(wRow.dapTr1 ?? exw * 1.12),
      gte5: round2(wRow.dapTr2 ?? exw * 1.09),
      gte10: round2(wRow.dapTr3 ?? exw * 1.06),
    },
    seafreight: {
      lt5: round2(wRow.dapSea1 ?? exw * 1.15),
      gte5: round2(wRow.dapSea2 ?? exw * 1.12),
      gte10: round2(wRow.dapSea3 ?? exw * 1.1),
    },
  };

  const lt5 = {};
  const gte5 = {};
  const gte10 = {};

  for (const [destKey, bucket] of Object.entries(WIELAND_BUCKET_BY_DEST_KEY)) {
    const sur = WIELAND_SURCHARGE_BY_BUCKET[bucket];
    lt5[destKey] = {
      priceEur: regional[bucket].lt5,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.lt5,
    };
    gte5[destKey] = {
      priceEur: regional[bucket].gte5,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.gte5,
    };
    gte10[destKey] = {
      priceEur: regional[bucket].gte10,
      incoterm: "DAP",
      leadTimeDays: null,
      currency: "EUR",
      surchargePct: sur.gte10,
    };
  }

  return {
    exwEur: exw,
    tiers: { lt5, gte5, gte10 },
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
  console.error("Usage: node scripts/import_wieland_lighting.mjs --file <path-to-excel.xlsx> [--dry-run]");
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
const wielandSheetName = wb.SheetNames.find((n) => n.trim().toLowerCase() === "wieland");
if (!wielandSheetName) {
  console.error('Could not find sheet "Wieland" in workbook.');
  process.exit(1);
}
const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wielandSheetName], { header: 1, defval: null, raw: true });

// Detect block boundaries dynamically by section headers ("US/CA Tower types", "TCS Tower Type")
let usStartIdx = rawRows.findIndex((r) => String(r?.[0] || "").toLowerCase().includes("us/ca tower"));
let tcsStartIdx = rawRows.findIndex((r) => String(r?.[0] || "").toLowerCase().includes("tcs tower type"));
if (usStartIdx < 0) usStartIdx = 44;
if (tcsStartIdx < 0) tcsStartIdx = 53;

const iecRows = [];
const usRows = [];
const tcsRows = [];

for (let r = 5; r < rawRows.length; r++) {
  if (r === usStartIdx || r === tcsStartIdx) continue;
  const row = rawRows[r] || [];
  const rawName = String(row[0] || "")
    .replace(/[\u200b\u00a0]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!rawName) continue;

  const exwEur = parsePositiveNumber(row[1]);
  if (exwEur === null) continue; // fail-closed: skip empty / 0 EUR rows

  const tokens = extractTowerTokens(row[0]);
  if (tokens.length === 0) continue;

  const entry = {
    excelRow: r + 1,
    rawName,
    tokens,
    isAt: /\bAT\b/i.test(rawName),
    exwEur,
    dapDe: parsePositiveNumber(row[2]),
    dapEu: parsePositiveNumber(row[3]),
    dapTr1: parsePositiveNumber(row[4]),
    dapTr2: parsePositiveNumber(row[5]),
    dapTr3: parsePositiveNumber(row[6]),
    dapSea1: parsePositiveNumber(row[7]),
    dapSea2: parsePositiveNumber(row[8]),
    dapSea3: parsePositiveNumber(row[9]),
  };

  if (r > tcsStartIdx) {
    tcsRows.push(entry);
  } else if (r > usStartIdx) {
    usRows.push(entry);
  } else {
    iecRows.push(entry);
  }
}

function matchMsTowerToWieland(msEntry) {
  const full = msEntry.fullTower;
  const shortClean = msEntry.shortTower.trim().toUpperCase().replace(/\s+/g, "");
  const msFam = parseTowerFamily(shortClean);
  if (!msFam) return null;

  const isTcs = msFam.prefix === "TCS";
  const is60Hz = /\b60\s*HZ\b/i.test(full);
  const isAt = /\bAT\b/i.test(full);

  // 1. TCS Hybrid Block (strictly isolated)
  if (isTcs) {
    const candidates = [];
    for (const w of tcsRows) {
      for (const tok of w.tokens) {
        const wFam = parseTowerFamily(tok);
        if (!wFam || wFam.baseFamily !== msFam.baseFamily) continue;

        // Require exact revision match for TCS164-00 / -01 / -03 (never map TCS164-05/06 blindly unless exact or bare TCS164)
        const exactRev =
          wFam.revisionNum !== null && msFam.revisionNum !== null && wFam.revisionNum === msFam.revisionNum;
        const bareMsMatchesRev0 = msFam.revisionNum === null && (wFam.revisionNum === 0 || wFam.revisionNum === null);
        if (!exactRev && !bareMsMatchesRev0) continue;

        const atPenalty = w.isAt === isAt ? 0 : 1;
        candidates.push({ row: w, matchType: exactRev ? "tcs_exact" : "tcs_base", penalty: atPenalty });
      }
    }
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.penalty - b.penalty);
    return candidates[0];
  }

  // 2. US/CA 60Hz Block (strictly isolated — never fall back to 50Hz IEC prices!)
  if (is60Hz) {
    for (const w of usRows) {
      for (const tok of w.tokens) {
        if (tok === shortClean || `${tok}-00` === shortClean || tok === `${shortClean}-00`) {
          return { row: w, matchType: "us_60hz_exact", penalty: 0 };
        }
      }
    }
    return null;
  }

  // 3. IEC 50Hz TS Block
  // Pass 3a: exact token match (treating TS100 === TS100-00, TS105 === TS105-00, etc.)
  for (const w of iecRows) {
    for (const tok of w.tokens) {
      if (tok === shortClean || `${tok}-00` === shortClean || tok === `${shortClean}-00`) {
        return { row: w, matchType: "iec_exact", penalty: 0 };
      }
    }
  }

  // Pass 3b: same baseFamily (preferring bare family token or closest revision within exact same tower height)
  const familyCandidates = [];
  for (const w of iecRows) {
    for (const tok of w.tokens) {
      const wFam = parseTowerFamily(tok);
      if (!wFam || wFam.baseFamily !== msFam.baseFamily) continue;
      const revDist = Math.abs((wFam.revisionNum ?? 0) - (msFam.revisionNum ?? 0));
      const bareBonus = wFam.revisionNum === null ? 0 : 2;
      familyCandidates.push({
        row: w,
        matchType: "iec_family",
        penalty: bareBonus + revDist,
      });
    }
  }
  if (familyCandidates.length === 0) return null;
  familyCandidates.sort((a, b) => a.penalty - b.penalty);
  return familyCandidates[0];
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
    const familyFallbackLogs = [];
    const unmatchedMs = [];
    const usedWielandRows = new Set();

    for (const ms of msEntries) {
      const match = matchMsTowerToWieland(ms);
      if (!match) {
        unmatchedMs.push(`${ms.shortTower} | ${ms.fullTower}`);
        continue;
      }
      usedWielandRows.add(match.row.excelRow);
      if (match.matchType === "iec_family") {
        familyFallbackLogs.push(`${ms.shortTower} (${ms.fullTower}) <= ${match.row.rawName} (R${match.row.excelRow})`);
      }

      const lightingPrices = buildLightingPricesFromRow(match.row);
      matchedItems.push({
        towerModel: ms.shortTower,
        fullTowerName: ms.fullTower,
        exwEur: lightingPrices.exwEur,
        lightingPrices,
        matchType: match.matchType,
        sourceRow: match.row.excelRow,
      });
    }

    const unusedWieland = [...iecRows, ...usRows, ...tcsRows]
      .filter((w) => !usedWielandRows.has(w.excelRow))
      .map((w) => `R${w.excelRow}: ${w.rawName}`);

    console.log("=== Wieland Tower Lighting Import Summary ===");
    console.log(`Excel Wieland Sheet: ${iecRows.length} IEC + ${usRows.length} US/CA + ${tcsRows.length} TCS = ${iecRows.length + usRows.length + tcsRows.length} priced rows`);
    console.log(`Master Schedule MS12 distinct Full Towers: ${msEntries.length}`);
    console.log(`Matched MS Towers: ${matchedItems.length}`);
    console.log(`  - IEC exact: ${matchedItems.filter((i) => i.matchType === "iec_exact").length}`);
    console.log(`  - IEC family: ${matchedItems.filter((i) => i.matchType === "iec_family").length}`);
    console.log(`  - US/CA 60Hz exact: ${matchedItems.filter((i) => i.matchType === "us_60hz_exact").length}`);
    console.log(`  - TCS exact/base: ${matchedItems.filter((i) => i.matchType.startsWith("tcs_")).length}`);
    console.log(`Unmatched MS Towers (fail-closed excluded): ${unmatchedMs.length}`);
    if (familyFallbackLogs.length > 0) {
      console.log("\nFamily fallback matches (review):");
      for (const l of familyFallbackLogs) console.log("  -", l);
    }
    if (unusedWieland.length > 0) {
      console.log(`\nWieland Excel rows not in MS12 (excluded): ${unusedWieland.length}`, unusedWieland);
    }

    const sampleIec = matchedItems.find((i) => i.towerModel === "TS105-04");
    const sampleUs = matchedItems.find((i) => i.matchType === "us_60hz_exact");
    const sampleTcs = matchedItems.find((i) => i.matchType === "tcs_exact");
    console.log("\nSpot-check samples:");
    for (const s of [sampleIec, sampleUs, sampleTcs].filter(Boolean)) {
      console.log(`  ${s.towerModel} (${s.fullTowerName}) [R${s.sourceRow}]: EXW=${s.exwEur}, DE=${s.lightingPrices.tiers.lt5.de_kgw_siag.priceEur}, EU=${s.lightingPrices.tiers.lt5.es_eiffage.priceEur}, TR(1-4/5-9/10+)=${s.lightingPrices.tiers.lt5.tr_istanbul_cimtas_cswind.priceEur}/${s.lightingPrices.tiers.gte5.tr_istanbul_cimtas_cswind.priceEur}/${s.lightingPrices.tiers.gte10.tr_istanbul_cimtas_cswind.priceEur}, APAC(1-4/5-9/10+)=${s.lightingPrices.tiers.lt5.id_kenertec.priceEur}/${s.lightingPrices.tiers.gte5.id_kenertec.priceEur}/${s.lightingPrices.tiers.gte10.id_kenertec.priceEur}`);
    }

    if (dryRun) {
      console.log("\n[DRY RUN] No database changes were applied.");
      return;
    }

    await client.query("BEGIN");

    const supCheck = await client.query(
      `SELECT id FROM "03_entrega".db_internals_suppliers WHERE id = $1 OR lower(name) LIKE '%wieland%' LIMIT 1`,
      ["SUP-wieland"],
    );
    const supplierId = supCheck.rows[0]?.id || "SUP-wieland";

    // Remove legacy split Wieland pricelists in Tower Lighting ONLY (never touch Nanhua or Weidmuller)
    const oldWielandPls = await client.query(
      `SELECT id FROM "03_entrega".db_internals_pricelists
       WHERE lower(category) IN ('tower lighting', 'lighting')
         AND lower(supplier_name) LIKE '%wieland%'`,
    );
    const targetPlId = "PL-2027-wieland-tower-lighting";

    for (const pl of oldWielandPls.rows) {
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
         $1, $2, 'Wieland', 'Germany', 'Tower Lighting', 2027, 'Round 1',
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
        "Unified Wieland Tower Lighting pricelist: EXW base + DAP logistics factors (DE +0%, EU +3%, TR +12%/+9%/+6%, APAC/CN/US +15%/+12%/+10% for 1-4 / 5-9 / >=10 sets). IEC 50Hz, US/CA 60Hz, and TCS blocks strictly isolated.",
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
           $5, 0, $6, $7, 0,
           0, 1, 'DAP', $8::jsonb,
           $9, $10, $11, $12
         )`,
        [
          id,
          targetPlId,
          item.towerModel,
          item.fullTowerName,
          item.matchType === "us_60hz_exact" ? "UL/CSA" : "IEC",
          item.exwEur,
          item.exwEur,
          JSON.stringify(item.lightingPrices),
          item.lightingPrices.tiers.lt5.de_kgw_siag.priceEur,
          item.lightingPrices.tiers.lt5.es_eiffage.priceEur,
          item.lightingPrices.tiers.gte5.tr_istanbul_cimtas_cswind.priceEur,
          item.lightingPrices.tiers.gte5.cn_penglai_dajin.priceEur,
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
