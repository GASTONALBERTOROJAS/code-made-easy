import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbConversionProjects, dbConversionProjectAssignments, dbMasterSchedule03Entrega, dbInternalsTowers, dbInternalsTowerComponents, dbConversionGsmRules, dbProjectTowerProductionSchedules } from "@/db/migrations/schema";
import { eq, sql } from "drizzle-orm";
import { getMasterScheduleProjects } from "./projects";
import { getSteelDemandProjects, getSteelContracts } from "./steel-contracts";
import { getFlangesDemandProjects, getFlangesContracts } from "./flanges-contracts";
import { getInternalsDemandProjects, getInternalsContracts } from "./internals-contracts";
import { lookupTcoRecord } from "./tco";
import { normalizeCountryName } from "./conversion-rules";
import { getInternalsComponentDestination } from "@/lib/types";
import { computeProjectUrgency } from "@/lib/conversion-urgency";
import { resolveTowerDrawingsByModelNames } from "@/server/tower-drawings";
import { loadMtfPlateWeightsMap, resolveMtfPlateWeight } from "@/server/steel-mtf-weights";
import {
  buildDrawingSnapshotFromMap,
  extractModelNamesFromRfqModelString,
  formatDrawingSnapshotSummary,
} from "@/lib/rfq-snapshots";

// In-flight mutex and cooldown to prevent parallel race conditions and DB thrashing
let activeSyncPromise: Promise<{ success: boolean; error?: any }> | null = null;
let lastSyncTimestamp = 0;
const SYNC_COOLDOWN_MS = 30_000; // 30 seconds cooldown between background full syncs

