import { db } from "./src/db/index";
import { dbMasterSchedule } from "./src/db/migrations/schema";
import { isNotNull } from "drizzle-orm";

async function run() {
  const data = await db
    .select({
      region: dbMasterSchedule.towerManufacturerRegion,
    })
    .from(dbMasterSchedule)
    .where(isNotNull(dbMasterSchedule.towerManufacturer));

  const unique = new Set(data.map(d => d.region || "Global"));
  console.log(Array.from(unique));
  process.exit(0);
}
run();
