import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dbInternalsTowers, dbInternalsTowerComponents, dbInternalsBomHistory, dbInternalsComponentCatalog } from "@/db/migrations/schema";
import crypto from "crypto";

export interface TowerComponentData {
  id?: string;
  name: string;
  category: string;
  qty: number;
  unit: string;
}

export interface TowerData {
  id?: string;
  model: string;
  platform: string;
  height: string;
  components: TowerComponentData[];
}

import { createServerFn } from "@tanstack/react-start";

export async function getTowersCatalogImpl(): Promise<TowerData[]> {
  try {
    const towers = await db.select().from(dbInternalsTowers);
    const components = await db.select().from(dbInternalsTowerComponents);

    const catalog: TowerData[] = towers.map((tower) => ({
    id: tower.id,
    model: tower.model,
    platform: tower.platform || "",
    height: tower.height || "",
    components: components
      .filter((c) => c.towerId === tower.id)
      .map((c) => ({
        id: c.id,
        name: c.name,
        category: c.category || "",
        qty: c.qty || 1,
        unit: c.unit || "Set",
      })),
  }));

    return catalog;
  } catch (error) {
    console.error("Database query failed for towers catalog, returning empty array:", error);
    return [];
  }
}

export const getTowersCatalog = createServerFn({ method: "GET" }).handler(getTowersCatalogImpl);

export const addTowerToCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: TowerData }) => {
  try {
    const towerId = crypto.randomUUID();
    await db.insert(dbInternalsTowers).values({
      id: towerId,
      model: data.model,
      platform: data.platform,
      height: data.height,
    });

    const rawComps = data.components ? [...data.components] : [];
    if (!rawComps.some((c) => c.name.trim().toUpperCase() === "ANCHOR CAGE")) {
      rawComps.unshift({
        name: "ANCHOR CAGE",
        category: "General",
        qty: 1,
        unit: "Set",
      });
    }

    if (rawComps.length > 0) {
      const componentsToInsert = rawComps.map((c) => ({
        id: crypto.randomUUID(),
        towerId,
        name: c.name,
        category: c.category,
        qty: c.qty,
        unit: c.unit,
      }));
      await db.insert(dbInternalsTowerComponents).values(componentsToInsert);
    }
    return { success: true, towerId };
  } catch (error: any) {
    console.error("Error adding tower:", error);
    return { success: false, error: error.message };
  }
});

export const updateTowerInCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { id: string; data: TowerData } }) => {
  const { id, data: towerData } = data;
  try {
    await db
      .update(dbInternalsTowers)
      .set({
        model: towerData.model,
        platform: towerData.platform,
        height: towerData.height,
      })
      .where(eq(dbInternalsTowers.id, id));

    // Delete existing components and re-insert
    await db.delete(dbInternalsTowerComponents).where(eq(dbInternalsTowerComponents.towerId, id));

    const rawComps = towerData.components ? [...towerData.components] : [];
    if (!rawComps.some((c) => c.name.trim().toUpperCase() === "ANCHOR CAGE")) {
      rawComps.unshift({
        name: "ANCHOR CAGE",
        category: "General",
        qty: 1,
        unit: "Set",
      });
    }

    if (rawComps.length > 0) {
      const componentsToInsert = rawComps.map((c) => ({
        id: crypto.randomUUID(),
        towerId: id,
        name: c.name,
        category: c.category,
        qty: c.qty,
        unit: c.unit,
      }));
      await db.insert(dbInternalsTowerComponents).values(componentsToInsert);
    }
    return { success: true };
  } catch (error: any) {
    console.error("Error updating tower:", error);
    return { success: false, error: error.message };
  }
});

