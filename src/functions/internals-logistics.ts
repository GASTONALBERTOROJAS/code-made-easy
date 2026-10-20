import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbInternalsLogisticsContracts,
  dbInternalsLogisticsTiers,
  dbInternalsContracts,
  dbMasterSchedule03Entrega,
  dbInternalsTowerBomItems,
  dbInternalsComponentCatalog
} from "@/db/migrations/schema";
import { eq, asc, desc } from "drizzle-orm";
import { z } from "zod";
import type { InternalsLogisticsContract, InternalsLogisticsTier, InternalsPoolingGroup, DeliveryDestinationType } from "@/lib/types";
import { getInternalsDemandProjects } from "./internals-contracts";

// ============================================================
// ZOD VALIDATIONS
// ============================================================
const tierSchema = z.object({
  id: z.string().optional(),
  minQuantity: z.number().min(1),
  maxQuantity: z.number().nullable().optional(),
  costPerSet: z.number().min(0),
  currency: z.string().default("EUR"),
  notes: z.string().nullable().optional()
});

export const logisticsContractInputSchema = z.object({
  id: z.string().min(1, "ID is required"),
  supplyContractId: z.string().nullable().optional(),
  supplierName: z.string().min(1, "Supplier name is required"),
  logisticsProvider: z.string().min(1, "Logistics provider is required"),
  incoterm: z.string().min(1, "Incoterm is required"),
  deliveryDestinationType: z.enum(["to_tower_manufacturer", "direct_to_site"]),
  destinationName: z.string().min(1, "Destination name is required"),
  originCountry: z.string().nullable().optional(),
  destinationCountry: z.string().nullable().optional(),
  transitTimeWeeks: z.number().min(0).default(2),
  currency: z.string().default("EUR"),
  status: z.enum(["active", "draft", "expired"]).default("active"),
  notes: z.string().nullable().optional(),
  tiers: z.array(tierSchema).default([])
});

export type LogisticsContractInput = z.infer<typeof logisticsContractInputSchema>;

// Direct-to-Site components identified by business requirements
export const DIRECT_TO_SITE_CATEGORIES = ["Tower Bolts", "MV-Cables", "Anchor Cage", "Anchor Cages"];
export const DIRECT_TO_SITE_KEYWORDS = ["anchor", "perno", "bolt", "mv-cable", "media tensión", "medium voltage"];

export function isDirectToSiteComponent(nameOrCat: string): boolean {
  const lower = nameOrCat.toLowerCase();
  return (
    DIRECT_TO_SITE_CATEGORIES.some(c => lower.includes(c.toLowerCase())) ||
    DIRECT_TO_SITE_KEYWORDS.some(k => lower.includes(k))
  );
}

// ============================================================
// GET ALL LOGISTICS CONTRACTS (WITH TIERS & LINKED SUPPLY CONTRACT)
// ============================================================
export const getInternalsLogisticsContracts = createServerFn({ method: "GET" }).handler(
  async (): Promise<InternalsLogisticsContract[]> => {
    try {
      const [contracts, tiers, supplyContracts] = await Promise.all([
        db.select().from(dbInternalsLogisticsContracts).orderBy(asc(dbInternalsLogisticsContracts.id)),
        db.select().from(dbInternalsLogisticsTiers).orderBy(asc(dbInternalsLogisticsTiers.minQuantity)),
        db.select().from(dbInternalsContracts)
      ]);

      const supplyMap = new Map(supplyContracts.map(s => [s.id, s.contractName || s.supplierName || s.id]));

      return contracts.map((c): InternalsLogisticsContract => {
        const contractTiers = tiers
          .filter(t => t.logisticsContractId === c.id)
          .map((t): InternalsLogisticsTier => ({
            id: t.id,
            logisticsContractId: t.logisticsContractId || c.id,
            minQuantity: Number(t.minQuantity) || 1,
            maxQuantity: t.maxQuantity !== null ? Number(t.maxQuantity) : null,
            costPerSet: Number(t.costPerSet) || 0,
            currency: t.currency || "EUR",
            notes: t.notes
          }));

        return {
          id: c.id,
          supplyContractId: c.supplyContractId,
          supplyContractName: c.supplyContractId ? supplyMap.get(c.supplyContractId) || c.supplyContractId : null,
          supplierName: c.supplierName,
          logisticsProvider: c.logisticsProvider,
          incoterm: c.incoterm,
          deliveryDestinationType: (c.deliveryDestinationType as DeliveryDestinationType) || "to_tower_manufacturer",
          destinationName: c.destinationName,
          originCountry: c.originCountry,
          destinationCountry: c.destinationCountry,
          transitTimeWeeks: Number(c.transitTimeWeeks) || 2,
          currency: c.currency || "EUR",
          status: (c.status as "active" | "draft" | "expired") || "active",
          notes: c.notes,
          tiers: contractTiers,
          createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : undefined,
          updatedAt: c.updatedAt ? new Date(c.updatedAt).toISOString() : undefined
        };
      });
    } catch (error) {
      console.error("Error fetching logistics contracts:", error);
      return [];
    }
  }
);

