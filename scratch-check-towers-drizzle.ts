import { db } from "./src/db";
import { dbMasterSchedule03Entrega as dbMasterSchedule } from "./src/db/migrations/schema";
import { sql } from "drizzle-orm";

async function main() {
  const result = await db.select({
    projectId: dbMasterSchedule.projectId,
    projectName: dbMasterSchedule.projectName,
    towerCount: sql`COUNT(DISTINCT ${dbMasterSchedule.fullTower})`,
    towers: sql`STRING_AGG(DISTINCT ${dbMasterSchedule.fullTower}, ', ')`
  })
  .from(dbMasterSchedule)
  .groupBy(dbMasterSchedule.projectId, dbMasterSchedule.projectName)
  .having(sql`COUNT(DISTINCT ${dbMasterSchedule.fullTower}) > 1`);

  console.log("Projects with multiple tower models:");
  console.log(JSON.stringify(result, null, 2));
}

main().catch(console.error);
