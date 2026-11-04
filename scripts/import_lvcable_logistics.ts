import { db } from '../src/db/index';
import {
  dbInternalsLogisticsContracts,
  dbInternalsLogisticsTiers,
  dbInternalsSuppliers,
} from '../src/db/migrations/schema';
import { eq, inArray } from 'drizzle-orm';
import crypto from 'crypto';

interface TierDef {
  min: number;
  max: number | null;
  cost: number;
  notes?: string;
}

interface ContractPlan {
  id: string;
  supplierId: string;
  supplierName: string;
  logisticsProvider: string;
  incoterm: string;
  destinationName: string;
  destinationCountry: string;
  originCountry: string;
  currency: string;
  transitTimeWeeks: number;
  notes: string;
  tiers: TierDef[];
}

async function main() {
  console.log("Starting import of real LV-Cable DAP Logistics agreements...");

  // 1. Fetch suppliers
  const sups = await db.select().from(dbInternalsSuppliers);
  const lynxeo = sups.find(s => s.name.toLowerCase().includes('lynxeo'));
  const fareast = sups.find(s => s.name.toLowerCase().includes('far east'));

  if (!lynxeo || !fareast) {
    console.error("Could not find Lynxeo or Far East in dbInternalsSuppliers!");
    process.exit(1);
  }

  console.log(`Found Lynxeo (ID: ${lynxeo.id}) and Far East (ID: ${fareast.id})`);

  // Target Contract IDs to clean before re-inserting
  const targetContractIds: string[] = [];

  const contractsToInsert: ContractPlan[] = [
    // ==========================================
    // LYNXEO 2027 (EUR)
    // ==========================================
    {
      id: "LOG-2027-LYNXEO-DEU-DNK",
      supplierId: lynxeo.id,
      supplierName: lynxeo.name,
      logisticsProvider: "Lynxeo Transport Logistics",
      incoterm: "DAP",
      destinationName: "Germany / Denmark (DEU/DNK)",
      destinationCountry: "Germany",
      originCountry: "Germany",
      currency: "EUR",
      transitTimeWeeks: 1,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (DEU/DNK)",
      tiers: [
        { min: 1, max: 2, cost: 360.00, notes: "Volume 1-2 sets" },
        { min: 3, max: 4, cost: 329.32, notes: "Volume 3-4 sets" },
        { min: 5, max: 9, cost: 246.99, notes: "Volume 5-9 sets" },
        { min: 10, max: null, cost: 123.50, notes: "Volume 10+ sets" },
      ],
    },
    {
      id: "LOG-2027-LYNXEO-ESP-PRT",
      supplierId: lynxeo.id,
      supplierName: lynxeo.name,
      logisticsProvider: "Lynxeo Transport Logistics",
      incoterm: "DAP",
      destinationName: "Spain / Portugal (ESP/PRT)",
      destinationCountry: "Spain",
      originCountry: "Germany",
      currency: "EUR",
      transitTimeWeeks: 2,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (ESP/PRT)",
      tiers: [
        { min: 1, max: 2, cost: 854.00, notes: "Volume 1-2 sets" },
        { min: 3, max: 4, cost: 783.33, notes: "Volume 3-4 sets" },
        { min: 5, max: 9, cost: 657.74, notes: "Volume 5-9 sets" },
        { min: 10, max: null, cost: 328.87, notes: "Volume 10+ sets" },
      ],
    },
    {
      id: "LOG-2027-LYNXEO-TUR",
      supplierId: lynxeo.id,
      supplierName: lynxeo.name,
      logisticsProvider: "Lynxeo Transport Logistics",
      incoterm: "DAP",
      destinationName: "Turkey (TUR)",
      destinationCountry: "Turkey",
      originCountry: "Germany",
      currency: "EUR",
      transitTimeWeeks: 3,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (TUR)",
      tiers: [
        { min: 1, max: 2, cost: 911.24, notes: "Volume 1-2 sets" },
        { min: 3, max: 4, cost: 836.00, notes: "Volume 3-4 sets" },
        { min: 5, max: 9, cost: 677.33, notes: "Volume 5-9 sets" },
        { min: 10, max: null, cost: 338.67, notes: "Volume 10+ sets" },
      ],
    },
    {
      id: "LOG-2027-LYNXEO-CHN",
      supplierId: lynxeo.id,
      supplierName: lynxeo.name,
      logisticsProvider: "Lynxeo Transport Logistics",
      incoterm: "DAP",
      destinationName: "China (CHN)",
      destinationCountry: "China",
      originCountry: "Germany",
      currency: "EUR",
      transitTimeWeeks: 6,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (CHN)",
      tiers: [
        { min: 1, max: 2, cost: 568.00, notes: "Volume 1-2 sets" },
        { min: 3, max: 4, cost: 521.00, notes: "Volume 3-4 sets" },
        { min: 5, max: 9, cost: 390.80, notes: "Volume 5-9 sets" },
        { min: 10, max: null, cost: 260.50, notes: "Volume 10+ sets" },
      ],
    },
    {
      id: "LOG-2027-LYNXEO-APAC",
      supplierId: lynxeo.id,
      supplierName: lynxeo.name,
      logisticsProvider: "Lynxeo Transport Logistics",
      incoterm: "DAP",
      destinationName: "Asia-Pacific (APAC)",
      destinationCountry: "APAC",
      originCountry: "Germany",
      currency: "EUR",
      transitTimeWeeks: 6,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (APAC)",
      tiers: [
        { min: 1, max: 2, cost: 1440.00, notes: "Volume 1-2 sets" },
        { min: 3, max: 4, cost: 1321.00, notes: "Volume 3-4 sets" },
        { min: 5, max: 9, cost: 990.80, notes: "Volume 5-9 sets" },
        { min: 10, max: null, cost: 495.40, notes: "Volume 10+ sets" },
      ],
    },

    // ==========================================
    // FAR EAST 2027 (EUR converted @ 8.18 RMB/EUR)
    // ==========================================
    {
      id: "LOG-2027-FAREAST-DEU-DNK",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "Germany / Denmark (DEU/DNK)",
      destinationCountry: "Germany",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 6,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (DEU/DNK) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 1410.92, notes: "Volume 1-4 sets (11,541.36 RMB)" },
        { min: 5, max: 19, cost: 480.31, notes: "Volume 5-19 sets (3,928.97 RMB)" },
        { min: 20, max: null, cost: 169.61, notes: "Volume 20+ sets (1,387.42 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-ESP-PRT",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "Spain / Portugal (ESP/PRT)",
      destinationCountry: "Spain",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 6,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (ESP/PRT) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 1258.82, notes: "Volume 1-4 sets (10,297.18 RMB)" },
        { min: 5, max: 19, cost: 434.28, notes: "Volume 5-19 sets (3,552.45 RMB)" },
        { min: 20, max: null, cost: 147.60, notes: "Volume 20+ sets (1,207.34 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-TUR",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "Turkey (TUR)",
      destinationCountry: "Turkey",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 5,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (TUR) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 1601.05, notes: "Volume 1-4 sets (13,096.58 RMB)" },
        { min: 5, max: 19, cost: 400.26, notes: "Volume 5-19 sets (3,274.14 RMB)" },
        { min: 20, max: null, cost: 220.14, notes: "Volume 20+ sets (1,800.78 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-CHN",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "China (CHN)",
      destinationCountry: "China",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 1,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (CHN) - Domestic delivery",
      tiers: [
        { min: 1, max: 4, cost: 61.12, notes: "Volume 1-4 sets (500 RMB)" },
        { min: 5, max: 19, cost: 36.67, notes: "Volume 5-19 sets (300 RMB)" },
        { min: 20, max: null, cost: 12.22, notes: "Volume 20+ sets (100 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-APAC",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "Asia-Pacific (APAC)",
      destinationCountry: "APAC",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 3,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (APAC) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 923.47, notes: "Volume 1-4 sets (7,554.02 RMB)" },
        { min: 5, max: 19, cost: 273.56, notes: "Volume 5-19 sets (2,237.70 RMB)" },
        { min: 20, max: null, cost: 74.05, notes: "Volume 20+ sets (605.75 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-CA",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "Canada (CA)",
      destinationCountry: "Canada",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 7,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (CA) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 2004.64, notes: "Volume 1-4 sets (16,397.92 RMB)" },
        { min: 5, max: 19, cost: 804.12, notes: "Volume 5-19 sets (6,577.69 RMB)" },
        { min: 20, max: null, cost: 315.42, notes: "Volume 20+ sets (2,580.12 RMB)" },
      ],
    },
    {
      id: "LOG-2027-FAREAST-US",
      supplierId: fareast.id,
      supplierName: fareast.name,
      logisticsProvider: "Far East Freight Forwarding",
      incoterm: "DAP",
      destinationName: "United States (US)",
      destinationCountry: "United States",
      originCountry: "China",
      currency: "EUR",
      transitTimeWeeks: 7,
      notes: "Official 2027 DAP logistics agreement for LV-Cables (US) - converted @ 8.18 RMB/EUR",
      tiers: [
        { min: 1, max: 4, cost: 2468.99, notes: "Volume 1-4 sets (20,196.30 RMB)" },
        { min: 5, max: 19, cost: 747.49, notes: "Volume 5-19 sets (6,114.48 RMB)" },
        { min: 20, max: null, cost: 405.76, notes: "Volume 20+ sets (3,319.13 RMB)" },
      ],
    },
  ];

  for (const c of contractsToInsert) {
    targetContractIds.push(c.id);
  }

  // 2. Clean existing records for these contracts
  await db.delete(dbInternalsLogisticsTiers).where(inArray(dbInternalsLogisticsTiers.logisticsContractId, targetContractIds));
  await db.delete(dbInternalsLogisticsContracts).where(inArray(dbInternalsLogisticsContracts.id, targetContractIds));

  // 3. Insert contracts and tiers
  let insertedContracts = 0;
  let insertedTiers = 0;

  for (const c of contractsToInsert) {
    await db.insert(dbInternalsLogisticsContracts).values({
      id: c.id,
      supplierId: c.supplierId,
      supplierName: c.supplierName,
      logisticsProvider: c.logisticsProvider,
      incoterm: c.incoterm,
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: c.destinationName,
      originCountry: c.originCountry,
      destinationCountry: c.destinationCountry,
      transitTimeWeeks: c.transitTimeWeeks,
      currency: c.currency,
      status: "active",
      notes: c.notes,
    });
    insertedContracts++;

    for (const t of c.tiers) {
      await db.insert(dbInternalsLogisticsTiers).values({
        id: `TIER-${c.id}-${t.min}-${t.max ?? 'PLUS'}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        logisticsContractId: c.id,
        minQuantity: t.min,
        maxQuantity: t.max,
        costPerSet: t.cost,
        currency: c.currency,
        notes: t.notes,
      });
      insertedTiers++;
    }
  }

  console.log(`Successfully ingested ${insertedContracts} logistics contracts and ${insertedTiers} tiered pricing rules!`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
