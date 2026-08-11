import { db } from "./src/db/index.js";
import { dbFlangesContractManufacturers } from "./src/db/migrations/schema.js";
import { eq } from "drizzle-orm";

async function main() {
  await db.update(dbFlangesContractManufacturers)
    .set({ manufacturerName: "Cimtas Ge-Turkey" })
    .where(eq(dbFlangesContractManufacturers.manufacturerName, "Cimtas Ge-XX"));
  console.log("Updated mock data manufacturer to Cimtas Ge-Turkey!");
  process.exit(0);
}
main().catch(console.error);
