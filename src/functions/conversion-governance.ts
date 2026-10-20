import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbContractOverrideNotifications,
  dbConversionProjects,
  dbConversionRfqs
} from "@/db/migrations/schema";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";

// ============================================================
// TYPES & SCHEMAS
// ============================================================
export interface ContractOverrideNotification {
  id: string;
  projectId: string;
  projectName?: string | null;
  componentType: "steel" | "flanges" | "door_frames" | "internals";
  originalContractId?: string | null;
  overriddenContractId: string;
  status: "pending" | "approved" | "rejected";
  changedBy?: string | null;
  reason?: string | null;
  createdAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
}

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
      const records = await db
        .select()
        .from(dbContractOverrideNotifications)
        .orderBy(desc(dbContractOverrideNotifications.createdAt));

      return records.map(r => ({
        id: r.id,
        projectId: r.projectId,
        projectName: r.projectName,
        componentType: (r.componentType as any) || "steel",
        originalContractId: r.originalContractId,
        overriddenContractId: r.overriddenContractId,
        status: (r.status as any) || "pending",
        changedBy: r.changedBy,
        reason: r.reason,
        createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
        reviewedAt: r.reviewedAt ? new Date(r.reviewedAt).toISOString() : null,
        reviewedBy: r.reviewedBy
      }));
    } catch (error) {
      console.error("Error fetching contract override notifications:", error);
      return [];
    }
  }
);

export const recordContractOverride = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      projectId: string;
      projectName?: string;
      componentType: "steel" | "flanges" | "door_frames" | "internals";
      originalContractId?: string;
      overriddenContractId: string;
      reason?: string;
      changedBy?: string;
    }) => d
  )
  .handler(async ({ data }) => {
    const id = `OVR-${data.componentType.toUpperCase()}-${Date.now()}`;
    await db.insert(dbContractOverrideNotifications).values({
      id,
      projectId: data.projectId,
      projectName: data.projectName || data.projectId,
      componentType: data.componentType,
      originalContractId: data.originalContractId || null,
      overriddenContractId: data.overriddenContractId,
      status: "pending",
      changedBy: data.changedBy || "Conversion User",
      reason: data.reason || "Manual user override in Conversion module",
      createdAt: new Date()
    });

    return { success: true, id };
  });

export const reviewContractOverride = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      notificationId: string;
      action: "approved" | "rejected";
      reviewedBy: string;
    }) => d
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
