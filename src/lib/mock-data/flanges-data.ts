// ============================================================
// REGIONS & COUNTRIES
// ============================================================
export const REGIONS: Record<string, string[]> = {
  Europe: ["DE", "ES", "FR", "DK", "SE", "PL", "IT", "PT", "UK", "NL", "BE", "CH", "AT", "FI", "NO", "IE", "GR", "CZ", "RO", "HU"],
  Turkey: ["TR"],
  Asia: ["CN", "IN", "KR", "JP", "VN", "TH", "MY", "ID", "PH", "TW", "SG"],
  LATAM: ["BR", "AR", "CL", "MX", "CO", "PE", "EC", "UY", "PY"],
  "United States": ["US", "USA"],
  Canada: ["CA"],
  MEA: ["ZA", "MA", "EG", "SA", "AE", "QA", "IL", "NG", "KE"],
};

export const COUNTRY_NAMES: Record<string, string> = {
  // Europe
  DE: "Germany", ES: "Spain", FR: "France", DK: "Denmark", SE: "Sweden",
  PL: "Poland", IT: "Italy", PT: "Portugal", UK: "United Kingdom", NL: "Netherlands",
  TR: "Turkey", BE: "Belgium", CH: "Switzerland", AT: "Austria", FI: "Finland", 
  NO: "Norway", IE: "Ireland", GR: "Greece", CZ: "Czech Republic", RO: "Romania", HU: "Hungary",
  // Asia
  CN: "China", IN: "India", KR: "South Korea", JP: "Japan", VN: "Vietnam",
  TH: "Thailand", MY: "Malaysia", ID: "Indonesia", PH: "Philippines", TW: "Taiwan", SG: "Singapore",
  // LATAM
  BR: "Brazil", AR: "Argentina", CL: "Chile", MX: "Mexico", CO: "Colombia",
  PE: "Peru", EC: "Ecuador", UY: "Uruguay", PY: "Paraguay",
  // North America
  US: "United States", USA: "United States", CA: "Canada",
  // MEA
  ZA: "South Africa", MA: "Morocco", EG: "Egypt", SA: "Saudi Arabia", 
  AE: "United Arab Emirates", QA: "Qatar", IL: "Israel", NG: "Nigeria", KE: "Kenya",
};

// ============================================================
// SUPPLIER DATABASE
// ============================================================
export const SUPPLIER_DB = [
];

// ============================================================
// TYPES
// ============================================================

export type CurrencyOption = {
  type?: string;
  currency: string;
  basePrice: number;
  minDiameter: number;
  maxDiameter: number;
  conditions: string; // e.g. "Precio fijo acordado para pedidos >500t"
};

export type MonthlyQuota = {
  month: string; // "2026-01"
  maxTonnage: number;
  consumed: number;
  regionScope?: string; // e.g. "Global" or "Europe"
};

export type ConsumptionRecord = {
  week: string; // "2026-W01"
  consumed: number;
};


