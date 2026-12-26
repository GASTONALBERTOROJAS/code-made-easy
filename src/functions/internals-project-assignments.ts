import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbInternalsPricelists,
  dbInternalsPricelistItems,
  dbInternalsMarketIndices,
  dbInternalsLogisticsContracts,
  dbInternalsLogisticsTiers,
  dbInternalsComponentAssignments,
  dbInternalsAnchorCageFetMap,
} from "@/db/migrations/schema";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import tcoCatalogJson from "@/lib/tco/tco_project_catalog.json";
import type {
  CatalogAnchorCageFetEntry,
  CatalogLogisticsAgreement,
  CatalogPricelistOption,
  FxRatesConfig,
  SavedComponentAssignment,
} from "@/lib/internals-assignment-engine";
import {
  extractNormalizedTcoServiceLiftOptions,
  normalizeTcoServiceLiftSupplier,
  type ServiceLiftTcoProjectInput,
} from "@/lib/service-lift-configs";

let componentAssignmentsTableEnsured = false;

async function ensureComponentAssignmentsTable(): Promise<void> {
  if (componentAssignmentsTableEnsured) return;
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_internals_component_assignments" (
        "id" text PRIMARY KEY,
        "project_id" text NOT NULL,
        "tower_model" text NOT NULL,
        "component_name" text NOT NULL,
        "category" text NOT NULL,
        "delivery_destination" text NOT NULL DEFAULT 'Tower Manufacturer',
        "pricelist_id" text NOT NULL,
        "supplier_name" text NOT NULL,
        "incoterm" text DEFAULT 'FCA',
        "sets_assigned" bigint NOT NULL,
        "material_cost_per_set" real NOT NULL DEFAULT 0,
        "logistics_contract_id" text,
        "logistics_provider" text,
        "logistics_destination" text,
        "logistics_tier_label" text,
        "logistics_cost_per_set" real NOT NULL DEFAULT 0,
        "has_logistics_agreement" boolean NOT NULL DEFAULT false,
        "confirmed_without_logistics" boolean NOT NULL DEFAULT false,
        "total_unit_cost" real NOT NULL DEFAULT 0,
        "total_lot_cost" real NOT NULL DEFAULT 0,
        "currency" text NOT NULL DEFAULT 'EUR',
        "status" text NOT NULL DEFAULT 'validated',
        "created_at" timestamp DEFAULT now(),
        "updated_at" timestamp DEFAULT now()
      )
    `);
    componentAssignmentsTableEnsured = true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[internals-project-assignments] Could not ensure table:", msg);
  }
}

export interface InternalsAssignmentCatalogData {
  copperLmeEurPerKg: number;
  fxRates: FxRatesConfig;
  pricelists: CatalogPricelistOption[];
  logisticsAgreements: CatalogLogisticsAgreement[];
  anchorCageFetMap: CatalogAnchorCageFetEntry[];
  componentAssignments: SavedComponentAssignment[];
  tcoDoorByProjectKey: Record<string, string>;
  tcoDoorByProjectName: Record<string, string>;
  tcoLiftByProjectKey: Record<string, ServiceLiftTcoProjectInput>;
  tcoLiftByProjectName: Record<string, ServiceLiftTcoProjectInput>;
}

export const getInternalsAssignmentCatalog = createServerFn({ method: "GET" }).handler(
  async (): Promise<InternalsAssignmentCatalogData> => {
    await ensureComponentAssignmentsTable();

    const [
      pricelistsRows,
      pricelistItemsRows,
      indicesRows,
      logisticsRows,
      logisticsTiersRows,
      fetMapRows,
      savedRows,
    ] = await Promise.all([
      db.select().from(dbInternalsPricelists).orderBy(asc(dbInternalsPricelists.category), asc(dbInternalsPricelists.supplierName)),
      db.select().from(dbInternalsPricelistItems),
      db.select().from(dbInternalsMarketIndices),
      db.select().from(dbInternalsLogisticsContracts).orderBy(asc(dbInternalsLogisticsContracts.supplierName)),
      db.select().from(dbInternalsLogisticsTiers).orderBy(asc(dbInternalsLogisticsTiers.minQuantity)),
      db.select().from(dbInternalsAnchorCageFetMap).orderBy(asc(dbInternalsAnchorCageFetMap.towerModel)).catch(() => []),
      db.select().from(dbInternalsComponentAssignments),
    ]);

    const copperRow = indicesRows.find(
      (idx) => idx.id === "copper_lme" || idx.name.toLowerCase().includes("copper")
    );
    const eurUsdRow = indicesRows.find((idx) => idx.id === "eur_usd");
    const eurCnyRow = indicesRows.find((idx) => idx.id === "eur_rmb");
    const logisticsUsdEurRow = indicesRows.find((idx) => idx.id === "logistics_usd_eur");
    const copperLmeEurPerKg = copperRow ? Number(copperRow.rate) / 100 : 8.5;
    const fxRates: FxRatesConfig = {
      eurUsd: eurUsdRow && Number(eurUsdRow.rate) > 0 ? Number(eurUsdRow.rate) : 1.16,
      eurCny: eurCnyRow && Number(eurCnyRow.rate) > 0 ? Number(eurCnyRow.rate) : 7.9,
      logisticsUsdEur:
        logisticsUsdEurRow && Number(logisticsUsdEurRow.rate) > 0
          ? Number(logisticsUsdEurRow.rate)
          : null,
    };

    const itemsByPricelist = new Map<string, CatalogPricelistOption["items"]>();
    for (const item of pricelistItemsRows) {
      if (!item.pricelistId) continue;
      const arr = itemsByPricelist.get(item.pricelistId) || [];
      arr.push({
        towerModel: item.towerModel || "",
        fullTowerName: item.fullTowerName || null,
        componentName: item.componentName || "",
        cuContentKg: Number(item.cuContentKg) || 0,
        hollowPrice: Number(item.hollowPrice) || 0,
        unitPriceExw: item.unitPriceExw !== null ? Number(item.unitPriceExw) : null,
        fcaPrice: item.fcaPrice !== null ? Number(item.fcaPrice) : null,
        freightCost: Number(item.freightCost) || 0,
        quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1,
        salesPriceDapGermany: item.salesPriceDapGermany !== null ? Number(item.salesPriceDapGermany) : null,
        salesPriceDapSpain: item.salesPriceDapSpain !== null ? Number(item.salesPriceDapSpain) : null,
        salesPriceDapTurkey: item.salesPriceDapTurkey !== null ? Number(item.salesPriceDapTurkey) : null,
        salesPriceDapChina: item.salesPriceDapChina !== null ? Number(item.salesPriceDapChina) : null,
        unitPriceUsd: item.unitPriceUsd !== null && item.unitPriceUsd !== undefined ? Number(item.unitPriceUsd) : null,
        unitPriceCny: item.unitPriceCny !== null && item.unitPriceCny !== undefined ? Number(item.unitPriceCny) : null,
        weightKg: item.weightKg !== null && item.weightKg !== undefined ? Number(item.weightKg) : null,
        liftPrices: item.liftPrices ?? null,
        fireSystemPrices: item.fireSystemPrices ?? null,
        lightingPrices: item.lightingPrices ?? null,
      });
      itemsByPricelist.set(item.pricelistId, arr);
    }

    const pricelists: CatalogPricelistOption[] = pricelistsRows.map((pl) => ({
      id: pl.id,
      supplierId: pl.supplierId || null,
      supplierName: pl.supplierName,
      supplierCountry: pl.supplierCountry || null,
      category: pl.category,
      year: Number(pl.year) || new Date().getFullYear(),
      round: pl.round || "Round 1",
      currency: pl.currency || "EUR",
      status: pl.status || "active",
      isAwarded: Boolean(pl.isAwarded),
      awardedSow: Number(pl.awardedSow) || 0,
      incoterm: pl.incoterm || null,
      manufacturingSite: pl.manufacturingSite || null,
      productionTimeWeeks:
        pl.productionTimeWeeks !== null && pl.productionTimeWeeks !== undefined
          ? Number(pl.productionTimeWeeks)
          : null,
      items: itemsByPricelist.get(pl.id) || [],
    }));

    const tiersByContract = new Map<string, CatalogLogisticsAgreement["tiers"]>();
    for (const tier of logisticsTiersRows) {
      if (!tier.logisticsContractId) continue;
      const arr = tiersByContract.get(tier.logisticsContractId) || [];
      arr.push({
        id: tier.id,
        minQuantity: Number(tier.minQuantity) || 1,
        maxQuantity: tier.maxQuantity !== null && tier.maxQuantity !== undefined ? Number(tier.maxQuantity) : null,
        costPerSet: Number(tier.costPerSet) || 0,
        currency: tier.currency || "EUR",
        notes: tier.notes || null,
      });
      tiersByContract.set(tier.logisticsContractId, arr);
    }

    const logisticsAgreements: CatalogLogisticsAgreement[] = logisticsRows.map((lc) => ({
      id: lc.id,
      supplierId: lc.supplierId || null,
      supplierName: lc.supplierName,
      category: lc.category ?? null,
      logisticsProvider: lc.logisticsProvider,
      incoterm: lc.incoterm || "DAP",
      deliveryDestinationType: lc.deliveryDestinationType || "to_tower_manufacturer",
      destinationName: lc.destinationName,
      originCountry: lc.originCountry || null,
      destinationCountry: lc.destinationCountry || null,
      transitTimeWeeks: lc.transitTimeWeeks !== null && lc.transitTimeWeeks !== undefined ? Number(lc.transitTimeWeeks) : null,
      currency: lc.currency || "EUR",
      exchangeRate: lc.exchangeRate !== null && lc.exchangeRate !== undefined ? Number(lc.exchangeRate) : 1,
      status: lc.status || "active",
      notes: lc.notes ?? null,
      tiers: tiersByContract.get(lc.id) || [],
    }));

    const componentAssignments: SavedComponentAssignment[] = savedRows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      towerModel: row.towerModel,
      componentName: row.componentName,
      category: row.category,
      deliveryDestination: row.deliveryDestination,
      pricelistId: row.pricelistId,
      supplierName: row.supplierName,
      incoterm: row.incoterm || null,
      setsAssigned: Number(row.setsAssigned) || 0,
      materialCostPerSet: Number(row.materialCostPerSet) || 0,
      logisticsContractId: row.logisticsContractId || null,
      logisticsProvider: row.logisticsProvider || null,
      logisticsDestination: row.logisticsDestination || null,
      logisticsTierLabel: row.logisticsTierLabel || null,
      logisticsCostPerSet: Number(row.logisticsCostPerSet) || 0,
      hasLogisticsAgreement: Boolean(row.hasLogisticsAgreement),
      confirmedWithoutLogistics: Boolean(row.confirmedWithoutLogistics),
      totalUnitCost: Number(row.totalUnitCost) || 0,
      totalLotCost: Number(row.totalLotCost) || 0,
      currency: row.currency || "EUR",
      status: row.status || "validated",
    }));

    const anchorCageFetMap: CatalogAnchorCageFetEntry[] = fetMapRows.map((row) => ({
      id: row.id,
      towerModel: row.towerModel,
      fullTowerName: row.fullTowerName || null,
      fetTypeInt: row.fetTypeInt || null,
      fetTypeNat: row.fetTypeNat || null,
      weightIntKg: row.weightIntKg !== null && row.weightIntKg !== undefined ? Number(row.weightIntKg) : null,
      weightNatKg: row.weightNatKg !== null && row.weightNatKg !== undefined ? Number(row.weightNatKg) : null,
      scopeStatus: row.scopeStatus || "required",
      platform: row.platform || null,
      norm: row.norm || null,
    }));

    const tcoDoorByProjectKey: Record<string, string> = {};
    const tcoDoorByProjectName: Record<string, string> = {};
    const tcoLiftByProjectKey: Record<string, ServiceLiftTcoProjectInput> = {};
    const tcoLiftByProjectName: Record<string, ServiceLiftTcoProjectInput> = {};
    const rawTcoEntries = Object.values(
      tcoCatalogJson as Record<
        string,
        {
          projectKey?: string;
          projectName?: string;
          specs?: { doorLock?: string; elevator?: string };
          activeOptions?: Array<{ name?: string; status?: string }>;
        }
      >
    );
    for (const entry of rawTcoEntries) {
      const pKey = entry?.projectKey ? entry.projectKey.trim().toUpperCase() : "";
      const pName = entry?.projectName ? entry.projectName.trim().toLowerCase() : "";

      const doorLock = (entry?.specs?.doorLock || "").trim();
      if (doorLock) {
        if (pKey) tcoDoorByProjectKey[pKey] = doorLock;
        if (pName) tcoDoorByProjectName[pName] = doorLock;
      }

      const elevatorSpec = (entry?.specs?.elevator || "").trim();
      const yesOptionNames = (entry?.activeOptions || [])
        .filter((opt) => String(opt?.status || "YES").trim().toUpperCase() === "YES")
        .map((opt) => String(opt?.name || "").trim())
        .filter(Boolean);
      const serviceLiftOptions = extractNormalizedTcoServiceLiftOptions(yesOptionNames);
      const serviceLiftSupplier = normalizeTcoServiceLiftSupplier(elevatorSpec);

      if (elevatorSpec || serviceLiftOptions.some((o) => o !== "None")) {
        const liftPayload: ServiceLiftTcoProjectInput = {
          elevatorSpec: elevatorSpec || null,
          serviceLiftOptions,
          serviceLiftSupplier,
        };
        if (pKey) tcoLiftByProjectKey[pKey] = liftPayload;
        if (pName) tcoLiftByProjectName[pName] = liftPayload;
      }
    }

    return {
      copperLmeEurPerKg,
      fxRates,
      pricelists,
      logisticsAgreements,
      anchorCageFetMap,
      componentAssignments,
      tcoDoorByProjectKey,
      tcoDoorByProjectName,
      tcoLiftByProjectKey,
      tcoLiftByProjectName,
    };
  }
);

const componentAssignmentEntrySchema = z.object({
  componentName: z.string().min(1),
  category: z.string().min(1),
  deliveryDestination: z.enum(["Tower Manufacturer", "Direct to Site"]),
  pricelistId: z.string().min(1),
  supplierName: z.string().min(1),
  incoterm: z.string().nullable().optional(),
  setsAssigned: z.number().int().min(1),
  materialCostPerSet: z.number().min(0),
  logisticsContractId: z.string().nullable().optional(),
  logisticsProvider: z.string().nullable().optional(),
  logisticsDestination: z.string().nullable().optional(),
  logisticsTierLabel: z.string().nullable().optional(),
  logisticsCostPerSet: z.number().min(0),
  hasLogisticsAgreement: z.boolean(),
  confirmedWithoutLogistics: z.boolean().default(false),
  currency: z.string().default("EUR"),
});

const saveBatchSchema = z.object({
  projectId: z.string().min(1),
  towerModel: z.string().min(1),
  entries: z.array(componentAssignmentEntrySchema).min(1),
});

export type SaveInternalsComponentAssignmentsInput = z.infer<typeof saveBatchSchema>;

export const saveInternalsComponentAssignments = createServerFn({ method: "POST" })
  .inputValidator((d: SaveInternalsComponentAssignmentsInput) => saveBatchSchema.parse(d))
  .handler(async ({ data }): Promise<{ success: boolean; saved: SavedComponentAssignment[] }> => {
    await ensureComponentAssignmentsTable();

    const saved: SavedComponentAssignment[] = [];

    for (const entry of data.entries) {
      const slug = (str: string) => str.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48);
      const id = `ICA-${slug(data.projectId)}-${slug(data.towerModel)}-${slug(entry.componentName)}-${slug(entry.pricelistId)}`;

      const materialCost = Math.round(entry.materialCostPerSet * 100) / 100;
      const logisticsCost = entry.hasLogisticsAgreement
        ? Math.round(entry.logisticsCostPerSet * 100) / 100
        : 0;
      const totalUnitCost = Math.round((materialCost + logisticsCost) * 100) / 100;
      const totalLotCost = Math.round(totalUnitCost * entry.setsAssigned * 100) / 100;

      await db
        .insert(dbInternalsComponentAssignments)
        .values({
          id,
          projectId: data.projectId,
          towerModel: data.towerModel,
          componentName: entry.componentName,
          category: entry.category,
          deliveryDestination: entry.deliveryDestination,
          pricelistId: entry.pricelistId,
          supplierName: entry.supplierName,
          incoterm: entry.incoterm || "FCA",
          setsAssigned: entry.setsAssigned,
          materialCostPerSet: materialCost,
          logisticsContractId: entry.logisticsContractId || null,
          logisticsProvider: entry.logisticsProvider || null,
          logisticsDestination: entry.logisticsDestination || null,
          logisticsTierLabel: entry.logisticsTierLabel || null,
          logisticsCostPerSet: logisticsCost,
          hasLogisticsAgreement: entry.hasLogisticsAgreement,
          confirmedWithoutLogistics: entry.confirmedWithoutLogistics,
          totalUnitCost,
          totalLotCost,
          currency: entry.currency || "EUR",
          status: "validated",
        })
        .onConflictDoUpdate({
          target: dbInternalsComponentAssignments.id,
          set: {
            supplierName: entry.supplierName,
            incoterm: entry.incoterm || "FCA",
            setsAssigned: entry.setsAssigned,
            materialCostPerSet: materialCost,
            logisticsContractId: entry.logisticsContractId || null,
            logisticsProvider: entry.logisticsProvider || null,
            logisticsDestination: entry.logisticsDestination || null,
            logisticsTierLabel: entry.logisticsTierLabel || null,
            logisticsCostPerSet: logisticsCost,
            hasLogisticsAgreement: entry.hasLogisticsAgreement,
            confirmedWithoutLogistics: entry.confirmedWithoutLogistics,
            totalUnitCost,
            totalLotCost,
            currency: entry.currency || "EUR",
            status: "validated",
            updatedAt: new Date(),
          },
        });

      saved.push({
        id,
        projectId: data.projectId,
        towerModel: data.towerModel,
        componentName: entry.componentName,
        category: entry.category,
        deliveryDestination: entry.deliveryDestination,
        pricelistId: entry.pricelistId,
        supplierName: entry.supplierName,
        incoterm: entry.incoterm || "FCA",
        setsAssigned: entry.setsAssigned,
        materialCostPerSet: materialCost,
        logisticsContractId: entry.logisticsContractId || null,
        logisticsProvider: entry.logisticsProvider || null,
        logisticsDestination: entry.logisticsDestination || null,
        logisticsTierLabel: entry.logisticsTierLabel || null,
        logisticsCostPerSet: logisticsCost,
        hasLogisticsAgreement: entry.hasLogisticsAgreement,
        confirmedWithoutLogistics: entry.confirmedWithoutLogistics,
        totalUnitCost,
        totalLotCost,
        currency: entry.currency || "EUR",
        status: "validated",
      });
    }

    return { success: true, saved };
  });

const removeComponentAssignmentSchema = z.object({
  id: z.string().min(1),
  projectId: z.string().min(1),
});

export type RemoveInternalsComponentAssignmentInput = z.infer<typeof removeComponentAssignmentSchema>;

export const removeInternalsComponentAssignment = createServerFn({ method: "POST" })
  .inputValidator((d: RemoveInternalsComponentAssignmentInput) =>
    removeComponentAssignmentSchema.parse(d)
  )
  .handler(async ({ data }): Promise<{ success: boolean }> => {
    await ensureComponentAssignmentsTable();
    await db
      .delete(dbInternalsComponentAssignments)
      .where(
        and(
          eq(dbInternalsComponentAssignments.id, data.id),
          eq(dbInternalsComponentAssignments.projectId, data.projectId)
        )
      );
    return { success: true };
  });
