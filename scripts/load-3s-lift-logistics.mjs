import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

/**
 * Sheet 3 ("3S Lift") loader.
 * All prices in Cols F-O (indices 5..14) are already EUR per lift (per tower), DAP China origin.
 * Volume tiers: 1, 2, 3, 4, 5, 6, 7, 8, 9-15 (40HQ), 16+ (40HQ).
 */
const TIER_SPECS = [
  { colIndex: 5, minQuantity: 1, maxQuantity: 1, label: "1 lift (3.3 CBM)" },
  { colIndex: 6, minQuantity: 2, maxQuantity: 2, label: "2 lifts (6.6 CBM)" },
  { colIndex: 7, minQuantity: 3, maxQuantity: 3, label: "3 lifts (9.9 CBM)" },
  { colIndex: 8, minQuantity: 4, maxQuantity: 4, label: "4 lifts (13.2 CBM)" },
  { colIndex: 9, minQuantity: 5, maxQuantity: 5, label: "5 lifts (16.5 CBM)" },
  { colIndex: 10, minQuantity: 6, maxQuantity: 6, label: "6 lifts (19.8 CBM)" },
  { colIndex: 11, minQuantity: 7, maxQuantity: 7, label: "7 lifts (23.1 CBM)" },
  { colIndex: 12, minQuantity: 8, maxQuantity: 8, label: "8 lifts (26.4 CBM)" },
  { colIndex: 13, minQuantity: 9, maxQuantity: 15, label: "9-15 lifts (40HQ)" },
  { colIndex: 14, minQuantity: 16, maxQuantity: null, label: "16+ lifts (40HQ)" },
];

