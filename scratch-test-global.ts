import { getGlobalProjects, getGlobalProjectDetails } from "./src/functions/global-projects";

async function test() {
  try {
    const list = await getGlobalProjects();
    console.log("List success! Found:", list.length);

    if (list.length > 0) {
      const details = await getGlobalProjectDetails({ data: list[0].id });
      console.log("Details success!", details?.name, "Milestones:", details?.milestones?.length);
    }
  } catch (err) {
    console.error("Error:", err);
  }
}

test();
