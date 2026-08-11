import { db } from "./src/db/index.js";
import { dbConversionProjectAssignments } from "./src/db/migrations/schema.js";
import { eq } from "drizzle-orm";

async function main() {
  const pId = "conv-yeka-3_ronesans_osmancik";
  const a = await db.select().from(dbConversionProjectAssignments).where(eq(dbConversionProjectAssignments.conversionProjectId, pId));
  console.log("Assignments for YEKA:", a);
  process.exit(0);
}
main().catch(console.error);
