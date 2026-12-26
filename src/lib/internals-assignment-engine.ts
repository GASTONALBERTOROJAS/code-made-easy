import {
  computeServiceLiftConfiguredPrice,
  normalizeFullTowerForComparison,
  type ServiceLiftAddonKey,
  type ServiceLiftNormMode,
  type ServiceLiftPriceConfig,
} from "./service-lift-configs";
import {
  computeFireSystemConfiguredPrice,
  type FireSystemPriceConfig,
  type FireSystemSelection,
} from "./fire-detection-configs";
import {
  computeTowerLightingConfiguredPrice,
  resolveLightingVolumeTier,
  type TowerLightingPriceConfig,
  type TowerLightingVolumeTier,
} from "./tower-lighting-configs";
import { doesCategoryMatch } from "./internals-isolation";
import {
  isTcsTowerModel,
  parseFixedPackagingUsd,
  parseMinQtyQuoteRequired,
  parseTsOnlyPackagingEur,
} from "./ladder-logistics";

export interface CatalogPricelistItemSummary {
  towerModel: string;
  fullTowerName: string | null;
  componentName: string;
  cuContentKg: number;
  hollowPrice: number;
  unitPriceExw: number | null;
  fcaPrice: number | null;
  freightCost: number;
  quantity: number;
  salesPriceDapGermany: number | null;
  salesPriceDapSpain: number | null;
  salesPriceDapTurkey: number | null;
  salesPriceDapChina: number | null;
  unitPriceUsd?: number | null;
  unitPriceCny?: number | null;
  weightKg?: number | null;
  liftPrices?: ServiceLiftPriceConfig | null;
  fireSystemPrices?: FireSystemPriceConfig | null;
  lightingPrices?: TowerLightingPriceConfig | null;
}

export interface CatalogAnchorCageFetEntry {
  id: string;
  towerModel: string;
  fullTowerName: string | null;
  fetTypeInt: string | null;
  fetTypeNat: string | null;
  weightIntKg: number | null;
  weightNatKg: number | null;
  scopeStatus: string; // "required" | "not_required_tcs" | "customer_scope_us" | "pending"
  platform: string | null;
  norm: string | null;
}

export interface AnchorCageFetResolution {
  status: "resolved" | "not_required_tcs" | "customer_scope_us" | "unmapped";
  fetType: string | null;
  regionKind: "NAT" | "INT" | null;
  weightKg: number | null;
}

export interface FxRatesConfig {
  eurUsd: number;
  eurCny: number;
  logisticsUsdEur?: number | null;
}

export interface CatalogPricelistOption {
  id: string;
  supplierId: string | null;
  supplierName: string;
  supplierCountry: string | null;
  category: string;
  year: number;
  round: string;
  currency: string;
  status: string;
  isAwarded: boolean;
  awardedSow: number;
  incoterm: string | null;
  manufacturingSite: string | null;
  productionTimeWeeks?: number | null;
  items: CatalogPricelistItemSummary[];
}

export interface CatalogLogisticsTier {
  id: string;
  minQuantity: number;
  maxQuantity: number | null;
  costPerSet: number;
  currency: string;
  notes: string | null;
}

export interface CatalogLogisticsAgreement {
  id: string;
  supplierId: string | null;
  supplierName: string;
  category?: string | null;
  logisticsProvider: string;
  incoterm: string;
  deliveryDestinationType: string; // "to_tower_manufacturer" | "direct_to_site"
  destinationName: string;
  originCountry: string | null;
  destinationCountry: string | null;
  transitTimeWeeks: number | null;
  currency: string;
  exchangeRate: number;
  status: string;
  notes?: string | null;
  tiers: CatalogLogisticsTier[];
}

export interface SavedComponentAssignment {
  id: string;
  projectId: string;
  towerModel: string;
  componentName: string;
  category: string;
  deliveryDestination: string;
  pricelistId: string;
  supplierName: string;
  incoterm: string | null;
  setsAssigned: number;
  materialCostPerSet: number;
  logisticsContractId: string | null;
  logisticsProvider: string | null;
  logisticsDestination: string | null;
  logisticsTierLabel: string | null;
  logisticsCostPerSet: number;
  hasLogisticsAgreement: boolean;
  confirmedWithoutLogistics: boolean;
  totalUnitCost: number;
  totalLotCost: number;
  currency: string;
  status: string;
}

export interface MaterialPriceMatch {
  materialCostPerSet: number;
  currency: string;
  matchQuality: "exact" | "prefix" | "average" | "none";
  matchedTowerModel: string | null;
  incoterm: string;
  bestCurrency?: "EUR" | "USD" | "CNY";
}

export interface LogisticsAgreementMatch {
  found: boolean;
  logisticsContractId: string | null;
  logisticsProvider: string | null;
  destinationName: string | null;
  incoterm: string | null;
  tierLabel: string | null;
  costPerSet: number;
  currency: string;
}

const CATEGORY_ALIAS_MAP: Record<string, string[]> = {
  "Supply Cable (LV)": [
    "supply cable (lv)",
    "supply (lv) cable",
    "lv-cables",
    "lv cables",
    "supply lv cable",
  ],
  "Power Cable (MV)": [
    "power cable (mv)",
    "power (mv) cable",
    "power cables",
    "mv-cables",
    "mv cables",
    "power mv cable",
  ],
  "Powercable Clamps": ["powercable clamps", "cable clamps", "power cable clamps"],
  "Anchor Cage": ["anchor cage", "anchor cages"],
  "Tower Bolts": ["tower bolts", "bolts", "flange bolts"],
  "Service Lift": ["service lift", "lift"],
  Ladder: ["ladder", "ladder incl. fall arrest", "ladders"],
  "Interior Mechanical Internals": [
    "interior mechanical internals",
    "mech. internals",
    "mechanical internals",
    "interior mechanical",
  ],
  "Network Cable": ["network cable", "network cables"],
  "Small Parts": ["small parts", "small items"],
  Tarpaulins: ["tarpaulins", "tarpaulin"],
  "Tower Door": ["tower door", "door frame", "door frames"],
  "Tower Lighting": ["tower lighting", "lighting"],
  "Tower Aviation Light": ["tower aviation light", "aviation light"],
  Damper: ["damper", "dampers"],
  "Ventilation System": ["ventilation system", "ventilation"],
  "Converter Cooler": ["converter cooler"],
  "Fire Detection System": ["fire detection system", "option: fire detection system", "fire detection"],
};

