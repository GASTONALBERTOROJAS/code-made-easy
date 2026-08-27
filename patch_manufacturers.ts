import { db } from "./src/db";
import { dbMasterSchedule03Entrega } from "./src/db/migrations/schema";
import { eq, isNotNull } from "drizzle-orm";

async function run() {
  const records = await db
    .select({
      id: dbMasterSchedule03Entrega.msIndex,
      oldName: dbMasterSchedule03Entrega.towerManufacturer,
      country: dbMasterSchedule03Entrega.towerManufacturerCountry,
    })
    .from(dbMasterSchedule03Entrega)
    .where(isNotNull(dbMasterSchedule03Entrega.towerManufacturer));

  let updatedCount = 0;

  for (const record of records) {
    if (!record.oldName || record.oldName === "Sin Asignar" || record.oldName === "-") continue;
    
    const oldName = record.oldName.trim();
    const country = (record.country || "").trim().toUpperCase();
    let newName = oldName;

    // Direct simple renames
    if (oldName === "Welcon") newName = "WELCON";
    else if (oldName === "Baltic") newName = "BALTIC OPERATOR";
    else if (oldName === "Eiffage") newName = "EIFFAGE";
    else if (oldName === "Haizea Tec") newName = "HAIZEA TECNO ARANDA";
    else if (oldName === "Cimtas Ge") newName = "Cimtas Gemlik";
    else if (oldName === "Cimtas Go") newName = "Cimtas Golcok";
    else if (oldName === "GRI Calvino") newName = "GRI USA"; 
    else if (oldName === "KGW") newName = "KGW";
    else if (oldName === "SMB") newName = "SMB";
    else if (oldName === "Pugliese") newName = "Pugliese";
    else if (oldName === "Emek") newName = "Emek";
    else if (oldName === "Gesbey") newName = "Gesbey";
    else if (oldName === "Ates Celik") newName = "Ates Celik";
    else if (oldName === "Kenertec") newName = "Kenertec";
    else if (oldName === "TSP") newName = "TSP";
    else if (oldName === "Dajin") newName = "Dajin";
    else if (oldName === "Marmen") newName = "Marmen";

    // Country-dependent renames
    else if (oldName === "Siag") {
      if (country === "CZECH REPUBLIC" || country === "CZ") newName = "Siag Czech Republic";
      else newName = "SIAG Germany";
    }

    else if (oldName.startsWith("Windar")) { // "Windar", "Windar Ast", "Windar Lin"
      if (country === "POLAND" || country === "PL") newName = "WINDAR Poland";
      else if (country === "MEXICO" || country === "MX" || oldName === "Windar Lin") newName = "Windar Mexico";
      else newName = "WINDAR AVILES"; // Default to Aviles (Spain)
    }

    else if (oldName === "CS Wind") {
      if (country === "PORTUGAL" || country === "PT") newName = "CSWIND Portugal ONSHORE";
      else if (country === "TURKEY" || country === "TR") newName = "CSWind Turkey";
      else if (country === "VIETNAM" || country === "VN") newName = "CSWind Vietnam";
      else if (country === "CHINA" || country === "CN") newName = "CSWind China";
      else if (country === "USA" || country === "US" || country === "UNITED STATES") newName = "CSWIND USA";
    }

    if (newName !== oldName) {
      await db.update(dbMasterSchedule03Entrega)
        .set({ towerManufacturer: newName })
        .where(eq(dbMasterSchedule03Entrega.msIndex, record.id!));
      updatedCount++;
    }
  }

  console.log(`Updated ${updatedCount} records successfully!`);
  process.exit(0);
}

run().catch(e => { console.error(e); process.exit(1); });
