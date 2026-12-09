import { createServerFn } from "@tanstack/react-start";
import { getMasterScheduleProjects } from "./projects";
import { db } from "@/db";
import {
  dbSteelContracts,
  dbSteelContractPrices,
  dbSteelContractManufacturers,
  dbSteelContractGrades,
  dbSteelContractQuotas,
  dbSteelContractSurcharges,
  dbSteelContractHistory,
  dbSteelAllocationRules,
  dbSteelProjectAssignments
} from "@/db/migrations/schema";
import { eq, and, or, isNull, ne } from "drizzle-orm";
import { type TowerBatchSurcharges } from "@/lib/types";

export const getSteelContracts = createServerFn({ method: "GET" }).handler(async () => {
  // Fetch all contracts
  const contracts = await db.select().from(dbSteelContracts);

  // Fetch related data
  const prices = await db.select().from(dbSteelContractPrices);
  const manufacturers = await db.select().from(dbSteelContractManufacturers);
  const grades = await db.select().from(dbSteelContractGrades);
  const quotas = await db.select().from(dbSteelContractQuotas);
  const allSurcharges = await db.select().from(dbSteelContractSurcharges);
  const allHistory = await db.select().from(dbSteelContractHistory);

  // Reconstruct nested structure
  return contracts.map(c => {
    const contractSurcharges = allSurcharges.filter(s => s.contractId === c.id);
    const batchRows = contractSurcharges.filter(s => s.type === "tower_batch");
    let towerBatchSurcharges: TowerBatchSurcharges;
    if (batchRows.length > 0) {
      const getVal = (pattern: RegExp) => {
        const found = batchRows.find(r => pattern.test(r.description || ""));
        return found ? Number(found.amount) || 0 : 0;
      };
      towerBatchSurcharges = {
        tower1: getVal(/1\s*(tower|torre)/i),
        tower2: getVal(/2\s*(tower|torre)/i),
        tower3: getVal(/3\s*(tower|torre)/i),
        tower4: getVal(/4\s*(tower|torre)/i),
        towerOver4: getVal(/(>|\+|more|más|mayor)\s*4/i)
      };
    } else {
      // Standard industry defaults for tower batch surcharges (€/t applied strictly to plate steel)
      towerBatchSurcharges = {
        tower1: 80,
        tower2: 50,
        tower3: 30,
        tower4: 15,
        towerOver4: 0
      };
    }

    return {
      id: c.id,
      contractName: c.contractName || c.id,
      supplierName: c.supplierName || "",
      supplierCountry: c.supplierCountry || "",
      status: (c.status as "active" | "expired" | "negotiating" | "draft") || "active",
      year: Number(c.year) || new Date().getFullYear(),
      targetVolumeT: Number(c.targetVolumeT) || 0,
      consumedVolumeT: Number(c.consumedVolumeT) || 0,
      orderCutOffDate: c.orderCutOffDate?.toString() || "",
      paymentTerms: manufacturers.find(m => m.contractId === c.id)?.paymentTerms || undefined,
      productionTimeWeeks: Number(c.productionTimeWeeks) || 0,
      validFrom: c.validFrom || "",
      validUntil: c.validUntil || "",
      incoterm: c.globalIncoterm || "",
      portOfDestination: c.portOfDestination || "",
      handlingFeeRate: c.handlingFeeRate !== null && c.handlingFeeRate !== undefined ? Number(c.handlingFeeRate) : 0.02,
      additionalConditions: c.additionalConditions,
      plateConditions: {
        minThickness: Number(c.plateMinThickness) || 0,
        maxThickness: Number(c.plateMaxThickness) || 0,
        maxWidth: Number(c.plateMaxWidth) || 0,
        maxLength: Number(c.plateMaxLength) || 0,
        maxWeight: Number(c.plateMaxWeight) || 0,
        steelGrades: grades.filter(g => g.contractId === c.id).map(g => g.steelGrade || ""),
        flangeTypes: []
      },
      ...(() => {
        const contractPrices = prices.filter(p => p.contractId === c.id);
        const basePrices = contractPrices.filter(p => !p.type || p.type === "Base Price" || p.type === "Tower Model");
        return {
          currencies: (basePrices.length > 0 ? basePrices : contractPrices).map(p => ({
            currency: p.currency || "EUR",
            basePrice: Number(p.amount) || 0,
            type: p.type || "Base Price",
            conditions: p.conditions || "",
            incoterm: p.incoterm || ""
          }))
        };
      })(),
      primaryCurrency: prices.find(p => p.contractId === c.id)?.currency || "EUR",
      exchangeRate: Number(c.exchangeRate) || 1.0,
      allowedManufacturers: manufacturers.filter(m => m.contractId === c.id).map(m => ({
        manufacturerId: m.manufacturerName || "",
        manufacturerName: m.manufacturerName || "",
        region: m.region || "",
        paymentTerms: m.paymentTerms || "",
        incoterm: m.incoterm || "",
        freightCost: (m.freightCost !== null && m.freightCost !== undefined) ? Number(m.freightCost) : undefined,
        moq: (m.moq !== null && m.moq !== undefined) ? Number(m.moq) : undefined,
        moqT: (m.moq !== null && m.moq !== undefined) ? Number(m.moq) : undefined,
        transitTime: (m.transitTimeWeeks !== null && m.transitTimeWeeks !== undefined) ? Number(m.transitTimeWeeks) : undefined,
        transitTimeWeeks: (m.transitTimeWeeks !== null && m.transitTimeWeeks !== undefined) ? Number(m.transitTimeWeeks) : undefined
      })),
      monthlyQuotas: quotas.filter(q => q.contractId === c.id).map(q => ({
        month: q.month || "",
        maxTonnage: Number(q.maxTonnage) || 0,
        consumed: Number(q.consumed) || 0,
        regionScope: q.regionScope || "Global"
      })),
      surcharges: [
        ...allSurcharges.filter(s => s.contractId === c.id).map(s => ({
          id: s.id,
          type: s.type || "",
          description: s.description || "",
          isIndexed: s.isIndexed || false,
          currency: s.currency || "",
          amount: Number(s.amount) || 0,
          indexSource: s.indexSource || "",
          formula: s.formula || ""
        })),
        ...prices
          .filter(p => p.contractId === c.id && p.type && p.type !== "Base Price" && p.type !== "Tower Model")
          .map(p => ({
            id: p.id,
            type: p.type?.toLowerCase().replace(/ /g, "_") || "custom",
            description: `${p.type} ${p.conditions || ""}`.trim().replace(/^Quality Grade Grade:/i, "Quality Grade:"),
            isIndexed: false,
            currency: p.currency || "EUR",
            amount: Number(p.amount) || 0,
            indexSource: "",
            formula: ""
          }))
      ],
      towerBatchSurcharges,
      consumptionHistory: [],
      negotiations: allHistory.filter(h => h.contractId === c.id).map(h => ({
        id: h.id,
        date: h.date || "",
        year: Number(h.year) || new Date().getFullYear(),
        description: h.description || "",
        outcome: (h.outcome as "approved" | "rejected" | "pending") || "pending"
      }))
    };
  });
});