// ============================================================
// CREATE LOGISTICS CONTRACT (WITH TIERS)
// ============================================================
export const createInternalsLogisticsContract = createServerFn({ method: "POST" })
  .inputValidator((d: any) => logisticsContractInputSchema.parse(d))
  .handler(async ({ data }: { data: LogisticsContractInput }) => {
    try {
      await db.insert(dbInternalsLogisticsContracts).values({
        id: data.id,
        supplyContractId: data.supplyContractId || null,
        supplierName: data.supplierName,
        logisticsProvider: data.logisticsProvider,
        incoterm: data.incoterm,
        deliveryDestinationType: data.deliveryDestinationType,
        destinationName: data.destinationName,
        originCountry: data.originCountry || null,
        destinationCountry: data.destinationCountry || null,
        transitTimeWeeks: data.transitTimeWeeks,
        currency: data.currency,
        status: data.status,
        notes: data.notes || null,
        updatedAt: new Date()
      });

      if (data.tiers && data.tiers.length > 0) {
        const tierInserts = data.tiers.map((t, idx) => ({
          id: t.id || `TIER-${data.id}-${idx + 1}-${Date.now()}`,
          logisticsContractId: data.id,
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
          costPerSet: t.costPerSet,
          currency: t.currency || "EUR",
          notes: t.notes || null
        }));
        await db.insert(dbInternalsLogisticsTiers).values(tierInserts);
      }

      return { success: true, id: data.id };
    } catch (error: any) {
      console.error("Error creating logistics contract:", error);
      throw new Error(error.message || "Failed to create logistics contract");
    }
  });

// ============================================================
// UPDATE LOGISTICS CONTRACT (WITH TIERS REPLACEMENT)
// ============================================================
export const updateInternalsLogisticsContract = createServerFn({ method: "POST" })
  .inputValidator((d: any) => logisticsContractInputSchema.parse(d))
  .handler(async ({ data }: { data: LogisticsContractInput }) => {
    try {
      await db
        .update(dbInternalsLogisticsContracts)
        .set({
          supplyContractId: data.supplyContractId || null,
          supplierName: data.supplierName,
          logisticsProvider: data.logisticsProvider,
          incoterm: data.incoterm,
          deliveryDestinationType: data.deliveryDestinationType,
          destinationName: data.destinationName,
          originCountry: data.originCountry || null,
          destinationCountry: data.destinationCountry || null,
          transitTimeWeeks: data.transitTimeWeeks,
          currency: data.currency,
          status: data.status,
          notes: data.notes || null,
          updatedAt: new Date()
        })
        .where(eq(dbInternalsLogisticsContracts.id, data.id));

      // Replace tiers
      await db.delete(dbInternalsLogisticsTiers).where(eq(dbInternalsLogisticsTiers.logisticsContractId, data.id));

      if (data.tiers && data.tiers.length > 0) {
        const tierInserts = data.tiers.map((t, idx) => ({
          id: t.id || `TIER-${data.id}-${idx + 1}-${Date.now()}`,
          logisticsContractId: data.id,
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity ?? null,
          costPerSet: t.costPerSet,
          currency: t.currency || "EUR",
          notes: t.notes || null
        }));
        await db.insert(dbInternalsLogisticsTiers).values(tierInserts);
      }

      return { success: true };
    } catch (error: any) {
      console.error("Error updating logistics contract:", error);
      throw new Error(error.message || "Failed to update logistics contract");
    }
  });

// ============================================================
// DELETE LOGISTICS CONTRACT
// ============================================================
export const deleteInternalsLogisticsContract = createServerFn({ method: "POST" })
  .inputValidator((d: any) => z.object({ id: z.string() }).parse(d))
  .handler(async ({ data }: { data: { id: string } }) => {
    try {
      await db.delete(dbInternalsLogisticsContracts).where(eq(dbInternalsLogisticsContracts.id, data.id));
      return { success: true };
    } catch (error: any) {
      console.error("Error deleting logistics contract:", error);
      throw new Error(error.message || "Failed to delete logistics contract");
    }
  });