const THREE_S_LIFT_ROWS = [
  { row1Based: 3, region: "Americas", country: "United States", destinationName: "Arcosa — Dallas TX", contractId: "LOG-2027-3S-LIFT-US-ARCOSA" },
  { row1Based: 4, region: "Turkey", country: "Turkey", destinationName: "Ates Celik — Bergama", contractId: "LOG-2027-3S-LIFT-TR-ATESCELIK" },
  { row1Based: 5, region: "Europe", country: "Poland", destinationName: "BALTIC OPERATOR — Gdansk", contractId: "LOG-2027-3S-LIFT-PL-BALTIC" },
  { row1Based: 6, region: "Americas", country: "United States", destinationName: "Broadwind MTW — Manitowoc WI", contractId: "LOG-2027-3S-LIFT-US-BROADWIND-MTW" },
  { row1Based: 7, region: "Americas", country: "United States", destinationName: "Broadwind ABI — Abilene TX", contractId: "LOG-2027-3S-LIFT-US-BROADWIND-ABI" },
  { row1Based: 8, region: "Turkey", country: "Turkey", destinationName: "Cimtas Gemlik — Bursa", contractId: "LOG-2027-3S-LIFT-TR-CIMTASCELIK" },
  { row1Based: 9, region: "Turkey", country: "Turkey", destinationName: "Cimtas Go — Basiskele", contractId: "LOG-2027-3S-LIFT-TR-CIMTASGEMI" },
  { row1Based: 10, region: "Asia-Pacific", country: "China", destinationName: "CSWind China — Lianyungang", contractId: "LOG-2027-3S-LIFT-CN-CSWIND" },
  { row1Based: 11, region: "Asia-Pacific", country: "Vietnam", destinationName: "CSWind Vietnam — Baria-Vungtau", contractId: "LOG-2027-3S-LIFT-VN-CSWIND" },
  { row1Based: 12, region: "Europe", country: "Portugal", destinationName: "CSWIND Portugal — Sever do Vouga", contractId: "LOG-2027-3S-LIFT-PT-CSWIND" },
  { row1Based: 13, region: "Turkey", country: "Turkey", destinationName: "CSWind Turkey — Izmir", contractId: "LOG-2027-3S-LIFT-TR-CSWIND" },
  { row1Based: 14, region: "Americas", country: "United States", destinationName: "CSWIND USA — Pueblo CO", contractId: "LOG-2027-3S-LIFT-US-CSWIND" },
  { row1Based: 15, region: "Asia-Pacific", country: "China", destinationName: "Dajin — Penglai (Yantai)", contractId: "LOG-2027-3S-LIFT-CN-DAJIN" },
  { row1Based: 16, region: "Europe", country: "Spain", destinationName: "EIFFAGE — Albacete", contractId: "LOG-2027-3S-LIFT-ES-EIFFAGE" },
  { row1Based: 17, region: "Europe", country: "Greece", destinationName: "Emek — Aspropyrgos", contractId: "LOG-2027-3S-LIFT-GR-EMEK" },
  { row1Based: 18, region: "Turkey", country: "Turkey", destinationName: "Gesbey — Gönen", contractId: "LOG-2027-3S-LIFT-TR-GESBEY" },
  { row1Based: 19, region: "Americas", country: "Argentina", destinationName: "GRI Calvino — Argentina", contractId: "LOG-2027-3S-LIFT-AR-GRICALVINO" },
  { row1Based: 20, region: "Germany", country: "Germany", destinationName: "KGW — Schwerin", contractId: "LOG-2027-3S-LIFT-DE-KGW" },
  { row1Based: 21, region: "Asia-Pacific", country: "Indonesia", destinationName: "Kenertec — Banten", contractId: "LOG-2027-3S-LIFT-ID-KENERTEC" },
  { row1Based: 22, region: "Americas", country: "Canada", destinationName: "Marmen — Trois-Rivières Quebec", contractId: "LOG-2027-3S-LIFT-CA-MARMEN" },
  // Rows 23-24 are continuation lines for Marmen's address
  { row1Based: 25, region: "Europe", country: "Portugal", destinationName: "MARTIFER — Oliveira de Frades", contractId: "LOG-2027-3S-LIFT-PT-MARTIFER" },
  { row1Based: 26, region: "Germany", country: "Germany", destinationName: "SIAG Germany — Leipzig", contractId: "LOG-2027-3S-LIFT-DE-SIAG" },
  { row1Based: 27, region: "Germany", country: "Germany", destinationName: "SMB — Schönebeck", contractId: "LOG-2027-3S-LIFT-DE-SMB" },
  { row1Based: 28, region: "Asia-Pacific", country: "China", destinationName: "TSP — Shanghai", contractId: "LOG-2027-3S-LIFT-CN-TSP" },
  { row1Based: 29, region: "Asia-Pacific", country: "China", destinationName: "TSP Yangzhou — Dongtai", contractId: "LOG-2027-3S-LIFT-CN-TSP-YANGZHOU" },
  { row1Based: 30, region: "Europe", country: "Denmark", destinationName: "WELCON — Give", contractId: "LOG-2027-3S-LIFT-DK-WELCON" },
  { row1Based: 31, region: "Europe", country: "Spain", destinationName: "WINDAR AVILES — Avilés", contractId: "LOG-2027-3S-LIFT-ES-WINDAR-AVILES" },
  { row1Based: 32, region: "Europe", country: "Spain", destinationName: "Windar Lin — Linares", contractId: "LOG-2027-3S-LIFT-ES-WINDAR-LIN" },
  { row1Based: 33, region: "Europe", country: "Italy", destinationName: "Pugliese — Mozzagrogna", contractId: "LOG-2027-3S-LIFT-IT-PUGLIESE" },
  { row1Based: 34, region: "Americas", country: "Mexico", destinationName: "Windar Mexico — Altamira", contractId: "LOG-2027-3S-LIFT-MX-WINDAR" },
];

function parseCliArgs(argv) {
  const args = { file: null, inputJson: null, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--file" && argv[i + 1]) {
      args.file = argv[++i];
    } else if (token === "--input-json" && argv[i + 1]) {
      args.inputJson = argv[++i];
    } else if (token === "--dry-run") {
      args.dryRun = true;
    }
  }
  if (!args.file && !args.inputJson && process.env.LIFT_LOGISTICS_EXCEL) {
    args.file = process.env.LIFT_LOGISTICS_EXCEL;
  }
  return args;
}

function parsePositiveNumber(raw) {
  if (raw === null || raw === undefined) return null;
  const num = Number(String(raw).trim().replace(/,/g, ""));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function loadRowsFromExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().trim() === "3s lift") ||
    wb.SheetNames.find((n) => n.toLowerCase().includes("3s") && n.toLowerCase().includes("lift")) ||
    wb.SheetNames[2];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const rowsByNum = new Map();
  for (let i = 0; i < matrix.length; i++) {
    rowsByNum.set(i + 1, matrix[i] || []);
  }
  return rowsByNum;
}

function loadRowsFromJson(jsonPath) {
  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const rowsByNum = new Map();
  for (const [k, cells] of Object.entries(payload.rowsByNum || {})) {
    rowsByNum.set(Number(k), cells);
  }
  return rowsByNum;
}

