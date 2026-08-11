import { db } from "./src/db/index.js";
import { dbInternalsContractPrices } from "./src/db/migrations/schema.js";

async function main() {
  const m = await db.select().from(dbInternalsContractPrices);
  console.log('Contract Prices:', m.map(x=>({contract: x.contractId, name: x.componentName, price: x.amount, curr: x.currency}))); 
  process.exit(0);
}
main();
