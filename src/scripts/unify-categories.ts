import { db } from "../db/index";
import { dbInternalsComponentCatalog, dbInternalsTowerComponents } from "../db/migrations/schema";
import { eq, ilike } from "drizzle-orm";

const categoryMapping: Record<string, string> = {
  "SUPPLY (LV) CABLE": "LV-Cables",
  "POWER (MV) CABLE": "MV-Cables",
  "POWER CABLES": "LV-Cables",
  "POWERCABLE CLAMPS": "Cable Clamps",
  "TOWER BOLTS": "Tower Bolts",
  "SERVICE LIFT": "Ladders & Lifts",
  "LADDER": "Ladders & Lifts",
  "TOWER LIGHTING": "Electrical & Lighting",
  "NETWORK CABLE": "Electrical & Lighting",
  "MECH. INTERNALS": "Internal Platforms",
  "TOWER DOOR": "General",
  "SMALL ITEMS": "General",
  "DAMPER": "General",
  "TARPAULINS": "General",
  "ANCHOR CAGE": "General",
  "VENTILATION SYSTEM": "HVAC",
  "CONVERTER COOLER": "HVAC",
};

async function main() {
  console.log("=== UNIFYING COMPONENT CATALOG CATEGORIES ===");

  for (const [name, targetCategory] of Object.entries(categoryMapping)) {
    // 1. Update Component Catalog
    const resCatalog = await db
      .update(dbInternalsComponentCatalog)
      .set({ category: targetCategory })
      .where(ilike(dbInternalsComponentCatalog.name, name));

    // 2. Update Tower Components
    const resTowerComps = await db
      .update(dbInternalsTowerComponents)
      .set({ category: targetCategory })
      .where(ilike(dbInternalsTowerComponents.name, name));

    console.log(`Updated component "${name}" -> Category: "${targetCategory}"`);
  }

  console.log("=== COMPLETED CATEGORY UNIFICATION ===");
  process.exit(0);
}

main().catch((err) => {
  console.error("Migration error:", err);
  process.exit(1);
});
