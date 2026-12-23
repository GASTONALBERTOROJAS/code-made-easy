import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

/**
 * Sheet 2 ("Hailo US, lift and ladder") loader.
 * Stores all costs natively in exact USD from the source workbook (no assumed FX conversion):
 *   - Table 1 (Rows 1-5):  Service Lift USA -> APAC Sea Freight (CIF Port, >=17 lifts only, +1229 USD IPPC packaging/lift)
 *   - Table 2 (Rows 7-12): Service Lift USA -> Marmen Canada & US TMs (DAP Truck, 1-7+ lifts, regular packaging included)
 *   - Table 3 (Rows 14-19): Ladder Without Fall Arrest Rail USA -> US TMs (DAP Truck, 1-15+ sets; Marmen Canada empty -> omitted)
 */

const TABLE1_APAC_SEA = [
  {
    row1Based: 4,
    country: "Vietnam",
    portLabel: "CIF Ho Chi Minh, VN",
    destinationName: "CSWind Vietnam — Ho Chi Minh Port",
    contractId: "LOG-2027-HAILO-US-LIFT-VN-CSWIND",
  },
  {
    row1Based: 5,
    country: "Indonesia",
    portLabel: "CIF Jakarta, ID",
    destinationName: "Kenertec — Jakarta Port",
    contractId: "LOG-2027-HAILO-US-LIFT-ID-KENERTEC",
  },
];

const TABLE2_LIFT_TRUCK = [
  {
    row1Based: 8,
    country: "Canada",
    destinationName: "Marmen — Trois-Rivières Quebec",
    contractId: "LOG-2027-HAILO-US-LIFT-CA-MARMEN",
  },
  {
    row1Based: 9,
    country: "United States",
    destinationName: "Arcosa — Dallas TX",
    contractId: "LOG-2027-HAILO-US-LIFT-US-ARCOSA",
  },
  {
    row1Based: 10,
    country: "United States",
    destinationName: "CSWIND USA — Pueblo CO",
    contractId: "LOG-2027-HAILO-US-LIFT-US-CSWIND",
  },
  {
    row1Based: 11,
    country: "United States",
    destinationName: "Broadwind ABI — Abilene TX",
    contractId: "LOG-2027-HAILO-US-LIFT-US-BROADWIND",
  },
  {
    row1Based: 12,
    country: "United States",
    destinationName: "GRI USA — Texas 79108",
    contractId: "LOG-2027-HAILO-US-LIFT-US-GRI",
  },
];

