import { db } from "./src/db/index";
import {
  dbInternalsPricelists,
  dbInternalsPricelistItems,
} from "./src/db/migrations/schema";
import { eq } from "drizzle-orm";
import XLSX from "xlsx";
import crypto from "crypto";

async function seed2026() {
  console.log("=== SEEDING 2026 CONTRACT BASELINES FOR YoY BENCHMARKING ===");
  const dir = "C:/Users/RojasG1/OneDrive - Nordex SE/Desktop/Internals-PeterHennin";

  // 1. Headers for 2026 contracts
  const baselineHeaders = [
    {
      id: "PL-2026-PRYSMIAN",
      supplierId: "S-PRYSMIAN",
      supplierName: "Prysmian",
      supplierCountry: "Germany",
      category: "LV-Cables",
      year: 2026,
      round: "Contract 2026",
      currency: "EUR",
      status: "approved",
      isAwarded: true,
      awardedSow: 0.50,
      notes: "Baseline Oficial Contrato 2026 (Prysmian)",
    },
    {
      id: "PL-2026-LYNXEO",
      supplierId: "S-LYNXEO",
      supplierName: "Lynxeo",
      supplierCountry: "France",
      category: "LV-Cables",
      year: 2026,
      round: "Contract 2026",
      currency: "EUR",
      status: "approved",
      isAwarded: true,
      awardedSow: 0.50,
      notes: "Baseline Oficial Contrato 2026 (Lynxeo)",
    },
    {
      id: "PL-2026-FAR_EAST",
      supplierId: "S-FAREAST",
      supplierName: "Far East Cable",
      supplierCountry: "China",
      category: "LV-Cables",
      year: 2026,
      round: "Contract 2026",
      currency: "EUR",
      status: "approved",
      isAwarded: false,
      awardedSow: 0,
      notes: "Baseline Oficial Cotización 2026 (Far East)",
    },
    {
      id: "PL-2026-ZERBST",
      supplierId: "S-ZERBST",
      supplierName: "Zerbst",
      supplierCountry: "Germany",
      category: "Tower Bolts",
      year: 2026,
      round: "Contract 2026",
      currency: "EUR",
      status: "approved",
      isAwarded: true,
      awardedSow: 0.80,
      notes: "Baseline Oficial Contrato 2026 (Zerbst Bolts)",
    },
  ];

  for (const h of baselineHeaders) {
    await db.insert(dbInternalsPricelists).values(h).onConflictDoNothing();
  }

  // 2. Read from AWARD PROPOSAL LV-Cables 2027.xlsx -> sheet A) YoY_LV
  const wbLV = XLSX.readFile(`${dir}/AWARD PROPOSAL LV-Cables 2027.xlsx`);
  const wsYoY = wbLV.Sheets["A) YoY_LV"];
  const rowsYoY: any[][] = XLSX.utils.sheet_to_json(wsYoY, { header: 1 });

  // Clean existing 2026 items
  for (const h of baselineHeaders) {
    await db.delete(dbInternalsPricelistItems).where(eq(dbInternalsPricelistItems.pricelistId, h.id));
  }

  const itemsToInsert: any[] = [];
  // Row 11 has headers: Col 7=Tower, Col 5=Name, Col 4=SAP, Col 3=NX Doc, Col 20=Prysmian 26, Col 23=Lynxeo 26, Col 27=Far East 26
  for (let r = 11; r < rowsYoY.length; r++) {
    const row = rowsYoY[r] || [];
    const tower = row[7];
    const name = row[5];
    if (!tower || !name) continue;

    const sap = row[4] ? String(row[4]).trim() : null;
    const nx = row[3] ? String(row[3]).trim() : null;
    const norm = String(row[15] || "IEC").trim();

    const prys26Price = Number(row[20]) || 0;
    const lynx26Price = Number(row[23]) || 0;
    const fareast26Price = Number(row[27]) || 0;

    if (prys26Price > 0) {
      itemsToInsert.push({
        id: crypto.randomUUID(),
        pricelistId: "PL-2026-PRYSMIAN",
        towerModel: String(tower).trim(),
        componentName: String(name).trim(),
        sapCode: sap,
        nxDoc: nx,
        norm: norm,
        cuContentKg: 0,
        hollowPrice: Math.round(prys26Price * 0.45),
        unitPriceExw: prys26Price,
        salesPriceDapGermany: prys26Price,
        salesPriceDapSpain: prys26Price * 1.02,
        salesPriceDapTurkey: prys26Price * 1.08,
      });
    }

    if (lynx26Price > 0) {
      itemsToInsert.push({
        id: crypto.randomUUID(),
        pricelistId: "PL-2026-LYNXEO",
        towerModel: String(tower).trim(),
        componentName: String(name).trim(),
        sapCode: sap,
        nxDoc: nx,
        norm: norm,
        cuContentKg: 0,
        hollowPrice: Math.round(lynx26Price * 0.45),
        unitPriceExw: lynx26Price,
        salesPriceDapGermany: lynx26Price,
        salesPriceDapSpain: lynx26Price * 1.02,
        salesPriceDapTurkey: lynx26Price * 1.08,
      });
    }

    if (fareast26Price > 0) {
      itemsToInsert.push({
        id: crypto.randomUUID(),
        pricelistId: "PL-2026-FAR_EAST",
        towerModel: String(tower).trim(),
        componentName: String(name).trim(),
        sapCode: sap,
        nxDoc: nx,
        norm: norm,
        cuContentKg: 0,
        hollowPrice: Math.round(fareast26Price * 0.45),
        unitPriceExw: fareast26Price,
        salesPriceDapGermany: fareast26Price,
        salesPriceDapSpain: fareast26Price,
        salesPriceDapChina: fareast26Price * 0.85,
      });
    }
  }

  // 3. Read Zerbst 26 from AWARD PROPOSAL Tower Bolts 2027.xlsx -> Zerbst_26
  const wbBolts = XLSX.readFile(`${dir}/AWARD PROPOSAL Tower Bolts 2027.xlsx`);
  const wsZerbst26 = wbBolts.Sheets["Zerbst_26"];
  if (wsZerbst26) {
    const rowsZerbst: any[][] = XLSX.utils.sheet_to_json(wsZerbst26, { header: 1 });
    for (let r = 5; r < rowsZerbst.length; r++) {
      const row = rowsZerbst[r] || [];
      const tower = row[1];
      const name = row[3];
      const price26 = Number(row[8]) || Number(row[10]) || 0;
      if (tower && name && price26 > 0) {
        itemsToInsert.push({
          id: crypto.randomUUID(),
          pricelistId: "PL-2026-ZERBST",
          towerModel: String(tower).trim(),
          componentName: String(name).trim(),
          sapCode: row[4] ? String(row[4]).trim() : null,
          nxDoc: row[5] ? String(row[5]).trim() : null,
          norm: "Universal",
          cuContentKg: 0,
          hollowPrice: price26,
          unitPriceExw: price26,
          salesPriceDapGermany: price26,
        });
      }
    }
  }

  console.log(`Inserting ${itemsToInsert.length} baseline 2026 contract lines...`);
  const batchSize = 100;
  for (let i = 0; i < itemsToInsert.length; i += batchSize) {
    await db.insert(dbInternalsPricelistItems).values(itemsToInsert.slice(i, i + batchSize));
  }

  console.log("=== 2026 BASELINE CONTRACT PRICELISTS SEEDED SUCCESSFULLY! ===");
  process.exit(0);
}

seed2026().catch((err) => {
  console.error("Seed 2026 failed:", err);
  process.exit(1);
});