export function canonicalizeInternalsCategory(raw: string): string {
  const cleaned = (raw || "")
    .replace(/\*\*.*?\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const lower = cleaned.toLowerCase();

  for (const [canonical, aliases] of Object.entries(CATEGORY_ALIAS_MAP)) {
    if (canonical.toLowerCase() === lower || aliases.includes(lower)) {
      return canonical;
    }
  }
  for (const [canonical, aliases] of Object.entries(CATEGORY_ALIAS_MAP)) {
    if (aliases.some((alias) => lower.includes(alias) || alias.includes(lower))) {
      return canonical;
    }
  }
  return cleaned;
}

export function isDirectToSiteComponent(componentName: string, destination?: string): boolean {
  const upper = (componentName || "").trim().toUpperCase();
  const destLower = (destination || "").trim().toLowerCase();
  if (destLower === "direct to site" || destLower === "parque" || destLower === "direct_to_site") {
    return true;
  }
  return (
    upper.includes("ANCHOR CAGE") ||
    upper.includes("POWER (MV)") ||
    upper.includes("POWER CABLE (MV)") ||
    upper.includes("MV-CABLE") ||
    upper.includes("TOWER BOLTS") ||
    upper === "DAMPER"
  );
}

export function filterPricelistsForComponent(
  pricelists: CatalogPricelistOption[],
  componentName: string,
  componentCategory?: string
): CatalogPricelistOption[] {
  const targetCanonical = canonicalizeInternalsCategory(componentName);
  const targetCatCanonical = componentCategory ? canonicalizeInternalsCategory(componentCategory) : "";
  const targetLower = targetCanonical.toLowerCase();
  const rawLower = componentName.trim().toLowerCase();

  const matched = pricelists.filter((pl) => {
    if (pl.status && pl.status.toLowerCase() !== "active") return false;
    const plCanonical = canonicalizeInternalsCategory(pl.category);
    const plLower = plCanonical.toLowerCase();
    return (
      plLower === targetLower ||
      (targetCatCanonical !== "" && plLower === targetCatCanonical.toLowerCase()) ||
      plLower.includes(rawLower) ||
      rawLower.includes(plLower)
    );
  });

  // Hide 2026 baseline rows when a supplier already has a 2027 offer in the same category
  const suppliersWith2027 = new Set(
    matched.filter((pl) => pl.year >= 2027).map((pl) => pl.supplierName.toLowerCase())
  );
  return matched.filter(
    (pl) => !(pl.round === "Baseline 2026" && suppliersWith2027.has(pl.supplierName.toLowerCase()))
  );
}

export function isNatAnchorCageCountry(country: string): boolean {
  const norm = (country || "").trim().toLowerCase();
  if (!norm) return false;
  return (
    norm === "de" ||
    norm === "deu" ||
    norm === "at" ||
    norm === "aut" ||
    norm.includes("germany") ||
    norm.includes("deutschland") ||
    norm.includes("alemania") ||
    norm.includes("austria") ||
    norm.includes("österreich") ||
    norm.includes("osterreich")
  );
}

export function resolveAnchorCageFetForProject(
  towerModel: string,
  projectCountry: string,
  fetMap: CatalogAnchorCageFetEntry[]
): AnchorCageFetResolution {
  const upper = (towerModel || "").trim().toUpperCase().replace(/\s+/g, " ");
  const shortCode = extractShortTowerCode(towerModel);

  // Quick structural rule: TCS hybrid towers do not require an Anchor Cage
  if (shortCode.startsWith("TCS") || /\bTCS\d+/i.test(upper)) {
    return { status: "not_required_tcs", fetType: null, regionKind: null, weightKg: null };
  }

  const isUsProject = /\b(united states|usa|us)\b/i.test(projectCountry || "");

  // Match in fetMap: prioritize US Customer Scope entry for US projects, then fullTowerName -> towerModel -> shortCode
  let entry =
    (isUsProject
      ? fetMap.find((e) => e.towerModel.trim().toUpperCase() === `${shortCode} US`)
      : undefined) ||
    fetMap.find((e) => e.fullTowerName && e.fullTowerName.trim().toUpperCase().replace(/\s+/g, " ") === upper) ||
    fetMap.find((e) => e.towerModel.trim().toUpperCase() === upper) ||
    fetMap.find((e) => e.towerModel.trim().toUpperCase() === shortCode) ||
    fetMap.find((e) => extractShortTowerCode(e.towerModel) === shortCode);

  if (!entry) {
    // Also try matching base height code like TS105 for TS105-00 if no hyphenated entry existed
    const baseCode = shortCode.split("-")[0];
    if (baseCode.length >= 4) {
      entry = fetMap.find((e) => e.towerModel.trim().toUpperCase() === baseCode);
    }
  }

  if (!entry) {
    return { status: "unmapped", fetType: null, regionKind: null, weightKg: null };
  }

  if (entry.scopeStatus === "not_required_tcs") {
    return { status: "not_required_tcs", fetType: null, regionKind: null, weightKg: null };
  }

  if (entry.scopeStatus === "customer_scope_us") {
    return { status: "customer_scope_us", fetType: null, regionKind: null, weightKg: null };
  }

  const isNat = isNatAnchorCageCountry(projectCountry);
  const resolvedFet = isNat
    ? entry.fetTypeNat || entry.fetTypeInt || null
    : entry.fetTypeInt || null;
  const resolvedWeight = isNat
    ? entry.weightNatKg ?? entry.weightIntKg ?? null
    : entry.weightIntKg ?? null;

  if (!resolvedFet) {
    return { status: "unmapped", fetType: null, regionKind: isNat ? "NAT" : "INT", weightKg: resolvedWeight };
  }

  return {
    status: "resolved",
    fetType: resolvedFet,
    regionKind: isNat ? "NAT" : "INT",
    weightKg: resolvedWeight,
  };
}

export function extractShortTowerCode(towerModel: string): string {
  const upper = (towerModel || "").toUpperCase();
  const fullMatch = upper.match(/(TCS\d+[A-Z]?-\d+|TS\d+[A-Z]?-\d+|CS\d+[A-Z]?-\d+|HTS\d+[A-Z]?-\d+)/);
  if (fullMatch) return fullMatch[1];
  const shortMatch = upper.match(/(TCS\d+[A-Z]?|TS\d+[A-Z]?|CS\d+[A-Z]?|H\d{2,3})/);
  if (shortMatch) return shortMatch[1];
  return upper.trim();
}

function computeSingleItemUnitPrice(
  item: CatalogPricelistItemSummary,
  copperLmeEurPerKg: number,
  destinationHint: string
): number {
  const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
  const dest = destinationHint.toLowerCase();

  if (item.unitPriceExw !== null && item.unitPriceExw > 0) {
    return item.unitPriceExw * qty;
  }
  if (item.fcaPrice !== null && item.fcaPrice > 0) {
    return item.fcaPrice * qty;
  }
  if (item.hollowPrice > 0) {
    const cuPrice = (item.cuContentKg || 0) * copperLmeEurPerKg;
    return (item.hollowPrice + cuPrice) * qty;
  }
  if ((dest.includes("germany") || dest.includes("denmark") || dest.includes("deu")) && item.salesPriceDapGermany && item.salesPriceDapGermany > 0) {
    return item.salesPriceDapGermany * qty;
  }
  if ((dest.includes("spain") || dest.includes("portugal") || dest.includes("esp")) && item.salesPriceDapSpain && item.salesPriceDapSpain > 0) {
    return item.salesPriceDapSpain * qty;
  }
  if ((dest.includes("turkey") || dest.includes("türkiye") || dest.includes("tur")) && item.salesPriceDapTurkey && item.salesPriceDapTurkey > 0) {
    return item.salesPriceDapTurkey * qty;
  }
  if ((dest.includes("china") || dest.includes("chn")) && item.salesPriceDapChina && item.salesPriceDapChina > 0) {
    return item.salesPriceDapChina * qty;
  }
  const fallbackDap =
    item.salesPriceDapGermany ||
    item.salesPriceDapSpain ||
    item.salesPriceDapTurkey ||
    item.salesPriceDapChina ||
    0;
  return fallbackDap * qty;
}

export function resolveMaterialCostForTower(
  pricelist: CatalogPricelistOption,
  towerModel: string,
  copperLmeEurPerKg: number,
  destinationHint: string,
  fxRates?: FxRatesConfig
): MaterialPriceMatch {
  const items = pricelist.items || [];
  const incoterm = (pricelist.incoterm || "FCA").toUpperCase();
  if (items.length === 0) {
    return {
      materialCostPerSet: 0,
      currency: pricelist.currency || "EUR",
      matchQuality: "none",
      matchedTowerModel: null,
      incoterm,
    };
  }

  const targetUpper = (towerModel || "").trim().toUpperCase().replace(/\s+/g, " ");
  const targetShort = extractShortTowerCode(towerModel);
  const eurUsd = fxRates && fxRates.eurUsd > 0 ? fxRates.eurUsd : 1.16;
  const eurCny = fxRates && fxRates.eurCny > 0 ? fxRates.eurCny : 7.9;

  // Group matched items by their distinct tower/FET variant (fullTowerName || towerModel)
  // so multi-part BOMs (e.g. Anchor Cage 6-piece FET kit or Tower Bolts per flange) sum within a single variant,
  // while distinct tower variants (50Hz/60Hz, CCV/NCV) are NEVER summed together!
  const sumWithinSingleVariant = (matched: CatalogPricelistItemSummary[]): {
    total: number;
    matchedTowerModel: string | null;
    bestCurrency?: "EUR" | "USD" | "CNY";
  } => {
    const byVariant = new Map<string, CatalogPricelistItemSummary[]>();
    for (const item of matched) {
      const variantKey = (item.fullTowerName || item.towerModel || "default")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, " ");
      const arr = byVariant.get(variantKey) || [];
      arr.push(item);
      byVariant.set(variantKey, arr);
    }

    // Prefer exact fullTowerName variant if present; otherwise pick the best single variant
    let chosenKey = Array.from(byVariant.keys())[0];
    if (byVariant.has(targetUpper)) {
      chosenKey = targetUpper;
    } else if (byVariant.size > 1) {
      // Score variants by token overlap with targetUpper (e.g. "60HZ", "NCV", "N163")
      const targetTokens = new Set(targetUpper.split(/[^A-Z0-9]+/).filter((tok) => tok.length >= 2));
      let bestOverlap = -1;
      for (const key of byVariant.keys()) {
        const tokens = key.split(/[^A-Z0-9]+/).filter((tok) => tok.length >= 2);
        const overlap = tokens.reduce((acc, tok) => acc + (targetTokens.has(tok) ? 1 : 0), 0);
        if (overlap > bestOverlap) {
          bestOverlap = overlap;
          chosenKey = key;
        }
      }
    }

    const chosenItems = byVariant.get(chosenKey) || [];
    const totalEur = Math.round(
      chosenItems.reduce(
        (sum, item) => sum + computeSingleItemUnitPrice(item, copperLmeEurPerKg, destinationHint),
        0
      ) * 100
    ) / 100;

    // Multi-currency optimization (e.g. Finework EUR / USD / CNY)
    let sumUsd = 0;
    let sumCny = 0;
    let hasUsd = false;
    let hasCny = false;
    for (const item of chosenItems) {
      const qty = Number(item.quantity) > 0 ? Number(item.quantity) : 1;
      if (item.unitPriceUsd !== null && item.unitPriceUsd !== undefined && item.unitPriceUsd > 0) {
        hasUsd = true;
        sumUsd += item.unitPriceUsd * qty;
      }
      if (item.unitPriceCny !== null && item.unitPriceCny !== undefined && item.unitPriceCny > 0) {
        hasCny = true;
        sumCny += item.unitPriceCny * qty;
      }
    }

    let finalTotal = totalEur;
    let bestCurrency: "EUR" | "USD" | "CNY" | undefined;
    if (hasUsd && hasCny && sumUsd > 0 && sumCny > 0) {
      const usdInEur = Math.round((sumUsd / eurUsd) * 100) / 100;
      const cnyInEur = Math.round((sumCny / eurCny) * 100) / 100;
      bestCurrency = "EUR";
      if (usdInEur > 0 && usdInEur < finalTotal) {
        finalTotal = usdInEur;
        bestCurrency = "USD";
      }
      if (cnyInEur > 0 && cnyInEur < finalTotal) {
        finalTotal = cnyInEur;
        bestCurrency = "CNY";
      }
    }

    return {
      total: finalTotal,
      matchedTowerModel: chosenItems[0]?.fullTowerName || chosenItems[0]?.towerModel || null,
      bestCurrency,
    };
  };

  // 1a. Strict exact fullTowerName or exact towerModel match first (also matches exact FET TYPE like "FET 39 INT")
  const strictExactItems = items.filter((item) => {
    const itemModel = (item.towerModel || "").trim().toUpperCase().replace(/\s+/g, " ");
    const itemFull = (item.fullTowerName || "").trim().toUpperCase().replace(/\s+/g, " ");
    return targetUpper !== "" && (itemFull === targetUpper || itemModel === targetUpper);
  });

  if (strictExactItems.length > 0) {
    const { total, matchedTowerModel, bestCurrency } = sumWithinSingleVariant(strictExactItems);
    return {
      materialCostPerSet: total,
      currency: pricelist.currency || "EUR",
      matchQuality: total > 0 ? "exact" : "none",
      matchedTowerModel,
      incoterm,
      bestCurrency,
    };
  }

  // 1b. Exact short tower code match (e.g. TS111-01), deduplicated to a single best variant
  const shortCodeItems = items.filter((item) => {
    const itemShort = extractShortTowerCode(item.towerModel || item.fullTowerName || "");
    return targetShort !== "" && itemShort === targetShort;
  });

  if (shortCodeItems.length > 0) {
    const { total, matchedTowerModel, bestCurrency } = sumWithinSingleVariant(shortCodeItems);
    return {
      materialCostPerSet: total,
      currency: pricelist.currency || "EUR",
      matchQuality: total > 0 ? "exact" : "none",
      matchedTowerModel,
      incoterm,
      bestCurrency,
    };
  }

  // Strict matching: do NOT inherit prices from a different tower model (e.g. TS111-00 != TS111-01) or average across unrelated models
  return {
    materialCostPerSet: 0,
    currency: pricelist.currency || "EUR",
    matchQuality: "none",
    matchedTowerModel: null,
    incoterm,
  };
}