// ============================================================
// MULTI-PROJECT DEMAND GROUPING & LOGISTICS SAVINGS WORKBENCH
// ============================================================
export const getInternalsDemandPoolingAnalysis = createServerFn({ method: "GET" }).handler(
  async (): Promise<InternalsPoolingGroup[]> => {
    try {
      const [logisticsContracts, { projects }] = await Promise.all([
        getInternalsLogisticsContracts(),
        getInternalsDemandProjects()
      ]);

      // Categories to evaluate for pooling
      const POOLING_CATEGORIES = [
        {
          key: "LV-Cables",
          label: "LV Power & Control Cables",
          defaultSupplier: "Lynxeo Internals GmbH",
          destType: "to_tower_manufacturer" as DeliveryDestinationType,
          destName: "Haizea Wind (Spain)",
          logContractId: "LOG-2026-LYNX-ESP"
        },
        {
          key: "Service-Lifts",
          label: "Service Lifts & Fall Arrest",
          defaultSupplier: "Lynxeo Internals GmbH",
          destType: "to_tower_manufacturer" as DeliveryDestinationType,
          destName: "Kintech (Turkey)",
          logContractId: "LOG-2026-LYNX-TUR"
        },
        {
          key: "Anchor-Cages-Bolts",
          label: "Anchor Cages & Heavy Foundation Bolts (Direct to Site)",
          defaultSupplier: "Hailo Wind Systems",
          destType: "direct_to_site" as DeliveryDestinationType,
          destName: "Wind Farm Site Direct (EU)",
          logContractId: "LOG-2026-HAILO-SITE",
          anchorCageNordexAvailable: true
        },
        {
          key: "Internal-Platforms",
          label: "Internal Platforms & Ladders",
          defaultSupplier: "Hailo Wind Systems",
          destType: "to_tower_manufacturer" as DeliveryDestinationType,
          destName: "Haizea Wind (Spain)",
          logContractId: "LOG-2026-LYNX-ESP"
        }
      ];

      const results: InternalsPoolingGroup[] = [];

      for (const poolCat of POOLING_CATEGORIES) {
        const logContract = logisticsContracts.find(c => c.id === poolCat.logContractId) || logisticsContracts[0];
        const tiers = logContract?.tiers || [];

        // Match projects with valid demand
        const eligibleProjects = projects
          .filter(p => Number(p.numTowers || (p as any).internalsRequiredSets || 0) > 0)
          .slice(0, 5);

        if (eligibleProjects.length === 0 || tiers.length === 0) continue;

        // Function to find applicable tier and cost per set for a given quantity
        const getTierForQuantity = (qty: number) => {
          const match = tiers.find(t => qty >= t.minQuantity && (t.maxQuantity === null || qty <= t.maxQuantity));
          if (match) {
            const label = match.maxQuantity ? `${match.minQuantity}–${match.maxQuantity} sets` : `${match.minQuantity}+ sets`;
            return { tier: match, costPerSet: match.costPerSet, label };
          }
          // Fallback to highest minQuantity or lowest
          const sorted = [...tiers].sort((a, b) => b.minQuantity - a.minQuantity);
          const top = sorted[0];
          return { tier: top, costPerSet: top ? top.costPerSet : 10000, label: top ? `${top.minQuantity}+ sets` : "Default" };
        };

        // Total pooled sets
        const totalSets = eligibleProjects.reduce(
          (sum, p) => sum + Number(p.numTowers || (p as any).internalsRequiredSets || 1),
          0
        );
        const pooledTierInfo = getTierForQuantity(totalSets);

        // Calculate standalone vs pooled for each project
        let totalStandaloneCost = 0;
        const projectItems = eligibleProjects.map(p => {
          const sets = Number(p.numTowers || (p as any).internalsRequiredSets || 1);
          const standaloneInfo = getTierForQuantity(sets);
          const standaloneTotal = standaloneInfo.costPerSet * sets;
          totalStandaloneCost += standaloneTotal;

          return {
            projectId: p.id,
            projectName: p.name,
            country: p.country,
            towerModel: (p as any).towerModel || (p as any).wtgType || "Delta4000",
            sets,
            standaloneTierLabel: standaloneInfo.label,
            standaloneCostPerSet: standaloneInfo.costPerSet,
            standaloneTotalCost: standaloneTotal
          };
        });

        const pooledTotalCost = pooledTierInfo.costPerSet * totalSets;
        const totalSavingsEur = Math.max(0, totalStandaloneCost - pooledTotalCost);
        const savingsPercentage = totalStandaloneCost > 0 ? (totalSavingsEur / totalStandaloneCost) * 100 : 0;

        results.push({
          id: `POOL-${poolCat.key}`,
          componentCategory: poolCat.label,
          supplierName: poolCat.defaultSupplier,
          destinationType: poolCat.destType,
          destinationName: poolCat.destName,
          projects: projectItems,
          totalSets,
          pooledTierLabel: pooledTierInfo.label,
          pooledCostPerSet: pooledTierInfo.costPerSet,
          pooledTotalCost,
          totalSavingsEur,
          savingsPercentage,
          directToSiteNotice: poolCat.destType === "direct_to_site"
            ? "Special Dispatch: Shipped directly to wind farm site (Anchor Cage, Bolts, MV Cable). Does not pass through tower manufacturer factory."
            : undefined,
          anchorCageNordexAvailable: poolCat.anchorCageNordexAvailable
        });
      }

      return results;
    } catch (error) {
      console.error("Error computing demand pooling analysis:", error);
      return [];
    }
  }
);
