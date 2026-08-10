import { db } from "./src/db/index.js";
import * as schema from "./src/db/migrations/schema.js";

async function main() {
  const tables = [
    "dbConversionManufacturers",
    "dbConversionRfqs"
  ];
  
  for (const key of tables) {
    if (key in schema) {
      try {
        // @ts-ignore
        await db.select().from(schema[key]).limit(1);
        console.log(`✅ ${key} is OK.`);
      } catch (e: any) {
        console.log(`❌ ${key} FAILED: ${e.cause?.message || e.message}`);
      }
    }
  }
  process.exit(0);
}

main();