export interface ServiceLiftMaterialPriceMatch extends MaterialPriceMatch {
  basePrice: number | null;
  addonsTotal: number;
  missingAddons: ServiceLiftAddonKey[];
  excludedBySupplierRestriction: boolean;
}

export function resolveServiceLiftMaterialCostForTower(params: {
  pricelist: CatalogPricelistOption;
  towerModel: string;
  normMode: ServiceLiftNormMode;
  addons: ReadonlyArray<ServiceLiftAddonKey>;
  requiredSupplierKeyword?: "hailo" | "3s" | null;
}): ServiceLiftMaterialPriceMatch {
  const {
    pricelist,
    towerModel,
    normMode,
    addons,
    requiredSupplierKeyword = null,
  } = params;
  const incoterm = (pricelist.incoterm || "FCA").toUpperCase();
  const supLower = (pricelist.supplierName || "").toLowerCase();

  if (
    (requiredSupplierKeyword === "hailo" && !supLower.includes("hailo")) ||
    (requiredSupplierKeyword === "3s" && !supLower.includes("3s"))
  ) {
    return {
      materialCostPerSet: 0,
      currency: pricelist.currency || "EUR",
      matchQuality: "none",
      matchedTowerModel: null,
      incoterm,
      basePrice: null,
      addonsTotal: 0,
      missingAddons: [],
      excludedBySupplierRestriction: true,
    };
  }

  const items = pricelist.items || [];
  if (items.length === 0) {
    return {
      materialCostPerSet: 0,
      currency: pricelist.currency || "EUR",
      matchQuality: "none",
      matchedTowerModel: null,
      incoterm,
      basePrice: null,
      addonsTotal: 0,
      missingAddons: [],
      excludedBySupplierRestriction: false,
    };
  }

  const targetUpper = (towerModel || "").trim().toUpperCase().replace(/\s+/g, " ");
  const targetNormFull = normalizeFullTowerForComparison(towerModel || "");
  const targetShort = extractShortTowerCode(towerModel);

  let candidateItems = items.filter((item) => {
    const itemModel = (item.towerModel || "").trim().toUpperCase().replace(/\s+/g, " ");
    const itemFull = (item.fullTowerName || "").trim().toUpperCase().replace(/\s+/g, " ");
    const itemNormFull = item.fullTowerName ? normalizeFullTowerForComparison(item.fullTowerName) : "";
    return (
      targetUpper !== "" &&
      (itemFull === targetUpper ||
        itemModel === targetUpper ||
        (itemNormFull !== "" && itemNormFull === targetNormFull))
    );
  });

  if (candidateItems.length === 0 && targetShort !== "") {
    candidateItems = items.filter(
      (item) => extractShortTowerCode(item.towerModel || item.fullTowerName || "") === targetShort
    );
  }

  if (candidateItems.length === 0) {
    return {
      materialCostPerSet: 0,
      currency: pricelist.currency || "EUR",
      matchQuality: "none",
      matchedTowerModel: null,
      incoterm,
      basePrice: null,
      addonsTotal: 0,
      missingAddons: [],
      excludedBySupplierRestriction: false,
    };
  }

  // Pick the best variant matching targetUpper tokens (50HZ/60HZ, NCV/CCV, nacelle)
  let chosenItem = candidateItems[0];
  if (candidateItems.length > 1) {
    const targetTokens = new Set(targetUpper.split(/[^A-Z0-9]+/).filter((tok) => tok.length >= 2));
    let bestOverlap = -1;
    for (const item of candidateItems) {
      const key = (item.fullTowerName || item.towerModel || "").toUpperCase();
      if (key === targetUpper) {
        chosenItem = item;
        break;
      }
      const tokens = key.split(/[^A-Z0-9]+/).filter((tok) => tok.length >= 2);
      const overlap = tokens.reduce((acc, tok) => acc + (targetTokens.has(tok) ? 1 : 0), 0);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        chosenItem = item;
      }
    }
  }

  // Strict fail-closed evaluation: only uses the requested norm (never falls back across norms)
  const calc = computeServiceLiftConfiguredPrice(chosenItem.liftPrices, normMode, addons);

  if (!calc.isOffered) {
    return {
      materialCostPerSet: 0,
      currency: pricelist.currency || "EUR",
      matchQuality: "none",
      matchedTowerModel: chosenItem.fullTowerName || chosenItem.towerModel || null,
      incoterm,
      basePrice: null,
      addonsTotal: 0,
      missingAddons: [],
      excludedBySupplierRestriction: false,
    };
  }

  return {
    materialCostPerSet: calc.totalPrice,
    currency: pricelist.currency || "EUR",
    matchQuality: "exact",
    matchedTowerModel: chosenItem.fullTowerName || chosenItem.towerModel || null,
    incoterm,
    basePrice: calc.basePrice,
    addonsTotal: calc.addonsTotal,
    missingAddons: calc.missingAddons,
    excludedBySupplierRestriction: false,
  };
}

