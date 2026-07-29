import { db } from './src/db';
import { dbMasterSchedule03Entrega } from './src/db/migrations/schema';
import { isNotNull } from 'drizzle-orm';

async function main() {
  const data = await db.select({ name: dbMasterSchedule03Entrega.towerManufacturer, country: dbMasterSchedule03Entrega.towerManufacturerCountry }).from(dbMasterSchedule03Entrega).where(isNotNull(dbMasterSchedule03Entrega.towerManufacturer));
  
  const unique = new Set();
  for (const r of data) {
    unique.add(${r.name} | );
  }
  console.log(Array.from(unique).sort());
  process.exit(0);
}
main();
