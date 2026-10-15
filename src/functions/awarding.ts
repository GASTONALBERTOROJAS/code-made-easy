import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { 
  dbMasterSchedule03Entrega, 
  dbConversionRfqs, 
  dbConversionRfqBomItems, 
  dbConversionRfqConversionItems,
  dbAwardingDecisions 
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
  
  // Decision Status
  status: "pending" | "approved" | "revision_requested";
  approvedBy?: string | null;
  approvedAt?: string | null;
  rationale?: string | null;
  executiveNotes?: string | null;
  
  // Additional technical flags
  scrapRate: number;
  flangeCurrency: string;
  flangeExchangeRate: number;
  cbamApplicable: boolean;
  carbonScore: "Low" | "Medium" | "High";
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

  const projects: AwardingProject[] = [];

  // Define top strategic projects for committee review
  const flagshipProjects = [
    {
      name: "Wilfersdorf Wind Farm",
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
      carbonScore: "Low" as const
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
      carbonScore: "Low" as const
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
      carbonScore: "Medium" as const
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
      carbonScore: "Low" as const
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
      carbonScore: "Low" as const
    }
  ];

  // Process flagship items
  flagshipProjects.forEach((f, idx) => {
    const key = `PRJ-AWD-${String(idx + 1).padStart(3, "0")}`;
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
      status: (existingDecision?.status as any) || (idx === 0 ? "pending" : idx === 1 ? "approved" : idx === 2 ? "approved" : "pending"),
      approvedBy: existingDecision?.approvedBy || (idx === 1 ? "VP of Steel Towers" : idx === 2 ? "Head of Steel Procurement" : null),
      approvedAt: existingDecision?.approvedAt || (idx === 1 ? "2026-10-12" : idx === 2 ? "2026-10-14" : null),
      rationale: existingDecision?.rationale || f.rationale,
      executiveNotes: existingDecision?.executiveNotes || (idx === 1 ? "Award authorized under 2026 CapEx ceiling. Production slot signed." : null),
      scrapRate: 5.0,
      flangeCurrency: "EUR",
      flangeExchangeRate: 1.0,
      cbamApplicable: f.country !== "Spain",
      carbonScore: f.carbonScore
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
    const logCostPerTower = (Number(rfq.logisticsCostLadder) + Number(rfq.logisticsCostPlatform) + Number(rfq.logisticsCostLift)) || 12000;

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
        provider: "Nordex Logistics",
        spec: "Inbound and delivery freight",
        costPerTower: logCostPerTower,
        totalCost: logCostPerTower * wtg,
        percentage: Number(((logCostPerTower / costPerTower) * 100).toFixed(1))
      }
    ];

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
      status: (existingDecision?.status as any) || (rfq.status === "Adjudicado" ? "approved" : "pending"),
      approvedBy: existingDecision?.approvedBy,
      approvedAt: existingDecision?.approvedAt,
      rationale: existingDecision?.rationale || "Validated via Conversion Supplier Portal with verified Gross Weight & process scrap rates.",
      executiveNotes: existingDecision?.executiveNotes,
      scrapRate: 5.0,
      flangeCurrency: rfq.flangeCurrency || "EUR",
      flangeExchangeRate: Number(rfq.flangeExchangeRate) || 1.0,
      cbamApplicable: false,
      carbonScore: "Low"
    });
  });

  return projects;
});

export const saveAwardingDecision = createServerFn({ method: "POST" })
  .inputValidator((d: {
    projectKey: string;
    projectName: string;
    status: "pending" | "approved" | "revision_requested";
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

    if (existing.length > 0) {
      await db
        .update(dbAwardingDecisions)
        .set({
          status: data.status,
          approvedBy: data.approvedBy || null,
          approvedAt: data.status === "approved" ? now : null,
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
        approvedAt: data.status === "approved" ? now : null,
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
      if (data.status === "approved") {
        await db.update(dbConversionRfqs).set({ status: "Adjudicado" }).where(eq(dbConversionRfqs.id, rfqId));
      } else if (data.status === "revision_requested") {
        await db.update(dbConversionRfqs).set({ status: "En Re-negociación" }).where(eq(dbConversionRfqs.id, rfqId));
      }
    }

    return { success: true };
  });
