import { getInternalsDemandProjects } from "./src/functions/internals-contracts";

async function run() {
  const projects = await getInternalsDemandProjects();
  const proj = projects.find(p => p.name === "Görzig Ost (by Trianel)");
  console.log(JSON.stringify(proj, null, 2));
}
run();