export type Surcharge = {
  id: string;
  type: string;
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

export type Contract = {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  status: "active" | "expired" | "negotiating" | "draft";
  year: number; // contract year for filtering
  targetVolumeKg: number;
  consumedVolumeKg: number;
  targetVolumeSets?: number;
  consumedVolumeSets?: number;
  componentType?: string;
  // Multi-currency
  currencies: CurrencyOption[];
  primaryCurrency: string;
  validFrom: string;
  validUntil: string;
  productionTimeWeeks: number;
  orderCutOffDate?: string;
  paymentTerms?: string;
  incoterm?: string;
  surcharges: Surcharge[];
  // Manufacturers
  allowedManufacturers: { 
    manufacturerId: string; 
    incoterm?: string; 
    freightCost?: number; 
    moqT?: number; 
    transitTimeWeeks?: string; 
    routes?: LogisticsRoute[];
  }[];
  // Specifications
  flangeTypes: string[];
  // Monthly quotas
  monthlyQuotas: MonthlyQuota[];
  // Consumption history for forecast
  consumptionHistory: ConsumptionRecord[];
  // Negotiation history
  negotiations: NegotiationRecord[];
  // Additional notes/comments
  notes?: string;
};

export type TowerManufacturer = {
  id: string;
  name: string;
  country: string;
  region: string;
  fabricationTimeDays: number;
  capabilities: string; // brief description
};

export type FlangeSpecs = {
  maxDiameter: number;
  weight: number;
  grade: string;
};

export type ExworksEntry = {
  month: string; // "2026-01"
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
  prioritizedContractIds: string[]; // e.g. ["CTR-2026-001", "CTR-2026-002"]
};

export type SupplierTier = "Tier 1" | "Tier 2" | "Tier 3";

export interface LogisticsRoute {
  id: string;
  mode: "Sea" | "Road" | "Train" | "Air" | string;
  description: string;
  transitTimeWeeks: number | string;
}

export type  steelStatus = "covered" | "partial" | "risk";
export type  flangesStatus = "covered" | "partial" | "risk";
export type  doorFramesStatus = "covered" | "partial" | "risk";
export type  internalsStatus = "covered" | "partial" | "risk";

export type ProjectStatus = "draft" | "pre_release" | "pre_approved" | "approved" | "delivered" | "cao" | "sourcing_rejected";

export type Project = {
  id: string;
  name: string;
  customer: string;
  country: string;
  region: string;
  destination: string;
  towerType: string;
  numTowers: number;
  status: ProjectStatus;
  deliveryDate: string;
  // Multiple contracts
  contractAssignments: ProjectContractAssignment[];
  // Tower manufacturer
  supplier1Name?: string;
  supplier1Count?: number;
  supplier2Name?: string;
  supplier2Count?: number;
  steelRequiredT: number;
  flangesRequiredT: number;
  flangesRequiredSets?: number;
  doorFramesRequiredSets?: number;
  estimatedCostEur?: number;
  // Flange specs for validation
  flangeSpecs: FlangeSpecs;
  // Exworks schedule
  exworksSchedule: ExworksEntry[];
  // SPOT flag (no matching contracts)
  spotRequired: boolean;
  // Shortfall flag (matching contract found, but insufficient volume)
  volumeShortfall: boolean;
  shortfallTonnage: number;
  // Price returned by tower manufacturer (for FOREX validation)
  conversionPrice?: number;
  conversionCurrency?: string;
};

export type AlertSeverity = "CRITICAL" | "HIGH" | "INFO";

export type Notification = {
  id: string;
  type: string;
  severity: AlertSeverity;
  message: string;
  context: string[];
  isRead: boolean;
  timestamp: string;
  relatedContractId?: string;
  relatedProjectId?: string;
};

// ============================================================
// MOCK: TOWER MANUFACTURERS
// ============================================================
export const MOCK_MANUFACTURERS: TowerManufacturer[] = [
];

// ============================================================
// MOCK: CONTRACTS
// ============================================================
export const MOCK_CONTRACTS: Contract[] = [
];

// ============================================================
// MOCK: PROJECTS
// ============================================================
export const MOCK_PROJECTS: Project[] = [
];

// ============================================================
// MOCK: NOTIFICATIONS
// ============================================================
export const MOCK_NOTIFICATIONS: Notification[] = [
];

// ============================================================
// MOCK: MARKET DATA
// ============================================================
export const MOCK_MARKET_DATA = {
  indices: [
    { name: "MEPS", value: 850, previousValue: 815, date: "2026-05-27", trend: "up" as const, changePct: 4.3 },
    { name: "LME_HRC", value: 942.65, previousValue: 940.10, date: "2026-05-27", trend: "up" as const, changePct: 0.27 },
    { name: "Mysteel", value: 3850, previousValue: 3900, date: "2026-05-27", trend: "down" as const, changePct: -1.28 },
  ],
  forex: [
    { pair: "EUR/USD", rate: 1.10, previousRate: 1.12, date: "2026-05-27", trend: "down" as const, changePct: -1.78 },
    { pair: "EUR/CNY", rate: 7.62, previousRate: 7.55, date: "2026-05-27", trend: "up" as const, changePct: 0.92 },
  ],
};

// ============================================================
// HELPER: Get projects for a contract
// ============================================================
export function getProjectsForContract(contractId: string, projects: Project[]): Project[] {
  return projects.filter(p =>
    p.contractAssignments.some(a => a.contractId === contractId)
  );
}

// ============================================================
// HELPER: Check if project specs match contract conditions
// ============================================================
export function checkFlangeCompatibility(project: Project, contract: Contract): boolean {
  if (!project.flangeSpecs) return true;
  const { maxDiameter, grade } = project.flangeSpecs;
  
  const matchesDiameter = contract.currencies.length === 0 || contract.currencies.some(c => 
    maxDiameter >= c.minDiameter && maxDiameter <= c.maxDiameter
  );
  
  const matchesGrade = contract.flangeTypes.length === 0 || contract.flangeTypes.includes(grade);

  return matchesDiameter && matchesGrade;
}

// ============================================================
// HELPER: Get effective status of a contract
// ============================================================
export function getEffectiveStatus(c: Contract): string {
  if (c.status === "Eliminado") return "Eliminado";
  if (c.consumedVolumeKg >= c.targetVolumeKg) return "consumed";
  const today = new Date().toISOString().split('T')[0];
  if (c.validUntil < today) return "expired";
  return c.status;
}

// ============================================================
// HELPER: Get compatible contracts for a project
// ============================================================
export function getCompatibleContracts(project: Project, contracts: Contract[]): Contract[] {
  return contracts.filter(c => {
    if (getEffectiveStatus(c) !== "active") return false;
    // Check manufacturer
    const manufacturerMatch = c.allowedManufacturers.some(
      am => am.manufacturerId === project.supplier1Name || am.manufacturerId === project.supplier2Name
    );
    if (!manufacturerMatch) return false;
    // Check flange conditions
    return checkFlangeCompatibility(project, c);
  });
}

// ============================================================
// STATUS LABELS
// ============================================================
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  cao: "CAO",
  pre_release: "Pre-Release",
  pre_approved: "Pre-Aprobado",
  approved: "Aprobado",
  sourcing_rejected: "Sourcing Rechazado",
  delivered: "Entregado",
};