export const createSteelContract = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const id = data.id || `CTR-${data.year || new Date().getFullYear()}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;

  // 1. Insert main contract
  await db.insert(dbSteelContracts).values({
    id,
    contractName: data.contractName,
    supplierName: data.supplierName,
    supplierCountry: data.supplierCountry,
    status: data.status || "active",
    year: data.year,
    targetVolumeT: data.targetVolumeT,
    consumedVolumeT: 0,
    orderCutOffDate: data.orderCutOffDate,
    productionTimeWeeks: data.productionTimeWeeks,
    validFrom: data.validFrom,
    validUntil: data.validUntil,
    globalIncoterm: data.globalIncoterm,
    exchangeRate: Number(data.exchangeRate) || 1.0,
    additionalConditions: data.additionalConditions,
    plateMinThickness: data.plateConditions?.minThickness || 0,
    plateMaxThickness: data.plateConditions?.maxThickness || 0,
    plateMaxWidth: data.plateConditions?.maxWidth || 0,
    plateMaxLength: data.plateConditions?.maxLength || 0,
    plateMaxWeight: data.plateConditions?.maxWeight || 0,
  });

  // 2. Insert prices/currencies
  if (data.currencies && data.currencies.length > 0) {
    const pricesToInsert = data.currencies.map((p: any, i: number) => ({
      id: `${id}-P${i}`,
      contractId: id,
      type: p.type,
      currency: p.currency,
      amount: Number(p.basePrice) || 0,
      conditions: p.conditions,
      incoterm: p.incoterm
    }));
    await db.insert(dbSteelContractPrices).values(pricesToInsert);
  }

  // 3. Insert manufacturers
  if (data.allowedManufacturers && data.allowedManufacturers.length > 0) {
    const mToInsert = data.allowedManufacturers.map((m: any, i: number) => ({
      id: `${id}-M${i}`,
      contractId: id,
      region: m.region,
      manufacturerName: m.manufacturerId,
      paymentTerms: m.paymentTerms || data.paymentTerms || null,
      incoterm: m.incoterm,
      freightCost: Number(m.freightCost) || 0,
      moq: Number(m.moq) || 0,
      transitTimeWeeks: Number(m.transitTime) || 0
    }));
    await db.insert(dbSteelContractManufacturers).values(mToInsert);
  }

  // 4. Insert steel grades
  const gradesList = data.plateConditions?.steelGrades || data.plateConditions?.flangeTypes;
  if (gradesList && gradesList.length > 0) {
    const gToInsert = gradesList.map((g: string, i: number) => ({
      id: `${id}-G${i}`,
      contractId: id,
      steelGrade: g
    }));
    await db.insert(dbSteelContractGrades).values(gToInsert);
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
    await db.insert(dbSteelContractQuotas).values(qToInsert);
  }

  // 6. Insert tower batch surcharges
  if (data.towerBatchSurcharges) {
    const currency = data.currencies?.[0]?.currency || "EUR";
    const batchRows = [
      { desc: "1 Tower", amount: Number(data.towerBatchSurcharges.tower1) || 0 },
      { desc: "2 Towers", amount: Number(data.towerBatchSurcharges.tower2) || 0 },
      { desc: "3 Towers", amount: Number(data.towerBatchSurcharges.tower3) || 0 },
      { desc: "4 Towers", amount: Number(data.towerBatchSurcharges.tower4) || 0 },
      { desc: "> 4 Towers", amount: Number(data.towerBatchSurcharges.towerOver4) || 0 },
    ];
    await db.insert(dbSteelContractSurcharges).values(batchRows.map((b, idx) => ({
      id: `${id}-TB-${idx}`,
      contractId: id,
      type: "tower_batch",
      description: b.desc,
      amount: b.amount,
      currency,
      isIndexed: false,
    })));
  }

  // 7. Insert general surcharges
  if (data.surcharges && data.surcharges.length > 0) {
    const sToInsert = data.surcharges.map((s: any, idx: number) => ({
      id: `${id}-S${idx}-${Math.floor(Math.random() * 10000)}`,
      contractId: id,
      type: s.type || "other",
      description: s.description || "",
      isIndexed: s.isIndexed || false,
      currency: s.currency || data.currencies?.[0]?.currency || "EUR",
      amount: Number(s.amount) || 0,
      indexSource: s.indexSource || "",
      formula: s.formula || "",
    }));
    await db.insert(dbSteelContractSurcharges).values(sToInsert);
  }

  return { success: true, id };
});




export const getAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  const rules = await db.select().from(dbSteelAllocationRules);
  return rules;
});

export const saveAllocationRules = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
    // Delete all existing rules
    await db.delete(dbSteelAllocationRules);

    // Insert new rules
    if (data && data.length > 0) {
      const toInsert = data.map((r: any) => ({
        id: r.id || crypto.randomUUID(),
        towerManufacturerId: r.towerManufacturerId,
        contractId: r.contractId,
        priority: Number(r.priority)
      }));
      await db.insert(dbSteelAllocationRules).values(toInsert);
    }

    return { success: true };
  });


export const getSteelDemandProjects = createServerFn({ method: "GET" }).handler(async (): Promise<{ projects: any[]; contracts: any[] }> => {
  const projects = (await getMasterScheduleProjects()) as any[];
  const contracts = await getSteelContracts();
  const rules = await db.select().from(dbSteelAllocationRules);
  let savedManualAssignments: any[] = [];
  try {
    savedManualAssignments = await db.select().from(dbSteelProjectAssignments);
  } catch (err) {
    console.error("Error reading dbSteelProjectAssignments:", err);
  }

  // Assignment logic
  for (const project of projects) {
    let remainingTonnage = project.steelRequiredT;
    const assignments: { contractId: string, contractName?: string, tonnageAssigned: number, source?: string }[] = [];

    // 1. Process manual assignments first (manual priority!)
    const projManual = savedManualAssignments.filter(
      (sa: any) => sa.projectKey === project.id || sa.projectKey === project.projectId
    );
    for (const ma of projManual) {
      const contract = contracts.find(c => c.id === ma.contractId);
      const totalT = Number(project.numTowers) || 1;
      const tonnage = ((Number(ma.numTowersAssigned) || 0) / Math.max(1, totalT)) * (Number(project.steelRequiredT) || 0);
      const allocType: "contract" | "spot" = ma.allocationType === "spot" ? "spot" : "contract";
      assignments.push({
        contractId: ma.contractId,
        contractName: contract?.contractName || ma.contractId,
        tonnageAssigned: tonnage,
        source: allocType === "spot" ? "spot_manual" : "manual",
      });
      remainingTonnage = Math.max(0, remainingTonnage - tonnage);
      // Only contract allocations consume CRA volume; separate SPOT allocations do not deduct from contract capacity
      if (contract && allocType === "contract") {
        // @ts-ignore
        contract.allocatedVolumeT = (contract.allocatedVolumeT || 0) + tonnage;
      }
    }

    // 2. Assignment logic month by month (only on remaining tonnage)
    if (remainingTonnage > 0) {
      for (const exw of project.exworksSchedule) {
        let monthRemaining = exw.tonnage;

        const manufacturers = [project.supplier1Name, project.supplier2Name].filter(m => m && m !== "-");

        for (const mName of manufacturers) {
          if (monthRemaining <= 0) break;

          const matchingContracts = contracts.filter(c =>
            c.status === "active" &&
            c.allowedManufacturers.some(m => m.manufacturerId.toLowerCase() === mName.toLowerCase())
          );

          const mRules = rules.filter(r => (r.towerManufacturerId || "").toLowerCase() === mName.toLowerCase());

          matchingContracts.sort((a, b) => {
            // 1. Sort by best cost (lowest base price)
            const costA = a.currencies?.[0]?.basePrice || 999999;
            const costB = b.currencies?.[0]?.basePrice || 999999;

            if (costA !== costB) {
              return costA - costB;
            }

            // 2. Fallback to manual priority rules
            const ruleA = mRules.find(r => r.contractId === a.id);
            const ruleB = mRules.find(r => r.contractId === b.id);
            const priorityA = (ruleA && ruleA.priority != null) ? Number(ruleA.priority) : 999;
            const priorityB = (ruleB && ruleB.priority != null) ? Number(ruleB.priority) : 999;
            return priorityA - priorityB;
          });

          for (const contract of matchingContracts) {
            if (monthRemaining <= 0) break;

            // @ts-ignore - dynamic tracking property
            const currentAllocated = contract.allocatedVolumeT || 0;
            const contractAvailable = contract.targetVolumeT - contract.consumedVolumeT - currentAllocated;
            if (contractAvailable <= 0) continue;

            // Calculate departure month based on transit time
            const mData = contract.allowedManufacturers.find(m => m.manufacturerId.toLowerCase() === mName.toLowerCase());
            const transitTimeWeeks = mData?.transitTimeWeeks || 16;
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

            const existingAssignment = assignments.find(a => a.contractId === contract.id);
            if (existingAssignment) {
              existingAssignment.tonnageAssigned += assigned;
            } else {
              assignments.push({ contractId: contract.id, contractName: contract.contractName, tonnageAssigned: assigned });
            }

            monthRemaining -= assigned;
            remainingTonnage -= assigned;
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

    (project as any).contractAssignments = assignments;

    // Distinguish between pure SPOT (no contracts matched at all) vs SHORTFALL (contract matched but ran out of volume)
    const hasUnmetDemand = remainingTonnage > 0 && project.steelRequiredT > 0;

    (project as any).spotRequired = hasUnmetDemand && assignments.length === 0;
    (project as any).volumeShortfall = hasUnmetDemand && assignments.length > 0;
    (project as any).shortfallTonnage = hasUnmetDemand ? remainingTonnage : 0;
  }

  return { projects, contracts };
});

// Update Contract Endpoints
export const updateContractBaseInfo = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const updateFields: Record<string, any> = {};
  if (data.contractName !== undefined && String(data.contractName).trim()) {
    updateFields.contractName = String(data.contractName).trim();
  }
  if (data.status !== undefined) updateFields.status = data.status;
  if (data.year !== undefined) updateFields.year = Number(data.year) || undefined;
  if (data.validFrom !== undefined) updateFields.validFrom = data.validFrom;
  if (data.validUntil !== undefined) updateFields.validUntil = data.validUntil;
  if (data.globalIncoterm !== undefined) updateFields.globalIncoterm = data.globalIncoterm;
  if (data.additionalConditions !== undefined) updateFields.additionalConditions = data.additionalConditions;
  if (data.supplierName !== undefined) updateFields.supplierName = data.supplierName;
  if (data.supplierCountry !== undefined) updateFields.supplierCountry = data.supplierCountry;
  if (data.targetVolumeT !== undefined) updateFields.targetVolumeT = Number(data.targetVolumeT) || 0;
  if (data.productionTimeWeeks !== undefined) updateFields.productionTimeWeeks = Number(data.productionTimeWeeks) || 0;

  if (data.plateConditions) {
    if (data.plateConditions.minThickness !== undefined) updateFields.plateMinThickness = data.plateConditions.minThickness;
    if (data.plateConditions.maxThickness !== undefined) updateFields.plateMaxThickness = data.plateConditions.maxThickness;
    if (data.plateConditions.maxWidth !== undefined) updateFields.plateMaxWidth = data.plateConditions.maxWidth;
    if (data.plateConditions.maxLength !== undefined) updateFields.plateMaxLength = data.plateConditions.maxLength;
    if (data.plateConditions.maxWeight !== undefined) updateFields.plateMaxWeight = data.plateConditions.maxWeight;
  }

  if (Object.keys(updateFields).length > 0) {
    await db.update(dbSteelContracts).set(updateFields).where(eq(dbSteelContracts.id, data.id));
  }

  // Update Steel Grades if provided
  if (data.plateConditions?.steelGrades !== undefined && Array.isArray(data.plateConditions.steelGrades)) {
    await db.delete(dbSteelContractGrades).where(eq(dbSteelContractGrades.contractId, data.id));
    const cleanGrades: string[] = Array.from(new Set<string>(
      data.plateConditions.steelGrades
        .map((g: any) => (typeof g === "string" ? g.trim().toUpperCase() : ""))
        .filter((g: string): g is string => Boolean(g))
    ));
    if (cleanGrades.length > 0) {
      await db.insert(dbSteelContractGrades).values(
        cleanGrades.map((g: string, i: number) => ({
          id: `${data.id}-G${i}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          contractId: data.id,
          steelGrade: g
        }))
      );
    }
  }

  // Update Allowed Manufacturers if provided
  if (data.allowedManufacturers !== undefined && Array.isArray(data.allowedManufacturers)) {
    await db.delete(dbSteelContractManufacturers).where(eq(dbSteelContractManufacturers.contractId, data.id));
    if (data.allowedManufacturers.length > 0) {
      await db.insert(dbSteelContractManufacturers).values(
        data.allowedManufacturers.map((m: any, i: number) => ({
          id: `${data.id}-M${i}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          contractId: data.id,
          region: m.region || "Global",
          manufacturerName: m.manufacturerId || m.manufacturerName,
          paymentTerms: m.paymentTerms || null,
          incoterm: m.incoterm || null,
          freightCost: (m.freightCost !== undefined && m.freightCost !== null && m.freightCost !== "") ? Math.max(0, Number(m.freightCost)) : null,
          moq: (m.moq !== undefined && m.moq !== null && m.moq !== "") ? Math.max(0, Number(m.moq)) : ((m.moqT !== undefined && m.moqT !== null && m.moqT !== "") ? Math.max(0, Number(m.moqT)) : null),
          transitTimeWeeks: (m.transitTime !== undefined && m.transitTime !== null && m.transitTime !== "") ? Math.max(0, Number(m.transitTime)) : ((m.transitTimeWeeks !== undefined && m.transitTimeWeeks !== null && m.transitTimeWeeks !== "") ? Math.max(0, Number(m.transitTimeWeeks)) : null),
        }))
      );
    }
  }

  // Update Quotas if provided
  if (data.monthlyQuotas !== undefined && Array.isArray(data.monthlyQuotas)) {
    // Delete existing quotas
    await db.delete(dbSteelContractQuotas).where(eq(dbSteelContractQuotas.contractId, data.id));

    // Insert new quotas
    if (data.monthlyQuotas.length > 0) {
      await db.insert(dbSteelContractQuotas).values(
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

  // Update Prices / Currencies if provided
  if (data.currencies !== undefined && Array.isArray(data.currencies)) {
    await db.delete(dbSteelContractPrices).where(eq(dbSteelContractPrices.contractId, data.id));
    if (data.currencies.length > 0) {
      await db.insert(dbSteelContractPrices).values(
        data.currencies.map((p: any, i: number) => ({
          id: `${data.id}-P${i}-${Date.now()}`,
          contractId: data.id,
          currency: p.currency || "EUR",
          amount: Number(p.basePrice) || 0,
          type: p.type || "Base Price",
          conditions: p.conditions || "",
          incoterm: p.incoterm || ""
        }))
      );
    }
  }

  return { success: true };
});

export const addContractSurcharge = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-S${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbSteelContractSurcharges).values({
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
  await db.delete(dbSteelContractSurcharges).where(eq(dbSteelContractSurcharges.id, data.id));
  return { success: true };
});

export const addContractNegotiation = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  const newId = `${data.contractId}-H${Math.floor(Math.random() * 10000)}`;
  await db.insert(dbSteelContractHistory).values({
    id: newId,
    contractId: data.contractId,
    date: data.date,
    year: data.year,
    description: data.description,
    outcome: data.outcome
  });
  return { success: true };
});

export const updateContractGeneralSurcharges = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: { contractId: string, surcharges: any[] } }) => {
    // 1. Delete existing non-tower_batch surcharges for this contract
    await db.delete(dbSteelContractSurcharges)
      .where(
        and(
          eq(dbSteelContractSurcharges.contractId, data.contractId),
          or(
            isNull(dbSteelContractSurcharges.type),
            ne(dbSteelContractSurcharges.type, "tower_batch")
          )
        )
      );

    // 2. Insert updated surcharges
    if (data.surcharges && data.surcharges.length > 0) {
      await db.insert(dbSteelContractSurcharges).values(
        data.surcharges.map((s: any, idx: number) => ({
          id: s.id && !String(s.id).startsWith("temp-") ? s.id : `${data.contractId}-S${idx}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          contractId: data.contractId,
          type: s.type || "plate_technical",
          description: s.description || "",
          isIndexed: Boolean(s.isIndexed),
          currency: s.currency || "EUR",
          amount: Number(s.amount) || 0,
          indexSource: s.indexSource || null,
          formula: s.formula || null,
        }))
      );
    }
    return { success: true };
  });

