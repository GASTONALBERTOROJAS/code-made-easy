import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { dbMasterSchedule03Entrega as dbMasterSchedule, dbProjectCbamCosts } from "../db/migrations/schema";
import { isNotNull, desc, and, eq } from "drizzle-orm";
import { calculateDomesticExportClassification } from "../lib/classification";
import {
  loadMtfPlateWeightsMap,
  resolveMtfPlateWeight,
} from "../server/steel-mtf-weights";

export const getMasterScheduleProjects = createServerFn({ method: "GET" }).handler(async () => {
  const [data, mtfMap] = await Promise.all([
    db
      .select({
        ms: dbMasterSchedule,
        cbam: dbProjectCbamCosts
      })
      .from(dbMasterSchedule)
      .leftJoin(dbProjectCbamCosts, eq(dbMasterSchedule.projectKey, dbProjectCbamCosts.projectKey))
      .where(
        and(
          isNotNull(dbMasterSchedule.projectName),
          eq(dbMasterSchedule.itemCode, "04_3_0") // STRICTLY ONLY EXWORKS
        )
      )
      .orderBy(desc(dbMasterSchedule.msIndex)), // Sort by msIndex descending to get latest first
    loadMtfPlateWeightsMap(),
  ]);

  // Deduplicate by projectName and aggregate factories
  const uniqueProjectsMap = new Map();
  for (const row of data) {
    if (!row.ms.projectName) continue;

    if (!uniqueProjectsMap.has(row.ms.projectName)) {
      uniqueProjectsMap.set(row.ms.projectName, {
        latestMsIndex: row.ms.msIndex,
        baseRow: row.ms,
        cbamRow: row.cbam,
        factories: new Map(), // Manufacturer -> count
        towers: new Map(), // Tower model -> count
        lockedItemCode: null
      });
    }

    const group = uniqueProjectsMap.get(row.ms.projectName);

    // Only count rows that belong to the latest snapshot (Version_ID / msIndex)
    if (group.latestMsIndex === row.ms.msIndex) {
      let validMfr = "Sin Asignar";
      if (row.ms.towerManufacturer && row.ms.towerManufacturer !== "Sin Asignar") {
        validMfr = `${row.ms.towerManufacturer}-${row.ms.towerManufacturerCountry || "XX"}`;
      }
      group.factories.set(validMfr, (group.factories.get(validMfr) || 0) + 1);
      
      const towerModel = row.ms.fullTower || "Generic";
      group.towers.set(towerModel, (group.towers.get(towerModel) || 0) + 1);
    }
  }

  const uniqueData = Array.from(uniqueProjectsMap.values());

  // Map to the frontend Project type format
  return uniqueData.map((group) => {
    const row = group.baseRow;
    const cbam = group.cbamRow;
    
    // Map the factories to the new supplier structure
    const factoryEntries: [string, number][] = Array.from(group.factories.entries());
    const supplier1: [string, number] = factoryEntries[0] || ["-", 0];
    const supplier2: [string, number] = factoryEntries[1] || ["-", 0];

    const calculatedWTG: number = Number(Array.from(group.factories.values()).reduce((sum: any, count: any) => Number(sum) + Number(count), 0));
    const aggregatedTowers: Array<{ model: string; count: number }> = Array.from(group.towers.entries()).map((entry: any) => ({ model: String(entry[0]), count: Number(entry[1]) }));
    const effectiveNumTowers = calculatedWTG > 0 ? calculatedWTG : (Number(row.wtgTotal) || 0);

    // Compute real net steel plates tonnage from MTF Drawings (fail-closed to 0 if missing; never invent 250t)
    let mtfSteelNetT = 0;
    if (aggregatedTowers.length > 0) {
      for (const t of aggregatedTowers) {
        const hit = resolveMtfPlateWeight(t.model, mtfMap);
        if (hit && hit.platesNetMt > 0) {
          mtfSteelNetT += hit.platesNetMt * t.count;
        }
      }
    } else if (row.fullTower && effectiveNumTowers > 0) {
      const hit = resolveMtfPlateWeight(row.fullTower, mtfMap);
      if (hit && hit.platesNetMt > 0) {
        mtfSteelNetT = hit.platesNetMt * effectiveNumTowers;
      }
    }
    const roundedSteelNetT = Math.round(mtfSteelNetT);

    return {
      id: row.projectKey || "UNK",
      name: row.projectName || "Unknown Project",
      customer: "Nordex",
      country: row.country || "Unknown",
      region: "Europe",
      destination: row.country || "Unknown",
      towerType: row.fullTower || "Generic", // Keeping for backwards compatibility
      towers: aggregatedTowers,
      numTowers: effectiveNumTowers,
      status: ((row.projectStatus?.toLowerCase().replace(/[-\s]+/g, '_') === "sig") ? "approved" : (row.projectStatus?.toLowerCase().replace(/[-\s]+/g, '_') as any)) || "cao",
      deliveryDate: "2026-12-01",
      contractAssignments: [] as any[],
      supplier1Name: supplier1[0] as string,
      supplier1Count: supplier1[1] as number,
      supplier2Name: supplier2[0] as string,
      supplier2Count: supplier2[1] as number,
      steelRequiredT: roundedSteelNetT,
      flangesRequiredT: effectiveNumTowers * 25,
      flangesRequiredSets: effectiveNumTowers,
      doorFramesRequiredSets: effectiveNumTowers,
      plateSpecs: { thickness: 40, weight: 12000, length: 15 },
      exworksSchedule: [{
        month: String(row.orderIntakeDate || row.acInstallationStart || "2026-06-01").slice(0, 7),
        tonnage: roundedSteelNetT
      }],
      spotRequired: false,
      volumeShortfall: false,
      shortfallTonnage: 0,
      offerId: row.offerId || null,
      projectId: row.projectId || null,
      msIndex: row.msIndex || null,
      orderIntakeDate: row.orderIntakeDate || null,
      installationStartDate: row.installationStartDate || null,
      acInstallationStart: row.acInstallationStart || null,
      instHybridTower: row.instHybridTower || null,
      substComplDate: row.substComplDate || null,
      milestone: row.milestone || null,
      itemCode: row.itemCode || null,
      towerManufacturerCountry: row.towerManufacturerCountry || null,
      towerManufacturerRegion: row.towerManufacturerRegion || null,
      spotStatus: row.spotStatus || null,
      steelCbamCost: cbam?.steelCbamCost != null ? Number(cbam.steelCbamCost) : null,
      conversionCbamCost: cbam?.conversionCbamCost != null ? Number(cbam.conversionCbamCost) : null,

      // ── Domestic / Export Classification ──────────────────────────────────
      // Calculated from Tower Factory Country vs Project Installation Country.
      // Supplier / flange origin does NOT affect this value.
      ...(() => {
        // Aggregate factory country: use the most common factory country for the project.
        // For multi-factory projects, tower manufacturer country is taken from the
        // first (primary) factory entry which is already resolved as row.towerManufacturerCountry.
        const cl = calculateDomesticExportClassification(
          row.country,
          row.towerManufacturerCountry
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
  }).sort((a, b) => {
    // Sort chronologically by Order Intake Date (which is mapped to exworksSchedule[0].month)
    const dateA = a.exworksSchedule[0]?.month || "9999-99";
    const dateB = b.exworksSchedule[0]?.month || "9999-99";
    return dateA.localeCompare(dateB);
  });
});

export const setProjectSpotStatus = createServerFn({ method: "POST" })
  .inputValidator((d: { projectKey: string; spotStatus: string | null }) => d)
  .handler(async ({ data }) => {
    await db.update(dbMasterSchedule)
      .set({ spotStatus: data.spotStatus })
      .where(eq(dbMasterSchedule.projectKey, data.projectKey));
    return { success: true };
  });

export const updateProjectCbamCost = createServerFn({ method: "POST" })
  .inputValidator((d: { projectKey: string; steelCbamCost?: number | null; conversionCbamCost?: number | null }) => d)
  .handler(async ({ data }) => {
    // Upsert the DB row for CBAM
    const existing = await db.select().from(dbProjectCbamCosts).where(eq(dbProjectCbamCosts.projectKey, data.projectKey));
    if (existing.length > 0) {
      await db.update(dbProjectCbamCosts)
        .set({ 
          ...(data.steelCbamCost !== undefined && { steelCbamCost: data.steelCbamCost }),
          ...(data.conversionCbamCost !== undefined && { conversionCbamCost: data.conversionCbamCost })
        })
        .where(eq(dbProjectCbamCosts.projectKey, data.projectKey));
    } else {
      await db.insert(dbProjectCbamCosts).values({
        projectKey: data.projectKey,
        steelCbamCost: data.steelCbamCost ?? null,
        conversionCbamCost: data.conversionCbamCost ?? null,
      });
    }
    return { success: true };
  });


export const getTowerManufacturers = createServerFn({ method: "GET" }).handler(async () => {
  // Master Catalog requested by Procurement (Decoupled from Master Schedule)
  const masterCatalog = [
    // Germany, Denmark & Poland
    { name: "SIAG Germany", country: "DE", region: "Europe" },
    { name: "KGW", country: "DE", region: "Europe" },
    { name: "WELCON", country: "DK", region: "Europe" },
    { name: "BALTIC OPERATOR", country: "PL", region: "Europe" },
    { name: "SMB", country: "DE", region: "Europe" },
    { name: "WINDAR Poland", country: "PL", region: "Europe" },
    
    // Spain & Portugal
    { name: "EIFFAGE", country: "ES", region: "Europe" },
    { name: "WINDAR AVILES", country: "ES", region: "Europe" },
    { name: "CSWIND Portugal ONSHORE", country: "PT", region: "Europe" },
    { name: "CSWIND Portugal OFFSHORE", country: "PT", region: "Europe" },
    { name: "HAIZEA TECNO ARANDA", country: "ES", region: "Europe" },
    { name: "HAIZEA BILBAO OFFSHORE", country: "ES", region: "Europe" },
    { name: "MARTIFER", country: "PT", region: "Europe" },
    { name: "GRI SPAIN", country: "ES", region: "Europe" },
    
    // Italy & Greece
    { name: "Pugliese", country: "IT", region: "Europe" },
    { name: "Emek", country: "GR", region: "Europe" },
    { name: "Siag Czech Republic", country: "CZ", region: "Europe" },
    
    // Turkey
    { name: "CSWind Turkey", country: "TR", region: "Turkey" },
    { name: "Cimtas Gemlik", country: "TR", region: "Turkey" },
    { name: "Cimtas Golcok", country: "TR", region: "Turkey" },
    { name: "Gesbey", country: "TR", region: "Turkey" },
    { name: "Ates Celik", country: "TR", region: "Turkey" },
    
    // APAC
    { name: "CSWind Vietnam", country: "VN", region: "Asia" },
    { name: "Kenertec", country: "ID", region: "Asia" },
    { name: "Dongkuk", country: "KR", region: "Asia" },
    
    // China
    { name: "CSWind China", country: "CN", region: "Asia" },
    { name: "TSP", country: "CN", region: "Asia" },
    { name: "ChengXi", country: "CN", region: "Asia" },
    { name: "Dajin", country: "CN", region: "Asia" },
    
    // North America
    { name: "GRI USA", country: "US", region: "US" },
    { name: "CSWIND USA", country: "US", region: "US" },
    { name: "Arcosa Tulsa", country: "US", region: "US" },
    { name: "Arcosa Newton", country: "US", region: "US" },
    { name: "Marmen", country: "CA", region: "Canada" },
    { name: "Windar Mexico", country: "MX", region: "LATAM" }
  ];

  return masterCatalog.map(m => ({
    id: `${m.name}-${m.country}`,
    ...m
  }));
});

