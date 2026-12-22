import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

const FX_RMB_PER_EUR = 8.3;
const CONTRACT_ID = "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC";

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

function loadRowsFromExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("hailo") && n.toLowerCase().includes("emea")) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  const rowsByQty = new Map();
  // Rows 46..69 (0-based indices 45..68), Col M (12) = qty, Col N (13) = CNY, Col O (14) = EUR
  for (let r = 45; r <= 68; r++) {
    const row = matrix[r] || [];
    const qty = Number(row[12]);
    if (!Number.isInteger(qty) || qty < 1 || qty > 24) {
      throw new Error(`Unexpected China Service Lift Accessories quantity at row ${r + 1}: ${row[12]}`);
    }
    rowsByQty.set(qty, { cny: row[13], eur: row[14] });
  }
  return rowsByQty;
}

function loadRowsFromJson(jsonPath) {
  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const rowsByQty = new Map();
  for (const [qtyKey, entry] of Object.entries(payload.rowsByQty || {})) {
    const qty = Number(qtyKey);
    if (Number.isInteger(qty) && qty >= 1 && qty <= 24) {
      rowsByQty.set(qty, entry);
    }
  }
  return rowsByQty;
}

function buildContractPayload(rowsByQty) {
  const tiers = [];

  for (let qty = 1; qty <= 24; qty++) {
    const entry = rowsByQty.get(qty);
    if (!entry) throw new Error(`Missing row for qty ${qty}`);

    const eurDirect = parsePositiveNumber(entry.eur);
    const cnyVal = parsePositiveNumber(entry.cny);
    const shipmentEur = eurDirect !== null ? eurDirect : cnyVal !== null ? cnyVal / FX_RMB_PER_EUR : null;
    if (shipmentEur === null) {
      throw new Error(`Missing EUR/CNY cost at qty ${qty}`);
    }

    const shipmentRounded = Math.round(shipmentEur * 100) / 100;
    const unitCostEur = Number((shipmentEur / qty).toFixed(4));

    tiers.push({
      id: `TIER-${CONTRACT_ID}-${qty}`,
      minQuantity: qty,
      maxQuantity: qty === 24 ? null : qty,
      costPerSet: unitCostEur,
      currency: "EUR",
      notes: `shipment_eur=${shipmentRounded.toFixed(2)} | Total shipment EUR (${qty} set${qty === 1 ? "" : "s"}, FX 8.3 RMB/EUR)`,
    });
  }

  return {
    id: CONTRACT_ID,
    supplierId: "SUP-hailo",
    supplierName: "Hailo",
    category: "Service Lift",
    logisticsProvider: "Hailo China",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Dajin — Penglai (Yantai)",
    originCountry: "China",
    destinationCountry: "China",
    transitTimeWeeks: null,
    currency: "EUR",
    exchangeRate: 1.0,
    status: "active",
    notes:
      "Region: Asia-Pacific | Variant: Accessories-Set TOPlift L2+ | Valid: 2027 | FX: 8.3 RMB/EUR | Ropes and shackles imported from Germany | Source: Hailo China Service Lift Accessories (1-24 sets, 24+ uses 24-set unit rate)",
    tiers,
  };
}

async function upsertContract(c) {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL environment variable is required.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    await client.query("BEGIN");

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
    console.error("Usage: node scripts/load-hailo-lift-china-accessories-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const rowsByQty = args.file
    ? loadRowsFromExcel(path.resolve(args.file))
    : loadRowsFromJson(path.resolve(args.inputJson));

  const contract = buildContractPayload(rowsByQty);
  console.log(`Parsed 1 Hailo China Service Lift Accessories destination (${contract.tiers.length} tiers).`);

  if (args.dryRun) {
    for (const idx of [0, 1, 5, 10, 11, 23]) {
      const t = contract.tiers[idx];
      console.log(`[DRY RUN] qty=${t.minQuantity} | unit=${t.costPerSet.toFixed(2)} € | ${t.notes}`);
    }
    return;
  }

  await upsertContract(contract);
  console.log(`Successfully upserted ${contract.id} with ${contract.tiers.length} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
