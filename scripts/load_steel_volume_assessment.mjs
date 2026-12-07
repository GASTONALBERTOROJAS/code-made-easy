import path from "node:path";
import fs from "node:fs";
import XLSX from "xlsx";
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const STEEL_VA_REGIONS = [
  "APAC without CN",
  "CN",
  "ES/PT-UK",
  "TUR_Exp",
  "TUR_Dom",
  "TUR_YEKA",
  "ES/PT",
  "DK",
  "DE",
  "PL",
  "ITA/GRC",
  "USA",
  "CAN",
];

function classifySteelRegion(msRegion, factory, countryShort, projectName) {
  const reg = String(msRegion || "").trim();
  const regUp = reg.toUpperCase();
  const fac = String(factory || "").trim().toUpperCase();
  const ctry = String(countryShort || "").trim().toUpperCase();
  const proj = String(projectName || "").trim().toUpperCase();

  if (regUp === "DE/DK/PL") {
    if (fac.includes("DNK") || fac.includes("WELCON")) return "DK";
    if (fac.includes("POL") || fac.includes("BALTIC") || fac.includes("GSG") || fac.includes("WINDAR_POL")) return "PL";
    return "DE";
  }
  if (regUp === "TUR") {
    if (proj.includes("YEKA")) return "TUR_YEKA";
    if (ctry === "TR" || ctry === "TUR") return "TUR_Dom";
    return "TUR_Exp";
  }
  if (regUp === "ES/PT") {
    if (ctry === "UK" || ctry === "GB") return "ES/PT-UK";
    return "ES/PT";
  }
  if (regUp === "APAC WITHOUT CN") return "APAC without CN";
  if (regUp === "CN" || regUp === "CHN") return "CN";
  if (regUp === "ITA/GRC") return "ITA/GRC";
  if (regUp === "USA" || regUp === "US") return "USA";
  if (regUp === "CAN" || regUp === "CANADA") return "CAN";
  return reg || "DE";
}

function cellVal(sheet, r1, c1) {
  const addr = XLSX.utils.encode_cell({ r: r1 - 1, c: c1 - 1 });
  const cell = sheet[addr];
  return cell ? cell.v : null;
}

function fmtExcelDate(val) {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && val > 20000 && val < 70000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      const mm = String(d.m).padStart(2, "0");
      const dd = String(d.d).padStart(2, "0");
      return `${d.y}-${mm}-${dd}`;
    }
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  return s || null;
}

function matchDbContractId(contractName, dbContracts) {
  const cn = contractName.toLowerCase();
  const pairs = [
    ["xingcheng", "citic"],
    ["nisco", "nanjing"],
    ["shou steel", "shougang"],
    ["yingkou", "yingkou"],
    ["ilg", "ilsenburger"],
    ["arcelor", "arcelormittal"],
  ];
  for (const [srcKw, dstKw] of pairs) {
    if (cn.includes(srcKw)) {
      for (const row of dbContracts) {
        const hay = `${row.contract_name || ""} ${row.supplier_name || ""}`.toLowerCase();
        if (hay.includes(dstKw)) return row.id;
      }
    }
  }
  return null;
}

