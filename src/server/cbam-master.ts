import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { dbCbamEtsPrices, dbCbamParameters } from "@/db/migrations/schema";
import {
  DEFAULT_CBAM_ETS_PRICES,
  DEFAULT_CBAM_PARAMETERS,
  type CbamEtsPriceRow,
  type CbamParameterRow,
} from "@/lib/cbam-engine";

let cbamMasterEnsured = false;

export async function ensureCbamMasterSchema(): Promise<void> {
  if (cbamMasterEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_cbam_parameters" (
        "id" text PRIMARY KEY,
        "hs_code" text NOT NULL,
        "material_label" text NOT NULL,
        "country_code" text NOT NULL,
        "specific_embedded_emissions" real NOT NULL,
        "eu_benchmark" real NOT NULL,
        "foreign_carbon_price_eur" real NOT NULL DEFAULT 0,
        "source_note" text,
        "is_active" boolean NOT NULL DEFAULT true,
        "updated_at" text NOT NULL
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_cbam_ets_prices" (
        "period_key" text PRIMARY KEY,
        "year" integer NOT NULL,
        "period_type" text NOT NULL,
        "price_eur_per_tco2" real NOT NULL,
        "cbam_factor" real NOT NULL,
        "source_note" text,
        "updated_at" text NOT NULL
      )
    `);

    const now = new Date().toISOString();

    const paramCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dbCbamParameters);

    if ((paramCount[0]?.count ?? 0) === 0) {
      for (const p of DEFAULT_CBAM_PARAMETERS) {
        await db
          .insert(dbCbamParameters)
          .values({
            id: p.id,
            hsCode: p.hsCode,
            materialLabel: p.materialLabel,
            countryCode: p.countryCode,
            specificEmbeddedEmissions: p.specificEmbeddedEmissions,
            euBenchmark: p.euBenchmark,
            foreignCarbonPriceEur: p.foreignCarbonPriceEur,
            sourceNote: p.sourceNote ?? null,
            isActive: true,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    }

    const priceCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(dbCbamEtsPrices);

    if ((priceCount[0]?.count ?? 0) === 0) {
      for (const ep of DEFAULT_CBAM_ETS_PRICES) {
        await db
          .insert(dbCbamEtsPrices)
          .values({
            periodKey: ep.periodKey,
            year: ep.year,
            periodType: ep.periodType,
            priceEurPerTco2: ep.priceEurPerTco2,
            cbamFactor: ep.cbamFactor,
            sourceNote: ep.sourceNote ?? null,
            updatedAt: now,
          })
          .onConflictDoNothing();
      }
    }

    cbamMasterEnsured = true;
  } catch (err: unknown) {
    console.warn("[cbam] ensureCbamMasterSchema failed:", err instanceof Error ? err.message : String(err));
  }
}

export async function loadCbamMasterData(): Promise<{
  parameters: CbamParameterRow[];
  etsPrices: CbamEtsPriceRow[];
}> {
  await ensureCbamMasterSchema();
  try {
    const [paramRows, priceRows] = await Promise.all([
      db
        .select()
        .from(dbCbamParameters)
        .where(eq(dbCbamParameters.isActive, true))
        .orderBy(asc(dbCbamParameters.hsCode), asc(dbCbamParameters.countryCode)),
      db.select().from(dbCbamEtsPrices).orderBy(asc(dbCbamEtsPrices.periodKey)),
    ]);

    return {
      parameters:
        paramRows.length > 0
          ? paramRows.map((r) => ({
              id: r.id,
              hsCode: r.hsCode,
              materialLabel: r.materialLabel,
              countryCode: r.countryCode,
              specificEmbeddedEmissions: Number(r.specificEmbeddedEmissions),
              euBenchmark: Number(r.euBenchmark),
              foreignCarbonPriceEur: Number(r.foreignCarbonPriceEur),
              sourceNote: r.sourceNote,
            }))
          : DEFAULT_CBAM_PARAMETERS,
      etsPrices:
        priceRows.length > 0
          ? priceRows.map((r) => ({
              periodKey: r.periodKey,
              year: r.year,
              periodType: r.periodType,
              priceEurPerTco2: Number(r.priceEurPerTco2),
              cbamFactor: Number(r.cbamFactor),
              sourceNote: r.sourceNote,
            }))
          : DEFAULT_CBAM_ETS_PRICES,
    };
  } catch (err: unknown) {
    console.warn("[cbam] Falling back to default CBAM master data:", err instanceof Error ? err.message : String(err));
    return {
      parameters: DEFAULT_CBAM_PARAMETERS,
      etsPrices: DEFAULT_CBAM_ETS_PRICES,
    };
  }
}
