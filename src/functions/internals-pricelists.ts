import { createServerFn } from "@tanstack/react-start";
import { eq, desc, sql } from "drizzle-orm";
import { z } from "zod";
import crypto from "crypto";
import { db } from "@/db";
import {
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbInternalsMarketIndices,
  dbInternalsTariffs,
  dbInternalsTowers,
  dbInternalsSuppliers,
  dbInternalsTowerBomItems,
  dbMasterSchedule03Entrega,
} from "@/db/migrations/schema";

// --- TYPES ---
export interface PricelistHeader {
  id: string;
  supplierId?: string | null;
  supplierName: string;
  supplierCountry?: string | null;
  category: string;
  year: number;
  round: string;
  currency: string;
  status: string;
  isAwarded: boolean;
  awardedSow: number;
  notes?: string | null;
  itemCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface PricelistItem {
  id: string;
  pricelistId: string;
  towerModel: string;
  fullTowerName?: string | null;
  componentName: string;
  sapCode?: string | null;
  nxDoc?: string | null;
  norm?: string | null;
  cuContentKg: number;
  hollowPrice: number;
  unitPriceExw?: number | null;
  freightCost?: number | null;
  tariffRate?: number | null;
  createdAt?: string | null;
}

export interface MarketIndex {
  id: string;
  name: string;
  rate: number;
  unit: string;
  source?: string | null;
  updatedAt?: string | null;
}

export interface ComparisonSupplierQuote {
  pricelistId: string;
  supplierName: string;
  supplierCountry: string;
  currency: string;
  round: string;
  hollowPrice: number;
  cuPrice: number;
  exwPrice: number;
  freight: number;
  tariffRate: number;
  tariffAmount: number;
  landedDap: number;
  isLowest: boolean;
  deltaPercent: number;
  isAwarded: boolean;
  awardedSow: number;
}

export interface ComparisonMatrixRow {
  towerModel: string;
  fullTowerName?: string | null;
  componentName: string;
  sapCode: string;
  nxDoc: string;
  norm: string;
  cuContentKg: number;
  flangeLocation?: string | null;
  quantity?: number;
  quotes: Record<string, ComparisonSupplierQuote>;
  lowestLandedPrice: number;
  lowestSupplier: string;
}

// --- ZOD SCHEMAS ---
const updateMarketIndexSchema = z.object({
  id: z.string(),
  rate: z.number().positive("La tasa debe ser mayor a 0"),
});

const updatePricelistItemSchema = z.object({
  id: z.string(),
  hollowPrice: z.number().nonnegative(),
  cuContentKg: z.number().nonnegative().optional(),
  sapCode: z.string().optional(),
  nxDoc: z.string().optional(),
  norm: z.string().optional(),
});

const updatePricelistMetaSchema = z.object({
  id: z.string(),
  round: z.string().optional(),
  status: z.string().optional(),
  isAwarded: z.boolean().optional(),
  awardedSow: z.number().min(0).max(1).optional(),
  notes: z.string().optional(),
});

export const createPricelistSchema = z.object({
  supplierId: z.string().optional(),
  supplierName: z.string().min(2, "El nombre de proveedor es obligatorio"),
  supplierCountry: z.string().optional().default("Germany"),
  category: z.string().default("LV-Cables"),
  year: z.number().default(2027),
  round: z.string().default("Round 1"),
  currency: z.string().default("EUR"),
  notes: z.string().optional(),
});

// --- SERVER FUNCTIONS ---

// 1. Get All Pricelists
export const getInternalsPricelists = createServerFn({ method: "GET" })
  .handler(async (): Promise<{ pricelists: PricelistHeader[]; categories: string[] }> => {
    try {
      const lists = await db
        .select({
          id: dbInternalsPricelists.id,
          supplierId: dbInternalsPricelists.supplierId,
          supplierName: dbInternalsPricelists.supplierName,
          supplierCountry: dbInternalsPricelists.supplierCountry,
          category: dbInternalsPricelists.category,
          year: dbInternalsPricelists.year,
          round: dbInternalsPricelists.round,
          currency: dbInternalsPricelists.currency,
          status: dbInternalsPricelists.status,
          isAwarded: dbInternalsPricelists.isAwarded,
          awardedSow: dbInternalsPricelists.awardedSow,
          notes: dbInternalsPricelists.notes,
          createdAt: dbInternalsPricelists.createdAt,
          updatedAt: dbInternalsPricelists.updatedAt,
          itemCount: sql<number>`cast(count(${dbInternalsPricelistItems.id}) as int)`,
        })
        .from(dbInternalsPricelists)
        .leftJoin(
          dbInternalsPricelistItems,
          eq(dbInternalsPricelistItems.pricelistId, dbInternalsPricelists.id)
        )
        .groupBy(dbInternalsPricelists.id)
        .orderBy(desc(dbInternalsPricelists.isAwarded), dbInternalsPricelists.supplierName);

      const categoriesResult = await db
        .selectDistinct({ category: dbInternalsPricelists.category })
        .from(dbInternalsPricelists);

      const standardCategories = [
        "LV-Cables",
        "MV-Cables",
        "Tower Bolts",
        "Cable Clamps",
        "Busbars",
        "Ladders & Lifts",
        "Internal Platforms",
        "Electrical & Lighting",
      ];

      const categories = Array.from(
        new Set([...standardCategories, ...categoriesResult.map((c) => c.category)])
      );

      const formatted: PricelistHeader[] = lists.map((l) => ({
        ...l,
        isAwarded: Boolean(l.isAwarded),
        awardedSow: Number(l.awardedSow || 0),
        itemCount: Number(l.itemCount || 0),
        createdAt: l.createdAt ? l.createdAt.toISOString() : null,
        updatedAt: l.updatedAt ? l.updatedAt.toISOString() : null,
      }));

      return { pricelists: formatted, categories };
    } catch (err) {
      console.error("Error fetching pricelists:", err);
      return { pricelists: [], categories: ["LV-Cables"] };
    }
  });

// 2. Get Items for a Specific Pricelist
export const getInternalsPricelistDetails = createServerFn({ method: "POST" })
  .inputValidator((d: { pricelistId: string }) => d)
  .handler(async ({ data }): Promise<{ header: PricelistHeader | null; items: PricelistItem[] }> => {
    try {
      const headerRows = await db
        .select()
        .from(dbInternalsPricelists)
        .where(eq(dbInternalsPricelists.id, data.pricelistId));

      if (!headerRows.length) return { header: null, items: [] };

      const h = headerRows[0];
      const itemsRows = await db
        .select()
        .from(dbInternalsPricelistItems)
        .where(eq(dbInternalsPricelistItems.pricelistId, data.pricelistId))
        .orderBy(dbInternalsPricelistItems.towerModel);

      const items: PricelistItem[] = itemsRows.map((it) => ({
        id: it.id,
        pricelistId: it.pricelistId || "",
        towerModel: it.towerModel,
        fullTowerName: it.fullTowerName || null,
        componentName: it.componentName,
        sapCode: it.sapCode,
        nxDoc: it.nxDoc,
        norm: it.norm,
        cuContentKg: Number(it.cuContentKg || 0),
        hollowPrice: Number(it.hollowPrice || 0),
        unitPriceExw: Number(it.unitPriceExw || 0),
        freightCost: Number(it.freightCost || 0),
        tariffRate: Number(it.tariffRate || 0),
        createdAt: it.createdAt ? it.createdAt.toISOString() : null,
      }));

      const header: PricelistHeader = {
        ...h,
        isAwarded: Boolean(h.isAwarded),
        awardedSow: Number(h.awardedSow || 0),
        itemCount: items.length,
        createdAt: h.createdAt ? h.createdAt.toISOString() : null,
        updatedAt: h.updatedAt ? h.updatedAt.toISOString() : null,
      };

      return { header, items };
    } catch (err) {
      console.error("Error fetching pricelist details:", err);
      return { header: null, items: [] };
    }
  });

// 3. Get Market Indices (Copper, Divisas)
export const getInternalsMarketIndices = createServerFn({ method: "GET" })
  .handler(async (): Promise<MarketIndex[]> => {
    try {
      const indices = await db.select().from(dbInternalsMarketIndices);
      return indices.map((idx) => ({
        id: idx.id,
        name: idx.name,
        rate: Number(idx.rate),
        unit: idx.unit,
        source: idx.source,
        updatedAt: idx.updatedAt ? idx.updatedAt.toISOString() : null,
      }));
    } catch (err) {
      console.error("Error fetching market indices:", err);
      return [];
    }
  });

// 4. Update Market Index (p. ej. Cobre LME o EUR/RMB)
export const updateInternalsMarketIndex = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => updateMarketIndexSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      await db
        .update(dbInternalsMarketIndices)
        .set({
          rate: data.rate,
          updatedAt: new Date(),
        })
        .where(eq(dbInternalsMarketIndices.id, data.id));