export const PROJECT_STATUS_COLORS: Record<ProjectStatus, string> = {
  cao: "bg-info/10 text-info border-info/30",
  pre_release: "bg-warning/10 text-warning border-warning/30",
  pre_approved: "bg-primary/10 text-primary border-primary/30",
  approved: "bg-success/10 text-success border-success/30",
  sourcing_rejected: "bg-danger/10 text-danger border-danger/30",
  delivered: "bg-muted text-muted-foreground border-border",
};
// ============================================================
// ALLOCATION RULES (Priorities)
// ============================================================
export const MOCK_ALLOCATION_RULES: AllocationRule[] = [
];

export function autoAssignProject(
  project: Project, 
  rules: AllocationRule[] = MOCK_ALLOCATION_RULES,
  contractCapacities?: Record<string, number>
): ProjectContractAssignment[] {
  const newAssignments: ProjectContractAssignment[] = [];
  let remainingTonnage = project.flangesRequiredT;

  const rule = rules.find(r => r.towerManufacturerId === project.towerManufacturerId);
  
  if (rule) {
    for (const contractId of rule.prioritizedContractIds) {
      if (remainingTonnage <= 0) break;

      const contract = MOCK_CONTRACTS.find(c => c.id === contractId);
      if (!contract || getEffectiveStatus(contract) !== "active") continue;
      if (!checkFlangeCompatibility(project, contract)) continue;

      // Use provided capacities or fallback to a default mock capacity
      const capacity = contractCapacities ? (contractCapacities[contractId] || 0) : 8000;
      if (capacity <= 0) continue;
      
      const assigned = Math.min(remainingTonnage, capacity);
      newAssignments.push({ contractId, tonnageAssigned: assigned });
      remainingTonnage -= assigned;
      
      if (contractCapacities) {
        contractCapacities[contractId] -= assigned;
      }
    }
  }

  // Fallback: If no rule or rule didn't cover all tonnage, find any compatible active contract
  if (remainingTonnage > 0) {
    const compatibleContracts = MOCK_CONTRACTS.filter(c => 
      getEffectiveStatus(c) === "active" &&
      c.allowedManufacturers.some(m => m.manufacturerId === project.towerManufacturerId) &&
      checkFlangeCompatibility(project, c) &&
      (!contractCapacities || (contractCapacities[c.id] || 0) > 0)
    );

    for (const c of compatibleContracts) {
      if (remainingTonnage <= 0) break;
      const capacity = contractCapacities ? (contractCapacities[c.id] || 0) : 8000;
      const assigned = Math.min(remainingTonnage, capacity);
      
      // Check if already assigned to this contract from a rule, to merge
      const existing = newAssignments.find(a => a.contractId === c.id);
      if (existing) {
        existing.tonnageAssigned += assigned;
      } else {
        newAssignments.push({ contractId: c.id, tonnageAssigned: assigned });
      }
      
      remainingTonnage -= assigned;
      if (contractCapacities) {
        contractCapacities[c.id] -= assigned;
      }
    }
  }

  return newAssignments;
}

// ============================================================
// SIMULATION ENGINE (Runs on load to populate forecasts)
// ============================================================
export function getMasterScheduleTotalDemand(projects: Project[]): { month: string, demand: number }[] {
  const demandByMonth = new Map<string, number>();
  
  // Need to loop over the passed projects array
  const sortedProjects = [...projects].sort((a, b) => new Date(a.deliveryDate).getTime() - new Date(b.deliveryDate).getTime());

  sortedProjects.forEach(p => {
    // Only re-allocate projects that are active
    if (p.status === "delivered" || p.status === "sourcing_rejected") return;
  });
}

export function simulateGlobalAllocation() {
  // Disabling simulateGlobalAllocation because MOCK_PROJECTS is removed
}

// simulateGlobalAllocation();
