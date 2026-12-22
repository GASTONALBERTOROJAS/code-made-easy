import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

const FX_RMB_PER_EUR = 8.3;

/**
 * Canonical 5 APAC Tower Manufacturer destinations for Hailo Ladder Logistics (2027).
 * Covers Sheet "Hailo, lift and ladder EMEA, " Rows 41-69, Cols A-K
 * ("Ladders with Avanti-Rail and without fall arrest rail", China plant origin, 1 EUR = 8.3 RMB).
 * Excludes Cols M-P ("Accessories-Set for TOPlift L2+ Edition").
 */
const CHINA_TRUCK_DESTINATIONS = [
  {
    rmbColIndex: 1,
    eurColIndex: 2,
    country: "China",
    destinationName: "CSWind China — Lianyungang",
    contractId: "LOG-2027-HAILO-LADDER-CN-CSWIND",
  },
  {
    rmbColIndex: 3,
    eurColIndex: 4,
    country: "China",
    destinationName: "TSP — Shanghai",
    contractId: "LOG-2027-HAILO-LADDER-CN-TSP",
  },
  {
    rmbColIndex: 5,
    eurColIndex: 6,
    country: "China",
    destinationName: "Dajin — Penglai (Yantai)",
    contractId: "LOG-2027-HAILO-LADDER-CN-DAJIN",
  },
];

