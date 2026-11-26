import { createServerFn } from "@tanstack/react-start";
import { db, pbiDb } from "@/db";
import {
  dbAwardingDecisions,
  dbCommercialSalesProjectsCostsCleaned,
  dbMasterSchedule03Entrega,
  dbConversionRfqs,
  dbConversionRfqBomItems,
  dbConversionRfqConversionItems,
  dbPbiTowerMaterials,
  dbSteelProjectAssignments,
  dbSteelContracts,
  dbFlangesProjectAssignments,
  dbFlangesContracts,
  dbInternalsProjectAssignments,
  dbInternalsContracts,
} from "@/db/migrations/schema";
import { and, eq, isNotNull } from "drizzle-orm";

export interface FinancialModuleSteel {
  provider: string;
  contractId: string;
  totalCostProject: number;
  costPerTower: number;
  pricePerTon: number;
  weightPerTowerTons: number;
  grossWeightPerTowerTons: number;
  currency: "EUR" | "USD";
  steelGrade: string;
}

export interface FinancialModuleFlanges {
  provider: string;
  contractId: string;
  totalCostProject: number;
  costPerTower: number;
  pricePerTon: number;
  weightPerTowerTons: number;
  flangeRingsQty: number;
  currency: "EUR" | "USD" | "RMB";
}

export interface FinancialModuleConversion {
  manufacturer: string;
  plantLocation: string;
  rfqId: string;
  costPerTowerOnly: number;
  totalCostProjectOnly: number;
  status: "Cotizado" | "En Revisión" | "Confirmado";
}

export interface FinancialInternalComponentItem {
  id: string;
  name: string;
  category: "ladder" | "platform" | "lift" | "electrical";
  provider: string;
  componentCost: number;
  logisticsCost: number;
  currency: "EUR" | "USD" | "CNY";
  fxRateToEur: number;
}

export interface FinancialModuleInternals {
  components: FinancialInternalComponentItem[];
  totalEquipmentCostPerTower: number;
  totalLogisticsCostPerTower: number;
  totalInternalsCostPerTower: number;
  totalProjectCost: number;
}

export interface FinancialRiskOpportunity {
  type: "risk" | "opportunity";
  title: string;
  impactEur: number;
  description: string;
  mitigationOrAction?: string;
  department: "Steel" | "Flanges" | "Internals" | "Conversion" | "Logistics" | "FX";
}

export interface SalesGateBreakdown {
  gateType: "Gate 3" | "Gate 4";
  calculationId: number | null;
  fechaRegistro: string | null;
  towerType: string | null;
  shellRaw: number;
  adjustmentsTotal: number;
  towerShellTotal: number;
  towerShellPerWtg: number;
  internalsRaw: number;
  optionalsTotal: number;
  towerInternalsTotal: number;
  towerInternalsPerWtg: number;
  comparableTotal: number;
  comparablePerWtg: number;
  otherItemsTotal: number;
  rawTotalTowers: number;
}

export interface SalesCalculationBreakdown {
  towerModelKey: string;
  matchedRegion: string;
  // Totals for this project (Unitary * wtgCount)
  steelTotal: number;
  flangesTotal: number;
  conversionTotal: number;
  towerShellTotal: number;
  internalsBaseTotal: number;
  damperTotal: number;
  mvCablesTotal: number;
  boltsAndAnchorTotal: number;
  optionalsTotal: number;
  towerInternalsTotal: number;
  comparableTotal: number;
  // Unitary values (€ per WTG)
  unitSteel: number;
  unitFlanges: number;
  unitConversion: number;
  unitTowerShell: number;
  unitInternalsBase: number;
  unitDamper: number;
  unitMvCables: number;
  unitBoltsAndAnchor: number;
  unitOptionals: number;
  unitTowerInternals: number;
  unitComparableTotal: number;
}

export interface FinancialSalesComparison {
  salesProjectId: number | null;
  salesProjectName: string | null;
  erpSteelTotal: number;
  erpFlangesTotal: number;
  erpConversionTotal: number;
  erpShellTotal: number;
  erpShellPerWtg: number;
  erpInternalsBaseTotal: number;
  erpDamperTotal: number;
  erpMvCablesTotal: number;
  erpOptionalsTotal: number;
  erpInternalsTotal: number;
  erpInternalsPerWtg: number;
  erpComparableTotal: number;
  erpComparablePerWtg: number;
  gate3: SalesGateBreakdown | null;
  gate4: SalesGateBreakdown | null;
  salesCalculation?: SalesCalculationBreakdown | null;
}

export interface FinancialProjectDetail {
  id: string;
  name: string;
  country: string;
  countryFlag: string;
  region: string;
  towerModel: string;
  towersQty: number;
  hubHeight: string;
  year: number;

  allocationType: "Awarded" | "AllocationRules" | "OpenRFQ";
  decisionDate?: string;
  signedBy?: string;

  targetBudgetPerTower: number | null;
  targetBudgetTotalProject: number | null;

  actualTotalCostPerTower: number;
  actualTotalCostProject: number;

  savingsPerTower: number | null;
  savingsTotalProject: number | null;
  savingsPercentage: number | null;
  hasSavings: boolean | null;

  overrunReason?: string;
  overrunCategory?: "Urgent Lead Time" | "Non-Standard Tower Design" | "Spot Price Fluctuation" | "Custom Logistics";

  departmentalSavings?: {
    steel: number;
    flanges: number;
    internals: number;
    conversion: number;
    logistics: number;
  };

  steel: FinancialModuleSteel;
  flanges: FinancialModuleFlanges;
  conversion: FinancialModuleConversion;
  internals: FinancialModuleInternals;
  logistics: {
    provider: string;
    costPerTower: number;
    totalProjectCost: number;
    scope: string;
  };

  risksAndOpportunities: FinancialRiskOpportunity[];
  salesComparison?: FinancialSalesComparison | null;
}

export interface FinancialGlobalSummary {
  annualTowersQty: number;
  totalActualCommitted: number;
  avgCostPerTower: number;
  projectsCount: number;
  awardedProjectsCount: number;
  targetBudgetPool: number | null;
  netAnnualSavings: number | null;
  netSavingsPercentage: number | null;
  departmentalCommitted: {
    steel: number;
    flanges: number;
    internals: number;
    conversion: number;
    logistics: number;
  };
}