export const updateContractTowerBatchSurcharges = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: { contractId: string, towerBatchSurcharges: TowerBatchSurcharges, currency?: string } }) => {
    // Delete existing tower_batch surcharges for this contract
    await db.delete(dbSteelContractSurcharges)
      .where(and(eq(dbSteelContractSurcharges.contractId, data.contractId), eq(dbSteelContractSurcharges.type, "tower_batch")));

    // Insert new 5 rows
    const curr = data.currency || "EUR";
    const entries = [
      { desc: "1 Tower", amount: Number(data.towerBatchSurcharges.tower1) || 0 },
      { desc: "2 Towers", amount: Number(data.towerBatchSurcharges.tower2) || 0 },
      { desc: "3 Towers", amount: Number(data.towerBatchSurcharges.tower3) || 0 },
      { desc: "4 Towers", amount: Number(data.towerBatchSurcharges.tower4) || 0 },
      { desc: "> 4 Towers", amount: Number(data.towerBatchSurcharges.towerOver4) || 0 },
    ];
    await db.insert(dbSteelContractSurcharges).values(entries.map((e, idx) => ({
      id: `${data.contractId}-TB-${idx}-${Math.floor(Math.random() * 10000)}`,
      contractId: data.contractId,
      type: "tower_batch",
      description: e.desc,
      amount: e.amount,
      currency: curr,
      isIndexed: false,
    })));
    return { success: true };
  });


