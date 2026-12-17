import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbContractOverrideNotifications,
  dbConversionProjects,
} from "@/db/migrations/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  ensureOverrideDetailColumns,
  finalizeRfqOverridesAndNotifyInApp,
  listOverrideNotifications,
} from "@/server/conversion-override-service";
import type {
  OverrideComponentType,
  OverrideNotificationSummary,
} from "@/lib/rfq-override-helpers";

// ============================================================
// TYPES & SCHEMAS
// ============================================================
export type ContractOverrideNotification = OverrideNotificationSummary;

const overrideComponentEnum = z.enum([
  "steel",
  "flanges",
  "door_frames",
  "internals",
]);

const recordOverrideSchema = z.object({
  projectId: z.string().min(1),
  projectName: z.string().optional(),
  rfqId: z.string().optional(),
  manufacturerName: z.string().optional(),
  componentType: overrideComponentEnum,
  originalContractId: z.string().optional(),
  overriddenContractId: z.string().min(1),
  changeSummary: z.string().optional(),
  reason: z.string().optional(),
  changedBy: z.string().optional(),
});

const finalizeRfqOverridesSchema = z.object({
  rfqId: z.string().min(1),
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  manufacturerName: z.string(),
  changedBy: z.string().min(1),
  changedByRole: z.string().optional(),
  overrides: z.array(
    z.object({
      componentType: overrideComponentEnum,
      originalSummary: z.string().min(1),
      finalSummary: z.string().min(1),
      reason: z.string().min(1),
      changeSummary: z.string().nullable().optional(),
    }),
  ),
});

const getOverridesForRoleSchema = z.object({
  roleId: z.string().nullable().optional(),
  isAdmin: z.boolean().optional(),
});

const reviewOverrideSchema = z.object({
  notificationId: z.string().min(1),
  action: z.enum(["approved", "rejected"]),
  reviewedBy: z.string().min(1),
});

export interface PaintingSystemOption {
  code: string;
  name: string;
  environment: string;
  surchargePerTowerEur: number;
  description: string;
}

export const PAINTING_SYSTEMS_CATALOG: PaintingSystemOption[] = [
  {
    code: "C4",
    name: "C4 - Standard Onshore",
    environment: "Medium/High Corrosivity (Standard Rural/Industrial)",
    surchargePerTowerEur: 0,
    description: "Standard polyurethane 240µm painting system. Default for inland EU wind farms."
  },
  {
    code: "C5M",
    name: "C5M - Coastal & Marine",
    environment: "Very High Marine Corrosivity (Near Shore / High Salinity)",
    surchargePerTowerEur: 1850,
    description: "Heavy epoxy zinc primer + aliphatic polyurethane 320µm. High durability coating."
  },
  {
    code: "OFFSHORE",
    name: "Offshore Extreme",
    environment: "Severe Splash Zone / Marine Immersion",
    surchargePerTowerEur: 3400,
    description: "Multi-coat thermal spray aluminum (TSA) + reinforced sealants. 25-year design life."
  },
  {
    code: "CORROSIVE_INDUSTRIAL",
    name: "Industrial Chemical / Acidic",
    environment: "Severe Chemical Environment",
    surchargePerTowerEur: 2200,
    description: "Chemical-resistant vinyl ester topcoat for aggressive industrial or volcanic soil sites."
  }
];

// ============================================================
// SERVER FUNCTIONS: CONTRACT OVERRIDE GOVERNANCE
// ============================================================
export const getOverrideNotifications = createServerFn({ method: "GET" }).handler(
  async (): Promise<ContractOverrideNotification[]> => {
    try {
      return await listOverrideNotifications();
    } catch (error) {
      console.error("Error fetching contract override notifications:", error);
      return [];
    }
  }
);

export const getOverrideNotificationsForRole = createServerFn({ method: "GET" })
  .inputValidator((d: { roleId?: string | null; isAdmin?: boolean }) =>
    getOverridesForRoleSchema.parse(d),
  )
  .handler(async ({ data }): Promise<ContractOverrideNotification[]> => {
    try {
      return await listOverrideNotifications({
        roleId: data.roleId ?? null,
        isAdmin: Boolean(data.isAdmin),
      });
    } catch (error) {
      console.error("Error fetching role override notifications:", error);
      return [];
    }
  });

