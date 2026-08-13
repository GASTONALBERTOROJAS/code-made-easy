import { db } from "../db";
import { 
  dbSteelAllocationRules, dbFlangesAllocationRules, 
  dbSteelContracts, dbFlangesContracts, dbInternalsContracts,
  dbSteelContractManufacturers
} from "../db/migrations/schema";
import { getMasterScheduleProjects } from "../functions/projects";

async function seed() {
  console.log("Seeding proper assignment for Wilfersdorf...");
  try {
    const projects = await getMasterScheduleProjects();
    const wilf = projects.find(p => p.projectName.includes("Wilfersdorf"));
    if (!wilf) {
      console.log("Project not found");
      process.exit(1);
    }
    
    const mName = [wilf.supplier1Name, wilf.supplier2Name].find(m => m && m !== "-");
    if (!mName) {
      console.log("No manufacturer on Wilfersdorf");
      process.exit(1);
    }
    console.log("Found manufacturer:", mName);

    // Also we need to make sure the contract ALLOWS this manufacturer.
    const steelContracts = await db.select().from(dbSteelContracts).limit(1);
    if (steelContracts.length > 0) {
      const cId = steelContracts[0].id;
      // Add manufacturer to contract
      await db.insert(dbSteelContractManufacturers).values({
        id: `st-m-${Date.now()}`,
        contractId: cId,
        manufacturerId: mName,
        region: "Europe",
        manufacturerName: mName,
        incoterm: "DAP",
        freightCost: 1500,
        moq: 1,
        routeType: "Land",
        transitTimeWeeks: 2
      });

      await db.insert(dbSteelAllocationRules).values({
        id: `w-st-${Date.now()}`,
        towerManufacturerId: mName,
        contractId: cId,
        priority: 1
      });
      console.log("Steel rule added");
    }

    console.log("Done");
  } catch (e) {
    console.error(e);
  }
  process.exit(0);
}
seed();