function buildContractsPayload(rowsByNum) {
  const contracts = [];

  for (const spec of THREE_S_LIFT_ROWS) {
    const row = rowsByNum.get(spec.row1Based);
    if (!row) {
      throw new Error(`Missing 3S Lift row ${spec.row1Based} (${spec.destinationName})`);
    }

    const tiers = [];
    for (const ts of TIER_SPECS) {
      const unitEur = parsePositiveNumber(row[ts.colIndex]);
      if (unitEur === null) {
        throw new Error(
          `Missing/invalid 3S Lift price at row ${spec.row1Based} (${spec.destinationName}), tier ${ts.label}: ${row[ts.colIndex]}`
        );
      }
      tiers.push({
        id: `TIER-${spec.contractId}-${ts.minQuantity}`,
        minQuantity: ts.minQuantity,
        maxQuantity: ts.maxQuantity,
        costPerSet: Number(unitEur.toFixed(4)),
        currency: "EUR",
        notes: `3S DAP per lift (${ts.label})`,
      });
    }

    contracts.push({
      id: spec.contractId,
      supplierId: "SUP-3s",
      supplierName: "3S",
      category: "Service Lift",
      logisticsProvider: "3S Industry",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: spec.destinationName,
      originCountry: "China",
      destinationCountry: spec.country,
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: ${spec.region} | Valid: 2027 | Source: 3S Lift DAP per tower (1-8 CBM, 9-15 & 16+ 40HQ)`,
      tiers,
    });
  }

  return contracts;
}

async function upsertContracts(contracts) {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query("BEGIN");

    for (const c of contracts) {
      await client.query(
        `
        INSERT INTO "03_entrega".db_internals_logistics_contracts (
          id,
          supply_contract_id,
          supplier_id,
          supplier_name,
          category,
          logistics_provider,
          incoterm,
          delivery_destination_type,
          destination_name,
          origin_country,
          destination_country,
          transit_time_weeks,
          currency,
          exchange_rate,
          status,
          notes,
          updated_at
        ) VALUES (
          $1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          supplier_id = EXCLUDED.supplier_id,
          supplier_name = EXCLUDED.supplier_name,
          category = EXCLUDED.category,
          logistics_provider = EXCLUDED.logistics_provider,
          incoterm = EXCLUDED.incoterm,
          delivery_destination_type = EXCLUDED.delivery_destination_type,
          destination_name = EXCLUDED.destination_name,
          origin_country = EXCLUDED.origin_country,
          destination_country = EXCLUDED.destination_country,
          currency = EXCLUDED.currency,
          exchange_rate = EXCLUDED.exchange_rate,
          status = EXCLUDED.status,
          notes = EXCLUDED.notes,
          updated_at = NOW()
        `,
        [
          c.id,
          c.supplierId,
          c.supplierName,
          c.category,
          c.logisticsProvider,
          c.incoterm,
          c.deliveryDestinationType,
          c.destinationName,
          c.originCountry,
          c.destinationCountry,
          c.transitTimeWeeks,
          c.currency,
          c.exchangeRate,
          c.status,
          c.notes,
        ]
      );

      await client.query(
        `DELETE FROM "03_entrega".db_internals_logistics_tiers WHERE logistics_contract_id = $1`,
        [c.id]
      );

      for (const t of c.tiers) {
        await client.query(
          `
          INSERT INTO "03_entrega".db_internals_logistics_tiers (
            id,
            logistics_contract_id,
            min_quantity,
            max_quantity,
            cost_per_set,
            currency,
            notes
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)
          `,
          [t.id, c.id, t.minQuantity, t.maxQuantity, t.costPerSet, t.currency, t.notes]
        );
      }
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.file && !args.inputJson) {
    console.error("Usage: node scripts/load-3s-lift-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const rowsByNum = args.file
    ? loadRowsFromExcel(path.resolve(args.file))
    : loadRowsFromJson(path.resolve(args.inputJson));

  const contracts = buildContractsPayload(rowsByNum);
  const totalTiers = contracts.reduce((acc, c) => acc + c.tiers.length, 0);
  console.log(`Parsed ${contracts.length} 3S Service Lift logistics routes (${totalTiers} tiers).`);

  if (args.dryRun) {
    for (const c of contracts) {
      console.log(
        `[DRY RUN] ${c.destinationCountry.padEnd(13)} | ${c.destinationName.padEnd(32)} | 1: ${c.tiers[0].costPerSet.toFixed(2)} | 6: ${c.tiers[5].costPerSet.toFixed(2)} | 16+: ${c.tiers[9].costPerSet.toFixed(2)}`
      );
    }
    return;
  }

  await upsertContracts(contracts);
  console.log(`Successfully upserted ${contracts.length} 3S Service Lift contracts and ${totalTiers} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