interface RegionBucket {
  code: string;
  keywords: string[];
}

const REGION_BUCKETS: RegionBucket[] = [
  {
    code: "DEU_DNK",
    keywords: ["germany", "deutschland", "denmark", "danmark", "deu", "dnk", "welcon", "kgw", "smb", "siag", "rostock", "hamburg", "cuxhaven"],
  },
  {
    code: "ESP_PRT",
    keywords: ["spain", "españa", "portugal", "esp", "prt", "haizea", "windar", "barranquesa", "gri spain", "aviles", "bilbao", "navarra"],
  },
  {
    code: "TUR",
    keywords: ["turkey", "türkiye", "turkiye", "tur", "kintech", "cswind turkey", "ates", "gesbey", "izmir", "gemlik"],
  },
  {
    code: "CHN",
    keywords: ["china", "chn", "titan", "penglai", "dajin", "taisheng", "jiangyin", "shanghai", "shandong"],
  },
  {
    code: "APAC",
    keywords: ["asia-pacific", "asia pacific", "apac", "indonesia", "kenertec", "vietnam", "india", "korea", "japan", "australia", "thailand", "taiwan", "malaysia", "philippines", "asia"],
  },
  {
    code: "USA",
    keywords: ["united states", "usa", "u.s.a", "texas", "iowa", "arcadia", "marmen usa"],
  },
  {
    code: "CAN",
    keywords: ["canada", "can", "marmen", "quebec", "ontario"],
  },
  {
    code: "EU",
    keywords: [
      "france", "poland", "sweden", "finland", "italy", "uk", "united kingdom", "netherlands",
      "belgium", "austria", "greece", "romania", "croatia", "ireland", "norway", "czech",
      "hungary", "bulgaria", "lithuania", "latvia", "estonia", "europe", "eu",
    ],
  },
];

