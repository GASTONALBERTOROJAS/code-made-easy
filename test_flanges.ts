import { getFlangesDemandProjects } from "./src/functions/flanges-contracts.js";
import { getConversionProjects } from "./src/functions/conversion-projects.js";

async function main() {
  const result = await getFlangesDemandProjects();
  const yeka = result.projects.find(p => p.name === "YEKA-3_Ronesans_Osmancik");
  console.log("YEKA Flanges Assignments:", JSON.stringify(yeka?.contractAssignments, null, 2));
  
  const allProjects = await getConversionProjects();
  const yekaConv = allProjects.find(p => p.projectName === "YEKA-3_Ronesans_Osmancik");
  console.log("YEKA Conv Flanges:", JSON.stringify(yekaConv?.flangesAssignments, null, 2));
  
  process.exit(0);
}

main().catch(console.error);
