import { db } from "./src/db/index.js";
import { dbFlangesContracts } from "./src/db/migrations/schema.js";

async function main() {
  const f = await db.select().from(dbFlangesContracts);
  console.log("Flanges Contracts:", f);
  process.exit(0);
}
main().catch(console.error);
