// ============================================================
// REGIONS & COUNTRIES
// ============================================================
export const REGIONS: Record<string, string[]> = {
  Europe: ["DE", "ES", "FR", "DK", "SE", "PL", "IT", "PT", "UK", "NL", "TR", "BE", "CH", "AT", "FI", "NO", "IE", "GR", "CZ", "RO", "HU"],
  Asia: ["CN", "IN", "KR", "JP", "VN", "TH", "MY", "ID", "PH", "TW", "SG"],
  LATAM: ["BR", "AR", "CL", "MX", "CO", "PE", "EC", "UY", "PY"],
  "North America": ["US", "CA"],
  MEA: ["ZA", "MA", "EG", "SA", "AE", "QA", "IL", "NG", "KE"],
};

export const COUNTRY_NAMES: Record<string, string> = {
  // Europe
  DE: "Alemania", ES: "España", FR: "Francia", DK: "Dinamarca", SE: "Suecia",
  PL: "Polonia", IT: "Italia", PT: "Portugal", UK: "Reino Unido", NL: "Países Bajos",
  TR: "Turquía", BE: "Bélgica", CH: "Suiza", AT: "Austria", FI: "Finlandia", 
  NO: "Noruega", IE: "Irlanda", GR: "Grecia", CZ: "República Checa", RO: "Rumania", HU: "Hungría",
  // Asia
  CN: "China", IN: "India", KR: "Corea del Sur", JP: "Japón", VN: "Vietnam",
  TH: "Tailandia", MY: "Malasia", ID: "Indonesia", PH: "Filipinas", TW: "Taiwán", SG: "Singapur",
  // LATAM
  BR: "Brasil", AR: "Argentina", CL: "Chile", MX: "México", CO: "Colombia",
  PE: "Perú", EC: "Ecuador", UY: "Uruguay", PY: "Paraguay",
  // North America
  US: "Estados Unidos", CA: "Canadá",
  // MEA
  ZA: "Sudáfrica", MA: "Marruecos", EG: "Egipto", SA: "Arabia Saudita", 
  AE: "Emiratos Árabes", QA: "Qatar", IL: "Israel", NG: "Nigeria", KE: "Kenia",
};

// ============================================================
// SUPPLIER DATABASE
// ============================================================
export const SUPPLIER_DB = [
  { id: "S-001", name: "Ilsenburger Grobblech", country: "DE" },
  { id: "S-002", name: "ArcelorMittal", country: "ES" },
  { id: "S-003", name: "NLMK Clabecq", country: "BE" },
  { id: "S-004", name: "SSAB", country: "SE" },
  { id: "S-005", name: "Dillinger Hütte", country: "DE" },
  { id: "S-006", name: "Baosteel", country: "CN" },
  { id: "S-007", name: "Shagang", country: "CN" },
  { id: "S-008", name: "Dongkuk Steel", country: "KR" },
  { id: "S-009", name: "Usiminas", country: "BR" },
];

// ============================================================
// TYPES
// ============================================================

