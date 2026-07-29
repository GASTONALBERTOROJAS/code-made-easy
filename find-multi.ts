import { db } from "./src/db";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema";
import { isNotNull, desc, and, eq } from "drizzle-orm";

async function run() {
  const data = await db
    .select({
      projectName: dbMasterSchedule03Entrega.projectName,
      fullTower: dbMasterSchedule03Entrega.fullTower,
      msIndex: dbMasterSchedule03Entrega.msIndex,
      itemCode: dbMasterSchedule03Entrega.itemCode
    })
    .from(dbMasterSchedule03Entrega)
    .where(isNotNull(dbMasterSchedule03Entrega.projectName))
    .orderBy(desc(dbMasterSchedule03Entrega.msIndex));

  const uniqueProjectsMap = new Map();
  for (const row of data) {
    if (!row.projectName) continue;
    if (row.itemCode !== "04_3_0") continue;

    if (!uniqueProjectsMap.has(row.projectName)) {
      uniqueProjectsMap.set(row.projectName, {
        latestMsIndex: row.msIndex,
        towers: new Set()
      });
    }
    const group = uniqueProjectsMap.get(row.projectName);
    if (group.latestMsIndex === row.msIndex) {
      group.towers.add(row.fullTower || "Generic");
    }
  }

  const multiTowerProjects = Array.from(uniqueProjectsMap.entries())
    .filter(([_, group]) => group.towers.size > 1)
    .map(([name, group]) => ({ name, towers: Array.from(group.towers) }));

  console.log("Projects with multiple tower models:", JSON.stringify(multiTowerProjects.slice(0, 10), null, 2));
}

run();
