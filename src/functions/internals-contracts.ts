import { createServerFn } from "@tanstack/react-start";
import { getMasterScheduleProjects } from "./projects";
import { db } from "@/db";
import { 
  dbInternalsContracts, 
  dbInternalsContractPrices,
  dbInternalsContractManufacturers,
  dbInternalsContractModels,
  dbInternalsContractQuotas,
  dbInternalsContractSurcharges,
  dbInternalsContractHistory,
  dbInternalsAllocationRules
} from "@/db/migrations/schema";
import { eq } from "drizzle-orm";
export const getInternalsContracts = createServerFn({ method: "GET" }).handler(async () => {
  try {
    // Fetch all contracts
    const contracts = await db.select().from(dbInternalsContracts);
    
    // Fetch related data
    const prices = await db.select().from(dbInternalsContractPrices);
    const manufacturers = await db.select().from(dbInternalsContractManufacturers);
    const models = await db.select().from(dbInternalsContractModels);
    const quotas = await db.select().from(dbInternalsContractQuotas);
    const allSurcharges = await db.select().from(dbInternalsContractSurcharges);
    const allHistory = await db.select().from(dbInternalsContractHistory);
    
    // Reconstruct nested structure
    return contracts.map(c => ({
    id: c.id,
    contractName: c.contractName || c.id,
    supplierName: c.supplierName || "",
    supplierCountry: c.supplierCountry || "",
    status: c.status || "active",
    year: Number(c.year) || new Date().getFullYear(),
    targetVolumeKg: Number(c.targetVolumeKg) || 0,
    consumedVolumeKg: Number(c.consumedVolumeKg) || 0,
    targetVolumeSets: Number(c.targetVolumeSets) || 0,
    consumedVolumeSets: Number(c.consumedVolumeSets) || 0,
    orderCutOffDate: c.orderCutOffDate,
    paymentTerms: c.paymentTerms,
    productionTimeWeeks: Number(c.productionTimeWeeks) || 0,
    validFrom: c.validFrom || "",
    validUntil: c.validUntil || "",
    incoterm: c.globalIncoterm || "",
    additionalConditions: c.additionalConditions,
    towerModels: models.filter(m => m.contractId === c.id).map(m => m.modelName || ""),
    currencies: prices.filter(p => p.contractId === c.id).map(p => ({
      currency: p.currency || "EUR",
      basePrice: p.amount?.toString() || "0",
      type: p.type || "Base Price",
      componentCategory: p.componentCategory || "",
      componentName: p.componentName || "",
      conditions: p.conditions || "",
      incoterm: p.incoterm || ""
    })),
    allowedManufacturers: manufacturers.filter(m => m.contractId === c.id).map(m => ({
      manufacturerId: m.manufacturerName || "",
      region: m.region || "",
      incoterm: m.incoterm || "",
      freightCost: m.freightCost?.toString() || "",
      moq: m.moq?.toString() || "",
      transitTime: m.transitTimeWeeks?.toString() || ""
    })),
    monthlyQuotas: quotas.filter(q => q.contractId === c.id).map(q => ({
      month: q.month || "",
      maxTonnage: Number(q.maxTonnage) || 0,
      consumed: Number(q.consumed) || 0,
      regionScope: q.regionScope || "Global"
    })),
    surcharges: allSurcharges.filter(s => s.contractId === c.id).map(s => ({
      type: s.type || "",
      description: s.description || "",
      isIndexed: s.isIndexed,
      currency: s.currency || "",
      amount: Number(s.amount) || 0,
      indexSource: s.indexSource || "",
      formula: s.formula || ""
    })),
    negotiationHistory: allHistory.filter(h => h.contractId === c.id).map(h => ({
      date: h.date || "",
      year: Number(h.year) || new Date().getFullYear(),
      description: h.description || "",
      outcome: h.outcome || "pending"
    }))
  }));
  } catch (error) {
    console.error("Database query failed for internals contracts, returning empty array:", error);
    return [];
  }
});

