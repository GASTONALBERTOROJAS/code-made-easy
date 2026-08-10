import { getConversionProjects } from "./src/functions/conversion.js";
import { getSteelDemandProjects } from "./src/functions/steel-contracts.js";
import { getFlangesDemandProjects } from "./src/functions/flanges-contracts.js";
import { getInternalsDemandProjects } from "./src/functions/internals-contracts.js";

async function main() {
  try {
    console.log("Testing Steel...");
    const steel = await getSteelDemandProjects();
    console.log("Steel OK, projects:", steel.projects?.length || 0);
  } catch(e:any) { console.error("Steel Error:", e.message) }

  try {
    console.log("Testing Flanges...");
    const flanges = await getFlangesDemandProjects();
    console.log("Flanges OK, projects:", flanges.projects?.length || 0);
  } catch(e:any) { console.error("Flanges Error:", e.message) }

  try {
    console.log("Testing Internals...");
    const internals = await getInternalsDemandProjects();
    console.log("Internals OK, projects:", Array.isArray(internals) ? internals.length : internals.projects?.length);
  } catch(e:any) { console.error("Internals Error:", e.message) }

  try {
    console.log("Testing Conversion...");
    const conversion = await getConversionProjects();
    console.log("Conversion OK, returning array of size:", conversion.length);
    if (conversion.length > 0 && conversion[0].name === "ERROR") {
      console.log("Conversion returned ERROR fallback:", conversion[0]);
    }
  } catch(e:any) { console.error("Conversion Error:", e.message) }

  process.exit(0);
}
main();
