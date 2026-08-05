import { db } from "./src/db";
import { dbMasterSchedule03Entrega as dbMasterSchedule } from "./src/db/migrations/schema";
import { isNotNull } from "drizzle-orm";

async function run() {
  const data = await db
    .select({
      name: dbMasterSchedule.towerManufacturer,
      country: dbMasterSchedule.towerManufacturerCountry,
      region: dbMasterSchedule.towerManufacturerRegion,
    })
    .from(dbMasterSchedule)
    .where(isNotNull(dbMasterSchedule.towerManufacturer));

  const regions = new Set(data.map(d => d.region));
  const countries = new Set(data.map(d => d.country));
  console.log("Unique regions in DB:", Array.from(regions));
  console.log("Unique countries in DB:", Array.from(countries));
}

run().catch(console.error);
