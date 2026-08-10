import { getSteelDemandProjects } from "./src/functions/steel-contracts.js";
import { getFlangesDemandProjects } from "./src/functions/flanges-contracts.js";
import { getInternalsDemandProjects } from "./src/functions/internals-contracts.js";
import fs from "fs";

async function main() {
  try {
    const steelData = await (getSteelDemandProjects as any).__handler();
    const flangesData = await (getFlangesDemandProjects as any).__handler();
    const internalsData = await (getInternalsDemandProjects as any).__handler();

    const steelProjects = steelData.projects;
    const flangesProjects = flangesData.projects;
    const internalsProjects = Array.isArray(internalsData) ? internalsData : (internalsData as any).projects || [];

    const baseProjects = steelProjects.map((p: any) => ({
      ...p,
      name: p.name || "Unknown",
      model: p.model || p.towerType || "Generic",
      qty: p.numTowers || p.qty || 0,
      location: p.country,
      steelRequiredT: p.steelRequiredT,
      flangesRequiredSets: p.flangesRequiredSets,
      internalsRequiredSets: p.numTowers || p.qty || 0,
      steelAssignments: p.contractAssignments || [],
      flangesAssignments: [],
      internalsAssignments: []
    }));

    for (const bp of baseProjects) {
      const fp = flangesProjects.find((f: any) => f.name === bp.name);
      if (fp) bp.flangesAssignments = fp.contractAssignments || [];
      const ip = internalsProjects.find((i: any) => i.name === bp.name);
      if (ip) bp.internalsAssignments = ip.contractAssignments || [];
    }

    fs.writeFileSync("conversion_output.json", JSON.stringify(baseProjects, null, 2));
    console.log("Successfully wrote conversion_output.json");
  } catch(e:any) {
    console.error("Error executing logic:");
    console.error(e);
  }
  process.exit(0);
}
main();
