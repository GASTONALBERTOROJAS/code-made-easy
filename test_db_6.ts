import { db } from "./src/db/index.js";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema.js";

async function main() {
  const p = await db.select({ 
    name: dbMasterSchedule03Entrega.projectName, 
    mfr: dbMasterSchedule03Entrega.towerManufacturer 
  }).from(dbMasterSchedule03Entrega);
  
  const yeka = p.filter(x => x.name?.includes("YEKA"));
  console.log("YEKA Projects:", Array.from(new Set(yeka.map(x => JSON.stringify(x)))));
  process.exit(0);
}
main().catch(console.error);
