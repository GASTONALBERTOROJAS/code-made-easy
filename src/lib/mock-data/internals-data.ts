export type TowerComponent = { name: string; category: string; qty: number };

export type Tower = {
  id: string;
  model: string;
  platform: string;
  height: string;
  components: TowerComponent[];
};

export const towersCatalog: Tower[] = [
  {
    id: "T001", model: "T001", platform: "Delta3000", height: "105m",
    components: [
      { name: "Service lift 500kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 4 },
      { name: "LED lighting set", category: "Lighting", qty: 8 },
      { name: "Cable tray section", category: "Electrical", qty: 24 },
      { name: "Bolting M36 set", category: "Bolting", qty: 320 },
    ],
  },
  {
    id: "T014", model: "T014", platform: "Delta3000", height: "120m",
    components: [
      { name: "Service lift 500kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 5 },
      { name: "LED lighting set", category: "Lighting", qty: 10 },
      { name: "Cable tray section", category: "Electrical", qty: 28 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
    ],
  },
  {
    id: "T021", model: "T021", platform: "Delta4000", height: "138m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 6 },
      { name: "Platforms", category: "Access & Safety", qty: 6 },
      { name: "LED lighting set", category: "Lighting", qty: 12 },
      { name: "Cable tray section", category: "Electrical", qty: 32 },
      { name: "Bolting M48 set", category: "Bolting", qty: 280 },
    ],
  },
  {
    id: "T032", model: "T032", platform: "Delta4000", height: "145m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 7 },
      { name: "Platforms", category: "Access & Safety", qty: 7 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
      { name: "MV transformer", category: "Electrical", qty: 1 },
      { name: "Bolting M48 set", category: "Bolting", qty: 340 },
    ],
  },
  {
    id: "T044", model: "T044", platform: "Delta5X", height: "165m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 2 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 8 },
      { name: "Platforms", category: "Access & Safety", qty: 9 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
      { name: "MV transformer", category: "Electrical", qty: 1 },
      { name: "Emergency lighting", category: "Lighting", qty: 6 },
      { name: "Bolting M48 set", category: "Bolting", qty: 410 },
    ],
  },
  {
    id: "T-YEKA-3", model: "Tower N163/6.X IECS TS113-00 TiN 50HZ CCV", platform: "Delta4000", height: "113m",
    components: [
      { name: "Elevador Principal (Service Lift)", category: "Lifting", qty: 1, unit: "set" },
      { name: "Kit de Escaleras de Aluminio", category: "Access & Safety", qty: 5, unit: "kit" },
      { name: "Plataformas de Descanso", category: "Access & Safety", qty: 5, unit: "set" },
      { name: "Set de Luces LED 40W", category: "Lighting", qty: 12, unit: "pack" },
      { name: "Bandejas Portacables 2m", category: "Electrical", qty: 30, unit: "pcs" },
      { name: "Set de Tornilleria Interna", category: "Bolting", qty: 1, unit: "set" },
    ],
  },
];


// ============================================================
// REGIONS & COUNTRIES
// ============================================================
export const REGIONS: Record<string, string[]> = {
  Europe: ["DE", "ES", "FR", "DK", "SE", "PL", "IT", "PT", "UK", "NL", "BE", "CH", "AT", "FI", "NO", "IE", "GR", "CZ", "RO", "HU"],
  Turkey: ["TR"],
  Asia: ["CN", "IN", "KR", "JP", "VN", "TH", "MY", "ID", "PH", "TW", "SG"],
  LATAM: ["BR", "AR", "CL", "MX", "CO", "PE", "EC", "UY", "PY"],
  US: ["US"],
  Canada: ["CA"],
  MEA: ["ZA", "MA", "EG", "SA", "AE", "QA", "IL", "NG", "KE"],
};

export const COUNTRY_NAMES: Record<string, string> = {
  DE: "Germany", ES: "Spain", FR: "France", DK: "Denmark", SE: "Sweden",
  PL: "Poland", IT: "Italy", PT: "Portugal", UK: "United Kingdom", NL: "Netherlands",
  TR: "Turkey", BE: "Belgium", CH: "Switzerland", AT: "Austria", FI: "Finland", 
  NO: "Norway", IE: "Ireland", GR: "Greece", CZ: "Czech Republic", RO: "Romania", HU: "Hungary",
  CN: "China", IN: "India", KR: "South Korea", JP: "Japan", VN: "Vietnam",
  TH: "Thailand", MY: "Malaysia", ID: "Indonesia", PH: "Philippines", TW: "Taiwan", SG: "Singapore",
  BR: "Brazil", AR: "Argentina", CL: "Chile", MX: "Mexico", CO: "Colombia",
  PE: "Peru", EC: "Ecuador", UY: "Uruguay", PY: "Paraguay",
  US: "United States", CA: "Canada",
  ZA: "South Africa", MA: "Morocco", EG: "Egypt", SA: "Saudi Arabia", 
  AE: "United Arab Emirates", QA: "Qatar", IL: "Israel", NG: "Nigeria", KE: "Kenya",
};

// ============================================================
// TYPES
// ============================================================
export type AllocationRule = {
  id: string;
  towerManufacturerId: string;
  contractId: string;
  priority: number;
};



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
  allowedManufacturers: { manufacturerId: string; incoterm?: string; freightCost?: number; moqT?: number; transitTimeWeeks?: number; }[];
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
  allocations: { contractId: string; percentage: number }[];
};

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
  internalsRequiredT: number;
  internalsRequiredSets?: number;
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
// export const MOCK_PROJECTS: Project[] = [
// ];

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
  let remainingTonnage = project.internalsRequiredT;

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
