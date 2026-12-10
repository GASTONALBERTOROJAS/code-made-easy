export const NORDEX_TOWER_MODELS = [
  "N80/2500", "N117/2400", "N117/3000", "N117/3600",
  "N131/3000", "N131/3600", "N131/3900",
  "N133/4800",
  "N149/4.0-4.5", "N149/4800", "N149/5.X",
  "N155/4800", "N155/5.X",
  "N163/5.X", "N163/6.X",
  "N175/6.X",
];

export type CurrencyOption = {
  id?: string;
  type?: string;
  currency: string;
  basePrice: number;
  conditions: string;
  incoterm?: string;
  applicableCountries?: string[];
  minDiameter?: number;
  maxDiameter?: number;
  thresholdSets?: number;
  tierLabel?: string;
};

export type MonthlyQuota = {
  month: string;
  maxTonnage: number;
  consumed: number;
  regionScope?: string;
};

export type ConsumptionRecord = {
  week: string;
  consumed: number;
};

export type PlateConditions = {
  minThickness: number;
  maxThickness: number;
  maxWidth: number;
  maxLength: number;
  maxWeight: number;
  steelGrades?: string[];
  flangeTypes: string[];
};

export type FlangeSpecs = {
  maxDiameter?: number;
  weight?: number;
  grade?: string;
};

export type Surcharge = {
  id: string;
  type: string;
  model?: string;
  platform?: string;
  height?: number;
  isIndexed: boolean;
  amount?: number;
  formula?: string;
  indexSource?: string;
  description: string;
  currency?: string;
};

export type NegotiationRecord = {
  id: string;
  date: string;
  description: string;
  year: number;
  outcome: "approved" | "rejected" | "pending";
};

export interface TowerBatchSurcharges {
  tower1: number;      // Surcharge for 1 tower batch (€/t)
  tower2: number;      // Surcharge for 2 towers batch (€/t)
  tower3: number;      // Surcharge for 3 towers batch (€/t)
  tower4: number;      // Surcharge for 4 towers batch (€/t)
  towerOver4: number;  // Surcharge for >4 towers batch (€/t)
}

export type Contract = {
  id: string;
  createdAt?: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  status: "active" | "expired" | "negotiating" | "draft" | "consumed" | "inactive" | "Eliminado";
  year: number;
  targetVolumeT: number;
  consumedVolumeT: number;
  allocatedVolumeT?: number;
  // Flanges & Door Frames specific (optional for other modules)
  targetVolumeKg?: number;
  consumedVolumeKg?: number;
  targetVolumeSets?: number;
  consumedVolumeSets?: number;
  componentType?: "flanges" | "door_frames";
  incotermScope?: "global" | "region" | "manufacturer";
  globalIncoterm?: string;
  currencies: CurrencyOption[];
  primaryCurrency: string;
  exchangeRate?: number;
  validFrom: string;
  validUntil: string;
  productionTimeWeeks: number;
  orderCutOffDate?: string;
  paymentTerms?: string;
  incoterm?: string;
  surcharges: Surcharge[];
  towerBatchSurcharges?: TowerBatchSurcharges;
  allowedManufacturers: { manufacturerId: string; incoterm?: string; freightCost?: number; freightCosts?: { minDiameter: number; maxDiameter: number; cost: number; }[]; moqT?: number; transitTimeWeeks?: number; }[];
  plateConditions?: PlateConditions;
  flangeSpecs?: FlangeSpecs;
  flangeTypes?: string[];
  leadTimeDays?: number;
  diameterGroups?: any;
  monthlyQuotas: MonthlyQuota[];
  consumptionHistory: ConsumptionRecord[];
  negotiations: NegotiationRecord[];
  notes?: string;
};

export type TowerManufacturer = {
  id: string;
  name: string;
  country: string;
  region: string;
  fabricationTimeDays: number;
  capabilities: string;
};

export type PlateSpecs = {
  thickness: number;
  weight: number;
  length: number;
  grade?: string;
};

export type ExworksEntry = {
  month: string;
  tonnage: number;
};

export type ProjectContractAssignment = {
  contractId: string;
  contractName?: string;
  tonnageAssigned: number;
  setsAssigned?: number;
};

