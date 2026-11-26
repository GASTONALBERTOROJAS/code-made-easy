import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbInternalsTariffs } from "@/db/migrations/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import type { InternalsTariff } from "@/lib/types";

// ============================================================
// ZOD VALIDATIONS
// ============================================================
export const tariffInputSchema = z.object({
  id: z.string().optional(),
  originCountry: z.string().min(2, "Origin country required (2-letter code)"),
  destinationRegion: z.string().min(2, "Destination region required"),
  tariffRate: z.number().min(0).max(1).default(0), // e.g. 0.037 (3.7%)
  antidumpingRate: z.number().min(0).max(1).default(0), // e.g. 0.12 (12%)
  customsFeesRate: z.number().min(0).max(1).default(0), // e.g. 0.015 (1.5%)
  componentCategory: z.string().nullable().optional(),
  commodityCode: z.string().nullable().optional(),
  notes: z.string().nullable().optional()
});

export type TariffInput = z.infer<typeof tariffInputSchema>;

// ============================================================
// GET ALL CUSTOMS TARIFFS & ANTIDUMPING RATES (MARÍA LUISA)
// ============================================================
export const getInternalsTariffs = createServerFn({ method: "GET" }).handler(
  async (): Promise<InternalsTariff[]> => {
    try {
      const records = await db.select().from(dbInternalsTariffs);
      return records.map(r => ({
        id: r.id,
        originCountry: r.originCountry,
        destinationRegion: r.destinationRegion,
        tariffRate: Number(r.tariffRate) || 0,
        antidumpingRate: Number(r.antidumpingRate) || 0,
        customsFeesRate: Number(r.customsFeesRate) || 0,
        componentCategory: r.componentCategory,
        commodityCode: r.commodityCode,
        notes: r.notes
      }));
    } catch (error) {
      console.error("Error fetching internals tariffs:", error);
      return [];
    }
  }
);

// ============================================================
// UPSERT TARIFF & ANTIDUMPING ENTRY
// ============================================================
export const upsertInternalsTariff = createServerFn({ method: "POST" })
  .inputValidator((d: any) => tariffInputSchema.parse(d))
  .handler(async ({ data }: { data: TariffInput }) => {
    try {
      const id = data.id || `TRF-${data.originCountry}-${data.destinationRegion}-${Date.now()}`;
      await db
        .insert(dbInternalsTariffs)
        .values({
          id,
          originCountry: data.originCountry.toUpperCase(),
          destinationRegion: data.destinationRegion,
          tariffRate: data.tariffRate,
          antidumpingRate: data.antidumpingRate,
          customsFeesRate: data.customsFeesRate,
          componentCategory: data.componentCategory || null,
          commodityCode: data.commodityCode || "8544.49",
          notes: data.notes || null
        })
        .onConflictDoUpdate({
          target: dbInternalsTariffs.id,
          set: {
            originCountry: data.originCountry.toUpperCase(),
            destinationRegion: data.destinationRegion,
            tariffRate: data.tariffRate,
            antidumpingRate: data.antidumpingRate,
            customsFeesRate: data.customsFeesRate,
            componentCategory: data.componentCategory || null,
            commodityCode: data.commodityCode || "8544.49",
            notes: data.notes || null
          }
        });

      return { success: true, id };
    } catch (error: any) {
      console.error("Error saving internals tariff:", error);
      throw new Error(error.message || "Failed to save customs tariff");
    }
  });

// ============================================================
// DELETE TARIFF ENTRY
// ============================================================
export const deleteInternalsTariff = createServerFn({ method: "POST" })
  .inputValidator((d: any) => z.object({ id: z.string() }).parse(d))
  .handler(async ({ data }: { data: { id: string } }) => {
    try {
      await db.delete(dbInternalsTariffs).where(eq(dbInternalsTariffs.id, data.id));
      return { success: true };
    } catch (error: any) {
      console.error("Error deleting internals tariff:", error);
      throw new Error(error.message || "Failed to delete tariff");
    }
  });

// ============================================================
// 3-LAYER LANDED COST SIMULATION (EXW + LOGISTICS + CUSTOMS)
// ============================================================
export const landedCostSimulationSchema = z.object({
  exwPricePerSet: z.number().min(0),
  quantitySets: z.number().min(1),
  logisticsCostPerSet: z.number().min(0),
  originCountry: z.string().min(2),
  destinationRegion: z.string().min(2),
  componentCategory: z.string().optional()
});

export const simulateInternalsLandedCost = createServerFn({ method: "POST" })
  .inputValidator((d: any) => landedCostSimulationSchema.parse(d))
  .handler(async ({ data }: { data: z.infer<typeof landedCostSimulationSchema> }) => {
    try {
      const tariffs = await db.select().from(dbInternalsTariffs);
      
      // Match specific or general tariff
      const match = tariffs.find(
        t =>
          t.originCountry.toUpperCase() === data.originCountry.toUpperCase() &&
          t.destinationRegion.toUpperCase() === data.destinationRegion.toUpperCase() &&
          (!data.componentCategory || !t.componentCategory || t.componentCategory === "All" || t.componentCategory === data.componentCategory)
      ) || tariffs.find(
        t =>
          t.originCountry.toUpperCase() === data.originCountry.toUpperCase() &&
          t.destinationRegion.toUpperCase() === data.destinationRegion.toUpperCase()
      );

      const tariffRate = match ? Number(match.tariffRate) : 0;
      const antidumpingRate = match ? Number(match.antidumpingRate) : 0;
      const customsFeesRate = match ? Number(match.customsFeesRate) : 0;

      // Layer 1: EXWORKS (Supply Contract)
      const totalExw = data.exwPricePerSet * data.quantitySets;

      // Layer 2: Logistics (Volume Discounted)
      const totalLogistics = data.logisticsCostPerSet * data.quantitySets;

      // Layer 3: Foreign Trade / Customs (María Luisa)
      const tariffAmount = totalExw * tariffRate;
      const antidumpingAmount = totalExw * antidumpingRate;
      const customsFeesAmount = totalExw * customsFeesRate;
      const totalCustoms = tariffAmount + antidumpingAmount + customsFeesAmount;

      const totalLandedCost = totalExw + totalLogistics + totalCustoms;
      const landedCostPerSet = totalLandedCost / data.quantitySets;

      return {
        matchedTariffId: match?.id || null,
        exwSubtotal: totalExw,
        exwPerSet: data.exwPricePerSet,
        logisticsSubtotal: totalLogistics,
        logisticsPerSet: data.logisticsCostPerSet,
        tariffRate,
        tariffAmount,
        antidumpingRate,
        antidumpingAmount,
        customsFeesRate,
        customsFeesAmount,
        totalCustoms,
        totalLandedCost,
        landedCostPerSet
      };
    } catch (error: any) {
      console.error("Error in landed cost simulation:", error);
      throw new Error(error.message || "Failed to simulate landed cost");
    }
  });
