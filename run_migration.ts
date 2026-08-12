import { db } from "./src/db/index";
import { sql } from "drizzle-orm";

async function run() {
  console.log("Running migration...");
  try {
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_manufacturers" ADD COLUMN IF NOT EXISTS "notes" text;
    `);
    
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_conversion_manufacturers" DROP COLUMN IF EXISTS "email";
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_conversion_manufacturer_contacts" (
        "id" text PRIMARY KEY NOT NULL,
        "manufacturer_id" text,
        "name" text,
        "country" text,
        "phone" text,
        "email" text,
        "role" text
      );
    `);

    await db.execute(sql`
      DO $$ BEGIN
        ALTER TABLE "03_entrega"."db_conversion_manufacturer_contacts" 
        ADD CONSTRAINT "db_conversion_manufacturer_contacts_manufacturer_id_db_conversion_manufacturers_id_fk" 
        FOREIGN KEY ("manufacturer_id") REFERENCES "03_entrega"."db_conversion_manufacturers"("id") ON DELETE CASCADE;
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    console.log("Migration successful!");
  } catch (err) {
    console.error("Migration failed:", err);
  }
  process.exit(0);
}

run();
