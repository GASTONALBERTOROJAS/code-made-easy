import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  dbAwardingDecisions,
  dbCbamCertificatePurchases,
  dbCbamCustomsImports,
  dbCbamEtsPrices,
  dbCbamImportAllocations,
} from "@/db/migrations/schema";
import {
  getOfficialCbamFactor,
  lookupCbamParameter,
  type CbamEtsPriceRow,
  type CbamParameterRow,
} from "@/lib/cbam-engine";
import { ensureCbamMasterSchema, loadCbamMasterData } from "@/server/cbam-master";
import { getServerSessionUser } from "@/server/entra-auth";

export interface CbamImportAllocationDTO {
  id: string;
  importId: string;
  projectKey: string | null;
  projectName: string;
  manufacturerProjectCode: string | null;
  poNumbers: string | null;
  allocatedMassKg: number;
  allocatedSharePct: number;
  allocatedTco2: number;
  allocatedCostEur: number;
}

export interface CbamCustomsImportDTO {
  id: string;
  referenceNo: string;
  towerManufacturer: string;
  importDate: string | null;
  importMonth: string;
  importQuarter: string;
  importYear: number;
  materialSupplier: string;
  hsCodeFull: string;
  hsCodeCalc: string;
  countryCode: string;
  totalMassKg: number;
  specificEe: number;
  euBenchmark: number;
  cbamFactor: number;
  netFactorTco2PerTonne: number;
  foreignCarbonPriceEur: number;
  etsPriceEur: number;
  totalTco2: number;
  totalCostEur: number;
  documentNote: string | null;
  sourceBatch: string | null;
  uploadedBy: string | null;
  createdAt: string;
  allocations: CbamImportAllocationDTO[];
}

export interface CbamProjectRollupDTO {
  projectKey: string | null;
  projectName: string;
  manufacturerProjectCode: string | null;
  poNumbers: string | null;
  towerManufacturer: string;
  forecastYear: number | null;
  forecastEtsPriceEur: number | null;
  forecastTco2: number | null;
  forecastEur: number | null;
  actualMassTonnes: number;
  actualSteelTonnes: number;
  actualFlangeTonnes: number;
  actualOtherTonnes: number;
  actualTco2: number;
  actualEur: number;
  varianceEur: number | null;
  variancePct: number | null;
  varianceTco2: number | null;
  importCount: number;
  quarters: string[];
}

export interface CbamQuarterlySummaryDTO {
  quarter: string;
  year: number;
  importCount: number;
  massTonnes: number;
  totalTco2: number;
  actualLiabilityEur: number;
  avgEtsPriceEur: number;
  mandatory50Tco2: number;
  purchasedTco2: number;
  purchasedCostEur: number;
  shortfall50Tco2: number;
  shortfall50EstEur: number;
  reserve50Tco2: number;
  reserve50MtMEur: number;
}

export interface CbamCertificatePurchaseDTO {
  id: string;
  purchaseDate: string;
  year: number;
  quarter: string;
  towerManufacturer: string;
  certificatesTco2: number;
  unitPriceEur: number;
  totalCostEur: number;
  referenceNo: string | null;
  notes: string | null;
  recordedBy: string | null;
  createdAt: string;
}

export interface CbamControlDashboardData {
  imports: CbamCustomsImportDTO[];
  projectRollups: CbamProjectRollupDTO[];
  quarterlySummary: CbamQuarterlySummaryDTO[];
  certificatePurchases: CbamCertificatePurchaseDTO[];
  etsPrices: CbamEtsPriceRow[];
  parameters: CbamParameterRow[];
  markToMarketPriceEur: number;
  markToMarketPeriodKey: string;
  globalTotals: {
    importCount: number;
    projectCount: number;
    totalMassTonnes: number;
    totalTco2: number;
    totalActualEur: number;
    totalForecastEur: number;
    totalForecastTco2: number;
    matchedForecastEur: number;
    matchedActualEur: number;
    mandatory50Tco2: number;
    purchasedTco2: number;
    purchasedCostEur: number;
    shortfall50Tco2: number;
    shortfall50EstEur: number;
    reserve50Tco2: number;
    reserve50MtMEur: number;
  };
}

let cbamControlEnsured = false;

