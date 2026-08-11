import { db } from "./src/db/index.js";
import { dbFlangesContracts, dbFlangesContractManufacturers, dbMasterSchedule03Entrega } from "./src/db/migrations/schema.js";
import { eq } from "drizzle-orm";

async function main() {
  const f = await db.select().from(dbFlangesContracts);
  const mfrs = await db.select().from(dbFlangesContractManufacturers);
  console.log("Flanges Contracts:", f.map(x => x.contractName));
  console.log("Flanges Manufacturers:", mfrs.map(m => m.manufacturerName));
  
  const yeka = await db.select().from(dbMasterSchedule03Entrega).where(eq(dbMasterSchedule03Entrega.projectName, "YEKA-3_Ronesans_Osmancik"));
  console.log("YEKA Tower Supplier 1:", yeka[0]?.supplier1Name);
  console.log("YEKA Tower Supplier 2:", yeka[0]?.supplier2Name);
  
  process.exit(0);
}
main().catch(console.error);
