import { db } from "./src/db/index";
import { sql } from "drizzle-orm";

async function run() {
  try {
    await db.execute(sql`ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN "door_frames_required_sets" bigint DEFAULT 0;`);
    console.log("Added door_frames_required_sets column");
  } catch (e: any) {
    console.log("Error adding door_frames_required_sets column (might already exist):", e.message);
  }

  try {
    await db.execute(sql`ALTER TABLE "03_entrega"."db_conversion_projects" ADD COLUMN "door_frames_status" text DEFAULT 'pending';`);
    console.log("Added door_frames_status column");
  } catch (e: any) {
    console.log("Error adding door_frames_status column (might already exist):", e.message);
  }

  try {
    // Backfill data: set door frames required equal to flanges required, and status equal to pending
    await db.execute(sql`UPDATE "03_entrega"."db_conversion_projects" SET "door_frames_required_sets" = "flanges_required_sets", "door_frames_status" = 'pending' WHERE "door_frames_required_sets" = 0 OR "door_frames_required_sets" IS NULL;`);
    console.log("Backfilled door frames required sets and status");
  } catch (e: any) {
    console.log("Error backfilling:", e.message);
  }
}
run();