async function ensureCbamControlSchema(): Promise<void> {
  if (cbamControlEnsured) return;
  await ensureCbamMasterSchema();
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_cbam_customs_imports" (
        "id" text PRIMARY KEY,
        "reference_no" text NOT NULL,
        "tower_manufacturer" text NOT NULL,
        "import_date" text,
        "import_month" text NOT NULL,
        "import_quarter" text NOT NULL,
        "import_year" integer NOT NULL,
        "material_supplier" text NOT NULL,
        "hs_code_full" text NOT NULL,
        "hs_code_calc" text NOT NULL,
        "country_code" text NOT NULL,
        "total_mass_kg" real NOT NULL,
        "specific_ee" real NOT NULL,
        "eu_benchmark" real NOT NULL,
        "cbam_factor" real NOT NULL,
        "net_factor_tco2_per_tonne" real NOT NULL,
        "foreign_carbon_price_eur" real NOT NULL DEFAULT 0,
        "ets_price_eur" real NOT NULL,
        "total_tco2" real NOT NULL,
        "total_cost_eur" real NOT NULL,
        "document_note" text,
        "source_batch" text,
        "uploaded_by" text,
        "created_at" text NOT NULL,
        "updated_at" text NOT NULL
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_cbam_import_allocations" (
        "id" text PRIMARY KEY,
        "import_id" text NOT NULL,
        "project_key" text,
        "project_name" text NOT NULL,
        "manufacturer_project_code" text,
        "po_numbers" text,
        "allocated_mass_kg" real NOT NULL,
        "allocated_share_pct" real NOT NULL,
        "allocated_tco2" real NOT NULL,
        "allocated_cost_eur" real NOT NULL,
        "created_at" text NOT NULL
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_cbam_certificate_purchases" (
        "id" text PRIMARY KEY,
        "purchase_date" text NOT NULL,
        "year" integer NOT NULL,
        "quarter" text NOT NULL,
        "tower_manufacturer" text NOT NULL DEFAULT 'All / Nordex Consolidated',
        "certificates_tco2" real NOT NULL,
        "unit_price_eur" real NOT NULL,
        "total_cost_eur" real NOT NULL,
        "reference_no" text,
        "notes" text,
        "recorded_by" text,
        "created_at" text NOT NULL
      )
    `);

    cbamControlEnsured = true;
  } catch (err: unknown) {
    console.warn("[cbam] ensureCbamControlSchema failed:", err instanceof Error ? err.message : String(err));
  }
}

const MONTH_MAP: Record<string, { label: string; quarter: number }> = {
  januar: { label: "January", quarter: 1 },
  january: { label: "January", quarter: 1 },
  enero: { label: "January", quarter: 1 },
  jan: { label: "January", quarter: 1 },
  februar: { label: "February", quarter: 1 },
  february: { label: "February", quarter: 1 },
  febrero: { label: "February", quarter: 1 },
  feb: { label: "February", quarter: 1 },
  marts: { label: "March", quarter: 1 },
  march: { label: "March", quarter: 1 },
  marzo: { label: "March", quarter: 1 },
  märz: { label: "March", quarter: 1 },
  mar: { label: "March", quarter: 1 },
  april: { label: "April", quarter: 2 },
  abril: { label: "April", quarter: 2 },
  apr: { label: "April", quarter: 2 },
  maj: { label: "May", quarter: 2 },
  may: { label: "May", quarter: 2 },
  mayo: { label: "May", quarter: 2 },
  mai: { label: "May", quarter: 2 },
  juni: { label: "June", quarter: 2 },
  june: { label: "June", quarter: 2 },
  junio: { label: "June", quarter: 2 },
  jun: { label: "June", quarter: 2 },
  juli: { label: "July", quarter: 3 },
  july: { label: "July", quarter: 3 },
  julio: { label: "July", quarter: 3 },
  jul: { label: "July", quarter: 3 },
  august: { label: "August", quarter: 3 },
  agosto: { label: "August", quarter: 3 },
  aug: { label: "August", quarter: 3 },
  september: { label: "September", quarter: 3 },
  septiembre: { label: "September", quarter: 3 },
  sep: { label: "September", quarter: 3 },
  oktober: { label: "October", quarter: 4 },
  october: { label: "October", quarter: 4 },
  octubre: { label: "October", quarter: 4 },
  oct: { label: "October", quarter: 4 },
  november: { label: "November", quarter: 4 },
  noviembre: { label: "November", quarter: 4 },
  nov: { label: "November", quarter: 4 },
  december: { label: "December", quarter: 4 },
  diciembre: { label: "December", quarter: 4 },
  dezember: { label: "December", quarter: 4 },
  dec: { label: "December", quarter: 4 },
};

function normalizeMonthInfo(rawMonth: string, importDate?: string | null): { label: string; quarter: number } {
  const key = rawMonth.trim().toLowerCase();
  if (MONTH_MAP[key]) return MONTH_MAP[key];
  if (importDate) {
    const m = importDate.match(/^\d{4}-(\d{2})-/);
    if (m) {
      const monthNum = parseInt(m[1], 10);
      const names = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December",
      ];
      if (monthNum >= 1 && monthNum <= 12) {
        return { label: names[monthNum - 1], quarter: Math.ceil(monthNum / 3) };
      }
    }
  }
  return { label: rawMonth.trim() || "January", quarter: 1 };
}

function normalizeProjectKeyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/,\s*(de|ge|fr|at|es|dk|se|pl|uk)\b/gi, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveLatestMarkToMarketPrice(etsPrices: CbamEtsPriceRow[]): { price: number; periodKey: string } {
  // Prefer latest weekly 2027+ price if any exist, otherwise 2027-FORECAST, otherwise latest 2026 quarterly
  const weekly = etsPrices
    .filter((p) => p.periodType === "weekly")
    .sort((a, b) => b.periodKey.localeCompare(a.periodKey));
  if (weekly[0]) return { price: weekly[0].priceEurPerTco2, periodKey: weekly[0].periodKey };

  const forecast2027 = etsPrices.find((p) => p.periodKey === "2027-FORECAST");
  if (forecast2027) return { price: forecast2027.priceEurPerTco2, periodKey: forecast2027.periodKey };

  const sorted = [...etsPrices].sort((a, b) => b.periodKey.localeCompare(a.periodKey));
  if (sorted[0]) return { price: sorted[0].priceEurPerTco2, periodKey: sorted[0].periodKey };

  return { price: 85.0, periodKey: "2027-FORECAST" };
}

export const getCbamControlDashboard = createServerFn({ method: "GET" }).handler(
  async (): Promise<CbamControlDashboardData> => {
    await ensureCbamControlSchema();

    const [master, importRows, allocRows, purchaseRows, decisionRows] = await Promise.all([
      loadCbamMasterData(),
      db.select().from(dbCbamCustomsImports).orderBy(desc(dbCbamCustomsImports.importYear), asc(dbCbamCustomsImports.importQuarter), asc(dbCbamCustomsImports.referenceNo)),
      db.select().from(dbCbamImportAllocations),
      db.select().from(dbCbamCertificatePurchases).orderBy(desc(dbCbamCertificatePurchases.purchaseDate)),
      db.select().from(dbAwardingDecisions).catch(() => []),
    ]);

    const mtm = resolveLatestMarkToMarketPrice(master.etsPrices);

    const allocsByImport = new Map<string, CbamImportAllocationDTO[]>();
    for (const a of allocRows) {
      const list = allocsByImport.get(a.importId) || [];
      list.push({
        id: a.id,
        importId: a.importId,
        projectKey: a.projectKey ?? null,
        projectName: a.projectName,
        manufacturerProjectCode: a.manufacturerProjectCode ?? null,
        poNumbers: a.poNumbers ?? null,
        allocatedMassKg: Number(a.allocatedMassKg),
        allocatedSharePct: Number(a.allocatedSharePct),
        allocatedTco2: Number(a.allocatedTco2),
        allocatedCostEur: Number(a.allocatedCostEur),
      });
      allocsByImport.set(a.importId, list);
    }

    const imports: CbamCustomsImportDTO[] = importRows.map((r) => ({
      id: r.id,
      referenceNo: r.referenceNo,
      towerManufacturer: r.towerManufacturer,
      importDate: r.importDate ?? null,
      importMonth: r.importMonth,
      importQuarter: r.importQuarter,
      importYear: r.importYear,
      materialSupplier: r.materialSupplier,
      hsCodeFull: r.hsCodeFull,
      hsCodeCalc: r.hsCodeCalc,
      countryCode: r.countryCode,
      totalMassKg: Number(r.totalMassKg),
      specificEe: Number(r.specificEe),
      euBenchmark: Number(r.euBenchmark),
      cbamFactor: Number(r.cbamFactor),
      netFactorTco2PerTonne: Number(r.netFactorTco2PerTonne),
      foreignCarbonPriceEur: Number(r.foreignCarbonPriceEur),
      etsPriceEur: Number(r.etsPriceEur),
      totalTco2: Number(r.totalTco2),
      totalCostEur: Number(r.totalCostEur),
      documentNote: r.documentNote ?? null,
      sourceBatch: r.sourceBatch ?? null,
      uploadedBy: r.uploadedBy ?? null,
      createdAt: r.createdAt,
      allocations: allocsByImport.get(r.id) || [],
    }));

    const certificatePurchases: CbamCertificatePurchaseDTO[] = purchaseRows.map((p) => ({
      id: p.id,
      purchaseDate: p.purchaseDate,
      year: p.year,
      quarter: p.quarter,
      towerManufacturer: p.towerManufacturer,
      certificatesTco2: Number(p.certificatesTco2),
      unitPriceEur: Number(p.unitPriceEur),
      totalCostEur: Number(p.totalCostEur),
      referenceNo: p.referenceNo ?? null,
      notes: p.notes ?? null,
      recordedBy: p.recordedBy ?? null,
      createdAt: p.createdAt,
    }));

    // Build Project Rollups merging Awarding CBAM Forecasts + Actual Customs Allocations
    const rollupMap = new Map<string, CbamProjectRollupDTO>();

    for (const d of decisionRows) {
      if (d.cbamForecastEur === null || d.cbamForecastEur === undefined) continue;
      const normKey = normalizeProjectKeyName(d.projectName);
      rollupMap.set(normKey, {
        projectKey: d.projectKey,
        projectName: d.projectName,
        manufacturerProjectCode: null,
        poNumbers: null,
        towerManufacturer: d.awardedManufacturer || "Assigned Manufacturer",
        forecastYear: d.cbamForecastYear ?? null,
        forecastEtsPriceEur: d.cbamForecastEtsPriceEur !== null && d.cbamForecastEtsPriceEur !== undefined ? Number(d.cbamForecastEtsPriceEur) : null,
        forecastTco2: d.cbamForecastTco2 !== null && d.cbamForecastTco2 !== undefined ? Number(d.cbamForecastTco2) : null,
        forecastEur: Number(d.cbamForecastEur),
        actualMassTonnes: 0,
        actualSteelTonnes: 0,
        actualFlangeTonnes: 0,
        actualOtherTonnes: 0,
        actualTco2: 0,
        actualEur: 0,
        varianceEur: null,
        variancePct: null,
        varianceTco2: null,
        importCount: 0,
        quarters: [],
      });
    }

    const importById = new Map(imports.map((i) => [i.id, i]));
    const projectImportSets = new Map<string, Set<string>>();
    const projectQuarterSets = new Map<string, Set<string>>();

    for (const imp of imports) {
      for (const a of imp.allocations) {
        const normKey = normalizeProjectKeyName(a.projectName);
        let entry = rollupMap.get(normKey);
        if (!entry) {
          entry = {
            projectKey: a.projectKey,
            projectName: a.projectName,
            manufacturerProjectCode: a.manufacturerProjectCode,
            poNumbers: a.poNumbers,
            towerManufacturer: imp.towerManufacturer,
            forecastYear: null,
            forecastEtsPriceEur: null,
            forecastTco2: null,
            forecastEur: null,
            actualMassTonnes: 0,
            actualSteelTonnes: 0,
            actualFlangeTonnes: 0,
            actualOtherTonnes: 0,
            actualTco2: 0,
            actualEur: 0,
            varianceEur: null,
            variancePct: null,
            varianceTco2: null,
            importCount: 0,
            quarters: [],
          };
          rollupMap.set(normKey, entry);
        } else {
          if (!entry.manufacturerProjectCode && a.manufacturerProjectCode) {
            entry.manufacturerProjectCode = a.manufacturerProjectCode;
          }
          if (!entry.poNumbers && a.poNumbers) {
            entry.poNumbers = a.poNumbers;
          }
        }

        const tonnes = a.allocatedMassKg / 1000;
        entry.actualMassTonnes += tonnes;
        if (imp.hsCodeCalc.startsWith("7208")) {
          entry.actualSteelTonnes += tonnes;
        } else if (imp.hsCodeCalc.startsWith("7308")) {
          entry.actualFlangeTonnes += tonnes;
        } else {
          entry.actualOtherTonnes += tonnes;
        }
        entry.actualTco2 += a.allocatedTco2;
        entry.actualEur += a.allocatedCostEur;

        if (!projectImportSets.has(normKey)) projectImportSets.set(normKey, new Set());
        projectImportSets.get(normKey)!.add(imp.id);

        if (!projectQuarterSets.has(normKey)) projectQuarterSets.set(normKey, new Set());
        projectQuarterSets.get(normKey)!.add(imp.importQuarter);
      }
    }

    const projectRollups: CbamProjectRollupDTO[] = Array.from(rollupMap.entries())
      .map(([normKey, p]) => {
        const actualTco2 = Number(p.actualTco2.toFixed(2));
        const actualEur = Number(p.actualEur.toFixed(2));
        const hasForecast = p.forecastEur !== null && p.forecastEur > 0;
        const hasActual = actualEur > 0;
        const varianceEur = hasForecast && hasActual ? Number((actualEur - p.forecastEur!).toFixed(2)) : null;
        const variancePct =
          hasForecast && hasActual && p.forecastEur! > 0
            ? Number((((actualEur - p.forecastEur!) / p.forecastEur!) * 100).toFixed(1))
            : null;
        const varianceTco2 =
          p.forecastTco2 !== null && hasActual ? Number((actualTco2 - p.forecastTco2).toFixed(2)) : null;

        return {
          ...p,
          actualMassTonnes: Number(p.actualMassTonnes.toFixed(2)),
          actualSteelTonnes: Number(p.actualSteelTonnes.toFixed(2)),
          actualFlangeTonnes: Number(p.actualFlangeTonnes.toFixed(2)),
          actualOtherTonnes: Number(p.actualOtherTonnes.toFixed(2)),
          actualTco2,
          actualEur,
          varianceEur,
          variancePct,
          varianceTco2,
          importCount: projectImportSets.get(normKey)?.size ?? 0,
          quarters: Array.from(projectQuarterSets.get(normKey) ?? []).sort(),
        };
      })
      .sort((a, b) => Math.max(b.actualEur, b.forecastEur ?? 0) - Math.max(a.actualEur, a.forecastEur ?? 0));

    // Build Quarterly Summary (with 50% Mandatory Purchase vs 50% Mark-to-Market Reserve)
    const quarterMap = new Map<
      string,
      { year: number; importCount: number; massTonnes: number; totalTco2: number; actualLiabilityEur: number; purchasedTco2: number; purchasedCostEur: number }
    >();

    for (const imp of imports) {
      const q = imp.importQuarter;
      const existing = quarterMap.get(q) || {
        year: imp.importYear,
        importCount: 0,
        massTonnes: 0,
        totalTco2: 0,
        actualLiabilityEur: 0,
        purchasedTco2: 0,
        purchasedCostEur: 0,
      };
      existing.importCount += 1;
      existing.massTonnes += imp.totalMassKg / 1000;
      existing.totalTco2 += imp.totalTco2;
      existing.actualLiabilityEur += imp.totalCostEur;
      quarterMap.set(q, existing);
    }

    for (const p of certificatePurchases) {
      const existing = quarterMap.get(p.quarter) || {
        year: p.year,
        importCount: 0,
        massTonnes: 0,
        totalTco2: 0,
        actualLiabilityEur: 0,
        purchasedTco2: 0,
        purchasedCostEur: 0,
      };
      existing.purchasedTco2 += p.certificatesTco2;
      existing.purchasedCostEur += p.totalCostEur;
      quarterMap.set(p.quarter, existing);
    }

    const quarterlySummary: CbamQuarterlySummaryDTO[] = Array.from(quarterMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([quarter, d]) => {
        const mandatory50Tco2 = Number((d.totalTco2 * 0.5).toFixed(2));
        const shortfall50Tco2 = Number(Math.max(0, mandatory50Tco2 - d.purchasedTco2).toFixed(2));
        const reserve50Tco2 = Number((d.totalTco2 * 0.5).toFixed(2));
        return {
          quarter,
          year: d.year,
          importCount: d.importCount,
          massTonnes: Number(d.massTonnes.toFixed(2)),
          totalTco2: Number(d.totalTco2.toFixed(2)),
          actualLiabilityEur: Number(d.actualLiabilityEur.toFixed(2)),
          avgEtsPriceEur: d.totalTco2 > 0 ? Number((d.actualLiabilityEur / d.totalTco2).toFixed(2)) : 0,
          mandatory50Tco2,
          purchasedTco2: Number(d.purchasedTco2.toFixed(2)),
          purchasedCostEur: Number(d.purchasedCostEur.toFixed(2)),
          shortfall50Tco2,
          shortfall50EstEur: Number((shortfall50Tco2 * mtm.price).toFixed(2)),
          reserve50Tco2,
          reserve50MtMEur: Number((reserve50Tco2 * mtm.price).toFixed(2)),
        };
      });

    // Global totals
    const totalMassTonnes = Number((imports.reduce((s, i) => s + i.totalMassKg, 0) / 1000).toFixed(2));
    const totalTco2 = Number(imports.reduce((s, i) => s + i.totalTco2, 0).toFixed(2));
    const totalActualEur = Number(imports.reduce((s, i) => s + i.totalCostEur, 0).toFixed(2));
    const totalForecastEur = Number(projectRollups.reduce((s, p) => s + (p.forecastEur ?? 0), 0).toFixed(2));
    const totalForecastTco2 = Number(projectRollups.reduce((s, p) => s + (p.forecastTco2 ?? 0), 0).toFixed(2));
    const matchedProjects = projectRollups.filter((p) => p.forecastEur !== null && p.actualEur > 0);
    const matchedForecastEur = Number(matchedProjects.reduce((s, p) => s + (p.forecastEur ?? 0), 0).toFixed(2));
    const matchedActualEur = Number(matchedProjects.reduce((s, p) => s + p.actualEur, 0).toFixed(2));

    const mandatory50Tco2 = Number((totalTco2 * 0.5).toFixed(2));
    const purchasedTco2 = Number(certificatePurchases.reduce((s, p) => s + p.certificatesTco2, 0).toFixed(2));
    const purchasedCostEur = Number(certificatePurchases.reduce((s, p) => s + p.totalCostEur, 0).toFixed(2));
    const shortfall50Tco2 = Number(Math.max(0, mandatory50Tco2 - purchasedTco2).toFixed(2));
    const shortfall50EstEur = Number((shortfall50Tco2 * mtm.price).toFixed(2));
    const reserve50Tco2 = Number((totalTco2 * 0.5).toFixed(2));
    const reserve50MtMEur = Number((reserve50Tco2 * mtm.price).toFixed(2));

    // Reference check to avoid unused var warning
    void importById;

    return {
      imports,
      projectRollups,
      quarterlySummary,
      certificatePurchases,
      etsPrices: master.etsPrices,
      parameters: master.parameters,
      markToMarketPriceEur: mtm.price,
      markToMarketPeriodKey: mtm.periodKey,
      globalTotals: {
        importCount: imports.length,
        projectCount: projectRollups.length,
        totalMassTonnes,
        totalTco2,
        totalActualEur,
        totalForecastEur,
        totalForecastTco2,
        matchedForecastEur,
        matchedActualEur,
        mandatory50Tco2,
        purchasedTco2,
        purchasedCostEur,
        shortfall50Tco2,
        shortfall50EstEur,
        reserve50Tco2,
        reserve50MtMEur,
      },
    };
  }
);

const excelImportRowSchema = z.object({
  referenceNo: z.string().min(1),
  importMonth: z.string().min(1),
  importDate: z.string().optional().nullable(),
  materialSupplier: z.string().min(1),
  hsCodeFull: z.string().min(1),
  hsCodeCalc: z.string().min(1),
  countryCode: z.string().min(1),
  reportedTco2: z.number().nonnegative().optional().nullable(),
  reportedCostEur: z.number().nonnegative().optional().nullable(),
  allocations: z.array(
    z.object({
      projectName: z.string().min(1),
      manufacturerProjectCode: z.string().optional().nullable(),
      poNumbers: z.string().optional().nullable(),
      massKg: z.number().positive(),
    })
  ),
});

const importExcelBatchSchema = z.object({
  towerManufacturer: z.string().min(1),
  importYear: z.number().int().min(2026).max(2035),
  sourceBatch: z.string().min(1),
  replaceExistingManufacturerYear: z.boolean().default(true),
  rows: z.array(excelImportRowSchema).min(1),
});

export type ImportCbamExcelBatchInput = z.infer<typeof importExcelBatchSchema>;

export const importCbamExcelMatrix = createServerFn({ method: "POST" })
  .inputValidator((d: ImportCbamExcelBatchInput) => importExcelBatchSchema.parse(d))
  .handler(async ({ data }): Promise<{ importedCount: number; allocationCount: number; totalTco2: number; totalEur: number }> => {
    await ensureCbamControlSchema();
    const master = await loadCbamMasterData();
    const session = await getServerSessionUser();
    const uploadedBy = session.user ? `${session.user.name} (${session.user.email})` : "Financial Controlling";
    const now = new Date().toISOString();

    if (data.replaceExistingManufacturerYear) {
      const prevRows = await db
        .select({ id: dbCbamCustomsImports.id })
        .from(dbCbamCustomsImports)
        .where(
          and(
            eq(dbCbamCustomsImports.towerManufacturer, data.towerManufacturer),
            eq(dbCbamCustomsImports.importYear, data.importYear)
          )
        );
      if (prevRows.length > 0) {
        const prevIds = prevRows.map((r) => r.id);
        await db.delete(dbCbamImportAllocations).where(inArray(dbCbamImportAllocations.importId, prevIds));
        await db.delete(dbCbamCustomsImports).where(inArray(dbCbamCustomsImports.id, prevIds));
      }
    }

    const cbamFactor = getOfficialCbamFactor(data.importYear);
    let importedCount = 0;
    let allocationCount = 0;
    let batchTotalTco2 = 0;
    let batchTotalEur = 0;

    for (const row of data.rows) {
      const totalMassKg = row.allocations.reduce((s, a) => s + a.massKg, 0);
      if (totalMassKg <= 0) continue;

      const totalTonnes = totalMassKg / 1000;
      const monthInfo = normalizeMonthInfo(row.importMonth, row.importDate);
      const importQuarter = `${data.importYear}-Q${monthInfo.quarter}`;
      const param = lookupCbamParameter(row.hsCodeCalc, row.countryCode, master.parameters);
      const etsRow =
        master.etsPrices.find((p) => p.periodKey === importQuarter) ||
        master.etsPrices.find((p) => p.year === data.importYear) ||
        master.etsPrices[0];

      const formulaNetFactor = Math.max(0, Number((param.specificEmbeddedEmissions - param.euBenchmark * cbamFactor).toFixed(6)));
      const totalTco2 =
        row.reportedTco2 !== null && row.reportedTco2 !== undefined && row.reportedTco2 > 0
          ? Number(row.reportedTco2.toFixed(4))
          : Number((totalTonnes * formulaNetFactor).toFixed(4));

      const netFactor = totalTonnes > 0 ? Number((totalTco2 / totalTonnes).toFixed(6)) : formulaNetFactor;

      const etsPriceEur =
        row.reportedCostEur !== null &&
        row.reportedCostEur !== undefined &&
        row.reportedCostEur > 0 &&
        totalTco2 > 0
          ? Number((row.reportedCostEur / totalTco2).toFixed(2))
          : (etsRow?.priceEurPerTco2 ?? 82.32);

      const totalCostEur =
        row.reportedCostEur !== null && row.reportedCostEur !== undefined && row.reportedCostEur > 0
          ? Number(row.reportedCostEur.toFixed(2))
          : Number((totalTco2 * Math.max(0, etsPriceEur - param.foreignCarbonPriceEur)).toFixed(2));

      const importId = crypto.randomUUID();

      await db.insert(dbCbamCustomsImports).values({
        id: importId,
        referenceNo: row.referenceNo.trim(),
        towerManufacturer: data.towerManufacturer.trim(),
        importDate: row.importDate ?? null,
        importMonth: monthInfo.label,
        importQuarter,
        importYear: data.importYear,
        materialSupplier: row.materialSupplier.trim(),
        hsCodeFull: row.hsCodeFull.trim(),
        hsCodeCalc: row.hsCodeCalc.trim(),
        countryCode: row.countryCode.trim().toUpperCase(),
        totalMassKg: Number(totalMassKg.toFixed(2)),
        specificEe: param.specificEmbeddedEmissions,
        euBenchmark: param.euBenchmark,
        cbamFactor,
        netFactorTco2PerTonne: netFactor,
        foreignCarbonPriceEur: param.foreignCarbonPriceEur,
        etsPriceEur,
        totalTco2,
        totalCostEur,
        documentNote: null,
        sourceBatch: data.sourceBatch,
        uploadedBy,
        createdAt: now,
        updatedAt: now,
      });

      const allocValues = row.allocations.map((a) => {
        const share = a.massKg / totalMassKg;
        return {
          id: crypto.randomUUID(),
          importId,
          projectKey: null,
          projectName: a.projectName.trim(),
          manufacturerProjectCode: a.manufacturerProjectCode?.trim() || null,
          poNumbers: a.poNumbers?.trim() || null,
          allocatedMassKg: Number(a.massKg.toFixed(2)),
          allocatedSharePct: Number((share * 100).toFixed(2)),
          allocatedTco2: Number((totalTco2 * share).toFixed(4)),
          allocatedCostEur: Number((totalCostEur * share).toFixed(2)),
          createdAt: now,
        };
      });

      if (allocValues.length > 0) {
        await db.insert(dbCbamImportAllocations).values(allocValues);
        allocationCount += allocValues.length;
      }

      importedCount += 1;
      batchTotalTco2 += totalTco2;
      batchTotalEur += totalCostEur;
    }

    return {
      importedCount,
      allocationCount,
      totalTco2: Number(batchTotalTco2.toFixed(2)),
      totalEur: Number(batchTotalEur.toFixed(2)),
    };
  });

const manualImportSchema = z.object({
  referenceNo: z.string().trim().min(2, "MRN / Customs Reference is required"),
  towerManufacturer: z.string().trim().min(1, "Tower Manufacturer is required"),
  importDate: z.string().trim().min(8, "Import date (YYYY-MM-DD) is required"),
  materialSupplier: z.string().trim().min(1, "Material supplier is required"),
  hsCodeCalc: z.string().trim().min(4),
  hsCodeFull: z.string().trim().optional(),
  countryCode: z.string().trim().min(2).max(10),
  totalMassKg: z.number().positive("Mass (kg) must be greater than 0"),
  specificEeOverride: z.number().nonnegative().optional().nullable(),
  foreignCarbonPriceEur: z.number().nonnegative().default(0),
  etsPriceEurOverride: z.number().nonnegative().optional().nullable(),
  projectName: z.string().trim().min(1, "Project name is required"),
  manufacturerProjectCode: z.string().trim().optional(),
  poNumbers: z.string().trim().optional(),
  documentNote: z.string().trim().optional(),
});

export type CreateManualCbamImportInput = z.infer<typeof manualImportSchema>;

export const createManualCbamImport = createServerFn({ method: "POST" })
  .inputValidator((d: CreateManualCbamImportInput) => manualImportSchema.parse(d))
  .handler(async ({ data }): Promise<{ id: string; totalTco2: number; totalCostEur: number }> => {
    await ensureCbamControlSchema();
    const master = await loadCbamMasterData();
    const session = await getServerSessionUser();
    const uploadedBy = session.user ? `${session.user.name} (${session.user.email})` : "Financial Controlling";
    const now = new Date().toISOString();

    const yearMatch = data.importDate.match(/^(\d{4})-/);
    const importYear = yearMatch ? parseInt(yearMatch[1], 10) : 2026;
    const monthInfo = normalizeMonthInfo("", data.importDate);
    const importQuarter = `${importYear}-Q${monthInfo.quarter}`;
    const cbamFactor = getOfficialCbamFactor(importYear);

    const param = lookupCbamParameter(data.hsCodeCalc, data.countryCode, master.parameters);
    const specificEe =
      data.specificEeOverride !== null && data.specificEeOverride !== undefined && data.specificEeOverride > 0
        ? data.specificEeOverride
        : param.specificEmbeddedEmissions;
    const euBenchmark = param.euBenchmark;
    const netFactor = Math.max(0, Number((specificEe - euBenchmark * cbamFactor).toFixed(6)));

    const etsRow =
      master.etsPrices.find((p) => p.periodKey === importQuarter) ||
      master.etsPrices.find((p) => p.year === importYear) ||
      master.etsPrices[0];
    const etsPriceEur =
      data.etsPriceEurOverride !== null && data.etsPriceEurOverride !== undefined && data.etsPriceEurOverride > 0
        ? data.etsPriceEurOverride
        : (etsRow?.priceEurPerTco2 ?? 85.0);

    const tonnes = data.totalMassKg / 1000;
    const totalTco2 = Number((tonnes * netFactor).toFixed(4));
    const totalCostEur = Number((totalTco2 * Math.max(0, etsPriceEur - data.foreignCarbonPriceEur)).toFixed(2));
    const importId = crypto.randomUUID();

    await db.insert(dbCbamCustomsImports).values({
      id: importId,
      referenceNo: data.referenceNo,
      towerManufacturer: data.towerManufacturer,
      importDate: data.importDate,
      importMonth: monthInfo.label,
      importQuarter,
      importYear,
      materialSupplier: data.materialSupplier,
      hsCodeFull: data.hsCodeFull || data.hsCodeCalc,
      hsCodeCalc: data.hsCodeCalc,
      countryCode: data.countryCode.toUpperCase(),
      totalMassKg: Number(data.totalMassKg.toFixed(2)),
      specificEe,
      euBenchmark,
      cbamFactor,
      netFactorTco2PerTonne: netFactor,
      foreignCarbonPriceEur: data.foreignCarbonPriceEur,
      etsPriceEur,
      totalTco2,
      totalCostEur,
      documentNote: data.documentNote || null,
      sourceBatch: "Manual Entry",
      uploadedBy,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(dbCbamImportAllocations).values({
      id: crypto.randomUUID(),
      importId,
      projectKey: null,
      projectName: data.projectName,
      manufacturerProjectCode: data.manufacturerProjectCode || null,
      poNumbers: data.poNumbers || null,
      allocatedMassKg: Number(data.totalMassKg.toFixed(2)),
      allocatedSharePct: 100,
      allocatedTco2: totalTco2,
      allocatedCostEur: totalCostEur,
      createdAt: now,
    });

    return { id: importId, totalTco2, totalCostEur };
  });

const deleteImportSchema = z.object({ id: z.string().min(1) });

export const deleteCbamImport = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof deleteImportSchema>) => deleteImportSchema.parse(d))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    await ensureCbamControlSchema();
    await db.delete(dbCbamImportAllocations).where(eq(dbCbamImportAllocations.importId, data.id));
    await db.delete(dbCbamCustomsImports).where(eq(dbCbamCustomsImports.id, data.id));
    return { success: true };
  });

const purchaseCertificateSchema = z.object({
  purchaseDate: z.string().trim().min(8),
  year: z.number().int().min(2026).max(2035),
  quarter: z.string().trim().min(4),
  towerManufacturer: z.string().trim().default("All / Nordex Consolidated"),
  certificatesTco2: z.number().positive(),
  unitPriceEur: z.number().positive(),
  referenceNo: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

export type RecordCbamCertificatePurchaseInput = z.infer<typeof purchaseCertificateSchema>;

export const recordCbamCertificatePurchase = createServerFn({ method: "POST" })
  .inputValidator((d: RecordCbamCertificatePurchaseInput) => purchaseCertificateSchema.parse(d))
  .handler(async ({ data }): Promise<CbamCertificatePurchaseDTO> => {
    await ensureCbamControlSchema();
    const session = await getServerSessionUser();
    const recordedBy = session.user ? `${session.user.name}` : "Financial Controlling";
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const totalCostEur = Number((data.certificatesTco2 * data.unitPriceEur).toFixed(2));

    await db.insert(dbCbamCertificatePurchases).values({
      id,
      purchaseDate: data.purchaseDate,
      year: data.year,
      quarter: data.quarter,
      towerManufacturer: data.towerManufacturer || "All / Nordex Consolidated",
      certificatesTco2: Number(data.certificatesTco2.toFixed(2)),
      unitPriceEur: Number(data.unitPriceEur.toFixed(2)),
      totalCostEur,
      referenceNo: data.referenceNo || null,
      notes: data.notes || null,
      recordedBy,
      createdAt: now,
    });

    return {
      id,
      purchaseDate: data.purchaseDate,
      year: data.year,
      quarter: data.quarter,
      towerManufacturer: data.towerManufacturer || "All / Nordex Consolidated",
      certificatesTco2: Number(data.certificatesTco2.toFixed(2)),
      unitPriceEur: Number(data.unitPriceEur.toFixed(2)),
      totalCostEur,
      referenceNo: data.referenceNo || null,
      notes: data.notes || null,
      recordedBy,
      createdAt: now,
    };
  });

export const deleteCbamCertificatePurchase = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => z.object({ id: z.string().min(1) }).parse(d))
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    await ensureCbamControlSchema();
    await db.delete(dbCbamCertificatePurchases).where(eq(dbCbamCertificatePurchases.id, data.id));
    return { success: true };
  });

const upsertEtsPriceSchema = z.object({
  periodKey: z.string().trim().min(4),
  year: z.number().int().min(2026).max(2035),
  periodType: z.enum(["quarterly", "weekly", "forecast"]),
  priceEurPerTco2: z.number().positive(),
  sourceNote: z.string().trim().optional(),
});

export type UpsertCbamEtsPriceInput = z.infer<typeof upsertEtsPriceSchema>;

export const upsertCbamEtsPrice = createServerFn({ method: "POST" })
  .inputValidator((d: UpsertCbamEtsPriceInput) => upsertEtsPriceSchema.parse(d))
  .handler(async ({ data }): Promise<CbamEtsPriceRow> => {
    await ensureCbamControlSchema();
    const now = new Date().toISOString();
    const cbamFactor = getOfficialCbamFactor(data.year);

    const existing = await db
      .select()
      .from(dbCbamEtsPrices)
      .where(eq(dbCbamEtsPrices.periodKey, data.periodKey))
      .limit(1);

    if (existing.length > 0) {
      await db
        .update(dbCbamEtsPrices)
        .set({
          year: data.year,
          periodType: data.periodType,
          priceEurPerTco2: Number(data.priceEurPerTco2.toFixed(2)),
          cbamFactor,
          sourceNote: data.sourceNote || existing[0].sourceNote,
          updatedAt: now,
        })
        .where(eq(dbCbamEtsPrices.periodKey, data.periodKey));
    } else {
      await db.insert(dbCbamEtsPrices).values({
        periodKey: data.periodKey,
        year: data.year,
        periodType: data.periodType,
        priceEurPerTco2: Number(data.priceEurPerTco2.toFixed(2)),
        cbamFactor,
        sourceNote: data.sourceNote || null,
        updatedAt: now,
      });
    }

    return {
      periodKey: data.periodKey,
      year: data.year,
      periodType: data.periodType,
      priceEurPerTco2: Number(data.priceEurPerTco2.toFixed(2)),
      cbamFactor,
      sourceNote: data.sourceNote || null,
    };
  });
