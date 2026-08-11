import { eq } from "drizzle-orm";
import { db } from "./src/db/index.js";
import { 
  dbInternalsContracts, 
  dbInternalsContractPrices, 
  dbInternalsContractManufacturers 
} from "./src/db/migrations/schema.js";

async function main() {
  const id = "CTR-INTERNALS-CIMTAS-2026";
  
  // 1. Insert Contract
  await db.insert(dbInternalsContracts).values({
    id,
    contractName: "Internals-Cimtas-Test-2026",
    supplierName: "Internos de Turbina Globales S.A.",
    supplierCountry: "ES",
    status: "active",
    year: 2026,
    targetVolumeT: 5000000,
    consumedVolumeT: 0,
    orderCutOffDate: 15,
    paymentTerms: "Net 60 days",
    productionTimeWeeks: 4,
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    globalIncoterm: "FCA",
    additionalConditions: "Prueba automatica para Cimtas Ge."
  }).onConflictDoUpdate({
    target: dbInternalsContracts.id,
    set: { status: "active" }
  });

  // Clean old prices
  await db.delete(dbInternalsContractPrices).where(eq(dbInternalsContractPrices.contractId, id));

  // 2. Insert Prices for BOM Components
  const components = [
    { name: "Elevador Principal (Service Lift)", cat: "Lifting", price: 8500 },
    { name: "Kit de Escaleras de Aluminio", cat: "Access & Safety", price: 420 },
    { name: "Plataformas de Descanso", cat: "Access & Safety", price: 650 },
    { name: "Set de Luces LED 40W", cat: "Lighting", price: 45 },
    { name: "Bandejas Portacables 2m", cat: "Electrical", price: 28 },
    { name: "Set de Tornilleria Interna", cat: "Bolting", price: 1200 },
  ];

  for (let i = 0; i < components.length; i++) {
    const c = components[i];
    await db.insert(dbInternalsContractPrices).values({
      id: `${id}-P${i+1}`,
      contractId: id,
      type: "Component Price",
      componentName: c.name,
      componentCategory: c.cat,
      currency: "EUR",
      amount: c.price,
      conditions: "Standard Component"
    }).onConflictDoNothing();
  }

  // 3. Insert Manufacturer
  await db.insert(dbInternalsContractManufacturers).values({
    id: `${id}-M1`,
    contractId: id,
    manufacturerId: "Cimtas Ge-Turkey", // Matches the master schedule string
    manufacturerName: "Cimtas Ge-Turkey",
    incoterm: "FCA",
    freightCost: 1500,
    moqT: 10,
    transitTimeWeeks: 3
  }).onConflictDoNothing();

  console.log("Mock data for Internals (with components) injected successfully!");
  process.exit(0);
}
main().catch(console.error);