// ---- EU country list for CBAM calculation (ISO2 codes) ----
const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE',
  'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'
]);

// Full country name → ISO2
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
    const rows = await db.select().from(dbSteelProjectAssignments);
    return rows;
  });

export const saveProjectAssignment = createServerFn({ method: "POST" })
  .inputValidator((d: {
    id?: string;
    projectKey: string;
    towerModel: string;
    towerManufacturer: string;
    towerManufacturerCountry: string;
    contractId: string;
    numTowersAssigned: number;
    supplierCountry: string;
    allocationType?: "contract" | "spot";
  }) => d)
  .handler(async ({ data }) => {
    const manufacturerISO2 = toISO2(data.towerManufacturerCountry);
    const supplierISO2 = toISO2(data.supplierCountry);
    const cbamApplies = !EU_COUNTRIES.has(supplierISO2) && EU_COUNTRIES.has(manufacturerISO2);
    const id = data.id || crypto.randomUUID();
    const allocationType = data.allocationType === "spot" ? "spot" : "contract";

    await db.delete(dbSteelProjectAssignments).where(
      eq(dbSteelProjectAssignments.id, id)
    );

    await db.insert(dbSteelProjectAssignments).values({
      id,
      projectKey: data.projectKey,
      towerModel: data.towerModel,
      towerManufacturer: data.towerManufacturer,
      towerManufacturerCountry: data.towerManufacturerCountry,
      contractId: data.contractId,
      numTowersAssigned: data.numTowersAssigned,
      allocationType,
      cbamApplies,
      cbamCost: null,
    });

    return { success: true, id, cbamApplies, allocationType };
  });

