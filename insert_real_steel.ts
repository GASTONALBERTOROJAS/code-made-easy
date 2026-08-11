import { db } from "./src/db";
import { dbSteelContracts, dbSteelContractManufacturers } from "./src/db/migrations/schema";
import { eq } from "drizzle-orm";

async function run() {
  const contractId = "test-real-contract-cimtas";
  
  // 1. Insert contract
  await db.insert(dbSteelContracts).values({
    id: contractId,
    contractName: "CTR-CIMTAS-2026",
    supplierName: "Acero de Turquía Limitada",
    supplierCountry: "Turkey",
    status: "active",
    year: 2026,
    targetVolumeT: 100000, // Big enough to cover demand
    consumedVolumeT: 0,
    paymentTerms: "100% Contra Entrega",
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    globalIncoterm: "DAP",
    createdAt: new Date().toISOString()
  }).onConflictDoUpdate({
    target: dbSteelContracts.id,
    set: {
      status: "active",
      targetVolumeT: 100000
    }
  });

  // 2. Insert allowed manufacturer mapping (so it assigns to Cimtas Ge)
  // First clear any previous mappings for this contract
  await db.delete(dbSteelContractManufacturers).where(eq(dbSteelContractManufacturers.contractId, contractId)).catch(() => {});
  
  await db.insert(dbSteelContractManufacturers).values({
    id: `${contractId}-M1`,
    contractId: contractId,
    region: "Europe",
    manufacturerName: "Cimtas Ge-Turkey",
    incoterm: "DAP",
    freightCost: 0,
    moq: 1000,
    transitTimeWeeks: 2
  });

  console.log("Real test data injected into Steel Contracts DB!");
  console.log("Next time the page loads, 'syncConversionData' will automatically assign this to YEKA-3_Ronesans_Osmancik and other Cimtas Ge projects.");
}

run().catch(console.error);