async function ensureTables(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_volume_snapshots" (
      "id" text PRIMARY KEY,
      "plan_year" integer NOT NULL,
      "ms_version" text NOT NULL,
      "previous_ms_version" text,
      "source_file" text,
      "total_wtgs" real NOT NULL DEFAULT 0,
      "total_mt" real NOT NULL DEFAULT 0,
      "not_awarded_mt" real NOT NULL DEFAULT 0,
      "previous_total_mt" real,
      "previous_region_totals" jsonb,
      "uploaded_by" text,
      "created_at" timestamptz DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_volume_lines" (
      "id" text PRIMARY KEY,
      "snapshot_id" text NOT NULL REFERENCES "03_entrega"."db_steel_volume_snapshots"("id") ON DELETE CASCADE,
      "row_index" integer NOT NULL,
      "project_key" text,
      "country_short" text,
      "project_name" text NOT NULL,
      "wtg_total" real DEFAULT 0,
      "platform" text,
      "tower_model" text,
      "order_intake_date" text,
      "item" text,
      "milestone" text,
      "factory" text,
      "tower_weight_mt" real NOT NULL DEFAULT 0,
      "ms_region" text,
      "steel_region" text NOT NULL,
      "ordered_or_awarded" text,
      "is_awarded" boolean NOT NULL DEFAULT false,
      "wtgs_monthly" jsonb NOT NULL,
      "mt_monthly" jsonb NOT NULL,
      "total_wtgs" real NOT NULL DEFAULT 0,
      "total_mt" real NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS "03_entrega"."db_steel_volume_cras" (
      "id" text PRIMARY KEY,
      "snapshot_id" text NOT NULL REFERENCES "03_entrega"."db_steel_volume_snapshots"("id") ON DELETE CASCADE,
      "sort_order" integer NOT NULL DEFAULT 0,
      "cra_region" text NOT NULL,
      "contract_name" text NOT NULL,
      "linked_steel_contract_id" text,
      "volume_for_year_mt" real NOT NULL DEFAULT 0,
      "consumed_before_mt" real NOT NULL DEFAULT 0,
      "consumed_current_month_mt" real NOT NULL DEFAULT 0,
      "total_consumed_mt" real NOT NULL DEFAULT 0,
      "remaining_mt" real NOT NULL DEFAULT 0,
      "last_shipment_date" text,
      "project_exw_covered_date" text,
      "notes" text
    );
  `);
}

async function main() {
  const excelPath = process.argv[2];
  if (!excelPath) {
    throw new Error("Usage: node scripts/load_steel_volume_assessment.mjs <path-to-master-schedule.xlsx>");
  }
  if (!fs.existsSync(excelPath)) {
    throw new Error(`Excel file not found: ${excelPath}`);
  }

  const wb = XLSX.readFile(excelPath, { cellDates: false });
  const ms = wb.Sheets["MS"];
  const vaAll = wb.Sheets["Volume assessment -Steel"];
  const vaNa = wb.Sheets["Volume assessment -Steel (Not A"];

  const msRange = XLSX.utils.decode_range(ms["!ref"]);
  const msVersion = String(cellVal(ms, 2, 1) || "MS 11").trim();
  const planYear = 2027;
  const snapshotId = `${planYear}::${msVersion.replace(/\s+/g, "")}`;

  // 1. Exact MS10 baseline totals per region
  const prevRegionTotals = {};
  for (let r = 2; r <= 14; r++) {
    const reg = String(cellVal(vaAll, r, 1) || "").trim();
    const val = cellVal(vaAll, r, 15);
    if (reg && val !== null && val !== undefined) {
      prevRegionTotals[reg] = Math.round(Number(val));
    }
  }
  const prevTotalMt = Object.values(prevRegionTotals).reduce((s, v) => s + v, 0);

  // 2. Active MS lines
  const lines = [];
  for (let r = 6; r <= msRange.e.r + 1; r++) {
    const proj = cellVal(ms, r, 3);
    if (!proj) continue;
    const wt = Number(cellVal(ms, r, 11)) || 0;
    const wtgsMonthly = [];
    const mtMonthly = [];
    for (let c = 14; c <= 25; c++) wtgsMonthly.push(Number((Number(cellVal(ms, r, c)) || 0).toFixed(4)));
    for (let c = 26; c <= 37; c++) mtMonthly.push(Number((Number(cellVal(ms, r, c)) || 0).toFixed(4)));
    const totalWtgs = Number(wtgsMonthly.reduce((s, v) => s + v, 0).toFixed(4));
    const totalMt = Number(mtMonthly.reduce((s, v) => s + v, 0).toFixed(4));
    if (totalWtgs === 0 && totalMt === 0) continue;

    const projectKey = String(cellVal(ms, r, 1) || "").trim() || null;
    const countryShort = String(cellVal(ms, r, 2) || "").trim() || null;
    const projectName = String(proj).trim();
    const wtgTotal = Number(cellVal(ms, r, 4)) || 0;
    const platform = String(cellVal(ms, r, 5) || "").trim() || null;
    const towerModel = String(cellVal(ms, r, 6) || "").trim() || null;
    const orderIntakeDate = fmtExcelDate(cellVal(ms, r, 7));
    const item = String(cellVal(ms, r, 8) || "").trim() || null;
    const milestone = String(cellVal(ms, r, 9) || "").trim() || null;
    const factory = String(cellVal(ms, r, 10) || "").trim() || null;
    const msRegion = String(cellVal(ms, r, 12) || "").trim() || null;
    const ordRaw = cellVal(ms, r, 13);
    const orderedStr = ordRaw === null || ordRaw === undefined ? "0" : String(ordRaw).trim();
    const isAwarded = orderedStr !== "" && orderedStr !== "0" && orderedStr !== "0.0";
    const steelRegion = classifySteelRegion(msRegion, factory, countryShort, projectName);

    lines.push({
      id: `${snapshotId}::R${r}`,
      rowIndex: r,
      projectKey,
      countryShort,
      projectName,
      wtgTotal,
      platform,
      towerModel,
      orderIntakeDate,
      item,
      milestone,
      factory,
      towerWeightMt: wt,
      msRegion,
      steelRegion,
      orderedOrAwarded: isAwarded ? orderedStr : "0",
      isAwarded,
      wtgsMonthly,
      mtMonthly,
      totalWtgs,
      totalMt,
    });
  }

  // Exact rounded totals
  const regFy = new Map();
  const regNa = new Map();
  for (const reg of STEEL_VA_REGIONS) {
    regFy.set(reg, new Array(12).fill(0));
    regNa.set(reg, new Array(12).fill(0));
  }
  for (const ln of lines) {
    const f = regFy.get(ln.steelRegion);
    const n = regNa.get(ln.steelRegion);
    for (let m = 0; m < 12; m++) {
      f[m] += ln.mtMonthly[m];
      if (!ln.isAwarded) n[m] += ln.mtMonthly[m];
    }
  }
  const totalWtgs = Number(lines.reduce((s, l) => s + l.totalWtgs, 0).toFixed(2));
  const totalMt = STEEL_VA_REGIONS.reduce(
    (s, r) => s + regFy.get(r).reduce((a, v) => a + Math.round(v), 0),
    0
  );
  const notAwardedMt = STEEL_VA_REGIONS.reduce(
    (s, r) => s + regNa.get(r).reduce((a, v) => a + Math.round(v), 0),
    0
  );

  // 3. Extract real 2027 CRA rows from Volume assessment -Steel (R2..R15) + Nucor + Erdemir
  const cras = [];
  let curCraReg = "CN";
  let sortOrder = 1;
  for (let r = 2; r <= 15; r++) {
    const regCell = cellVal(vaAll, r, 18);
    if (regCell) curCraReg = String(regCell).trim();
    const cname = cellVal(vaAll, r, 19);
    if (!cname) continue;
    const vol = Number(cellVal(vaAll, r, 20)) || 0;
    const before = Number(cellVal(vaAll, r, 21)) || 0;
    const curM = Number(cellVal(vaAll, r, 22)) || 0;
    const totCons = Number(cellVal(vaAll, r, 23)) || before + curM;
    const rem = Number(cellVal(vaAll, r, 24)) ?? Math.max(0, vol - totCons);
    const lastShip = fmtExcelDate(cellVal(vaAll, r, 25));
    const exwCov = fmtExcelDate(cellVal(vaAll, r, 26));
    cras.push({
      id: `${snapshotId}::CRA${String(sortOrder).padStart(2, "0")}`,
      sortOrder,
      craRegion: curCraReg,
      contractName: String(cname).trim(),
      volumeForYearMt: Number(vol.toFixed(3)),
      consumedBeforeMt: Number(before.toFixed(3)),
      consumedCurrentMonthMt: Number(curM.toFixed(3)),
      totalConsumedMt: Number(totCons.toFixed(3)),
      remainingMt: Number(rem.toFixed(3)),
      lastShipmentDate: lastShip,
      projectExwCoveredDate: exwCov,
      notes: `Loaded from ${path.basename(excelPath)} (${msVersion})`,
    });
    sortOrder++;
  }

  const nucorFy = Number(cellVal(vaAll, 40, 21)) || 0;
  const nucorNaRest = Number(cellVal(vaNa, 34, 20)) || 0;
  if (nucorFy > 0) {
    cras.push({
      id: `${snapshotId}::CRA${String(sortOrder).padStart(2, "0")}`,
      sortOrder,
      craRegion: "US",
      contractName: "Nucor-2027 (USA)",
      volumeForYearMt: nucorFy,
      consumedBeforeMt: Math.max(0, nucorFy - nucorNaRest),
      consumedCurrentMonthMt: 0,
      totalConsumedMt: Math.max(0, nucorFy - nucorNaRest),
      remainingMt: nucorNaRest,
      lastShipmentDate: null,
      projectExwCoveredDate: null,
      notes: "US domestic mill allocation (Volume assessment -Steel R40)",
    });
    sortOrder++;
  }

  const erdemirNaRest = Number(cellVal(vaNa, 28, 20)) || 0;
  if (erdemirNaRest > 0) {
    cras.push({
      id: `${snapshotId}::CRA${String(sortOrder).padStart(2, "0")}`,
      sortOrder,
      craRegion: "TUR_YEKA",
      contractName: "Erdemir-2027 (TUR YEKA 70%)",
      volumeForYearMt: erdemirNaRest,
      consumedBeforeMt: 0,
      consumedCurrentMonthMt: 0,
      totalConsumedMt: 0,
      remainingMt: erdemirNaRest,
      lastShipmentDate: null,
      projectExwCoveredDate: null,
      notes: "Turkish local-content CRA for YEKA 70% share (Not Awarded R28)",
    });
  }

  // 4. Write to PostgreSQL
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    await ensureTables(client);

    const dbContractsRes = await client.query(
      `SELECT id, contract_name, supplier_name FROM "03_entrega"."db_steel_contracts"`
    );
    const dbContracts = dbContractsRes.rows;

    await client.query(
      `INSERT INTO "03_entrega"."db_steel_volume_snapshots"
        (id, plan_year, ms_version, previous_ms_version, source_file,
         total_wtgs, total_mt, not_awarded_mt, previous_total_mt, previous_region_totals, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11)
       ON CONFLICT (id) DO UPDATE SET
         plan_year = EXCLUDED.plan_year,
         ms_version = EXCLUDED.ms_version,
         previous_ms_version = EXCLUDED.previous_ms_version,
         source_file = EXCLUDED.source_file,
         total_wtgs = EXCLUDED.total_wtgs,
         total_mt = EXCLUDED.total_mt,
         not_awarded_mt = EXCLUDED.not_awarded_mt,
         previous_total_mt = EXCLUDED.previous_total_mt,
         previous_region_totals = EXCLUDED.previous_region_totals,
         uploaded_by = EXCLUDED.uploaded_by,
         created_at = now()`,
      [
        snapshotId,
        planYear,
        msVersion,
        "MS 10",
        path.basename(excelPath),
        totalWtgs,
        totalMt,
        notAwardedMt,
        prevTotalMt,
        JSON.stringify(prevRegionTotals),
        "VEGA ETL (Official MS Excel)",
      ]
    );

    await client.query(
      `DELETE FROM "03_entrega"."db_steel_volume_lines" WHERE snapshot_id = $1`,
      [snapshotId]
    );
    for (const ln of lines) {
      await client.query(
        `INSERT INTO "03_entrega"."db_steel_volume_lines"
          (id, snapshot_id, row_index, project_key, country_short, project_name, wtg_total,
           platform, tower_model, order_intake_date, item, milestone, factory, tower_weight_mt,
           ms_region, steel_region, ordered_or_awarded, is_awarded, wtgs_monthly, mt_monthly,
           total_wtgs, total_mt)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20::jsonb,$21,$22)`,
        [
          ln.id, snapshotId, ln.rowIndex, ln.projectKey, ln.countryShort, ln.projectName, ln.wtgTotal,
          ln.platform, ln.towerModel, ln.orderIntakeDate, ln.item, ln.milestone, ln.factory,
          ln.towerWeightMt, ln.msRegion, ln.steelRegion, ln.orderedOrAwarded, ln.isAwarded,
          JSON.stringify(ln.wtgsMonthly), JSON.stringify(ln.mtMonthly), ln.totalWtgs, ln.totalMt,
        ]
      );
    }

    await client.query(
      `DELETE FROM "03_entrega"."db_steel_volume_cras" WHERE snapshot_id = $1`,
      [snapshotId]
    );
    for (const cra of cras) {
      const linkedId = matchDbContractId(cra.contractName, dbContracts);
      await client.query(
        `INSERT INTO "03_entrega"."db_steel_volume_cras"
          (id, snapshot_id, sort_order, cra_region, contract_name, linked_steel_contract_id,
           volume_for_year_mt, consumed_before_mt, consumed_current_month_mt,
           total_consumed_mt, remaining_mt, last_shipment_date, project_exw_covered_date, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [
          cra.id, snapshotId, cra.sortOrder, cra.craRegion, cra.contractName, linkedId,
          cra.volumeForYearMt, cra.consumedBeforeMt, cra.consumedCurrentMonthMt,
          cra.totalConsumedMt, cra.remainingMt, cra.lastShipmentDate, cra.projectExwCoveredDate, cra.notes,
        ]
      );
    }

    await client.query("COMMIT");
    console.log(`Loaded snapshot '${snapshotId}': ${lines.length} MS lines, ${cras.length} CRA rows.`);

    // 5. STRICT AUTOMATED RECONCILIATION: Query back from PostgreSQL vs Excel cell-by-cell
    const dbLinesRes = await client.query(
      `SELECT steel_region, is_awarded, mt_monthly FROM "03_entrega"."db_steel_volume_lines" WHERE snapshot_id = $1`,
      [snapshotId]
    );
    const pgFy = new Map();
    const pgNa = new Map();
    for (const reg of STEEL_VA_REGIONS) {
      pgFy.set(reg, new Array(12).fill(0));
      pgNa.set(reg, new Array(12).fill(0));
    }
    for (const row of dbLinesRes.rows) {
      const arr = row.mt_monthly || [];
      for (let m = 0; m < 12; m++) {
        const v = Number(arr[m]) || 0;
        pgFy.get(row.steel_region)[m] += v;
        if (!row.is_awarded) pgNa.get(row.steel_region)[m] += v;
      }
    }

    console.log("\n=== STRICT POSTGRESQL vs EXCEL RECONCILIATION (13 Regions x 12 Months) ===");
    console.log("Region             |  Excel FY |     PG FY |  Diff ||  Excel NA |     PG NA |  Diff");
    console.log("-".repeat(86));
    let maxCellDiffFy = 0;
    let maxCellDiffNa = 0;
    let totExFy = 0, totPgFy = 0, totExNa = 0, totPgNa = 0;

    for (let r = 2; r <= 14; r++) {
      const reg = String(cellVal(vaAll, r, 1)).trim();
      let sExFy = 0, sPgFy = 0, sExNa = 0, sPgNa = 0;
      for (let m = 0; m < 12; m++) {
        const eFy = Math.round(Number(cellVal(vaAll, r, m + 2)) || 0);
        const pFy = Math.round(pgFy.get(reg)[m]);
        const eNa = Math.round(Number(cellVal(vaNa, r, m + 2)) || 0);
        const pNa = Math.round(pgNa.get(reg)[m]);
        maxCellDiffFy = Math.max(maxCellDiffFy, Math.abs(pFy - eFy));
        maxCellDiffNa = Math.max(maxCellDiffNa, Math.abs(pNa - eNa));
        sExFy += eFy; sPgFy += pFy; sExNa += eNa; sPgNa += pNa;
      }
      totExFy += sExFy; totPgFy += sPgFy; totExNa += sExNa; totPgNa += sPgNa;
      const dFy = sPgFy - sExFy;
      const dNa = sPgNa - sExNa;
      console.log(
        `${reg.padEnd(18)} | ${String(sExFy).padStart(9)} | ${String(sPgFy).padStart(9)} | ${String((dFy >= 0 ? "+" : "") + dFy).padStart(5)} || ${String(sExNa).padStart(9)} | ${String(sPgNa).padStart(9)} | ${String((dNa >= 0 ? "+" : "") + dNa).padStart(5)}`
      );
    }
    console.log("-".repeat(86));
    const dtFy = totPgFy - totExFy;
    const dtNa = totPgNa - totExNa;
    console.log(
      `${"TOTAL".padEnd(18)} | ${String(totExFy).padStart(9)} | ${String(totPgFy).padStart(9)} | ${String((dtFy >= 0 ? "+" : "") + dtFy).padStart(5)} || ${String(totExNa).padStart(9)} | ${String(totPgNa).padStart(9)} | ${String((dtNa >= 0 ? "+" : "") + dtNa).padStart(5)}`
    );
    console.log(`Max single month/region cell deviation: FY=${maxCellDiffFy} MT, NA=${maxCellDiffNa} MT`);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
