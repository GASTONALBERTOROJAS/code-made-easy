import { db } from "@/db";
import { dbInternalsComponentCatalog } from "@/db/migrations/schema";
import { ilike } from "drizzle-orm";

async function run() {
  console.log("Setting destination to 'Parque' for ANCHOR CAGE in db_internals_component_catalog...");
  try {
    const updated = await db
      .update(dbInternalsComponentCatalog)
      .set({ destination: "Parque" })
      .where(ilike(dbInternalsComponentCatalog.name, "ANCHOR CAGE"))
      .returning();

    console.log("Updated rows:", updated);
    console.log("✓ ANCHOR CAGE destination successfully updated to 'Parque'.");
    process.exit(0);
  } catch (err) {
    console.error("Failed to update destination:", err);
    process.exit(1);
  }
}

run();