      return { success: true };
    } catch (err: any) {
      console.error("Error updating market index:", err);
      throw new Error("No se pudo actualizar el índice de mercado: " + err.message);
    }
  });

// 5. Get Comparison Matrix (Heart of Matrix View)
export const getInternalsComparisonMatrix = createServerFn({ method: "POST" })
  .inputValidator((d: {
    category?: string;
    destinationRegion?: string;
    copperRateOverride?: number;
    normFilter?: string;
  }) => d)
  .handler(async ({ data }): Promise<{
    rows: ComparisonMatrixRow[];
    suppliers: { name: string; country: string; isAwarded: boolean; awardedSow: number }[];
    currentCopperRate: number;
    destinationRegion: string;
  }> => {
    try {
      const category = data.category || "LV-Cables";
      const destRegion = data.destinationRegion || "DEU/DNK";

      // 1. Get current copper rate
      let copperRate = data.copperRateOverride;
      if (!copperRate) {
        const cuIndex = await db
          .select()
          .from(dbInternalsMarketIndices)
          .where(eq(dbInternalsMarketIndices.id, "copper_lme"));
        copperRate = cuIndex.length ? Number(cuIndex[0].rate) : 1245.55;
      }

      // 2. Get tariffs
      const tariffsRows = await db.select().from(dbInternalsTariffs);
      const tariffMap: Record<string, number> = {};
      for (const t of tariffsRows) {
        tariffMap[`${t.originCountry}_${t.destinationRegion}`] = Number(t.tariffRate);
      }

      // 3. Get pricelists for this category
      const pricelists = await db
        .select()
        .from(dbInternalsPricelists)
        .where(eq(dbInternalsPricelists.category, category));

      const supplierMetas: { name: string; country: string; isAwarded: boolean; awardedSow: number }[] = [];
      const plMap: Record<string, typeof dbInternalsPricelists.$inferSelect> = {};

      for (const pl of pricelists) {
        plMap[pl.id] = pl;
        if (!supplierMetas.some((s) => s.name === pl.supplierName)) {
          supplierMetas.push({
            name: pl.supplierName,
            country: pl.supplierCountry || "",
            isAwarded: Boolean(pl.isAwarded),
            awardedSow: Number(pl.awardedSow || 0),
          });
        }
      }

      // 4. Get items
      const items = await db
        .select()
        .from(dbInternalsPricelistItems);

      // Group items by towerModel
      const grouped: Record<string, ComparisonMatrixRow> = {};

      for (const it of items) {
        const pl = plMap[it.pricelistId || ""];
        if (!pl) continue;

        if (data.normFilter && it.norm && it.norm !== data.normFilter) {
          continue;
        }

        const key = `${it.towerModel}_${it.componentName}`;
        if (!grouped[key]) {
          grouped[key] = {
            towerModel: it.towerModel,
            fullTowerName: it.fullTowerName || null,
            componentName: it.componentName,
            sapCode: it.sapCode || "-",
            nxDoc: it.nxDoc || "-",
            norm: it.norm || "IEC",
            cuContentKg: Number(it.cuContentKg || 0),
            flangeLocation: it.flangeLocation || null,
            quantity: Number(it.quantity || 1),
            quotes: {},
            lowestLandedPrice: 0,
            lowestSupplier: "",
          };
        }

        const cuKg = Number(it.cuContentKg || 0);
        const hollow = Number(it.hollowPrice || 0);
        // Copper surcharge formula: (CU kg * rate €/100kg) / 100
        const cuPrice = Math.round((cuKg * copperRate) / 100 * 100) / 100;
        const exwPrice = Math.round((hollow + cuPrice) * 100) / 100;

        // Estimated freight based on category, origin & region
        let freight = 0;
        if (category === "Cable Clamps") {
          freight = 0.25;
        } else if (category === "Tower Bolts") {
          freight = 5.0;
        } else {
          const origin = pl.supplierCountry === "China" ? "CN" : pl.supplierCountry === "Poland" ? "PL" : "DE";
          if (origin === "CN") {
            freight = destRegion.includes("DE") || destRegion.includes("ES") ? 145 : 95;
          } else if (origin === "PL") {
            freight = destRegion.includes("DE") ? 45 : 75;
          } else {
            freight = 40;
          }
        }

        // Tariff
        const tariffKey = `${origin}_${destRegion}`;
        const tariffRate = tariffMap[tariffKey] ?? (origin === "CN" ? 0.037 : 0.0);
        const tariffAmount = Math.round(exwPrice * tariffRate * 100) / 100;
        const landedDap = Math.round((exwPrice + freight + tariffAmount) * 100) / 100;

        grouped[key].quotes[pl.supplierName] = {
          pricelistId: pl.id,
          supplierName: pl.supplierName,
          supplierCountry: pl.supplierCountry || "",
          currency: pl.currency,
          round: pl.round,
          hollowPrice: hollow,
          cuPrice,
          exwPrice,
          freight,
          tariffRate,
          tariffAmount,
          landedDap,
          isLowest: false,
          deltaPercent: 0,
          isAwarded: Boolean(pl.isAwarded),
          awardedSow: Number(pl.awardedSow || 0),
        };
      }

      // 5. Compute lowest and deltas
      const rows: ComparisonMatrixRow[] = Object.values(grouped);
      for (const r of rows) {
        let minPrice = Infinity;
        let minSup = "";

        for (const [sup, q] of Object.entries(r.quotes)) {
          if (q.landedDap > 0 && q.landedDap < minPrice) {
            minPrice = q.landedDap;
            minSup = sup;
          }
        }

        if (minPrice < Infinity) {
          r.lowestLandedPrice = minPrice;
          r.lowestSupplier = minSup;
          if (r.quotes[minSup]) {
            r.quotes[minSup].isLowest = true;
          }

          for (const q of Object.values(r.quotes)) {
            if (minPrice > 0) {
              q.deltaPercent = Math.round(((q.landedDap - minPrice) / minPrice) * 1000) / 10;
            }
          }
        }
      }

      // Sort rows by towerModel
      rows.sort((a, b) => a.towerModel.localeCompare(b.towerModel));

      return {
        rows,
        suppliers: supplierMetas,
        currentCopperRate: copperRate,
        destinationRegion: destRegion,
      };
    } catch (err) {
      console.error("Error generating comparison matrix:", err);
      return { rows: [], suppliers: [], currentCopperRate: 1245.55, destinationRegion: "DEU/DNK" };
    }
  });

