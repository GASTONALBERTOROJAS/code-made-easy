import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(process.cwd() + "/package.json");
const dotenv = require("dotenv");
dotenv.config();
const XLSX = require("xlsx");
const { Client } = require("pg");

/**
 * Canonical 22 EMEA Tower Manufacturer destinations for Hailo Ladder Logistics (2027).
 * Strictly covers Sheet "Hailo, lift and ladder EMEA, " Rows 1-12, Cols B-W (excludes Asia X-AA).
 */
const EMEA_DESTINATIONS = [
  { colIndex: 1, colLetter: "B", region: "Germany", country: "Germany", destinationName: "KGW — Schwerin", contractId: "LOG-2027-HAILO-LADDER-DE-KGW" },
  { colIndex: 2, colLetter: "C", region: "Germany", country: "Germany", destinationName: "SIAG Germany — Leipzig", contractId: "LOG-2027-HAILO-LADDER-DE-SIAG" },
  { colIndex: 3, colLetter: "D", region: "Germany", country: "Germany", destinationName: "ALU-ME — Karstädt", contractId: "LOG-2027-HAILO-LADDER-DE-ALUME" },
  { colIndex: 4, colLetter: "E", region: "Germany", country: "Germany", destinationName: "Max Bögl — Neumarkt (DE Site)", contractId: "LOG-2027-HAILO-LADDER-DE-MAXBOGL" },
  { colIndex: 5, colLetter: "F", region: "Germany", country: "Germany", destinationName: "SMB — Schönebeck", contractId: "LOG-2027-HAILO-LADDER-DE-SMB" },

  { colIndex: 6, colLetter: "G", region: "Europe", country: "Portugal", destinationName: "CSWIND Portugal — Sever do Vouga", contractId: "LOG-2027-HAILO-LADDER-PT-CSWIND" },
  { colIndex: 7, colLetter: "H", region: "Europe", country: "Spain", destinationName: "EIFFAGE — Albacete", contractId: "LOG-2027-HAILO-LADDER-ES-EIFFAGE" },
  { colIndex: 8, colLetter: "I", region: "Europe", country: "Greece", destinationName: "Emek — Aspropyrgos", contractId: "LOG-2027-HAILO-LADDER-GR-EMEK" },
  { colIndex: 9, colLetter: "J", region: "Europe", country: "Spain", destinationName: "GRI SPAIN — Carballino", contractId: "LOG-2027-HAILO-LADDER-ES-GRIGALICIA" },
  { colIndex: 10, colLetter: "K", region: "Europe", country: "Spain", destinationName: "HAIZEA TECNO ARANDA — Aranda de Duero", contractId: "LOG-2027-HAILO-LADDER-ES-HAIZEA" },
  { colIndex: 11, colLetter: "L", region: "Europe", country: "Portugal", destinationName: "MARTIFER — Oliveira de Frades", contractId: "LOG-2027-HAILO-LADDER-PT-MARTIFER" },
  { colIndex: 12, colLetter: "M", region: "Europe", country: "Denmark", destinationName: "WELCON — Give", contractId: "LOG-2027-HAILO-LADDER-DK-WELCON" },
  { colIndex: 13, colLetter: "N", region: "Europe", country: "Spain", destinationName: "WINDAR AVILES — Avilés", contractId: "LOG-2027-HAILO-LADDER-ES-WINDAR" },
  { colIndex: 14, colLetter: "O", region: "Europe", country: "Italy", destinationName: "Pugliese — Mozzagrogna", contractId: "LOG-2027-HAILO-LADDER-IT-PUGLIESE" },
  { colIndex: 15, colLetter: "P", region: "Europe", country: "Poland", destinationName: "BALTIC OPERATOR — Gdansk", contractId: "LOG-2027-HAILO-LADDER-PL-BALTIC" },
  { colIndex: 16, colLetter: "Q", region: "Europe", country: "Poland", destinationName: "WINDAR Poland — Legnica", contractId: "LOG-2027-HAILO-LADDER-PL-WINDAR" },
  { colIndex: 17, colLetter: "R", region: "Europe", country: "Poland", destinationName: "Kalisz — Poland", contractId: "LOG-2027-HAILO-LADDER-PL-KALISZ" },

  { colIndex: 18, colLetter: "S", region: "Turkey", country: "Turkey", destinationName: "Cimtas Gemlik — Bursa", contractId: "LOG-2027-HAILO-LADDER-TR-CIMTASCELIK" },
  { colIndex: 19, colLetter: "T", region: "Turkey", country: "Turkey", destinationName: "Cimtas Go — Basiskele", contractId: "LOG-2027-HAILO-LADDER-TR-CIMTASGEMI" },
  { colIndex: 20, colLetter: "U", region: "Turkey", country: "Turkey", destinationName: "CSWind Turkey — Izmir", contractId: "LOG-2027-HAILO-LADDER-TR-CSWIND" },
  { colIndex: 21, colLetter: "V", region: "Turkey", country: "Turkey", destinationName: "Gesbey — Gönen", contractId: "LOG-2027-HAILO-LADDER-TR-GESBEY" },
  { colIndex: 22, colLetter: "W", region: "Turkey", country: "Turkey", destinationName: "Ates Celik — Bergama", contractId: "LOG-2027-HAILO-LADDER-TR-ATESCELIK" },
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

function parseCellValue(raw) {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;
  if (/no\s+additional\s+cost/i.test(text)) {
    return { shipmentEur: 0, isNoAdditionalCost: true };
  }
  const num = Number(text.replace(/,/g, ""));
  if (Number.isFinite(num) && num >= 0) {
    return { shipmentEur: Math.round(num * 100) / 100, isNoAdditionalCost: false };
  }
  return null;
}

function loadRowsFromExcel(filePath) {
  const wb = XLSX.readFile(filePath);
  const sheetName =
    wb.SheetNames.find((n) => n.toLowerCase().includes("hailo") && n.toLowerCase().includes("emea")) ||
    wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });

  const rowsByQty = new Map();
  // Rows 5..12 (0-based indices 4..11) correspond to Quantities 1..8
  for (let r = 4; r <= 11; r++) {
    const row = matrix[r] || [];
    const qty = Number(row[0]);
    if (!Number.isInteger(qty) || qty < 1 || qty > 8) {
      throw new Error(`Unexpected quantity at Excel row ${r + 1}: ${row[0]}`);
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
    if (Number.isInteger(qty) && qty >= 1 && qty <= 8) {
      rowsByQty.set(qty, cells);
    }
  }
  return rowsByQty;
}