// Master reference portfolio with comprehensive multi-tier cost data
const masterFinancialProjects: FinancialProjectDetail[] = [
  {
    id: "PRJ-FIN-001",
    name: "Wilfersdorf Teil 01",
    country: "Austria",
    countryFlag: "🇦🇹",
    region: "Central Europe",
    towerModel: "N149/4.X TS120",
    towersQty: 14,
    hubHeight: "120m",
    year: 2026,
    allocationType: "Awarded",
    decisionDate: "2026-10-14",
    signedBy: "VP Steel Towers & CFO Committee",
    targetBudgetPerTower: 295000,
    targetBudgetTotalProject: 4130000,
    actualTotalCostPerTower: 281000,
    actualTotalCostProject: 3934000,
    savingsPerTower: 14000,
    savingsTotalProject: 196000,
    savingsPercentage: 4.7,
    hasSavings: true,
    departmentalSavings: {
      steel: 72000,
      flanges: 35000,
      internals: 28000,
      conversion: 47000,
      logistics: 14000
    },
    steel: {
      provider: "ArcelorMittal (CIF Bilbao)",
      contractId: "CTR-2024-899-AM",
      totalCostProject: 1568000,
      costPerTower: 112000,
      pricePerTon: 615,
      weightPerTowerTons: 182.1,
      grossWeightPerTowerTons: 191.2,
      currency: "EUR",
      steelGrade: "Heavy Plate S355ML Thermo-Mechanical"
    },
    flanges: {
      provider: "Iraeta Forgings",
      contractId: "CTR-2024-301-IF",
      totalCostProject: 679000,
      costPerTower: 48500,
      pricePerTon: 1260,
      weightPerTowerTons: 38.5,
      flangeRingsQty: 4,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Titan Wind Energy",
      plantLocation: "Varde, Denmark",
      rfqId: "RFQ-2026-001",
      costPerTowerOnly: 68300,
      totalCostProjectOnly: 956200,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 33700,
      totalLogisticsCostPerTower: 4500,
      totalInternalsCostPerTower: 38200,
      totalProjectCost: 534800,
      components: [
        {
          id: "INT-LAD-01",
          name: "Aluminium Safety Ladder & Rail",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 11200,
          logisticsCost: 1400,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-01",
          name: "Modular Rest & Yaw Platforms",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 10800,
          logisticsCost: 1600,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-01",
          name: "Service Lift (Dual Cable Traction)",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 8500,
          logisticsCost: 1100,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-01",
          name: "Electrical Kit & LED Tower Lighting",
          category: "electrical",
          provider: "Zarges Industrial",
          componentCost: 3200,
          logisticsCost: 400,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Nordex Heavy Haul Network",
      costPerTower: 14000,
      totalProjectCost: 196000,
      scope: "Direct highway convoy from Varde to Wilfersdorf site"
    },
    risksAndOpportunities: [
      {
        type: "opportunity",
        title: "Early Delivery Slot Incentive",
        impactEur: 28000,
        description: "Titan Wind confirmed 3-week buffer ahead of winter COD date, saving potential delay liquidated damages.",
        department: "Conversion"
      },
      {
        type: "risk",
        title: "Austrian Heavy Transit Night Curfew",
        impactEur: -12000,
        description: "Road escort and police transit permits required between 22:00 and 05:00.",
        mitigationOrAction: "Pre-booked certified regional transport corridor with fixed fees.",
        department: "Logistics"
      }
    ]
  },
  {
    id: "PRJ-FIN-002",
    name: "Cuxhaven Coastal Park",
    country: "Germany",
    countryFlag: "🇩🇪",
    region: "North Europe",
    towerModel: "N163/5.X TS148",
    towersQty: 22,
    hubHeight: "148m",
    year: 2026,
    allocationType: "Awarded",
    decisionDate: "2026-10-12",
    signedBy: "Awarding Committee Chairman",
    targetBudgetPerTower: 340000,
    targetBudgetTotalProject: 7480000,
    actualTotalCostPerTower: 327500,
    actualTotalCostProject: 7205000,
    savingsPerTower: 12500,
    savingsTotalProject: 275000,
    savingsPercentage: 3.7,
    hasSavings: true,
    departmentalSavings: {
      steel: 110000,
      flanges: 44000,
      internals: 38000,
      conversion: 61000,
      logistics: 22000
    },
    steel: {
      provider: "Dillinger Hütte",
      contractId: "CTR-2024-502-DH",
      totalCostProject: 2948000,
      costPerTower: 134000,
      pricePerTon: 614,
      weightPerTowerTons: 218.2,
      grossWeightPerTowerTons: 229.1,
      currency: "EUR",
      steelGrade: "Heavy Plate S355NL Offshore Standard"
    },
    flanges: {
      provider: "Forgital Group",
      contractId: "CTR-2024-402-FG",
      totalCostProject: 1276000,
      costPerTower: 58000,
      pricePerTon: 1288,
      weightPerTowerTons: 45.0,
      flangeRingsQty: 5,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Windar Renovables",
      plantLocation: "Avilés, Spain",
      rfqId: "RFQ-2026-003",
      costPerTowerOnly: 74500,
      totalCostProjectOnly: 1639000,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 39500,
      totalLogisticsCostPerTower: 5000,
      totalInternalsCostPerTower: 44500,
      totalProjectCost: 979000,
      components: [
        {
          id: "INT-LAD-02",
          name: "High-Rise Ladder with Pivot Arrest",
          category: "ladder",
          provider: "Avanti Wind Systems",
          componentCost: 13400,
          logisticsCost: 1600,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-02",
          name: "Heavy-Load Aluminium Platforms",
          category: "platform",
          provider: "Avanti Wind Systems",
          componentCost: 12100,
          logisticsCost: 1800,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-02",
          name: "Cabin Service Lift (Heated Engine)",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 10200,
          logisticsCost: 1200,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-02",
          name: "Offshore-Grade Cabling Kit",
          category: "electrical",
          provider: "Hailo Wind Systems",
          componentCost: 3800,
          logisticsCost: 400,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Sea Cargo Express",
      costPerTower: 16500,
      totalProjectCost: 363000,
      scope: "Quayside vessel transport from Avilés to Cuxhaven Port"
    },
    risksAndOpportunities: [
      {
        type: "opportunity",
        title: "Maritime Direct Quay Discharge",
        impactEur: 45000,
        description: "Zero road transit permits required across Germany; parts land straight at Cuxhaven staging hub.",
        department: "Logistics"
      },
      {
        type: "risk",
        title: "North Sea Autumn Weather Stoppage",
        impactEur: -18000,
        description: "Potential 48-hour marine discharge waiting time if swell exceeds 2.5m.",
        mitigationOrAction: "Guaranteed weather insurance clause embedded in charterparty.",
        department: "Logistics"
      }
    ]
  },
  {
    id: "PRJ-FIN-003",
    name: "Celada Fusión",
    country: "Spain",
    countryFlag: "🇪🇸",
    region: "South Europe",
    towerModel: "N149/5.X TS105",
    towersQty: 18,
    hubHeight: "105m",
    year: 2026,
    allocationType: "AllocationRules",
    decisionDate: "2026-09-28",
    signedBy: "Allocation Engine (Iberia Region Rule)",
    targetBudgetPerTower: 275000,
    targetBudgetTotalProject: 4950000,
    actualTotalCostPerTower: 262000,
    actualTotalCostProject: 4716000,
    savingsPerTower: 13000,
    savingsTotalProject: 234000,
    savingsPercentage: 4.7,
    hasSavings: true,
    departmentalSavings: {
      steel: 95000,
      flanges: 41000,
      internals: 26000,
      conversion: 54000,
      logistics: 18000
    },
    steel: {
      provider: "ArcelorMittal (Gijón / Avilés)",
      contractId: "CTR-2024-899-AM",
      totalCostProject: 1908000,
      costPerTower: 106000,
      pricePerTon: 642,
      weightPerTowerTons: 165.0,
      grossWeightPerTowerTons: 173.2,
      currency: "EUR",
      steelGrade: "Heavy Plate S355J2+N Normalized"
    },
    flanges: {
      provider: "Iraeta Forgings",
      contractId: "CTR-2024-301-IF",
      totalCostProject: 756000,
      costPerTower: 42000,
      pricePerTon: 1235,
      weightPerTowerTons: 34.0,
      flangeRingsQty: 4,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "GRI Renewable Industries",
      plantLocation: "Sevilla, Spain",
      rfqId: "RFQ-2026-004",
      costPerTowerOnly: 62000,
      totalCostProjectOnly: 1116000,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 31200,
      totalLogisticsCostPerTower: 3800,
      totalInternalsCostPerTower: 35000,
      totalProjectCost: 630000,
      components: [
        {
          id: "INT-LAD-03",
          name: "Standard Safety Ladder",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 10500,
          logisticsCost: 1200,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-03",
          name: "Hot-Dip Galvanized Platforms",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 9900,
          logisticsCost: 1400,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-03",
          name: "Compact Internal Service Lift",
          category: "lift",
          provider: "Hailo Wind Systems",
          componentCost: 8000,
          logisticsCost: 900,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-03",
          name: "LED Cable Kit & Junction Boxes",
          category: "electrical",
          provider: "WEC Towers",
          componentCost: 2800,
          logisticsCost: 300,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Transbiaga Transportes Especiales",
      costPerTower: 11000,
      totalProjectCost: 198000,
      scope: "Domestic inland road transit from Sevilla to Palencia (380 km)"
    },
    risksAndOpportunities: [
      {
        type: "opportunity",
        title: "100% Domestic Sourcing (Zero CBAM Exposure)",
        impactEur: 32000,
        description: "Zero maritime customs, zero carbon boundary tariff liabilities under EU CBAM framework.",
        department: "Steel"
      }
    ]
  },
  {
    id: "PRJ-FIN-004",
    name: "Östergötland Vind",
    country: "Sweden",
    countryFlag: "🇸🇪",
    region: "Nordics",
    towerModel: "N163/6.X TS164",
    towersQty: 16,
    hubHeight: "164m",
    year: 2027,
    allocationType: "Awarded",
    decisionDate: "2026-10-08",
    signedBy: "President Steel Towers Division",
    targetBudgetPerTower: 365000,
    targetBudgetTotalProject: 5840000,
    actualTotalCostPerTower: 358000,
    actualTotalCostProject: 5728000,
    savingsPerTower: 7000,
    savingsTotalProject: 112000,
    savingsPercentage: 1.9,
    hasSavings: true,
    departmentalSavings: {
      steel: 48000,
      flanges: 21000,
      internals: 16000,
      conversion: 19000,
      logistics: 8000
    },
    steel: {
      provider: "SSAB Heavy Plate",
      contractId: "CTR-2025-012-SSAB",
      totalCostProject: 2368000,
      costPerTower: 148000,
      pricePerTon: 616,
      weightPerTowerTons: 240.2,
      grossWeightPerTowerTons: 252.0,
      currency: "EUR",
      steelGrade: "Fossil-Free Arctic Low Carbon S355ML"
    },
    flanges: {
      provider: "Iraeta Forgings",
      contractId: "CTR-2024-301-IF",
      totalCostProject: 1024000,
      costPerTower: 64000,
      pricePerTon: 1333,
      weightPerTowerTons: 48.0,
      flangeRingsQty: 6,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Valmont SM",
      plantLocation: "Rødekro, Denmark",
      rfqId: "RFQ-2026-009",
      costPerTowerOnly: 79000,
      totalCostProjectOnly: 1264000,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 42600,
      totalLogisticsCostPerTower: 5400,
      totalInternalsCostPerTower: 48000,
      totalProjectCost: 768000,
      components: [
        {
          id: "INT-LAD-04",
          name: "Heated Rail Arctic Safety Ladder",
          category: "ladder",
          provider: "Avanti Wind Systems",
          componentCost: 14500,
          logisticsCost: 1800,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-04",
          name: "Anti-Ice Perforated Platforms",
          category: "platform",
          provider: "Avanti Wind Systems",
          componentCost: 13200,
          logisticsCost: 1900,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-04",
          name: "Cold-Climate Double Service Lift",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 11100,
          logisticsCost: 1300,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-04",
          name: "Subzero Lighting & Heating Harness",
          category: "electrical",
          provider: "WEC Towers",
          componentCost: 3800,
          logisticsCost: 400,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Nordic RoRo Baltic Line",
      costPerTower: 18000,
      totalProjectCost: 288000,
      scope: "Ferry vessel RoRo from Rødekro to Norrköping Port + site escort"
    },
    risksAndOpportunities: [
      {
        type: "risk",
        title: "Arctic Painting Specification C5-M Lead Time",
        impactEur: -15000,
        description: "Paint curing at low temperatures requires controlled booth humidity in Valmont plant.",
        department: "Conversion"
      }
    ]
  },
  {
    id: "PRJ-FIN-005",
    name: "Munsterland Wind",
    country: "Germany",
    countryFlag: "🇩🇪",
    region: "Central Europe",
    towerModel: "N133/4.8 TS110",
    towersQty: 8,
    hubHeight: "110m",
    year: 2027,
    allocationType: "AllocationRules",
    decisionDate: "2026-09-15",
    signedBy: "Allocation Engine (Central Europe Capacity Rule)",
    targetBudgetPerTower: 265000,
    targetBudgetTotalProject: 2120000,
    actualTotalCostPerTower: 251000,
    actualTotalCostProject: 2008000,
    savingsPerTower: 14000,
    savingsTotalProject: 112000,
    savingsPercentage: 5.3,
    hasSavings: true,
    departmentalSavings: {
      steel: 45000,
      flanges: 22000,
      internals: 15000,
      conversion: 20000,
      logistics: 10000
    },
    steel: {
      provider: "Salzgitter Flachstahl",
      contractId: "CTR-2024-309-SZ",
      totalCostProject: 784000,
      costPerTower: 98000,
      pricePerTon: 644,
      weightPerTowerTons: 152.0,
      grossWeightPerTowerTons: 159.6,
      currency: "EUR",
      steelGrade: "Heavy Plate S355 Domestic Rail Delivery"
    },
    flanges: {
      provider: "Taewoong Heavy Forgings",
      contractId: "CTR-2024-811-TW",
      totalCostProject: 316000,
      costPerTower: 39500,
      pricePerTon: 1274,
      weightPerTowerTons: 31.0,
      flangeRingsQty: 4,
      currency: "USD"
    },
    conversion: {
      manufacturer: "GRI Renewable Industries (Poland)",
      plantLocation: "Dobre Miasto, Poland",
      rfqId: "RFQ-2026-011",
      costPerTowerOnly: 59000,
      totalCostProjectOnly: 472000,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 28500,
      totalLogisticsCostPerTower: 3500,
      totalInternalsCostPerTower: 32000,
      totalProjectCost: 256000,
      components: [
        {
          id: "INT-LAD-05",
          name: "Aluminium Modular Ladder",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 9800,
          logisticsCost: 1100,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-05",
          name: "Standard Section Platforms",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 9100,
          logisticsCost: 1300,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-05",
          name: "Standard Traction Service Lift",
          category: "lift",
          provider: "Hailo Wind Systems",
          componentCost: 7100,
          logisticsCost: 850,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-05",
          name: "Standard Tower Electrics Kit",
          category: "electrical",
          provider: "WEC Towers",
          componentCost: 2500,
          logisticsCost: 250,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "European Heavy Logistics Corridor",
      costPerTower: 12500,
      totalProjectCost: 100000,
      scope: "Direct rail/truck freight from Dobre Miasto to Munsterland site"
    },
    risksAndOpportunities: [
      {
        type: "opportunity",
        title: "Rail Freight Subsidy Approval",
        impactEur: 12000,
        description: "Green logistics transport corridor eligible for German modal-shift transport bonus.",
        department: "Logistics"
      }
    ]
  },
  {
    id: "PRJ-FIN-006",
    name: "Baltic Eagle Onshore",
    country: "Poland",
    countryFlag: "🇵🇱",
    region: "East Europe",
    towerModel: "N163/6.X TS164",
    towersQty: 26,
    hubHeight: "164m",
    year: 2026,
    allocationType: "AllocationRules",
    decisionDate: "2026-09-10",
    signedBy: "Allocation Engine (Baltic Regional Sourcing)",
    targetBudgetPerTower: 350000,
    targetBudgetTotalProject: 9100000,
    actualTotalCostPerTower: 338000,
    actualTotalCostProject: 8788000,
    savingsPerTower: 12000,
    savingsTotalProject: 312000,
    savingsPercentage: 3.4,
    hasSavings: true,
    departmentalSavings: {
      steel: 120000,
      flanges: 52000,
      internals: 42000,
      conversion: 71000,
      logistics: 27000
    },
    steel: {
      provider: "Huta Częstochowa / ArcelorMittal",
      contractId: "CTR-2024-712-HC",
      totalCostProject: 3510000,
      costPerTower: 135000,
      pricePerTon: 622,
      weightPerTowerTons: 217.0,
      grossWeightPerTowerTons: 227.8,
      currency: "EUR",
      steelGrade: "Heavy Plate S355NL Polish Mill"
    },
    flanges: {
      provider: "Forgital Group",
      contractId: "CTR-2024-402-FG",
      totalCostProject: 1534000,
      costPerTower: 59000,
      pricePerTon: 1282,
      weightPerTowerTons: 46.0,
      flangeRingsQty: 5,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Baltic Towers (Gdańsk)",
      plantLocation: "Gdańsk Quay, Poland",
      rfqId: "RFQ-2026-014",
      costPerTowerOnly: 76000,
      totalCostProjectOnly: 1976000,
      status: "Confirmado"
    },
    internals: {
      totalEquipmentCostPerTower: 40500,
      totalLogisticsCostPerTower: 4500,
      totalInternalsCostPerTower: 45000,
      totalProjectCost: 1170000,
      components: [
        {
          id: "INT-LAD-06",
          name: "High-Rise Safety Ladder",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 13800,
          logisticsCost: 1500,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-06",
          name: "Galvanized Rest Platforms",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 12500,
          logisticsCost: 1600,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-06",
          name: "Dual Motor Rack & Pinion Lift",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 10500,
          logisticsCost: 1100,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-06",
          name: "Cold Protection Power Harness",
          category: "electrical",
          provider: "Zarges Industrial",
          componentCost: 3700,
          logisticsCost: 300,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Polish Inland Heavy Haul",
      costPerTower: 13000,
      totalProjectCost: 338000,
      scope: "Direct highway transport from Gdańsk plant to Koszalin wind farm"
    },
    risksAndOpportunities: [
      {
        type: "opportunity",
        title: "Gdańsk New Line Volume Kickback",
        impactEur: 38000,
        description: "New production line bonus secured for series delivery of 26 WTGs.",
        department: "Conversion"
      }
    ]
  },
  {
    id: "PRJ-FIN-007",
    name: "Vardar Wind",
    country: "North Macedonia",
    countryFlag: "🇲🇰",
    region: "Balkans / South East Europe",
    towerModel: "N149/4.X TS120",
    towersQty: 10,
    hubHeight: "120m",
    year: 2026,
    allocationType: "OpenRFQ",
    decisionDate: undefined,
    signedBy: undefined,
    targetBudgetPerTower: 280000,
    targetBudgetTotalProject: 2800000,
    actualTotalCostPerTower: 294000,
    actualTotalCostProject: 2940000,
    savingsPerTower: -14000,
    savingsTotalProject: -140000,
    savingsPercentage: -5.0,
    hasSavings: false,
    overrunReason: "Urgent PPA delivery window in Q3 2026 required booking express Turkish spot production slots with high inland road transit tolls through Greece.",
    overrunCategory: "Urgent Lead Time",
    departmentalSavings: {
      steel: -28000,
      flanges: -12000,
      internals: -8000,
      conversion: -42000,
      logistics: -50000
    },
    steel: {
      provider: "Erdemir / Isdemir (Turkey)",
      contractId: "CTR-2025-SPOT-ER",
      totalCostProject: 1180000,
      costPerTower: 118000,
      pricePerTon: 648,
      weightPerTowerTons: 182.1,
      grossWeightPerTowerTons: 191.2,
      currency: "USD",
      steelGrade: "Spot Market Heavy Plate S355"
    },
    flanges: {
      provider: "FlangeCorp Europe",
      contractId: "CTR-2025-FC-11",
      totalCostProject: 510000,
      costPerTower: 51000,
      pricePerTon: 1324,
      weightPerTowerTons: 38.5,
      flangeRingsQty: 4,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Ates Celik (Turkey)",
      plantLocation: "Bergama / Aliaga, Turkey",
      rfqId: "RFQ-2026-021",
      costPerTowerOnly: 74000,
      totalCostProjectOnly: 740000,
      status: "En Revisión"
    },
    internals: {
      totalEquipmentCostPerTower: 32000,
      totalLogisticsCostPerTower: 6000,
      totalInternalsCostPerTower: 38000,
      totalProjectCost: 380000,
      components: [
        {
          id: "INT-LAD-07",
          name: "Standard Safety Ladder",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 10500,
          logisticsCost: 1800,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-07",
          name: "Rest Platforms (Export Pack)",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 10100,
          logisticsCost: 2100,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-07",
          name: "Service Lift (Express Air Cargo Components)",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 8400,
          logisticsCost: 1600,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-07",
          name: "Tower Electrics Harness",
          category: "electrical",
          provider: "Zarges Industrial",
          componentCost: 3000,
          logisticsCost: 500,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Balkan Trans Express",
      costPerTower: 23000,
      totalProjectCost: 230000,
      scope: "Multimodal transit: Aliaga Port RoRo to Thessaloniki + heavy road escort to Vardar"
    },
    risksAndOpportunities: [
      {
        type: "risk",
        title: "Balkan Cross-Border Toll & Customs Delay",
        impactEur: -24000,
        description: "Non-EU border crossing between Greece and North Macedonia carries potential 3-day customs clearance queues.",
        mitigationOrAction: "Pre-cleared TIR Carnet transit bond through accredited North Macedonian logistics agent.",
        department: "Logistics"
      },
      {
        type: "risk",
        title: "USD Currency Surcharge on Erdemir Steel",
        impactEur: -18000,
        description: "Turkish plate invoiced in USD ($695/t); spot EUR/USD depreciation risk.",
        mitigationOrAction: "Finance executing forward hedge FX contract FW-2026-004.",
        department: "FX"
      }
    ]
  },
  {
    id: "PRJ-FIN-008",
    name: "Ebro Delta Repowering",
    country: "Spain",
    countryFlag: "🇪🇸",
    region: "South Europe",
    towerModel: "N133/4.8 TS110",
    towersQty: 15,
    hubHeight: "110m",
    year: 2026,
    allocationType: "OpenRFQ",
    decisionDate: undefined,
    signedBy: undefined,
    targetBudgetPerTower: 270000,
    targetBudgetTotalProject: 4050000,
    actualTotalCostPerTower: 282000,
    actualTotalCostProject: 4230000,
    savingsPerTower: -12000,
    savingsTotalProject: -180000,
    savingsPercentage: -4.4,
    hasSavings: false,
    overrunReason: "Severe coastal saline atmospheric conditions (C5-M high durability) required specialized 4-coat epoxy paint and offshore-grade internal stainless steel brackets.",
    overrunCategory: "Non-Standard Tower Design",
    departmentalSavings: {
      steel: -25000,
      flanges: -15000,
      internals: -30000,
      conversion: -85000,
      logistics: -25000
    },
    steel: {
      provider: "ArcelorMittal (Gijón)",
      contractId: "CTR-2024-899-AM",
      totalCostProject: 1590000,
      costPerTower: 106000,
      pricePerTon: 697,
      weightPerTowerTons: 152.0,
      grossWeightPerTowerTons: 159.6,
      currency: "EUR",
      steelGrade: "Heavy Plate S355 with 3.2 Marine Certification"
    },
    flanges: {
      provider: "Iraeta Forgings",
      contractId: "CTR-2024-301-IF",
      totalCostProject: 690000,
      costPerTower: 46000,
      pricePerTon: 1483,
      weightPerTowerTons: 31.0,
      flangeRingsQty: 4,
      currency: "EUR"
    },
    conversion: {
      manufacturer: "Haizea Wind Group (Bilbao)",
      plantLocation: "Bilbao Port, Spain",
      rfqId: "RFQ-2026-025",
      costPerTowerOnly: 73000,
      totalCostProjectOnly: 1095000,
      status: "En Revisión"
    },
    internals: {
      totalEquipmentCostPerTower: 36500,
      totalLogisticsCostPerTower: 3500,
      totalInternalsCostPerTower: 40000,
      totalProjectCost: 600000,
      components: [
        {
          id: "INT-LAD-08",
          name: "Anodized Anti-Corrosion Marine Ladder",
          category: "ladder",
          provider: "Hailo Wind Systems",
          componentCost: 12100,
          logisticsCost: 1100,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-PLT-08",
          name: "Stainless 316 Reinforced Platforms",
          category: "platform",
          provider: "Hailo Wind Systems",
          componentCost: 12300,
          logisticsCost: 1300,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-LFT-08",
          name: "Sealed Motor Service Lift",
          category: "lift",
          provider: "Avanti Wind Systems",
          componentCost: 8900,
          logisticsCost: 850,
          currency: "EUR",
          fxRateToEur: 1.0
        },
        {
          id: "INT-ELC-08",
          name: "IP67 Submersible Cable Harness",
          category: "electrical",
          provider: "Zarges Industrial",
          componentCost: 3200,
          logisticsCost: 250,
          currency: "EUR",
          fxRateToEur: 1.0
        }
      ]
    },
    logistics: {
      provider: "Transbiaga Special Convoy",
      costPerTower: 17000,
      totalProjectCost: 255000,
      scope: "Direct road escort from Bilbao Port to Tarragona coastal site"
    },
    risksAndOpportunities: [
      {
        type: "risk",
        title: "Special Coastal Environmental Permit",
        impactEur: -20000,
        description: "Ebro Delta natural park restrictions limit heavy axle road movement during bird nesting season (April-June).",
        mitigationOrAction: "Staged pre-delivery storage buffer contracted at Tortosa logistics hub.",
        department: "Logistics"
      }
    ]
  }
];

type SalesSqlRow = typeof dbCommercialSalesProjectsCostsCleaned.$inferSelect;

function buildGateBreakdown(
  rows: SalesSqlRow[],
  gateType: "Gate 3" | "Gate 4",
  fallbackWtgQty: number
): SalesGateBreakdown | null {
  const gateRows = rows.filter((r) => r.gateType === gateType);
  if (gateRows.length === 0) return null;

  // Use latest calculationId (or latest fechaRegistro) for this gate
  let latestCalcId: number | null = null;
  for (const r of gateRows) {
    if (r.calculationId !== null && (latestCalcId === null || r.calculationId > latestCalcId)) {
      latestCalcId = r.calculationId;
    }
  }

  const activeRows =
    latestCalcId !== null ? gateRows.filter((r) => r.calculationId === latestCalcId) : gateRows;

  let shellRaw = 0;
  let towerShellTotal = 0;
  let adjustmentsTotal = 0;
  let internalsRaw = 0;
  let towerInternalsTotal = 0;
  let optionalsTotal = 0;
  let rawTotalTowers = 0;
  let otherItemsTotal = 0;
  let towerType: string | null = null;
  let fechaRegistro: string | null = null;
  let wtgQtyFromSql = 0;

  for (const r of activeRows) {
    if (!towerType && r.towerType) towerType = r.towerType;
    if (!fechaRegistro && r.fechaRegistro) fechaRegistro = String(r.fechaRegistro);
    if (!wtgQtyFromSql && r.towerSupplierIQty && r.towerSupplierIQty > 0) {
      wtgQtyFromSql = r.towerSupplierIQty;
    }

    const totalEur = Number(r.totalCostEur) || 0;
    const norm = (r.specsNormalized || "").toLowerCase();
    const specsRaw = (r.specs || "").toLowerCase();
    const comp = (r.component || "").toLowerCase();
    const code = (r.itemCode || "").trim();

    if (norm === "total towers" || code === "100300") {
      rawTotalTowers += totalEur;
    } else if (norm.includes("tower shell")) {
      shellRaw += totalEur;
      towerShellTotal += totalEur;
    } else if (norm.includes("adjustment")) {
      adjustmentsTotal += totalEur;
      towerShellTotal += totalEur; // Adjustments apply to Tower Shell
    } else if (
      norm.includes("tower internals") ||
      norm.includes("optional") ||
      comp === "tower options" ||
      norm.includes("damper") ||
      specsRaw.includes("damper") ||
      norm.includes("mv cable") ||
      specsRaw.includes("mv cable")
    ) {
      if (norm.includes("optional") || comp === "tower options") {
        optionalsTotal += totalEur;
      } else {
        internalsRaw += totalEur;
      }
      towerInternalsTotal += totalEur;
    } else {
      otherItemsTotal += totalEur;
    }
  }

  const wtgDivisor = wtgQtyFromSql > 0 ? wtgQtyFromSql : Math.max(1, fallbackWtgQty);
  const comparableTotal = towerShellTotal + towerInternalsTotal;

  return {
    gateType,
    calculationId: latestCalcId,
    fechaRegistro,
    towerType,
    shellRaw: Math.round(shellRaw),
    adjustmentsTotal: Math.round(adjustmentsTotal),
    towerShellTotal: Math.round(towerShellTotal),
    towerShellPerWtg: Math.round(towerShellTotal / wtgDivisor),
    internalsRaw: Math.round(internalsRaw),
    optionalsTotal: Math.round(optionalsTotal),
    towerInternalsTotal: Math.round(towerInternalsTotal),
    towerInternalsPerWtg: Math.round(towerInternalsTotal / wtgDivisor),
    comparableTotal: Math.round(comparableTotal),
    comparablePerWtg: Math.round(comparableTotal / wtgDivisor),
    otherItemsTotal: Math.round(otherItemsTotal),
    rawTotalTowers: Math.round(rawTotalTowers),
  };
}

function normalizeTowerKey(raw: string): string {
  let clean = raw.toLowerCase().replace(/\s+/g, " ").trim();
  clean = clean.replace(/n133\/4800/g, "n133/4.8");
  clean = clean.replace(/n149\/4800/g, "n149/4.0-4.5");
  clean = clean.replace(/n149\/4.0-4.5/g, "n149/4.8");
  clean = clean.replace(/n149\/5.x/g, "n149/5");
  clean = clean.replace(/n163\/5.x/g, "n163/5");
  clean = clean.replace(/n163\/6.x/g, "n163/6");
  clean = clean.replace(/n175\/6.x/g, "n175/6");
  clean = clean.replace(/tcs179n-00/g, "tcs179-00");
  clean = clean.replace(/tcs179n/g, "tcs179");
  clean = clean.replace(/ts164-01\s*\(n21\)/g, "ts164-01");
  clean = clean.replace(/ts164\s*\(n21\)/g, "ts164");
  return clean;
}

function extractCoreSpec(raw: string): string {
  const clean = normalizeTowerKey(raw);
  const modelMatch = clean.match(/(n\d{3}\/[^ ]+)/);
  const model = modelMatch ? modelMatch[1].replace(".0-4.5", "").replace(".x", "").replace(/ controlled/, "") : "";
  const heightMatch = clean.match(/(tcs\d+|ts\d+)/);
  const height = heightMatch ? heightMatch[1] : "";
  const ccvMatch = clean.match(/\b(ccv|ncv)\b/);
  const ccv = ccvMatch ? ccvMatch[1] : "";
  return `${model}__${height}__${ccv}`;
}

function resolveRegion(country: string, availableRegions: string[]): string {
  const normCountry = (country || "").trim().toLowerCase();
  const direct = availableRegions.find((r) => r.toLowerCase() === normCountry);
  if (direct) return direct;
  if (normCountry.includes("turkey") || normCountry.includes("turqu")) return "Turkey";
  if (normCountry.includes("united states") || normCountry.includes("usa") || normCountry.includes("us")) return "Arcosa US";
  if (normCountry.includes("canada")) return "Canada";
  if (normCountry.includes("china")) return "China";
  return "Europe";
}

export type FinancialCostStatus = "awarded" | "projected" | "none";

export interface ProjectSourcingContractItem {
  provider: string;
  contractName: string;
}

export interface ProjectSourcingInternalItem {
  component: string;
  provider: string;
  contractName?: string;
}

export interface ProjectSourcingInfo {
  steel: ProjectSourcingContractItem | null;
  flanges: ProjectSourcingContractItem | null;
  conversion: {
    manufacturer: string;
    plantLocation?: string;
  } | null;
  internals: ProjectSourcingInternalItem[];
}

export interface SalesSqlProjectComparisonItem {
  projectKey: string;
  projectId: string | null;
  projectName: string;
  country: string;
  towerModel: string;
  wtgCount: number;
  costStatus: FinancialCostStatus;
  awardedBy?: string | null;
  awardedAt?: string | null;
  sourcing: ProjectSourcingInfo;
  salesComparison: FinancialSalesComparison;
}

export const getFinancialProjectsData = createServerFn({ method: "GET" })
  .handler(async () => {
    // 1. Fetch decisions, Master Schedule, RFQs, Sales SQL, Sales Calculation, and Sourcing assignments
    const safeQuery = <T,>(label: string, promise: Promise<T[]>): Promise<T[]> =>
      promise.catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[financial] Query failed (${label}):`, msg);
        return [];
      });

    const [
      dbDecisions,
      msRows,
      salesRows,
      rfqs,
      rfqBomItems,
      rfqConvItems,
      salesCalcRows,
      steelAssigns,
      steelContracts,
      flangesAssigns,
      flangesContracts,
      internalsAssigns,
      internalsContracts,
    ] = await Promise.all([
      safeQuery("awarding_decisions", db.select().from(dbAwardingDecisions)),
      safeQuery(
        "master_schedule",
        db
          .select()
          .from(dbMasterSchedule03Entrega)
          .where(and(isNotNull(dbMasterSchedule03Entrega.projectName), eq(dbMasterSchedule03Entrega.itemCode, "04_3_0")))
      ),
      safeQuery("commercial_sales", db.select().from(dbCommercialSalesProjectsCostsCleaned)),
      safeQuery("conversion_rfqs", db.select().from(dbConversionRfqs)),
      safeQuery("conversion_rfq_bom_items", db.select().from(dbConversionRfqBomItems)),
      safeQuery("conversion_rfq_conv_items", db.select().from(dbConversionRfqConversionItems)),
      safeQuery(
        "pbi_tower_materials",
        pbiDb
          .select({
            towerKey: dbPbiTowerMaterials.key,
            component: dbPbiTowerMaterials.component,
            region: dbPbiTowerMaterials.region,
            costEur: dbPbiTowerMaterials.costCurrency1,
          })
          .from(dbPbiTowerMaterials)
          .where(eq(dbPbiTowerMaterials.yearProduction, 2027))
      ),
      safeQuery("steel_assignments", db.select().from(dbSteelProjectAssignments)),
      safeQuery(
        "steel_contracts",
        db
          .select({
            id: dbSteelContracts.id,
            contractName: dbSteelContracts.contractName,
            supplierName: dbSteelContracts.supplierName,
          })
          .from(dbSteelContracts)
      ),
      safeQuery("flanges_assignments", db.select().from(dbFlangesProjectAssignments)),
      safeQuery(
        "flanges_contracts",
        db
          .select({
            id: dbFlangesContracts.id,
            contractName: dbFlangesContracts.contractName,
            supplierName: dbFlangesContracts.supplierName,
          })
          .from(dbFlangesContracts)
      ),
      safeQuery("internals_assignments", db.select().from(dbInternalsProjectAssignments)),
      safeQuery(
        "internals_contracts",
        db
          .select({
            id: dbInternalsContracts.id,
            contractName: dbInternalsContracts.contractName,
            supplierName: dbInternalsContracts.supplierName,
          })
          .from(dbInternalsContracts)
      ),
    ]);

    // Index Sales Calculation materials by tower key & region
    const salesCalcMap = new Map<string, Map<string, Record<string, number>>>();
    const salesCalcCoreMap = new Map<string, Map<string, Record<string, number>>>();

    for (const r of salesCalcRows) {
      const k = (r.towerKey || "").trim().toLowerCase();
      const reg = (r.region || "Europe").trim();
      const comp = (r.component || "").trim();
      const val = Number(r.costEur) || 0;

      if (!salesCalcMap.has(k)) salesCalcMap.set(k, new Map());
      const regMap = salesCalcMap.get(k)!;
      if (!regMap.has(reg)) regMap.set(reg, {});
      regMap.get(reg)![comp] = val;

      const core = extractCoreSpec(r.towerKey || "");
      if (core && !salesCalcCoreMap.has(core)) {
        salesCalcCoreMap.set(core, regMap);
      }
    }

    const findSalesCalculation = (
      towerName: string | null | undefined,
      country: string | null | undefined,
      wtgCount: number
    ): SalesCalculationBreakdown | null => {
      if (!towerName) return null;
      const raw = towerName.trim().toLowerCase();
      let regMap = salesCalcMap.get(raw);
      if (!regMap) {
        const core = extractCoreSpec(towerName);
        if (core) regMap = salesCalcCoreMap.get(core);
      }
      if (!regMap) return null;

      const availableRegions = Array.from(regMap.keys());
      const matchedRegion = resolveRegion(country || "", availableRegions);
      const comps =
        regMap.get(matchedRegion) ||
        regMap.get("Europe") ||
        (availableRegions[0] ? regMap.get(availableRegions[0]) : null);
      if (!comps) return null;

      const unitSteel = comps["Steel Plates"] || 0;
      const unitFlanges = comps["Flanges"] || 0;
      const unitConversion = comps["Conversion"] || 0;
      const unitTowerShell = comps["Tower Shell"] || (unitSteel + unitFlanges + unitConversion);

      const rawInternals = comps["Tower Internals"] || 0;
      const unitDamper = comps["Thereof Damper"] || 0;
      const unitMvCables = comps["Thereof D4K-cable"] || comps["Option: MV Cables Canada/US- CSA/UL Std"] || 0;
      const unitInternalsBase = Math.max(0, rawInternals - unitDamper - unitMvCables);
      const unitBoltsAndAnchor = (comps["Tower Bolts Set"] || 0) + (comps["Anchor cage"] || 0);

      let unitOptionals = 0;
      for (const [cName, cVal] of Object.entries(comps)) {
        if (
          cName.startsWith("Option") ||
          cName.includes("Quality Inspectors") ||
          cName.includes("Concrete Tower") ||
          cName.includes("Foundations") ||
          cName.includes("CBAM")
        ) {
          unitOptionals += cVal;
        }
      }

      const unitTowerInternals = rawInternals + unitBoltsAndAnchor + unitOptionals;
      const unitComparableTotal = unitTowerShell + unitTowerInternals;
      const qty = Math.max(1, wtgCount);

      return {
        towerModelKey: towerName,
        matchedRegion,
        steelTotal: Math.round(unitSteel * qty),
        flangesTotal: Math.round(unitFlanges * qty),
        conversionTotal: Math.round(unitConversion * qty),
        towerShellTotal: Math.round(unitTowerShell * qty),
        internalsBaseTotal: Math.round(unitInternalsBase * qty),
        damperTotal: Math.round(unitDamper * qty),
        mvCablesTotal: Math.round(unitMvCables * qty),
        boltsAndAnchorTotal: Math.round(unitBoltsAndAnchor * qty),
        optionalsTotal: Math.round(unitOptionals * qty),
        towerInternalsTotal: Math.round(unitTowerInternals * qty),
        comparableTotal: Math.round(unitComparableTotal * qty),
        unitSteel: Math.round(unitSteel),
        unitFlanges: Math.round(unitFlanges),
        unitConversion: Math.round(unitConversion),
        unitTowerShell: Math.round(unitTowerShell),
        unitInternalsBase: Math.round(unitInternalsBase),
        unitDamper: Math.round(unitDamper),
        unitMvCables: Math.round(unitMvCables),
        unitBoltsAndAnchor: Math.round(unitBoltsAndAnchor),
        unitOptionals: Math.round(unitOptionals),
        unitTowerInternals: Math.round(unitTowerInternals),
        unitComparableTotal: Math.round(unitComparableTotal),
      };
    };

    // Index Sales SQL rows by Project_ID and normalized Project_Name
    const salesByProjectId = new Map<string, SalesSqlRow[]>();
    const salesByProjectName = new Map<string, SalesSqlRow[]>();
    for (const row of salesRows) {
      if (row.projectId !== null && row.projectId !== undefined) {
        const idKey = String(row.projectId).trim();
        const arr = salesByProjectId.get(idKey) || [];
        arr.push(row);
        salesByProjectId.set(idKey, arr);
      }
      if (row.projectName) {
        const nameKey = row.projectName.trim().toLowerCase();
        const arr = salesByProjectName.get(nameKey) || [];
        arr.push(row);
        salesByProjectName.set(nameKey, arr);
      }
    }

    // Index Master Schedule by normalized projectName
    const msByName = new Map<string, typeof msRows[0]>();
    for (const row of msRows) {
      if (row.projectName) {
        const key = row.projectName.trim().toLowerCase();
        if (!msByName.has(key)) msByName.set(key, row);
      }
    }

    const findSalesRows = (projectName: string, projectId?: string | null): SalesSqlRow[] => {
      if (projectId) {
        const byId = salesByProjectId.get(String(projectId).trim());
        if (byId && byId.length > 0) return byId;
      }
      const normName = projectName.trim().toLowerCase();
      return salesByProjectName.get(normName) || [];
    };

    const splitErpInternals = (components: FinancialInternalComponentItem[], wtgQty: number) => {
      let base = 0;
      let damper = 0;
      let mvCables = 0;
      let optionals = 0;
      for (const c of components) {
        const lineTotal = (c.componentCost + c.logisticsCost) * wtgQty;
        const lower = c.name.toLowerCase();
        if (lower.includes("damper")) damper += lineTotal;
        else if (lower.includes("mv cable") || lower.includes("cable")) mvCables += lineTotal;
        else if (lower.includes("optional")) optionals += lineTotal;
        else base += lineTotal;
      }
      return { base, damper, mvCables, optionals };
    };

    // 2. Clone projects, update live decisions, attach Sales SQL comparison
    const allProjects: FinancialProjectDetail[] = masterFinancialProjects.map(p => {
      const matchingDecision = dbDecisions.find(d =>
        d.projectName?.toLowerCase() === p.name.toLowerCase() ||
        d.projectKey?.toLowerCase() === p.id.toLowerCase()
      );
      const msMatch = msByName.get(p.name.trim().toLowerCase());
      const matchedSales = findSalesRows(p.name, msMatch?.projectId);

      const erpSteelTotal = p.steel.totalCostProject;
      const erpFlangesTotal = p.flanges.totalCostProject;
      const erpConversionTotal = p.conversion.totalCostProjectOnly;
      const erpShellTotal = erpSteelTotal + erpFlangesTotal + erpConversionTotal;
      const erpShellPerWtg = p.steel.costPerTower + p.flanges.costPerTower + p.conversion.costPerTowerOnly;
      const intSplit = splitErpInternals(p.internals.components, p.towersQty);
      const erpInternalsTotal = p.internals.totalProjectCost;
      const erpInternalsPerWtg = p.internals.totalInternalsCostPerTower;
      const erpComparableTotal = erpShellTotal + erpInternalsTotal;
      const erpComparablePerWtg = erpShellPerWtg + erpInternalsPerWtg;

      const gate3 = buildGateBreakdown(matchedSales, "Gate 3", p.towersQty);
      const gate4 = buildGateBreakdown(matchedSales, "Gate 4", p.towersQty);
      const salesCalc = findSalesCalculation(p.towerModel, p.country, p.towersQty);

      const salesComparison: FinancialSalesComparison | null =
        matchedSales.length > 0
          ? {
            salesProjectId: matchedSales[0].projectId ?? null,
            salesProjectName: matchedSales[0].projectName ?? null,
            erpSteelTotal,
            erpFlangesTotal,
            erpConversionTotal,
            erpShellTotal,
            erpShellPerWtg,
            erpInternalsBaseTotal: intSplit.base,
            erpDamperTotal: intSplit.damper,
            erpMvCablesTotal: intSplit.mvCables,
            erpOptionalsTotal: intSplit.optionals,
            erpInternalsTotal,
            erpInternalsPerWtg,
            erpComparableTotal,
            erpComparablePerWtg,
            gate3,
            gate4,
            salesCalculation: salesCalc,
          }
          : null;

      const isAwarded = (matchingDecision && matchingDecision.status === "Approved") || p.allocationType === "Awarded";

      return {
        ...p,
        allocationType: isAwarded ? ("Awarded" as const) : p.allocationType,
        decisionDate: matchingDecision?.approvedAt ? new Date(matchingDecision.approvedAt).toISOString().split("T")[0] : p.decisionDate,
        signedBy: matchingDecision?.approvedBy || p.signedBy,
        targetBudgetPerTower: null,
        targetBudgetTotalProject: null,
        savingsPerTower: null,
        savingsTotalProject: null,
        savingsPercentage: null,
        hasSavings: null,
        overrunReason: undefined,
        overrunCategory: undefined,
        salesComparison,
      };
    });

    // Strict rule: ONLY projects that have assigned contracts from Steel, Flanges, Internals, and Conversion AND are in "Awarded" status
    const awardedProjectsOnly = allProjects.filter(p => p.allocationType === "Awarded");

    // Lookup maps for contracts
    const steelContractMap = new Map(steelContracts.map((c) => [c.id, c]));
    const flangesContractMap = new Map(flangesContracts.map((c) => [c.id, c]));
    const internalsContractMap = new Map(internalsContracts.map((c) => [c.id, c]));

    // Also build Sales SQL Gate 3 / Gate 4 index across ALL real Master Schedule projects
    const salesSqlComparisons: SalesSqlProjectComparisonItem[] = [];
    const seenMsKeys = new Set<string>();
    for (const ms of msRows) {
      const pName = ms.projectName || "";
      const pKey = ms.projectKey || ms.projectId || pName;
      if (!pName || seenMsKeys.has(pName.trim().toLowerCase())) continue;
      seenMsKeys.add(pName.trim().toLowerCase());

      const matchedSales = findSalesRows(pName, ms.projectId);
      if (matchedSales.length === 0) continue;

      const wtgCount = Number(ms.wtgTotal) || 1;
      const gate3 = buildGateBreakdown(matchedSales, "Gate 3", wtgCount);
      const gate4 = buildGateBreakdown(matchedSales, "Gate 4", wtgCount);
      if (!gate3 && !gate4) continue;

      const erpMatch = allProjects.find((ap) => ap.name.trim().toLowerCase() === pName.trim().toLowerCase());
      const rfqMatch = rfqs.find((r) => (r.project || "").trim().toLowerCase() === pName.trim().toLowerCase());

      let erpSteelTotal = 0;
      let erpFlangesTotal = 0;
      let erpConversionTotal = 0;
      let erpInternalsBaseTotal = 0;
      let erpDamperTotal = 0;
      let erpMvCablesTotal = 0;
      let erpOptionalsTotal = 0;
      let erpInternalsTotal = 0;

      if (erpMatch) {
        erpSteelTotal = erpMatch.steel.totalCostProject;
        erpFlangesTotal = erpMatch.flanges.totalCostProject;
        erpConversionTotal = erpMatch.conversion.totalCostProjectOnly;
        const intSplit = splitErpInternals(erpMatch.internals.components, erpMatch.towersQty);
        erpInternalsBaseTotal = intSplit.base;
        erpDamperTotal = intSplit.damper;
        erpMvCablesTotal = intSplit.mvCables;
        erpOptionalsTotal = intSplit.optionals;
        erpInternalsTotal = erpMatch.internals.totalProjectCost;
      } else if (rfqMatch) {
        const qty = Number(rfqMatch.qty) || wtgCount;
        const boms = rfqBomItems.filter((b) => b.rfqId === rfqMatch.id);
        const convs = rfqConvItems.filter((c) => c.rfqId === rfqMatch.id);
        erpSteelTotal = Math.round(boms.filter((b) => b.type === "steel").reduce((s, b) => s + (Number(b.unitPrice) || 0), 0) * qty);
        erpFlangesTotal = Math.round(boms.filter((b) => b.type === "flanges").reduce((s, b) => s + (Number(b.unitPrice) || 0), 0) * qty);
        erpConversionTotal = Math.round(convs.reduce((s, c) => s + (Number(c.cost) || 0), 0) * qty);
        const intBoms = boms.filter((b) => b.type === "internals");
        for (const b of intBoms) {
          const line = (Number(b.unitPrice) || 0) * qty;
          const desc = (b.name || "").toLowerCase();
          if (desc.includes("damper")) erpDamperTotal += line;
          else if (desc.includes("mv cable") || desc.includes("cable")) erpMvCablesTotal += line;
          else if (desc.includes("optional")) erpOptionalsTotal += line;
          else erpInternalsBaseTotal += line;
        }
        erpInternalsTotal = Math.round(erpInternalsBaseTotal + erpDamperTotal + erpMvCablesTotal + erpOptionalsTotal);
      }

      const decisionMatch = dbDecisions.find(
        (d) =>
          d.projectName?.trim().toLowerCase() === pName.trim().toLowerCase() ||
          d.projectKey?.trim().toLowerCase() === pKey.trim().toLowerCase() ||
          (ms.projectId && d.projectKey?.trim().toLowerCase() === ms.projectId.trim().toLowerCase())
      );

      const isAwarded =
        (decisionMatch && (decisionMatch.status === "Approved" || decisionMatch.status === "awarded")) ||
        erpMatch?.allocationType === "Awarded";

      const erpShellTotal = erpSteelTotal + erpFlangesTotal + erpConversionTotal;
      const erpShellPerWtg = Math.round(erpShellTotal / Math.max(1, wtgCount));
      const erpInternalsPerWtg = Math.round(erpInternalsTotal / Math.max(1, wtgCount));
      const erpTotal = erpShellTotal + erpInternalsTotal;

      const costStatus: FinancialCostStatus =
        isAwarded && erpTotal > 0
          ? "awarded"
          : erpTotal > 0
          ? "projected"
          : "none";

      const salesCalc = findSalesCalculation(ms.fullTower, ms.country, wtgCount);

      // Build Sourcing info (Steel, Flanges, Conversion, Internals)
      const pKeyLower = pKey.trim().toLowerCase();
      const pIdLower = (ms.projectId || "").trim().toLowerCase();
      const pNameLower = pName.trim().toLowerCase();

      const matchAssign = (keyVal: string | null | undefined) => {
        if (!keyVal) return false;
        const v = keyVal.trim().toLowerCase();
        return v === pKeyLower || (pIdLower !== "" && v === pIdLower) || v === pNameLower;
      };

      const steelAssign = steelAssigns.find((a) => matchAssign(a.projectKey));
      const steelCtr = steelAssign?.contractId ? steelContractMap.get(steelAssign.contractId) : undefined;
      const steelSourcing: ProjectSourcingContractItem | null = steelCtr
        ? { provider: steelCtr.supplierName || "Steel Supplier", contractName: steelCtr.contractName || steelCtr.id }
        : erpMatch
        ? { provider: erpMatch.steel.provider, contractName: erpMatch.steel.contractId }
        : rfqMatch?.steelProvider
        ? { provider: rfqMatch.steelProvider, contractName: rfqMatch.steelContract || "RFQ" }
        : null;

      const flangesAssign = flangesAssigns.find((a) => matchAssign(a.projectKey));
      const flangesCtr = flangesAssign?.contractId ? flangesContractMap.get(flangesAssign.contractId) : undefined;
      const flangesSourcing: ProjectSourcingContractItem | null = flangesCtr
        ? { provider: flangesCtr.supplierName || "Flanges Supplier", contractName: flangesCtr.contractName || flangesCtr.id }
        : erpMatch
        ? { provider: erpMatch.flanges.provider, contractName: erpMatch.flanges.contractId }
        : null;

      const msMfrRaw = ms.towerManufacturer?.trim() || "";
      const isValidMsMfr = msMfrRaw !== "" && !["no", "n/a", "none", "tbd", "-"].includes(msMfrRaw.toLowerCase());
      const conversionSourcing = erpMatch
        ? { manufacturer: erpMatch.conversion.manufacturer, plantLocation: erpMatch.conversion.plantLocation }
        : rfqMatch?.manufacturerName
        ? { manufacturer: rfqMatch.manufacturerName }
        : isValidMsMfr
        ? { manufacturer: msMfrRaw }
        : decisionMatch?.awardedManufacturer
        ? { manufacturer: decisionMatch.awardedManufacturer }
        : null;

      const matchedInternalsAssigns = internalsAssigns.filter((a) => matchAssign(a.projectId));
      const internalsSourcing: ProjectSourcingInternalItem[] =
        matchedInternalsAssigns.length > 0
          ? matchedInternalsAssigns.map((a) => {
              const ctr = a.contractId ? internalsContractMap.get(a.contractId) : undefined;
              return {
                component: a.towerModel || "Internals Package",
                provider: ctr?.supplierName || "Internals Supplier",
                contractName: ctr?.contractName || a.contractId || undefined,
              };
            })
          : erpMatch
          ? erpMatch.internals.components.map((c) => ({
              component: c.name,
              provider: c.provider,
              contractName: c.id,
            }))
          : rfqMatch
          ? rfqBomItems
              .filter((b) => b.rfqId === rfqMatch.id && b.type === "internals")
              .map((b) => ({
                component: b.name || "Internals",
                provider: "RFQ Supplier",
              }))
          : [];

      const sourcing: ProjectSourcingInfo = {
        steel: steelSourcing,
        flanges: flangesSourcing,
        conversion: conversionSourcing,
        internals: internalsSourcing,
      };

      salesSqlComparisons.push({
        projectKey: pKey,
        projectId: ms.projectId || null,
        projectName: pName,
        country: ms.country || "Europe",
        towerModel: ms.fullTower || "Standard",
        wtgCount,
        costStatus,
        awardedBy: decisionMatch?.approvedBy || (isAwarded ? erpMatch?.signedBy : null),
        awardedAt: decisionMatch?.approvedAt ? new Date(decisionMatch.approvedAt).toISOString().split("T")[0] : (isAwarded ? erpMatch?.decisionDate : null),
        sourcing,
        salesComparison: {
          salesProjectId: matchedSales[0].projectId ?? null,
          salesProjectName: matchedSales[0].projectName ?? null,
          erpSteelTotal,
          erpFlangesTotal,
          erpConversionTotal,
          erpShellTotal,
          erpShellPerWtg,
          erpInternalsBaseTotal,
          erpDamperTotal,
          erpMvCablesTotal,
          erpOptionalsTotal,
          erpInternalsTotal,
          erpInternalsPerWtg,
          erpComparableTotal: erpShellTotal + erpInternalsTotal,
          erpComparablePerWtg: erpShellPerWtg + erpInternalsPerWtg,
          gate3,
          gate4,
          salesCalculation: salesCalc,
        },
      });
    }

    // 3. Compute Executive Annual Summary on Real Committed Data (Without invented Target Budget)
    const annualTowersQty = awardedProjectsOnly.reduce((sum, p) => sum + p.towersQty, 0);
    const totalActualCommitted = awardedProjectsOnly.reduce((sum, p) => sum + p.actualTotalCostProject, 0);
    const avgCostPerTower = annualTowersQty > 0 ? Math.round(totalActualCommitted / annualTowersQty) : 0;

    const departmentalCommitted = awardedProjectsOnly.reduce((acc, p) => {
      acc.steel += p.steel.totalCostProject;
      acc.flanges += p.flanges.totalCostProject;
      acc.internals += p.internals.totalProjectCost;
      acc.conversion += p.conversion.totalCostProjectOnly;
      acc.logistics += p.logistics.totalProjectCost;
      return acc;
    }, { steel: 0, flanges: 0, internals: 0, conversion: 0, logistics: 0 });

    const summary: FinancialGlobalSummary = {
      annualTowersQty,
      totalActualCommitted,
      avgCostPerTower,
      projectsCount: awardedProjectsOnly.length,
      awardedProjectsCount: awardedProjectsOnly.length,
      targetBudgetPool: null,
      netAnnualSavings: null,
      netSavingsPercentage: null,
      departmentalCommitted
    };

    return {
      projects: awardedProjectsOnly,
      summary,
      salesSqlComparisons,
    };
  });
