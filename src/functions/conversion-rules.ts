import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbConversionAllocationRules,
  dbConversionGsmRules,
  dbConversionProjects,
  dbMasterSchedule03Entrega,
} from "@/db/migrations/schema";
import { isNotNull, eq, or, isNull, sql } from "drizzle-orm";

export function normalizeCountryName(country: string | null | undefined): string {
  if (!country) return "";
  const trimmed = country.trim();
  const upper = trimmed.toUpperCase();
  if (upper === "ES") return "Spain";
  if (upper === "UK") return "United Kingdom";
  if (upper === "US" || upper === "USA") return "United States";
  if (upper === "CZ" || upper === "CZECH REP") return "Czech Republic";
  if (upper === "UAE") return "United Arab Emirates";
  if (upper === "KOREA" || upper === "KR") return "South Korea";
  return trimmed;
}

export const COUNTRY_REGIONS: Record<string, string> = {
  // European Union (27 EU Member States)
  Austria: "European Union",
  Belgium: "European Union",
  Bulgaria: "European Union",
  Croatia: "European Union",
  Cyprus: "European Union",
  "Czech Republic": "European Union",
  Denmark: "European Union",
  Estonia: "European Union",
  Finland: "European Union",
  France: "European Union",
  Germany: "European Union",
  Greece: "European Union",
  Hungary: "European Union",
  Ireland: "European Union",
  Italy: "European Union",
  Latvia: "European Union",
  Lithuania: "European Union",
  Luxembourg: "European Union",
  Malta: "European Union",
  Netherlands: "European Union",
  Poland: "European Union",
  Portugal: "European Union",
  Romania: "European Union",
  Slovakia: "European Union",
  Slovenia: "European Union",
  Spain: "European Union",
  Sweden: "European Union",
  ES: "European Union",

  // Non-EU Europe
  Albania: "Non-EU Europe",
  Bosnia: "Non-EU Europe",
  Montenegro: "Non-EU Europe",
  Norway: "Non-EU Europe",
  Serbia: "Non-EU Europe",
  Switzerland: "Non-EU Europe",
  Ukraine: "Non-EU Europe",
  "United Kingdom": "Non-EU Europe",

  // North America
  Canada: "North America",
  Mexico: "North America",
  "United States": "North America",

  // LATAM
  Argentina: "LATAM",
  Brazil: "LATAM",
  Chile: "LATAM",
  Colombia: "LATAM",
  Ecuador: "LATAM",
  Paraguay: "LATAM",
  Peru: "LATAM",
  Uruguay: "LATAM",

  // Asia & APAC
  Australia: "Asia & APAC",
  China: "Asia & APAC",
  India: "Asia & APAC",
  Indonesia: "Asia & APAC",
  Japan: "Asia & APAC",
  Malaysia: "Asia & APAC",
  "New Zealand": "Asia & APAC",
  Philippines: "Asia & APAC",
  Singapore: "Asia & APAC",
  "South Korea": "Asia & APAC",
  Taiwan: "Asia & APAC",
  Thailand: "Asia & APAC",
  Vietnam: "Asia & APAC",

  // MEA (Middle East & Africa)
  Egypt: "MEA",
  Israel: "MEA",
  Kenya: "MEA",
  Morocco: "MEA",
  Nigeria: "MEA",
  Qatar: "MEA",
  "Saudi Arabia": "MEA",
  "South Africa": "MEA",
  Turkey: "MEA",
  "United Arab Emirates": "MEA",
};

export const getConversionAllocationRules = createServerFn({ method: "GET" }).handler(async () => {
  return await db.select().from(dbConversionAllocationRules);
});

export const getDestinationCountries = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await db
    .select({ country: dbMasterSchedule03Entrega.country })
    .from(dbMasterSchedule03Entrega)
    .where(isNotNull(dbMasterSchedule03Entrega.country));

  const catalogCountries = Object.keys(COUNTRY_REGIONS);
  const combined = [...rows.map((r) => r.country), ...catalogCountries];

  const unique = Array.from(
    new Set(combined.map((c) => normalizeCountryName(c)).filter(Boolean))
  ) as string[];
  return unique.sort((a, b) => a.localeCompare(b));
});