export type CurrencyOption = {
  type?: string;
  currency: string;
  basePrice: number;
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

export type PlateConditions = {
  minThickness: number; // mm
  maxThickness: number; // mm
  maxWidth: number;     // mm
  maxLength: number;    // mm
  maxWeight: number;    // t per plate
  steelGrades: string[];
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
  supplierName: string;
  supplierCountry: string;
  status: "active" | "expired" | "negotiating" | "draft";
  year: number; // contract year for filtering
  targetVolumeT: number;
  consumedVolumeT: number;
  // Multi-currency
  currencies: CurrencyOption[];
  primaryCurrency: string;
  validFrom: string;
  validUntil: string;
  leadTimeDays: number;
  surcharges: Surcharge[];
  // Regions
  allowedRegions: { region: string; countries: string[] }[];
  // Plate conditions
  plateConditions: PlateConditions;
  // Monthly quotas (only for Europe deliveries)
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

export type PlateSpecs = {
  thickness: number;
  weight: number;
  length: number;
};

export type ExworksEntry = {
  month: string; // "2026-01"
  tonnage: number;
};

export type ProjectContractAssignment = {
  contractId: string;
  tonnageAssigned: number;
};

export type ProjectStatus = "cao" | "pre_release" | "pre_approved" | "approved" | "sourcing_rejected" | "delivered";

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
  towerManufacturerId: string;
  steelRequiredT: number;
  estimatedCostEur?: number;
  // Plate specs for validation
  plateSpecs: PlateSpecs;
  // Exworks schedule
  exworksSchedule: ExworksEntry[];
  // SPOT flag
  spotRequired: boolean;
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
  { id: "TM-01", name: "Windar Renovables", country: "ES", region: "Europe", fabricationTimeDays: 35, capabilities: "Torres onshore hasta 170m, acero S355/S460" },
  { id: "TM-02", name: "GRI Renewable Industries", country: "ES", region: "Europe", fabricationTimeDays: 30, capabilities: "Torres onshore/offshore, multi-sección" },
  { id: "TM-03", name: "CS Wind", country: "KR", region: "Asia", fabricationTimeDays: 40, capabilities: "Torres offshore gran formato, hasta 15m diámetro" },
  { id: "TM-04", name: "Titan Wind Energy", country: "CN", region: "Asia", fabricationTimeDays: 25, capabilities: "Torres onshore estándar, alta capacidad" },
  { id: "TM-05", name: "Marmen Energy", country: "CA", region: "North America", fabricationTimeDays: 38, capabilities: "Torres onshore Norteamérica, acero doméstico" },
];

// ============================================================
// MOCK: CONTRACTS
// ============================================================
export const MOCK_CONTRACTS: Contract[] = [
  {
    id: "CTR-2025-001",
    supplierName: "Ilsenburger Grobblech",
    supplierCountry: "DE",
    status: "active",
    year: 2025,
    targetVolumeT: 80000,
    consumedVolumeT: 42000,
    currencies: [
      { currency: "EUR", basePrice: 50, conditions: "Precio base para pedidos estándar" },
      { currency: "USD", basePrice: 55, conditions: "Conversión fija al tipo 1.10 EUR/USD" },
    ],
    primaryCurrency: "EUR",
    validFrom: "2025-01-01",
    validUntil: "2026-12-31",
    leadTimeDays: 20,
    surcharges: [
      { id: "S1", type: "thickness", isIndexed: false, amount: 18, description: "Espesor > 40mm" },
      { id: "S2", type: "testing", isIndexed: false, amount: 25, description: "Z-Testing Required" },
      { id: "S3", type: "metal", isIndexed: true, formula: "index * 0.85", indexSource: "MEPS", description: "Base Metal Surcharge" },
    ],
    allowedRegions: [
      { region: "Europe", countries: ["DE", "ES", "FR", "DK", "SE", "PL"] },
    ],
    plateConditions: { minThickness: 8, maxThickness: 80, maxWidth: 3500, maxLength: 16000, maxWeight: 28, steelGrades: ["S355M", "S355ML", "S420M"] },
    monthlyQuotas: [
      { month: "Ene 2026", maxTonnage: 4000, consumed: 3800 },
      { month: "Feb 2026", maxTonnage: 4000, consumed: 3800 },
      { month: "Mar 2026", maxTonnage: 4000, consumed: 3600 },
      { month: "Abr 2026", maxTonnage: 4000, consumed: 3000 },
      { month: "May 2026", maxTonnage: 4000, consumed: 3000 },
      { month: "Jun 2026", maxTonnage: 4000, consumed: 2500 },
      { month: "Jul 2026", maxTonnage: 4000, consumed: 2100 },
      { month: "Ago 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Sep 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Oct 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Nov 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Dic 2026", maxTonnage: 4000, consumed: 0 },
    ],
    consumptionHistory: [
      { week: "2026-W01", consumed: 1800 }, { week: "2026-W02", consumed: 2100 },
      { week: "2026-W03", consumed: 1950 }, { week: "2026-W04", consumed: 2300 },
      { week: "2026-W05", consumed: 1700 }, { week: "2026-W06", consumed: 2050 },
      { week: "2026-W07", consumed: 1850 }, { week: "2026-W08", consumed: 2200 },
      { week: "2026-W09", consumed: 1600 }, { week: "2026-W10", consumed: 1900 },
      { week: "2026-W11", consumed: 2050 }, { week: "2026-W12", consumed: 1800 },
      { week: "2026-W13", consumed: 2100 }, { week: "2026-W14", consumed: 1750 },
      { week: "2026-W15", consumed: 2000 }, { week: "2026-W16", consumed: 1650 },
      { week: "2026-W17", consumed: 1900 }, { week: "2026-W18", consumed: 2150 },
      { week: "2026-W19", consumed: 1800 }, { week: "2026-W20", consumed: 2050 },
    ],
    negotiations: [
      { id: "N1", date: "2024-10-15", description: "Negociación inicial: volumen 80.000t, precio base 50€/t", year: 2024, outcome: "approved" },
      { id: "N2", date: "2025-03-20", description: "Revisión de surcharges: se acuerda fórmula indexada MEPS*0.85", year: 2025, outcome: "approved" },
      { id: "N3", date: "2025-09-10", description: "Ampliación de regiones: se agrega Polonia al contrato", year: 2025, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2025-002",
    supplierName: "Dillinger Hütte",
    supplierCountry: "DE",
    status: "active",
    year: 2025,
    targetVolumeT: 50000,
    consumedVolumeT: 48200,
    currencies: [
      { currency: "EUR", basePrice: 55, conditions: "Precio premium por calidad superior" },
    ],
    primaryCurrency: "EUR",
    validFrom: "2025-06-01",
    validUntil: "2026-06-30",
    leadTimeDays: 25,
    surcharges: [
      { id: "S4", type: "metal", isIndexed: true, formula: "index * 0.82", indexSource: "MEPS", description: "Base Metal Surcharge" },
    ],
    allowedRegions: [
      { region: "Europe", countries: ["DE", "FR", "DK", "SE", "NL"] },
    ],
    plateConditions: { minThickness: 10, maxThickness: 100, maxWidth: 4000, maxLength: 18000, maxWeight: 32, steelGrades: ["S355M", "S420M", "S460M"] },
    monthlyQuotas: [
      { month: "Ene 2026", maxTonnage: 4000, consumed: 3900 },
      { month: "Feb 2026", maxTonnage: 4000, consumed: 3900 },
      { month: "Mar 2026", maxTonnage: 4000, consumed: 3600 },
      { month: "Abr 2026", maxTonnage: 4000, consumed: 3600 },
      { month: "May 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Jun 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Jul 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Ago 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Sep 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Oct 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Nov 2026", maxTonnage: 4000, consumed: 0 },
      { month: "Dic 2026", maxTonnage: 4000, consumed: 0 },
    ],
    consumptionHistory: [
      { week: "2026-W01", consumed: 1500 }, { week: "2026-W02", consumed: 1800 },
      { week: "2026-W03", consumed: 1650 }, { week: "2026-W04", consumed: 1900 },
      { week: "2026-W05", consumed: 1400 }, { week: "2026-W06", consumed: 1700 },
      { week: "2026-W07", consumed: 1550 }, { week: "2026-W08", consumed: 1850 },
      { week: "2026-W09", consumed: 1300 }, { week: "2026-W10", consumed: 1600 },
      { week: "2026-W11", consumed: 1750 }, { week: "2026-W12", consumed: 1500 },
      { week: "2026-W13", consumed: 1800 }, { week: "2026-W14", consumed: 1450 },
      { week: "2026-W15", consumed: 1650 }, { week: "2026-W16", consumed: 1350 },
      { week: "2026-W17", consumed: 1550 }, { week: "2026-W18", consumed: 1750 },
      { week: "2026-W19", consumed: 1500 }, { week: "2026-W20", consumed: 1700 },
    ],
    negotiations: [
      { id: "N4", date: "2025-04-01", description: "Contrato premium Dillinger, 50.000t con specs avanzadas", year: 2025, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2026-003",
    supplierName: "Shanghai Baoshan Steel",
    supplierCountry: "CN",
    status: "active",
    year: 2026,
    targetVolumeT: 120000,
    consumedVolumeT: 35000,
    currencies: [
      { currency: "USD", basePrice: 45, conditions: "Precio FOB Shanghai" },
      { currency: "EUR", basePrice: 49.5, conditions: "Conversión garantizada al 1.10" },
      { currency: "CNY", basePrice: 330, conditions: "Precio local directo" },
    ],
    primaryCurrency: "USD",
    validFrom: "2026-01-01",
    validUntil: "2027-12-31",
    leadTimeDays: 45,
    surcharges: [
      { id: "S5", type: "metal", isIndexed: true, formula: "index * 0.90", indexSource: "Mysteel", description: "Asia Metal Surcharge" },
    ],
    allowedRegions: [
      { region: "Asia", countries: ["CN", "IN", "KR", "VN"] },
      { region: "MEA", countries: ["ZA", "MA", "EG"] },
    ],
    plateConditions: { minThickness: 6, maxThickness: 70, maxWidth: 3200, maxLength: 14000, maxWeight: 25, steelGrades: ["S355M"] },
    monthlyQuotas: [],
    consumptionHistory: [
      { week: "2026-W01", consumed: 2500 }, { week: "2026-W02", consumed: 2800 },
      { week: "2026-W03", consumed: 2650 }, { week: "2026-W04", consumed: 3000 },
      { week: "2026-W05", consumed: 2400 }, { week: "2026-W06", consumed: 2700 },
      { week: "2026-W07", consumed: 2550 }, { week: "2026-W08", consumed: 2900 },
      { week: "2026-W09", consumed: 2300 }, { week: "2026-W10", consumed: 2600 },
    ],
    negotiations: [
      { id: "N5", date: "2025-11-01", description: "Nuevo contrato Asia 2026-2027, volumen 120.000t", year: 2025, outcome: "approved" },
      { id: "N6", date: "2026-02-15", description: "Se agrega CNY como moneda directa", year: 2026, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2026-004",
    supplierName: "POSCO",
    supplierCountry: "KR",
    status: "active",
    year: 2026,
    targetVolumeT: 60000,
    consumedVolumeT: 12000,
    currencies: [
      { currency: "USD", basePrice: 48, conditions: "FOB Pohang" },
      { currency: "EUR", basePrice: 52.8, conditions: "Conversión fija" },
    ],
    primaryCurrency: "USD",
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    leadTimeDays: 35,
    surcharges: [
      { id: "S6", type: "metal", isIndexed: true, formula: "index * 0.88", indexSource: "Mysteel", description: "Asia Metal Surcharge" },
      { id: "S7", type: "quality", isIndexed: false, amount: 12, description: "Premium Grade S460" },
    ],
    allowedRegions: [
      { region: "Asia", countries: ["KR", "JP", "VN"] },
      { region: "North America", countries: ["US", "CA"] },
    ],
    plateConditions: { minThickness: 10, maxThickness: 90, maxWidth: 3800, maxLength: 16000, maxWeight: 30, steelGrades: ["S355M", "S460M"] },
    monthlyQuotas: [],
    consumptionHistory: [
      { week: "2026-W01", consumed: 800 }, { week: "2026-W02", consumed: 1100 },
      { week: "2026-W03", consumed: 950 }, { week: "2026-W04", consumed: 1200 },
      { week: "2026-W05", consumed: 700 }, { week: "2026-W06", consumed: 1050 },
      { week: "2026-W07", consumed: 850 }, { week: "2026-W08", consumed: 1100 },
      { week: "2026-W09", consumed: 750 }, { week: "2026-W10", consumed: 900 },
    ],
    negotiations: [
      { id: "N7", date: "2025-12-01", description: "Contrato POSCO 2026, 60.000t con grade premium", year: 2025, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2026-005",
    supplierName: "ArcelorMittal Gijón",
    supplierCountry: "ES",
    status: "active",
    year: 2026,
    targetVolumeT: 45000,
    consumedVolumeT: 8500,
    currencies: [
      { currency: "EUR", basePrice: 52, conditions: "Precio EXW Gijón" },
    ],
    primaryCurrency: "EUR",
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    leadTimeDays: 18,
    surcharges: [
      { id: "S8", type: "metal", isIndexed: true, formula: "index * 0.80", indexSource: "MEPS", description: "Alloy Surcharge" },
      { id: "S9", type: "thickness", isIndexed: false, amount: 15, description: "Espesor > 50mm" },
    ],
    allowedRegions: [
      { region: "Europe", countries: ["ES", "PT", "FR", "IT"] },
      { region: "LATAM", countries: ["BR", "AR", "CL", "MX"] },
    ],
    plateConditions: { minThickness: 8, maxThickness: 75, maxWidth: 3600, maxLength: 15000, maxWeight: 26, steelGrades: ["S355M", "S355ML"] },
    monthlyQuotas: [
      { month: "2026-01", maxTonnage: 2000, consumed: 1400, regionScope: "Europe" },
      { month: "2026-02", maxTonnage: 2000, consumed: 1400, regionScope: "Europe" },
      { month: "2026-03", maxTonnage: 2000, consumed: 1400, regionScope: "Europe" },
      { month: "2026-04", maxTonnage: 2000, consumed: 1500, regionScope: "Europe" },
      { month: "2026-05", maxTonnage: 2000, consumed: 1400, regionScope: "Europe" },
      { month: "2026-06", maxTonnage: 2000, consumed: 1400, regionScope: "Europe" },
      { month: "2026-07", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
      { month: "2026-08", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
      { month: "2026-09", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
      { month: "2026-10", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
      { month: "2026-11", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
      { month: "2026-12", maxTonnage: 2000, consumed: 0, regionScope: "Europe" },
    ],
    consumptionHistory: [
      { week: "2026-W01", consumed: 600 }, { week: "2026-W02", consumed: 750 },
      { week: "2026-W03", consumed: 680 }, { week: "2026-W04", consumed: 820 },
      { week: "2026-W05", consumed: 550 }, { week: "2026-W06", consumed: 700 },
      { week: "2026-W07", consumed: 650 }, { week: "2026-W08", consumed: 780 },
      { week: "2026-W09", consumed: 520 }, { week: "2026-W10", consumed: 670 },
    ],
    negotiations: [
      { id: "N8", date: "2025-10-20", description: "Contrato ArcelorMittal Gijón 2026, foco Iberia + LATAM", year: 2025, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2026-006",
    supplierName: "Salzgitter Flachstahl",
    supplierCountry: "DE",
    status: "negotiating",
    year: 2026,
    targetVolumeT: 70000,
    consumedVolumeT: 0,
    currencies: [
      { currency: "EUR", basePrice: 53, conditions: "Precio indicativo, pendiente de cierre" },
    ],
    primaryCurrency: "EUR",
    validFrom: "2026-07-01",
    validUntil: "2027-06-30",
    leadTimeDays: 22,
    surcharges: [],
    allowedRegions: [
      { region: "Europe", countries: ["DE", "DK", "SE", "PL", "NL"] },
    ],
    plateConditions: { minThickness: 10, maxThickness: 85, maxWidth: 3700, maxLength: 16500, maxWeight: 29, steelGrades: ["S355M", "S420M"] },
    monthlyQuotas: [],
    consumptionHistory: [],
    negotiations: [
      { id: "N9", date: "2026-04-01", description: "Inicio negociación Salzgitter 2026-2027", year: 2026, outcome: "pending" },
      { id: "N10", date: "2026-05-15", description: "Segunda ronda: precio indicativo 53€/t", year: 2026, outcome: "pending" },
    ],
  },
  {
    id: "CTR-2024-007",
    supplierName: "Voestalpine",
    supplierCountry: "DE",
    status: "expired",
    year: 2024,
    targetVolumeT: 40000,
    consumedVolumeT: 38500,
    currencies: [
      { currency: "EUR", basePrice: 48, conditions: "Contrato finalizado" },
    ],
    primaryCurrency: "EUR",
    validFrom: "2024-01-01",
    validUntil: "2024-12-31",
    leadTimeDays: 22,
    surcharges: [
      { id: "S10", type: "metal", isIndexed: true, formula: "index * 0.83", indexSource: "MEPS", description: "Base Metal Surcharge" },
    ],
    allowedRegions: [
      { region: "Europe", countries: ["DE", "DK", "SE"] },
    ],
    plateConditions: { minThickness: 10, maxThickness: 70, maxWeight: 25000, maxLength: 14000 },
    monthlyQuotas: [],
    consumptionHistory: [],
    negotiations: [
      { id: "N11", date: "2023-11-10", description: "Contrato Voestalpine 2024, 40.000t", year: 2023, outcome: "approved" },
    ],
  },
  {
    id: "CTR-2026-008",
    supplierName: "Nucor Steel",
    supplierCountry: "US",
    status: "active",
    year: 2026,
    targetVolumeT: 30000,
    consumedVolumeT: 5200,
    currencies: [
      { currency: "USD", basePrice: 58, conditions: "Precio EXW US doméstico" },
    ],
    primaryCurrency: "USD",
    validFrom: "2026-01-01",
    validUntil: "2026-12-31",
    leadTimeDays: 15,
    surcharges: [
      { id: "S11", type: "domestic", isIndexed: false, amount: 30, description: "US Domestic Premium" },
    ],
    allowedRegions: [
      { region: "North America", countries: ["US", "CA"] },
    ],
    plateConditions: { minThickness: 12, maxThickness: 65, maxWeight: 24000, maxLength: 13000 },
    monthlyQuotas: [],
    consumptionHistory: [
      { week: "2026-W01", consumed: 400 }, { week: "2026-W02", consumed: 550 },
      { week: "2026-W03", consumed: 480 }, { week: "2026-W04", consumed: 600 },
      { week: "2026-W05", consumed: 380 }, { week: "2026-W06", consumed: 520 },
      { week: "2026-W07", consumed: 450 }, { week: "2026-W08", consumed: 580 },
      { week: "2026-W09", consumed: 350 }, { week: "2026-W10", consumed: 490 },
    ],
    negotiations: [
      { id: "N12", date: "2025-11-15", description: "Contrato Nucor 2026 para mercado NA", year: 2025, outcome: "approved" },
    ],
  },
];

// ============================================================
// MOCK: PROJECTS
// ============================================================
export const MOCK_PROJECTS: Project[] = [
  {
    id: "PRJ-2026-001", name: "Aragón Wind Cluster", customer: "Iberdrola",
    country: "ES", region: "Europe", destination: "ES",
    towerType: "TS138-00", numTowers: 24, status: "approved",
    deliveryDate: "2026-09-15",
    contractAssignments: [{ contractId: "CTR-2025-001", tonnageAssigned: 3200 }, { contractId: "CTR-2026-005", tonnageAssigned: 1800 }],
    towerManufacturerId: "TM-01", steelRequiredT: 5000,
    estimatedCostEur: 425000,
    plateSpecs: { thickness: 45, weight: 22000, length: 14000 },
    exworksSchedule: [
      { month: "2026-06", tonnage: 1200 }, { month: "2026-07", tonnage: 1500 },
      { month: "2026-08", tonnage: 1300 }, { month: "2026-09", tonnage: 1000 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-002", name: "North Sea Offshore IV", customer: "Ørsted",
    country: "DK", region: "Europe", destination: "DK",
    towerType: "TS165-02", numTowers: 42, status: "pre_approved",
    deliveryDate: "2027-03-01",
    contractAssignments: [{ contractId: "CTR-2025-001", tonnageAssigned: 12000 }],
    towerManufacturerId: "TM-02", steelRequiredT: 18000,
    estimatedCostEur: 1620000,
    plateSpecs: { thickness: 60, weight: 28000, length: 16000 },
    exworksSchedule: [
      { month: "2026-09", tonnage: 3000 }, { month: "2026-10", tonnage: 3500 },
      { month: "2026-11", tonnage: 4000 }, { month: "2026-12", tonnage: 3500 },
      { month: "2027-01", tonnage: 4000 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-003", name: "Patagonia Sur", customer: "YPF Luz",
    country: "AR", region: "LATAM", destination: "AR",
    towerType: "TS120-01", numTowers: 18, status: "cao",
    deliveryDate: "2027-01-15",
    contractAssignments: [{ contractId: "CTR-2026-005", tonnageAssigned: 4500 }],
    towerManufacturerId: "TM-02", steelRequiredT: 4500,
    estimatedCostEur: 380000,
    plateSpecs: { thickness: 35, weight: 20000, length: 12000 },
    exworksSchedule: [
      { month: "2026-08", tonnage: 1000 }, { month: "2026-09", tonnage: 1200 },
      { month: "2026-10", tonnage: 1300 }, { month: "2026-11", tonnage: 1000 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-004", name: "Maharashtra Hills", customer: "Tata Power",
    country: "IN", region: "Asia", destination: "IN",
    towerType: "TS138-00", numTowers: 30, status: "pre_release",
    deliveryDate: "2026-12-01",
    contractAssignments: [{ contractId: "CTR-2026-003", tonnageAssigned: 8000 }],
    towerManufacturerId: "TM-04", steelRequiredT: 8000,
    estimatedCostEur: 560000,
    plateSpecs: { thickness: 40, weight: 24000, length: 13500 },
    exworksSchedule: [
      { month: "2026-07", tonnage: 2000 }, { month: "2026-08", tonnage: 2500 },
      { month: "2026-09", tonnage: 2000 }, { month: "2026-10", tonnage: 1500 },
    ],
    spotRequired: false, conversionPrice: 495, conversionCurrency: "USD",
  },
  {
    id: "PRJ-2026-005", name: "Texas Plains II", customer: "NextEra Energy",
    country: "US", region: "North America", destination: "US",
    towerType: "TS145-02", numTowers: 36, status: "pre_approved",
    deliveryDate: "2027-06-01",
    contractAssignments: [{ contractId: "CTR-2026-008", tonnageAssigned: 10000 }, { contractId: "CTR-2026-004", tonnageAssigned: 5000 }],
    towerManufacturerId: "TM-05", steelRequiredT: 15000,
    estimatedCostEur: 1350000,
    plateSpecs: { thickness: 50, weight: 23000, length: 13000 },
    exworksSchedule: [
      { month: "2027-01", tonnage: 3000 }, { month: "2027-02", tonnage: 3500 },
      { month: "2027-03", tonnage: 3500 }, { month: "2027-04", tonnage: 3000 },
      { month: "2027-05", tonnage: 2000 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-006", name: "Galicia Onshore", customer: "EDP Renewables",
    country: "ES", region: "Europe", destination: "ES",
    towerType: "TS120-01", numTowers: 16, status: "approved",
    deliveryDate: "2026-08-20",
    contractAssignments: [{ contractId: "CTR-2026-005", tonnageAssigned: 2200 }],
    towerManufacturerId: "TM-01", steelRequiredT: 2200,
    estimatedCostEur: 176000,
    plateSpecs: { thickness: 30, weight: 18000, length: 11000 },
    exworksSchedule: [
      { month: "2026-06", tonnage: 800 }, { month: "2026-07", tonnage: 900 },
      { month: "2026-08", tonnage: 500 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-007", name: "Schleswig Wind Park", customer: "EnBW",
    country: "DE", region: "Europe", destination: "DE",
    towerType: "TS145-02", numTowers: 28, status: "cao",
    deliveryDate: "2026-11-30",
    contractAssignments: [{ contractId: "CTR-2025-002", tonnageAssigned: 6000 }],
    towerManufacturerId: "TM-02", steelRequiredT: 9800,
    estimatedCostEur: 882000,
    plateSpecs: { thickness: 55, weight: 27000, length: 15500 },
    exworksSchedule: [
      { month: "2026-07", tonnage: 2000 }, { month: "2026-08", tonnage: 2500 },
      { month: "2026-09", tonnage: 2800 }, { month: "2026-10", tonnage: 2500 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-008", name: "Inner Mongolia East", customer: "Goldwind",
    country: "CN", region: "Asia", destination: "CN",
    towerType: "TS165-02", numTowers: 48, status: "pre_release",
    deliveryDate: "2027-04-01",
    contractAssignments: [{ contractId: "CTR-2026-003", tonnageAssigned: 20000 }],
    towerManufacturerId: "TM-04", steelRequiredT: 20000,
    estimatedCostEur: 1400000,
    plateSpecs: { thickness: 65, weight: 26000, length: 15000 },
    exworksSchedule: [
      { month: "2026-10", tonnage: 4000 }, { month: "2026-11", tonnage: 5000 },
      { month: "2026-12", tonnage: 5000 }, { month: "2027-01", tonnage: 3000 },
      { month: "2027-02", tonnage: 3000 },
    ],
    spotRequired: false, conversionPrice: 340, conversionCurrency: "CNY",
  },
  {
    id: "PRJ-2026-009", name: "Ouarzazate Desert", customer: "MASEN",
    country: "MA", region: "MEA", destination: "MA",
    towerType: "TS100-00", numTowers: 22, status: "cao",
    deliveryDate: "2026-10-15",
    contractAssignments: [{ contractId: "CTR-2026-003", tonnageAssigned: 3500 }],
    towerManufacturerId: "TM-04", steelRequiredT: 3500,
    estimatedCostEur: 245000,
    plateSpecs: { thickness: 25, weight: 16000, length: 10000 },
    exworksSchedule: [
      { month: "2026-07", tonnage: 1000 }, { month: "2026-08", tonnage: 1200 },
      { month: "2026-09", tonnage: 1300 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-010", name: "Bahia Coastal", customer: "Engie Brasil",
    country: "BR", region: "LATAM", destination: "BR",
    towerType: "TS138-00", numTowers: 20, status: "pre_approved",
    deliveryDate: "2027-02-28",
    contractAssignments: [],
    towerManufacturerId: "TM-02", steelRequiredT: 6000,
    estimatedCostEur: 480000,
    plateSpecs: { thickness: 42, weight: 21000, length: 13000 },
    exworksSchedule: [
      { month: "2026-10", tonnage: 1500 }, { month: "2026-11", tonnage: 1800 },
      { month: "2026-12", tonnage: 1500 }, { month: "2027-01", tonnage: 1200 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-011", name: "Nordic Extreme Offshore", customer: "Vattenfall",
    country: "SE", region: "Europe", destination: "SE",
    towerType: "TS180-03", numTowers: 8, status: "cao",
    deliveryDate: "2027-06-01",
    contractAssignments: [],
    towerManufacturerId: "TM-03", steelRequiredT: 7200,
    plateSpecs: { thickness: 95, weight: 35000, length: 18500 },
    exworksSchedule: [
      { month: "2027-01", tonnage: 1800 }, { month: "2027-02", tonnage: 1800 },
      { month: "2027-03", tonnage: 1800 }, { month: "2027-04", tonnage: 1800 },
    ],
    spotRequired: true, // No contract can handle 95mm thickness
  },
  {
    id: "PRJ-2026-012", name: "Jeju Offshore", customer: "Korea East-West Power",
    country: "KR", region: "Asia", destination: "KR",
    towerType: "TS145-02", numTowers: 14, status: "sourcing_rejected",
    deliveryDate: "2026-12-31",
    contractAssignments: [{ contractId: "CTR-2026-004", tonnageAssigned: 4500 }],
    towerManufacturerId: "TM-03", steelRequiredT: 4500,
    plateSpecs: { thickness: 48, weight: 24000, length: 14000 },
    exworksSchedule: [
      { month: "2026-08", tonnage: 1500 }, { month: "2026-09", tonnage: 1500 },
      { month: "2026-10", tonnage: 1500 },
    ],
    spotRequired: false,
  },
  {
    id: "PRJ-2026-013", name: "Atacama Wind", customer: "Enel Chile",
    country: "CL", region: "LATAM", destination: "CL",
    towerType: "TS120-01", numTowers: 15, status: "pre_release",
    deliveryDate: "2027-03-15",
    contractAssignments: [{ contractId: "CTR-2026-005", tonnageAssigned: 3800 }],
    towerManufacturerId: "TM-02", steelRequiredT: 3800,
    plateSpecs: { thickness: 32, weight: 19000, length: 12500 },
    exworksSchedule: [
      { month: "2026-11", tonnage: 1000 }, { month: "2026-12", tonnage: 1200 },
      { month: "2027-01", tonnage: 1000 }, { month: "2027-02", tonnage: 600 },
    ],
    spotRequired: false,
  },
];

// ============================================================
// MOCK: NOTIFICATIONS
// ============================================================
export const MOCK_NOTIFICATIONS: Notification[] = [
  {
    id: "NOT-1", type: "contract_insufficient", severity: "CRITICAL",
    message: "Dillinger Hütte: Demanda pendiente supera volumen restante",
    context: ["Contrato CTR-2025-002: 1.800t restantes", "Demanda pendiente: 6.000t (Schleswig Wind Park)", "Déficit: -4.200t"],
    isRead: false, timestamp: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    relatedContractId: "CTR-2025-002",
  },
  {
    id: "NOT-2", type: "remnant_not_consumed", severity: "HIGH",
    message: "Dillinger Hütte: Contrato expira con remanente sin consumir",
    context: ["Contrato CTR-2025-002 vence 30/06/2026", "Volumen restante: 1.800t sin asignar", "Acción: Reasignar o negociar extensión"],
    isRead: false, timestamp: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
    relatedContractId: "CTR-2025-002",
  },
  {
    id: "NOT-3", type: "spot_required", severity: "HIGH",
    message: "Nordic Extreme Offshore: Torres sin contrato válido → SPOT",
    context: ["Espesor requerido: 95mm", "Ningún contrato soporta >90mm", "Pablo debe validar para enviar a Conversión como SPOT"],
    isRead: false, timestamp: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    relatedProjectId: "PRJ-2026-011",
  },
  {
    id: "NOT-4", type: "quota_warning", severity: "HIGH",
    message: "Ilsenburger: Cuota Q1-2026 al 93% de capacidad",
    context: ["Cuota trimestral: 12.000t", "Consumido: 11.200t", "Restante: 800t"],
    isRead: false, timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(),
    relatedContractId: "CTR-2025-001",
  },
  {
    id: "NOT-5", type: "sourcing_rejected", severity: "HIGH",
    message: "Jeju Offshore: Rechazado en Sourcing Board",
    context: ["Proyecto PRJ-2026-012 rechazado", "Requiere revisión de Pablo para reasignación", "Contrato actual: POSCO (CTR-2026-004)"],
    isRead: false, timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    relatedProjectId: "PRJ-2026-012",
  },
  {
    id: "NOT-6", type: "forecast_depletion", severity: "INFO",
    message: "Ilsenburger: Forecast indica agotamiento en Oct 2026",
    context: ["Consumo medio semanal: ~1.950t", "Volumen restante: 38.000t", "Vigencia hasta: Dic 2026"],
    isRead: true, timestamp: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    relatedContractId: "CTR-2025-001",
  },
  {
    id: "NOT-7", type: "project_no_contract", severity: "INFO",
    message: "Bahia Coastal: Proyecto sin contrato asignado",
    context: ["PRJ-2026-010 necesita 6.000t", "Región: LATAM (Brasil)", "Contratos compatibles: ArcelorMittal Gijón"],
    isRead: true, timestamp: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    relatedProjectId: "PRJ-2026-010",
  },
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
export function getProjectsForContract(contractId: string): Project[] {
  return MOCK_PROJECTS.filter(p =>
    p.contractAssignments.some(a => a.contractId === contractId)
  );
}

// ============================================================
// HELPER: Check if project specs match contract conditions
// ============================================================
export function checkPlateCompatibility(project: Project, contract: Contract): boolean {
  const { thickness, weight, length } = project.plateSpecs;
  const { minThickness, maxThickness, maxWeight, maxLength } = contract.plateConditions;
  return (
    thickness >= minThickness &&
    thickness <= maxThickness &&
    weight <= maxWeight &&
    length <= maxLength
  );
}

// ============================================================
// HELPER: Get effective status of a contract
// ============================================================
export function getEffectiveStatus(c: Contract): string {
  if (c.consumedVolumeT >= c.targetVolumeT) return "consumed";
  const today = new Date().toISOString().split('T')[0];
  if (c.validUntil < today) return "expired";
  return c.status;
}

// ============================================================
// HELPER: Get compatible contracts for a project
// ============================================================
export function getCompatibleContracts(project: Project): Contract[] {
  return MOCK_CONTRACTS.filter(c => {
    if (getEffectiveStatus(c) !== "active") return false;
    // Check region
    const regionMatch = c.allowedRegions.some(
      ar => ar.countries.includes(project.country) || ar.countries.includes(project.destination)
    );
    if (!regionMatch) return false;
    // Check plate conditions
    return checkPlateCompatibility(project, c);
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