export const createInternalsContract = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const id = data.id || `CTR-${data.year || new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
  
  // 1. Insert main contract
  await db.insert(dbInternalsContracts).values({
    id,
    contractName: data.contractName,
    supplierName: data.supplierName,
    supplierCountry: data.supplierCountry,
    status: data.status || "active",
    year: data.year,
    targetVolumeKg: data.targetVolumeKg,
    consumedVolumeKg: 0,
    targetVolumeSets: data.targetVolumeSets || 0,
    consumedVolumeSets: 0,
    orderCutOffDate: data.orderCutOffDate,
    paymentTerms: data.paymentTerms,
    productionTimeWeeks: data.productionTimeWeeks,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    globalIncoterm: data.globalIncoterm,
    additionalConditions: data.additionalConditions,
  });

  // 2. Insert prices/currencies
  if (data.currencies && data.currencies.length > 0) {
    const pricesToInsert = data.currencies.map((p: any, i: number) => ({
      id: `${id}-P${i}`,
      contractId: id,
      type: p.type,
      componentCategory: p.componentCategory || "",
      componentName: p.componentName || "",
      currency: p.currency,
      amount: Number(p.basePrice) || 0,
      conditions: p.conditions,
      incoterm: p.incoterm
    }));
    await db.insert(dbInternalsContractPrices).values(pricesToInsert);
  }

  // 3. Insert manufacturers
  if (data.allowedManufacturers && data.allowedManufacturers.length > 0) {
    const mToInsert = data.allowedManufacturers.map((m: any, i: number) => ({
      id: `${id}-M${i}`,
      contractId: id,
      region: m.region,
      manufacturerName: m.manufacturerId,
      incoterms: m.incoterms,
      freightCosts: m.freightCosts,
      moq: Number(m.moq) || 0,
      transitTimeWeeks: Number(m.transitTime) || 0
    }));
    await db.insert(dbInternalsContractManufacturers).values(mToInsert);
  }

  // 4. Insert tower models
  if (data.towerModels && data.towerModels.length > 0) {
    const gToInsert = data.towerModels.map((g: string, i: number) => ({
      id: `${id}-M${i}`,
      contractId: id,
      modelName: g
    }));
    await db.insert(dbInternalsContractModels).values(gToInsert);
  }

  // 5. Insert quotas
  if (data.monthlyQuotas && data.monthlyQuotas.length > 0) {
    const qToInsert = data.monthlyQuotas.map((q: any, i: number) => ({
      id: `${id}-Q${i}`,
      contractId: id,
      month: q.month,
      maxTonnage: Number(q.maxTonnage) || 0,
      consumed: 0,
      regionScope: q.regionScope
    }));
    await db.insert(dbInternalsContractQuotas).values(qToInsert);
  }

  return { success: true, id };
});




export const getInternalsAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  try {
    const rules = await db.select().from(dbInternalsAllocationRules);
    return rules.map(r => ({
      id: r.id,
      towerManufacturerId: r.towerManufacturerId || "",
      contractId: r.contractId || "",
      percentage: Number(r.percentage) || 0
    }));
  } catch (error) {
    console.error("Database query failed for internals allocation rules:", error);
    return [];
  }
});

export const saveInternalsAllocationRules = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any[] }) => {
    // We get a flat list of { towerManufacturerId, contractId, percentage }
    
    // 1. Delete existing rules for the affected manufacturers
    const manufacturerIds = [...new Set(data.map(d => d.towerManufacturerId))];
    for (const mId of manufacturerIds) {
      await db.delete(dbInternalsAllocationRules).where(eq(dbInternalsAllocationRules.towerManufacturerId, mId));
    }
    
    // 2. Insert new rules
    if (data.length > 0) {
      const toInsert = data.map(r => ({
        id: `AR-${r.towerManufacturerId}-${r.contractId}`,
        towerManufacturerId: r.towerManufacturerId,
        contractId: r.contractId,
        percentage: Number(r.percentage)
      }));
      await db.insert(dbInternalsAllocationRules).values(toInsert);
    }
    
    return { success: true };
});


export const getInternalsDemandProjects = createServerFn({ method: "GET" }).handler(async () => {
  const projects = await getMasterScheduleProjects();
  const contracts = await getInternalsContracts();
  let rules: any[] = [];
  try {
    rules = await db.select().from(dbInternalsAllocationRules);
  } catch (error) {
    console.error("Database query failed for rules in demand projects:", error);
  }

  const augmentedProjects = projects.map(p => {
    // Assume each tower requires 1 set of internals by default, 
    // unless we need specific mapping logic later.
    // For now, if there are towers, we just use numTowers.
    let internalsRequiredSets = p.numTowers;
    if (p.towers && p.towers.length > 0) {
      internalsRequiredSets = p.towers.reduce((sum: number, t: any) => sum + (t.count || 0), 0);
    }
    
    return {
      ...p,
      internalsRequiredSets,
      contractAssignments: [] as { contractId: string, contractName?: string, setsAssigned: number }[]
    };
  });

  // Assignment logic
  for (const project of augmentedProjects) {
    let remainingSets = project.internalsRequiredSets;

    // We allocate sets instead of tonnage
    for (const exw of project.exworksSchedule) {
      let monthRemainingSets = Math.ceil(project.internalsRequiredSets * (exw.tonnage / Math.max(1, project.steelRequiredT || 1)));
      if (monthRemainingSets > remainingSets) monthRemainingSets = remainingSets;

      const manufacturers = [project.supplier1Name, project.supplier2Name].filter(m => m && m !== "-");

      for (const mName of manufacturers) {
        if (monthRemainingSets <= 0) break;

        const matchingContracts = contracts.filter(c => 
          c.status === "active" && 
          c.paymentTerms && c.paymentTerms !== "Pendiente de asignacion" && c.paymentTerms !== "Pending assignment" &&
          c.allowedManufacturers.some(m => m.manufacturerId.toLowerCase() === mName.toLowerCase())
        );

        const mRules = rules.filter(r => r.towerManufacturerId.toLowerCase() === mName.toLowerCase());
        
        matchingContracts.sort((a, b) => {
          const ruleA = mRules.find(r => r.contractId === a.id);
          const ruleB = mRules.find(r => r.contractId === b.id);
          const targetPctA = ruleA ? (ruleA.percentage || 0) : 0;
          const targetPctB = ruleB ? (ruleB.percentage || 0) : 0;
          
          // To assign without splitting projects, we should see who is most behind their target.
          // Since this is a simple mock, we just sort by highest percentage target first.
          // In a real system, you'd track total allocated vs target quota.
          return targetPctB - targetPctA;
        });

        for (const contract of matchingContracts) {
          if (monthRemainingSets <= 0) break;
          
          const targetSets = contract.targetVolumeSets || 9999;
          const consumedSets = contract.consumedVolumeSets || 0;
          // @ts-ignore
          const currentAllocated = contract.allocatedVolumeSets || 0;
          const contractAvailable = targetSets - consumedSets - currentAllocated;
          if (contractAvailable <= 0) continue;

          const assigned = Math.min(monthRemainingSets, contractAvailable);
          
          if (assigned > 0) {
            project.contractAssignments.push({
              contractId: contract.id,
              contractName: contract.contractName,
              setsAssigned: assigned
            });
            
            // @ts-ignore
            contract.allocatedVolumeSets = currentAllocated + assigned;
            monthRemainingSets -= assigned;
            remainingSets -= assigned;
          }
        }
      }
    }
  }

  return { projects: augmentedProjects, contracts };
});

// Update Contract Endpoints
export const updateContractBaseInfo = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  await db.update(dbInternalsContracts).set({
    status: data.status,
    year: data.year,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    globalIncoterm: data.globalIncoterm,
    paymentTerms: data.paymentTerms,
    additionalConditions: data.additionalConditions,
  }).where(eq(dbInternalsContracts.id, data.id));
  return { success: true };
});

export const addContractSurcharge = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-S${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbInternalsContractSurcharges).values({
    id: newId,
    contractId: data.contractId,
    type: data.type,
    description: data.description,
    isIndexed: data.isIndexed,
    currency: data.currency,
    amount: data.amount,
    indexSource: data.indexSource,
    formula: data.formula
  });
  return { success: true };
});

export const removeContractSurcharge = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { contractId: string, id: string } }) => {
  await db.delete(dbInternalsContractSurcharges).where(eq(dbInternalsContractSurcharges.id, data.id));
  return { success: true };
});

export const addContractNegotiation = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-H${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbInternalsContractHistory).values({
    id: newId,
    contractId: data.contractId,
    date: data.date,
    year: data.year,
    description: data.description,
    outcome: data.outcome
  });
  return { success: true };
});
