import { db } from "./src/db/index.js";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema.js";
import { eq } from "drizzle-orm";

async function main() {
  const yeka = await db.select().from(dbMasterSchedule03Entrega).where(eq(dbMasterSchedule03Entrega.projectName, "YEKA-3_Ronesans_Osmancik"));
  console.log("YEKA row:", JSON.stringify(yeka, null, 2));
  process.exit(0);
}
main().catch(console.error);
