import { db } from "./src/db/index.js";
import { 
  dbFlangesContracts, 
  dbFlangesContractPrices, 
  dbFlangesContractManufacturers, 
  dbFlangesContractQuotas 
} from "./src/db/migrations/schema.js";

async function main() {
  const id = "CTR-FLANGES-CIMTAS-2026";
  
  // 1. Insert Contract
  await db.insert(dbFlangesContracts).values({
    id,
    contractName: "Flanges-Cimtas-Test-2026",
    supplierName: "Bridas Globales S.A.",
    supplierCountry: "ES",
    status: "active",
    year: 2026,
    targetVolumeKg: 5000000,
    consumedVolumeKg: 0,
    targetVolumeSets: 1000,
    consumedVolumeSets: 0,
    orderCutOffDate: 15,
    paymentTerms: "Net 60 days",
    productionTimeWeeks: 4,
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    globalIncoterm: "FCA",
    additionalConditions: "Prueba automatica para Cimtas Ge."
  }).onConflictDoNothing();

  // 2. Insert Price (Base Price)
  await db.insert(dbFlangesContractPrices).values({
    id: `${id}-P1`,
    contractId: id,
    type: "Base Price",
    minDiameter: 0,
    maxDiameter: 5000,
    currency: "EUR",
    amount: 15000,
    conditions: "Standard set",
    incoterm: "FCA"
  }).onConflictDoNothing();

  // 3. Insert Manufacturer
  await db.insert(dbFlangesContractManufacturers).values({
    id: `${id}-M1`,
    contractId: id,
    region: "Global",
    manufacturerName: "Cimtas Ge-XX", // Matches the master schedule string
    incoterm: "FCA",
    freightCost: 1200,
    moq: 10,
    transitTimeWeeks: 3
  }).onConflictDoNothing();

  console.log("Mock data for Flanges injected successfully!");
  process.exit(0);
}
main().catch(console.error);