export type AllocationRule = {
  id: string;
  towerManufacturerId: string;
  prioritizedContractIds: string[];
};

export type FlangeRuleCondition = {
  projectCountry?: string[]; // Países donde aplica la regla (vacío = aplica a todos)
  towerManufacturerId?: string; // Compatibilidad individual
  towerManufacturerIds?: string[]; // Fábricas de torres seleccionadas (múltiples)
  countryGroupings?: {
    country?: string; // Legacy / primary single code (e.g. "DE" or "GLOBAL")
    countries?: string[]; // Array of selected country codes (e.g. ["DE", "FR", "ES"])
    region?: string; // Optional region label (e.g. "Europe")
    towerManufacturerIds: string[];
  }[]; // Mapeo granular
  marketType?: "domestic" | "export" | "any";
  componentType?: "flanges" | "door_frames";
  minDiameter?: number;
  maxDiameter?: number; // Ej: 5.6
};

export type FlangeRuleAction = {
  contractId: string; // El proveedor asignado
  priority: number;   // 1, 2, 3...
  quotaSets?: number; // El cupo máximo de sets que este proveedor puede recibir por proyecto (undefined = infinito)
  leadTimeWeeks?: number; // Plazo total de entrega en semanas (fabricación + transporte)
};

export type FlangeRuleRegionAction = {
  region: string;
  suppliers: FlangeRuleAction[];
};

export type AdvancedAllocationRule = {
  id: string;
  name: string; // Título dado por el usuario (Ej: "Estrategia Alemania")
  isNameCustom?: boolean;
  componentType?: "flanges" | "door_frames";
  conditions: FlangeRuleCondition;
  actions: FlangeRuleRegionAction[];
  isActive: boolean;
};

export type ProjectStatus = "draft" | "pre_release" | "pre_approved" | "approved" | "delivered" | "cao" | "sourcing_rejected" | "fo";

export type Project = {
  id: string;
  name: string;
  customer: string;
  country: string;
  region: string;
  destination: string;
  towerType: string;
  towers?: { model: string; count: number }[];
  numTowers: number;
  status: ProjectStatus;
  deliveryDate: string;
  contractAssignments?: ProjectContractAssignment[];
  notes?: string;
  towerManufacturer?: string;
  towerManufacturerCountry?: string;
  towerManufacturerRegion?: string;
  steelCbamCost?: number | null;
  conversionCbamCost?: number | null;
  supplier1Name?: string;
  supplier1Count?: number;
  supplier2Name?: string;
  supplier2Count?: number;
  steelRequiredT: number;
  flangesRequiredT?: number;
  flangesRequiredSets?: number;
  doorFramesRequiredSets?: number;
  internalsRequiredT?: number;
  estimatedCostEur?: number;
  plateSpecs?: PlateSpecs;
  flangeSpecs?: FlangeSpecs;
  diameterGroups?: any;
  exworksSchedule: ExworksEntry[];
  spotRequired: boolean;
  volumeShortfall: boolean;
  shortfallTonnage: number;
  conversionPrice?: number;
  conversionCurrency?: string;

  // ── Domestic / Export Classification ──────────────────────────────────────
  // Determined EXCLUSIVELY by Tower Factory Country vs Project Installation Country.
  // The flange supplier country MUST NOT influence this value.
  /** Country where the tower is manufactured, e.g. "Turkey" */
  towerFactoryCountry?: string;
  /** ISO2 code for the tower factory country, e.g. "TR" */
  towerFactoryCountryISO2?: string;
  /** Country where the project is installed, e.g. "Germany" */
  projectInstallationCountry?: string;
  /** ISO2 code for the installation country, e.g. "DE" */
  projectInstallationCountryISO2?: string;
  /** "domestic" | "export" — for use in allocation rule matching */
  marketType?: "domestic" | "export";
  /** Human-readable classification, e.g. "Turkey Domestic" or "Turkey Export" */
  domesticExportClassification?: string;
};

export type AlertSeverity = "CRITICAL" | "HIGH" | "INFO";

export type Notification = {
  id: string;
  type: string;
  model?: string;
  platform?: string;
  height?: number;
  severity: AlertSeverity;
  message: string;
  context: string[];
  isRead: boolean;
  timestamp: string;
  relatedContractId?: string;
  relatedProjectId?: string;
};