export const updateConversionAllocationRules = createServerFn({ method: "POST" })
  .inputValidator(
    (
      rules: {
        towerManufacturerId: string;
        destinationCountry: string;
        priority: number;
      }[]
    ) => rules
  )
  .handler(async ({ data: rules }) => {
    await db.transaction(async (tx) => {
      // Delete all existing rules (a full replace makes it easier)
      await tx.delete(dbConversionAllocationRules);

      if (rules.length > 0) {
        const inserts = rules.map((r) => ({
          id: crypto.randomUUID(),
          towerManufacturerId: r.towerManufacturerId,
          destinationCountry: normalizeCountryName(r.destinationCountry),
          priority: r.priority,
        }));
        await tx.insert(dbConversionAllocationRules).values(inserts);
      }
    });

    return { success: true };
  });

export const getConversionGsmRules = createServerFn({ method: "GET" }).handler(async () => {
  return await db.select().from(dbConversionGsmRules);
});

export const updateConversionGsmRules = createServerFn({ method: "POST" })
  .inputValidator(
    (
      rules: {
        gsmId: string;
        gsmName: string;
        country: string;
        region?: string;
      }[]
    ) => rules
  )
  .handler(async ({ data: rules }) => {
    await db.transaction(async (tx) => {
      // 1. Clear existing GSM rules
      await tx.delete(dbConversionGsmRules);

      // 2. Insert new GSM rules (normalized countries)
      if (rules.length > 0) {
        const inserts = rules.map((r) => {
          const normCountry = normalizeCountryName(r.country);
          return {
            id: crypto.randomUUID(),
            gsmId: r.gsmId,
            gsmName: r.gsmName,
            country: normCountry,
            region: r.region || COUNTRY_REGIONS[normCountry] || null,
          };
        });
        await tx.insert(dbConversionGsmRules).values(inserts);
      }

      // 3. Map country (lower-cased) -> GSM Name
      const countryToGsm = new Map<string, string>();
      for (const r of rules) {
        const norm = normalizeCountryName(r.country).toLowerCase();
        countryToGsm.set(norm, r.gsmName);
      }

      // 4. Fetch all projects where gsmManualOverride is not true
      const projectsToUpdate = await tx
        .select({
          id: dbConversionProjects.id,
          location: dbConversionProjects.location,
          assignedGsm: dbConversionProjects.assignedGsm,
        })
        .from(dbConversionProjects)
        .where(
          or(
            isNull(dbConversionProjects.gsmManualOverride),
            eq(dbConversionProjects.gsmManualOverride, false)
          )
        );

      for (const p of projectsToUpdate) {
        const normCountry = normalizeCountryName(p.location).toLowerCase();
        const targetGsm = countryToGsm.get(normCountry) || null;
        if (p.assignedGsm !== targetGsm) {
          await tx
            .update(dbConversionProjects)
            .set({ assignedGsm: targetGsm })
            .where(eq(dbConversionProjects.id, p.id));
        }
      }
    });

    return { success: true, count: rules.length };
  });

export const getCountryProjectStats = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await db
    .select({
      country: dbConversionProjects.location,
      projectCount: sql<number>`count(distinct ${dbConversionProjects.id})::int`,
      wtgCount: sql<number>`coalesce(sum(${dbConversionProjects.qtyTowers}), 0)::int`,
    })
    .from(dbConversionProjects)
    .groupBy(dbConversionProjects.location);

  // Normalize any country codes like ES -> Spain and aggregate
  const normalizedMap = new Map<string, { country: string; projectCount: number; wtgCount: number }>();
  for (const r of rows) {
    if (!r.country) continue;
    const norm = normalizeCountryName(r.country);
    const existing = normalizedMap.get(norm);
    if (existing) {
      existing.projectCount += r.projectCount;
      existing.wtgCount += r.wtgCount;
    } else {
      normalizedMap.set(norm, {
        country: norm,
        projectCount: r.projectCount,
        wtgCount: r.wtgCount,
      });
    }
  }

  return Array.from(normalizedMap.values());
});