function buildContractsPayload(rowsByQty) {
  const contracts = [];

  for (const dest of EMEA_DESTINATIONS) {
    const tiers = [];
    let isZeroCostRoute = true;

    for (let qty = 1; qty <= 8; qty++) {
      const row = rowsByQty.get(qty);
      if (!row) {
        throw new Error(`Missing row for quantity ${qty}`);
      }
      const parsed = parseCellValue(row[dest.colIndex]);
      if (!parsed) {
        throw new Error(
          `Missing or invalid freight cost for ${dest.destinationName} (col ${dest.colLetter}, qty ${qty}): ${row[dest.colIndex]}`
        );
      }
      if (!parsed.isNoAdditionalCost || parsed.shipmentEur > 0) {
        isZeroCostRoute = false;
      }

      const unitCostEur =
        parsed.shipmentEur === 0 ? 0 : Number((parsed.shipmentEur / qty).toFixed(4));
      const tierNotes = parsed.isNoAdditionalCost
        ? "shipment_eur=0.00 | No additional costs"
        : `shipment_eur=${parsed.shipmentEur.toFixed(2)} | Total truck shipment EUR (${qty} set${qty === 1 ? "" : "s"})`;

      tiers.push({
        id: `TIER-${dest.contractId}-${qty}`,
        minQuantity: qty,
        maxQuantity: qty === 8 ? null : qty,
        costPerSet: unitCostEur,
        currency: "EUR",
        notes: tierNotes,
        shipmentEur: parsed.shipmentEur,
      });
    }

    const contractNotes = isZeroCostRoute
      ? `Region: ${dest.region} | No additional costs (0.00 EUR) | Valid: 2027 | Source: Hailo EMEA Ladder (1-8 sets, 8+ uses 8-set unit rate)`
      : `Region: ${dest.region} | Valid: 2027 | Source: Hailo EMEA Ladder (1-8 sets, 8+ uses 8-set unit rate)`;

    contracts.push({
      id: dest.contractId,
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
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
      notes: contractNotes,
      region: dest.region,
      colLetter: dest.colLetter,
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
    console.error("Usage: node scripts/load-hailo-ladder-emea-logistics.mjs --file <path.xlsx> [--dry-run]");
    process.exit(1);
  }

  const rowsByQty = args.file
    ? loadRowsFromExcel(path.resolve(args.file))
    : loadRowsFromJson(path.resolve(args.inputJson));

  const contracts = buildContractsPayload(rowsByQty);
  console.log(`Parsed ${contracts.length} Hailo EMEA Ladder logistics destinations (${contracts.length * 8} tiers).`);

  if (args.dryRun) {
    for (const c of contracts) {
      const t1 = c.tiers[0];
      const t6 = c.tiers[5];
      const t8 = c.tiers[7];
      console.log(
        `[DRY RUN] ${c.region.padEnd(7)} | ${c.destinationCountry.padEnd(8)} | ${c.destinationName.padEnd(32)} | 1: ${t1.costPerSet.toFixed(2)} | 6: ${t6.costPerSet.toFixed(2)} | 8+: ${t8.costPerSet.toFixed(2)}`
      );
    }
    return;
  }

  await upsertContracts(contracts);
  console.log(`Successfully upserted ${contracts.length} Hailo EMEA Ladder logistics contracts and ${contracts.length * 8} tiers.`);
}

main().catch((err) => {
  console.error("Loader failed:", err);
  process.exit(1);
});