export interface SupplierContact {
  country: string;
  phone: string;
  email: string;
  role?: string;
  name?: string;
}

export type InternalsLogisticsDestination = "Direct to Site" | "Tower Manufacturer";

export interface InternalsComponentDef {
  id: string;
  name: string;
  destination: InternalsLogisticsDestination;
  category: string;
  defaultUnit: string;
}

export const INTERNALS_COMPONENTS: readonly InternalsComponentDef[] = [
  { id: "anchor-cage", name: "Anchor Cage", destination: "Direct to Site", category: "Foundation & Anchors", defaultUnit: "Set" },
  { id: "supply-cable-lv", name: "Supply Cable (LV)", destination: "Tower Manufacturer", category: "Cables & Power", defaultUnit: "Set" },
  { id: "power-cable-mv", name: "Power Cable (MV)", destination: "Direct to Site", category: "Cables & Power", defaultUnit: "Set" },
  { id: "powercable-clamps", name: "Powercable Clamps", destination: "Tower Manufacturer", category: "Cables & Power", defaultUnit: "Set" },
  { id: "tower-bolts", name: "Tower Bolts", destination: "Direct to Site", category: "Fasteners & Hardware", defaultUnit: "Set" },
  { id: "service-lift", name: "Service Lift", destination: "Tower Manufacturer", category: "Access & Safety", defaultUnit: "Set" },
  { id: "ladder", name: "Ladder", destination: "Tower Manufacturer", category: "Access & Safety", defaultUnit: "Set" },
  { id: "interior-mechanical-internals", name: "Interior Mechanical Internals", destination: "Tower Manufacturer", category: "Platforms & Structures", defaultUnit: "Set" },
  { id: "network-cable", name: "Network Cable", destination: "Tower Manufacturer", category: "Electrical & Communications", defaultUnit: "Set" },
  { id: "small-parts", name: "Small Parts", destination: "Tower Manufacturer", category: "Hardware & Accessories", defaultUnit: "Kit" },
  { id: "tarpaulins", name: "Tarpaulins", destination: "Tower Manufacturer", category: "Protection & Transport", defaultUnit: "Set" },
  { id: "tower-door", name: "Tower Door", destination: "Tower Manufacturer", category: "Doors & Access", defaultUnit: "Set" },
  { id: "tower-lighting", name: "Tower Lighting", destination: "Tower Manufacturer", category: "Lighting & Safety", defaultUnit: "Set" },
  { id: "tower-aviation-light", name: "Tower Aviation Light", destination: "Tower Manufacturer", category: "Lighting & Safety", defaultUnit: "Set" },
  { id: "damper", name: "Damper", destination: "Direct to Site", category: "Dampers & Vibration", defaultUnit: "Set" },
  { id: "ventilation-system", name: "Ventilation System", destination: "Tower Manufacturer", category: "Ventilation & Cooling", defaultUnit: "Set" },
  { id: "converter-cooler", name: "Converter Cooler", destination: "Tower Manufacturer", category: "Ventilation & Cooling", defaultUnit: "Set" },
  { id: "fire-detection-system", name: "Fire Detection System", destination: "Tower Manufacturer", category: "Electrical & Communications", defaultUnit: "Set" },
] as const;

export const INTERNALS_CATEGORIES = [
  "Anchor Cage",
  "Supply Cable (LV)",
  "Power Cable (MV)",
  "Powercable Clamps",
  "Tower Bolts",
  "Service Lift",
  "Ladder",
  "Interior Mechanical Internals",
  "Network Cable",
  "Small Parts",
  "Tarpaulins",
  "Tower Door",
  "Tower Lighting",
  "Tower Aviation Light",
  "Damper",
  "Ventilation System",
  "Converter Cooler",
  "Fire Detection System",
] as const;

export type InternalsCategory = typeof INTERNALS_CATEGORIES[number];

