import { db } from "./src/db/index";
import { dbInternalsComponentCatalog } from "./src/db/migrations/schema";

async function main() {
  const components = await db.select().from(dbInternalsComponentCatalog);
  console.log(JSON.stringify(components, null, 2));
  process.exit(0);
}

main().catch(console.error);