function matchesWholePhrase(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
  return pattern.test(text);
}

function detectRegionBuckets(text: string): string[] {
  const lower = (text || "").toLowerCase();
  if (!lower) return [];
  const matched: string[] = [];
  for (const bucket of REGION_BUCKETS) {
    if (bucket.keywords.some((kw) => matchesWholePhrase(lower, kw))) {
      matched.push(bucket.code);
    }
  }
  // Exact 2-letter ISO code checks
  const tokens = lower.split(/[^a-z]+/).filter(Boolean);
  if ((tokens.includes("de") || tokens.includes("dk")) && !matched.includes("DEU_DNK")) matched.push("DEU_DNK");
  if ((tokens.includes("es") || tokens.includes("pt")) && !matched.includes("ESP_PRT")) matched.push("ESP_PRT");
  if (tokens.includes("tr") && !matched.includes("TUR")) matched.push("TUR");
  if (tokens.includes("cn") && !matched.includes("CHN")) matched.push("CHN");
  if (tokens.includes("us") && !matched.includes("USA")) matched.push("USA");
  if (tokens.includes("ca") && !matched.includes("CAN")) matched.push("CAN");
  if (tokens.includes("eu") && !matched.includes("EU")) matched.push("EU");

  // DEU_DNK and ESP_PRT are also inside EU
  if ((matched.includes("DEU_DNK") || matched.includes("ESP_PRT")) && !matched.includes("EU")) {
    matched.push("EU");
  }
  return matched;
}

function suppliersMatch(pricelistSupplier: string, logisticsSupplier: string): boolean {
  const a = (pricelistSupplier || "").trim().toLowerCase();
  const b = (logisticsSupplier || "").trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const firstTokenA = a.split(/\s+/)[0];
  const firstTokenB = b.split(/\s+/)[0];
  return firstTokenA.length >= 4 && firstTokenA === firstTokenB;
}

function formatTierLabel(tier: CatalogLogisticsTier): string {
  if (tier.maxQuantity === null || tier.maxQuantity === undefined) {
    return `${tier.minQuantity}+ towers`;
  }
  if (tier.minQuantity === tier.maxQuantity) {
    return `${tier.minQuantity} tower${tier.minQuantity === 1 ? "" : "s"}`;
  }
  return `${tier.minQuantity}–${tier.maxQuantity} towers`;
}

export function pickLogisticsTier(
  tiers: CatalogLogisticsTier[],
  setsAssigned: number
): CatalogLogisticsTier | null {
  if (!tiers || tiers.length === 0) return null;
  const qty = Math.max(1, Math.round(setsAssigned));
  const sorted = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);

  const exact = sorted.find(
    (t) => qty >= t.minQuantity && (t.maxQuantity === null || t.maxQuantity === undefined || qty <= t.maxQuantity)
  );
  if (exact) return exact;

  // Fallback to nearest boundary tier
  if (qty < sorted[0].minQuantity) return sorted[0];
  return sorted[sorted.length - 1];
}