export const recordContractOverride = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      projectId: string;
      projectName?: string;
      rfqId?: string;
      manufacturerName?: string;
      componentType: OverrideComponentType;
      originalContractId?: string;
      overriddenContractId: string;
      changeSummary?: string;
      reason?: string;
      changedBy?: string;
    }) => recordOverrideSchema.parse(d),
  )
  .handler(async ({ data }) => {
    await ensureOverrideDetailColumns();
    const id = `OVR-${data.componentType.toUpperCase()}-${Date.now()}`;
    const now = new Date();
    await db.insert(dbContractOverrideNotifications).values({
      id,
      projectId: data.projectId,
      projectName: data.projectName || data.projectId,
      rfqId: data.rfqId || null,
      manufacturerName: data.manufacturerName || null,
      componentType: data.componentType,
      originalContractId: data.originalContractId || null,
      overriddenContractId: data.overriddenContractId,
      changeSummary: data.changeSummary || null,
      status: "pending",
      changedBy: data.changedBy || "Conversion User",
      reason: data.reason || "Manual user override in Conversion module",
      createdAt: now,
    });

    const notification: ContractOverrideNotification = {
      id,
      projectId: data.projectId,
      projectName: data.projectName || data.projectId,
      rfqId: data.rfqId || null,
      manufacturerName: data.manufacturerName || null,
      componentType: data.componentType,
      originalContractId: data.originalContractId || null,
      overriddenContractId: data.overriddenContractId,
      changeSummary: data.changeSummary || null,
      status: "pending",
      changedBy: data.changedBy || "Conversion User",
      reason: data.reason || "Manual user override in Conversion module",
      createdAt: now.toISOString(),
      reviewedAt: null,
      reviewedBy: null,
    };

    return { success: true, id, notification };
  });

export const finalizeRfqOverrides = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      rfqId: string;
      projectId: string;
      projectName: string;
      manufacturerName: string;
      changedBy: string;
      changedByRole?: string;
      overrides: Array<{
        componentType: OverrideComponentType;
        originalSummary: string;
        finalSummary: string;
        reason: string;
        changeSummary?: string | null;
      }>;
    }) => finalizeRfqOverridesSchema.parse(d),
  )
  .handler(async ({ data }) => {
    const res = await finalizeRfqOverridesAndNotifyInApp(data);
    return {
      success: true,
      createdOverrides: res.createdOverrides,
      notifiedUsersCount: res.notifiedUsersCount,
    };
  });

export const reviewContractOverride = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      notificationId: string;
      action: "approved" | "rejected";
      reviewedBy: string;
    }) => reviewOverrideSchema.parse(d),
  )
  .handler(async ({ data }) => {
    await db
      .update(dbContractOverrideNotifications)
      .set({
        status: data.action,
        reviewedAt: new Date(),
        reviewedBy: data.reviewedBy
      })
      .where(eq(dbContractOverrideNotifications.id, data.notificationId));

    return { success: true };
  });

// ============================================================
// SERVER FUNCTIONS: TOWER LOGISTICS WORKFLOW & PRICING PARAMS
// ============================================================
export const updateProjectPricingParameters = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      projectId: string;
      handlingFeeRate?: number;
      towerTransportCost?: number;
      destinationPort?: string;
      installationCountry?: string;
      paintingSystem?: string;
    }) => d
  )
  .handler(async ({ data }) => {
    const updatePayload: any = {};
    if (data.handlingFeeRate !== undefined) updatePayload.handlingFeeRate = data.handlingFeeRate;
    if (data.towerTransportCost !== undefined) updatePayload.towerTransportCost = data.towerTransportCost;
    if (data.destinationPort !== undefined) updatePayload.destinationPort = data.destinationPort;
    if (data.installationCountry !== undefined) updatePayload.installationCountry = data.installationCountry;
    if (data.paintingSystem !== undefined) updatePayload.paintingSystem = data.paintingSystem;

    await db
      .update(dbConversionProjects)
      .set(updatePayload)
      .where(eq(dbConversionProjects.id, data.projectId));

    return { success: true };
  });

export const requestTowerLogisticsQuote = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      projectId: string;
      projectName: string;
      originPlant: string;
      destinationSite: string;
      estimatedTowers: number;
      requestedBy: string;
      notes?: string;
    }) => d
  )
  .handler(async ({ data }) => {
    // In dev, simulate logistics department response with estimated realistic heavy transport cost
    const simulatedCostPerTower = 14500; // Average EU heavy transport cost per tower
    const totalSimulated = simulatedCostPerTower * data.estimatedTowers;

    await db
      .update(dbConversionProjects)
      .set({
        towerTransportCost: simulatedCostPerTower,
        destinationPort: data.destinationSite
      })
      .where(eq(dbConversionProjects.id, data.projectId));

    return {
      success: true,
      status: "Quoted by Heavy Transport Logistics",
      simulatedCostPerTower,
      totalSimulated
    };
  });
