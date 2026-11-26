import { eq } from "drizzle-orm";
import { db } from "./src/db/index";
import {
  dbInternalsTowerBomItems,
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbInternalsSuppliers,
  dbInternalsMarketIndices,
  dbTowerBOM,
  dbMasterSchedule03Entrega,
} from "./src/db/migrations/schema";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");
const fs = require("fs");

function normalizeTowerKey(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.trim();
  return cleaned
    .replace(/TCS164B/g, "TCS164")
    .replace(/TCS179B/g, "TCS179")
    .replace(/TCS179N/g, "TCS179")
    .replace(/\s+AT$/g, "")
    .replace(/\s+AUS$/g, "")
    .trim();
}

async function run() {
  console.log("=== SEEDING CABLE CLAMPS (id-Technik) INTO ERP INTERNALS ===");

  const filePath = "C:/Users/RojasG1/Downloads/CableClamps_id-Technik_2024.xlsx";
  if (!fs.existsSync(filePath)) {
    console.error("Excel file not found at:", filePath);
    process.exit(1);
  }

  // 1. Add id-Technik Supplier
  console.log("Registering id-Technik supplier...");
  await db
    .insert(dbInternalsSuppliers)
    .values({
      id: "S-IDTECHNIK",
      name: "id-Technik GmbH",
      country: "Germany",
      categories: ["Cable Clamps"],
      contactEmail: "sales@id-technik.com",
      status: "active",
      rating: "A",
      notes: "Fabricante líder de abrazaderas de poliamida para cables de torre",
    })
    .onConflictDoUpdate({
      target: dbInternalsSuppliers.id,
      set: {
        categories: ["Cable Clamps"],
        name: "id-Technik GmbH",
        country: "Germany",
      },
    });

  // 2. Add PA Granulat Market Index
  console.log("Registering PA Granulat market index...");
  await db
    .insert(dbInternalsMarketIndices)
    .values({
      id: "pa6_granulate",
      name: "Poliamida 6 (PA Granulat)",
      rate: 3.0,
      unit: "€/kg",
      source: "id-Technik Contract / ICIS",
    })
    .onConflictDoUpdate({
      target: dbInternalsMarketIndices.id,
      set: {
        rate: 3.0,
        unit: "€/kg",
        name: "Poliamida 6 (PA Granulat)",
      },
    });

  // 3. Register Pricelist Header
  console.log("Registering Pricelist Header for id-Technik 2024-2026...");
  const plId = "PL-2024-IDTECHNIK-01";
  await db
    .insert(dbInternalsPricelists)
    .values({
      id: plId,
      supplierId: "S-IDTECHNIK",
      supplierName: "id-Technik GmbH",
      supplierCountry: "Germany",
      category: "Cable Clamps",
      year: 2024,
      round: "2024-2026 Final",
      currency: "EUR",
      status: "approved",
      isAwarded: true,
      awardedSow: 1.0,
      notes: "Lista oficial aprobada de abrazaderas de cable (Single Source 100%)",
    })
    .onConflictDoUpdate({
      target: dbInternalsPricelists.id,
      set: {
        status: "approved",
        isAwarded: true,
        awardedSow: 1.0,
      },
    });

  // 4. Load full tower dictionary to resolve canonical tower names
  const existingBOMs = await db.select().from(dbTowerBOM);
  const msRows = await db.select({ ft: dbMasterSchedule03Entrega.fullTower }).from(dbMasterSchedule03Entrega);

  const allFullTowers = new Set<string>();
  existingBOMs.forEach((b) => {
    if (b.towerType) allFullTowers.add(b.towerType);
  });
  msRows.forEach((m) => {
    if (m.ft) allFullTowers.add(m.ft);
  });
  const fullList = Array.from(allFullTowers);

  function resolveFullTowerName(modelRaw: string): string {
    const raw = (modelRaw || "").trim();
    if (!raw) return "";

    const exactMatches = fullList.filter((ft) => {
      const regex = new RegExp(`\\b${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return regex.test(ft);
    });
    if (exactMatches.length > 0) return exactMatches[0];

    const normKey = normalizeTowerKey(raw);
    const normMatches = fullList.filter((ft) => ft.includes(normKey));
    if (normMatches.length > 0) return normMatches[0];

    const baseCode = normKey.split(/[-\s]/)[0];
    const baseMatches = fullList.filter((ft) => ft.includes(baseCode));
    if (baseMatches.length > 0) {
      return baseMatches[0].replace(new RegExp(`${baseCode}[^\\s]*`), raw);
    }

    const r = raw.startsWith("TCS164") ? "N149/4.0-4.5" : raw.startsWith("TCS179") ? "N175/6.X" : "N163/5.X";
    return `Tower ${r} IECS ${raw} TiN 50HZ NCV`;
  }

  // 5. Read Workbook Tabelle1 (2)
  const wb = XLSX.readFile(filePath);
  const ws2 = wb.Sheets["Tabelle1 (2)"];
  const rows2 = XLSX.utils.sheet_to_json(ws2, { header: 1 }) as any[][];

  // Clamp catalog metadata
  const clampCatalog: { [key: string]: { name: string; sap: string | null; price: number; colIdx: number } } = {
    "K 26/38": { name: "Abrazadera K 26/38", sap: "8012615-00", price: 5.0, colIdx: 3 },
    "K 50/75": { name: "Abrazadera K 50/75", sap: "8021810-00", price: 7.27, colIdx: 4 },
    "K 50/75-UT": { name: "Abrazadera Base K 50/75-UT", sap: "8011683-00", price: 5.35, colIdx: 5 },
    "K 50/75-2G": { name: "Abrazadera Doble K 50/75-2G", sap: null, price: 9.55, colIdx: 6 },
    "K 50/75-1W": { name: "Abrazadera Pared K 50/75-1W", sap: "8021468-00", price: 11.2, colIdx: 7 },
    "K 66/90": { name: "Abrazadera K 66/90", sap: "8012133-00", price: 13.06, colIdx: 8 },
    "Rubber-inlay": { name: "Goma Inlay 100x100mm", sap: "9035793-00", price: 2.3, colIdx: 9 },
    "K 66/90-UT": { name: "Abrazadera Base K 66/90-UT", sap: "8018215-00", price: 8.74, colIdx: 11 },
    "K 66/90-2G": { name: "Abrazadera Doble K 66/90-2G", sap: "8017316-00", price: 15.46, colIdx: 12 },
    "58/85-2W": { name: "Abrazadera 58/85-2W", sap: "9080377-00", price: 13.3, colIdx: 13 },
    "KR 75/100": { name: "Abrazadera KR 75/100", sap: null, price: 23.4, colIdx: 14 },
  };

  // Delete previous cable clamp entries in tower BOM and pricelist items to allow clean idempotent re-seed
  await db.delete(dbInternalsPricelistItems).where(eq(dbInternalsPricelistItems.pricelistId, plId));
  await db.delete(dbInternalsTowerBomItems).where(eq(dbInternalsTowerBomItems.category, "Cable Clamps"));

  const bomItemsToInsert: any[] = [];
  const plItemsToInsert: any[] = [];
  let bomCount = 0;
  let plCount = 0;

  console.log(`Processing ${rows2.length - 12} tower rows from Tabelle1 (2)...`);

  for (let r = 12; r < rows2.length; r++) {
    const row = rows2[r];
    if (!row) continue;
    const bomDoc = row[1] ? String(row[1]).trim() : null;
    const towerRaw = row[2] ? String(row[2]).trim() : null;
    if (!towerRaw) continue;

    const fullTower = resolveFullTowerName(towerRaw);
    const normKey = normalizeTowerKey(towerRaw);

    // Iterate through each clamp column
    for (const [clampCode, meta] of Object.entries(clampCatalog)) {
      const qty = Number(row[meta.colIdx]) || 0;
      if (qty <= 0) continue;

      bomCount++;
      bomItemsToInsert.push({
        id: `BOM-CC-${bomCount.toString().padStart(4, "0")}`,
        towerModel: towerRaw,
        towerModelNormalized: normKey,
        fullTowerName: fullTower,
        category: "Cable Clamps",
        subCategory: "Modular Clamp System",
        componentName: `${meta.name} (${clampCode})`,
        sapCode: meta.sap,
        nxDoc: bomDoc,
        norm: "Universal",
        flangeLocation: "Guía de Escalera / Torre",
        quantity: qty,
        lengthM: 0,
        cuContentKg: 0,
        totalWeightKg: 0.45 * qty, // aprox 450g per clamp set
        capMaterialName: "Poliamida PA6",
        platform: "Delta 4000",
        comments: bomDoc ? `Plano Nordex: ${bomDoc}` : null,
      });

      plCount++;
      plItemsToInsert.push({
        id: `PLI-CC-${plCount.toString().padStart(5, "0")}`,
        pricelistId: plId,
        towerModel: towerRaw,
        fullTowerName: fullTower,
        componentName: `${meta.name} (${clampCode})`,
        sapCode: meta.sap,
        nxDoc: bomDoc,
        norm: "Universal",
        cuContentKg: 0,
        hollowPrice: meta.price,
        unitPriceExw: meta.price,
        freightCost: 0.25,
        tariffRate: 0,
        quantity: qty,
        flangeLocation: "Guía de Escalera / Torre",
        hollowPriceDapGermany: meta.price + 0.25,
        salesPriceDapGermany: meta.price + 0.25,
        fcaPrice: meta.price,
      });
    }
  }

  console.log(`Prepared ${bomItemsToInsert.length} Cable Clamp BOM items.`);
  console.log(`Prepared ${plItemsToInsert.length} Cable Clamp Pricelist items.`);

  // Insert BOM items in batches
  for (let i = 0; i < bomItemsToInsert.length; i += 100) {
    await db.insert(dbInternalsTowerBomItems).values(bomItemsToInsert.slice(i, i + 100));
  }

  // Insert Pricelist items in batches
  for (let i = 0; i < plItemsToInsert.length; i += 100) {
    await db.insert(dbInternalsPricelistItems).values(plItemsToInsert.slice(i, i + 100));
  }

  console.log("=== CABLE CLAMPS SEEDING COMPLETED SUCCESSFULLY! ===");
  process.exit(0);
}

run().catch((err) => {
  console.error("Error seeding cable clamps:", err);
  process.exit(1);
});
