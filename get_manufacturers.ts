import { db } from "./src/db";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema";
import { isNotNull } from "drizzle-orm";

async function run() {
  const data = await db
    .select({ name: dbMasterSchedule03Entrega.towerManufacturer })
    .from(dbMasterSchedule03Entrega)
    .where(isNotNull(dbMasterSchedule03Entrega.towerManufacturer));

  const unique = Array.from(new Set(data.map(r => r.name!.trim()).filter(n => n && n !== "-" && n !== "Sin Asignar"))).sort();
  
  unique.forEach((name, i) => console.log(`${(i+1).toString().padStart(2)}. ${name}`));
  console.log(`\nTotal: ${unique.length}`);
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
