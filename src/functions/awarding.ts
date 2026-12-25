import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { 
  dbMasterSchedule03Entrega, 
  dbConversionRfqs, 
  dbConversionRfqBomItems, 
  dbConversionRfqConversionItems,
  dbConversionManufacturers,
  dbConversionManufacturerContacts,
  dbAwardingDecisions,
  dbAwardingAllocations,
  dbAwardingComments,
  dbAwardingAuditLog,
  dbUserNotifications,
  dbProjectLogisticsEvaluations,
  dbProjectLogisticsItems,
  dbProjectTowerProductionSchedules,
  dbSteelContracts,
  dbSteelContractManufacturers,
  dbSteelProjectAssignments,
  dbFlangesContracts,
  dbInternalsContracts,
} from "../db/migrations/schema";
import { loadMtfPlateWeightsMap, resolveMtfPlateWeight } from "../server/steel-mtf-weights";
import { computeDefaultGrossSteel, sanitizeRfqGrossSteel } from "../lib/rfq-steel-tonnage";
import {
  resolveSteelContractRouteMoq,
  type AwardingProjectSteelMoqEntry,
  type SteelContractRouteLike,
} from "../lib/awarding-steel-moq";
import { eq, desc, asc, and, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  loadCommercialBenchmarkResolver,
  type ProjectCommercialBenchmark,
} from "../server/commercial-benchmark";
import { getServerSessionUser } from "../server/entra-auth";
import {
  evaluateBidderCbam,
  isEuCustomsTerritory,
  resolveProjectCbamPeriod,
  type CbamBorderCase,
  type CbamEtsPriceRow,
  type CbamParameterRow,
} from "../lib/cbam-engine";
import { ensureCbamMasterSchema, loadCbamMasterData } from "../server/cbam-master";
import { sendMailWithFallback } from "../server/mailer";
import {
  buildAwardNotificationEmailHtml,
  generateAwardNotificationPdf,
  type AwardNotificationAllocationRow,
  type AwardNotificationAssignedContracts,
  type AwardNotificationPackageInput,
  type AwardNotificationScheduleSummary,
} from "../server/award-notification-pdf";

let awardingGovernanceEnsured = false;