export function getInternalsComponentDestination(componentOrCategoryName: string): InternalsLogisticsDestination {
  const comp = INTERNALS_COMPONENTS.find(
    (c) => c.name.toLowerCase() === componentOrCategoryName.toLowerCase()
  );
  if (comp) return comp.destination;
  const lower = componentOrCategoryName.toLowerCase();
  if (
    lower.includes("anchor") ||
    lower.includes("bolt") ||
    lower.includes("power cable (mv)") ||
    lower.includes("mv-cable") ||
    lower.includes("damper") ||
    lower.includes("site") ||
    lower.includes("parque")
  ) {
    return "Direct to Site";
  }
  return "Tower Manufacturer";
}

export interface Supplier {
  country?: string;
  region?: string;
  email?: string;
  incoterm?: string;
  status?: string;
  active?: boolean;
  categories?: string[];
  components?: any;
  activeContracts?: number;
  id: string;
  name: string;
  componentType?: string;
  contacts: SupplierContact[];
  notes: string;
}

export type Tower = {
  id: string;
  projectId: string;
  serialNumber: string;
  type: string;
  model?: string;
  platform?: string;
  height?: number;
  status: "planned" | "in_production" | "quality_check" | "ready" | "shipped";
  components: any[];
};

export function getProjectsForContract(contractId: string, projects: Project[]): Project[] {
  return projects.filter(p => p.contractAssignments?.some(a => a.contractId === contractId));
}

export function checkPlateCompatibility(project: Project, contract: Contract): boolean {
  if (!project.plateSpecs || !contract.plateConditions) return true;
  const { thickness, weight, length } = project.plateSpecs;
  const { minThickness, maxThickness, maxWeight, maxLength } = contract.plateConditions;
  return (
    (maxThickness === 0 || (thickness >= minThickness && thickness <= maxThickness)) &&
    (maxWeight === 0 || (weight / 1000) <= maxWeight) &&
    (maxLength === 0 || length <= maxLength)
  );
}

export function getEffectiveStatus(c: Contract): string {
  if (!c) return "draft";
  if (c.status === "draft" || c.status === "negotiating" || c.status === "inactive" || c.status === "expired") {
    return c.status;
  }
  if (c.targetVolumeT > 0 && c.consumedVolumeT >= c.targetVolumeT) {
    return "consumed";
  }
  if (c.validUntil) {
    let validDate: Date | null = null;
    if (c.validUntil.includes("/")) {
      const parts = c.validUntil.split("/");
      if (parts.length === 3) {
        if (parts[0].length === 4) {
          validDate = new Date(`${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`);
        } else {
          validDate = new Date(`${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`);
        }
      }
    } else if (c.validUntil.includes("-")) {
      validDate = new Date(c.validUntil);
    }
    if (validDate && !isNaN(validDate.getTime())) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (validDate < today) return "expired";
    }
  }
  return c.status || "active";
}

export function getCompatibleContracts(project: Project, contracts: Contract[]): Contract[] {
  return contracts.filter(c => {
    if (getEffectiveStatus(c) !== "active") return false;
    const manufacturerMatch = c.allowedManufacturers.some(
      am => am.manufacturerId === project.supplier1Name || am.manufacturerId === project.supplier2Name
    );
    if (!manufacturerMatch) return false;
    return checkPlateCompatibility(project, c);
  });
}

export function autoAssignProject(
  project: Project, 
  rules: AllocationRule[],
  contractCapacities?: Record<string, number>
): ProjectContractAssignment[] {
  return []; // Mock implementation
}

export interface PlateLandedCostBreakdown {
  basePrice: number;
  batchSurcharge: number;
  thicknessSurcharge: number;
  gradeSurcharge: number;
  towerModelSurcharge: number;
  appliedTowerModel?: string;
  freightCost: number;
  landedCostPerTon: number;
  currency: string;
  totalCost: number;
  plateTonnage: number;
  numTowers: number;
}

