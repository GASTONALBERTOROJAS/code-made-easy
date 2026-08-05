import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { dbMasterSchedule03Entrega as dbMasterSchedule } from "../db/migrations/schema";
import { isNotNull, desc, and, eq } from "drizzle-orm";
import { REGIONS, COUNTRY_NAMES } from "../lib/mock-data/internals-data";

export const getMasterScheduleProjects = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select()
    .from(dbMasterSchedule)
    .where(
      and(
        isNotNull(dbMasterSchedule.projectName),
        eq(dbMasterSchedule.itemCode, "04_3_0") // STRICTLY ONLY EXWORKS
      )
    )
    .orderBy(desc(dbMasterSchedule.msIndex)); // Sort by msIndex descending to get latest first

  // Deduplicate by projectName and aggregate factories
  const uniqueProjectsMap = new Map();
  for (const row of data) {
    if (!row.projectName) continue;

    if (!uniqueProjectsMap.has(row.projectName)) {
      uniqueProjectsMap.set(row.projectName, {
        latestMsIndex: row.msIndex,
        baseRow: row,
        factories: new Map(), // Manufacturer -> count
        towers: new Map(), // Tower model -> count
        lockedItemCode: null
      });
    }

    const group = uniqueProjectsMap.get(row.projectName);

    // Only count rows that belong to the latest snapshot (Version_ID / msIndex)
    if (group.latestMsIndex === row.msIndex) {
      let validMfr = "Sin Asignar";
      if (row.towerManufacturer && row.towerManufacturer !== "Sin Asignar") {
        validMfr = `${row.towerManufacturer}-${row.towerManufacturerCountry || "XX"}`;
      }
      group.factories.set(validMfr, (group.factories.get(validMfr) || 0) + 1);
      
      const towerModel = row.fullTower || "Generic";
      group.towers.set(towerModel, (group.towers.get(towerModel) || 0) + 1);
    }
  }

  const uniqueData = Array.from(uniqueProjectsMap.values());

  // Map to the frontend Project type format
  return uniqueData.map((group) => {
    const row = group.baseRow;
    
    // Map the factories to the new supplier structure
    const factoryEntries = Array.from(group.factories.entries());
    const supplier1 = factoryEntries[0] || ["-", 0];
    const supplier2 = factoryEntries[1] || ["-", 0];

    const calculatedWTG = Array.from(group.factories.values()).reduce((sum, count) => sum + count, 0);
    const aggregatedTowers = Array.from(group.towers.entries()).map(([model, count]) => ({ model, count }));

    return {
      id: row.projectKey || "UNK",
      name: row.projectName || "Unknown Project",
      customer: "Nordex",
      country: row.country || "Unknown",
      region: "Europe",
      destination: row.country || "Unknown",
      towerType: row.fullTower || "Generic", // Keeping for backwards compatibility
      towers: aggregatedTowers,
      numTowers: calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0),
      status: ((row.projectStatus?.toLowerCase() === "sig") ? "approved" : (row.projectStatus?.toLowerCase() as any)) || "cao",
      deliveryDate: "2026-12-01",
      contractAssignments: [],
      supplier1Name: supplier1[0] as string,
      supplier1Count: supplier1[1] as number,
      supplier2Name: supplier2[0] as string,
      supplier2Count: supplier2[1] as number,
      steelRequiredT: (calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0)) * 250,
      flangesRequiredT: (calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0)) * 25,
      flangesRequiredSets: (calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0)),
      plateSpecs: { thickness: 40, weight: 12000, length: 15 },
      exworksSchedule: [{
        month: String(row.orderIntakeDate || row.acInstallationStart || "2026-06-01").slice(0, 7),
        tonnage: (calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0)) * 250
      }],
      spotRequired: false,
      volumeShortfall: false,
      shortfallTonnage: 0,
    };
  }).sort((a, b) => {
    // Sort chronologically by Order Intake Date (which is mapped to exworksSchedule[0].month)
    const dateA = a.exworksSchedule[0]?.month || "9999-99";
    const dateB = b.exworksSchedule[0]?.month || "9999-99";
    return dateA.localeCompare(dateB);
  });
});

export const getTowerManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select({
      name: dbMasterSchedule.towerManufacturer,
      country: dbMasterSchedule.towerManufacturerCountry,
      region: dbMasterSchedule.towerManufacturerRegion,
    })
    .from(dbMasterSchedule)
    .where(isNotNull(dbMasterSchedule.towerManufacturer));

  const unique = new Map<string, { id: string, name: string, country: string, region: string }>();
  
  for (const row of data) {
    if (!row.name || row.name === "Sin Asignar") continue;
    
    // Sanitize country and region to avoid "-" or "xx" values showing up in the UI
    const isInvalid = (val: string | null) => !val || val.trim() === "" || val.trim() === "-" || val.toLowerCase() === "xx" || val.toLowerCase() === "null";
    
    const country = isInvalid(row.country) ? "XX" : row.country!.trim();
    
    // Reverse lookup ISO code from country name, e.g., "Germany" -> "DE"
    // Also try checking if the string itself is an ISO code already.
    const isoCode = Object.entries(COUNTRY_NAMES).find(
      ([code, name]) => name.toLowerCase() === country.toLowerCase() || code.toLowerCase() === country.toLowerCase()
    )?.[0];

    let inferredRegion = "Global";
    if (isoCode) {
      const foundRegion = Object.entries(REGIONS).find(([reg, countries]) => countries.includes(isoCode));
      if (foundRegion) {
        inferredRegion = foundRegion[0];
      }
    }

    const region = isInvalid(row.region) ? inferredRegion : row.region!.trim();

    const key = `${row.name}-${country}`;
    if (!unique.has(key)) {
      unique.set(key, {
        id: key,
        name: row.name,
        country: country,
        region: region
      });
    }
  }

  return Array.from(unique.values());
});
