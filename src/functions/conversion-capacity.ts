import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbConversionManufacturerCapacity, dbConversionProjectAssignments, dbConversionManufacturerLogisticsRoutes } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";

export const getConversionCapacities = createServerFn({ method: "GET" }).handler(async () => {
  const capacities = await db.select().from(dbConversionManufacturerCapacity);
  const towerAssignments = await db.select().from(dbConversionProjectAssignments).where(eq(dbConversionProjectAssignments.moduleType, "towers"));
  
  return capacities.map(cap => {
    const assignedTowers = towerAssignments
      .filter(a => a.contractId === cap.manufacturerId || a.supplierName === cap.manufacturerId)
      .reduce((sum, a) => sum + (a.assignedQty || 0), 0);
    return {
      ...cap,
      currentLoad: assignedTowers
    };
  });
});

export const updateConversionCapacity = createServerFn({ method: "POST" })
  .inputValidator((data: {
    manufacturerId: string;
    sectionsPerYear: number | null;
    sectionsPerWeek: number | null;
    maxThicknessH1500: number | null;
    maxThicknessH2000: number | null;
    maxThicknessH2500: number | null;
    maxThicknessH2700: number | null;
    maxThicknessH2970: number | null;
    maxTonnageTon: number | null;
    maxDiameterM: number | null;
    roadMaxWeightTon: number | null;
    roadMaxDiameterMm: number | null;
    roadMaxLengthM: number | null;
    canWeldS355Plus: boolean | null;
    transportToPort: string | null;
    distanceToPortKm: number | null;
    maxTransportLengthBottomM: number | null;
    maxTransportLengthTopMm: number | null;
    cuttingTablesQty: number | null;
    plasmaCuttingRangeMm: number | null;
    bendingMachinesQty: number | null;
    blastingCabinsQty: number | null;
    paintingCabinsQty: number | null;
    currentLoad?: number;
    notes: string | null;
  }) => data)
  .handler(async ({ data }) => {
    
    // We don't save currentLoad manually, as it's calculated dynamically
    const { currentLoad, ...saveData } = data;

    const existing = await db
      .select()
      .from(dbConversionManufacturerCapacity)
      .where(eq(dbConversionManufacturerCapacity.manufacturerId, data.manufacturerId));

    if (existing.length > 0) {
      await db
        .update(dbConversionManufacturerCapacity)
        .set({
          ...saveData,
          updatedAt: new Date(),
        })
        .where(eq(dbConversionManufacturerCapacity.manufacturerId, data.manufacturerId));
    } else {
      await db
        .insert(dbConversionManufacturerCapacity)
        .values({
          id: crypto.randomUUID(),
          ...saveData,
        });
    }

    return { success: true };
  });


export const getConversionLogisticsRoutes = createServerFn({ method: 'GET' }).handler(async () => {
  return await db.select().from(dbConversionManufacturerLogisticsRoutes);
});

export const saveConversionLogisticsRoute = createServerFn({ method: 'POST' })
  .inputValidator((data: { manufacturerId: string; transportMethod: string; distanceKm: number | null; maxLengthBottomM: number | null; maxLengthTopMm: number | null; }) => data)
  .handler(async ({ data }) => {
    await db.insert(dbConversionManufacturerLogisticsRoutes).values({
      id: crypto.randomUUID(),
      ...data
    });
    return { success: true };
  });

export const deleteConversionLogisticsRoute = createServerFn({ method: 'POST' })
  .inputValidator((data: { id: string; }) => data)
  .handler(async ({ data }) => {
    await db.delete(dbConversionManufacturerLogisticsRoutes).where(eq(dbConversionManufacturerLogisticsRoutes.id, data.id));
    return { success: true };
  });