// 1. Function to safely run synchronization
async function syncConversionData() {
  const now = Date.now();
  if (now - lastSyncTimestamp < SYNC_COOLDOWN_MS) {
    return { success: true };
  }
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    console.log("Starting conversion data sync...");
    try {
      // We execute them in parallel but if one completely crashes the Node process we might have an issue.
      // Instead we'll wrap each in its own try/catch block just in case (though getSteelDemandProjects has its own now, it's safer).
      
      let steelData: any = { projects: [] };
      let flangesData: any = { projects: [] };
      let internalsData: any = [];

      try { steelData = await getSteelDemandProjects(); } catch (e) { console.error("Steel sync error:", e); }
      try { flangesData = await getFlangesDemandProjects(); } catch (e) { console.error("Flanges sync error:", e); }
      try { internalsData = await getInternalsDemandProjects(); } catch (e) { console.error("Internals sync error:", e); }

      const steelProjects = Array.isArray(steelData) ? steelData : (steelData?.projects || []);
      const flangesProjects = Array.isArray(flangesData) ? flangesData : (flangesData?.projects || []);
      const internalsProjects = Array.isArray(internalsData) ? internalsData : (internalsData?.projects || []);

      // Create a base list of projects using steelProjects as reference (since they all come from Master Schedule)
      const baseProjects = steelProjects.map((p: any) => ({
        ...p,
        name: p.name || "Unknown",
        model: p.towers && p.towers.length > 0 
          ? p.towers.map((t: any) => `${t.model} (${t.count})`).join(" | ") 
          : (p.model || p.towerType || "Generic"),
        qty: p.numTowers || p.qty || 0,
        location: p.country,
        steelRequiredT: p.steelRequiredT,
        flangesRequiredSets: p.flangesRequiredSets,
        internalsRequiredSets: p.numTowers || p.qty || 0,
        steelAssignments: p.contractAssignments || [],
        flangesAssignments: [],
        internalsAssignments: []
      }));

      // Map flanges and internals assignments
      for (const bp of baseProjects) {
        const fp = flangesProjects.find((f: any) => f.name === bp.name);
        if (fp) bp.flangesAssignments = fp.contractAssignments || [];
        
        const ip = internalsProjects.find((i: any) => i.name === bp.name);
        if (ip) bp.internalsAssignments = ip.contractAssignments || [];
      }

      // Deduplicate baseProjects by project name/id to avoid duplicate rows for the same project
      const uniqueProjectsMap = new Map<string, typeof baseProjects[0]>();
      for (const p of baseProjects) {
        const pId = `conv-${p.name.replace(/\s+/g, '-').toLowerCase()}`;
        if (!uniqueProjectsMap.has(pId)) {
          uniqueProjectsMap.set(pId, p);
        }
      }
      const uniqueProjects = Array.from(uniqueProjectsMap.values());

      // Fetch GSM rules to assign GSM if new project
      let countryToGsmMap = new Map<string, string>();
      try {
        const gsmRules = await db.select().from(dbConversionGsmRules);
        for (const r of gsmRules) {
          countryToGsmMap.set(r.country.trim().toLowerCase(), r.gsmName);
        }
      } catch (e) {
        console.error("Error fetching GSM rules during sync:", e);
      }

      // Upsert to Database
      for (const project of uniqueProjects) {
        const projectId = `conv-${project.name.replace(/\s+/g, '-').toLowerCase()}`;
        
        // Determine overall status based on assignments (Simple logic for now)
        const isSteelCovered = project.steelAssignments.length > 0 && project.steelAssignments.reduce((acc: number, a: any) => acc + (a.tonnageAssigned || 0), 0) >= (project.steelRequiredT * 0.95);
        const isFlangesCovered = project.flangesAssignments.length > 0 && project.flangesAssignments.reduce((acc: number, a: any) => acc + (a.setsAssigned || 0), 0) >= (project.flangesRequiredSets * 0.95);
        const isInternalsCovered = project.internalsAssignments.length > 0 && project.internalsAssignments.reduce((acc: number, a: any) => acc + (a.setsAssigned || 0), 0) >= (project.internalsRequiredSets * 0.95);

        await db.insert(dbConversionProjects).values({
          id: projectId,
          projectName: project.name,
          towerModel: project.model,
          location: normalizeCountryName(project.location),
          qtyTowers: project.qty,
          steelRequiredT: project.steelRequiredT,
          flangesRequiredSets: project.flangesRequiredSets,
          internalsRequiredSets: project.internalsRequiredSets,
          steelStatus: isSteelCovered ? "Cubierto" : (project.steelAssignments.length > 0 ? "En progreso" : "Sin asignar"),
          flangesStatus: isFlangesCovered ? "Cubierto" : (project.flangesAssignments.length > 0 ? "En progreso" : "Sin asignar"),
          internalsStatus: isInternalsCovered ? "Cubierto" : (project.internalsAssignments.length > 0 ? "En progreso" : "Sin asignar"),
          assignedGsm: countryToGsmMap.get(normalizeCountryName(project.location).toLowerCase()) || null,
          gsmManualOverride: false,
        }).onConflictDoUpdate({
          target: dbConversionProjects.id,
          set: {
            projectName: project.name,
            towerModel: project.model,
            location: normalizeCountryName(project.location),
            qtyTowers: project.qty,
            steelRequiredT: project.steelRequiredT,
            flangesRequiredSets: project.flangesRequiredSets,
            internalsRequiredSets: project.internalsRequiredSets,
            steelStatus: isSteelCovered ? "Cubierto" : (project.steelAssignments.length > 0 ? "En progreso" : "Sin asignar"),
            flangesStatus: isFlangesCovered ? "Cubierto" : (project.flangesAssignments.length > 0 ? "En progreso" : "Sin asignar"),
            internalsStatus: isInternalsCovered ? "Cubierto" : (project.internalsAssignments.length > 0 ? "En progreso" : "Sin asignar"),
            lastSyncAt: new Date().toISOString(),
          }
        });

        // Clear existing assignments for this project EXCEPT towers (which are manually assigned)
        await db.delete(dbConversionProjectAssignments).where(
          sql`${dbConversionProjectAssignments.conversionProjectId} = ${projectId} AND ${dbConversionProjectAssignments.moduleType} != 'towers'`
        );

        // Insert new assignments
        const allAssignments: any[] = [];
        
        project.steelAssignments.forEach((a: any, index: number) => {
          allAssignments.push({
            id: `${projectId}-s-${index}`,
            conversionProjectId: projectId,
            moduleType: "steel",
            supplierName: a.contractName ? a.contractName.split('-')[0] : "Desconocido",
            contractId: a.contractId,
            assignedQty: a.tonnageAssigned || 0
          });
        });

        project.flangesAssignments.forEach((a: any, index: number) => {
          allAssignments.push({
            id: `${projectId}-f-${index}`,
            conversionProjectId: projectId,
            moduleType: "flanges",
            supplierName: a.contractName ? a.contractName.split('-')[0] : "Desconocido",
            contractId: a.contractId,
            assignedQty: a.setsAssigned || 0
          });
        });

        project.internalsAssignments.forEach((a: any, index: number) => {
          allAssignments.push({
            id: `${projectId}-i-${index}`,
            conversionProjectId: projectId,
            moduleType: "internals",
            supplierName: a.contractName ? a.contractName.split('-')[0] : "Desconocido",
            contractId: a.contractId,
            assignedQty: a.setsAssigned || 0
          });
        });

        if (allAssignments.length > 0) {
          await db.insert(dbConversionProjectAssignments).values(allAssignments).onConflictDoUpdate({
            target: dbConversionProjectAssignments.id,
            set: {
              supplierName: sql`excluded.supplier_name`,
              contractId: sql`excluded.contract_id`,
              assignedQty: sql`excluded.assigned_qty`,
              moduleType: sql`excluded.module_type`,
            }
          });
        }
      }
      
      console.log("Conversion data sync completed successfully.");
      lastSyncTimestamp = Date.now();
      return { success: true };
    } catch (err) {
      console.error("Critical error during sync:", err);
      return { success: false, error: err };
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

// 2. Fetcher Function that returns data immediately from DB (ultra fast)
export const getConversionProjects = createServerFn({ method: "GET" }).handler(async () => {
  try {
    // 1. Triggers the sync automatically when visited with safe error handling
    try {
      await syncConversionData();
    } catch (syncErr) {
      console.error("Non-fatal sync error in getConversionProjects:", syncErr);
    }

    // 2. Load fast from DB
    const projects = await db.select().from(dbConversionProjects);
    const assignments = await db.select().from(dbConversionProjectAssignments);
    const msProjects = await db.select().from(dbMasterSchedule03Entrega);
    const capaSchedules = await db.select().from(dbProjectTowerProductionSchedules);
    
    // Fetch towers catalog directly from DB to avoid static mocks
    const dbTowers = await db.select().from(dbInternalsTowers);
    const dbComponents = await db.select().from(dbInternalsTowerComponents);
    const towersCatalog = dbTowers.map(t => ({
      model: t.model,
      // Only keep components intended for Tower Manufacturer (factory scope), excluding Direct to Site
      components: dbComponents.filter(c => c.towerId === t.id && getInternalsComponentDestination(c.name) === "Tower Manufacturer").map(c => ({
        name: c.name,
        category: c.category || "",
        qty: c.qty || 0
      }))
    }));
    
    // Use the fully mapped function to ensure all nested properties (plateConditions, etc) are present
    const isContractActive = (status?: string | null): boolean => {
      const s = (status || "active").trim().toLowerCase();
      return s !== "eliminado" && s !== "deleted";
    };
    const steelContracts = (await getSteelContracts()).filter((c: any) => isContractActive(c.status));
    const flangesContracts = (await getFlangesContracts()).filter((c: any) => isContractActive(c.status));
    const actualFlangesContracts = flangesContracts.filter((c: any) => c.componentType !== 'door_frames' && c.componentType !== 'doorframes');
    const doorframesContracts = flangesContracts.filter((c: any) => c.componentType === 'door_frames' || c.componentType === 'doorframes');
    const internalsContracts = (await getInternalsContracts()).filter((c: any) => isContractActive(c.status));

    // Batch-resolve official Engineering Drawing Numbers for all project tower models in one query
    const allProjectModelNames = Array.from(
      new Set([
        ...projects.flatMap((p) => extractModelNamesFromRfqModelString(p.towerModel)),
        ...msProjects
          .map((ms) => ms.fullTower?.trim() || "")
          .filter((name) => name.length > 0),
      ])
    );
    const projectDrawingsMap = await resolveTowerDrawingsByModelNames(allProjectModelNames).catch(
      () => ({})
    );
    const mtfWeightsMap = await loadMtfPlateWeightsMap().catch(() => new Map());

    // Group assignments by project
    const result = projects.map(p => {
      const pAssignments = assignments.filter(a => a.conversionProjectId === p.id);
      const msData = msProjects.find(ms => ms.projectName === p.projectName);

      // Aggregate individual tower models and quantities from Master Schedule
      const msRows = msProjects.filter(ms => ms.projectName === p.projectName && (ms.itemCode === "04_3_0" || !ms.itemCode));
      const towersMap = new Map<string, number>();
      for (const row of msRows) {
        if (row.fullTower) {
          const count = Number(row.wtgTotal) || 1;
          towersMap.set(row.fullTower, (towersMap.get(row.fullTower) || 0) + count);
        }
      }
      if (towersMap.size === 0) {
        const anyRows = msProjects.filter(ms => ms.projectName === p.projectName);
        for (const row of anyRows) {
          if (row.fullTower) {
            const count = Number(row.wtgTotal) || 1;
            towersMap.set(row.fullTower, (towersMap.get(row.fullTower) || 0) + count);
          }
        }
      }
      let resolvedTowers = Array.from(towersMap.entries()).map(([model, count]) => {
        const normModel = model.trim().toLowerCase();
        const catMatch = towersCatalog.find(cat => {
          const normCat = (cat.model || "").trim().toLowerCase();
          return normCat === normModel || normModel.includes(normCat) || normCat.includes(normModel);
        });
        const mtfHit = resolveMtfPlateWeight(model, mtfWeightsMap);
        return {
          model,
          count,
          netSteelPerTowerMt: mtfHit && mtfHit.platesNetMt > 0 ? Number(mtfHit.platesNetMt.toFixed(2)) : 0,
          hasMtfSteelWeight: Boolean(mtfHit && mtfHit.platesNetMt > 0),
          components: catMatch?.components || []
        };
      });
      if (resolvedTowers.length === 0) {
        const fallbackModel = p.towerModel || "Generic";
        const mtfHit = resolveMtfPlateWeight(fallbackModel, mtfWeightsMap);
        resolvedTowers = [{
          model: fallbackModel,
          count: p.qtyTowers || 1,
          netSteelPerTowerMt: mtfHit && mtfHit.platesNetMt > 0 ? Number(mtfHit.platesNetMt.toFixed(2)) : 0,
          hasMtfSteelWeight: Boolean(mtfHit && mtfHit.platesNetMt > 0),
          components: []
        }];
      }

      const liveMtfSteelRequiredT = Math.round(
        resolvedTowers.reduce((sum, t) => sum + (t.netSteelPerTowerMt || 0) * (t.count || 0), 0)
      );

      const towerBOM = msData?.fullTower ? towersCatalog.find(t => {
        const normCat = (t.model || "").trim().toLowerCase();
        const normMs = (msData.fullTower || "").trim().toLowerCase();
        return normCat === normMs || normMs.includes(normCat) || normCat.includes(normMs);
      })?.components || [] : [];
      
      // Capa Planning schedules, PSP and First EXW calculation
      const cleanProjName = (p.projectName || "").trim().toLowerCase();
      const matchedCapa = capaSchedules.filter(cs => {
        const csName = (cs.projectName || "").trim().toLowerCase();
        if (csName && (csName === cleanProjName || cleanProjName.includes(csName) || csName.includes(cleanProjName))) return true;
        if (msData) {
          if (cs.projectId && (cs.projectId === msData.projectId || cs.projectId === msData.projectKey)) return true;
          if (cs.projectKey && (cs.projectKey === msData.projectKey || cs.projectKey === msData.projectId)) return true;
          if (cs.pspElement && (cs.pspElement === msData.projectId || cs.pspElement === msData.projectKey)) return true;
        }
        return false;
      });

      const pspElement = matchedCapa.find(c => c.pspElement)?.pspElement || msData?.projectId || msData?.projectKey || null;

      const dates = matchedCapa
        .map(c => c.firstExwDate)
        .filter((d): d is string => Boolean(d && typeof d === 'string' && d.trim() !== ''));
      dates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
      const firstExwDate = dates[0] || null;

      const isCapaAwarded = matchedCapa.some(c => c.isAwarded);
      const isCapaActive = matchedCapa.length > 0 ? matchedCapa.some(c => c.isActive) : true;
      const capaOrdered = matchedCapa.map(c => c.ordered).filter(Boolean).join(", ") || null;
      const capaAwards = matchedCapa.map(c => c.awards).filter(Boolean).join(", ") || null;
      const capaStatus = isCapaAwarded ? "awarded" : "active";

      const urgency = computeProjectUrgency({
        firstExwDate,
        isAwarded: isCapaAwarded,
        capaStatus,
      });
      const weeksToFirstExw = urgency.weeksToFirstExw;

      const projectModelNames =
        resolvedTowers.length > 0
          ? resolvedTowers.map((t) => t.model)
          : extractModelNamesFromRfqModelString(p.towerModel);
      const drawingSnapshot = buildDrawingSnapshotFromMap(projectModelNames, projectDrawingsMap);
      const drawingSummary = formatDrawingSnapshotSummary(drawingSnapshot);

      return {
        ...p,
        steelRequiredT: liveMtfSteelRequiredT,
        drawingSnapshot,
        drawingSummary,
        isAwarded: isCapaAwarded,
        isActive: !isCapaAwarded,
        capaStatus,
        capaOrdered,
        capaAwards,
        masterScheduleData: msData || null,
        towers: resolvedTowers,
        towerBOM,
        towerAssignments: pAssignments.filter(a => a.moduleType === 'towers').map(a => ({
          ...a,
          contractDetails: null
        })),
        steelAssignments: pAssignments.filter(a => a.moduleType === 'steel' && steelContracts.some(c => c.id === a.contractId)).map(a => {
          const cDetails = steelContracts.find(c => c.id === a.contractId) || null;
          // Find the specific manufacturer logistics
          let specificLogistics = null;
          if (cDetails && msData && msData.towerManufacturer) {
            specificLogistics = cDetails.allowedManufacturers?.find(m => m.manufacturerId === msData.towerManufacturer) || null;
            if (!specificLogistics) {
               // fallback to first part of name if exact match fails
               specificLogistics = cDetails.allowedManufacturers?.find(m => m.manufacturerId?.includes(msData.towerManufacturer!) || msData.towerManufacturer?.includes(m.manufacturerId!)) || null;
            }
          }
          return {
            ...a,
            contractDetails: cDetails ? {
              ...cDetails,
              specificLogistics
            } : null
          };
        }),
        flangesAssignments: pAssignments.filter(a => a.moduleType === 'flanges' && actualFlangesContracts.some(c => c.id === a.contractId)).map(a => {
          const cDetails = actualFlangesContracts.find(c => c.id === a.contractId) || null;
          let specificLogistics = null;
          if (cDetails && msData && msData.towerManufacturer) {
            specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId === msData.towerManufacturer) || null;
            if (!specificLogistics) {
               specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId?.includes(msData.towerManufacturer!) || msData.towerManufacturer?.includes(m.manufacturerId!)) || null;
            }
          }
          return {
            ...a,
            contractDetails: cDetails ? {
              ...cDetails,
              specificLogistics,
              primaryCurrency: cDetails.currencies?.[0]?.currency || "EUR"
            } : null
          };
        }),
        doorFramesAssignments: pAssignments.filter(a => a.moduleType === 'doorframes' && doorframesContracts.some(c => c.id === a.contractId)).map(a => {
          const cDetails = doorframesContracts.find(c => c.id === a.contractId) || null;
          let specificLogistics = null;
          if (cDetails && msData && msData.towerManufacturer) {
            specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId === msData.towerManufacturer) || null;
            if (!specificLogistics) {
               specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId?.includes(msData.towerManufacturer!) || msData.towerManufacturer?.includes(m.manufacturerId!)) || null;
            }
          }
          return {
            ...a,
            contractDetails: cDetails ? {
              ...cDetails,
              specificLogistics,
              primaryCurrency: cDetails.currencies?.[0]?.currency || "EUR"
            } : null
          };
        }),
        internalsAssignments: pAssignments.filter(a => a.moduleType === 'internals' && internalsContracts.some(c => c.id === a.contractId)).map(a => {
          const cDetails = internalsContracts.find(c => c.id === a.contractId) || null;
          let specificLogistics = null;
          if (cDetails && msData && msData.towerManufacturer) {
            specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId === msData.towerManufacturer) || null;
            if (!specificLogistics) {
               specificLogistics = cDetails.allowedManufacturers?.find((m: any) => m.manufacturerId?.includes(msData.towerManufacturer!) || msData.towerManufacturer?.includes(m.manufacturerId!)) || null;
            }
          }
          return {
            ...a,
            contractDetails: cDetails ? {
              ...cDetails,
              specificLogistics,
              primaryCurrency: cDetails.currencies?.[0]?.currency || "EUR"
            } : null
          };
        }),
        tcoData: lookupTcoRecord(p.projectName, msData?.projectKey),
        pspElement,
        firstExwDate,
        weeksToFirstExw,
        oiNecessaryDate: urgency.oiNecessaryDate,
        daysToOi: urgency.daysToOi,
        daysToFirstExw: urgency.daysToFirstExw,
        urgencyLevel: urgency.level,
        capaSchedules: matchedCapa,
      };
    });

    return result;
  } catch (error) {
    console.error("Error fetching conversion projects from DB:", error);
    return [];
  }
});