// 6. Update Single Item Price
export const updateInternalsPricelistItem = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => updatePricelistItemSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const updateData: Record<string, any> = {
        hollowPrice: data.hollowPrice,
      };
      if (data.cuContentKg !== undefined) updateData.cuContentKg = data.cuContentKg;
      if (data.sapCode !== undefined) updateData.sapCode = data.sapCode;
      if (data.nxDoc !== undefined) updateData.nxDoc = data.nxDoc;
      if (data.norm !== undefined) updateData.norm = data.norm;

      await db
        .update(dbInternalsPricelistItems)
        .set(updateData)
        .where(eq(dbInternalsPricelistItems.id, data.id));

      return { success: true };
    } catch (err: any) {
      console.error("Error updating pricelist item:", err);
      throw new Error("Error al actualizar precio de la línea: " + err.message);
    }
  });

// 7. Update Pricelist Header Meta (Status, SOW, Round)
export const updateInternalsPricelistMeta = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => updatePricelistMetaSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const updateData: Record<string, any> = {
        updatedAt: new Date(),
      };
      if (data.round !== undefined) updateData.round = data.round;
      if (data.status !== undefined) updateData.status = data.status;
      if (data.isAwarded !== undefined) updateData.isAwarded = data.isAwarded;
      if (data.awardedSow !== undefined) updateData.awardedSow = data.awardedSow;
      if (data.notes !== undefined) updateData.notes = data.notes;

      await db
        .update(dbInternalsPricelists)
        .set(updateData)
        .where(eq(dbInternalsPricelists.id, data.id));

      return { success: true };
    } catch (err: any) {
      console.error("Error updating pricelist meta:", err);
      throw new Error("Error al actualizar la lista de precios: " + err.message);
    }
  });

