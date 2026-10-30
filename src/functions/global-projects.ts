import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { dbMasterSchedule03Entrega as dbMasterSchedule } from "../db/migrations/schema";
import { isNotNull, eq, and } from "drizzle-orm";
import { calculateDomesticExportClassification } from "../lib/classification";

export const getGlobalProjects = createServerFn({ method: "GET" }).handler(async () => {
  const data = await db
    .select()
    .from(dbMasterSchedule)
    .where(
      and(
        isNotNull(dbMasterSchedule.projectName),
        eq(dbMasterSchedule.itemCode, "04_3_0")
      )
    );

  // Deduplicate by projectId / projectKey
  const uniqueProjectsMap = new Map();
  for (const row of data) {
    const key = row.projectKey || row.projectId;
    if (!key) continue;

    if (!uniqueProjectsMap.has(key)) {
      uniqueProjectsMap.set(key, {
        id: key,
        name: row.projectName || "Unknown Project",
        country: row.country || "-",
        wtgTotal: Number(row.wtgTotal) || 0,
        status: row.projectStatus || "Unknown",
        orderIntakeDate: row.orderIntakeDate || null,
        fullTower: row.fullTower || "-",
        towerModels: new Map<string, number>(),
        factories: new Map(), // Manufacturer -> count
        // Track the first valid tower manufacturer country for classification
        _towerManufacturerCountry: row.towerManufacturerCountry || null,
      });
    }
    
    const group = uniqueProjectsMap.get(key);
    
    // In global projects, we just count the occurrences of manufacturers across rows
    // Since rows might be duplicated across milestones, we should be careful.
    // Actually, to get true WTG count by supplier, it's safer to just take what we did in steel:
    // We can just rely on towerManufacturer if it exists.
    // For simplicity, let's just count occurrences of valid towerManufacturer per unique row (e.g. per msIndex or something).
    // The simplest approximation is to count it from Exworks if present, otherwise just count the first valid one.
    // Since this is a global view, let's just grab the manufacturer string. If we want exact breakdown, we need a unique msIndex approach.
    // Let's do a simple count per milestone for now, or just extract distinct manufacturers.
    const validMfr = row.towerManufacturer || "Sin Asignar";
    if (row.itemCode === "04_3_0") {
      if (validMfr !== "Sin Asignar") {
        group.factories.set(validMfr, (group.factories.get(validMfr) || 0) + 1);
      }
      if (row.fullTower) {
        group.towerModels.set(row.fullTower, (group.towerModels.get(row.fullTower) || 0) + 1);
      }
    }
  }

  return Array.from(uniqueProjectsMap.values()).map(group => {
    const factoryEntries: [string, number][] = Array.from(group.factories.entries());
    const supplier1: [string, number] = factoryEntries[0] || ["-", 0];
    const supplier2: [string, number] = factoryEntries[1] || ["-", 0];

    // Compute Domestic / Export Classification
    // Based ONLY on Tower Factory Country vs Project Installation Country.
    const cl = calculateDomesticExportClassification(
      group.country,
      group._towerManufacturerCountry
    );

    return {
      ...group,
      _towerManufacturerCountry: undefined, // strip internal helper field
      towerModels: Array.from(group.towerModels.entries()).map((entry: any) => ({ name: String(entry[0]), count: Number(entry[1]) })),
      supplier1Name: supplier1[0],
      supplier1Count: supplier1[1],
      supplier2Name: supplier2[0],
      supplier2Count: supplier2[1],
      // Classification fields
      towerFactoryCountry: cl.towerFactoryCountry,
      towerFactoryCountryISO2: cl.towerFactoryCountryISO2,
      projectInstallationCountry: cl.projectInstallationCountry,
      projectInstallationCountryISO2: cl.projectInstallationCountryISO2,
      marketType: cl.marketType,
      domesticExportClassification: cl.classification,
    };
  });
});

export const getGlobalProjectDetails = createServerFn({ method: "GET" })
  .inputValidator((d: string) => d)
  .handler(async ({ data: id }: { data: string }) => {
    // Fetch Exworks rows for this project
    const data = await db
      .select()
      .from(dbMasterSchedule)
      .where(
        and(
          eq(dbMasterSchedule.projectKey, id),
          eq(dbMasterSchedule.itemCode, "04_3_0")
        )
      );

    if (data.length === 0) {
      // Try by project_id if projectKey didn't match
      const fallbackData = await db
        .select()
        .from(dbMasterSchedule)
        .where(
          and(
            eq(dbMasterSchedule.projectId, id),
            eq(dbMasterSchedule.itemCode, "04_3_0")
          )
        );
        
      if (fallbackData.length === 0) return null;
      return mapProjectDetails(fallbackData);
    }

    return mapProjectDetails(data);
  });

function mapProjectDetails(rows: any[]) {
  // Base info is identical across milestones (usually)
  const baseRow = rows[0];

  return {
    id: baseRow.projectKey || baseRow.projectId,
    projectKey: baseRow.projectKey || "-",
    projectId: baseRow.projectId || "-",
    offerId: baseRow.offerId || "-",
    name: baseRow.projectName || "Unknown Project",
    country: baseRow.country || "-",
    wtgTotal: Number(baseRow.wtgTotal) || 0,
    status: baseRow.projectStatus || "Unknown",
    orderIntakeDate: baseRow.orderIntakeDate || null,
    fullTower: baseRow.fullTower || "-",
    
    // Aggregate tower models from all Exworks rows
    towerModels: Array.from(rows.reduce((acc, r) => {
      if (r.fullTower) {
        acc.set(r.fullTower, (acc.get(r.fullTower) || 0) + 1);
      }
      return acc;
    }, new Map<string, number>()).entries()).map((entry: any) => ({ name: String(entry[0]), count: Number(entry[1]) })),

    towerManufacturer: baseRow.towerManufacturer || "-",
    towerManufacturerCountry: baseRow.towerManufacturerCountry || "-",
    
    // Dates
    acInstallationStart: baseRow.acInstallationStart || null,
    instHybridTower: baseRow.instHybridTower || null,
    installationStartDate: baseRow.installationStartDate || null,
    substComplDate: baseRow.substComplDate || null,

    // Milestones breakdown
    milestones: rows.map(r => ({
      itemCode: r.itemCode,
      milestoneName: r.milestone || "Other", // Using the updated schema column
      msIndex: r.msIndex,
    })),

    // ── Domestic / Export Classification ────────────────────────────────────
    // Based ONLY on Tower Factory Country vs Project Installation Country.
    // Flange supplier country does NOT affect this value.
    ...(() => {
      const cl = calculateDomesticExportClassification(
        baseRow.country,
        baseRow.towerManufacturerCountry
      );
      return {
        towerFactoryCountry: cl.towerFactoryCountry,
        towerFactoryCountryISO2: cl.towerFactoryCountryISO2,
        projectInstallationCountry: cl.projectInstallationCountry,
        projectInstallationCountryISO2: cl.projectInstallationCountryISO2,
        marketType: cl.marketType,
        domesticExportClassification: cl.classification,
      };
    })(),
  };
}
