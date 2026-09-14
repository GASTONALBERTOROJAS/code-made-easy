import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db/index";
import { dbTowerBOM } from "@/db/migrations/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "crypto";

export const getTowerBOMs = createServerFn({ method: "GET" }).handler(async () => {
  const boms = await db.select().from(dbTowerBOM).orderBy(dbTowerBOM.towerType);
  return boms;
});

export const saveTowerBOM = createServerFn({ method: "POST" })
  .inputValidator((d: any) => d as any)
  .handler(async ({ data }: { data: any }) => {
  const { id, towerType, flangesWeightKg, doorFrameWeightKg } = data;
  const bomId = id || randomUUID();
  const existing = id ? await db.select().from(dbTowerBOM).where(eq(dbTowerBOM.id, id)) : [];
  const now = new Date().toISOString();

  if (existing.length > 0) {
    await db.update(dbTowerBOM)
      .set({ flangesWeightKg, doorFrameWeightKg, updatedAt: now })
      .where(eq(dbTowerBOM.id, id));
  } else {
    await db.insert(dbTowerBOM).values({
      id: bomId,
      towerType,
      flangesWeightKg,
      doorFrameWeightKg,
      updatedAt: now,
    });
  }
  return { success: true, id: bomId };
});

export const deleteTowerBOM = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data }: { data: { id: string } }) => {
  await db.delete(dbTowerBOM).where(eq(dbTowerBOM.id, data.id));
  return { success: true };
});