export const deleteProjectAssignment = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    await db.delete(dbSteelProjectAssignments).where(
      eq(dbSteelProjectAssignments.id, data.id)
    );
    return { success: true };
  });

export const updateCbamCost = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; cbamCost: number | null }) => d)
  .handler(async ({ data }) => {
    await db
      .update(dbSteelProjectAssignments)
      .set({ cbamCost: data.cbamCost })
      .where(eq(dbSteelProjectAssignments.id, data.id));
    return { success: true };
  });

export const deleteSteelContract = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }: { data: { id: string } }) => {
    try {
      await db.delete(dbSteelProjectAssignments).where(eq(dbSteelProjectAssignments.contractId, data.id));
      await db.delete(dbSteelAllocationRules).where(eq(dbSteelAllocationRules.contractId, data.id));
      await db.delete(dbSteelContractPrices).where(eq(dbSteelContractPrices.contractId, data.id));
      await db.delete(dbSteelContractManufacturers).where(eq(dbSteelContractManufacturers.contractId, data.id));
      await db.delete(dbSteelContractGrades).where(eq(dbSteelContractGrades.contractId, data.id));
      await db.delete(dbSteelContractQuotas).where(eq(dbSteelContractQuotas.contractId, data.id));
      await db.delete(dbSteelContractSurcharges).where(eq(dbSteelContractSurcharges.contractId, data.id));
      await db.delete(dbSteelContractHistory).where(eq(dbSteelContractHistory.contractId, data.id));
      await db.delete(dbSteelContracts).where(eq(dbSteelContracts.id, data.id));
      return { success: true };
    } catch (err: any) {
      console.error("Error deleting steel contract:", err);
      throw new Error(err?.message || "Error deleting contract");
    }
  });

export const updateSteelContractStatus = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; status: string }) => d)
  .handler(async ({ data }: { data: { id: string; status: string } }) => {
    try {
      await db.update(dbSteelContracts)
        .set({ status: data.status })
        .where(eq(dbSteelContracts.id, data.id));
      return { success: true };
    } catch (err: any) {
      console.error("Error updating steel contract status:", err);
      throw new Error(err?.message || "Error updating contract status");
    }
  });