export const assignTowersToProject = createServerFn({ method: "POST" })
  .inputValidator((data: {
    projectId: string;
    assignments: { manufacturerId: string; manufacturerName: string; qty: number }[];
  }) => data)
  .handler(async ({ data }) => {
    // First, delete existing tower assignments for this project
    await db.delete(dbConversionProjectAssignments).where(
      sql`${dbConversionProjectAssignments.conversionProjectId} = ${data.projectId} AND ${dbConversionProjectAssignments.moduleType} = 'towers'`
    );

    // Then insert the new ones
    if (data.assignments.length > 0) {
      const inserts = data.assignments.map((a, i) => ({
        id: `${data.projectId}-t-${i}-${Date.now()}`,
        conversionProjectId: data.projectId,
        moduleType: "towers",
        supplierName: a.manufacturerName,
        contractId: a.manufacturerId, // Using contractId to store the manufacturerId reference
        assignedQty: a.qty
      }));
      await db.insert(dbConversionProjectAssignments).values(inserts);
    }
    return { success: true };
  });


export const overrideProjectGsm = createServerFn({ method: "POST" })
  .inputValidator((data: {
    projectId: string;
    assignedGsm: string | null;
  }) => data)
  .handler(async ({ data }) => {
    await db
      .update(dbConversionProjects)
      .set({
        assignedGsm: data.assignedGsm,
        gsmManualOverride: true,
      })
      .where(eq(dbConversionProjects.id, data.projectId));
    return { success: true };
  });

export const resetProjectGsmOverride = createServerFn({ method: "POST" })
  .inputValidator((data: { projectId: string }) => data)
  .handler(async ({ data }) => {
    const [project] = await db
      .select({ location: dbConversionProjects.location })
      .from(dbConversionProjects)
      .where(eq(dbConversionProjects.id, data.projectId));

    let autoGsm: string | null = null;
    if (project?.location) {
      const gsmRules = await db.select().from(dbConversionGsmRules);
      const normLoc = normalizeCountryName(project.location).toLowerCase();
      const match = gsmRules.find(
        (r) => normalizeCountryName(r.country).toLowerCase() === normLoc
      );
      if (match) autoGsm = match.gsmName;
    }

    await db
      .update(dbConversionProjects)
      .set({
        assignedGsm: autoGsm,
        gsmManualOverride: false,
      })
      .where(eq(dbConversionProjects.id, data.projectId));

    return { success: true, assignedGsm: autoGsm };
  });