export const deleteTowerFromCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data: id }: { data: string }) => {
  try {
    // The foreign key is set to CASCADE, but just in case, we can delete components first or rely on CASCADE.
    // Drizzle schema sets { onDelete: "cascade" }
    await db.delete(dbInternalsTowerComponents).where(eq(dbInternalsTowerComponents.towerId, id));
    await db.delete(dbInternalsTowers).where(eq(dbInternalsTowers.id, id));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

export const importBOM = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { inserts: any[]; updates: any[]; deletes: string[]; historyLog?: any[] } }) => {
  try {
    if (data.inserts.length > 0) {
      const componentsToInsert = data.inserts.map(c => ({
        id: crypto.randomUUID(),
        towerId: c.towerId,
        name: c.name,
        category: c.category,
        qty: c.qty,
        unit: c.unit
      }));
      await db.insert(dbInternalsTowerComponents).values(componentsToInsert);
    }

    for (const u of data.updates) {
      await db.update(dbInternalsTowerComponents)
        .set({
          name: u.name,
          category: u.category,
          qty: u.qty,
          unit: u.unit
        })
        .where(eq(dbInternalsTowerComponents.id, u.id));
    }

    if (data.deletes.length > 0) {
      for (const id of data.deletes) {
        await db.delete(dbInternalsTowerComponents).where(eq(dbInternalsTowerComponents.id, id));
      }
    }

    if (data.historyLog && data.historyLog.length > 0) {
      const historyToInsert = data.historyLog.map(h => ({
        id: crypto.randomUUID(),
        action: h.action,
        towerName: h.towerName,
        componentName: h.componentName,
        details: h.details
      }));
      await db.insert(dbInternalsBomHistory).values(historyToInsert);
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
});

export const getBomHistory = createServerFn({ method: "GET" })
  .handler(async () => {
    try {
      const history = await db.select().from(dbInternalsBomHistory).orderBy(desc(dbInternalsBomHistory.createdAt)).limit(200);
      return { success: true, history };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

export const getComponentCatalog = createServerFn({ method: "GET" })
  .handler(async () => {
    try {
      const catalog = await db.select().from(dbInternalsComponentCatalog).orderBy(dbInternalsComponentCatalog.name);
      return { success: true, catalog };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

export const addComponentToCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { name: string; category: string; defaultUnit: string; destination?: string } }) => {
    try {
      const n = data.name.trim().toUpperCase();
      const isDirectToSite = n === "ANCHOR CAGE" || n === "POWER CABLE (MV)" || n === "TOWER BOLTS" || n === "DAMPER";
      await db.insert(dbInternalsComponentCatalog).values({
        id: crypto.randomUUID(),
        name: data.name,
        category: data.category,
        defaultUnit: data.defaultUnit,
        destination: isDirectToSite ? "Direct to Site" : (data.destination || "Tower Manufacturer"),
      });
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

export const updateComponentInCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { id: string; name: string; category: string; defaultUnit: string; destination?: string } }) => {
    try {
      const oldComp = await db.select().from(dbInternalsComponentCatalog).where(eq(dbInternalsComponentCatalog.id, data.id)).limit(1);
      if (!oldComp.length) throw new Error("Component not found in catalog");
      const oldName = oldComp[0].name;
      const n = data.name.trim().toUpperCase();
      const isDirectToSite = n === "ANCHOR CAGE" || n === "POWER CABLE (MV)" || n === "TOWER BOLTS" || n === "DAMPER";

      await db.update(dbInternalsComponentCatalog)
        .set({
          name: data.name,
          category: data.category,
          defaultUnit: data.defaultUnit,
          destination: isDirectToSite ? "Direct to Site" : (data.destination || "Tower Manufacturer")
        })
        .where(eq(dbInternalsComponentCatalog.id, data.id));

      if (oldName) {
        // Cascade update in towers
        await db.update(dbInternalsTowerComponents)
          .set({
            name: data.name,
            category: data.category,
            unit: data.defaultUnit
          })
          .where(eq(dbInternalsTowerComponents.name, oldName));
          
        // Cascade update in history to keep references consistent
        await db.update(dbInternalsBomHistory)
          .set({ componentName: data.name })
          .where(eq(dbInternalsBomHistory.componentName, oldName));
      }

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });

export const deleteComponentFromCatalog = createServerFn({ method: "POST" }).inputValidator((d: any) => d as any).handler(async ({ data }: { data: { id: string } }) => {
    try {
      const comp = await db.select().from(dbInternalsComponentCatalog).where(eq(dbInternalsComponentCatalog.id, data.id)).limit(1);
      if (comp.length && comp[0].name.trim().toUpperCase() === "ANCHOR CAGE") {
        return { success: false, error: "ANCHOR CAGE is mandatory for all towers and cannot be deleted." };
      }
      await db.delete(dbInternalsComponentCatalog).where(eq(dbInternalsComponentCatalog.id, data.id));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message };
    }
  });
