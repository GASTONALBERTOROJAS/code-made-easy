import { db } from "./src/db";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema";
import { eq, desc } from "drizzle-orm";

async function run() {
  const data = await db.select({ msIndex: dbMasterSchedule03Entrega.msIndex, fullTower: dbMasterSchedule03Entrega.fullTower, itemCode: dbMasterSchedule03Entrega.itemCode }).from(dbMasterSchedule03Entrega).where(eq(dbMasterSchedule03Entrega.projectName, "Görzig Ost (by Trianel)")).orderBy(desc(dbMasterSchedule03Entrega.msIndex));
  console.log(JSON.stringify(data, null, 2));
}

run();