const SEA_CONTAINER_DESTINATIONS = [
  {
    rmbColIndex: 7,
    eurColIndex: 8,
    country: "Vietnam",
    incoterm: "CIF",
    portLabel: "CIF Ho Chi Minh Port",
    destinationName: "CSWind Vietnam — Baria-Vungtau",
    contractId: "LOG-2027-HAILO-LADDER-VN-CSWIND",
  },
  {
    rmbColIndex: 9,
    eurColIndex: 10,
    country: "Indonesia",
    incoterm: "CIF",
    portLabel: "CIF Jakarta Port",
    destinationName: "Kenertec — Banten",
    contractId: "LOG-2027-HAILO-LADDER-ID-KENERTEC",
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
  if (!args.file && !args.inputJson && process.env.LADDER_LOGISTICS_EXCEL) {
    args.file = process.env.LADDER_LOGISTICS_EXCEL;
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
  // Rows 46..69 (0-based indices 45..68) correspond to Quantities 1..24
  for (let r = 45; r <= 68; r++) {
    const row = matrix[r] || [];
    const qty = Number(row[0]);
    if (!Number.isInteger(qty) || qty < 1 || qty > 24) {
      throw new Error(`Unexpected APAC ladder quantity at Excel row ${r + 1}: ${row[0]}`);
    }
    rowsByQty.set(qty, row);
  }
  return rowsByQty;
}

function loadRowsFromJson(jsonPath) {
  const payload = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const rowsByQty = new Map();
  for (const [qtyKey, cells] of Object.entries(payload.rowsByQty || {})) {
    const qty = Number(qtyKey);
    if (Number.isInteger(qty) && qty >= 1 && qty <= 24) {
      rowsByQty.set(qty, cells);
    }
  }
  return rowsByQty;
}

function resolveShipmentEur(row, rmbColIndex, eurColIndex) {
  const eurDirect = parsePositiveNumber(row[eurColIndex]);
  if (eurDirect !== null) return eurDirect;
  const rmb = parsePositiveNumber(row[rmbColIndex]);
  if (rmb !== null) return rmb / FX_RMB_PER_EUR;
  return null;
}

function buildContractsPayload(rowsByQty) {
  const contracts = [];

  // 1. China domestic DAP truck deliveries (1..24 sets, >24 uses 24-set unit rate)
  for (const dest of CHINA_TRUCK_DESTINATIONS) {
    const tiers = [];
    for (let qty = 1; qty <= 24; qty++) {
      const row = rowsByQty.get(qty);
      if (!row) throw new Error(`Missing APAC row for quantity ${qty}`);
      const shipmentEur = resolveShipmentEur(row, dest.rmbColIndex, dest.eurColIndex);
      if (shipmentEur === null) {
        throw new Error(`Missing EUR/RMB rate for ${dest.destinationName} at qty ${qty}`);
      }
      const shipmentRounded = Math.round(shipmentEur * 100) / 100;
      const unitCostEur = Number((shipmentEur / qty).toFixed(4));

      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === 24 ? null : qty,
        costPerSet: unitCostEur,
        currency: "EUR",
        notes: `shipment_eur=${shipmentRounded.toFixed(2)} | Total truck shipment EUR (${qty} set${qty === 1 ? "" : "s"}, FX 8.3 RMB/EUR)`,
      });
    }

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo China",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "China",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1.0,
      status: "active",
      notes:
        "Region: Asia-Pacific | Variant: With / without rail | Valid: 2027 | FX: 8.3 RMB/EUR | Source: Hailo APAC Ladder (1-24 sets, 24+ uses 24-set unit rate)",
      tiers,
    });
  }

  // 2. Vietnam & Indonesia CIF sea containers (20" HQ: 1-5 sets at Row 46, 40" HQ: 6-10+ sets at Row 51)
  const row20Hq = rowsByQty.get(1);
  const row40Hq = rowsByQty.get(6);
  if (!row20Hq || !row40Hq) {
    throw new Error("Missing container rate rows (qty 1 for 20\" HQ and qty 6 for 40\" HQ)");
  }

  for (const dest of SEA_CONTAINER_DESTINATIONS) {
    const eur20Hq = resolveShipmentEur(row20Hq, dest.rmbColIndex, dest.eurColIndex);
    const eur40Hq = resolveShipmentEur(row40Hq, dest.rmbColIndex, dest.eurColIndex);
    if (eur20Hq === null || eur40Hq === null) {
      throw new Error(`Missing 20"/40" HQ container rates for ${dest.destinationName}`);
    }

    const tiers = [];
    for (let qty = 1; qty <= 10; qty++) {
      const containerEur = qty <= 5 ? eur20Hq : eur40Hq;
      const containerType = qty <= 5 ? '20" HQ' : '40" HQ';
      const shipmentRounded = Math.round(containerEur * 100) / 100;
      const unitCostEur = Number((containerEur / qty).toFixed(4));

      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === 10 ? null : qty,
        costPerSet: unitCostEur,
        currency: "EUR",
        notes: `shipment_eur=${shipmentRounded.toFixed(2)} | ${dest.portLabel} (${containerType}, ${qty} set${qty === 1 ? "" : "s"}, FX 8.3 RMB/EUR)`,
      });
    }

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo China",
      incoterm: dest.incoterm,
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: dest.destinationName,
      originCountry: "China",
      destinationCountry: dest.country,
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1.0,
      status: "active",
      notes: `Region: Asia-Pacific | Variant: With / without rail | ${dest.portLabel} | Valid: 2027 | FX: 8.3 RMB/EUR | Source: Hailo APAC Ladder (1-5 sets 20" HQ, 6-10+ sets 40" HQ)`,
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
    console.error("Usage: node scripts/load-hailo-ladder-apac-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const rowsByQty = args.file
    ? loadRowsFromExcel(path.resolve(args.file))
    : loadRowsFromJson(path.resolve(args.inputJson));

  const contracts = buildContractsPayload(rowsByQty);
  const totalTiers = contracts.reduce((acc, c) => acc + c.tiers.length, 0);
  console.log(`Parsed ${contracts.length} Hailo APAC Ladder logistics destinations (${totalTiers} tiers).`);

  if (args.dryRun) {
    for (const c of contracts) {
      const t1 = c.tiers[0];
      const t5 = c.tiers[4];
      const t6 = c.tiers[5];
      const tLast = c.tiers[c.tiers.length - 1];
      console.log(
        `[DRY RUN] ${c.incoterm.padEnd(3)} | ${c.destinationCountry.padEnd(9)} | ${c.destinationName.padEnd(32)} | 1: ${t1.costPerSet.toFixed(2)} | 5: ${t5.costPerSet.toFixed(2)} | 6: ${t6.costPerSet.toFixed(2)} | ${tLast.minQuantity}+: ${tLast.costPerSet.toFixed(2)}`
      );
    }
    return;
  }

  await upsertContracts(contracts);
  console.log(`Successfully upserted ${contracts.length} Hailo APAC Ladder logistics contracts and ${totalTiers} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