// 8. Create New Pricelist Header
export const createInternalsPricelist = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => createPricelistSchema.parse(d))
  .handler(async ({ data }) => {
    try {
      const plId = `PL-${data.year}-${data.supplierName.toUpperCase().replace(/\s+/g, "_")}-${Date.now().toString().slice(-4)}`;
      await db.insert(dbInternalsPricelists).values({
        id: plId,
        supplierId: data.supplierId || null,
        supplierName: data.supplierName,
        supplierCountry: data.supplierCountry || "Germany",
        category: data.category,
        year: data.year,
        round: data.round,
        currency: data.currency,
        status: "negotiation",
        notes: data.notes,
      });

      // Find unique items from existing pricelists in this category to use as template
      const existingItems = await db
        .select({
          towerModel: dbInternalsPricelistItems.towerModel,
          componentName: dbInternalsPricelistItems.componentName,
          sapCode: dbInternalsPricelistItems.sapCode,
          nxDoc: dbInternalsPricelistItems.nxDoc,
          norm: dbInternalsPricelistItems.norm,
          cuContentKg: dbInternalsPricelistItems.cuContentKg,
        })
        .from(dbInternalsPricelistItems)
        .innerJoin(dbInternalsPricelists, eq(dbInternalsPricelistItems.pricelistId, dbInternalsPricelists.id))
        .where(eq(dbInternalsPricelists.category, data.category));

      const seen = new Set<string>();
      for (const item of existingItems) {
        const key = `${item.towerModel}__${item.componentName}`;
        if (!seen.has(key)) {
          seen.add(key);
          await db.insert(dbInternalsPricelistItems).values({
            id: crypto.randomUUID(),
            pricelistId: plId,
            towerModel: item.towerModel,
            componentName: item.componentName,
            sapCode: item.sapCode,
            nxDoc: item.nxDoc,
            norm: item.norm,
            cuContentKg: item.cuContentKg,
            hollowPrice: 0,
            freightCost: 0,
            tariffRate: 0,
          });
        }
      }

      return { success: true, id: plId };
    } catch (err: any) {
      console.error("Error creating pricelist:", err);
      throw new Error("No se pudo crear la lista de precios: " + err.message);
    }
  });

// 9. Get Internals Master Tower BOM Items
export const getInternalsTowerBom = createServerFn({ method: "POST" })
  .inputValidator((d: { category?: string; towerModel?: string; search?: string }) => d)
  .handler(async ({ data }) => {
    try {
      let items = await db.select().from(dbInternalsTowerBomItems);
      if (data.category) {
        items = items.filter(i => i.category === data.category);
      }
      if (data.towerModel) {
        items = items.filter(
          (i) =>
            i.towerModel === data.towerModel ||
            i.towerModelNormalized === data.towerModel ||
            i.fullTowerName === data.towerModel
        );
      }
      if (data.search) {
        const s = data.search.toLowerCase();
        items = items.filter(
          (i) =>
            i.componentName.toLowerCase().includes(s) ||
            (i.sapCode && i.sapCode.toLowerCase().includes(s)) ||
            (i.nxDoc && i.nxDoc.toLowerCase().includes(s)) ||
            i.towerModel.toLowerCase().includes(s) ||
            (i.fullTowerName && i.fullTowerName.toLowerCase().includes(s))
        );
      }
      return items;
    } catch (err: any) {
      console.error("Error fetching tower BOM:", err);
      return [];
    }
  });