const TABLE3_LADDER_TRUCK = [
  // Row 15 (Marmen Canada) is intentionally empty in source Excel -> omitted fail-closed
  {
    row1Based: 16,
    country: "United States",
    destinationName: "Arcosa — Dallas TX",
    contractId: "LOG-2027-HAILO-US-LADDER-US-ARCOSA",
  },
  {
    row1Based: 17,
    country: "United States",
    destinationName: "CSWIND USA — Pueblo CO",
    contractId: "LOG-2027-HAILO-US-LADDER-US-CSWIND",
  },
  {
    row1Based: 18,
    country: "United States",
    destinationName: "Broadwind ABI — Abilene TX",
    contractId: "LOG-2027-HAILO-US-LADDER-US-BROADWIND",
  },
  {
    row1Based: 19,
    country: "United States",
    destinationName: "GRI USA — Texas 79108",
    contractId: "LOG-2027-HAILO-US-LADDER-US-GRI",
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

/**
 * Parses US/EU formatted integer/decimal amounts embedded in text such as:
 *   "1229 per lift", "4,800 per container", "5.223 per container", "3.400  per truck", "6000  per truck"
 */
function parseEmbeddedUsdAmount(raw) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  const match = text.match(/([0-9]+(?:[.,][0-9]{3})+|[0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  let token = match[1];
  // Both "4,800" and "5.223" / "3.400" represent thousands in this workbook
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(token)) {
    token = token.replace(/[.,]/g, "");
  } else {
    token = token.replace(/,/g, "");
  }
  const num = Number(token);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseCapacityCount(raw) {
  if (raw === null || raw === undefined) return null;
  const match = String(raw).match(/(\d+)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function loadSheetRowsFromExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("hailo us")) || wb.SheetNames[1];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  const rowsByNum = new Map();
  for (let i = 0; i < matrix.length; i++) {
    rowsByNum.set(i + 1, matrix[i] || []);
  }
  return rowsByNum;
}

function loadSheetRowsFromJson(jsonPath) {
  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const rowsByNum = new Map();
  for (const [k, cells] of Object.entries(payload.rowsByNum || {})) {
    rowsByNum.set(Number(k), cells);
  }
  return rowsByNum;
}

function buildContractsPayload(rowsByNum) {
  const contracts = [];

  // Parse Table 1 Packaging per Lift (Row 3, Col C)
  const row3 = rowsByNum.get(3) || [];
  const ippcPackagingUsd = parseEmbeddedUsdAmount(row3[2]);
  if (ippcPackagingUsd === null) {
    throw new Error(`Could not parse IPPC Packaging USD from Row 3 Col C: ${row3[2]}`);
  }

  // Table 1: Service Lift USA -> APAC Sea Freight (CIF Port, >=17 lifts only, +IPPC packaging)
  for (const dest of TABLE1_APAC_SEA) {
    const row = rowsByNum.get(dest.row1Based) || [];
    const containerUsd = parseEmbeddedUsdAmount(row[2]);
    const cap = parseCapacityCount(row[4]);
    if (containerUsd === null || cap === null) {
      throw new Error(`Invalid Table 1 row ${dest.row1Based} (${dest.destinationName}): cost=${row[2]}, cap=${row[4]}`);
    }
    const freightPerLiftUsd = Number((containerUsd / cap).toFixed(4));

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Service Lift",
      logisticsProvider: "Hailo USA",
      incoterm: "CIF",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "USA",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "USD",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: Asia-Pacific | Variant: US Lift (CIF Port · +TM inland) | min_qty_quote_required=${cap} | packaging_usd=${ippcPackagingUsd.toFixed(2)} | ${dest.portLabel} | Valid: until 2026-08-28 | Source: Hailo US Lift APAC Sea Freight (${containerUsd} USD / ${cap} lifts + ${ippcPackagingUsd} USD IPPC packaging; <${cap} manual quote)`,
      tiers: [
        {
          id: `TIER-${dest.contractId}-${cap}`,
          minQuantity: cap,
          maxQuantity: null,
          costPerSet: freightPerLiftUsd,
          currency: "USD",
          notes: `shipment_usd=${containerUsd.toFixed(2)} | ${dest.portLabel} (${cap} lifts/container, excl. ${ippcPackagingUsd.toFixed(2)} USD IPPC packaging & TM inland)`,
        },
      ],
    });
  }

  // Table 2: Service Lift USA -> Canada & US TMs (DAP Truck, 1..7+ lifts, NO 1229 USD packaging)
  for (const dest of TABLE2_LIFT_TRUCK) {
    const row = rowsByNum.get(dest.row1Based) || [];
    const truckUsd = parseEmbeddedUsdAmount(row[2]);
    const cap = parseCapacityCount(row[4]);
    if (truckUsd === null || cap === null) {
      throw new Error(`Invalid Table 2 row ${dest.row1Based} (${dest.destinationName}): cost=${row[2]}, cap=${row[4]}`);
    }

    const tiers = [];
    for (let qty = 1; qty <= cap; qty++) {
      const unitUsd = Number((truckUsd / qty).toFixed(4));
      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === cap ? null : qty,
        costPerSet: unitUsd,
        currency: "USD",
        notes: `shipment_usd=${truckUsd.toFixed(2)} | DAP truck (${qty}/${cap} lifts, regular packaging included)`,
      });
    }

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Service Lift",
      logisticsProvider: "Hailo USA",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "USA",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "USD",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: Americas | Variant: US Lift (Truck) | Valid: until 2026-08-28 | Source: Hailo US Lift Truck Delivery (${truckUsd} USD/truck, 1-${cap}+ lifts, no extra IPPC fee)`,
      tiers,
    });
  }

  // Table 3: Ladder Without Fall Arrest Rail USA -> US TMs (DAP Truck, 1..15+ sets)
  for (const dest of TABLE3_LADDER_TRUCK) {
    const row = rowsByNum.get(dest.row1Based) || [];
    const truckUsd = parseEmbeddedUsdAmount(row[2]);
    const cap = parseCapacityCount(row[4]);
    if (truckUsd === null || cap === null) {
      throw new Error(`Invalid Table 3 row ${dest.row1Based} (${dest.destinationName}): cost=${row[2]}, cap=${row[4]}`);
    }

    const tiers = [];
    for (let qty = 1; qty <= cap; qty++) {
      const unitUsd = Number((truckUsd / qty).toFixed(4));
      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === cap ? null : qty,
        costPerSet: unitUsd,
        currency: "USD",
        notes: `shipment_usd=${truckUsd.toFixed(2)} | DAP truck (${qty}/${cap} ladder sets)`,
      });
    }

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo USA",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "USA",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "USD",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: Americas | Variant: Without fall arrest rail | Valid: until 2026-08-28 | Source: Hailo US Ladder Truck Delivery (${truckUsd} USD/truck, 1-${cap}+ sets)`,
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
    console.error("Usage: node scripts/load-hailo-us-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const rowsByNum = args.file
    ? loadSheetRowsFromExcel(path.resolve(args.file))
    : loadSheetRowsFromJson(path.resolve(args.inputJson));

  const contracts = buildContractsPayload(rowsByNum);
  const totalTiers = contracts.reduce((acc, c) => acc + c.tiers.length, 0);
  console.log(`Parsed ${contracts.length} Hailo US logistics routes (${totalTiers} tiers).`);

  if (args.dryRun) {
    for (const c of contracts) {
      const first = c.tiers[0];
      const last = c.tiers[c.tiers.length - 1];
      console.log(
        `[DRY RUN] ${c.category.padEnd(12)} | ${c.incoterm} | ${c.destinationName.padEnd(34)} | ${first.minQuantity}: $${first.costPerSet.toFixed(2)} | ${last.minQuantity}+: $${last.costPerSet.toFixed(2)}`
      );
    }
    return;
  }

  await upsertContracts(contracts);
  console.log(`Successfully upserted ${contracts.length} Hailo US logistics contracts and ${totalTiers} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
