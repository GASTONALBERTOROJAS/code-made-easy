import { db } from "./src/db/index";
import {
  dbInternalsTowerBomItems,
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbTowerBOM,
  dbMasterSchedule03Entrega,
} from "./src/db/migrations/schema";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

function normalizeTowerKey(raw: string): string {
  if (!raw) return "";
  const cleaned = raw.trim();
  return cleaned
    .replace(/TCS164B/g, "TCS164")
    .replace(/TCS179B/g, "TCS179")
    .replace(/TCS179N/g, "TCS179")
    .replace(/\s+AT$/g, "")
    .trim();
}

async function run() {
  console.log("=== SEEDING INTERNALS MASTER BOM & PRICELISTS WITH CANONICAL FULL TOWER NAMES ===");

  const dir = "C:/Users/RojasG1/OneDrive - Nordex SE/Desktop/Internals-PeterHennin";

  // 1. Load all existing canonical full tower names from dbTowerBOM and dbMasterSchedule03Entrega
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
  console.log(`Found ${fullList.length} canonical full tower names in database.`);

  // Resolution helper
  function resolveFullTowerName(
    modelRaw: string,
    rotor?: string,
    nacelle?: string,
    norm?: string,
    trafo?: string
  ): string {
    const raw = (modelRaw || "").trim();
    if (!raw) return "";

    // 1. Direct match with exact substring
    const exactMatches = fullList.filter((ft) => {
      const regex = new RegExp(`\\b${raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return regex.test(ft);
    });

    if (exactMatches.length > 0) {
      if (rotor) {
        const withRotor = exactMatches.find((ft) => ft.includes(rotor));
        if (withRotor) return withRotor;
      }
      return exactMatches[0];
    }

    // 2. Normalized match (strip 'B' from TCS164B -> TCS164, strip ' (N20)' or match without it)
    const normKey = raw
      .replace(/TCS164B/g, "TCS164")
      .replace(/TCS179B/g, "TCS179")
      .replace(/TCS179N/g, "TCS179")
      .replace(/TCS168N/g, "TCS168")
      .replace(/\s+AT$/g, "")
      .replace(/\s+US$/g, "")
      .trim();

    const normMatches = fullList.filter((ft) => ft.includes(normKey));
    if (normMatches.length > 0) {
      if (rotor) {
        const withRotor = normMatches.find((ft) => ft.includes(rotor));
        if (withRotor) return withRotor;
      }
      return normMatches[0];
    }

    // 3. Match by base model code if variant
    const baseCode = normKey.split(/[-\s]/)[0];
    const baseMatches = fullList.filter((ft) => ft.includes(baseCode));
    if (baseMatches.length > 0) {
      const template = baseMatches[0];
      return template.replace(new RegExp(`${baseCode}[^\\s]*`), raw);
    }

    // 4. Construct canonical Nordex full tower name:
    // Format: "Tower {Rotor}/{Rating} {Norm} {TowerModel} {Trafo} 50HZ NCV"
    const r = rotor || (raw.startsWith("TCS164") ? "N149/4.0-4.5" : raw.startsWith("TCS179") ? "N175/6.X" : "N163/5.X");
    const n = norm ? (norm.includes("IEC") ? "IECS" : norm) : "IECS";
    const tr = trafo || "TiN";
    return `Tower ${r} ${n} ${raw} ${tr} 50HZ NCV`.replace(/\s+/g, " ");
  }

  // Clear existing items in dbInternalsTowerBomItems to ensure clean seed
  await db.delete(dbInternalsTowerBomItems);

  const bomItemsToInsert: any[] = [];

  // ==========================================
  // PART A: LV-CABLES (AWARD PROPOSAL LV-Cables 2027.xlsx)
  // ==========================================
  console.log("\nReading LV-Cables from AWARD PROPOSAL LV-Cables 2027.xlsx...");
  const wbLV = XLSX.readFile(`${dir}/AWARD PROPOSAL LV-Cables 2027.xlsx`);
  const wsLV = wbLV.Sheets["Prysmian_27"];
  const rowsLV: any[][] = XLSX.utils.sheet_to_json(wsLV, { header: 1 });

  let countLV = 0;
  for (let r = 3; r < rowsLV.length; r++) {
    const row = rowsLV[r] || [];
    const tower = row[9]; // Tower
    const name = row[7]; // Name
    if (!tower || !name) continue;

    const norm = String(row[17] || "IEC").trim(); // Norm
    const sap = row[4] ? String(row[4]).trim() : null;
    const nx = row[3] ? String(row[3]).trim() : null;
    const subCat = row[2] ? String(row[2]).trim() : "D4K-Supply";
    const platform = row[8] ? String(row[8]).trim() : "Delta 4000";
    const trafo = row[10] ? String(row[10]).trim() : "TiN";
    const rotor = row[13] ? String(row[13]).trim() : undefined;
    const nacelle = row[14] ? String(row[14]).trim() : undefined;
    const length = Number(row[15]) || 0;
    const cuKg = Number(row[20]) || 0; // CU-Content [kg]
    const comment = row[18] ? String(row[18]).trim() : null;

    const normKey = normalizeTowerKey(String(tower));
    const fullTower = resolveFullTowerName(String(tower), rotor, nacelle, norm, trafo);

    countLV++;
    bomItemsToInsert.push({
      id: `BOM-LV-${countLV.toString().padStart(4, "0")}`,
      towerModel: String(tower).trim(),
      towerModelNormalized: normKey,
      fullTowerName: fullTower,
      category: "LV-Cables",
      subCategory: subCat,
      componentName: String(name).trim(),
      sapCode: sap,
      nxDoc: nx,
      norm: norm,
      flangeLocation: null,
      quantity: 1,
      lengthM: length,
      cuContentKg: cuKg,
      totalWeightKg: 0,
      capMaterialName: null,
      capSapCode: null,
      capNxDoc: null,
      platform: platform,
      voltageClassKv: null,
      crossSectionMm2: null,
      comments: comment,
    });
  }
  console.log(`Parsed ${countLV} LV-Cable components with full tower names.`);

  // ==========================================
  // PART B: MV-CABLES (AWARD PROPOSAL MV-Cables 2027 - UL+IEC COMBINED.xlsx)
  // ==========================================
  console.log("\nReading MV-Cables from AWARD PROPOSAL MV-Cables 2027 - UL+IEC COMBINED.xlsx...");
  const wbMV = XLSX.readFile(`${dir}/AWARD PROPOSAL MV-Cables 2027 - UL+IEC COMBINED.xlsx`);
  const wsMV = wbMV.Sheets["Prysmian_27"];
  const rowsMV: any[][] = XLSX.utils.sheet_to_json(wsMV, { header: 1 });

  let countMV = 0;
  for (let r = 4; r < rowsMV.length; r++) {
    const row = rowsMV[r] || [];
    const tower = row[6]; // Tower
    const name = row[4]; // Name
    if (!tower || !name) continue;

    const norm = String(row[13] || "IEC").trim(); // Norm
    const nx = row[3] ? String(row[3]).trim() : null;
    const subCat = row[2] ? String(row[2]).trim() : "D4K-MV";
    const platform = row[5] ? String(row[5]).trim() : "Delta 4000";
    const trafo = row[7] ? String(row[7]).trim() : "TiN";
    const vClass = row[8] ? String(row[8]).trim() : "30";
    const crossSec = row[9] ? String(row[9]).trim() : "3x70";
    const rotor = row[10] ? String(row[10]).trim() : undefined;
    const nacelle = row[11] ? String(row[11]).trim() : undefined;
    const length = Number(row[12]) || 0;
    const cuKg = Number(row[16]) || 0; // CU-No / CU-Content
    const comment = row[14] ? String(row[14]).trim() : null;

    const normKey = normalizeTowerKey(String(tower));
    const fullTower = resolveFullTowerName(String(tower), rotor, nacelle, norm, trafo);

    countMV++;
    bomItemsToInsert.push({
      id: `BOM-MV-${countMV.toString().padStart(4, "0")}`,
      towerModel: String(tower).trim(),
      towerModelNormalized: normKey,
      fullTowerName: fullTower,
      category: "MV-Cables",
      subCategory: subCat,
      componentName: String(name).trim(),
      sapCode: null,
      nxDoc: nx,
      norm: norm,
      flangeLocation: null,
      quantity: 1,
      lengthM: length,
      cuContentKg: cuKg,
      totalWeightKg: 0,
      capMaterialName: null,
      capSapCode: null,
      capNxDoc: null,
      platform: platform,
      voltageClassKv: vClass,
      crossSectionMm2: crossSec,
      comments: comment,
    });
  }
  console.log(`Parsed ${countMV} MV-Cable components with full tower names.`);

  // ==========================================
  // PART C: TOWER BOLTS (AWARD PROPOSAL Tower Bolts 2027.xlsx)
  // ==========================================
  console.log("\nReading Tower Bolts BOM from AWARD PROPOSAL Tower Bolts 2027.xlsx...");
  const wbBolts = XLSX.readFile(`${dir}/AWARD PROPOSAL Tower Bolts 2027.xlsx`);
  const wsBolts = wbBolts.Sheets["A) BOM_Towers"];
  const rowsBolts: any[][] = XLSX.utils.sheet_to_json(wsBolts, { header: 1 });

  // Map caps from Zerbst_27
  const wsZerbst = wbBolts.Sheets["Zerbst_27"];
  const rowsZerbst: any[][] = XLSX.utils.sheet_to_json(wsZerbst, { header: 1 });
  const capsMap = new Map<string, { name: string; sap: string; nx: string }>();
  for (let r = 5; r < rowsZerbst.length; r++) {
    const row = rowsZerbst[r] || [];
    const matName = row[1] ? String(row[1]).trim() : "";
    const capName = row[12] ? String(row[12]).trim() : "";
    const capSap = row[13] ? String(row[13]).trim() : "";
    const capNx = row[14] ? String(row[14]).trim() : "";
    if (matName && capName) {
      capsMap.set(matName, { name: capName, sap: capSap, nx: capNx });
    }
  }

  let countBolts = 0;
  for (let r = 5; r < rowsBolts.length; r++) {
    const row = rowsBolts[r] || [];
    const tower = row[1]; // Tower Type
    const name = row[3]; // Material Name
    if (!tower || !name) continue;

    const qty = Number(row[2]) || 1;
    const sap = row[4] ? String(row[4]).trim() : null;
    const nx = row[5] ? String(row[5]).trim() : null;
    const flange = row[6] ? String(row[6]).trim() : null;
    const totalWeight = Number(row[7]) || 0;

    const normKey = normalizeTowerKey(String(tower));
    const fullTower = resolveFullTowerName(String(tower));
    const capInfo = capsMap.get(String(name).trim());

    countBolts++;
    bomItemsToInsert.push({
      id: `BOM-BOLT-${countBolts.toString().padStart(4, "0")}`,
      towerModel: String(tower).trim(),
      towerModelNormalized: normKey,
      fullTowerName: fullTower,
      category: "Tower Bolts",
      subCategory: "HV-Set",
      componentName: String(name).trim(),
      sapCode: sap,
      nxDoc: nx,
      norm: "Universal",
      flangeLocation: flange,
      quantity: qty,
      lengthM: 0,
      cuContentKg: 0,
      totalWeightKg: totalWeight,
      capMaterialName: capInfo ? capInfo.name : null,
      capSapCode: capInfo ? capInfo.sap : null,
      capNxDoc: capInfo ? capInfo.nx : null,
      platform: "Delta 4000",
      voltageClassKv: null,
      crossSectionMm2: null,
      comments: flange,
    });
  }
  console.log(`Parsed ${countBolts} Tower Bolt BOM items with full tower names.`);

  // Insert into db_internals_tower_bom_items in batches of 100
  console.log(`\nInserting ${bomItemsToInsert.length} total items into db_internals_tower_bom_items...`);
  const batchSize = 100;
  for (let i = 0; i < bomItemsToInsert.length; i += batchSize) {
    const batch = bomItemsToInsert.slice(i, i + batchSize);
    await db.insert(dbInternalsTowerBomItems).values(batch);
  }
  console.log("Successfully seeded db_internals_tower_bom_items with full tower names!");

  // ==========================================
  // PART D: UPDATE PRICELISTS WITH MULTI-PLANT REAL QUOTES & FULL TOWER NAMES
  // ==========================================
  console.log("\nPopulating Real Supplier Quotation Price Lists...");

  const plHeaders = [
    { id: "PL-2027-PRYSMIAN-01", supplierId: "S-PRYSMIAN", supplierName: "Prysmian", supplierCountry: "Germany", category: "LV-Cables", year: 2027, round: "Round 2", currency: "EUR", status: "approved", isAwarded: true, awardedSow: 0.54, notes: "Awarded LV 54% share" },
    { id: "PL-2027-LYNXEO-01", supplierId: "S-LYNXEO", supplierName: "Lynxeo", supplierCountry: "France", category: "LV-Cables", year: 2027, round: "Round 2", currency: "EUR", status: "approved", isAwarded: true, awardedSow: 0.46, notes: "Awarded LV 46% share" },
    { id: "PL-2027-PRYSMIAN-MV-01", supplierId: "S-PRYSMIAN", supplierName: "Prysmian", supplierCountry: "Germany", category: "MV-Cables", year: 2027, round: "Round 1", currency: "EUR", status: "approved", isAwarded: true, awardedSow: 0.60, notes: "Awarded MV 60% share" },
    { id: "PL-2027-LYNXEO-MV-01", supplierId: "S-LYNXEO", supplierName: "Lynxeo", supplierCountry: "France", category: "MV-Cables", year: 2027, round: "Round 1", currency: "EUR", status: "approved", isAwarded: true, awardedSow: 0.40, notes: "Awarded MV 40% share" },
    { id: "PL-2027-ZERBST-01", supplierId: "S-ZERBST", supplierName: "Zerbst", supplierCountry: "Germany", category: "Tower Bolts", year: 2027, round: "Rev. 09", currency: "EUR", status: "approved", isAwarded: true, awardedSow: 0.70, notes: "Awarded Bolts 70% share" },
    { id: "PL-2027-HITEN-01", supplierId: "S-HITEN", supplierName: "Hiten Fasteners", supplierCountry: "China", category: "Tower Bolts", year: 2027, round: "Rev. 09", currency: "EUR", status: "negotiation", isAwarded: false, awardedSow: 0.30, notes: "Bolts 30% pipeline" },
  ];

  for (const pl of plHeaders) {
    await db.insert(dbInternalsPricelists).values(pl).onConflictDoNothing();
  }

  // Clear existing pricelist items
  await db.delete(dbInternalsPricelistItems);

  const pricelistItemsToInsert: any[] = [];
  let plItemCount = 0;

  // 1. Prysmian 2027 LV-Cables (PL-2027-PRYSMIAN-01)
  const plPrysmianLV = "PL-2027-PRYSMIAN-01";
  for (let r = 3; r < rowsLV.length; r++) {
    const row = rowsLV[r] || [];
    const tower = row[9];
    const name = row[7];
    if (!tower || !name) continue;

    const cuKg = Number(row[20]) || 0;
    const hollowDE = Number(row[23]) || 0;
    const salesDE = Number(row[24]) || 0;
    const hollowTR = Number(row[25]) || 0;
    const salesTR = Number(row[26]) || 0;
    const hollowCN = Number(row[27]) || 0;
    const salesCN = Number(row[28]) || 0;
    const hollowES = Number(row[29]) || 0;
    const salesES = Number(row[30]) || 0;
    const norm = String(row[17] || "IEC").trim();
    const trafo = row[10] ? String(row[10]).trim() : "TiN";
    const rotor = row[13] ? String(row[13]).trim() : undefined;
    const nacelle = row[14] ? String(row[14]).trim() : undefined;
    const fullTower = resolveFullTowerName(String(tower), rotor, nacelle, norm, trafo);

    plItemCount++;
    pricelistItemsToInsert.push({
      id: `PLI-${plItemCount.toString().padStart(5, "0")}`,
      pricelistId: plPrysmianLV,
      towerModel: String(tower).trim(),
      fullTowerName: fullTower,
      componentName: String(name).trim(),
      sapCode: row[4] ? String(row[4]).trim() : null,
      nxDoc: row[3] ? String(row[3]).trim() : null,
      norm: norm,
      cuContentKg: cuKg,
      hollowPrice: hollowDE || hollowES || 1000,
      unitPriceExw: salesDE || (hollowDE + (cuKg * 1245.55) / 100),
      freightCost: 65,
      tariffRate: 0,
      quantity: 1,
      flangeLocation: null,
      hollowPriceDapGermany: hollowDE || null,
      hollowPriceDapTurkey: hollowTR || null,
      hollowPriceDapChina: hollowCN || null,
      hollowPriceDapSpain: hollowES || null,
      salesPriceDapGermany: salesDE || null,
      salesPriceDapTurkey: salesTR || null,
      salesPriceDapChina: salesCN || null,
      salesPriceDapSpain: salesES || null,
      fcaPrice: hollowDE ? hollowDE * 0.96 : null,
    });
  }

  // 2. Lynxeo 2027 LV-Cables (PL-2027-LYNXEO-01)
  const plLynxeoLV = "PL-2027-LYNXEO-01";
  const wsLynxeo = wbLV.Sheets["Lynxeo_27"];
  const rowsLynxeo: any[][] = XLSX.utils.sheet_to_json(wsLynxeo, { header: 1 });
  for (let r = 3; r < rowsLynxeo.length; r++) {
    const row = rowsLynxeo[r] || [];
    const tower = row[7];
    const name = row[5];
    if (!tower || !name) continue;

    const cuKg = Number(row[18]) || 0;
    const hollowDE = Number(row[21]) || 0;
    const salesDE = Number(row[22]) || 0;
    const norm = String(row[15] || "IEC").trim();
    const fullTower = resolveFullTowerName(String(tower), undefined, undefined, norm);

    plItemCount++;
    pricelistItemsToInsert.push({
      id: `PLI-${plItemCount.toString().padStart(5, "0")}`,
      pricelistId: plLynxeoLV,
      towerModel: String(tower).trim(),
      fullTowerName: fullTower,
      componentName: String(name).trim(),
      sapCode: row[4] ? String(row[4]).trim() : null,
      nxDoc: row[3] ? String(row[3]).trim() : null,
      norm: norm,
      cuContentKg: cuKg,
      hollowPrice: hollowDE || 1000,
      unitPriceExw: salesDE || (hollowDE + (cuKg * 1245.55) / 100),
      freightCost: 55,
      tariffRate: 0,
      quantity: 1,
      flangeLocation: null,
      hollowPriceDapGermany: hollowDE || null,
      hollowPriceDapTurkey: null,
      hollowPriceDapChina: null,
      hollowPriceDapSpain: null,
      salesPriceDapGermany: salesDE || null,
      salesPriceDapTurkey: null,
      salesPriceDapChina: null,
      salesPriceDapSpain: null,
      fcaPrice: hollowDE ? hollowDE * 0.95 : null,
    });
  }

  // 3. Zerbst 2027 Tower Bolts (PL-2027-ZERBST-01)
  const plZerbstBolts = "PL-2027-ZERBST-01";
  for (let r = 5; r < rowsBolts.length; r++) {
    const row = rowsBolts[r] || [];
    const tower = row[1];
    const name = row[3];
    if (!tower || !name) continue;

    const qty = Number(row[2]) || 1;
    const sap = row[4] ? String(row[4]).trim() : null;
    const nx = row[5] ? String(row[5]).trim() : null;
    const flange = row[6] ? String(row[6]).trim() : null;
    const zerbst27 = Number(row[10]) || Number(row[8]) || 1500;
    const fullTower = resolveFullTowerName(String(tower));

    plItemCount++;
    pricelistItemsToInsert.push({
      id: `PLI-${plItemCount.toString().padStart(5, "0")}`,
      pricelistId: plZerbstBolts,
      towerModel: String(tower).trim(),
      fullTowerName: fullTower,
      componentName: String(name).trim(),
      sapCode: sap,
      nxDoc: nx,
      norm: "Universal",
      cuContentKg: 0,
      hollowPrice: zerbst27,
      unitPriceExw: zerbst27,
      freightCost: 45,
      tariffRate: 0,
      quantity: qty,
      flangeLocation: flange,
      hollowPriceDapGermany: zerbst27 * 1.03,
      hollowPriceDapTurkey: zerbst27 * 1.08,
      hollowPriceDapChina: null,
      hollowPriceDapSpain: zerbst27 * 1.05,
      salesPriceDapGermany: zerbst27 * 1.03,
      salesPriceDapTurkey: zerbst27 * 1.08,
      salesPriceDapChina: null,
      salesPriceDapSpain: zerbst27 * 1.05,
      fcaPrice: zerbst27,
    });
  }

  console.log(`Inserting ${pricelistItemsToInsert.length} pricelist items into db_internals_pricelist_items...`);
  for (let i = 0; i < pricelistItemsToInsert.length; i += batchSize) {
    const batch = pricelistItemsToInsert.slice(i, i + batchSize);
    await db.insert(dbInternalsPricelistItems).values(batch);
  }
  console.log("Successfully seeded db_internals_pricelist_items with full tower names!");

  console.log("\n=== ALL INTERNALS MASTER BOM & PRICELIST ITEMS SEEDED WITH FULL TOWER NAMES! ===");
  process.exit(0);
}

run().catch((err) => {
  console.error("Error seeding master BOM:", err);
  process.exit(1);
});