function normalizeMatchText(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveCountryScore(
  targetCountryText: string,
  agreementCountryText: string
): "exact" | "mismatch" | "unknown" {
  const target = normalizeMatchText(targetCountryText);
  const lcCountry = normalizeMatchText(agreementCountryText);
  if (!target || !lcCountry) return "unknown";
  if (target === lcCountry || lcCountry.includes(target) || target.includes(lcCountry)) {
    return "exact";
  }
  const countryAliases: Array<[string, string[]]> = [
    ["germany", ["germany", "deutschland", "deu", "de"]],
    ["spain", ["spain", "espana", "esp", "es"]],
    ["portugal", ["portugal", "prt", "pt"]],
    ["poland", ["poland", "polen", "pol", "pl"]],
    ["denmark", ["denmark", "danmark", "dnk", "dk"]],
    ["italy", ["italy", "italia", "ita", "it"]],
    ["greece", ["greece", "ellada", "grc", "gr"]],
    ["turkey", ["turkey", "turkiye", "tur", "tr"]],
    ["china", ["china", "chn", "cn"]],
    ["vietnam", ["vietnam", "vnm", "vn", "vt"]],
    ["indonesia", ["indonesia", "idn", "id"]],
    ["south korea", ["south korea", "korea", "kor", "kr"]],
    ["united states", ["united states", "usa", "us"]],
    ["canada", ["canada", "can", "ca"]],
    ["mexico", ["mexico", "mex", "mx"]],
    ["argentina", ["argentina", "arg", "ar"]],
  ];
  for (const [, aliases] of countryAliases) {
    const tHit = aliases.some((a) => matchesWholePhrase(target, a));
    const lHit = aliases.some((a) => matchesWholePhrase(lcCountry, a));
    if (tHit && lHit) return "exact";
    if (tHit && !lHit) {
      const otherHit = countryAliases.some(
        ([, otherAliases]) =>
          otherAliases !== aliases &&
          otherAliases.some((oa) => matchesWholePhrase(lcCountry, oa))
      );
      if (otherHit) return "mismatch";
    }
  }
  return "unknown";
}

function matchesTowerManufacturerSpecificRoute(
  towerManufacturer: string,
  destinationName: string
): number {
  const tmNorm = normalizeMatchText(towerManufacturer);
  const destNorm = normalizeMatchText(destinationName);
  if (!tmNorm || !destNorm) return 0;

  const tmCompact = tmNorm.replace(/\s+/g, "");
  const destCompact = destNorm.replace(/\s+/g, "");

  if (tmCompact.includes("cswind") && destCompact.includes("cswind")) {
    if ((tmNorm.includes("turkey") || tmNorm.includes("tr")) && (destNorm.includes("turkey") || destNorm.includes("tr"))) {
      return 130;
    }
    if ((tmNorm.includes("portugal") || tmNorm.includes("pt")) && (destNorm.includes("portugal") || destNorm.includes("pt"))) {
      return 130;
    }
    if ((tmNorm.includes("china") || tmNorm.includes("cn")) && (destNorm.includes("china") || destNorm.includes("cn"))) {
      return 130;
    }
    if ((tmNorm.includes("vietnam") || tmNorm.includes("vn") || tmNorm.includes("vt")) && (destNorm.includes("vietnam") || destNorm.includes("vn") || destNorm.includes("vt"))) {
      return 130;
    }
    if ((tmNorm.includes("usa") || tmNorm.includes("us")) && (destNorm.includes("usa") || destNorm.includes("us"))) {
      return 130;
    }
  }

  if (tmNorm.includes("cimtas") && destNorm.includes("cimtas")) {
    const tmIsGo = matchesWholePhrase(tmNorm, "go") || tmNorm.includes("golcuk") || tmNorm.includes("golcok") || tmNorm.includes("gemi");
    const destIsGo = matchesWholePhrase(destNorm, "go") || destNorm.includes("golcuk") || destNorm.includes("golcok") || destNorm.includes("gemi");
    if (tmIsGo && destIsGo) return 130;

    const tmIsGemlik = tmNorm.includes("gemlik") || tmNorm.includes("celik") || tmNorm.includes("bursa");
    const destIsGemlik = destNorm.includes("gemlik") || destNorm.includes("celik") || destNorm.includes("bursa");
    if (tmIsGemlik && destIsGemlik) return 130;
  }

  if (tmNorm.includes("windar") && destNorm.includes("windar")) {
    if (tmNorm.includes("aviles") && destNorm.includes("aviles")) return 130;
    if ((tmNorm.includes("lin") || tmNorm.includes("linares")) && (destNorm.includes("lin") || destNorm.includes("linares"))) {
      return 130;
    }
    if ((tmNorm.includes("poland") || tmNorm.includes("legnica")) && (destNorm.includes("poland") || destNorm.includes("legnica"))) {
      return 130;
    }
    if ((tmNorm.includes("mexico") || tmNorm.includes("mex") || tmNorm.includes("altamira")) && (destNorm.includes("mexico") || destNorm.includes("altamira"))) {
      return 130;
    }
    if (
      (tmNorm.includes("aviles") || tmNorm.includes("lin") || tmNorm.includes("poland") || tmNorm.includes("mexico")) &&
      (destNorm.includes("aviles") || destNorm.includes("lin") || destNorm.includes("legnica") || destNorm.includes("mexico"))
    ) {
      return 0;
    }
    return 95;
  }

  if (tmNorm.includes("broadwind") && destNorm.includes("broadwind")) {
    if (tmNorm.includes("mtw") && destNorm.includes("mtw")) return 130;
    if (tmNorm.includes("abi") && destNorm.includes("abi")) return 130;
    if ((tmNorm.includes("mtw") || tmNorm.includes("abi")) && (destNorm.includes("mtw") || destNorm.includes("abi"))) {
      return 0;
    }
    return 120;
  }

  if (matchesWholePhrase(tmNorm, "tsp") && matchesWholePhrase(destNorm, "tsp")) {
    const tmYang = tmNorm.includes("yangzhou") || tmNorm.includes("dongtai");
    const destYang = destNorm.includes("yangzhou") || destNorm.includes("dongtai");
    if (tmYang && destYang) return 130;
    if (!tmYang && !destYang) return 130;
    return 0;
  }

  if (tmNorm.includes("ates") && destNorm.includes("ates")) return 125;
  if (tmNorm.includes("gesbey") && destNorm.includes("gesbey")) return 125;
  if (tmNorm.includes("haizea") && destNorm.includes("haizea")) return 125;
  if (tmNorm.includes("eiffage") && destNorm.includes("eiffage")) return 125;
  if (tmNorm.includes("welcon") && destNorm.includes("welcon")) return 125;
  if (tmNorm.includes("baltic") && destNorm.includes("baltic")) return 125;
  if (tmNorm.includes("martifer") && destNorm.includes("martifer")) return 125;
  if (tmNorm.includes("pugliese") && destNorm.includes("pugliese")) return 125;
  if (tmNorm.includes("emek") && destNorm.includes("emek")) return 125;
  if (tmNorm.includes("kgw") && destNorm.includes("kgw")) return 125;
  if (tmNorm.includes("siag") && destNorm.includes("siag")) return 125;
  if (tmNorm.includes("smb") && destNorm.includes("smb")) return 125;
  if (tmNorm.includes("max bogl") && destNorm.includes("max bogl")) return 125;
  if (tmNorm.includes("alu me") && destNorm.includes("alu me")) return 125;
  if (tmNorm.includes("dajin") && destNorm.includes("dajin")) return 125;
  if (tmNorm.includes("kenertec") && destNorm.includes("kenertec")) return 125;
  if (tmNorm.includes("arcosa") && destNorm.includes("arcosa")) return 125;
  if (tmNorm.includes("marmen") && destNorm.includes("marmen")) return 125;
  if (tmNorm.includes("gri calvino") && destNorm.includes("gri calvino")) return 130;
  if (tmNorm.includes("gri usa") && destNorm.includes("gri usa")) return 130;
  if ((tmNorm.includes("gri spain") || tmNorm.includes("gri galicia")) && (destNorm.includes("gri spain") || destNorm.includes("gri galicia"))) {
    return 130;
  }

  const factoryToken = tmNorm.split(/\s+/)[0] || "";
  if (factoryToken.length >= 4 && destNorm.includes(factoryToken)) {
    return 100;
  }

  return 0;
}

export function resolveLogisticsAgreementForLot(params: {
  supplierName: string;
  category?: string | null;
  deliveryDestination: "Tower Manufacturer" | "Direct to Site";
  towerManufacturer: string;
  towerManufacturerCountry?: string | null;
  towerModel?: string | null;
  projectCountry: string;
  setsAssigned: number;
  logisticsUsdEurRate?: number | null;
  logisticsAgreements: CatalogLogisticsAgreement[];
}): LogisticsAgreementMatch {
  const {
    supplierName,
    category,
    deliveryDestination,
    towerManufacturer,
    towerManufacturerCountry,
    towerModel,
    projectCountry,
    setsAssigned,
    logisticsUsdEurRate,
    logisticsAgreements,
  } = params;

  const targetType =
    deliveryDestination === "Direct to Site" ? "direct_to_site" : "to_tower_manufacturer";
  const hasAssignedFactory =
    Boolean(towerManufacturer) &&
    towerManufacturer.trim() !== "-" &&
    towerManufacturer.trim().toLowerCase() !== "sin asignar" &&
    towerManufacturer.trim().toLowerCase() !== "unassigned";
  const targetCountryHint =
    deliveryDestination === "Direct to Site"
      ? projectCountry || ""
      : (towerManufacturerCountry && towerManufacturerCountry.trim() !== "-"
          ? towerManufacturerCountry.trim()
          : "") ||
        (hasAssignedFactory ? towerManufacturer.trim() : projectCountry || "");
  const targetGeoText =
    deliveryDestination === "Direct to Site"
      ? projectCountry || ""
      : `${hasAssignedFactory ? towerManufacturer.trim() : ""} ${targetCountryHint}`.trim() ||
        projectCountry ||
        "";
  const targetRegions = detectRegionBuckets(targetGeoText);

  const supplierCandidates = logisticsAgreements.filter((lc) => {
    if (lc.status && lc.status.toLowerCase() !== "active") return false;
    if (!suppliersMatch(supplierName, lc.supplierName)) return false;
    if (!lc.tiers || lc.tiers.length === 0) return false;
    if (category && category.trim() && lc.category && lc.category.trim()) {
      if (!doesCategoryMatch(lc.category, category)) return false;
    }
    return true;
  });

  if (supplierCandidates.length === 0) {
    return {
      found: false,
      logisticsContractId: null,
      logisticsProvider: null,
      destinationName: null,
      incoterm: null,
      tierLabel: null,
      costPerSet: 0,
      currency: "EUR",
    };
  }

  let bestMatch: CatalogLogisticsAgreement | null = null;
  let bestScore = -1;

  for (const lc of supplierCandidates) {
    const destCombined = `${lc.destinationName || ""} ${lc.destinationCountry || ""}`.trim();
    const destLower = destCombined.toLowerCase();
    const isGlobal = destLower.includes("global");
    if (lc.deliveryDestinationType !== targetType && !isGlobal) {
      continue;
    }

    const countryAlignment = resolveCountryScore(targetCountryHint, lc.destinationCountry || "");
    if (countryAlignment === "mismatch") {
      continue;
    }

    const isTmSpecificRoute = (lc.destinationName || "").includes("—");
    let score = 0;

    if (deliveryDestination === "Tower Manufacturer" && hasAssignedFactory) {
      const factoryScore = matchesTowerManufacturerSpecificRoute(towerManufacturer, lc.destinationName || "");
      // Fail-closed: a TM-specific agreement (e.g. "Cimtas Gemlik — Bursa") must never fall back to a different TM in the same country.
      if (isTmSpecificRoute && factoryScore === 0) {
        continue;
      }
      score += factoryScore;
    } else if (isTmSpecificRoute && deliveryDestination === "Tower Manufacturer" && !hasAssignedFactory) {
      // Do not guess a specific TM route when the project has no assigned Tower Manufacturer yet.
      continue;
    }

    if (countryAlignment === "exact") {
      score += 80;
    } else {
      const lcRegions = detectRegionBuckets(destCombined);
      const exactNonEuRegion = lcRegions.find((r) => r !== "EU" && targetRegions.includes(r));
      if (exactNonEuRegion) {
        score += 70;
      } else if (lcRegions.includes("EU") && targetRegions.includes("EU")) {
        score += 35;
      } else if (isGlobal) {
        score += 15;
      } else if (score === 0) {
        continue;
      }
    }

    if (lc.deliveryDestinationType === targetType) {
      score += 10;
    }

    if (lc.id.includes("2027")) {
      score += 2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = lc;
    }
  }

  if (!bestMatch) {
    return {
      found: false,
      logisticsContractId: null,
      logisticsProvider: null,
      destinationName: null,
      incoterm: null,
      tierLabel: null,
      costPerSet: 0,
      currency: "EUR",
    };
  }

  const minQtyRequired = parseMinQtyQuoteRequired(bestMatch.notes);
  if (minQtyRequired !== null && setsAssigned < minQtyRequired) {
    // Fail-closed: below minimum container capacity (e.g. <17 lifts on Hailo US -> APAC), Internals must quote manually
    return {
      found: false,
      logisticsContractId: null,
      logisticsProvider: null,
      destinationName: null,
      incoterm: null,
      tierLabel: null,
      costPerSet: 0,
      currency: bestMatch.currency || "EUR",
    };
  }

  const tier = pickLogisticsTier(bestMatch.tiers, setsAssigned);
  if (!tier) {
    return {
      found: false,
      logisticsContractId: null,
      logisticsProvider: null,
      destinationName: null,
      incoterm: null,
      tierLabel: null,
      costPerSet: 0,
      currency: bestMatch.currency || "EUR",
    };
  }

  const contractCurrency = (tier.currency || bestMatch.currency || "EUR").toUpperCase();
  if (contractCurrency === "USD") {
    const packagingUsd = parseFixedPackagingUsd(bestMatch.notes);
    const totalUsd = tier.costPerSet + packagingUsd;
    if (logisticsUsdEurRate && Number.isFinite(logisticsUsdEurRate) && logisticsUsdEurRate > 0) {
      return {
        found: true,
        logisticsContractId: bestMatch.id,
        logisticsProvider: bestMatch.logisticsProvider,
        destinationName: bestMatch.destinationName,
        incoterm: bestMatch.incoterm,
        tierLabel: formatTierLabel(tier),
        costPerSet: Math.round((totalUsd / logisticsUsdEurRate) * 100) / 100,
        currency: "EUR",
      };
    }
    return {
      found: true,
      logisticsContractId: bestMatch.id,
      logisticsProvider: bestMatch.logisticsProvider,
      destinationName: bestMatch.destinationName,
      incoterm: bestMatch.incoterm,
      tierLabel: formatTierLabel(tier),
      costPerSet: Math.round(totalUsd * 100) / 100,
      currency: "USD",
    };
  }

  const fx = bestMatch.exchangeRate && bestMatch.exchangeRate > 0 ? bestMatch.exchangeRate : 1;
  const tsPackagingEur =
    !isTcsTowerModel(towerModel) ? parseTsOnlyPackagingEur(bestMatch.notes) : 0;
  const costEur = Math.round((tier.costPerSet * fx + tsPackagingEur) * 100) / 100;

  return {
    found: true,
    logisticsContractId: bestMatch.id,
    logisticsProvider: bestMatch.logisticsProvider,
    destinationName: bestMatch.destinationName,
    incoterm: bestMatch.incoterm,
    tierLabel: formatTierLabel(tier),
    costPerSet: costEur,
    currency: contractCurrency,
  };
}

export function resolveFireSystemMaterialCostForTower(
  pricelist: CatalogPricelistOption | null | undefined,
  towerModel: string | null | undefined,
  selection: FireSystemSelection,
): {
  found: boolean;
  materialCostPerSet: number;
  breakdown: Array<{ code: "A" | "B"; label: string; sapNo: string | null; priceEur: number }>;
  missingReason?: string;
} {
  if (selection === "none") {
    return { found: true, materialCostPerSet: 0, breakdown: [] };
  }
  if (!pricelist || !Array.isArray(pricelist.items) || !towerModel) {
    return {
      found: false,
      materialCostPerSet: 0,
      breakdown: [],
      missingReason: "Missing Fire Detection pricelist or tower model.",
    };
  }

  const targetNorm = normalizeFullTowerForComparison(towerModel);
  const matched = pricelist.items.find((it) => {
    const itFull = normalizeFullTowerForComparison(it.fullTowerName || it.towerModel);
    const itShort = normalizeFullTowerForComparison(it.towerModel);
    return itFull === targetNorm || itShort === targetNorm;
  });

  if (!matched || !matched.fireSystemPrices) {
    return {
      found: false,
      materialCostPerSet: 0,
      breakdown: [],
      missingReason: `No Fire Detection / Extinction quote found for ${towerModel}.`,
    };
  }

  const calc = computeFireSystemConfiguredPrice(matched.fireSystemPrices, selection);
  if (!calc.available || calc.totalEur === null) {
    return {
      found: false,
      materialCostPerSet: 0,
      breakdown: [],
      missingReason: calc.missingReason,
    };
  }

  return {
    found: true,
    materialCostPerSet: calc.totalEur,
    breakdown: calc.breakdown,
  };
}

export function resolveTowerLightingMaterialCostForTower(
  pricelist: CatalogPricelistOption | null | undefined,
  towerModel: string | null | undefined,
  options: {
    towerQty?: number | null;
    tmName?: string | null;
    tmCountry?: string | null;
    destinationKey?: string | null;
    preferredIncoterm?: "DAP" | "EXW" | "FCA" | null;
  } = {},
): {
  found: boolean;
  materialCostPerSet: number;
  incoterm: string | null;
  leadTimeDays: number | null;
  volumeTier: TowerLightingVolumeTier;
  destinationKey: string | null;
  destinationLabel: string | null;
  missingReason?: string;
} {
  const tier = resolveLightingVolumeTier(options.towerQty);
  if (!pricelist || !Array.isArray(pricelist.items) || !towerModel) {
    return {
      found: false,
      materialCostPerSet: 0,
      incoterm: null,
      leadTimeDays: null,
      volumeTier: tier,
      destinationKey: null,
      destinationLabel: null,
      missingReason: "Missing Tower Lighting pricelist or tower model.",
    };
  }

  const targetNorm = normalizeFullTowerForComparison(towerModel);
  const matched = pricelist.items.find((it) => {
    const itFull = normalizeFullTowerForComparison(it.fullTowerName || it.towerModel);
    const itShort = normalizeFullTowerForComparison(it.towerModel);
    return itFull === targetNorm || itShort === targetNorm;
  });

  if (!matched || !matched.lightingPrices) {
    return {
      found: false,
      materialCostPerSet: 0,
      incoterm: null,
      leadTimeDays: null,
      volumeTier: tier,
      destinationKey: null,
      destinationLabel: null,
      missingReason: `No Tower Lighting quote found for ${towerModel}.`,
    };
  }

  const calc = computeTowerLightingConfiguredPrice(matched.lightingPrices, {
    towerQty: options.towerQty,
    volumeTier: tier,
    tmName: options.tmName,
    tmCountry: options.tmCountry,
    destinationKey: options.destinationKey,
    preferredIncoterm: options.preferredIncoterm,
  });

  if (!calc.available || calc.priceEur === null) {
    return {
      found: false,
      materialCostPerSet: 0,
      incoterm: calc.incoterm,
      leadTimeDays: calc.leadTimeDays,
      volumeTier: calc.volumeTier,
      destinationKey: calc.destinationKey,
      destinationLabel: calc.destinationLabel,
      missingReason: calc.missingReason,
    };
  }

  return {
    found: true,
    materialCostPerSet: calc.priceEur,
    incoterm: calc.incoterm,
    leadTimeDays: calc.leadTimeDays,
    volumeTier: calc.volumeTier,
    destinationKey: calc.destinationKey,
    destinationLabel: calc.destinationLabel,
  };
}
