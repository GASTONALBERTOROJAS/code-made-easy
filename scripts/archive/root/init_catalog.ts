import { drizzle } from "drizzle-orm/node-postgres";
import pkg from 'pg';
const { Pool } = pkg;
import { dbInternalsTowerComponents, dbInternalsComponentCatalog } from "./src/db/migrations/schema.js";
import * as dotenv from "dotenv";
import crypto from "crypto";

dotenv.config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});
const db = drizzle(pool);

async function main() {
  console.log("Migrating unique components to Component Catalog...");

  const uniqueComponents = await db.select({
    name: dbInternalsTowerComponents.name,
    category: dbInternalsTowerComponents.category,
    defaultUnit: dbInternalsTowerComponents.unit,
  })
  .from(dbInternalsTowerComponents)
  .groupBy(dbInternalsTowerComponents.name, dbInternalsTowerComponents.category, dbInternalsTowerComponents.unit);

  const catalogData = new Map<string, any>();
  
  for (const c of uniqueComponents) {
      if (!catalogData.has(c.name)) {
          catalogData.set(c.name, {
              id: crypto.randomUUID(),
              name: c.name,
              category: c.category || "General",
              defaultUnit: c.defaultUnit || "Set"
          });
      }
  }

  const inserts = Array.from(catalogData.values());
  
  if (inserts.length > 0) {
      await db.insert(dbInternalsComponentCatalog)
        .values(inserts)
        .onConflictDoNothing({ target: dbInternalsComponentCatalog.name });
      console.log(`Successfully migrated ${inserts.length} unique components to the catalog.`);
  } else {
      console.log("No components found to migrate.");
  }

  process.exit(0);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