export function calculatePlateLandedCost(
  contract: Contract,
  project: Project,
  manufacturerId?: string
): PlateLandedCostBreakdown {
  const currency = contract.primaryCurrency || contract.currencies[0]?.currency || "EUR";
  const numTowers = project.numTowers || 1;
  const plateTonnage = project.steelRequiredT || (numTowers * 250);

  // Extract project models
  const projectModels: string[] = [];
  if (project.towerType) projectModels.push(project.towerType);
  if (project.towers && Array.isArray(project.towers)) {
    project.towers.forEach(t => {
      if (t.model && !projectModels.includes(t.model)) projectModels.push(t.model);
    });
  }

  // 0. Base Price Resolution (Asia: direct model pricing rules vs Europe: generic base price)
  let basePrice = 0;
  let appliedTowerModel: string | undefined = undefined;

  const towerModelCurrencies = (contract.currencies || []).filter(c => 
    c.type === "Tower Model" || c.type === "Model Price"
  );

  if (towerModelCurrencies.length > 0) {
    // Asian contract with combination rules: find rule matching project's tower model
    const matchedCur = towerModelCurrencies.find(c => {
      const target = (c.conditions || "").toLowerCase().replace(/^(modelo|model|torre)\s*[:\-]?\s*/i, "").trim();
      if (!target) return false;
      return projectModels.some(pm => {
        const pmLower = pm.toLowerCase();
        return pmLower.includes(target) || target.includes(pmLower);
      });
    });

    if (matchedCur) {
      basePrice = Number(matchedCur.basePrice) || 0;
      appliedTowerModel = matchedCur.conditions;
    } else {
      // Fallback to first configured model price or generic base price
      basePrice = Number(towerModelCurrencies[0]?.basePrice) || Number(contract.currencies[0]?.basePrice) || 0;
      appliedTowerModel = towerModelCurrencies[0]?.conditions;
    }
  } else {
    // European contract: traditional generic base price
    basePrice = Number(contract.currencies[0]?.basePrice) || 0;
  }

  // 1. Tower batch surcharge (1, 2, 3, 4, >4 towers)
  let batchSurcharge = 0;
  if (contract.towerBatchSurcharges) {
    if (numTowers === 1) batchSurcharge = Number(contract.towerBatchSurcharges.tower1) || 0;
    else if (numTowers === 2) batchSurcharge = Number(contract.towerBatchSurcharges.tower2) || 0;
    else if (numTowers === 3) batchSurcharge = Number(contract.towerBatchSurcharges.tower3) || 0;
    else if (numTowers === 4) batchSurcharge = Number(contract.towerBatchSurcharges.tower4) || 0;
    else batchSurcharge = Number(contract.towerBatchSurcharges.towerOver4) || 0;
  } else {
    // Fallback: check in contract.surcharges for type === "tower_batch"
    const batchSurcharges = (contract.surcharges || []).filter(s => s.type === "tower_batch");
    if (batchSurcharges.length > 0) {
      const match = batchSurcharges.find(s => {
        const desc = (s.description || "").toLowerCase();
        if (numTowers === 1 && desc.includes("1")) return true;
        if (numTowers === 2 && desc.includes("2")) return true;
        if (numTowers === 3 && desc.includes("3")) return true;
        if (numTowers === 4 && desc.includes("4")) return true;
        if (numTowers > 4 && (desc.includes(">") || desc.includes("more") || desc.includes("más") || desc.includes("mayor"))) return true;
        return false;
      });
      if (match) batchSurcharge = Number(match.amount) || 0;
    }
  }

  // 2. Technical thickness surcharge
  let thicknessSurcharge = 0;
  const thickness = project.plateSpecs?.thickness || 0;
  if (thickness > 0 && contract.surcharges) {
    const thickS = contract.surcharges.find(s => {
      const isThickType = s.type === "thickness" || (s.description && (s.description.toLowerCase().includes("thick") || s.description.toLowerCase().includes("espesor")));
      if (isThickType) {
        const numMatch = (s.description || "").match(/\d+/);
        if (numMatch) {
          const threshold = Number(numMatch[0]);
          return thickness >= threshold;
        }
        return true;
      }
      return false;
    });
    if (thickS) thicknessSurcharge = Number(thickS.amount) || 0;
  }

  // 3. Technical grade surcharge
  let gradeSurcharge = 0;
  const grade = project.plateSpecs?.grade || "";
  if (grade && contract.surcharges) {
    const gradeS = contract.surcharges.find(s => {
      const isGradeType = s.type === "quality_grade" || (s.description && (s.description.toLowerCase().includes("grade") || s.description.toLowerCase().includes("grado")));
      if (isGradeType && s.description) {
        return s.description.toUpperCase().includes(grade.toUpperCase());
      }
      return false;
    });
    if (gradeS) gradeSurcharge = Number(gradeS.amount) || 0;
  }

  // 4. Extra Tower Model Surcharges (from contract.surcharges if defined)
  let towerModelSurcharge = 0;
  if (contract.surcharges && contract.surcharges.length > 0) {
    const modelS = contract.surcharges.find(s => {
      const isModelType = s.type === "tower_model" || s.type === "model" || (s.description && (s.description.toLowerCase().includes("model") || s.description.toLowerCase().includes("modelo") || s.description.toLowerCase().includes("torre")));
      if (!isModelType && !s.model) return false;
      const targetModel = (s.model || s.description || "").toLowerCase();
      const cleanTarget = targetModel.replace(/^(modelo|model|torre)\s*[:\-]?\s*/i, "").trim();
      return projectModels.some(pm => {
        const pmLower = pm.toLowerCase();
        return pmLower.includes(cleanTarget) || cleanTarget.includes(pmLower);
      });
    });
    if (modelS) {
      towerModelSurcharge += Number(modelS.amount) || 0;
      if (!appliedTowerModel) appliedTowerModel = modelS.model || modelS.description;
    }
  }

  // 5. Logistics / freight cost
  let freightCost = 0;
  const targetMfrId = manufacturerId || project.supplier1Name || project.supplier2Name;
  const mfrMatch = contract.allowedManufacturers?.find(m => m.manufacturerId === targetMfrId) || contract.allowedManufacturers?.[0];
  if (mfrMatch?.freightCost) {
    freightCost = Number(mfrMatch.freightCost) || 0;
  }

  const landedCostPerTon = basePrice + batchSurcharge + thicknessSurcharge + gradeSurcharge + towerModelSurcharge + freightCost;
  const totalCost = landedCostPerTon * plateTonnage;

  return {
    basePrice,
    batchSurcharge,
    thicknessSurcharge,
    gradeSurcharge,
    towerModelSurcharge,
    appliedTowerModel,
    freightCost,
    landedCostPerTon,
    currency,
    totalCost,
    plateTonnage,
    numTowers
  };
}

