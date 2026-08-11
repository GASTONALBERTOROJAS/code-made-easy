import { db } from "./src/db";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema";

async function check() {
  const data = await db.select().from(dbMasterSchedule03Entrega);
  
  const projects = new Map<string, Set<string>>();
  
  for (const row of data) {
    if (!row.projectName) continue;
    if (!projects.has(row.projectName)) {
      projects.set(row.projectName, new Set());
    }
    if (row.fullTower) {
      projects.get(row.projectName)!.add(row.fullTower);
    }
  }
  
  let hybridCount = 0;
  for (const [name, towers] of projects.entries()) {
    if (towers.size > 1) {
      hybridCount++;
      console.log(`- Project: ${name}`);
      console.log(`  Models: ${Array.from(towers).join(" | ")}`);
    }
  }
  console.log(`\nFound ${hybridCount} hybrid projects in the original Master Schedule.`);
}

check();
