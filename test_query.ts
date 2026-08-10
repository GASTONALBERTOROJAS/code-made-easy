import { db } from "./src/db/index.js";
import { dbSteelContractManufacturers } from "./src/db/migrations/schema.js";

async function main() {
  const m = await db.select().from(dbSteelContractManufacturers);
  console.log('Contract Mfrs:', m.map(x=>({contract: x.contractId, mfr: x.manufacturerName}))); 
  process.exit(0);
}
main();
