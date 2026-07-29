import { getMasterScheduleProjects } from "./src/functions/projects";

async function test() {
  const result = await getMasterScheduleProjects();
  console.log(result.slice(0, 2).map(r => ({
    name: r.name,
    supplier1Name: r.supplier1Name,
    supplier1Count: r.supplier1Count,
    supplier2Name: r.supplier2Name,
    supplier2Count: r.supplier2Count
  })));
}

test();
