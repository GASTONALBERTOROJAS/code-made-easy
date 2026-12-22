import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

const APAC_TS_PACKAGING_EUR = 327.2;

/**
 * Canonical 4 APAC Tower Manufacturer destinations for Hailo TOPlift Z2 Service Lift Logistics (2027).
 * Covers Sheet "Hailo, lift and ladder EMEA, " Rows 15-36, Cols X-AA (Asia 20ft/40ft containers)
 * plus fixed IPPC sea-freight packaging cost of 327.20 EUR/lift (applies to TS towers only; excluded for TCS).
 */
const APAC_LIFT_DESTINATIONS = [
  {
    colIndex: 23,
    colLetter: "X",
    country: "China",
    destinationName: "CSWind China — Lianyungang",
    contractId: "LOG-2027-HAILO-LIFT-APAC-CN-CSWIND",
  },
  {
    colIndex: 24,
    colLetter: "Y",
    country: "Vietnam",
    destinationName: "CSWind Vietnam — Baria-Vungtau",
    contractId: "LOG-2027-HAILO-LIFT-APAC-VN-CSWIND",
  },
  {
    colIndex: 25,
    colLetter: "Z",
    country: "China",
    destinationName: "TSP — Shanghai",
    contractId: "LOG-2027-HAILO-LIFT-APAC-CN-TSP",
  },
  {
    colIndex: 26,
    colLetter: "AA",
    country: "Indonesia",
    destinationName: "Kenertec — Banten",
    contractId: "LOG-2027-HAILO-LIFT-APAC-ID-KENERTEC",
  },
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
  return Number.isFinite(num) && num > 0 ? num : null;
}

function loadContainerRatesFromExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("hailo") && n.toLowerCase().includes("emea")) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  // Row 17 (0-based index 16) = 20ft container (1-6 lifts); Row 23 (0-based index 22) = 40ft container (7-20+ lifts)
  const row20ft = matrix[16] || [];
  const row40ft = matrix[22] || [];
  return { row20ft, row40ft };
}

function loadContainerRatesFromJson(jsonPath) {
  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  return {
    row20ft: payload.row20ft || [],
    row40ft: payload.row40ft || [],
  };
}

function buildContractsPayload(row20ft, row40ft) {
  const contracts = [];

  for (const dest of APAC_LIFT_DESTINATIONS) {
    const eur20ft = parsePositiveNumber(row20ft[dest.colIndex]);
    const eur40ft = parsePositiveNumber(row40ft[dest.colIndex]);
    if (eur20ft === null || eur40ft === null) {
      throw new Error(
        `Missing 20ft/40ft container rates for ${dest.destinationName} (col ${dest.colLetter}): 20ft=${row20ft[dest.colIndex]}, 40ft=${row40ft[dest.colIndex]}`
      );
    }

    const tiers = [];
    for (let qty = 1; qty <= 20; qty++) {
      const containerEur = qty <= 6 ? eur20ft : eur40ft;
      const containerType = qty <= 6 ? "20ft" : "40ft";
      const freightUnitEur = Number((containerEur / qty).toFixed(4));

      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === 20 ? null : qty,
        costPerSet: freightUnitEur,
        currency: "EUR",
        notes: `shipment_eur=${containerEur.toFixed(2)} | ${containerType} container (${qty} lift${qty === 1 ? "" : "s"}, base freight excl. TS packaging)`,
      });
    }

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Service Lift",
      logisticsProvider: "Hailo Wind Systems",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "Germany",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: Asia-Pacific | Variant: TOPlift Z2 | packaging_ts_eur=${APAC_TS_PACKAGING_EUR.toFixed(2)} | Valid: 2027 | Source: Hailo APAC Service Lift TOPlift Z2 (20ft 1-6, 40ft 7-20+, TS packaging only)`,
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
    console.error("Usage: node scripts/load-hailo-lift-apac-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const { row20ft, row40ft } = args.file
    ? loadContainerRatesFromExcel(path.resolve(args.file))
    : loadContainerRatesFromJson(path.resolve(args.inputJson));

  const contracts = buildContractsPayload(row20ft, row40ft);
  console.log(`Parsed ${contracts.length} Hailo APAC Service Lift TOPlift Z2 destinations (${contracts.length * 20} tiers).`);

  if (args.dryRun) {
    for (const c of contracts) {
      const t6 = c.tiers[5];
      const t10 = c.tiers[9];
      const t20 = c.tiers[19];
      console.log(
        `[DRY RUN] ${c.destinationName.padEnd(32)} | 6 (TS): ${(t6.costPerSet + APAC_TS_PACKAGING_EUR).toFixed(2)} € | 10 (TS): ${(t10.costPerSet + APAC_TS_PACKAGING_EUR).toFixed(2)} € | 20+ (TS): ${(t20.costPerSet + APAC_TS_PACKAGING_EUR).toFixed(2)} € | 20+ (TCS): ${t20.costPerSet.toFixed(2)} €`
      );
    }
    return;
  }

  await upsertContracts(contracts);
  console.log(`Successfully upserted ${contracts.length} Hailo APAC Service Lift contracts and ${contracts.length * 20} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
