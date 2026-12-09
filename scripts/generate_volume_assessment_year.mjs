import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const MTF_SCRAP_FACTOR = 1.05;

const COUNTRY_TO_ISO2 = {
  GERMANY: "DE", DEUTSCHLAND: "DE", DE: "DE",
  SPAIN: "ES", ESPANA: "ES", ES: "ES",
  PORTUGAL: "PT", PT: "PT",
  "UNITED KINGDOM": "UK", UK: "UK", GB: "UK", "GREAT BRITAIN": "UK",
  FRANCE: "FR", FR: "FR",
  TURKEY: "TR", TURKIYE: "TR", TR: "TR", TUR: "TR",
  POLAND: "PL", PL: "PL",
  DENMARK: "DK", DK: "DK",
  ITALY: "IT", IT: "IT",
  GREECE: "GR", GR: "GR",
  "UNITED STATES": "US", USA: "US", US: "US",
  CANADA: "CA", CAN: "CA", CA: "CA",
  CHINA: "CN", CN: "CN", CHN: "CN",
  AUSTRALIA: "AU", AU: "AU",
  FINLAND: "FI", FI: "FI",
  SWEDEN: "SE", SE: "SE",
  NORWAY: "NO", NO: "NO",
  BELGIUM: "BE", BE: "BE",
  NETHERLANDS: "NL", NL: "NL",
  IRELAND: "IE", IE: "IE",
  AUSTRIA: "AT", AT: "AT",
  ROMANIA: "RO", RO: "RO",
  LITHUANIA: "LT", LT: "LT",
  CROATIA: "HR", HR: "HR",
  SERBIA: "RS", RS: "RS",
  UKRAINE: "UA", UA: "UA",
  BRAZIL: "BR", BR: "BR",
  CHILE: "CL", CL: "CL",
  "SOUTH AFRICA": "ZA", ZA: "ZA",
  INDIA: "IN", IN: "IN",
  VIETNAM: "VN", VN: "VN",
  INDONESIA: "ID", ID: "ID",
  "SOUTH KOREA": "KR", KR: "KR",
};

function toCountryShort(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return null;
  if (COUNTRY_TO_ISO2[s]) return COUNTRY_TO_ISO2[s];
  return s.length === 2 ? s : s.slice(0, 2);
}

function deriveMsRegion(factory, countryShort, mfrRegion) {
  const f = String(factory || "").toUpperCase();
  const r = String(mfrRegion || "").toUpperCase();
  const c = String(countryShort || "").toUpperCase();

  if (f.includes("TUR") || f.includes("GESBEY") || f.includes("ATES") || f.includes("CSWIND TURKEY") || f.includes("CS WIND_TUR") || r.includes("TURK")) {
    return "TUR";
  }
  if (f.includes("ESP") || f.includes("PRT") || f.includes("EIFFAGE") || f.includes("TECNOARANDA") || f.includes("WINDAR ASTURIAS") || f.includes("GRI SEVILLA") || f.includes("CS WIND ON_PRT")) {
    return "ES/PT";
  }
  if (f.includes("DNK") || f.includes("WELCON") || f.includes("POL") || f.includes("BALTIC") || f.includes("GSG") || f.includes("DEU") || f.includes("SIAG") || f.includes("KGW") || f.includes("CZE") || f.includes("SMB")) {
    return "DE/DK/PL";
  }
  if (f.includes("ITA") || f.includes("GRC") || f.includes("EMEK") || f.includes("PUGLIESE")) {
    return "ITA/GRC";
  }
  if (f.includes("USA") || f.includes("MARMEN") || f.includes("BROADWIND") || f.includes("ARCOSA") || f.includes("VESTAS_USA") || c === "US") {
    return "USA";
  }
  if (f.includes("CAN") || f.includes("QUEBEC") || c === "CA") {
    return "CAN";
  }
  if (f.includes("VNM") || f.includes("IDN") || f.includes("KENERTEC") || f.includes("IND") || f.includes("VIETNAM")) {
    return "APAC without CN";
  }
  if (f.includes("CHN") || f.includes("DAJIN") || f.includes("TSP") || f.includes("TITAN") || f.includes("HAILIN") || f.includes("PENGFEI") || f.includes("CHINA")) {
    return "CN";
  }
  if (c === "TR") return "TUR";
  if (c === "ES" || c === "PT" || c === "UK") return "ES/PT";
  if (c === "IT" || c === "GR") return "ITA/GRC";
  if (c === "CN") return "CN";
  if (c === "AU" || c === "IN" || c === "VN") return "APAC without CN";
  return "DE/DK/PL";
}

function classifySteelRegion(msRegion, factory, countryShort, projectName) {
  const regUp = String(msRegion || "").trim().toUpperCase();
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
  if (regUp === "CN") return "CN";
  if (regUp === "ITA/GRC") return "ITA/GRC";
  if (regUp === "USA") return "USA";
  if (regUp === "CAN") return "CAN";
  return "DE";
}

