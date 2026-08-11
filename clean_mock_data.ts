import { db } from "./src/db/index.js";
import { 
  dbSteelContracts, dbSteelContractPrices, dbSteelContractManufacturers,
  dbFlangesContracts, dbFlangesContractPrices, dbFlangesContractManufacturers,
  dbInternalsContracts, dbInternalsContractPrices, dbInternalsContractManufacturers,
  dbConversionProjectAssignments
} from "./src/db/migrations/schema.js";

async function main() {
  console.log("Iniciando la limpieza de datos de prueba...");

  // Delete assignments
  console.log("Eliminando asignaciones...");
  await db.delete(dbConversionProjectAssignments);

  // Delete Steel
  console.log("Eliminando contratos de Steel...");
  await db.delete(dbSteelContractManufacturers);
  await db.delete(dbSteelContractPrices);
  await db.delete(dbSteelContracts);

  // Delete Flanges
  console.log("Eliminando contratos de Flanges...");
  await db.delete(dbFlangesContractManufacturers);
  await db.delete(dbFlangesContractPrices);
  await db.delete(dbFlangesContracts);

  // Delete Internals
  console.log("Eliminando contratos de Internals...");
  await db.delete(dbInternalsContractManufacturers);
  await db.delete(dbInternalsContractPrices);
  await db.delete(dbInternalsContracts);

  console.log("¡Limpieza completa! La base de datos está lista para datos reales.");
  process.exit(0);
}

main().catch(console.error);
