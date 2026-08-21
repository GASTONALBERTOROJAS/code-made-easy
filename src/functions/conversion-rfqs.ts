import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbConversionRfqs,
  dbConversionRfqBomItems,
  dbConversionRfqConversionItems,
  dbConversionRfqAuditLog,
} from "@/db/migrations/schema";
import { eq, desc } from "drizzle-orm";

export const getConversionRfqs = createServerFn({ method: "GET" }).handler(async () => {
  const rfqs = await db.select().from(dbConversionRfqs).orderBy(desc(dbConversionRfqs.createdAt));
  const bomItems = await db.select().from(dbConversionRfqBomItems);
  const convItems = await db.select().from(dbConversionRfqConversionItems);
  return rfqs.map((rfq) => ({
    id: rfq.id,
    project: rfq.project ?? "",
    manufacturer: rfq.manufacturerName ?? "",
    manufacturerId: rfq.manufacturerId ?? "",
    status: rfq.status ?? "Pendiente",
    capable: rfq.capable ?? null,
    date: rfq.date ?? "",
    rejectionReason: rfq.rejectionReason ?? undefined,
    model: rfq.model ?? "",
    qty: rfq.qty ?? 0,
    steel: rfq.steelTonnage ?? 0,
    flanges: rfq.flangesTonnage ?? 0,
    steelProvider: rfq.steelProvider ?? "",
    steelContract: rfq.steelContract ?? "",
    logisticsCostLadder: rfq.logisticsCostLadder ?? 0,
    logisticsCostPlatform: rfq.logisticsCostPlatform ?? 0,
    logisticsCostLift: rfq.logisticsCostLift ?? 0,
    consolidatedBOM: bomItems.filter((b) => b.rfqId === rfq.id).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map((b) => ({ id: b.id, name: b.name, type: b.type, qty: b.qty ?? 0, unitPrice: b.unitPrice ?? 0, totalPrice: b.totalPrice ?? 0, currency: b.currency ?? "EUR" })),
    conversionItems: convItems.filter((c) => c.rfqId === rfq.id).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)).map((c) => ({ id: c.id, name: c.name, cost: c.cost ?? 0 })),
  }));
});

export const createConversionRfq = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: any }) => {
  await db.insert(dbConversionRfqs).values({ id: data.id, project: data.project, manufacturerId: data.manufacturerId ?? null, manufacturerName: data.manufacturerName, status: "Pendiente", capable: null, date: new Date().toISOString().split("T")[0], model: data.model ?? null, qty: data.qty ?? 0, steelTonnage: data.steelTonnage ?? 0, flangesTonnage: data.flangesTonnage ?? 0, steelProvider: data.steelProvider ?? null, steelContract: data.steelContract ?? null, logisticsCostLadder: data.logisticsCostLadder ?? 0, logisticsCostPlatform: data.logisticsCostPlatform ?? 0, logisticsCostLift: data.logisticsCostLift ?? 0, createdAt: new Date().toISOString().split("T")[0] });
  if (data.bomItems?.length > 0) { await db.insert(dbConversionRfqBomItems).values(data.bomItems.map((b: any, i: number) => ({ id: b.id || crypto.randomUUID(), rfqId: data.id, name: b.name, type: b.type, qty: Number(b.qty) || 0, unitPrice: b.unitPrice ?? 0, totalPrice: b.totalPrice ?? 0, currency: b.currency ?? "EUR", sortOrder: i }))); }
  if (data.conversionItems?.length > 0) { await db.insert(dbConversionRfqConversionItems).values(data.conversionItems.map((c: any, i: number) => ({ id: c.id || crypto.randomUUID(), rfqId: data.id, name: c.name, cost: 0, sortOrder: i }))); }
  return { success: true, id: data.id };
});

export const submitRfqPortalQuote = createServerFn({ method: "POST" }).inputValidator((d: { rfqId: string; conversionItems: { id: string; cost: number }[] }) => d).handler(async ({ data }) => {
  await db.update(dbConversionRfqs).set({ status: "Cotizado", capable: true }).where(eq(dbConversionRfqs.id, data.rfqId));
  for (const item of data.conversionItems) { await db.update(dbConversionRfqConversionItems).set({ cost: item.cost }).where(eq(dbConversionRfqConversionItems.id, item.id)); }
  return { success: true };
});

export const updateRfqStatus = createServerFn({ method: "POST" }).inputValidator((d: { rfqId: string; status: string; rejectionReason?: string; capable?: boolean; awardedQty?: number; justification?: string }) => d).handler(async ({ data }) => {
  const updateData: any = { 
    status: data.status, 
    capable: data.capable ?? null, 
    rejectionReason: data.rejectionReason ?? null 
  };
  
  if (data.awardedQty !== undefined) {
    updateData.qty = data.awardedQty;
  }
  
  // If a justification is provided, it means this is an exceptional edit (e.g. unlocking an awarded RFQ)
  if (data.justification) {
    await db.insert(dbConversionRfqAuditLog).values({
      id: crypto.randomUUID(),
      rfqId: data.rfqId,
      action: "Status/Quantity Edit",
      newValue: `Status: ${data.status}, Qty: ${data.awardedQty ?? 'N/A'}`,
      justification: data.justification
    });
  }
  
  await db.update(dbConversionRfqs).set(updateData).where(eq(dbConversionRfqs.id, data.rfqId));
  return { success: true };
});

export const deleteConversionRfq = createServerFn({ method: "POST" }).inputValidator((d: { rfqId: string }) => d).handler(async ({ data }) => {
  await db.delete(dbConversionRfqs).where(eq(dbConversionRfqs.id, data.rfqId));
  return { success: true };
});