// ============================================================
// INTERNALS LOGISTICS & CUSTOMS TYPES
// ============================================================
export type DeliveryDestinationType = "to_tower_manufacturer" | "direct_to_site";

export interface InternalsLogisticsTier {
  id: string;
  logisticsContractId: string;
  minQuantity: number;
  maxQuantity: number | null;
  costPerSet: number;
  currency: string;
  notes?: string | null;
}

export interface InternalsLogisticsContract {
  id: string;
  supplyContractId: string | null;
  supplyContractName?: string | null;
  supplierName: string;
  category?: string | null;
  logisticsProvider: string;
  incoterm: string;
  deliveryDestinationType: DeliveryDestinationType;
  destinationName: string;
  originCountry?: string | null;
  destinationCountry?: string | null;
  transitTimeWeeks?: number | null;
  currency: string;
  exchangeRate?: number | null;
  status: "active" | "draft" | "expired";
  notes?: string | null;
  tiers: InternalsLogisticsTier[];
  createdAt?: string;
  updatedAt?: string;
}

export interface InternalsTariff {
  id: string;
  originCountry: string;
  destinationRegion: string;
  tariffRate: number; // e.g. 0.037 (3.7%)
  antidumpingRate: number; // e.g. 0.12 (12%)
  customsFeesRate: number; // e.g. 0.015 (1.5%)
  componentCategory?: string | null;
  commodityCode?: string | null;
  notes?: string | null;
}

export interface InternalsPoolingGroup {
  id: string;
  componentCategory: string; // "LV-Cables", "MV-Cables", "Lifts", "Tower Bolts", "Service Platforms"
  supplierName: string;
  destinationType: DeliveryDestinationType;
  destinationName: string;
  projects: {
    projectId: string;
    projectName: string;
    country: string;
    towerModel: string;
    sets: number;
    standaloneTierLabel: string;
    standaloneCostPerSet: number;
    standaloneTotalCost: number;
  }[];
  totalSets: number;
  pooledTierLabel: string;
  pooledCostPerSet: number;
  pooledTotalCost: number;
  totalSavingsEur: number;
  savingsPercentage: number;
  directToSiteNotice?: string;
  anchorCageNordexAvailable?: boolean;
}

