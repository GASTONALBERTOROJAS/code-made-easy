export const OFFICIAL_LOGISTICS_TEAM_RECIPIENTS: readonly string[] = [
  "MTameeris@nordex-online.com",
  "MMohamed2@nordex-online.com",
  "FMarasakin@nordex-online.com",
  "HAretaRodriguez@nordex-online.com",
  "MNavarcorena@nordex-online.com",
];

export type RfqDispatchMode = "tm_and_logistics" | "tm_only" | "logistics_only";

export type RfqWorkbenchTab = "scope" | "manufacturers" | "contracts" | "schedule" | "tco";

export interface RfqDispatchModeMeta {
  mode: RfqDispatchMode;
  label: string;
  shortLabel: string;
  description: string;
  sendsToManufacturers: boolean;
  sendsToLogistics: boolean;
  visibleTabs: readonly RfqWorkbenchTab[];
}

export const RFQ_DISPATCH_MODE_OPTIONS: readonly RfqDispatchModeMeta[] = [
  {
    mode: "tm_and_logistics",
    label: "Tower Manufacturer + Logistics",
    shortLabel: "TM + Logistics",
    description:
      "Full tender workbench: dispatches RFQs to selected Tower Manufacturers and requests TOWER LOG transport costs from the Logistics team.",
    sendsToManufacturers: true,
    sendsToLogistics: true,
    visibleTabs: ["scope", "manufacturers", "contracts", "schedule", "tco"],
  },
  {
    mode: "tm_only",
    label: "Tower Manufacturer Only",
    shortLabel: "TM Only",
    description:
      "Full tender workbench for Tower Manufacturers only. Does not send a new TOWER LOG request to the Logistics team.",
    sendsToManufacturers: true,
    sendsToLogistics: false,
    visibleTabs: ["scope", "manufacturers", "contracts", "schedule", "tco"],
  },
  {
    mode: "logistics_only",
    label: "Logistics Team Only (TOWER LOG)",
    shortLabel: "Logistics Only",
    description:
      "Requests TOWER LOG transport costs directly from the Logistics team for selected origin factories without dispatching RFQs to Tower Manufacturers.",
    sendsToManufacturers: false,
    sendsToLogistics: true,
    visibleTabs: ["scope", "manufacturers"],
  },
] as const;

export function getRfqDispatchModeMeta(mode: RfqDispatchMode): RfqDispatchModeMeta {
  const found = RFQ_DISPATCH_MODE_OPTIONS.find((opt) => opt.mode === mode);
  return found ?? RFQ_DISPATCH_MODE_OPTIONS[0];
}

export function isLogisticsOnlyMode(mode: RfqDispatchMode): boolean {
  return mode === "logistics_only";
}

export function shouldDispatchLogisticsForRfq(
  modeOrFlag: RfqDispatchMode | boolean | null | undefined,
  explicitOverride?: boolean
): boolean {
  if (typeof explicitOverride === "boolean") {
    return explicitOverride;
  }
  if (typeof modeOrFlag === "boolean") {
    return modeOrFlag;
  }
  if (modeOrFlag === "tm_only") {
    return false;
  }
  if (modeOrFlag === "tm_and_logistics" || modeOrFlag === "logistics_only") {
    return true;
  }
  // Legacy rows created before the include_logistics flag defaulted to including logistics.
  return true;
}

export function normalizeBaseManufacturerNames(manufacturerKeys: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawKey of manufacturerKeys) {
    const trimmed = rawKey.trim();
    if (!trimmed) continue;
    const baseName = trimmed.includes(" [Var.")
      ? trimmed.split(" [Var.")[0].trim()
      : trimmed;
    if (!baseName) continue;
    const dedupKey = baseName.toLowerCase();
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    result.push(baseName);
  }
  return result;
}

export interface LogisticsRowLike {
  supplierName: string;
  pricePerTower?: number | null;
  projectTotal?: number | null;
}

/**
 * Reconciles origin manufacturers for a project's TOWER LOG evaluation without
 * discarding rows already quoted by Logistics or falling back to invented suppliers.
 */
export function mergeLogisticsSupplierNames(
  existingItems: readonly LogisticsRowLike[],
  requestedManufacturers: readonly string[],
  rfqManufacturers: readonly string[]
): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (name: string) => {
    const clean = name.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(clean);
  };

  // Preserve any existing row that already has quoted logistics prices.
  for (const item of existingItems) {
    const hasQuote =
      (Number(item.pricePerTower) || 0) > 0 || (Number(item.projectTotal) || 0) > 0;
    if (hasQuote) {
      pushUnique(item.supplierName);
    }
  }

  for (const name of normalizeBaseManufacturerNames(requestedManufacturers)) {
    pushUnique(name);
  }

  for (const name of normalizeBaseManufacturerNames(rfqManufacturers)) {
    pushUnique(name);
  }

  return ordered;
}

export interface ValidateTowerLogisticsRequestInput {
  projectName: string;
  wtgQty: number;
  originManufacturers: readonly string[];
}

export interface ValidateTowerLogisticsRequestResult {
  valid: boolean;
  error?: string;
  normalizedManufacturers: string[];
}

export function validateTowerLogisticsRequest(
  input: ValidateTowerLogisticsRequestInput
): ValidateTowerLogisticsRequestResult {
  const projectName = input.projectName.trim();
  if (!projectName) {
    return {
      valid: false,
      error: "Please select a project before requesting TOWER LOG costs.",
      normalizedManufacturers: [],
    };
  }

  const wtgQty = Number(input.wtgQty);
  if (!Number.isFinite(wtgQty) || wtgQty <= 0) {
    return {
      valid: false,
      error: "Please enter a valid number of towers (WTG > 0).",
      normalizedManufacturers: [],
    };
  }

  const normalizedManufacturers = normalizeBaseManufacturerNames(input.originManufacturers);
  if (normalizedManufacturers.length === 0) {
    return {
      valid: false,
      error:
        "Please select at least one origin Tower Manufacturer so Logistics knows which factory routes to quote.",
      normalizedManufacturers: [],
    };
  }

  return {
    valid: true,
    normalizedManufacturers,
  };
}
