import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { 
  dbMasterSchedule03Entrega, 
  dbConversionRfqs, 
  dbConversionRfqBomItems, 
  dbConversionRfqConversionItems,
  dbAwardingDecisions,
  dbProjectLogisticsEvaluations,
  dbProjectLogisticsItems
} from "../db/migrations/schema";
import { eq, desc, and, isNotNull } from "drizzle-orm";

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

// Decision Status types for Sourcing Board lifecycle
export type AwardingStatus = 
  | "pending"               // Planned but not ready for SB
  | "ready_for_sb"          // Ready for SB
  | "awarded"               // SB Done -> Awarded
  | "awarded_conditional"   // SB Done -> Awarded conditional
  | "rejected"              // SB Done -> Rejected
  | "approved"              // legacy compatibility (treated as awarded)
  | "revision_requested";   // legacy compatibility (treated as rejected)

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
  
  // Sourcing Board Decision Status
  status: AwardingStatus;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rationale?: string | null;
  executiveNotes?: string | null;
  conditionalConditions?: string | null;
  rejectionReason?: string | null;
  
  // Additional technical flags
  scrapRate: number;
  flangeCurrency: string;
  flangeExchangeRate: number;
  cbamApplicable: boolean;
  carbonScore: "Low" | "Medium" | "High";

  // Excel-Style Award Proposal & Cost Breakdown Matrix
  awardProposal?: AwardingProposalSummary;
  costBreakdownMatrix?: AwardingCostBreakdownBidder[];

  // Approval View: Decision Matrix, Comments & Audit History
  decisionMatrix: AwardingDecisionBidder[];
  comments: AwardingComment[];
  history: AwardingHistoryEvent[];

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
  if (existingDecision?.executiveNotes && existingDecision.executiveNotes.trim()) {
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
  recommendedMfr: string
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

    return { proposal, matrix };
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
    supplierName: `${recommendedMfr} (Awarded)`,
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

  return { proposal, matrix: [m1, m2, m3, m4] };
}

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

  // Deduplicate by projectName
  const uniqueMsMap = new Map<string, typeof msRows[0]>();
  for (const row of msRows) {
    if (row.projectName && !uniqueMsMap.has(row.projectName)) {
      uniqueMsMap.set(row.projectName, row);
    }
  }

  // 2. Fetch existing RFQs
  const rfqs = await db.select().from(dbConversionRfqs);
  const rfqBomItems = await db.select().from(dbConversionRfqBomItems);
  const rfqConvItems = await db.select().from(dbConversionRfqConversionItems);

  // 3. Fetch existing decisions
  const decisions = await db.select().from(dbAwardingDecisions);
  const decisionMap = new Map(decisions.map(d => [d.projectKey, d]));

  // 4. Fetch Logistics Evaluations & Items
  const [logisticsEvals, logisticsItems] = await Promise.all([
    db.select().from(dbProjectLogisticsEvaluations),
    db.select().from(dbProjectLogisticsItems),
  ]);

  const projects: AwardingProject[] = [];

  // Define top strategic projects for committee review
  const flagshipProjects: Array<{
    name: string;
    country: string;
    region: string;
    towerModel: string;
    wtg: number;
    deliveryDate: string;
    mfr: string;
    plant: string;
    transit: number;
    targetBudget: number;
    steel: { cost: number; provider: string; spec: string };
    flanges: { cost: number; provider: string; spec: string };
    internals: { cost: number; provider: string; spec: string };
    conversion: { cost: number; provider: string; spec: string };
    logistics: { cost: number; provider: string; spec: string };
    rationale: string;
    carbonScore: "Low" | "Medium" | "High";
    initialStatus: AwardingStatus;
    conditionalConditions?: string;
    rejectionReason?: string;
  }> = [
    {
      name: "Beau Soleil",
      country: "France",
      region: "South Europe",
      towerModel: "Tower N149/4.0-4.5 IECs TS125-01 TiN 50Hz NCV",
      wtg: 4,
      deliveryDate: "2026-09-17",
      mfr: "CSWind TR",
      plant: "Gemlik, Turkey",
      transit: 3,
      targetBudget: 490000,
      steel: { cost: 238203, provider: "XC2026 660 + Samsung790+10", spec: "Heavy Plate (353t)" },
      flanges: { cost: 42208, provider: "WuxiPaike-NX2027", spec: "Forged Flange Rings (1.39 €/kg)" },
      internals: { cost: 51898, provider: "Hailo Wind Systems", spec: "Internal Components Kit" },
      conversion: { cost: 144404, provider: "CSWind TR", spec: "Fabrication, welding & painting" },
      logistics: { cost: 220911, provider: "Special Maritime Freight", spec: "FOB Gemlik to site in France" },
      rationale: "Lowest total landed cost with secured capacity slot in Gemlik and optimized steel CRA allocation.",
      carbonScore: "Low" as const,
      initialStatus: "ready_for_sb",
    },
    {
      name: "Wilfersdorf Teil 01",
      country: "Austria",
      region: "Central Europe",
      towerModel: "N149/4.X TS120",
      wtg: 14,
      deliveryDate: "2026-11-15",
      mfr: "Titan Wind Energy",
      plant: "Varde, Denmark",
      transit: 2,
      targetBudget: 295000,
      steel: { cost: 112000, provider: "ArcelorMittal (CIF Bilbao)", spec: "Heavy Plate S355ML (182t)" },
      flanges: { cost: 48500, provider: "Iraeta Forgings", spec: "Forged Flange Set (4 rings, EUR)" },
      internals: { cost: 38200, provider: "Hailo Wind Systems", spec: "Complete Kit + Service Lift" },
      conversion: { cost: 68300, provider: "Titan Wind", spec: "Bending, Welding, Blasting & Paint" },
      logistics: { cost: 14000, provider: "Nordex Heavy Haul", spec: "Port-to-site special road convoy" },
      rationale: "Lowest landed cost (€281k/tower), guaranteed delivery slot in W46 2026 with 3-week manufacturing buffer, and 100% compliant with Austrian road transit limitations.",
      carbonScore: "Low" as const,
      initialStatus: "awarded",
    },
    {
      name: "Cuxhaven Coastal Park",
      country: "Germany",
      region: "North Europe",
      towerModel: "N163/5.X TS148",
      wtg: 22,
      deliveryDate: "2026-10-01",
      mfr: "Windar Renovables",
      plant: "Avilés, Spain",
      transit: 3,
      targetBudget: 340000,
      steel: { cost: 134000, provider: "Dillinger Hütte", spec: "Heavy Plate S355NL (218t)" },
      flanges: { cost: 58000, provider: "Forgital Group", spec: "High-yield Flange Rings (5 rings)" },
      internals: { cost: 44500, provider: "Avanti Wind Systems", spec: "Ladder, Fall Arrest & Platform Kit" },
      conversion: { cost: 74500, provider: "Windar Renovables", spec: "Rolling & Submerged Arc Welding" },
      logistics: { cost: 16500, provider: "Sea Cargo Express", spec: "Direct vessel transport to Cuxhaven Port" },
      rationale: "Direct quay access at Avilés allows maritime shipment straight to Cuxhaven Port, eliminating inland road transport bottlenecks in Germany.",
      carbonScore: "Low" as const,
      initialStatus: "ready_for_sb",
    },
    {
      name: "Celada Fusión",
      country: "Spain",
      region: "South Europe",
      towerModel: "N149/5.X TS105",
      wtg: 18,
      deliveryDate: "2026-12-10",
      mfr: "GRI Renewable Industries",
      plant: "Sevilla, Spain",
      transit: 1,
      targetBudget: 275000,
      steel: { cost: 106000, provider: "ArcelorMittal", spec: "Heavy Plate S355J2+N (165t)" },
      flanges: { cost: 42000, provider: "Iraeta Forgings", spec: "Standard 4-ring Flange Set" },
      internals: { cost: 35000, provider: "Hailo Wind Systems", spec: "Internal Ladder & Platforms" },
      conversion: { cost: 62000, provider: "GRI Towers", spec: "Domestic fabrication & multi-coat paint" },
      logistics: { cost: 11000, provider: "Transbiaga Logistics", spec: "Domestic road transport 380 km" },
      rationale: "Domestic sourcing with zero maritime freight and 0% CBAM exposure. Production slot secured under framework agreement.",
      carbonScore: "Medium" as const,
      initialStatus: "awarded_conditional",
      conditionalConditions: "Subject to final route survey and transport permit approval for 75m blade corridor.",
    },
    {
      name: "Munsterland Wind",
      country: "Germany",
      region: "Central Europe",
      towerModel: "N133/4.8 TS110",
      wtg: 8,
      deliveryDate: "2027-01-20",
      mfr: "Gestamp / GRI",
      plant: "Dobre Miasto, Poland",
      transit: 2,
      targetBudget: 265000,
      steel: { cost: 98000, provider: "Salzgitter Flachstahl", spec: "Heavy Plate S355 (152t)" },
      flanges: { cost: 39500, provider: "Taewoong", spec: "Precision Forgings (EUR converted)" },
      internals: { cost: 32000, provider: "Hailo Wind Systems", spec: "Pre-assembled modules" },
      conversion: { cost: 59000, provider: "GRI Poland", spec: "Tower shell conversion" },
      logistics: { cost: 12500, provider: "European Heavy Logistics", spec: "Overland rail/truck corridor" },
      rationale: "Optimized rail delivery corridor between Poland and Munster. Best cost per tower with certified German TÜV welding standards.",
      carbonScore: "Low" as const,
      initialStatus: "pending",
    },
    {
      name: "Östergötland Vind",
      country: "Sweden",
      region: "Nordics",
      towerModel: "N163/6.X TS164",
      wtg: 16,
      deliveryDate: "2027-03-05",
      mfr: "Valmont SM",
      plant: "Rødekro, Denmark",
      transit: 2,
      targetBudget: 365000,
      steel: { cost: 148000, provider: "SSAB Heavy Plate", spec: "Zero-Emission Fossil-free Steel (240t)" },
      flanges: { cost: 64000, provider: "Iraeta", spec: "Heavy duty cold-weather flanges" },
      internals: { cost: 48000, provider: "Avanti Wind Systems", spec: "Cold Climate Kit with Heated Lift" },
      conversion: { cost: 79000, provider: "Valmont SM", spec: "Nordic spec corrosion protection C5-M" },
      logistics: { cost: 18000, provider: "Nordic RoRo Logistics", spec: "Ferry freight to Norrköping Port" },
      rationale: "Mandatory Nordic cold-climate package and low-emission steel certification; Valmont holds the only qualified C5-M arctic painting line with winter delivery guarantee.",
      carbonScore: "Low" as const,
      initialStatus: "rejected",
      rejectionReason: "C5-M arctic painting surcharge exceeded ceiling budget by 14%. Sourcing Board mandated supplier renegotiation.",
    }
  ];

  // Process flagship items
  flagshipProjects.forEach((f, idx) => {
    const key = `PRJ-AWD-${String(idx + 1).padStart(3, "0")}`;

    // Check for real evaluated logistics
    const matchingEval = logisticsEvals.find(
      e => e.projectName?.trim().toLowerCase() === f.name.trim().toLowerCase() ||
           e.projectCode?.trim().toLowerCase() === key.toLowerCase() ||
           e.projectCode?.trim().toLowerCase() === f.name.trim().toLowerCase()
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
        i => i.pricePerTower > 0 && (
          i.supplierName.toLowerCase().includes(f.mfr.toLowerCase()) ||
          f.mfr.toLowerCase().includes(i.supplierName.toLowerCase())
        )
      ) || matchedItems.find(i => i.pricePerTower > 0);

      if (matchedMfr) {
        f.logistics.cost = matchedMfr.pricePerTower;
        f.logistics.provider = `${matchedMfr.supplierName} (${matchedMfr.transportMode || "Logistics"})`;
        f.logistics.spec = `POL: ${matchedMfr.pol || "-"} -> POD: ${matchedMfr.pod || "-"}`;
      }
    }

    const costPerTower = f.steel.cost + f.flanges.cost + f.internals.cost + f.conversion.cost + f.logistics.cost;
    const totalProjectCost = costPerTower * f.wtg;
    const targetBudgetTotal = f.targetBudget * f.wtg;
    const savingsTotal = targetBudgetTotal - totalProjectCost;
    const savingsPercent = Number(((savingsTotal / targetBudgetTotal) * 100).toFixed(1));

    const existingDecision = decisionMap.get(key);

    const pillars: AwardingPillarCost[] = [
      {
        pillar: "steel",
        name: "Steel Heavy Plate",
        provider: f.steel.provider,
        spec: f.steel.spec,
        costPerTower: f.steel.cost,
        totalCost: f.steel.cost * f.wtg,
        percentage: Number(((f.steel.cost / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "flanges",
        name: "Flanges & Door Frames",
        provider: f.flanges.provider,
        spec: f.flanges.spec,
        costPerTower: f.flanges.cost,
        totalCost: f.flanges.cost * f.wtg,
        percentage: Number(((f.flanges.cost / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "internals",
        name: "Internal Components Kit",
        provider: f.internals.provider,
        spec: f.internals.spec,
        costPerTower: f.internals.cost,
        totalCost: f.internals.cost * f.wtg,
        percentage: Number(((f.internals.cost / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "conversion",
        name: "Tower Conversion (Labour)",
        provider: f.conversion.provider,
        spec: f.conversion.spec,
        costPerTower: f.conversion.cost,
        totalCost: f.conversion.cost * f.wtg,
        percentage: Number(((f.conversion.cost / costPerTower) * 100).toFixed(1))
      },
      {
        pillar: "logistics",
        name: "Logistics & Transport",
        provider: f.logistics.provider,
        spec: f.logistics.spec,
        costPerTower: f.logistics.cost,
        totalCost: f.logistics.cost * f.wtg,
        percentage: Number(((f.logistics.cost / costPerTower) * 100).toFixed(1))
      }
    ];

    const { proposal, matrix } = generateCostBreakdownMatrix(
      f.name,
      f.country,
      f.towerModel,
      f.wtg,
      costPerTower,
      f.mfr
    );

    projects.push({
      id: key,
      projectKey: key,
      projectName: f.name,
      country: f.country,
      region: f.region,
      towerModel: f.towerModel,
      wtgCount: f.wtg,
      deliveryDate: f.deliveryDate,
      recommendedManufacturer: existingDecision?.awardedManufacturer || f.mfr,
      plantLocation: f.plant,
      transitTimeWeeks: f.transit,
      targetBudgetPerTower: f.targetBudget,
      targetBudgetTotal,
      costPerTower,
      totalProjectCost,
      savingsTotal,
      savingsPercent,
      pillars,
      status: (existingDecision?.status as AwardingStatus) || f.initialStatus || "pending",
      approvedBy: existingDecision?.approvedBy || (f.initialStatus === "awarded" ? "Sourcing Board" : null),
      approvedAt: existingDecision?.approvedAt || (f.initialStatus === "awarded" ? "2026-11-10" : null),
      rationale: existingDecision?.rationale || f.rationale,
      executiveNotes: existingDecision?.executiveNotes || f.conditionalConditions || f.rejectionReason || null,
      conditionalConditions: (existingDecision?.status === "awarded_conditional" ? existingDecision?.executiveNotes : null) || f.conditionalConditions || null,
      rejectionReason: (existingDecision?.status === "rejected" ? existingDecision?.executiveNotes : null) || f.rejectionReason || null,
      scrapRate: 5.0,
      flangeCurrency: "EUR",
      flangeExchangeRate: 1.0,
      cbamApplicable: f.country !== "Spain",
      carbonScore: f.carbonScore,
      logisticsEvaluation: logisticsEvalData,
      awardProposal: proposal,
      costBreakdownMatrix: matrix,
      decisionMatrix: generateDecisionMatrix(f.mfr, f.plant, costPerTower, f.wtg, f.deliveryDate, f.region),
      comments: generateInitialComments(f.name, f.mfr, existingDecision?.status || f.initialStatus || "pending", existingDecision),
      history: generateInitialHistory(f.name, existingDecision?.status || f.initialStatus || "pending", f.deliveryDate, existingDecision)
    });
  });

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

    const { proposal, matrix } = generateCostBreakdownMatrix(
      rfq.project || `Project ${rfq.id}`,
      "Europe",
      rfq.model || "N149/5.X",
      wtg,
      costPerTower,
      rfq.manufacturerName || "Qualified Tower Manufacturer"
    );

    projects.push({
      id: key,
      projectKey: key,
      projectName: rfq.project || `Project ${rfq.id}`,
      country: "Europe",
      region: "EU",
      towerModel: rfq.model || "N149/5.X",
      wtgCount: wtg,
      deliveryDate: "2026-12-15",
      recommendedManufacturer: rfq.manufacturerName || "Qualified Tower Manufacturer",
      plantLocation: "Certified EU Facility",
      transitTimeWeeks: 2,
      targetBudgetPerTower,
      targetBudgetTotal,
      costPerTower,
      totalProjectCost,
      savingsTotal,
      savingsPercent,
      pillars,
      status: (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "pending"),
      approvedBy: existingDecision?.approvedBy,
      approvedAt: existingDecision?.approvedAt,
      rationale: existingDecision?.rationale || "Validated via Conversion Supplier Portal with verified Gross Weight & process scrap rates.",
      executiveNotes: existingDecision?.executiveNotes,
      conditionalConditions: (existingDecision?.status === "awarded_conditional" ? existingDecision?.executiveNotes : null) || null,
      rejectionReason: (existingDecision?.status === "rejected" ? existingDecision?.executiveNotes : null) || null,
      scrapRate: 5.0,
      flangeCurrency: rfq.flangeCurrency || "EUR",
      flangeExchangeRate: Number(rfq.flangeExchangeRate) || 1.0,
      cbamApplicable: false,
      carbonScore: "Low",
      logisticsEvaluation: logisticsEvalData,
      awardProposal: proposal,
      costBreakdownMatrix: matrix,
      decisionMatrix: generateDecisionMatrix(rfq.manufacturerName || "Qualified Tower Manufacturer", "Certified EU Facility", costPerTower, wtg, "2026-12-15", "EU"),
      comments: generateInitialComments(rfq.project || `Project ${rfq.id}`, rfq.manufacturerName || "Qualified Tower Manufacturer", (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "pending"), existingDecision),
      history: generateInitialHistory(rfq.project || `Project ${rfq.id}`, (existingDecision?.status as AwardingStatus) || (rfq.status === "Adjudicado" ? "awarded" : "pending"), "2026-12-15", existingDecision)
    });
  });

  return projects;
});

export const saveAwardingDecision = createServerFn({ method: "POST" })
  .inputValidator((d: {
    projectKey: string;
    projectName: string;
    status: AwardingStatus;
    approvedBy?: string;
    targetBudgetEur?: number;
    finalAwardedEur?: number;
    awardedManufacturer?: string;
    rationale?: string;
    executiveNotes?: string;
  }) => d)
  .handler(async ({ data }) => {
    const existing = await db
      .select()
      .from(dbAwardingDecisions)
      .where(eq(dbAwardingDecisions.projectKey, data.projectKey))
      .limit(1);

    const now = new Date().toISOString();
    const isAwarded = data.status === "awarded" || data.status === "approved" || data.status === "awarded_conditional";

    if (existing.length > 0) {
      await db
        .update(dbAwardingDecisions)
        .set({
          status: data.status,
          approvedBy: data.approvedBy || null,
          approvedAt: isAwarded ? now : null,
          targetBudgetEur: data.targetBudgetEur,
          finalAwardedEur: data.finalAwardedEur,
          awardedManufacturer: data.awardedManufacturer,
          rationale: data.rationale,
          executiveNotes: data.executiveNotes,
          updatedAt: now
        })
        .where(eq(dbAwardingDecisions.projectKey, data.projectKey));
    } else {
      await db.insert(dbAwardingDecisions).values({
        id: crypto.randomUUID(),
        projectKey: data.projectKey,
        projectName: data.projectName,
        status: data.status,
        approvedBy: data.approvedBy || null,
        approvedAt: isAwarded ? now : null,
        targetBudgetEur: data.targetBudgetEur,
        finalAwardedEur: data.finalAwardedEur,
        awardedManufacturer: data.awardedManufacturer,
        rationale: data.rationale,
        executiveNotes: data.executiveNotes,
        createdAt: now,
        updatedAt: now
      });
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

    return { success: true };
  });
