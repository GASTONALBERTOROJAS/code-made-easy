import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { dbConversionAllocationRules, dbMasterSchedule03Entrega } from "@/db/migrations/schema";
import { isNotNull } from "drizzle-orm";

export const getConversionAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  return await db.select().from(dbConversionAllocationRules);
});

export const getDestinationCountries = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await db
    .select({ country: dbMasterSchedule03Entrega.country })
    .from(dbMasterSchedule03Entrega)
    .where(isNotNull(dbMasterSchedule03Entrega.country));
  const unique = Array.from(new Set(rows.map(r => r.country).filter(Boolean))) as string[];
  return unique.sort();
});

export const updateConversionAllocationRules = createServerFn({ method: "POST" })
  .inputValidator((rules: {
    towerManufacturerId: string;
    destinationCountry: string;
    priority: number;
  }[]) => rules)
  .handler(async ({ data: rules }) => {

  await db.transaction(async (tx) => {
    // Delete all existing rules (a full replace makes it easier)
    await tx.delete(dbConversionAllocationRules);
    
    if (rules.length > 0) {
      const inserts = rules.map(r => ({
        id: crypto.randomUUID(),
        towerManufacturerId: r.towerManufacturerId,
        destinationCountry: r.destinationCountry,
        priority: r.priority,
      }));
      await tx.insert(dbConversionAllocationRules).values(inserts);
    }
  });

  return { success: true };
});
