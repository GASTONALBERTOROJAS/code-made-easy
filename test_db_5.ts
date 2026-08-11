import { db } from "./src/db/index.js";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema.js";

async function main() {
  const p = await db.select({ name: dbMasterSchedule03Entrega.projectName }).from(dbMasterSchedule03Entrega);
  console.log("All projects:", Array.from(new Set(p.map(x => x.name))));
  process.exit(0);
}
main().catch(console.error);
