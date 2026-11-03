import { createServerFn } from "@tanstack/react-start";
import { getMasterScheduleProjects } from "./projects";
import { db } from "@/db";
import { 
  dbFlangesContracts, 
  dbFlangesContractPrices,
  dbFlangesContractPriceCountries,
  dbFlangesContractManufacturers,
  dbFlangesContractGrades,
  dbFlangesContractQuotas,
  dbFlangesContractSurcharges,
  dbFlangesContractHistory,
  dbFlangesAllocationRules,
  dbFlangesContractFreightCosts,
  dbAdvancedAllocationRules,
  dbAdvancedAllocationActions,
  dbFlangesProjectAssignments
} from "@/db/migrations/schema";
import { eq } from "drizzle-orm";

export const getFlangesContracts = createServerFn({ method: "GET" }).handler(async () => {
  // Fetch all contracts
  const contracts = await db.select().from(dbFlangesContracts);
  
  // Fetch related data
  const prices = await db.select().from(dbFlangesContractPrices);
  const priceCountries = await db.select().from(dbFlangesContractPriceCountries);
  const manufacturers = await db.select().from(dbFlangesContractManufacturers);
  const grades = await db.select().from(dbFlangesContractGrades);
  const quotas = await db.select().from(dbFlangesContractQuotas);
  const allSurcharges = await db.select().from(dbFlangesContractSurcharges);
  const allHistory = await db.select().from(dbFlangesContractHistory);
  const allFreightCosts = await db.select().from(dbFlangesContractFreightCosts);
  
  // Reconstruct nested structure
  return contracts.map(c => ({
    id: c.id,
    createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : new Date().toISOString(),
    contractName: c.contractName || c.id,
    supplierName: c.supplierName || "",
    supplierCountry: c.supplierCountry || "",
    status: c.status || "active",
    year: Number(c.year) || new Date().getFullYear(),
    targetVolumeT: Math.round((Number(c.targetVolumeKg) || 0) / 1000),
    consumedVolumeT: Math.round((Number(c.consumedVolumeKg) || 0) / 1000),
    targetVolumeKg: Number(c.targetVolumeKg) || 0,
    consumedVolumeKg: Number(c.consumedVolumeKg) || 0,
    targetVolumeSets: Number(c.targetVolumeSets) || 0,
    consumedVolumeSets: Number(c.consumedVolumeSets) || 0,
    componentType: c.componentType || "flanges",
    orderCutOffDate: c.orderCutOffDate,
    paymentTerms: manufacturers.find(m => m.contractId === c.id && m.paymentTerms)?.paymentTerms || undefined,
    productionTimeWeeks: Number(c.productionTimeWeeks) || 0,
    leadTimeDays: undefined as number | undefined,
    validFrom: c.validFrom || "",
    validUntil: c.validUntil || "",
    incoterm: c.globalIncoterm || "",
    additionalConditions: c.additionalConditions,
    diameterClass: "Medium",
      flangeTypes: [], // Populated below
    currencies: prices.filter(p => p.contractId === c.id).map(p => ({
      id: p.id,
      currency: p.currency || "EUR",
      basePrice: p.amount?.toString() || "0",
      type: p.type || "Base Price",
      conditions: p.conditions || "",
      incoterm: p.incoterm || "",
      minDiameter: p.minDiameter !== null ? Number(p.minDiameter) : undefined,
      maxDiameter: p.maxDiameter !== null ? Number(p.maxDiameter) : undefined,
      thresholdSets: p.thresholdSets !== null ? Number(p.thresholdSets) : null,
      tierLabel: p.tierLabel || "",
      // Países a los que aplica este precio (vacío = global)
      applicableCountries: priceCountries.filter(pc => pc.priceId === p.id).map(pc => pc.country || "")
    })),
    allowedManufacturers: manufacturers.filter(m => m.contractId === c.id).map(m => ({
      manufacturerId: m.manufacturerName || "",
      region: m.region || "",
      incoterm: m.incoterm || "",
      freightCost: m.freightCost?.toString() || "",
      freightCosts: allFreightCosts.filter(fc => fc.manufacturerId === m.id).map(fc => ({
        minDiameter: Number(fc.minDiameter) || 0,
        maxDiameter: Number(fc.maxDiameter) || 0,
        cost: Number(fc.cost) || 0,
        dapCost: Number((fc as any).dapCost) || 0,
        exwCost: Number((fc as any).exwCost) || 0,
      })),
      moq: m.moq?.toString() || "",
      transitTime: m.transitTimeWeeks?.toString() || "",
      transitTimeWeeks: Number(m.transitTimeWeeks) || 0,
      routes: m.routeType ? JSON.parse(m.routeType) : []
    })),
    monthlyQuotas: quotas.filter(q => q.contractId === c.id).map(q => ({
      month: q.month || "",
      maxTonnage: Number(q.maxTonnage) || 0,
      consumed: Number(q.consumed) || 0,
      regionScope: q.regionScope || "Global"
    })),
    surcharges: allSurcharges.filter(s => s.contractId === c.id).map(s => ({
      id: s.id,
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
});

export const createFlangesContract = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const id = data.id || `CTR-${data.year || new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
  
  // 1. Insert main contract
  await db.insert(dbFlangesContracts).values({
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
    componentType: data.componentType || "flanges",
    orderCutOffDate: data.orderCutOffDate,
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
      minDiameter: Number(p.minDiameter) || 0,
      maxDiameter: Number(p.maxDiameter) || 0,
      currency: p.currency,
      amount: Number(p.basePrice) || 0,
      conditions: p.conditions,
      incoterm: p.incoterm,
      thresholdSets: p.thresholdSets !== undefined && p.thresholdSets !== null && p.thresholdSets !== "" ? Number(p.thresholdSets) : null,
      tierLabel: p.tierLabel || null
    }));
    await db.insert(dbFlangesContractPrices).values(pricesToInsert);

    // Insertar países aplicables para cada precio
    const countriesToInsert = data.currencies.flatMap((p: any, i: number) => {
      const countries: string[] = p.applicableCountries || [];
      return countries.map((country: string, j: number) => ({
        id: `${id}-P${i}-C${j}`,
        priceId: `${id}-P${i}`,
        country,
      }));
    });
    if (countriesToInsert.length > 0) {
      await db.insert(dbFlangesContractPriceCountries).values(countriesToInsert);
    }
  }

  // 3. Insert manufacturers
  if (data.allowedManufacturers && data.allowedManufacturers.length > 0) {
    const mToInsert = data.allowedManufacturers.map((m: any, i: number) => ({
      id: `${id}-M${i}`,
      contractId: id,
      region: m.region,
      manufacturerName: m.manufacturerId,
      incoterm: m.incoterm,
      paymentTerms: m.paymentTerms ?? data.paymentTerms ?? null,
      freightCost: Number(m.freightCost) || 0,
      moq: Number(m.moq) || 0,
      transitTimeWeeks: Number(m.transitTimeWeeks) || 0,
      routeType: m.routes ? JSON.stringify(m.routes) : null
    }));
    await db.insert(dbFlangesContractManufacturers).values(mToInsert);
    
    const fcToInsert = data.allowedManufacturers.flatMap((m: any, i: number) => {
      if (!m.freightCosts) return [];
      return m.freightCosts.map((fc: any, j: number) => ({
        id: `${id}-M${i}-FC${j}`,
        manufacturerId: `${id}-M${i}`,
        minDiameter: Number(fc.minDiameter) || 0,
        maxDiameter: Number(fc.maxDiameter) || 0,
        cost: Number(fc.cost) || 0,
      }));
    });
    if (fcToInsert.length > 0) {
      await db.insert(dbFlangesContractFreightCosts).values(fcToInsert);
    }
  }

  // 4. Insert steel grades
  if (data.flangeTypes && data.flangeTypes.length > 0) {
    const gToInsert = data.flangeTypes.map((g: string, i: number) => ({
      id: `${id}-G${i}`,
      contractId: id,
      flangeType: g
    }));
    await db.insert(dbFlangesContractGrades).values(gToInsert);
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
    await db.insert(dbFlangesContractQuotas).values(qToInsert);
  }

  return { success: true, id };
});




export const getFlangesAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  const rules = await db.select().from(dbFlangesAllocationRules);
  return rules;
});

export const saveFlangesAllocationRules = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
    // Delete all existing rules
    await db.delete(dbFlangesAllocationRules);
    
    // Insert new rules
    if (data && data.length > 0) {
      const toInsert = data.map((r: any) => ({
        id: r.id || crypto.randomUUID(),
        towerManufacturerId: r.towerManufacturerId,
        contractId: r.contractId,
        priority: Number(r.priority)
      }));
      await db.insert(dbFlangesAllocationRules).values(toInsert);
    }
    
    return { success: true };
});


export const getFlangesDemandProjects = createServerFn({ method: "GET" }).handler(async () => {
  const projects = await getMasterScheduleProjects();
  const contracts = await getFlangesContracts();
  const rules = await db.select().from(dbFlangesAllocationRules);
  let savedManualAssignments: any[] = [];
  try {
    savedManualAssignments = await db.select().from(dbFlangesProjectAssignments);
  } catch (err) {
    console.error("Error reading dbFlangesProjectAssignments:", err);
  }

  // Assignment logic
  for (const project of projects) {
    let remainingTonnage = project.flangesRequiredT;
    let remainingSets = project.flangesRequiredSets || 0;
    const assignments: { contractId: string, contractName?: string, tonnageAssigned: number, setsAssigned: number, source?: string }[] = [];

    // 1. Process manual assignments first (manual priority!)
    const projManual = savedManualAssignments.filter(
      (sa: any) => sa.projectKey === project.id || sa.projectKey === (project as any).projectId
    );
    for (const ma of projManual) {
      const contract = contracts.find(c => c.id === ma.contractId);
      const totalSets = Number(project.flangesRequiredSets) || Number(project.numTowers) || 1;
      const setsAssigned = Number(ma.numTowersAssigned) || 0;
      const tonnageAssigned = (setsAssigned / Math.max(1, totalSets)) * (Number(project.flangesRequiredT) || 0);
      assignments.push({
        contractId: ma.contractId,
        contractName: contract?.contractName || ma.contractId,
        tonnageAssigned,
        setsAssigned,
        source: "manual"
      });
      remainingTonnage = Math.max(0, remainingTonnage - tonnageAssigned);
      remainingSets = Math.max(0, remainingSets - setsAssigned);
    }

    // 2. Assignment logic month by month (only on remaining demand)
    if (remainingTonnage > 0 && remainingSets > 0) {
      for (const exw of project.exworksSchedule) {
      let monthRemaining = project.steelRequiredT > 0 ? (exw.tonnage / project.steelRequiredT) * project.flangesRequiredT : 0;
      monthRemaining = Math.min(monthRemaining, remainingTonnage);
      
      const manufacturers = [project.supplier1Name, project.supplier2Name].filter(m => m && m !== "-");

      for (const mName of manufacturers) {
        if (monthRemaining <= 0) break;

        const matchingContracts = contracts.filter(c => 
          c.status === "active" && 
          c.allowedManufacturers.some(m => m.manufacturerId.toLowerCase() === mName.toLowerCase())
        );

        const mRules = rules.filter(r => (r.towerManufacturerId || "").toLowerCase() === mName.toLowerCase());
        
        const isTurkeyMfr = mName.toLowerCase().includes("-tr") || 
                            mName.toLowerCase().includes("turkey") || 
                            (project.towerFactoryCountryISO2 === "TR");

        matchingContracts.sort((a, b) => {
          // Turkey Domestic vs Export logic: check final project destination
          // Domestic (destination in TR) -> Wuxi Paike (Priority 1)
          // Export without CBAM (outside TR & outside EU) -> Wuxi Paike (Priority 1)
          // Export with CBAM (in EU) -> Iraeta (Priority 1) + Wuxi Paike (Priority 2)
          if (isTurkeyMfr) {
            const destISO2 = toISO2(project.country || project.projectInstallationCountry || "");
            const isDomestic = destISO2 === "TR";
            const isExportCBAM = !isDomestic && EU_COUNTRIES.has(destISO2);

            const isA_Iraeta = (a.supplierName || a.contractName || "").toLowerCase().includes("iraeta");
            const isB_Iraeta = (b.supplierName || b.contractName || "").toLowerCase().includes("iraeta");
            const isA_Wuxi = (a.supplierName || a.contractName || "").toLowerCase().includes("wuxi");
            const isB_Wuxi = (b.supplierName || b.contractName || "").toLowerCase().includes("wuxi");

            if (isExportCBAM) {
              if (isA_Iraeta && !isB_Iraeta) return -1;
              if (!isA_Iraeta && isB_Iraeta) return 1;
            } else {
              if (isA_Wuxi && !isB_Wuxi) return -1;
              if (!isA_Wuxi && isB_Wuxi) return 1;
            }
          }

          const ruleA = mRules.find(r => r.contractId === a.id);
          const ruleB = mRules.find(r => r.contractId === b.id);
          const priorityA = ruleA?.priority ?? 999;
          const priorityB = ruleB?.priority ?? 999;
          return priorityA - priorityB;
        });

        for (const contract of matchingContracts) {
          if (monthRemaining <= 0) break;
          
          // @ts-ignore - dynamic tracking property
          const currentAllocated = contract.allocatedVolumeT || 0;
          const contractAvailable = contract.targetVolumeKg - contract.consumedVolumeKg - currentAllocated;
          if (contractAvailable <= 0) continue;

          // Calculate departure month based on buyer-defined transit time for this manufacturer
          const matchingMfr = contract.allowedManufacturers.find(
            (m: any) => (m.manufacturerId || "").toLowerCase() === mName.toLowerCase()
          );
          const transitTimeWeeks = Number(matchingMfr?.transitTimeWeeks ?? matchingMfr?.transitTime) || 0;
          const transitMonths = Math.round(transitTimeWeeks / 4);
          const exwDate = new Date(`${exw.month}-01`);
          exwDate.setMonth(exwDate.getMonth() - transitMonths);
          const departureMonth = exwDate.toISOString().slice(0, 7);

          let quotaAvailable = contractAvailable;
          const quota = contract.monthlyQuotas.find(q => q.month === departureMonth);
          if (quota) {
            // @ts-ignore
            const quotaAllocated = quota.allocated || 0;
            quotaAvailable = Math.min(quotaAvailable, quota.maxTonnage - quota.consumed - quotaAllocated);
          }
          
          if (quotaAvailable <= 0) continue;

          const assigned = Math.min(monthRemaining, quotaAvailable);
          
          // Calculate sets proportionally
          const setsAssigned = Math.round((assigned / project.flangesRequiredT) * (project.flangesRequiredSets || 0));
          
          const existingAssignment = assignments.find(a => a.contractId === contract.id);
          if (existingAssignment) {
            existingAssignment.tonnageAssigned += assigned;
            existingAssignment.setsAssigned += setsAssigned;
          } else {
            assignments.push({ contractId: contract.id, contractName: contract.contractName, tonnageAssigned: assigned, setsAssigned });
          }
          
          monthRemaining -= assigned;
          remainingTonnage -= assigned;
          remainingSets -= setsAssigned;
          // @ts-ignore
          contract.allocatedVolumeT = currentAllocated + assigned;
          if (quota) {
            // @ts-ignore
            quota.allocated = (quota.allocated || 0) + assigned;
          }
        }
      }
    }
    }

    project.contractAssignments = assignments;
    
    // Distinguish between pure SPOT (no contracts matched at all) vs SHORTFALL (contract matched but ran out of volume)
    const hasUnmetDemand = remainingTonnage > 0 && project.flangesRequiredT > 0;
    
    project.spotRequired = hasUnmetDemand && assignments.length === 0;
    project.volumeShortfall = hasUnmetDemand && assignments.length > 0;
    project.shortfallTonnage = hasUnmetDemand ? remainingTonnage : 0;
  }

  return { projects, contracts };
});

// Update Contract Endpoints
export const updateContractBaseInfo = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  await db.update(dbFlangesContracts).set({
    status: data.status,
    year: data.year,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    globalIncoterm: data.globalIncoterm,
    additionalConditions: data.additionalConditions,
    ...(data.targetVolumeKg !== undefined ? { targetVolumeKg: Number(data.targetVolumeKg) } : {}),
    ...(data.targetVolumeSets !== undefined ? { targetVolumeSets: Number(data.targetVolumeSets) } : {}),
    ...(data.supplierName !== undefined ? { supplierName: data.supplierName } : {}),
    ...(data.supplierCountry !== undefined ? { supplierCountry: data.supplierCountry } : {}),
  }).where(eq(dbFlangesContracts.id, data.id));

  if (data.monthlyQuotas && Array.isArray(data.monthlyQuotas)) {
    // Delete existing quotas
    await db.delete(dbFlangesContractQuotas).where(eq(dbFlangesContractQuotas.contractId, data.id));
    
    // Insert new quotas
    if (data.monthlyQuotas.length > 0) {
      await db.insert(dbFlangesContractQuotas).values(
        data.monthlyQuotas.map((q: any) => ({
          id: `${data.id}-Q-${q.month}-${Math.floor(Math.random() * 10000)}`,
          contractId: data.id,
          month: q.month,
          maxTonnage: q.maxTonnage || 0,
          consumed: q.consumed || 0,
          regionScope: q.regionScope || "Global"
        }))
      );
    }
  }

  if (data.allowedManufacturers && Array.isArray(data.allowedManufacturers)) {
    // Delete existing manufacturers
    await db.delete(dbFlangesContractManufacturers).where(eq(dbFlangesContractManufacturers.contractId, data.id));

    // Insert new manufacturers
    if (data.allowedManufacturers.length > 0) {
      const mToInsert = data.allowedManufacturers.map((m: any, i: number) => ({
        id: `${data.id}-M${i}-${Math.floor(Math.random() * 10000)}`,
        contractId: data.id,
        region: m.region,
        manufacturerName: m.manufacturerId,
        incoterm: m.incoterm,
        freightCost: Number(m.freightCost) || 0,
        moq: Number(m.moq) || 0,
        transitTimeWeeks: Number(m.transitTimeWeeks) || Number(m.transitTime) || 0,
        routeType: m.routes ? JSON.stringify(m.routes) : null
      }));
      await db.insert(dbFlangesContractManufacturers).values(mToInsert);
      
      const allFc: any[] = [];
      data.allowedManufacturers.forEach((m: any, i: number) => {
        if (m.freightCosts && Array.isArray(m.freightCosts)) {
          m.freightCosts.forEach((fc: any, j: number) => {
            allFc.push({
              id: `${data.id}-FC-${i}-${j}-${Math.floor(Math.random() * 10000)}`,
              manufacturerId: mToInsert[i].id,
              minDiameter: Number(fc.minDiameter) || 0,
              maxDiameter: Number(fc.maxDiameter) || 0,
              cost: Number(fc.cost) || 0,
              dapCost: Number(fc.dapCost) || 0,
              exwCost: Number(fc.exwCost) || 0,
            });
          });
        }
      });
      if (allFc.length > 0) {
        await db.insert(dbFlangesContractFreightCosts).values(allFc);
      }
    }
  }

  if (data.currencies && Array.isArray(data.currencies)) {
    // Delete existing prices
    await db.delete(dbFlangesContractPrices).where(eq(dbFlangesContractPrices.contractId, data.id));

    // Insert new prices
    if (data.currencies.length > 0) {
      const pricesToInsert = data.currencies.map((p: any, i: number) => ({
        id: `${data.id}-P${i}-${Math.floor(Math.random() * 10000)}`,
        contractId: data.id,
        type: p.type || "Base Price",
        minDiameter: p.minDiameter !== undefined && p.minDiameter !== null ? Number(p.minDiameter) : 0,
        maxDiameter: p.maxDiameter !== undefined && p.maxDiameter !== null ? Number(p.maxDiameter) : 0,
        currency: p.currency || "EUR",
        amount: Number(p.basePrice) || 0,
        conditions: p.conditions || "",
        incoterm: p.incoterm || null,
        thresholdSets: p.thresholdSets !== undefined && p.thresholdSets !== null && p.thresholdSets !== "" ? Number(p.thresholdSets) : null,
        tierLabel: p.tierLabel || null
      }));
      await db.insert(dbFlangesContractPrices).values(pricesToInsert);

      // Insertar países aplicables para cada precio
      const countriesToInsert = data.currencies.flatMap((p: any, i: number) => {
        const countries: string[] = p.applicableCountries || [];
        return countries.map((country: string, j: number) => ({
          id: `${data.id}-P${i}-C${j}-${Math.floor(Math.random() * 10000)}`,
          priceId: pricesToInsert[i].id,
          country,
        }));
      });
      if (countriesToInsert.length > 0) {
        await db.insert(dbFlangesContractPriceCountries).values(countriesToInsert);
      }
    }
  }

  return { success: true };
});

export const addContractSurcharge = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-S${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbFlangesContractSurcharges).values({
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

export const removeContractSurcharge = createServerFn({ method: "POST" }).inputValidator((d: { contractId: string, id: string }) => d).handler(async ({ data }: { data: { contractId: string, id: string } }) => {
  await db.delete(dbFlangesContractSurcharges).where(eq(dbFlangesContractSurcharges.id, data.id));
  return { success: true };
});

export const addContractNegotiation = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-H${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbFlangesContractHistory).values({
    id: newId,
    contractId: data.contractId,
    date: data.date,
    year: data.year,
    description: data.description,
    outcome: data.outcome
  });
  return { success: true };
});

export const getAdvancedAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  const rules = await db.select().from(dbAdvancedAllocationRules);
  const actions = await db.select().from(dbAdvancedAllocationActions);

  return rules.map(r => {
    const tMfrs = r.towerManufacturers ? JSON.parse(r.towerManufacturers) : undefined;
    const compType = (r.componentType as any) || "flanges";
    return {
      id: r.id,
      name: r.name,
      isActive: r.isActive,
      componentType: compType,
      conditions: {
        projectCountry: r.projectCountry ? JSON.parse(r.projectCountry) : undefined,
        countryGroupings: r.countryGroupings ? JSON.parse(r.countryGroupings) : undefined,
        towerManufacturerIds: tMfrs,
        towerManufacturerId: tMfrs && tMfrs.length > 0 ? tMfrs[0] : undefined,
        marketType: r.marketType as any,
        componentType: compType,
        minDiameter: r.minDiameter || undefined,
        maxDiameter: r.maxDiameter || undefined
      },
      actions: Object.entries(
        actions.filter(a => a.ruleId === r.id).reduce((acc: any, a: any) => {
          const reg = a.region || "Global";
          if (!acc[reg]) acc[reg] = [];
          acc[reg].push(a);
          return acc;
        }, {})
      ).map(([reg, sups]: [string, any]) => ({
        region: reg,
        suppliers: sups.sort((a: any, b: any) => a.priority - b.priority).map((s: any) => ({
          contractId: s.contractId,
          priority: s.priority,
          quotaSets: s.quotaSets || undefined,
          leadTimeWeeks: s.leadTimeWeeks ? Number(s.leadTimeWeeks) : undefined
        }))
      }))
    };
  });
});

export const saveAdvancedAllocationRule = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const ruleId = data.id || `AR-${Math.random().toString(36).substr(2, 9)}`;
  
  const existing = await db.select().from(dbAdvancedAllocationRules).where(eq(dbAdvancedAllocationRules.id, ruleId));
  
  const towerMfrs = data.conditions?.towerManufacturerIds || (data.conditions?.towerManufacturerId ? [data.conditions.towerManufacturerId] : null);
  const compType = data.componentType || data.conditions?.componentType || "flanges";
  const ruleData = {
    id: ruleId,
    name: data.name,
    componentType: compType,
    projectCountry: data.conditions?.projectCountry ? JSON.stringify(data.conditions.projectCountry) : null,
    countryGroupings: data.conditions?.countryGroupings ? JSON.stringify(data.conditions.countryGroupings) : null,
    towerManufacturers: towerMfrs ? JSON.stringify(towerMfrs) : null,
    marketType: data.conditions?.marketType || "any",
    minDiameter: data.conditions?.minDiameter || null,
    maxDiameter: data.conditions?.maxDiameter || null,
    isActive: data.isActive !== undefined ? data.isActive : true
  };

  if (existing.length > 0) {
    await db.update(dbAdvancedAllocationRules).set(ruleData).where(eq(dbAdvancedAllocationRules.id, ruleId));
    await db.delete(dbAdvancedAllocationActions).where(eq(dbAdvancedAllocationActions.ruleId, ruleId));
  } else {
    await db.insert(dbAdvancedAllocationRules).values(ruleData);
  }

  if (data.actions && data.actions.length > 0) {
    const actionsToInsert = data.actions.flatMap((ra: any) => 
      (ra.suppliers || []).map((a: any, i: number) => ({
        id: `${ruleId}-A${Math.random().toString(36).substr(2, 5)}`,
        ruleId: ruleId,
        region: ra.region || "Global",
        contractId: a.contractId,
        priority: a.priority || (i + 1),
        quotaSets: a.quotaSets || null,
        leadTimeWeeks: a.leadTimeWeeks ? Number(a.leadTimeWeeks) : null
      }))
    );
    if (actionsToInsert.length > 0) {
      await db.insert(dbAdvancedAllocationActions).values(actionsToInsert);
    }
  }
  
  return { success: true, id: ruleId };
});

export const deleteAdvancedAllocationRule = createServerFn({ method: "POST" }).inputValidator((d: { id: string }) => d).handler(async ({ data }: { data: { id: string } }) => {
  await db.delete(dbAdvancedAllocationActions).where(eq(dbAdvancedAllocationActions.ruleId, data.id));
  await db.delete(dbAdvancedAllocationRules).where(eq(dbAdvancedAllocationRules.id, data.id));
  return { success: true };
});

// ---- EU country list for CBAM calculation (ISO2 codes) ----
const EU_COUNTRIES = new Set([
  'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE',
  'IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE'
]);

// Full country name → ISO2 (covers values stored in Master Schedule DB)
const COUNTRY_NAME_TO_ISO2: Record<string, string> = {
  'Austria': 'AT', 'Belgium': 'BE', 'Bulgaria': 'BG', 'Croatia': 'HR',
  'Cyprus': 'CY', 'Czech Republic': 'CZ', 'Czechia': 'CZ', 'Denmark': 'DK',
  'Estonia': 'EE', 'Finland': 'FI', 'France': 'FR', 'Germany': 'DE',
  'Greece': 'GR', 'Hungary': 'HU', 'Ireland': 'IE', 'Italy': 'IT',
  'Latvia': 'LV', 'Lithuania': 'LT', 'Luxembourg': 'LU', 'Malta': 'MT',
  'Netherlands': 'NL', 'Poland': 'PL', 'Portugal': 'PT', 'Romania': 'RO',
  'Slovakia': 'SK', 'Slovenia': 'SI', 'Spain': 'ES', 'Sweden': 'SE',
  // Non-EU common values
  'China': 'CN', 'Turkey': 'TR', 'South Korea': 'KR', 'Korea': 'KR',
  'Vietnam': 'VN', 'Indonesia': 'ID', 'United States': 'US', 'USA': 'US',
  'Canada': 'CA', 'Mexico': 'MX', 'India': 'IN',
};

function toISO2(country: string): string {
  if (!country) return '';
  const trimmed = country.trim();
  // Already ISO2
  if (trimmed.length === 2) return trimmed.toUpperCase();
  // Map full name to ISO2
  return COUNTRY_NAME_TO_ISO2[trimmed] || trimmed.toUpperCase();
}

export const getProjectAssignments = createServerFn({ method: "GET" })
  .handler(async () => {
    const rows = await db.select().from(dbFlangesProjectAssignments);
    return rows;
  });

export const saveProjectAssignment = createServerFn({ method: "POST" })
  .inputValidator((d: {
    id?: string;
    projectKey: string;
    towerModel: string;
    towerManufacturer: string;
    towerManufacturerCountry: string;
    projectCountry?: string;
    contractId: string;
    numTowersAssigned: number;
    supplierCountry: string;
  }) => d)
  .handler(async ({ data }) => {
    const manufacturerISO2 = toISO2(data.towerManufacturerCountry);
    const supplierISO2 = toISO2(data.supplierCountry);
    const destinationISO2 = toISO2(data.projectCountry || "");
    const entersEU = EU_COUNTRIES.has(destinationISO2) || EU_COUNTRIES.has(manufacturerISO2);
    const cbamApplies = !EU_COUNTRIES.has(supplierISO2) && entersEU;
    const id = data.id || crypto.randomUUID();

    await db.delete(dbFlangesProjectAssignments).where(
      eq(dbFlangesProjectAssignments.id, id)
    );

    await db.insert(dbFlangesProjectAssignments).values({
      id,
      projectKey: data.projectKey,
      towerModel: data.towerModel,
      towerManufacturer: data.towerManufacturer,
      towerManufacturerCountry: data.towerManufacturerCountry,
      contractId: data.contractId,
      numTowersAssigned: data.numTowersAssigned,
      cbamApplies,
      cbamCost: null,
    });

    return { success: true, id, cbamApplies };
  });

export const deleteProjectAssignment = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    await db.delete(dbFlangesProjectAssignments).where(
      eq(dbFlangesProjectAssignments.id, data.id)
    );
    return { success: true };
  });

export const updateCbamCost = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; cbamCost: number | null }) => d)
  .handler(async ({ data }) => {
    await db
      .update(dbFlangesProjectAssignments)
      .set({ cbamCost: data.cbamCost })
      .where(eq(dbFlangesProjectAssignments.id, data.id));
    return { success: true };
  });
