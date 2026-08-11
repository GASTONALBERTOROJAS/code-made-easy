import { db } from "./src/db/index.js";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema.js";
import { eq } from "drizzle-orm";

async function main() {
  const p = await db.select({ 
    name: dbMasterSchedule03Entrega.projectName, 
    mfr: dbMasterSchedule03Entrega.towerManufacturer,
    country: dbMasterSchedule03Entrega.towerManufacturerCountry
  }).from(dbMasterSchedule03Entrega).where(eq(dbMasterSchedule03Entrega.projectName, "YEKA-3_Ronesans_Osmancik (Corum)"));
  
  console.log("YEKA row:", p);
  process.exit(0);
}
main().catch(console.error);