async function main() {
  const planYear = Number(process.argv[2] || 2028);
  const msVersion = String(process.argv[3] || "MS 11").trim();
  const snapshotId = `${planYear}::${msVersion.replace(/\s+/g, "")}`;

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    // 1. Load MTF plate weights (+5% scrap, excl. flanges)
    const mtfRes = await client.query(`
      SELECT
        m.id,
        m.tower_code,
        m.design_norm,
        m.steel_weight_net_t,
        m.flanges_weight_kg,
        m.flanges_weight_gross_kg,
        COALESCE(SUM(CASE WHEN s.item_type = 'plate' THEN s.weight_kg ELSE 0 END), 0) / 1000.0 AS plates_t,
        COUNT(CASE WHEN s.item_type = 'plate' THEN 1 END) AS plate_rows
      FROM "03_entrega"."db_tower_engineering_master" m
      LEFT JOIN "03_entrega"."db_tower_engineering_shells" s ON s.tower_master_id = m.id
      GROUP BY m.id
    `);

    const mtfMap = new Map();
    const sortedMtf = [...mtfRes.rows].sort((a, b) => {
      const d = (Number(b.plate_rows) > 0 ? 1 : 0) - (Number(a.plate_rows) > 0 ? 1 : 0);
      if (d !== 0) return d;
      return (b.design_norm === "IEC" ? 1 : 0) - (a.design_norm === "IEC" ? 1 : 0);
    });
    for (const r of sortedMtf) {
      let wt = 0;
      const platesT = Number(r.plates_t) || 0;
      if (platesT > 0) {
        wt = Number((platesT * MTF_SCRAP_FACTOR).toFixed(4));
      } else {
        const tot = Number(r.steel_weight_net_t) || 0;
        const flg = Number(r.flanges_weight_gross_kg || r.flanges_weight_kg || 0) / 1000;
        if (tot > flg && tot > 0) wt = Number(((tot - flg) * MTF_SCRAP_FACTOR).toFixed(4));
      }
      if (wt <= 0) continue;
      const code = r.tower_code.trim().toUpperCase();
      if (!mtfMap.has(code)) mtfMap.set(code, wt);
      const stripped = code.replace(/\s*\([^)]*\)/g, "").trim();
      if (stripped && !mtfMap.has(stripped)) mtfMap.set(stripped, wt);
    }

    // 2. Fallback weight map from existing 2027 MS lines (for tower variants not yet in MTF)
    const fallbackRes = await client.query(`
      SELECT UPPER(TRIM(tower_model)) AS model, AVG(tower_weight_mt) AS avg_wt
      FROM "03_entrega"."db_steel_volume_lines"
      WHERE tower_model IS NOT NULL AND tower_weight_mt > 0
      GROUP BY 1
    `);
    const fallbackWeightMap = new Map();
    for (const r of fallbackRes.rows) {
      fallbackWeightMap.set(r.model, Number(Number(r.avg_wt).toFixed(4)));
    }

    // 3. Load Master Schedule project metadata by project_key
    const msMetaRes = await client.query(`
      SELECT DISTINCT ON ("Project_Key")
        "Project_Key" AS project_key,
        "Country" AS country,
        "Tower_Manufacturer" AS mfr,
        "Tower_Manufacturer_Region" AS mfr_region,
        "Order_Intake_Date" AS order_intake_date
      FROM "03_entrega"."db_master_schedule"
      WHERE "Project_Key" IS NOT NULL
    `);
    const metaByKey = new Map();
    for (const r of msMetaRes.rows) {
      metaByKey.set(String(r.project_key).trim().toUpperCase(), r);
    }

    // 4. Read all production schedules and extract weeks falling in planYear
    const schedRes = await client.query(`
      SELECT
        id,
        project_key,
        project_name,
        tower_model,
        supplier_name,
        total_wtg,
        sections_per_tower,
        weekly_schedule,
        ordered,
        awards,
        is_awarded
      FROM "03_entrega"."db_project_tower_production_schedules"
      WHERE weekly_schedule IS NOT NULL
      ORDER BY first_exw_date NULLS LAST, project_name
    `);

    const yearPrefix = `${planYear}-`;
    const lines = [];
    let rowIdx = 1;

    for (const s of schedRes.rows) {
      const weeks = Array.isArray(s.weekly_schedule) ? s.weekly_schedule : [];
      const secPerTower = Math.max(1, Number(s.sections_per_tower) || 5);
      const wtgsMonthly = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

      for (const w of weeks) {
        const dt = String(w?.date || "");
        if (!dt.startsWith(yearPrefix)) continue;
        const mIdx = Number(dt.slice(5, 7)) - 1;
        if (mIdx < 0 || mIdx > 11) continue;
        const sec = Number(w?.sections) || 0;
        if (sec <= 0) continue;
        wtgsMonthly[mIdx] += sec / secPerTower;
      }

      const roundedWtgs = wtgsMonthly.map((v) => Number(v.toFixed(4)));
      const totalWtgs = Number(roundedWtgs.reduce((acc, v) => acc + v, 0).toFixed(4));
      if (totalWtgs <= 0) continue;

      const pKey = s.project_key ? String(s.project_key).trim() : null;
      const meta = pKey ? metaByKey.get(pKey.toUpperCase()) : null;

      // Infer country from meta or project_key prefix (e.g. NDE-, NTR-, NES-, NGB-, NUS-)
      let countryShort = toCountryShort(meta?.country);
      if (!countryShort && pKey && /^N[A-Z]{2}-/.test(pKey.toUpperCase())) {
        const pfx = pKey.slice(1, 3).toUpperCase();
        countryShort = pfx === "GB" ? "UK" : pfx;
      }

      const factory = String(s.supplier_name || meta?.mfr || "").trim() || null;
      const msRegion = deriveMsRegion(factory, countryShort, meta?.mfr_region);
      const steelRegion = classifySteelRegion(msRegion, factory, countryShort, s.project_name);

      const towerModel = String(s.tower_model || "").trim() || null;
      let weightMt = 0;
      if (towerModel) {
        const up = towerModel.toUpperCase();
        const stripped = up.replace(/\s*\([^)]*\)/g, "").trim();
        const baseMatch = up.match(/\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:\.\d+)?(?:-\d+)?)\b/);
        weightMt =
          mtfMap.get(up) ||
          mtfMap.get(stripped) ||
          (baseMatch ? mtfMap.get(baseMatch[1]) || 0 : 0) ||
          fallbackWeightMap.get(up) ||
          fallbackWeightMap.get(stripped) ||
          (baseMatch ? fallbackWeightMap.get(baseMatch[1]) || 0 : 0) ||
          0;
      }

      const mtMonthly = roundedWtgs.map((w) => Number((w * weightMt).toFixed(4)));
      const totalMt = Number(mtMonthly.reduce((acc, v) => acc + v, 0).toFixed(4));
      const orderedRaw = String(s.ordered || "").trim();
      const awardsRaw = String(s.awards || "").trim();
      const orderedYes =
        orderedRaw !== "" &&
        orderedRaw !== "0" &&
        orderedRaw.toLowerCase() !== "no" &&
        orderedRaw.toLowerCase() !== "false";
      const awardsYes =
        awardsRaw !== "" &&
        awardsRaw !== "0" &&
        awardsRaw.toLowerCase() !== "no" &&
        awardsRaw.toLowerCase() !== "false";
      const isAwarded = Boolean(s.is_awarded) || orderedYes || awardsYes;
      const orderedDisplay = isAwarded
        ? (awardsYes ? awardsRaw : orderedYes ? orderedRaw : factory || "Awarded")
        : "0";

      lines.push({
        id: `${snapshotId}::R${rowIdx}`,
        rowIndex: rowIdx,
        projectKey: pKey,
        countryShort,
        projectName: String(s.project_name || pKey || "Unnamed Project").trim(),
        wtgTotal: Number(s.total_wtg) || totalWtgs,
        platform: "Delta4000",
        towerModel,
        orderIntakeDate: meta?.order_intake_date ? String(meta.order_intake_date).slice(0, 10) : null,
        item: "Steel Tower",
        milestone: "Exworks",
        factory,
        towerWeightMt: weightMt,
        msRegion,
        steelRegion,
        orderedOrAwarded: orderedDisplay,
        isAwarded,
        wtgsMonthly: roundedWtgs,
        mtMonthly,
        totalWtgs,
        totalMt,
      });
      rowIdx += 1;
    }

    const totalWtgsAll = Number(lines.reduce((s, l) => s + l.totalWtgs, 0).toFixed(2));
    const totalMtAll = Number(lines.reduce((s, l) => s + l.totalMt, 0).toFixed(2));
    const notAwardedMtAll = Number(
      lines.filter((l) => !l.isAwarded).reduce((s, l) => s + l.totalMt, 0).toFixed(2)
    );

    await client.query("BEGIN");
    await client.query(
      `INSERT INTO "03_entrega"."db_steel_volume_snapshots"
        (id, plan_year, ms_version, previous_ms_version, source_file,
         total_wtgs, total_mt, not_awarded_mt, previous_total_mt, previous_region_totals, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         plan_year = EXCLUDED.plan_year,
         ms_version = EXCLUDED.ms_version,
         source_file = EXCLUDED.source_file,
         total_wtgs = EXCLUDED.total_wtgs,
         total_mt = EXCLUDED.total_mt,
         not_awarded_mt = EXCLUDED.not_awarded_mt,
         uploaded_by = EXCLUDED.uploaded_by,
         created_at = now()`,
      [
        snapshotId,
        planYear,
        msVersion,
        null,
        `Master Schedule ${planYear} EXW (${msVersion})`,
        totalWtgsAll,
        totalMtAll,
        notAwardedMtAll,
        null,
        null,
        "VEGA Production Schedules ETL",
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

    await client.query("COMMIT");

    console.log(`Generated snapshot ${snapshotId}:`);
    console.log(`  Active ${planYear} EXW lines: ${lines.length}`);
    console.log(`  Total WTGs: ${totalWtgsAll}`);
    console.log(`  Total Steel (MT): ${Math.round(totalMtAll).toLocaleString("en-US")}`);
    console.log(`  Not Awarded (MT): ${Math.round(notAwardedMtAll).toLocaleString("en-US")}`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