async function ensureAwardingGovernanceSchema(): Promise<void> {
  if (awardingGovernanceEnsured) return;
  try {
    await ensureCbamMasterSchema();
    await db.execute(sql`
      ALTER TABLE "03_entrega"."db_awarding_decisions"
        ADD COLUMN IF NOT EXISTS "awarded_by_user_id" text,
        ADD COLUMN IF NOT EXISTS "awarded_by_name" text,
        ADD COLUMN IF NOT EXISTS "awarded_by_role" text,
        ADD COLUMN IF NOT EXISTS "awarded_at" timestamp,
        ADD COLUMN IF NOT EXISTS "vp_status" text,
        ADD COLUMN IF NOT EXISTS "vp_approved_by_user_id" text,
        ADD COLUMN IF NOT EXISTS "vp_approved_by_name" text,
        ADD COLUMN IF NOT EXISTS "vp_approved_at" timestamp,
        ADD COLUMN IF NOT EXISTS "vp_notes" text,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_year" integer,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_ets_price_eur" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_factor" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_tco2" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_eur" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_steel_eur" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_flange_eur" real,
        ADD COLUMN IF NOT EXISTS "cbam_forecast_tower_eur" real,
        ADD COLUMN IF NOT EXISTS "supplier_notified_at" timestamp,
        ADD COLUMN IF NOT EXISTS "supplier_notified_by" text,
        ADD COLUMN IF NOT EXISTS "supplier_notified_emails" text,
        ADD COLUMN IF NOT EXISTS "supplier_notification_status" text,
        ADD COLUMN IF NOT EXISTS "supplier_notification_preview_url" text
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS "03_entrega"."db_awarding_audit_log" (
        "id" text PRIMARY KEY NOT NULL,
        "project_key" text NOT NULL,
        "project_name" text NOT NULL,
        "action" text NOT NULL,
        "actor_user_id" text NOT NULL,
        "actor_name" text NOT NULL,
        "actor_role" text NOT NULL,
        "previous_status" text,
        "new_status" text NOT NULL,
        "details" text,
        "created_at" timestamp DEFAULT now()
      )
    `);
    awardingGovernanceEnsured = true;
  } catch (err: unknown) {
    console.warn(
      "[awarding] Could not ensure governance schema:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

export interface AwardingAllocation {
  id?: string;
  projectKey: string;
  supplierName: string;
  towerModel: string;
  wtgCount: number;
  unitCostEur: number;
  totalCostEur: number;
  sharePercent: number;
}

export interface AwardingPillarCost {
  pillar: "steel" | "flanges" | "internals" | "conversion" | "logistics";
  name: string;
  provider: string;
  spec: string;
  costPerTower: number;
  totalCost: number;
  percentage: number;
}

export interface AwardingDecisionBidder {
  manufacturer: string;
  facility: string;
  country: string;
  costPerTowerEur: number;
  totalCostEur: number;
  costDiffEur: number;
  costDiffPct: number;
  transitWeeks: number;
  deliveryDate: string;
  qualityScore: number;
  carbonEmissionsTonPerWtg: number;
  scrapRatePct: number;
  weightedScore: number;
  isRecommended: boolean;
  strengths: string[];
  weaknesses?: string[];
}

export interface AwardingProposalSummary {
  supplier: string;
  steelPlateCra: string;
  steelPlateVolumeMt: number;
  flangeCra: string;
}

export interface AwardingCostBreakdownBidder {
  supplierName: string;
  quoteValidity: string;
  steelPriceBasis: number;
  steelMill: string;
  whiteTower: number;
  steelPlate: number;
  steelGrossWeight: number;
  steelMoqTonnes?: number | null;
  steelDestinationRegion?: string | null;
  flange: number;
  flangeRate: number;
  productionCost: number;
  internals: number;
  totalTowerPrice: number;
  capacity: string;
  volume: string;
  logCost: number;
  landedCost: number;
  cbamSteel: number;
  cbamFlange: number;
  cbamTower: number;
  flangeWeightTonnes?: number;
  cbamSteelTco2?: number;
  cbamFlangeTco2?: number;
  cbamTowerTco2?: number;
  cbamTotalTco2?: number;
  cbamBorderCase?: CbamBorderCase;
  cbamManufacturerCountry?: string;
  cbamSteelOrigin?: string;
  cbamFlangeOrigin?: string;
  total: number;
  isRecommended: boolean;
}

export interface AwardingComment {
  id: string;
  author: string;
  role: string;
  timestamp: string;
  content: string;
  type?: "general" | "approval" | "revision" | "technical";
}

export interface AwardingHistoryEvent {
  id: string;
  timestamp: string;
  user: string;
  action: string;
  details: string;
  type: "status" | "budget" | "bid" | "approval" | "revision";
}

// Decision Status types for Sourcing Board & VP Approval lifecycle
export type AwardingStatus = 
  | "pending"               // Planned but not ready for SB
  | "ready_for_sb"          // Ready for SB
  | "pending_vp_approval"   // Award proposed -> Pending VP Sign-off
  | "awarded"               // VP Approved -> Final Award
  | "awarded_conditional"   // VP Approved -> Awarded conditional
  | "rejected"              // Rejected / Returned for revision
  | "approved"              // legacy compatibility (treated as awarded)
  | "revision_requested";   // legacy compatibility (treated as rejected)

export type AwardingVpStatus = "pending_vp" | "vp_approved" | "vp_rejected";

export type { ProjectCommercialBenchmark, AwardingProjectSteelMoqEntry };

export interface AwardingProject {
  id: string;
  projectKey: string;
  projectName: string;
  country: string;
  region: string;
  towerModel: string;
  wtgCount: number;
  deliveryDate: string;
  orderIntakeDate?: string;
  installationStartDate?: string;
  
  // Executive Decision Metrics
  recommendedManufacturer: string;
  plantLocation: string;
  transitTimeWeeks: number;
  
  // Cost & Budget Overview
  targetBudgetPerTower: number;
  targetBudgetTotal: number;
  costPerTower: number;
  totalProjectCost: number;
  savingsTotal: number;
  savingsPercent: number;
  
  // 4 Pillars Breakdown
  pillars: AwardingPillarCost[];
  
  // Sourcing Board Decision Status & VP Governance Traceability
  status: AwardingStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
  awardedByUserId?: string | null;
  awardedByName?: string | null;
  awardedByRole?: string | null;
  awardedAt?: string | null;
  vpStatus?: AwardingVpStatus | null;
  vpApprovedByUserId?: string | null;
  vpApprovedByName?: string | null;
  vpApprovedAt?: string | null;
  vpNotes?: string | null;
  rationale?: string | null;
  executiveNotes?: string | null;
  conditionalConditions?: string | null;
  rejectionReason?: string | null;
  supplierNotifiedAt?: string | null;
  supplierNotifiedBy?: string | null;
  supplierNotifiedEmails?: string | null;
  supplierNotificationStatus?: "sent" | "no_recipients" | "failed" | null;
  supplierNotificationPreviewUrl?: string | null;

  // Commercial Baseline Comparison (Gate 3 / Gate 4 / Sales Calc)
  commercialBenchmark?: ProjectCommercialBenchmark | null;

  // Official EU CBAM Forecast Configuration & Frozen Snapshot (for Financial Dept Forecast vs Actual)
  cbamConfig?: {
    year: number;
    periodKey: string;
    etsPriceEur: number;
    cbamFactor: number;
    isProjectInEu: boolean;
  };
  cbamForecastYear?: number | null;
  cbamForecastEtsPriceEur?: number | null;
  cbamForecastFactor?: number | null;
  cbamForecastTco2?: number | null;
  cbamForecastEur?: number | null;
  cbamForecastSteelEur?: number | null;
  cbamForecastFlangeEur?: number | null;
  cbamForecastTowerEur?: number | null;
  
  // Additional technical flags
  scrapRate: number;
  flangeCurrency: string;
  flangeExchangeRate: number;
  steelMoqEntries?: AwardingProjectSteelMoqEntry[];
  cbamApplicable: boolean;
  carbonScore: "Low" | "Medium" | "High";

  // Excel-Style Award Proposal & Cost Breakdown Matrix
  awardProposal?: AwardingProposalSummary;
  costBreakdownMatrix?: AwardingCostBreakdownBidder[];

  // Approval View: Decision Matrix, Comments & Audit History
  decisionMatrix: AwardingDecisionBidder[];
  comments: AwardingComment[];
  history: AwardingHistoryEvent[];

  // Multi-Supplier Split & Tower Model Allocations
  towerModels: string[];
  allocations: AwardingAllocation[];

  // Logistics Evaluation Template Integration (from /logistics)
  logisticsEvaluation?: {
    quarter?: string;
    items: Array<{
      supplierName: string;
      pol?: string | null;
      transportMode?: string | null;
      comment?: string | null;
      preRun: number;
      portOpsOrigin: number;
      mainRun: number;
      co2Tax: number;
      bunkerHedging: number;
      demurrage: number;
      extrasCogh: number;
      vesselDischarge: number;
      finalRun: number;
      pod?: string | null;
      pricePerTower: number;
      projectTotal: number;
    }>;
  };
}

export function generateDecisionMatrix(
  recommendedMfr: string,
  recommendedPlant: string,
  recommendedCost: number,
  wtgCount: number,
  deliveryDate: string,
  region: string
): AwardingDecisionBidder[] {
  const isSouth = region.toLowerCase().includes("south") || region.toLowerCase().includes("spain") || recommendedPlant.toLowerCase().includes("spain");
  
  const alt1 = isSouth
    ? { mfr: "Haizea Wind Group", plant: "Bilbao Port (Quay), Spain", country: "Spain", costMult: 1.038, transit: 3, quality: 93, carbon: 48, scrap: 5.2, score: 88, strengths: ["Direct deepwater quay access at Port of Bilbao", "High automated welding capacity"], weaknesses: ["+3.8% conversion price premium"] }
    : { mfr: "CSWind Portugal", plant: "Aveiro Port, Portugal", country: "Portugal", costMult: 1.045, transit: 4, quality: 90, carbon: 52, scrap: 5.4, score: 85, strengths: ["Reliable sea shipping terminal", "Extensive serial track record in Europe"], weaknesses: ["Longer transit by vessel (+2 weeks)"] };

  const alt2 = {
    mfr: "KGW Schweriner Maschinenbau",
    plant: "Schwerin, Germany",
    country: "Germany",
    costMult: 1.074,
    transit: 2,
    quality: 95,
    carbon: 41,
    scrap: 4.8,
    score: 83,
    strengths: ["Highest DIBt compliance", "Low carbon footprint German grid"],
    weaknesses: ["+7.4% higher total cost", "Limited Q4 manufacturing capacity slots"]
  };

  const alt3 = {
    mfr: "GRI Renewable Industries",
    plant: "Seville / Galicia, Spain",
    country: "Spain",
    costMult: 1.058,
    transit: 3,
    quality: 89,
    carbon: 50,
    scrap: 5.5,
    score: 81,
    strengths: ["Multi-facility redundancy", "Competitive raw plate sourcing"],
    weaknesses: ["Higher inland logistics freight surcharge"]
  };

  return [
    {
      manufacturer: recommendedMfr,
      facility: recommendedPlant,
      country: recommendedPlant.includes("Spain") ? "Spain" : recommendedPlant.includes("Germany") ? "Germany" : recommendedPlant.includes("Denmark") ? "Denmark" : "Europe",
      costPerTowerEur: Math.round(recommendedCost),
      totalCostEur: Math.round(recommendedCost * wtgCount),
      costDiffEur: 0,
      costDiffPct: 0,
      transitWeeks: 2,
      deliveryDate: deliveryDate,
      qualityScore: 96,
      carbonEmissionsTonPerWtg: 44,
      scrapRatePct: 4.5,
      weightedScore: 94,
      isRecommended: true,
      strengths: [
        "Lowest total landed cost per WTG",
        "Confirmed manufacturing slot buffer in ExWorks schedule",
        "100% NDT weld pass rate in previous campaigns"
      ],
      weaknesses: []
    },
    {
      manufacturer: alt1.mfr,
      facility: alt1.plant,
      country: alt1.country,
      costPerTowerEur: Math.round(recommendedCost * alt1.costMult),
      totalCostEur: Math.round(recommendedCost * alt1.costMult * wtgCount),
      costDiffEur: Math.round(recommendedCost * (alt1.costMult - 1) * wtgCount),
      costDiffPct: Number(((alt1.costMult - 1) * 100).toFixed(1)),
      transitWeeks: alt1.transit,
      deliveryDate: deliveryDate,
      qualityScore: alt1.quality,
      carbonEmissionsTonPerWtg: alt1.carbon,
      scrapRatePct: alt1.scrap,
      weightedScore: alt1.score,
      isRecommended: false,
      strengths: alt1.strengths,
      weaknesses: alt1.weaknesses
    },
    {
      manufacturer: alt2.mfr,
      facility: alt2.plant,
      country: alt2.country,
      costPerTowerEur: Math.round(recommendedCost * alt2.costMult),
      totalCostEur: Math.round(recommendedCost * alt2.costMult * wtgCount),
      costDiffEur: Math.round(recommendedCost * (alt2.costMult - 1) * wtgCount),
      costDiffPct: Number(((alt2.costMult - 1) * 100).toFixed(1)),
      transitWeeks: alt2.transit,
      deliveryDate: deliveryDate,
      qualityScore: alt2.quality,
      carbonEmissionsTonPerWtg: alt2.carbon,
      scrapRatePct: alt2.scrap,
      weightedScore: alt2.score,
      isRecommended: false,
      strengths: alt2.strengths,
      weaknesses: alt2.weaknesses
    },
    {
      manufacturer: alt3.mfr,
      facility: alt3.plant,
      country: alt3.country,
      costPerTowerEur: Math.round(recommendedCost * alt3.costMult),
      totalCostEur: Math.round(recommendedCost * alt3.costMult * wtgCount),
      costDiffEur: Math.round(recommendedCost * (alt3.costMult - 1) * wtgCount),
      costDiffPct: Number(((alt3.costMult - 1) * 100).toFixed(1)),
      transitWeeks: alt3.transit,
      deliveryDate: deliveryDate,
      qualityScore: alt3.quality,
      carbonEmissionsTonPerWtg: alt3.carbon,
      scrapRatePct: alt3.scrap,
      weightedScore: alt3.score,
      isRecommended: false,
      strengths: alt3.strengths,
      weaknesses: alt3.weaknesses
    }
  ];
}

export function generateInitialComments(
  projectName: string,
  recommendedMfr: string,
  status: string,
  existingDecision?: any
): AwardingComment[] {
  const comments: AwardingComment[] = [];

  // Only include real comments if there is a real executive decision or real note in the DB
  if (
    existingDecision?.executiveNotes &&
    existingDecision.executiveNotes.trim() &&
    !existingDecision.executiveNotes.includes("Withdrawn from Sourcing Board agenda")
  ) {
    const isApproval = existingDecision.status === "awarded" || existingDecision.status === "approved" || existingDecision.status === "awarded_conditional";
    comments.push({
      id: `cmt-${existingDecision.id || "decision"}`,
      author: existingDecision.approvedBy || "Sourcing Board",
      role: isApproval ? "Sourcing Board Authority" : "Procurement Committee",
      timestamp: existingDecision.approvedAt
        ? existingDecision.approvedAt.substring(0, 16).replace("T", " ")
        : existingDecision.updatedAt
        ? existingDecision.updatedAt.substring(0, 16).replace("T", " ")
        : "Recorded Decision",
      content: existingDecision.executiveNotes,
      type: isApproval ? "approval" : "revision"
    });
  }

  return comments;
}

export function generateInitialHistory(
  projectName: string,
  status: string,
  deliveryDate: string,
  existingDecision?: any
): AwardingHistoryEvent[] {
  const events: AwardingHistoryEvent[] = [];

  // Real Master Schedule Demand Baseline
  if (deliveryDate) {
    events.push({
      id: "hist-ms",
      timestamp: "Master Schedule Baseline",
      user: "System (Master Schedule)",
      action: "Project Demand Registered",
      details: `Project linked from Master Schedule with target ExWorks slot ${deliveryDate}.`,
      type: "status"
    });
  }

  // Real database decisions if present
  if (existingDecision) {
    if (existingDecision.status === "awarded" || existingDecision.status === "approved") {
      events.push({
        id: "hist-appr",
        timestamp: existingDecision.approvedAt
          ? existingDecision.approvedAt.substring(0, 16).replace("T", " ")
          : "Verified Approval",
        user: existingDecision.approvedBy || "Sourcing Board",
        action: "Sourcing Board Decision: Awarded",
        details: existingDecision.executiveNotes || "Executive award approved by Sourcing Board. PO release authorized.",
        type: "approval"
      });
    } else if (existingDecision.status === "awarded_conditional") {
      events.push({
        id: "hist-cond",
        timestamp: existingDecision.approvedAt
          ? existingDecision.approvedAt.substring(0, 16).replace("T", " ")
          : "Conditional Sign-Off",
        user: existingDecision.approvedBy || "Sourcing Board",
        action: "Sourcing Board Decision: Awarded (Conditional)",
        details: existingDecision.executiveNotes || "Award approved subject to specific conditions.",
        type: "approval"
      });
    } else if (existingDecision.status === "ready_for_sb") {
      events.push({
        id: "hist-ready",
        timestamp: existingDecision.updatedAt
          ? existingDecision.updatedAt.substring(0, 16).replace("T", " ")
          : "Docket Finalized",
        user: existingDecision.approvedBy || "Lead Buyer",
        action: "Submitted: Ready for Sourcing Board",
        details: "Decision matrix and commercial proposal finalized. Ready for SB session.",
        type: "status"
      });
    } else if (existingDecision.status === "rejected" || existingDecision.status === "revision_requested") {
      events.push({
        id: "hist-rev",
        timestamp: existingDecision.updatedAt
          ? existingDecision.updatedAt.substring(0, 16).replace("T", " ")
          : "Revision Notice",
        user: existingDecision.approvedBy || "Sourcing Board",
        action: "Sourcing Board Decision: Rejected",
        details: existingDecision.executiveNotes || "Project rejected by Sourcing Board for renegotiation.",
        type: "revision"
      });
    }
  }

  return events;
}

export function generateCostBreakdownMatrix(
  projectName: string,
  country: string,
  towerModel: string,
  wtgCount: number,
  baseCostPerTower: number,
  recommendedMfr: string,
  isProjectAwarded: boolean = false
): { proposal: AwardingProposalSummary; matrix: AwardingCostBreakdownBidder[] } {
  const isBeauSoleil = projectName.toLowerCase().includes("beau soleil") || projectName.toLowerCase().includes("beso");

  if (isBeauSoleil) {
    const proposal: AwardingProposalSummary = {
      supplier: "CSWind TR",
      steelPlateCra: "XC2026 660 + Samsung790+10",
      steelPlateVolumeMt: 1400,
      flangeCra: "WuxiPaike-NX2027",
    };

    const matrix: AwardingCostBreakdownBidder[] = [
      {
        supplierName: "CSWTR Samsung",
        quoteValidity: "17/09/2026",
        steelPriceBasis: 675,
        steelMill: "XC2026 660 + Samsung790+10",
        whiteTower: 424815,
        steelPlate: 238203,
        steelGrossWeight: 353,
        flange: 42208,
        flangeRate: 1.39,
        productionCost: 144404,
        internals: 51898,
        totalTowerPrice: 476713,
        capacity: "Gemlik",
        volume: "",
        logCost: 220911,
        landedCost: 697624,
        cbamSteel: 0,
        cbamFlange: 0,
        cbamTower: 86391,
        total: 784015,
        isRecommended: true,
      },
      {
        supplierName: "Gesbey",
        quoteValidity: "00/01/1900",
        steelPriceBasis: 701,
        steelMill: "XC2026 660 + Samsung790+10",
        whiteTower: 428559,
        steelPlate: 242308,
        steelGrossWeight: 345.5,
        flange: 43769,
        flangeRate: 1.44,
        productionCost: 142481,
        internals: 53479,
        totalTowerPrice: 482038,
        capacity: "Gemlik",
        volume: "",
        logCost: 222010,
        landedCost: 704048,
        cbamSteel: 0,
        cbamFlange: 0,
        cbamTower: 86391,
        total: 790439,
        isRecommended: false,
      },
      {
        supplierName: "CSWTR XCnew+Samsung simulation",
        quoteValidity: "simulation",
        steelPriceBasis: 735,
        steelMill: "XC2027 750 + Samsung 790+10",
        whiteTower: 445943,
        steelPlate: 259331,
        steelGrossWeight: 353,
        flange: 42208,
        flangeRate: 1.39,
        productionCost: 144404,
        internals: 51898,
        totalTowerPrice: 497841,
        capacity: "New",
        volume: "",
        logCost: 220911,
        landedCost: 718752,
        cbamSteel: 0,
        cbamFlange: 0,
        cbamTower: 86391,
        total: 805143,
        isRecommended: false,
      },
      {
        supplierName: "CSWTR Xcnew simulation",
        quoteValidity: "simulation",
        steelPriceBasis: 741,
        steelMill: "XC2027 750 + Posco2027 825",
        whiteTower: 447983,
        steelPlate: 261371,
        steelGrossWeight: 353,
        flange: 42208,
        flangeRate: 1.39,
        productionCost: 144404,
        internals: 51898,
        totalTowerPrice: 499881,
        capacity: "New",
        volume: "",
        logCost: 220911,
        landedCost: 720792,
        cbamSteel: 0,
        cbamFlange: 0,
        cbamTower: 86391,
        total: 807183,
        isRecommended: false,
      },
      {
        supplierName: "CSWPT P2026 simulation",
        quoteValidity: "simulation",
        steelPriceBasis: 749,
        steelMill: "POSCO-NX2026_2",
        whiteTower: 480935,
        steelPlate: 265451,
        steelGrossWeight: 355,
        flange: 44651,
        flangeRate: 1.47,
        productionCost: 170833,
        internals: 55931,
        totalTowerPrice: 536866,
        capacity: "Old",
        volume: "",
        logCost: 210225,
        landedCost: 747091,
        cbamSteel: 37381,
        cbamFlange: 15004,
        cbamTower: 0,
        total: 799476,
        isRecommended: false,
      },
      {
        supplierName: "CSWPT P2027",
        quoteValidity: "14/09/2026",
        steelPriceBasis: 831,
        steelMill: "POSCO-NX2027_1",
        whiteTower: 510070,
        steelPlate: 294586,
        steelGrossWeight: 355,
        flange: 44651,
        flangeRate: 1.47,
        productionCost: 170833,
        internals: 55931,
        totalTowerPrice: 566001,
        capacity: "",
        volume: "",
        logCost: 210225,
        landedCost: 776226,
        cbamSteel: 37381,
        cbamFlange: 15004,
        cbamTower: 0,
        total: 828611,
        isRecommended: false,
      },
      {
        supplierName: "Eiffage P",
        quoteValidity: "05/09/2026",
        steelPriceBasis: 821,
        steelMill: "POSCO-NX2027_1",
        whiteTower: 525908,
        steelPlate: 287365,
        steelGrossWeight: 350,
        flange: 43611,
        flangeRate: 1.44,
        productionCost: 194933,
        internals: 50634,
        totalTowerPrice: 576542,
        capacity: "",
        volume: "",
        logCost: 210798,
        landedCost: 787340,
        cbamSteel: 36893,
        cbamFlange: 0,
        cbamTower: 0,
        total: 839237,
        isRecommended: false,
      },
      {
        supplierName: "CSWPT Arcelor",
        quoteValidity: "14/09/2026",
        steelPriceBasis: 932,
        steelMill: "ArcelorMittal-NX2027_1",
        whiteTower: 545951,
        steelPlate: 330468,
        steelGrossWeight: 355,
        flange: 44651,
        flangeRate: 1.47,
        productionCost: 170833,
        internals: 55931,
        totalTowerPrice: 601882,
        capacity: "",
        volume: "",
        logCost: 210225,
        landedCost: 812107,
        cbamSteel: 0,
        cbamFlange: 15004,
        cbamTower: 0,
        total: 827111,
        isRecommended: false,
      },
      {
        supplierName: "Eiffage",
        quoteValidity: "05/09/2026",
        steelPriceBasis: 905,
        steelMill: "ArcelorMittal-NX2027_1",
        whiteTower: 555203,
        steelPlate: 316660,
        steelGrossWeight: 350,
        flange: 43611,
        flangeRate: 1.44,
        productionCost: 194933,
        internals: 50634,
        totalTowerPrice: 605837,
        capacity: "",
        volume: "",
        logCost: 210798,
        landedCost: 816635,
        cbamSteel: 0,
        cbamFlange: 15004,
        cbamTower: 0,
        total: 831639,
        isRecommended: false,
      },
    ];

    return { proposal, matrix: matrix.sort((a, b) => a.total - b.total).map((b, i) => ({ ...b, isRecommended: isProjectAwarded && i === 0 })) };
  }

  // Generic dynamic breakdown calculated relative to project's baseline
  const baseTonnage = towerModel.includes("164") ? 380 : towerModel.includes("149") ? 350 : 310;
  const proposal: AwardingProposalSummary = {
    supplier: recommendedMfr || "CSWind TR",
    steelPlateCra: "XC2026 660 + Samsung790+10",
    steelPlateVolumeMt: Math.round(baseTonnage * wtgCount),
    flangeCra: "WuxiPaike-NX2027",
  };

  const steelBasis = 675;
  const plateCost = Math.round(baseTonnage * steelBasis);
  const flangeCost = Math.round(baseTonnage * 0.085 * 1400);
  const prodCost = Math.round(baseCostPerTower * 0.28);
  const whiteTower = plateCost + flangeCost + prodCost;
  const internals = Math.round(baseCostPerTower * 0.12);
  const towerExw = whiteTower + internals;
  const log = Math.round(baseCostPerTower * 0.32);
  const landed = towerExw + log;
  const cbam = country.toLowerCase().includes("spain") ? 0 : Math.round(baseTonnage * 85 * 2.8);

  const m1: AwardingCostBreakdownBidder = {
    supplierName: isProjectAwarded ? `${recommendedMfr} (Awarded)` : recommendedMfr,
    quoteValidity: "17/09/2026",
    steelPriceBasis: steelBasis,
    steelMill: "XC2026 660 + Samsung790+10",
    whiteTower,
    steelPlate: plateCost,
    steelGrossWeight: baseTonnage,
    flange: flangeCost,
    flangeRate: 1.40,
    productionCost: prodCost,
    internals,
    totalTowerPrice: towerExw,
    capacity: "Confirmed",
    volume: "",
    logCost: log,
    landedCost: landed,
    cbamSteel: 0,
    cbamFlange: 0,
    cbamTower: cbam,
    total: landed + cbam,
    isRecommended: true,
  };

  const m2: AwardingCostBreakdownBidder = {
    supplierName: "Gesbey",
    quoteValidity: "00/01/1900",
    steelPriceBasis: steelBasis + 26,
    steelMill: "XC2026 660 + Samsung790+10",
    whiteTower: Math.round(whiteTower * 1.01),
    steelPlate: Math.round(plateCost * 1.02),
    steelGrossWeight: baseTonnage - 5,
    flange: Math.round(flangeCost * 1.03),
    flangeRate: 1.44,
    productionCost: Math.round(prodCost * 0.99),
    internals: Math.round(internals * 1.03),
    totalTowerPrice: Math.round(towerExw * 1.01),
    capacity: "Gemlik",
    volume: "",
    logCost: Math.round(log * 1.01),
    landedCost: Math.round(landed * 1.01),
    cbamSteel: 0,
    cbamFlange: 0,
    cbamTower: cbam,
    total: Math.round((landed + cbam) * 1.008),
    isRecommended: false,
  };

  const m3: AwardingCostBreakdownBidder = {
    supplierName: "CSWind PT (POSCO)",
    quoteValidity: "14/09/2026",
    steelPriceBasis: steelBasis + 74,
    steelMill: "POSCO-NX2026_2",
    whiteTower: Math.round(whiteTower * 1.13),
    steelPlate: Math.round(plateCost * 1.11),
    steelGrossWeight: baseTonnage + 2,
    flange: Math.round(flangeCost * 1.05),
    flangeRate: 1.47,
    productionCost: Math.round(prodCost * 1.18),
    internals: Math.round(internals * 1.08),
    totalTowerPrice: Math.round(towerExw * 1.12),
    capacity: "Old",
    volume: "",
    logCost: Math.round(log * 0.95),
    landedCost: Math.round(landed * 1.07),
    cbamSteel: Math.round(baseTonnage * 85 * 1.2),
    cbamFlange: 15000,
    cbamTower: 0,
    total: Math.round((landed + cbam) * 1.05),
    isRecommended: false,
  };

  const m4: AwardingCostBreakdownBidder = {
    supplierName: "Eiffage (Arcelor)",
    quoteValidity: "05/09/2026",
    steelPriceBasis: steelBasis + 230,
    steelMill: "ArcelorMittal-NX2027_1",
    whiteTower: Math.round(whiteTower * 1.30),
    steelPlate: Math.round(plateCost * 1.33),
    steelGrossWeight: baseTonnage,
    flange: Math.round(flangeCost * 1.04),
    flangeRate: 1.44,
    productionCost: Math.round(prodCost * 1.35),
    internals: Math.round(internals * 0.98),
    totalTowerPrice: Math.round(towerExw * 1.27),
    capacity: "Standard",
    volume: "",
    logCost: Math.round(log * 0.95),
    landedCost: Math.round(landed * 1.17),
    cbamSteel: 0,
    cbamFlange: 15000,
    cbamTower: 0,
    total: Math.round((landed + cbam) * 1.11),
    isRecommended: false,
  };

  const sortedMatrix = [m1, m2, m3, m4]
    .map((b, i) => ({ ...b, isRecommended: isProjectAwarded && i === 0 }))
    .sort((a, b) => a.total - b.total);

  return { proposal, matrix: sortedMatrix };
}

function enrichMatrixWithOfficialCbam(input: {
  matrix: AwardingCostBreakdownBidder[];
  projectCountry: string;
  flangeCra?: string | null;
  deliveryDate?: string | null;
  cbamMaster: { parameters: CbamParameterRow[]; etsPrices: CbamEtsPriceRow[] };
  overrideYear?: number | null;
  overrideEtsPriceEur?: number | null;
  overrideCbamFactor?: number | null;
}): {
  matrix: AwardingCostBreakdownBidder[];
  cbamConfig: {
    year: number;
    periodKey: string;
    etsPriceEur: number;
    cbamFactor: number;
    isProjectInEu: boolean;
  };
} {
  const period = resolveProjectCbamPeriod(input.deliveryDate, input.cbamMaster.etsPrices);
  const year = input.overrideYear || period.year;
  const etsPriceEur = input.overrideEtsPriceEur ?? period.etsPriceEur;
  const cbamFactor = input.overrideCbamFactor ?? period.cbamFactor;
  const isProjectInEu = isEuCustomsTerritory(input.projectCountry);

  const enriched = input.matrix
    .map((b) => {
      const flangeWeightTonnes =
        b.flange > 0 && b.flangeRate > 0
          ? Number((b.flange / b.flangeRate / 1000).toFixed(2))
          : Number((b.steelGrossWeight * 0.085).toFixed(2));

      const evalRes = evaluateBidderCbam({
        projectCountry: input.projectCountry,
        supplierName: b.supplierName,
        steelMill: b.steelMill,
        flangeSource: input.flangeCra,
        steelGrossWeightTonnes: b.steelGrossWeight,
        flangeWeightTonnes,
        year,
        etsPriceEur,
        cbamFactorOverride: cbamFactor,
        parameters: input.cbamMaster.parameters,
      });

      const cbamSteel = evalRes.steel.costEur;
      const cbamFlange = evalRes.flange.costEur;
      const cbamTower = evalRes.tower.costEur;
      const total = Math.round(b.landedCost + cbamSteel + cbamFlange + cbamTower);

      return {
        ...b,
        flangeWeightTonnes,
        cbamSteel,
        cbamFlange,
        cbamTower,
        cbamSteelTco2: evalRes.steel.chargeableTco2,
        cbamFlangeTco2: evalRes.flange.chargeableTco2,
        cbamTowerTco2: evalRes.tower.chargeableTco2,
        cbamTotalTco2: evalRes.totalTco2,
        cbamBorderCase: evalRes.borderCase,
        cbamManufacturerCountry: evalRes.manufacturerCountry,
        cbamSteelOrigin: evalRes.steelOriginCountry,
        cbamFlangeOrigin: evalRes.flangeOriginCountry,
        total,
      };
    })
    .sort((a, b) => a.total - b.total);

  return {
    matrix: enriched,
    cbamConfig: {
      year,
      periodKey: period.periodKey,
      etsPriceEur,
      cbamFactor,
      isProjectInEu,
    },
  };
}

export const getCbamMasterConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ parameters: CbamParameterRow[]; etsPrices: CbamEtsPriceRow[] }> => {
    return loadCbamMasterData();
  }
);

export const getAwardingProjects = createServerFn({ method: "GET" }).handler(async (): Promise<AwardingProject[]> => {
  // 1. Fetch raw master schedule EXWORKS projects
  const msRows = await db
    .select()
    .from(dbMasterSchedule03Entrega)
    .where(
      and(
        isNotNull(dbMasterSchedule03Entrega.projectName),
        eq(dbMasterSchedule03Entrega.itemCode, "04_3_0")
      )
    )
    .orderBy(desc(dbMasterSchedule03Entrega.msIndex));

  // Deduplicate by projectName and collect unique tower models per project
  const uniqueMsMap = new Map<string, typeof msRows[0]>();
  const modelsByProjectName = new Map<string, Set<string>>();
  for (const row of msRows) {
    if (row.projectName) {
      if (!uniqueMsMap.has(row.projectName)) {
        uniqueMsMap.set(row.projectName, row);
      }
      if (row.fullTower) {
        if (!modelsByProjectName.has(row.projectName)) {
          modelsByProjectName.set(row.projectName, new Set());
        }
        row.fullTower.split(",").map(m => m.trim()).filter(Boolean).forEach(m => {
          modelsByProjectName.get(row.projectName!)!.add(m);
        });
      }
    }
  }

  await ensureAwardingGovernanceSchema();

  // 2. Fetch existing RFQs
  const rfqs = await db.select().from(dbConversionRfqs);
  const rfqBomItems = await db.select().from(dbConversionRfqBomItems);
  const rfqConvItems = await db.select().from(dbConversionRfqConversionItems);

  // 3. Fetch existing decisions
  const decisions = await db.select().from(dbAwardingDecisions);
  const decisionMap = new Map(decisions.map(d => [d.projectKey, d]));

  // 4. Fetch Logistics Evaluations, Items, Capa Planning schedules, Saved Allocations, Comments, Audit Log, Commercial Benchmarks & CBAM Master
  const [
    logisticsEvals,
    logisticsItems,
    capaSchedules,
    savedAllocations,
    savedComments,
    auditLogRows,
    benchmarkResolver,
    cbamMaster,
    steelContractRows,
    steelContractMfrRows,
    steelProjectAssignRows,
    mtfWeightsMap,
  ] = await Promise.all([
    db.select().from(dbProjectLogisticsEvaluations),
    db.select().from(dbProjectLogisticsItems),
    db.select().from(dbProjectTowerProductionSchedules),
    db.select().from(dbAwardingAllocations),
    db.select().from(dbAwardingComments),
    db.select().from(dbAwardingAuditLog).orderBy(asc(dbAwardingAuditLog.createdAt)).catch(() => []),
    loadCommercialBenchmarkResolver(),
    loadCbamMasterData(),
    db.select().from(dbSteelContracts),
    db.select().from(dbSteelContractManufacturers),
    db.select().from(dbSteelProjectAssignments),
    loadMtfPlateWeightsMap().catch(() => new Map()),
  ]);

  const steelContractById = new Map<string, (typeof steelContractRows)[number]>();
  const steelContractByName = new Map<string, (typeof steelContractRows)[number]>();
  for (const sc of steelContractRows) {
    steelContractById.set(sc.id, sc);
    if (sc.contractName) {
      steelContractByName.set(sc.contractName.trim().toLowerCase(), sc);
    }
  }
  const steelRoutesList: SteelContractRouteLike[] = steelContractMfrRows
    .filter((r): r is typeof r & { contractId: string } => Boolean(r.contractId))
    .map((r) => ({
      contractId: r.contractId,
      region: r.region,
      manufacturerName: r.manufacturerName,
      moq: r.moq,
    }));

  const resolveSteelContractRecord = (contractIdOrName: string | null | undefined) => {
    const raw = (contractIdOrName || "").trim();
    if (!raw) return null;
    const byId = steelContractById.get(raw);
    if (byId) return byId;
    const byName = steelContractByName.get(raw.toLowerCase());
    if (byName) return byName;
    // Also support comma-separated contract IDs (take first valid)
    if (raw.includes(",")) {
      for (const part of raw.split(",")) {
        const cleaned = part.trim();
        const found = steelContractById.get(cleaned) || steelContractByName.get(cleaned.toLowerCase());
        if (found) return found;
      }
    }
    return null;
  };

  const collectProjectSteelMoqEntries = (params: {
    projectKey: string;
    projectId?: string | null;
    projectName: string;
    awardingStatus: string;
    fallbackCountryOrRegion: string;
    fallbackTowerModel: string;
  }): AwardingProjectSteelMoqEntry[] => {
    const normName = params.projectName.trim().toLowerCase();
    const normKey = params.projectKey.trim().toLowerCase();
    const normProjId = (params.projectId || "").trim().toLowerCase();
    const results: AwardingProjectSteelMoqEntry[] = [];

    // 1. Collect from all Conversion RFQs matching this project
    const matchingRfqs = rfqs.filter(
      (r) =>
        (r.project && r.project.trim().toLowerCase() === normName) ||
        `rfq-awd-${r.id}`.toLowerCase() === normKey
    );

    for (const r of matchingRfqs) {
      const sc = resolveSteelContractRecord(r.steelContract);
      const millName = (sc?.supplierName || r.steelProvider || "").trim();
      const contractId = sc?.id || (r.steelContract || "").trim();
      const contractName = (sc?.contractName || r.steelContract || millName).trim();
      if (!millName && !contractName) continue;

      const routeInfo = resolveSteelContractRouteMoq({
        routes: steelRoutesList,
        contractId,
        towerManufacturer: r.manufacturerName,
        fallbackRegionOrCountry: params.fallbackCountryOrRegion,
      });

      const netT = Number(r.steelTonnage) || 0;
      const grossT = sanitizeRfqGrossSteel(netT, r.grossSteelTonnage);

      results.push({
        entryId: `rfq::${r.id}::${contractId || millName}::${routeInfo.destinationRegion}`,
        projectKey: params.projectKey,
        projectName: params.projectName,
        awardingStatus: params.awardingStatus,
        steelMill: millName || contractName,
        steelContractId: contractId || millName,
        steelContractName: contractName || millName,
        destinationRegion: routeInfo.destinationRegion,
        towerManufacturer: r.manufacturerName || "TBD",
        towerModel: r.model || params.fallbackTowerModel,
        wtgCount: Number(r.qty) || 0,
        netSteelTonnes: Math.round(netT),
        grossSteelTonnes: Math.round(grossT),
        moqTonnes: routeInfo.moqTonnes,
        source: "rfq",
        rfqId: r.id,
      });
    }

    // 2. Collect from Steel Project Assignments (db_steel_project_assignments)
    const matchingAssignments = steelProjectAssignRows.filter((a) => {
      const ak = (a.projectKey || "").trim().toLowerCase();
      return (ak && ak === normKey) || (normProjId && ak === normProjId) || ak === normName;
    });

    for (const a of matchingAssignments) {
      const sc = resolveSteelContractRecord(a.contractId);
      if (!sc) continue;
      const millName = (sc.supplierName || sc.contractName || "").trim();
      const contractName = (sc.contractName || sc.id).trim();
      const wtg = Math.max(0, Number(a.numTowersAssigned) || 0);
      const modelStr = a.towerModel || params.fallbackTowerModel;
      const mtfHit = resolveMtfPlateWeight(modelStr, mtfWeightsMap);
      const netT = mtfHit && mtfHit.platesNetMt > 0 ? Math.round(mtfHit.platesNetMt * wtg) : 0;
      const grossT = computeDefaultGrossSteel(netT);

      const routeInfo = resolveSteelContractRouteMoq({
        routes: steelRoutesList,
        contractId: sc.id,
        towerManufacturer: a.towerManufacturer,
        fallbackRegionOrCountry: a.towerManufacturerCountry || params.fallbackCountryOrRegion,
      });

      results.push({
        entryId: `assign::${a.id}::${sc.id}::${routeInfo.destinationRegion}`,
        projectKey: params.projectKey,
        projectName: params.projectName,
        awardingStatus: params.awardingStatus,
        steelMill: millName || contractName,
        steelContractId: sc.id,
        steelContractName: contractName,
        destinationRegion: routeInfo.destinationRegion,
        towerManufacturer: a.towerManufacturer || "TBD",
        towerModel: modelStr,
        wtgCount: wtg,
        netSteelTonnes: netT,
        grossSteelTonnes: grossT,
        moqTonnes: routeInfo.moqTonnes,
        source: "steel_assignment",
        rfqId: null,
      });
    }

    return results;
  };

  const auditHistoryByKey = new Map<string, AwardingHistoryEvent[]>();
  for (const row of auditLogRows) {
    const list = auditHistoryByKey.get(row.projectKey) || [];
    const evType: AwardingHistoryEvent["type"] =
      row.action.includes("APPROVED") || row.action.includes("AWARD")
        ? "approval"
        : row.action.includes("REJECT") || row.action.includes("REVISION")
          ? "revision"
          : "status";
    list.push({
      id: row.id,
      timestamp: row.createdAt ? String(row.createdAt).substring(0, 16).replace("T", " ") : "",
      user: `${row.actorName} (${row.actorRole})`,
      action: row.action,
      details: row.details || `Status changed from ${row.previousStatus || "—"} to ${row.newStatus}`,
      type: evType,
    });
    auditHistoryByKey.set(row.projectKey, list);
  }

  const commentsByKey = new Map<string, AwardingComment[]>();
  for (const cmt of savedComments) {
    const list = commentsByKey.get(cmt.projectKey) || [];
    list.push({
      id: cmt.id,
      author: cmt.authorName,
      role: cmt.authorRole,
      timestamp: cmt.createdAt ? cmt.createdAt.substring(0, 16).replace("T", " ") : "",
      content: cmt.content,
      type: "general",
    });
    commentsByKey.set(cmt.projectKey, list);
  }

  const allocationsByKey = new Map<string, AwardingAllocation[]>();
  for (const alloc of savedAllocations) {
    const list = allocationsByKey.get(alloc.projectKey) || [];
    list.push({
      id: alloc.id,
      projectKey: alloc.projectKey,
      supplierName: alloc.supplierName,
      towerModel: alloc.towerModel,
      wtgCount: alloc.wtgCount,
      unitCostEur: alloc.unitCostEur,
      totalCostEur: alloc.totalCostEur,
      sharePercent: alloc.sharePercent,
    });
    allocationsByKey.set(alloc.projectKey, list);
  }

  const projects: AwardingProject[] = [];

  // Also integrate any user-created RFQs from dbConversionRfqs that are quoted or under review
  const quotedRfqs = rfqs.filter(r => r.status === "Cotizado" || r.status === "En Revisión" || r.status === "Adjudicado");
  quotedRfqs.forEach(rfq => {
    const key = `RFQ-AWD-${rfq.id}`;
    if (projects.some(p => p.projectName === rfq.project)) return; // Skip if already covered

    const wtg = Number(rfq.qty) || 10;
    const convItems = rfqConvItems.filter(c => c.rfqId === rfq.id);
    const convPerTower = convItems.reduce((acc, c) => acc + (Number(c.cost) || 0), 0) || 65000;
    
    const boms = rfqBomItems.filter(b => b.rfqId === rfq.id);
    const steelBom = boms.filter(b => b.type === "steel");
    const flangesBom = boms.filter(b => b.type === "flanges");
    const internalsBom = boms.filter(b => b.type === "internals");

    const steelCostPerTower = steelBom.reduce((acc, b) => acc + (Number(b.unitPrice) || 0), 0) || 110000;
    const flangesCostPerTower = flangesBom.reduce((acc, b) => acc + (Number(b.unitPrice) || 0), 0) || 45000;
    const internalsCostPerTower = internalsBom.reduce((acc, b) => acc + (Number(b.unitPrice) || 0), 0) || 36000;
    let logCostPerTower = (Number(rfq.logisticsCostLadder) + Number(rfq.logisticsCostPlatform) + Number(rfq.logisticsCostLift)) || 12000;
    let logProvider = "Nordex Logistics";
    let logSpec = "Inbound and delivery freight";

    // Match logistics evaluation if completed by Logistics department
    const matchingEval = logisticsEvals.find(
      e => (rfq.project && e.projectName?.trim().toLowerCase() === rfq.project.trim().toLowerCase()) ||
           e.projectCode?.trim().toLowerCase() === key.toLowerCase() ||
           (rfq.project && e.projectCode?.trim().toLowerCase() === rfq.project.trim().toLowerCase())
    );

    let logisticsEvalData: AwardingProject["logisticsEvaluation"] = undefined;
    if (matchingEval) {
      const matchedItems = logisticsItems
        .filter(i => i.evaluationId === matchingEval.id)
        .map(i => ({
          supplierName: i.supplierName,
          pol: i.pol,
          transportMode: i.transportMode,
          comment: i.comment,
          preRun: Number(i.preRun) || 0,
          portOpsOrigin: Number(i.portOpsOrigin) || 0,
          mainRun: Number(i.mainRun) || 0,
          co2Tax: Number(i.co2Tax) || 0,
          bunkerHedging: Number(i.bunkerHedging) || 0,
          demurrage: Number(i.demurrage) || 0,
          extrasCogh: Number(i.extrasCogh) || 0,
          vesselDischarge: Number(i.vesselDischarge) || 0,
          finalRun: Number(i.finalRun) || 0,
          pod: i.pod,
          pricePerTower: Number(i.pricePerTower) || 0,
          projectTotal: Number(i.projectTotal) || 0,
        }));

      logisticsEvalData = {
        quarter: matchingEval.quarter || undefined,
        items: matchedItems,
      };

      const matchedMfr = matchedItems.find(
        i => i.pricePerTower > 0 && rfq.manufacturerName && (
          i.supplierName.toLowerCase().includes(rfq.manufacturerName.toLowerCase()) ||
          rfq.manufacturerName.toLowerCase().includes(i.supplierName.toLowerCase())
        )
      ) || matchedItems.find(i => i.pricePerTower > 0);

      if (matchedMfr) {
        logCostPerTower = matchedMfr.pricePerTower;
        logProvider = `${matchedMfr.supplierName} (${matchedMfr.transportMode || "Logistics"})`;
        logSpec = `POL: ${matchedMfr.pol || "-"} -> POD: ${matchedMfr.pod || "-"}`;
      }
    }

    const costPerTower = steelCostPerTower + flangesCostPerTower + internalsCostPerTower + convPerTower + logCostPerTower;
    const totalProjectCost = costPerTower * wtg;
    const targetBudgetPerTower = Math.round(costPerTower * 1.06);
    const targetBudgetTotal = targetBudgetPerTower * wtg;
    const savingsTotal = targetBudgetTotal - totalProjectCost;
    const savingsPercent = Number(((savingsTotal / targetBudgetTotal) * 100).toFixed(1));

    const existingDecision = decisionMap.get(key);

    const pillars: AwardingPillarCost[] = [
      {
        pillar: "steel",
        name: "Steel Heavy Plate",
        provider: rfq.steelProvider || "ArcelorMittal",
        spec: `Contract ${rfq.steelContract || 'CTR-2026-EU'}`,
        costPerTower: steelCostPerTower,
        totalCost: steelCostPerTower * wtg,
        percentage: Number(((steelCostPerTower / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "flanges",
        name: "Flanges & Door Frames",
        provider: "Flanges Supplier",
        spec: `Currency: ${rfq.flangeCurrency || 'EUR'} (FX: ${rfq.flangeExchangeRate || 1.0})`,
        costPerTower: flangesCostPerTower,
        totalCost: flangesCostPerTower * wtg,
        percentage: Number(((flangesCostPerTower / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "internals",
        name: "Internal Components Kit",
        provider: "Official Master Catalog",
        spec: "Full Tower Internal Kit",
        costPerTower: internalsCostPerTower,
        totalCost: internalsCostPerTower * wtg,
        percentage: Number(((internalsCostPerTower / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "conversion",
        name: "Tower Conversion (Labour)",
        provider: rfq.manufacturerName || "Qualified Tower Mfr",
        spec: "Cutting, Rolling, Welding, Blasting, Painting",
        costPerTower: convPerTower,
        totalCost: convPerTower * wtg,
        percentage: Number(((convPerTower / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "logistics",
        name: "Logistics & Transport",
        provider: logProvider,
        spec: logSpec,
        costPerTower: logCostPerTower,
        totalCost: logCostPerTower * wtg,
        percentage: Number(((logCostPerTower / costPerTower) * 100).toFixed(1))
      }
    ];

    const projName = rfq.project || `Project ${rfq.id}`;
    const towerModelStr = rfq.model || "N149/5.X";
    const msModels = modelsByProjectName.get(projName);
    const towerModels = msModels && msModels.size > 0
      ? Array.from(msModels)
      : towerModelStr.split(",").map(m => m.trim()).filter(Boolean);
    const projectAllocations = allocationsByKey.get(key) || allocationsByKey.get(projName) || [];

    const hasAllFourPillars =
      steelCostPerTower > 0 &&
      flangesCostPerTower > 0 &&
      internalsCostPerTower > 0 &&
      convPerTower > 0;
    const resolvedRfqStatus: AwardingStatus =
      (existingDecision?.status as AwardingStatus) ||
      (rfq.status === "Adjudicado" ? "awarded" : hasAllFourPillars ? "ready_for_sb" : "pending");
    const isRfqAwarded = resolvedRfqStatus === "awarded" || resolvedRfqStatus === "approved" || resolvedRfqStatus === "awarded_conditional";

    const { proposal, matrix: rawMatrix } = generateCostBreakdownMatrix(
      projName,
      "Europe",
      towerModelStr,
      wtg,
      costPerTower,
      rfq.manufacturerName || "Qualified Tower Manufacturer",
      isRfqAwarded
    );

    const { matrix, cbamConfig } = enrichMatrixWithOfficialCbam({
      matrix: rawMatrix,
      projectCountry: "Europe",
      flangeCra: proposal.flangeCra,
      deliveryDate: "2026-12-15",
      cbamMaster,
      overrideYear: existingDecision?.cbamForecastYear,
      overrideEtsPriceEur: existingDecision?.cbamForecastEtsPriceEur,
      overrideCbamFactor: existingDecision?.cbamForecastFactor,
    });

    if (projectAllocations.length > 0) {
      const uniqueSuppliers = Array.from(new Set(projectAllocations.map(a => a.supplierName)));
      proposal.supplier = uniqueSuppliers.length === 1
        ? uniqueSuppliers[0]
        : `Split Award (${uniqueSuppliers.join(" + ")})`;
    }

    projects.push({
      id: `${key}::${projName}`,
      projectKey: key,
      projectName: projName,
      country: "Europe",
      region: "EU",
      towerModel: towerModelStr,
      wtgCount: wtg,
      deliveryDate: "2026-12-15",
      recommendedManufacturer: projectAllocations.length > 0
        ? proposal.supplier
        : (rfq.manufacturerName || "Qualified Tower Manufacturer"),
      plantLocation: "Certified EU Facility",
      transitTimeWeeks: 2,
      targetBudgetPerTower,
      targetBudgetTotal,
      costPerTower,
      totalProjectCost,
      savingsTotal,
      savingsPercent,
      pillars,
      status: (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "ready_for_sb"),
      approvedBy: existingDecision?.approvedBy,
      approvedAt: existingDecision?.approvedAt,
      awardedByUserId: existingDecision?.awardedByUserId ?? null,
      awardedByName: existingDecision?.awardedByName ?? existingDecision?.approvedBy ?? null,
      awardedByRole: existingDecision?.awardedByRole ?? null,
      awardedAt: existingDecision?.awardedAt ?? existingDecision?.approvedAt ?? null,
      vpStatus: (existingDecision?.vpStatus as AwardingVpStatus | null) ?? null,
      vpApprovedByUserId: existingDecision?.vpApprovedByUserId ?? null,
      vpApprovedByName: existingDecision?.vpApprovedByName ?? null,
      vpApprovedAt: existingDecision?.vpApprovedAt ?? null,
      vpNotes: existingDecision?.vpNotes ?? null,
      commercialBenchmark: benchmarkResolver.resolve({
        projectName: projName,
        projectId: null,
        towerName: towerModelStr,
        country: "Europe",
        wtgCount: wtg,
      }),
      cbamConfig,
      cbamForecastYear: existingDecision?.cbamForecastYear ?? null,
      cbamForecastEtsPriceEur: existingDecision?.cbamForecastEtsPriceEur ?? null,
      cbamForecastFactor: existingDecision?.cbamForecastFactor ?? null,
      cbamForecastTco2: existingDecision?.cbamForecastTco2 ?? null,
      cbamForecastEur: existingDecision?.cbamForecastEur ?? null,
      cbamForecastSteelEur: existingDecision?.cbamForecastSteelEur ?? null,
      cbamForecastFlangeEur: existingDecision?.cbamForecastFlangeEur ?? null,
      cbamForecastTowerEur: existingDecision?.cbamForecastTowerEur ?? null,
      rationale: existingDecision?.rationale || "Validated via Conversion Supplier Portal with verified Gross Weight & process scrap rates.",
      executiveNotes: existingDecision?.executiveNotes,
      conditionalConditions: (existingDecision?.status === "awarded_conditional" ? existingDecision?.executiveNotes : null) || null,
      rejectionReason: (existingDecision?.status === "rejected" ? existingDecision?.executiveNotes : null) || null,
      supplierNotifiedAt: existingDecision?.supplierNotifiedAt ?? null,
      supplierNotifiedBy: existingDecision?.supplierNotifiedBy ?? null,
      supplierNotifiedEmails: existingDecision?.supplierNotifiedEmails ?? null,
      supplierNotificationStatus:
        (existingDecision?.supplierNotificationStatus as "sent" | "no_recipients" | "failed" | null) ?? null,
      supplierNotificationPreviewUrl: existingDecision?.supplierNotificationPreviewUrl ?? null,
      scrapRate: 3.0,
      flangeCurrency: rfq.flangeCurrency || "EUR",
      flangeExchangeRate: Number(rfq.flangeExchangeRate) || 1.0,
      steelMoqEntries: collectProjectSteelMoqEntries({
        projectKey: key,
        projectName: projName,
        awardingStatus: resolvedRfqStatus,
        fallbackCountryOrRegion: "Europe",
        fallbackTowerModel: towerModelStr,
      }),
      cbamApplicable: cbamConfig.isProjectInEu,
      carbonScore: "Low",
      logisticsEvaluation: logisticsEvalData,
      awardProposal: proposal,
      costBreakdownMatrix: matrix,
      decisionMatrix: generateDecisionMatrix(rfq.manufacturerName || "Qualified Tower Manufacturer", "Certified EU Facility", costPerTower, wtg, "2026-12-15", "EU"),
      comments: [
        ...generateInitialComments(projName, rfq.manufacturerName || "Qualified Tower Manufacturer", (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "ready_for_sb"), existingDecision),
        ...(commentsByKey.get(key) || []),
      ],
      history: [
        ...generateInitialHistory(projName, (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "ready_for_sb"), "2026-12-15", existingDecision),
        ...(auditHistoryByKey.get(key) || []),
      ],
      towerModels: towerModels.length > 0 ? towerModels : [towerModelStr],
      allocations: projectAllocations,
    });
  });

  // 5. Integrate all remaining real Master Schedule projects, cross-referenced with Capa Planning
  uniqueMsMap.forEach((ms) => {
    const projectName = ms.projectName || "Unnamed Project";
    const cleanProjName = projectName.trim().toLowerCase();

    // Skip if already included from quotedRfqs
    if (projects.some(p => p.projectName.trim().toLowerCase() === cleanProjName)) return;

    const key = ms.projectKey || ms.projectId || `MS-${projectName.replace(/\s+/g, "-").toUpperCase()}`;
    const existingDecision = decisionMap.get(key) || decisionMap.get(projectName);

    // Match Capa Planning schedules
    const matchedCapa = capaSchedules.filter(cs => {
      const csName = (cs.projectName || "").trim().toLowerCase();
      if (csName && (csName === cleanProjName || cleanProjName.includes(csName) || csName.includes(cleanProjName))) return true;
      if (cs.projectId && (cs.projectId === ms.projectId || cs.projectId === ms.projectKey)) return true;
      if (cs.projectKey && (cs.projectKey === ms.projectKey || cs.projectKey === ms.projectId)) return true;
      if (cs.pspElement && (cs.pspElement === ms.projectId || cs.pspElement === ms.projectKey)) return true;
      return false;
    });

    const isValidMfr = (val: string | null | undefined): val is string => {
      if (!val) return false;
      const norm = val.trim().toLowerCase();
      return norm !== "" && norm !== "no" && norm !== "n/a" && norm !== "none" && norm !== "tbd" && norm !== "-";
    };

    const isCapaAwarded = matchedCapa.some(c => c.isAwarded);
    const capaOrderedList = Array.from(
      new Set(
        matchedCapa
          .map(c => c.ordered)
          .filter(isValidMfr)
          .map(v => v.trim())
      )
    );
    const capaOrdered = capaOrderedList.join(", ") || null;

    const capaDates = matchedCapa
      .map(c => c.firstExwDate)
      .filter((d): d is string => Boolean(d && typeof d === "string" && d.trim() !== ""));
    capaDates.sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    const deliveryDate = capaDates[0] || ms.acInstallationStart || ms.installationStartDate || "TBD";

    const resolvedStatus: AwardingStatus =
      (existingDecision?.status as AwardingStatus) ||
      (isCapaAwarded ? "awarded" : "pending");

    const msManufacturer = isValidMfr(ms.towerManufacturer) ? ms.towerManufacturer.trim() : null;
    const mfr = existingDecision?.awardedManufacturer || capaOrdered || msManufacturer || "TBD (Not Awarded)";
    const country = ms.country || "Europe";
    const region = ms.towerManufacturerRegion || "Europe";
    const towerModel = ms.fullTower || "Standard Steel Tower";
    const wtg = Number(ms.wtgTotal) || 1;

    // Check for real evaluated logistics
    const matchingEval = logisticsEvals.find(
      e => e.projectName?.trim().toLowerCase() === cleanProjName ||
           e.projectCode?.trim().toLowerCase() === key.toLowerCase() ||
           e.projectCode?.trim().toLowerCase() === cleanProjName
    );

    let logisticsEvalData: AwardingProject["logisticsEvaluation"] = undefined;
    let logisticsCost = 0;
    let logisticsProvider = "Pending Logistics Evaluation";
    let logisticsSpec = "Awaiting route & freight quote";

    if (matchingEval) {
      const matchedItems = logisticsItems
        .filter(i => i.evaluationId === matchingEval.id)
        .map(i => ({
          supplierName: i.supplierName,
          pol: i.pol,
          transportMode: i.transportMode,
          comment: i.comment,
          preRun: Number(i.preRun) || 0,
          portOpsOrigin: Number(i.portOpsOrigin) || 0,
          mainRun: Number(i.mainRun) || 0,
          co2Tax: Number(i.co2Tax) || 0,
          bunkerHedging: Number(i.bunkerHedging) || 0,
          demurrage: Number(i.demurrage) || 0,
          extrasCogh: Number(i.extrasCogh) || 0,
          vesselDischarge: Number(i.vesselDischarge) || 0,
          finalRun: Number(i.finalRun) || 0,
          pod: i.pod,
          pricePerTower: Number(i.pricePerTower) || 0,
          projectTotal: Number(i.projectTotal) || 0,
        }));

      logisticsEvalData = {
        quarter: matchingEval.quarter || undefined,
        items: matchedItems,
      };

      const matchedMfrItem = matchedItems.find(
        i => i.pricePerTower > 0 && (
          i.supplierName.toLowerCase().includes(mfr.toLowerCase()) ||
          mfr.toLowerCase().includes(i.supplierName.toLowerCase())
        )
      ) || matchedItems.find(i => i.pricePerTower > 0);

      if (matchedMfrItem) {
        logisticsCost = matchedMfrItem.pricePerTower;
        logisticsProvider = `${matchedMfrItem.supplierName} (${matchedMfrItem.transportMode || "Logistics"})`;
        logisticsSpec = `POL: ${matchedMfrItem.pol || "-"} -> POD: ${matchedMfrItem.pod || "-"}`;
      }
    }

    const costPerTower = logisticsCost;
    const totalProjectCost = costPerTower * wtg;

    const pillars: AwardingPillarCost[] = [
      {
        pillar: "steel",
        name: "Steel Heavy Plate",
        provider: "Pending Allocation",
        spec: "Awaiting BOM & Steel CRA",
        costPerTower: 0,
        totalCost: 0,
        percentage: 0
      },
      {
        pillar: "flanges",
        name: "Flanges & Door Frames",
        provider: "Pending Allocation",
        spec: "Awaiting Flange RFQ",
        costPerTower: 0,
        totalCost: 0,
        percentage: 0
      },
      {
        pillar: "internals",
        name: "Internal Components Kit",
        provider: "Pending Allocation",
        spec: "Awaiting Internals BOM",
        costPerTower: 0,
        totalCost: 0,
        percentage: 0
      },
      {
        pillar: "conversion",
        name: "Tower Conversion (Labour)",
        provider: mfr,
        spec: isCapaAwarded ? "Awarded in Capa Planning" : "Awaiting Conversion RFQ",
        costPerTower: 0,
        totalCost: 0,
        percentage: 0
      },
      {
        pillar: "logistics",
        name: "Logistics & Transport",
        provider: logisticsProvider,
        spec: logisticsSpec,
        costPerTower: logisticsCost,
        totalCost: logisticsCost * wtg,
        percentage: costPerTower > 0 ? 100 : 0
      }
    ];

    const msModels = modelsByProjectName.get(projectName);
    const towerModels = msModels && msModels.size > 0
      ? Array.from(msModels)
      : towerModel.split(",").map(m => m.trim()).filter(Boolean);
    const projectAllocations = allocationsByKey.get(key) || allocationsByKey.get(projectName) || [];

    const isMsAwarded = resolvedStatus === "awarded" || resolvedStatus === "approved" || resolvedStatus === "awarded_conditional";
    const { proposal, matrix } = generateCostBreakdownMatrix(
      projectName,
      country,
      towerModel,
      wtg,
      costPerTower,
      mfr,
      isMsAwarded
    );

    if (projectAllocations.length > 0) {
      const uniqueSuppliers = Array.from(new Set(projectAllocations.map(a => a.supplierName)));
      proposal.supplier = uniqueSuppliers.length === 1
        ? uniqueSuppliers[0]
        : `Split Award (${uniqueSuppliers.join(" + ")})`;
    }

    const { matrix: enrichedMatrix, cbamConfig } = enrichMatrixWithOfficialCbam({
      matrix,
      projectCountry: country,
      flangeCra: proposal.flangeCra,
      deliveryDate,
      cbamMaster,
      overrideYear: existingDecision?.cbamForecastYear,
      overrideEtsPriceEur: existingDecision?.cbamForecastEtsPriceEur,
      overrideCbamFactor: existingDecision?.cbamForecastFactor,
    });

    const defaultRationale = isCapaAwarded
      ? `Pre-classified as Awarded from Capa Planning (${capaOrdered || "Ordered"}).`
      : "Planned in Master Schedule; awaiting quoted Conversion RFQ for Sourcing Board review.";

    projects.push({
      id: `${key}::${projectName}`,
      projectKey: key,
      projectName,
      country,
      region,
      towerModel,
      wtgCount: wtg,
      deliveryDate,
      recommendedManufacturer: projectAllocations.length > 0 ? proposal.supplier : mfr,
      plantLocation: ms.towerManufacturerCountry || "TBD",
      transitTimeWeeks: 2,
      targetBudgetPerTower: 0,
      targetBudgetTotal: 0,
      costPerTower,
      totalProjectCost,
      savingsTotal: 0,
      savingsPercent: 0,
      pillars,
      status: resolvedStatus,
      approvedBy: existingDecision?.approvedBy || (isCapaAwarded ? "Capa Planning" : null),
      approvedAt: existingDecision?.approvedAt || null,
      awardedByUserId: existingDecision?.awardedByUserId ?? null,
      awardedByName: existingDecision?.awardedByName ?? existingDecision?.approvedBy ?? (isCapaAwarded ? "Capa Planning" : null),
      awardedByRole: existingDecision?.awardedByRole ?? null,
      awardedAt: existingDecision?.awardedAt ?? existingDecision?.approvedAt ?? null,
      vpStatus: (existingDecision?.vpStatus as AwardingVpStatus | null) ?? null,
      vpApprovedByUserId: existingDecision?.vpApprovedByUserId ?? null,
      vpApprovedByName: existingDecision?.vpApprovedByName ?? null,
      vpApprovedAt: existingDecision?.vpApprovedAt ?? null,
      vpNotes: existingDecision?.vpNotes ?? null,
      commercialBenchmark: benchmarkResolver.resolve({
        projectName,
        projectId: ms.projectId,
        towerName: ms.fullTower || towerModel,
        country,
        wtgCount: wtg,
      }),
      cbamConfig,
      cbamForecastYear: existingDecision?.cbamForecastYear ?? null,
      cbamForecastEtsPriceEur: existingDecision?.cbamForecastEtsPriceEur ?? null,
      cbamForecastFactor: existingDecision?.cbamForecastFactor ?? null,
      cbamForecastTco2: existingDecision?.cbamForecastTco2 ?? null,
      cbamForecastEur: existingDecision?.cbamForecastEur ?? null,
      cbamForecastSteelEur: existingDecision?.cbamForecastSteelEur ?? null,
      cbamForecastFlangeEur: existingDecision?.cbamForecastFlangeEur ?? null,
      cbamForecastTowerEur: existingDecision?.cbamForecastTowerEur ?? null,
      rationale: existingDecision?.rationale || defaultRationale,
      executiveNotes: existingDecision?.executiveNotes || null,
      conditionalConditions: (existingDecision?.status === "awarded_conditional" ? existingDecision?.executiveNotes : null) || null,
      rejectionReason: (existingDecision?.status === "rejected" ? existingDecision?.executiveNotes : null) || null,
      supplierNotifiedAt: existingDecision?.supplierNotifiedAt ?? null,
      supplierNotifiedBy: existingDecision?.supplierNotifiedBy ?? null,
      supplierNotifiedEmails: existingDecision?.supplierNotifiedEmails ?? null,
      supplierNotificationStatus:
        (existingDecision?.supplierNotificationStatus as "sent" | "no_recipients" | "failed" | null) ?? null,
      supplierNotificationPreviewUrl: existingDecision?.supplierNotificationPreviewUrl ?? null,
      scrapRate: 3.0,
      flangeCurrency: "EUR",
      flangeExchangeRate: 1.0,
      steelMoqEntries: collectProjectSteelMoqEntries({
        projectKey: key,
        projectId: ms.projectId,
        projectName,
        awardingStatus: resolvedStatus,
        fallbackCountryOrRegion: ms.towerManufacturerCountry || region || country,
        fallbackTowerModel: towerModel,
      }),
      cbamApplicable: cbamConfig.isProjectInEu,
      carbonScore: "Low",
      logisticsEvaluation: logisticsEvalData,
      awardProposal: proposal,
      costBreakdownMatrix: enrichedMatrix,
      decisionMatrix: generateDecisionMatrix(mfr, ms.towerManufacturerCountry || "TBD", costPerTower, wtg, deliveryDate, region),
      comments: [
        ...generateInitialComments(projectName, mfr, resolvedStatus, existingDecision),
        ...(commentsByKey.get(key) || []),
      ],
      history: [
        ...generateInitialHistory(projectName, resolvedStatus, deliveryDate, existingDecision),
        ...(auditHistoryByKey.get(key) || []),
      ],
      towerModels: towerModels.length > 0 ? towerModels : [towerModel],
      allocations: projectAllocations,
    });
  });

  return projects;
});

const VP_USER_IDS = new Set([
  "roberto-de-castro-awarding",
  "roberto-de-castro-director",
]);

const LOCKED_DECISION_STATUSES = new Set<string>([
  "pending_vp_approval",
  "awarded",
  "approved",
  "awarded_conditional",
]);

function isAuthoritativeVpUser(actorUserId?: string, actorRole?: string): boolean {
  if (actorUserId && VP_USER_IDS.has(actorUserId)) return true;
  return (actorRole || "").toLowerCase().includes("vice president");
}

async function resolveVerifiedAwardingActor(fallback: {
  actorUserId?: string;
  actorName?: string;
  actorRole?: string;
}): Promise<{ actorUserId: string; actorName: string; actorRole: string; actorIsVp: boolean }> {
  const session = await getServerSessionUser();
  if (session.user) {
    return {
      actorUserId: session.user.id,
      actorName: session.user.name,
      actorRole: session.user.roleTitle,
      actorIsVp: session.user.isVp || isAuthoritativeVpUser(session.user.id, session.user.roleTitle),
    };
  }
  if (session.ssoConfigured) {
    throw new Error("Authentication required. Please sign in with your Nordex Microsoft Entra ID account.");
  }
  const actorUserId = fallback.actorUserId || "unknown-user";
  const actorName = fallback.actorName || "Nordex User";
  const actorRole = fallback.actorRole || "Procurement";
  return {
    actorUserId,
    actorName,
    actorRole,
    actorIsVp: isAuthoritativeVpUser(actorUserId, actorRole),
  };
}

export interface AwardNotificationSupplierDelivery {
  supplierName: string;
  recipients: string[];
  sent: boolean;
  previewUrl?: string | null;
  pdfFilename: string;
  pdfBase64?: string;
  totalWtgAwarded: number;
  totalAwardedEur: number;
  error?: string | null;
}

export interface AwardNotificationDispatchSummary {
  status: "sent" | "no_recipients" | "failed";
  notifiedAt: string | null;
  notifiedBy: string;
  allRecipients: string[];
  previewUrl: string | null;
  deliveries: AwardNotificationSupplierDelivery[];
}

function normalizeSupplierKey(name: string | null | undefined): string {
  return (name || "")
    .replace(/\s*\(Awarded\)\s*$/i, "")
    .trim()
    .toLowerCase();
}

function parseEmailList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of raw.split(/[,;\n]+/)) {
    const cleaned = token.trim();
    if (cleaned && cleaned.includes("@")) {
      const key = cleaned.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(cleaned);
      }
    }
  }
  return out;
}

function extractContractLabels(
  primaryContract: string | null | undefined,
  matrixJson: unknown,
  contractNameMap: Map<string, string>
): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  const pushLabel = (raw: string | null | undefined) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const resolved = contractNameMap.get(trimmed) || trimmed;
    const key = resolved.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      labels.push(resolved);
    }
  };

  if (Array.isArray(matrixJson)) {
    for (const item of matrixJson) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        const contractRaw =
          typeof rec.contract === "string"
            ? rec.contract
            : typeof rec.contractId === "string"
              ? rec.contractId
              : "";
        const compRaw =
          typeof rec.component === "string"
            ? rec.component
            : typeof rec.supplierName === "string"
              ? rec.supplierName
              : "";
        if (contractRaw) {
          const resolved = contractNameMap.get(contractRaw.trim()) || contractRaw.trim();
          pushLabel(compRaw && compRaw.toLowerCase() !== resolved.toLowerCase() ? `${compRaw} (${resolved})` : resolved);
        }
      }
    }
  }

  if (labels.length === 0 && primaryContract) {
    pushLabel(primaryContract);
  }
  return labels;
}

async function buildAndDispatchAwardNotifications(params: {
  projectKey: string;
  projectName: string;
  awardStatus: "awarded" | "awarded_conditional";
  awardedManufacturerFallback?: string | null;
  finalAwardedEurFallback?: number | null;
  awardedByName: string;
  vpApprovedByName: string;
  conditionsNote?: string | null;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  mode: "auto_send" | "resend" | "preview";
  overrideEmails?: string;
  customMessage?: string;
  includePdfBase64?: boolean;
}): Promise<AwardNotificationDispatchSummary> {
  const now = new Date().toISOString();

  const [
    allocRows,
    msRows,
    rfqRows,
    mfrRows,
    contactRows,
    capaRows,
    steelCtrRows,
    flangesCtrRows,
    internalsCtrRows,
  ] = await Promise.all([
    db.select().from(dbAwardingAllocations).where(eq(dbAwardingAllocations.projectKey, params.projectKey)),
    db.select().from(dbMasterSchedule03Entrega),
    db.select().from(dbConversionRfqs),
    db.select().from(dbConversionManufacturers),
    db.select().from(dbConversionManufacturerContacts),
    db.select().from(dbProjectTowerProductionSchedules),
    db.select({ id: dbSteelContracts.id, name: dbSteelContracts.contractName, supplier: dbSteelContracts.supplierName }).from(dbSteelContracts),
    db.select({ id: dbFlangesContracts.id, name: dbFlangesContracts.contractName, supplier: dbFlangesContracts.supplierName }).from(dbFlangesContracts),
    db.select({ id: dbInternalsContracts.id, name: dbInternalsContracts.contractName, supplier: dbInternalsContracts.supplierName }).from(dbInternalsContracts),
  ]);

  const contractNameMap = new Map<string, string>();
  for (const c of [...steelCtrRows, ...flangesCtrRows, ...internalsCtrRows]) {
    if (c.id) contractNameMap.set(c.id, c.name || c.supplier || c.id);
  }

  // Match Master Schedule rows for this project
  const normProjName = params.projectName.trim().toLowerCase();
  const matchedMs = msRows.filter(
    (m) =>
      (m.projectKey && m.projectKey === params.projectKey) ||
      (m.projectName && m.projectName.trim().toLowerCase() === normProjName)
  );
  const primaryMs = matchedMs[0] ?? null;
  const totalProjectWtgs =
    matchedMs.reduce((sum, m) => sum + (Number(m.wtgTotal) || 0), 0) ||
    allocRows.reduce((sum, a) => sum + (Number(a.wtgCount) || 0), 0) ||
    1;
  const country = primaryMs?.country || "Europe";
  const region = primaryMs?.towerManufacturerRegion || "EU";
  const sapProjectId = primaryMs?.projectId || null;
  const orderIntakeDate = primaryMs?.orderIntakeDate || null;
  const installationStartDate = primaryMs?.installationStartDate || null;
  const defaultTowerModel = primaryMs?.fullTower || "Standard Tower";

  // Group awarded allocations by supplier (ONLY awarded suppliers — never non-awarded bidders)
  const supplierAllocMap = new Map<string, AwardNotificationAllocationRow[]>();
  const activeAllocs = allocRows.filter((a) => (Number(a.wtgCount) || 0) > 0);
  if (activeAllocs.length > 0) {
    for (const a of activeAllocs) {
      const cleanName = a.supplierName.replace(/\s*\(Awarded\)\s*$/i, "").trim();
      const existing = supplierAllocMap.get(cleanName) || [];
      existing.push({
        towerModel: a.towerModel && a.towerModel !== "All" ? a.towerModel : defaultTowerModel,
        wtgCount: Number(a.wtgCount) || 0,
        unitCostEur: Number(a.unitCostEur) || 0,
        totalCostEur: Number(a.totalCostEur) || (Number(a.wtgCount) || 0) * (Number(a.unitCostEur) || 0),
        sharePercent: Number(a.sharePercent) || 100,
      });
      supplierAllocMap.set(cleanName, existing);
    }
  } else {
    const fallbackSup = (params.awardedManufacturerFallback || primaryMs?.towerManufacturer || "")
      .replace(/\s*\(Awarded\)\s*$/i, "")
      .trim();
    if (fallbackSup && !fallbackSup.toUpperCase().startsWith("TBD") && !fallbackSup.startsWith("Split:")) {
      const totalCost = Number(params.finalAwardedEurFallback) || 0;
      const unitCost = totalProjectWtgs > 0 ? totalCost / totalProjectWtgs : totalCost;
      supplierAllocMap.set(fallbackSup, [
        {
          towerModel: defaultTowerModel,
          wtgCount: totalProjectWtgs,
          unitCostEur: unitCost,
          totalCostEur: totalCost,
          sharePercent: 100,
        },
      ]);
    }
  }

  const overrideList = parseEmailList(params.overrideEmails);
  const deliveries: AwardNotificationSupplierDelivery[] = [];
  const allNotifiedEmails: string[] = [];
  let firstPreviewUrl: string | null = null;
  let anySent = false;
  let anyFailed = false;

  const yearStr = new Date().getFullYear();
  const awardRef = `AWD-${yearStr}-${params.projectKey.replace(/[^A-Za-z0-9-]/g, "").slice(0, 18)}`;

  for (const [supplierName, supplierAllocs] of supplierAllocMap.entries()) {
    const normSup = normalizeSupplierKey(supplierName);

    // Match manufacturer master record & contacts
    const matchedMfr = mfrRows.find((m) => {
      const mn = normalizeSupplierKey(m.name);
      return mn === normSup || (mn.length > 3 && normSup.includes(mn)) || (normSup.length > 3 && mn.includes(normSup));
    });

    // Match RFQ for this project + supplier
    const matchedRfq = rfqRows.find((r) => {
      const sameProj =
        (r.project && r.project.trim().toLowerCase() === normProjName) ||
        params.projectKey === `RFQ-AWD-${r.id}`;
      if (!sameProj) return false;
      const rn = normalizeSupplierKey(r.manufacturerName);
      return (
        rn === normSup ||
        (matchedMfr?.id && r.manufacturerId === matchedMfr.id) ||
        (rn.length > 3 && normSup.includes(rn)) ||
        (normSup.length > 3 && rn.includes(normSup))
      );
    });

    // Resolve recipient emails for THIS awarded supplier only
    let recipients: string[] = [];
    if (overrideList.length > 0) {
      recipients = [...overrideList];
    } else {
      const collected: string[] = [];
      if (matchedMfr?.id) {
        const mfrContacts = contactRows.filter((c) => c.manufacturerId === matchedMfr.id);
        const rfqContacts = mfrContacts.filter((c) => c.receivesRfq && c.email && c.email.trim());
        const chosenContacts =
          rfqContacts.length > 0 ? rfqContacts : mfrContacts.filter((c) => c.email && c.email.trim());
        for (const c of chosenContacts) {
          if (c.email) collected.push(c.email);
        }
      }
      if (matchedRfq?.dispatchedToEmail) collected.push(matchedRfq.dispatchedToEmail);
      if (matchedRfq?.submittedCopyEmail) collected.push(matchedRfq.submittedCopyEmail);
      recipients = parseEmailList(collected.join(","));
    }

    // Resolve Capacity Planning schedule for this project + supplier
    const matchedCapa = capaRows.find((c) => {
      const sameProj =
        (c.projectKey && c.projectKey === params.projectKey) ||
        c.projectName.trim().toLowerCase() === normProjName;
      if (!sameProj) return false;
      const cn = normalizeSupplierKey(c.supplierName);
      return cn === normSup || (cn.length > 3 && normSup.includes(cn)) || (normSup.length > 3 && cn.includes(normSup));
    });

    let scheduleSummary: AwardNotificationScheduleSummary | null = null;
    if (matchedCapa) {
      const weeks = Array.isArray(matchedCapa.weeklySchedule)
        ? matchedCapa.weeklySchedule.filter((w) => (Number(w.sections) || 0) > 0)
        : [];
      scheduleSummary = {
        firstExwDate: matchedCapa.firstExwDate || null,
        firstCw: weeks.length > 0 ? weeks[0].cw : null,
        lastCw: weeks.length > 0 ? weeks[weeks.length - 1].cw : null,
        sectionsPerTower: matchedCapa.sectionsPerTower || null,
        totalSections: matchedCapa.totalSections || null,
      };
    }

    const totalWtgAwarded = supplierAllocs.reduce((sum, a) => sum + a.wtgCount, 0);
    const totalAwardedEur = supplierAllocs.reduce((sum, a) => sum + a.totalCostEur, 0);
    const weightedUnitCostEur = totalWtgAwarded > 0 ? totalAwardedEur / totalWtgAwarded : 0;

    const assignedContracts: AwardNotificationAssignedContracts = {
      steel: extractContractLabels(matchedRfq?.steelContract, matchedRfq?.steelContracts, contractNameMap),
      flanges: extractContractLabels(matchedRfq?.flangesContract, matchedRfq?.flangesContracts, contractNameMap),
      doorFrames: extractContractLabels(matchedRfq?.doorFramesContract, matchedRfq?.doorFramesContracts, contractNameMap),
      internals: extractContractLabels(matchedRfq?.internalsContract, matchedRfq?.internalsContracts, contractNameMap),
    };

    const rfqQty = Math.max(1, Number(matchedRfq?.qty) || totalWtgAwarded || 1);
    const steelPerTower =
      matchedRfq?.steelTonnage && Number(matchedRfq.steelTonnage) > 0
        ? Number(matchedRfq.steelTonnage) / rfqQty
        : null;
    const grossSteelPerTower =
      matchedRfq?.grossSteelTonnage && Number(matchedRfq.grossSteelTonnage) > 0
        ? Number(matchedRfq.grossSteelTonnage) / rfqQty
        : null;
    const flangesPerTower =
      matchedRfq?.flangesTonnage && Number(matchedRfq.flangesTonnage) > 0
        ? Number(matchedRfq.flangesTonnage) / rfqQty
        : null;

    const pkg: AwardNotificationPackageInput = {
      awardReference: awardRef,
      awardStatus: params.awardStatus,
      conditionsNote: params.awardStatus === "awarded_conditional" ? (params.conditionsNote ?? null) : null,
      projectName: params.projectName,
      projectKey: params.projectKey,
      sapProjectId,
      country,
      region,
      supplierName,
      supplierCountry: matchedMfr?.country || primaryMs?.towerManufacturerCountry || null,
      plantLocation: matchedMfr?.facilitiesAddress || matchedMfr?.companyAddress || primaryMs?.towerManufacturerCountry || null,
      supplierErpRef: matchedRfq?.supplierErpRef || null,
      awardedAtIso: now,
      awardedByName: params.awardedByName || "Nordex Procurement",
      vpApprovedByName: params.vpApprovedByName || "Vice President, Steel Towers",
      allocations: supplierAllocs,
      totalWtgAwarded,
      totalProjectWtgs,
      totalAwardedEur,
      weightedUnitCostEur,
      offeredIncoterm: matchedRfq?.offeredIncoterm || "EXW",
      destinationPort: matchedRfq?.destinationPort || null,
      paintingSystem: matchedRfq?.paintingSystem || "C4",
      deliveryDate: scheduleSummary?.firstExwDate || orderIntakeDate || null,
      orderIntakeDate,
      installationStartDate,
      steelTonnagePerTower: steelPerTower,
      grossSteelTonnagePerTower: grossSteelPerTower,
      flangesTonnagePerTower: flangesPerTower,
      assignedContracts,
      scheduleSummary,
      customMessage: params.customMessage || null,
      recipients,
    };

    const pdf = await generateAwardNotificationPdf(pkg);

    if (params.mode === "preview") {
      deliveries.push({
        supplierName,
        recipients,
        sent: false,
        previewUrl: null,
        pdfFilename: pdf.filename,
        pdfBase64: params.includePdfBase64 !== false ? pdf.buffer.toString("base64") : undefined,
        totalWtgAwarded,
        totalAwardedEur,
      });
      continue;
    }

    if (recipients.length === 0) {
      deliveries.push({
        supplierName,
        recipients: [],
        sent: false,
        previewUrl: null,
        pdfFilename: pdf.filename,
        pdfBase64: params.includePdfBase64 ? pdf.buffer.toString("base64") : undefined,
        totalWtgAwarded,
        totalAwardedEur,
        error: "No recipient email configured on supplier profile or RFQ.",
      });
      continue;
    }

    try {
      const html = buildAwardNotificationEmailHtml(pkg);
      const subjectPrefix =
        params.awardStatus === "awarded_conditional"
          ? "[Conditional Award]"
          : "[Official Award]";
      const mailRes = await sendMailWithFallback({
        to: recipients.join(", "),
        subject: `${subjectPrefix} Nordex Tower Supply Award — ${params.projectName} (${supplierName})`,
        html,
        attachments: [
          {
            filename: pdf.filename,
            content: pdf.buffer,
            contentType: "application/pdf",
          },
        ],
      });

      if (mailRes.sent) {
        anySent = true;
        for (const r of recipients) {
          if (!allNotifiedEmails.includes(r)) allNotifiedEmails.push(r);
        }
        const preview = mailRes.previewUrl || null;
        if (preview && !firstPreviewUrl) firstPreviewUrl = preview;

        deliveries.push({
          supplierName,
          recipients,
          sent: true,
          previewUrl: preview,
          pdfFilename: pdf.filename,
          pdfBase64: params.includePdfBase64 ? pdf.buffer.toString("base64") : undefined,
          totalWtgAwarded,
          totalAwardedEur,
        });
      } else {
        anyFailed = true;
        deliveries.push({
          supplierName,
          recipients,
          sent: false,
          previewUrl: null,
          pdfFilename: pdf.filename,
          pdfBase64: params.includePdfBase64 ? pdf.buffer.toString("base64") : undefined,
          totalWtgAwarded,
          totalAwardedEur,
          error: mailRes.error || "SMTP dispatch failed",
        });
      }
    } catch (err: unknown) {
      anyFailed = true;
      deliveries.push({
        supplierName,
        recipients,
        sent: false,
        previewUrl: null,
        pdfFilename: pdf.filename,
        pdfBase64: params.includePdfBase64 ? pdf.buffer.toString("base64") : undefined,
        totalWtgAwarded,
        totalAwardedEur,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const finalStatus: "sent" | "no_recipients" | "failed" = anySent
    ? "sent"
    : anyFailed
      ? "failed"
      : "no_recipients";

  if (params.mode !== "preview") {
    const emailJoined = allNotifiedEmails.join(", ");
    await db
      .update(dbAwardingDecisions)
      .set({
        supplierNotifiedAt: anySent ? now : null,
        supplierNotifiedBy: params.actorName,
        supplierNotifiedEmails: emailJoined || null,
        supplierNotificationStatus: finalStatus,
        supplierNotificationPreviewUrl: firstPreviewUrl,
        updatedAt: now,
      })
      .where(eq(dbAwardingDecisions.projectKey, params.projectKey))
      .catch((err: unknown) => {
        console.warn("[awarding] Failed updating notification status:", err instanceof Error ? err.message : String(err));
      });

    const auditAction =
      params.mode === "resend"
        ? anySent
          ? "SUPPLIER_AWARD_RESENT"
          : "SUPPLIER_AWARD_RESEND_FAILED"
        : anySent
          ? "SUPPLIER_AWARD_NOTIFIED"
          : finalStatus === "no_recipients"
            ? "SUPPLIER_AWARD_NO_EMAIL"
            : "SUPPLIER_AWARD_NOTIFY_FAILED";

    const auditDetails = anySent
      ? `Award confirmation PDF emailed to awarded supplier(s): ${deliveries
          .filter((d) => d.sent)
          .map((d) => `${d.supplierName} (${d.recipients.join(", ")})`)
          .join(" ; ")}`
      : deliveries.map((d) => `${d.supplierName}: ${d.error || "Not sent"}`).join(" ; ") ||
        "No awarded supplier resolved for email notification.";

    await db
      .insert(dbAwardingAuditLog)
      .values({
        id: crypto.randomUUID(),
        projectKey: params.projectKey,
        projectName: params.projectName,
        action: auditAction,
        actorUserId: params.actorUserId,
        actorName: params.actorName,
        actorRole: params.actorRole,
        previousStatus: params.awardStatus,
        newStatus: params.awardStatus,
        details: auditDetails,
        createdAt: now,
      })
      .catch(() => {});
  }

  return {
    status: finalStatus,
    notifiedAt: anySent ? now : null,
    notifiedBy: params.actorName,
    allRecipients: allNotifiedEmails,
    previewUrl: firstPreviewUrl,
    deliveries,
  };
}

export const saveAwardingDecision = createServerFn({ method: "POST" })
  .inputValidator((d: {
    projectKey: string;
    projectName: string;
    status: AwardingStatus;
    approvedBy?: string;
    actorUserId?: string;
    actorName?: string;
    actorRole?: string;
    isVpUser?: boolean;
    vpAction?: "submit_for_vp" | "vp_approve" | "vp_reject";
    vpNotes?: string;
    targetBudgetEur?: number;
    finalAwardedEur?: number;
    awardedManufacturer?: string;
    cbamForecastYear?: number;
    cbamForecastEtsPriceEur?: number;
    cbamForecastFactor?: number;
    cbamForecastTco2?: number;
    cbamForecastEur?: number;
    cbamForecastSteelEur?: number;
    cbamForecastFlangeEur?: number;
    cbamForecastTowerEur?: number;
    rationale?: string;
    executiveNotes?: string;
  }) => d)
  .handler(async ({ data }) => {
    await ensureAwardingGovernanceSchema();

    const { actorUserId, actorName, actorRole, actorIsVp } = await resolveVerifiedAwardingActor({
      actorUserId: data.actorUserId,
      actorName: data.actorName || data.approvedBy,
      actorRole: data.actorRole,
    });

    const isFinalAward =
      data.status === "awarded" || data.status === "approved" || data.status === "awarded_conditional";
    const isPendingVp = data.status === "pending_vp_approval" || data.vpAction === "submit_for_vp";
    const isVpApprove = data.vpAction === "vp_approve";
    const isVpReject = data.vpAction === "vp_reject";

    // Rule 1: Segregation of Duties — VP cannot propose/submit awarding allocations
    if (actorIsVp && isPendingVp) {
      throw new Error(
        "Vice President cannot propose or submit a supplier awarding allocation. Only Buyers can assign suppliers and submit for VP approval."
      );
    }

    // Rule 2: Only the Vice President can approve, conditionally approve, or reject as VP
    if ((isVpApprove || isVpReject || isFinalAward) && !actorIsVp) {
      throw new Error("Only the Vice President (VP) can execute final VP approval or rejection.");
    }

    const existing = await db
      .select()
      .from(dbAwardingDecisions)
      .where(eq(dbAwardingDecisions.projectKey, data.projectKey))
      .limit(1);

    const prev = existing[0] ?? null;
    const now = new Date().toISOString();

    // Rule 3: Strict immutability once submitted to VP or already awarded — non-VP users cannot modify/undo
    if (prev && LOCKED_DECISION_STATUSES.has(prev.status) && !actorIsVp) {
      throw new Error(
        "This project is locked pending VP approval or already awarded. No modifications are permitted unless the VP rejects the project."
      );
    }

    // Rule 4: VP can only approve/reject projects that were submitted by a Buyer (or finalize conditional awards)
    if (
      actorIsVp &&
      (isVpApprove || isVpReject) &&
      prev?.status !== "pending_vp_approval" &&
      prev?.status !== "awarded_conditional"
    ) {
      throw new Error(
        "Vice President can only approve or reject projects that have been submitted for VP approval by a Buyer."
      );
    }

    // Rule 5: Already finalized awards cannot be overwritten
    if (prev && (prev.status === "awarded" || prev.status === "approved")) {
      throw new Error("This project has already been finalized and approved by the VP and is permanently locked.");
    }

    // Preserve who performed the awarding separately from who approved as VP
    const nextAwardedByUserId = isPendingVp
      ? actorUserId
      : isVpApprove || isVpReject
        ? (prev?.awardedByUserId ?? actorUserId)
        : isFinalAward
          ? (prev?.awardedByUserId ?? actorUserId)
          : (prev?.awardedByUserId ?? null);

    const nextAwardedByName = isPendingVp
      ? actorName
      : isVpApprove || isVpReject
        ? (prev?.awardedByName ?? prev?.approvedBy ?? actorName)
        : isFinalAward
          ? (prev?.awardedByName ?? actorName)
          : (prev?.awardedByName ?? null);

    const nextAwardedByRole = isPendingVp
      ? actorRole
      : isVpApprove || isVpReject
        ? (prev?.awardedByRole ?? "Lead Buyer")
        : isFinalAward
          ? (prev?.awardedByRole ?? actorRole)
          : (prev?.awardedByRole ?? null);

    const nextAwardedAt = isPendingVp
      ? now
      : isVpApprove || isVpReject
        ? (prev?.awardedAt ?? now)
        : isFinalAward
          ? (prev?.awardedAt ?? now)
          : (prev?.awardedAt ?? null);

    const nextVpStatus: AwardingVpStatus | null = isPendingVp
      ? "pending_vp"
      : isVpApprove || (isFinalAward && actorIsVp)
        ? "vp_approved"
        : isVpReject
          ? "vp_rejected"
          : (prev?.vpStatus as AwardingVpStatus | null) ?? null;

    const nextVpApprovedByUserId =
      isVpApprove || isVpReject || (isFinalAward && actorIsVp)
        ? actorUserId
        : isPendingVp
          ? null
          : (prev?.vpApprovedByUserId ?? null);

    const nextVpApprovedByName =
      isVpApprove || isVpReject || (isFinalAward && actorIsVp)
        ? actorName
        : isPendingVp
          ? null
          : (prev?.vpApprovedByName ?? null);

    const nextVpApprovedAt =
      isVpApprove || isVpReject || (isFinalAward && actorIsVp)
        ? now
        : isPendingVp
          ? null
          : (prev?.vpApprovedAt ?? null);

    const nextVpNotes =
      data.vpNotes !== undefined
        ? data.vpNotes
        : isVpApprove || isVpReject
          ? (data.executiveNotes ?? null)
          : isPendingVp
            ? null
            : (prev?.vpNotes ?? null);

    if (prev) {
      await db
        .update(dbAwardingDecisions)
        .set({
          status: data.status,
          approvedBy: data.approvedBy || actorName,
          approvedAt: isFinalAward ? now : prev.approvedAt,
          awardedByUserId: nextAwardedByUserId,
          awardedByName: nextAwardedByName,
          awardedByRole: nextAwardedByRole,
          awardedAt: nextAwardedAt,
          vpStatus: nextVpStatus,
          vpApprovedByUserId: nextVpApprovedByUserId,
          vpApprovedByName: nextVpApprovedByName,
          vpApprovedAt: nextVpApprovedAt,
          vpNotes: nextVpNotes,
          targetBudgetEur: data.targetBudgetEur,
          finalAwardedEur: data.finalAwardedEur,
          awardedManufacturer: data.awardedManufacturer,
          cbamForecastYear: data.cbamForecastYear ?? prev.cbamForecastYear,
          cbamForecastEtsPriceEur: data.cbamForecastEtsPriceEur ?? prev.cbamForecastEtsPriceEur,
          cbamForecastFactor: data.cbamForecastFactor ?? prev.cbamForecastFactor,
          cbamForecastTco2: data.cbamForecastTco2 ?? prev.cbamForecastTco2,
          cbamForecastEur: data.cbamForecastEur ?? prev.cbamForecastEur,
          cbamForecastSteelEur: data.cbamForecastSteelEur ?? prev.cbamForecastSteelEur,
          cbamForecastFlangeEur: data.cbamForecastFlangeEur ?? prev.cbamForecastFlangeEur,
          cbamForecastTowerEur: data.cbamForecastTowerEur ?? prev.cbamForecastTowerEur,
          rationale: data.rationale,
          executiveNotes: data.executiveNotes,
          updatedAt: now,
        })
        .where(eq(dbAwardingDecisions.projectKey, data.projectKey));
    } else {
      await db.insert(dbAwardingDecisions).values({
        id: crypto.randomUUID(),
        projectKey: data.projectKey,
        projectName: data.projectName,
        status: data.status,
        approvedBy: data.approvedBy || actorName,
        approvedAt: isFinalAward ? now : null,
        awardedByUserId: nextAwardedByUserId,
        awardedByName: nextAwardedByName,
        awardedByRole: nextAwardedByRole,
        awardedAt: nextAwardedAt,
        vpStatus: nextVpStatus,
        vpApprovedByUserId: nextVpApprovedByUserId,
        vpApprovedByName: nextVpApprovedByName,
        vpApprovedAt: nextVpApprovedAt,
        vpNotes: nextVpNotes,
        targetBudgetEur: data.targetBudgetEur,
        finalAwardedEur: data.finalAwardedEur,
        awardedManufacturer: data.awardedManufacturer,
        cbamForecastYear: data.cbamForecastYear ?? null,
        cbamForecastEtsPriceEur: data.cbamForecastEtsPriceEur ?? null,
        cbamForecastFactor: data.cbamForecastFactor ?? null,
        cbamForecastTco2: data.cbamForecastTco2 ?? null,
        cbamForecastEur: data.cbamForecastEur ?? null,
        cbamForecastSteelEur: data.cbamForecastSteelEur ?? null,
        cbamForecastFlangeEur: data.cbamForecastFlangeEur ?? null,
        cbamForecastTowerEur: data.cbamForecastTowerEur ?? null,
        rationale: data.rationale,
        executiveNotes: data.executiveNotes,
        createdAt: now,
        updatedAt: now,
      });
    }

    // Write immutable audit trail row
    const auditAction = isPendingVp
      ? "AWARD_SUBMITTED_FOR_VP"
      : isVpApprove
        ? data.status === "awarded_conditional"
          ? "VP_APPROVED_CONDITIONAL"
          : "VP_APPROVED_FINAL_AWARD"
        : isVpReject
          ? "VP_REJECTED_REVISION"
          : data.status === "ready_for_sb"
            ? "MARKED_READY_FOR_SB"
            : data.status === "pending"
              ? "RETURNED_TO_PLANNING"
              : `STATUS_UPDATED_${data.status.toUpperCase()}`;

    await db
      .insert(dbAwardingAuditLog)
      .values({
        id: crypto.randomUUID(),
        projectKey: data.projectKey,
        projectName: data.projectName,
        action: auditAction,
        actorUserId,
        actorName,
        actorRole,
        previousStatus: prev?.status ?? null,
        newStatus: data.status,
        details:
          nextVpNotes ||
          data.executiveNotes ||
          (data.awardedManufacturer
            ? `Recommended supplier: ${data.awardedManufacturer}`
            : `Updated status to ${data.status}`),
        createdAt: now,
      })
      .catch((err: unknown) => {
        console.warn("[awarding] Failed writing audit log:", err instanceof Error ? err.message : String(err));
      });

    // Notify VP (Roberto De Castro) when an award is submitted for VP sign-off
    if (isPendingVp) {
      const vpRecipients = [
        { userId: "roberto-de-castro-awarding", roleId: "awarding" },
        { userId: "roberto-de-castro-director", roleId: "director" },
      ];
      for (const vp of vpRecipients) {
        await db
          .insert(dbUserNotifications)
          .values({
            id: crypto.randomUUID(),
            recipientUserId: vp.userId,
            recipientRoleId: vp.roleId,
            authorName: actorName,
            authorRole: actorRole,
            projectKey: data.projectKey,
            projectName: data.projectName,
            commentContent: `VP Approval requested for ${data.projectName} (${data.awardedManufacturer || "Selected supplier"}). ${data.executiveNotes || ""}`.trim(),
            isRead: false,
            createdAt: now,
          })
          .catch(() => {});
      }
    } else if ((isVpApprove || isVpReject) && prev?.awardedByUserId && prev.awardedByUserId !== actorUserId) {
      await db
        .insert(dbUserNotifications)
        .values({
          id: crypto.randomUUID(),
          recipientUserId: prev.awardedByUserId,
          recipientRoleId: "conversion",
          authorName: actorName,
          authorRole: actorRole,
          projectKey: data.projectKey,
          projectName: data.projectName,
          commentContent: isVpApprove
            ? `VP Approved final award for ${data.projectName}. ${nextVpNotes || ""}`.trim()
            : `VP Rejected / requested revision for ${data.projectName}: ${nextVpNotes || "Please review."}`,
          isRead: false,
          createdAt: now,
        })
        .catch(() => {});
    }

    // Also if this matches an RFQ in dbConversionRfqs, update its status
    if (data.projectKey.startsWith("RFQ-AWD-")) {
      const rfqId = data.projectKey.replace("RFQ-AWD-", "");
      if (data.status === "awarded" || data.status === "approved") {
        await db.update(dbConversionRfqs).set({ status: "Adjudicado" }).where(eq(dbConversionRfqs.id, rfqId));
      } else if (data.status === "awarded_conditional") {
        await db.update(dbConversionRfqs).set({ status: "Adjudicado Condicional" }).where(eq(dbConversionRfqs.id, rfqId));
      } else if (data.status === "rejected" || data.status === "revision_requested") {
        await db.update(dbConversionRfqs).set({ status: "En Re-negociación" }).where(eq(dbConversionRfqs.id, rfqId));
      }
    }

    // Auto-notify ONLY the awarded supplier(s) with full award package + PDF when VP approves
    let supplierNotification: AwardNotificationDispatchSummary | null = null;
    if (isFinalAward && (isVpApprove || actorIsVp)) {
      try {
        const awardMode: "awarded" | "awarded_conditional" =
          data.status === "awarded_conditional" ? "awarded_conditional" : "awarded";
        supplierNotification = await buildAndDispatchAwardNotifications({
          projectKey: data.projectKey,
          projectName: data.projectName,
          awardStatus: awardMode,
          awardedManufacturerFallback: data.awardedManufacturer ?? prev?.awardedManufacturer ?? null,
          finalAwardedEurFallback: data.finalAwardedEur ?? prev?.finalAwardedEur ?? null,
          awardedByName: nextAwardedByName || actorName,
          vpApprovedByName: nextVpApprovedByName || actorName,
          conditionsNote: awardMode === "awarded_conditional" ? (nextVpNotes || data.executiveNotes || null) : null,
          actorUserId,
          actorName,
          actorRole,
          mode: "auto_send",
        });
      } catch (err: unknown) {
        console.warn(
          "[awarding] Auto award notification failed (non-blocking):",
          err instanceof Error ? err.message : String(err)
        );
      }
    }

    return {
      success: true,
      awardedByName: nextAwardedByName,
      awardedByRole: nextAwardedByRole,
      awardedAt: nextAwardedAt,
      vpStatus: nextVpStatus,
      vpApprovedByName: nextVpApprovedByName,
      vpApprovedAt: nextVpApprovedAt,
      vpNotes: nextVpNotes,
      supplierNotification,
    };
  });

const sendAwardNotificationSchema = z.object({
  projectKey: z.string().min(1),
  projectName: z.string().min(1),
  mode: z.enum(["preview", "send"]).default("send"),
  overrideEmails: z.string().optional(),
  customMessage: z.string().optional(),
  actorUserId: z.string().optional(),
  actorName: z.string().optional(),
  actorRole: z.string().optional(),
});

export type SendAwardNotificationInput = z.infer<typeof sendAwardNotificationSchema>;

export const sendAwardNotificationToSupplier = createServerFn({ method: "POST" })
  .inputValidator((d: SendAwardNotificationInput) => sendAwardNotificationSchema.parse(d))
  .handler(async ({ data }) => {
    await ensureAwardingGovernanceSchema();

    const { actorUserId, actorName, actorRole } = await resolveVerifiedAwardingActor({
      actorUserId: data.actorUserId,
      actorName: data.actorName,
      actorRole: data.actorRole,
    });

    const existing = await db
      .select()
      .from(dbAwardingDecisions)
      .where(eq(dbAwardingDecisions.projectKey, data.projectKey))
      .limit(1);

    const decision = existing[0] ?? null;
    const awardStatus: "awarded" | "awarded_conditional" =
      decision?.status === "awarded_conditional" ? "awarded_conditional" : "awarded";

    if (
      decision &&
      decision.status !== "awarded" &&
      decision.status !== "approved" &&
      decision.status !== "awarded_conditional"
    ) {
      throw new Error("Award notifications can only be sent after VP final or conditional award approval.");
    }

    const result = await buildAndDispatchAwardNotifications({
      projectKey: data.projectKey,
      projectName: data.projectName,
      awardStatus,
      awardedManufacturerFallback: decision?.awardedManufacturer ?? null,
      finalAwardedEurFallback: decision?.finalAwardedEur ?? null,
      awardedByName: decision?.awardedByName ?? decision?.approvedBy ?? actorName,
      vpApprovedByName: decision?.vpApprovedByName ?? decision?.approvedBy ?? "Vice President, Steel Towers",
      conditionsNote:
        awardStatus === "awarded_conditional"
          ? (decision?.vpNotes || decision?.executiveNotes || null)
          : null,
      actorUserId,
      actorName,
      actorRole,
      mode: data.mode === "preview" ? "preview" : "resend",
      overrideEmails: data.overrideEmails,
      customMessage: data.customMessage,
      includePdfBase64: true,
    });

    return result;
  });

const saveAllocationsSchema = z.object({
  projectKey: z.string().min(1),
  projectName: z.string().min(1),
  totalProjectWtgs: z.number().int().positive(),
  actorUserId: z.string().optional(),
  actorName: z.string().optional(),
  actorRole: z.string().optional(),
  allocations: z.array(
    z.object({
      supplierName: z.string().min(1),
      towerModel: z.string().min(1).default("All"),
      wtgCount: z.number().int().nonnegative(),
      unitCostEur: z.number().nonnegative(),
    })
  ),
});

export type SaveAllocationsInput = z.infer<typeof saveAllocationsSchema>;

export const saveAwardingAllocations = createServerFn({ method: "POST" })
  .inputValidator((d: SaveAllocationsInput) => saveAllocationsSchema.parse(d))
  .handler(async ({ data }) => {
    await ensureAwardingGovernanceSchema();
    const now = new Date().toISOString();

    // Resolve authenticated actor from server-side Entra ID session (when active)
    const { actorUserId, actorName, actorRole, actorIsVp } = await resolveVerifiedAwardingActor({
      actorUserId: data.actorUserId,
      actorName: data.actorName,
      actorRole: data.actorRole,
    });

    // Rule 1: Segregation of Duties — Vice President cannot select/modify supplier allocations
    if (actorIsVp) {
      throw new Error(
        "Vice President cannot select or modify tower manufacturer allocations. Only Buyers can assign suppliers."
      );
    }

    // Rule 2: Strict immutability once submitted for VP approval or already awarded
    const existingDecision = await db
      .select()
      .from(dbAwardingDecisions)
      .where(eq(dbAwardingDecisions.projectKey, data.projectKey))
      .limit(1);

    if (existingDecision[0] && LOCKED_DECISION_STATUSES.has(existingDecision[0].status)) {
      throw new Error(
        "Tower manufacturer selection is locked while the project is pending VP approval or already awarded. Modifications are only allowed if the VP rejects the project."
      );
    }

    await db
      .delete(dbAwardingAllocations)
      .where(eq(dbAwardingAllocations.projectKey, data.projectKey));

    const active = data.allocations.filter((a) => a.wtgCount > 0);
    if (active.length > 0) {
      await db.insert(dbAwardingAllocations).values(
        active.map((a) => ({
          id: crypto.randomUUID(),
          projectKey: data.projectKey,
          projectName: data.projectName,
          supplierName: a.supplierName,
          towerModel: a.towerModel || "All",
          wtgCount: a.wtgCount,
          unitCostEur: a.unitCostEur,
          totalCostEur: a.wtgCount * a.unitCostEur,
          sharePercent: Number(((a.wtgCount / data.totalProjectWtgs) * 100).toFixed(1)),
          createdAt: now,
          updatedAt: now,
        }))
      );
    }

    const uniqueSuppliers = Array.from(new Set(active.map((a) => a.supplierName)));
    const summaryLabel =
      uniqueSuppliers.length === 0
        ? undefined
        : uniqueSuppliers.length === 1
          ? uniqueSuppliers[0]
          : `Split: ${active.map((a) => `${a.supplierName} (${a.wtgCount} WTG)`).join(" + ")}`;

    const totalAssignedCost = active.reduce((sum, a) => sum + a.wtgCount * a.unitCostEur, 0);

    if (existingDecision.length > 0 && summaryLabel) {
      await db
        .update(dbAwardingDecisions)
        .set({
          awardedManufacturer: summaryLabel,
          finalAwardedEur: totalAssignedCost,
          updatedAt: now,
        })
        .where(eq(dbAwardingDecisions.projectKey, data.projectKey));
    }

    // Record immutable audit trail entry for supplier allocation change
    const totalAllocatedWtgs = active.reduce((s, a) => s + a.wtgCount, 0);
    await db
      .insert(dbAwardingAuditLog)
      .values({
        id: crypto.randomUUID(),
        projectKey: data.projectKey,
        projectName: data.projectName,
        action: active.length > 0 ? "SUPPLIER_ALLOCATED" : "ALLOCATIONS_CLEARED",
        actorUserId,
        actorName,
        actorRole,
        previousStatus: existingDecision[0]?.status ?? null,
        newStatus: existingDecision[0]?.status ?? "pending",
        details:
          active.length > 0
            ? `Allocated ${totalAllocatedWtgs}/${data.totalProjectWtgs} WTGs to ${summaryLabel} (Total: €${Math.round(totalAssignedCost).toLocaleString("en-US")})`
            : "Cleared supplier WTG allocations.",
        createdAt: now,
      })
      .catch((err: unknown) => {
        console.warn("[awarding] Failed writing allocation audit log:", err instanceof Error ? err.message : String(err));
      });

    return { success: true };
  });

const saveCommentSchema = z.object({
  projectKey: z.string().min(1),
  projectName: z.string().min(1),
  authorId: z.string().min(1),
  authorName: z.string().min(1),
  authorRole: z.string().min(1),
  content: z.string().min(1),
  mentions: z.array(
    z.object({
      userId: z.string().min(1),
      roleId: z.string().min(1),
    })
  ),
});

export type SaveCommentInput = z.infer<typeof saveCommentSchema>;

export const saveAwardingComment = createServerFn({ method: "POST" })
  .inputValidator((d: SaveCommentInput) => saveCommentSchema.parse(d))
  .handler(async ({ data }) => {
    const now = new Date().toISOString();
    const commentId = crypto.randomUUID();

    await db.insert(dbAwardingComments).values({
      id: commentId,
      projectKey: data.projectKey,
      projectName: data.projectName,
      authorId: data.authorId,
      authorName: data.authorName,
      authorRole: data.authorRole,
      content: data.content,
      mentionedUserIds: JSON.stringify(data.mentions.map((m) => m.userId)),
      createdAt: now,
    });

    if (data.mentions.length > 0) {
      await db.insert(dbUserNotifications).values(
        data.mentions.map((m) => ({
          id: crypto.randomUUID(),
          recipientUserId: m.userId,
          recipientRoleId: m.roleId,
          authorName: data.authorName,
          authorRole: data.authorRole,
          projectKey: data.projectKey,
          projectName: data.projectName,
          commentContent: data.content,
          isRead: false,
          createdAt: now,
        }))
      );
    }

    return { success: true, commentId };
  });
