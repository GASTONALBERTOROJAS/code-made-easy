import { db } from "@/db";
import { 
  dbInternalsTowers, 
  dbInternalsTowerComponents, 
  dbInternalsComponentCatalog 
} from "@/db/migrations/schema";
import { eq, ilike } from "drizzle-orm";
import crypto from "crypto";

async function run() {
  console.log("Starting ANCHOR CAGE migration for all towers...");

  try {
    // 1. Ensure ANCHOR CAGE exists in the component catalog
    const existingCatalog = await db
      .select()
      .from(dbInternalsComponentCatalog)
      .where(ilike(dbInternalsComponentCatalog.name, "ANCHOR CAGE"));

    if (existingCatalog.length === 0) {
      console.log("Adding ANCHOR CAGE to db_internals_component_catalog...");
      await db.insert(dbInternalsComponentCatalog).values({
        id: crypto.randomUUID(),
        name: "ANCHOR CAGE",
        category: "General",
        defaultUnit: "Set",
        destination: "Fábrica",
      });
      console.log("✓ ANCHOR CAGE added to component catalog.");
    } else {
      console.log("✓ ANCHOR CAGE already present in component catalog.");
    }

    // 2. Fetch all towers
    const towers = await db.select().from(dbInternalsTowers);
    console.log(`Found ${towers.length} towers in database.`);

    // 3. Fetch all existing components
    const existingComponents = await db.select().from(dbInternalsTowerComponents);

    let addedCount = 0;
    let alreadyHasCount = 0;

    for (const tower of towers) {
      const hasAnchorCage = existingComponents.some(
        (c) => c.towerId === tower.id && c.name.toUpperCase() === "ANCHOR CAGE"
      );

      if (hasAnchorCage) {
        alreadyHasCount++;
      } else {
        await db.insert(dbInternalsTowerComponents).values({
          id: crypto.randomUUID(),
          towerId: tower.id,
          name: "ANCHOR CAGE",
          category: "General",
          qty: 1,
          unit: "Set",
        });
        addedCount++;
        console.log(`✓ Added ANCHOR CAGE to tower: [${tower.model}]`);
      }
    }

    console.log("\n==========================================");
    console.log(`MIGRATION FINISHED:`);
    console.log(`- Total towers: ${towers.length}`);
    console.log(`- Towers newly updated with ANCHOR CAGE: ${addedCount}`);
    console.log(`- Towers that already had ANCHOR CAGE: ${alreadyHasCount}`);
    console.log("==========================================");

    process.exit(0);
  } catch (error) {
    console.error("Migration failed:", error);
    process.exit(1);
  }
}

run();
