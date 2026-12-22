import type { DeliveryDestinationType, InternalsLogisticsContract } from "./types";

const INTERNALS_CATEGORY_ALIASES: Record<string, string[]> = {
  "Supply Cable (LV)": ["Supply Cable (LV)", "Supply (LV) Cable", "LV-Cables", "SUPPLY (LV) CABLE"],
  "Power Cable (MV)": [
    "Power Cable (MV)",
    "Power (MV) Cable",
    "Power (MV) Cable         **Nordex's scope**",
    "Power Cables",
    "MV-Cables",
    "POWER (MV) CABLE",
  ],
  "Powercable Clamps": ["Powercable Clamps", "Cable Clamps", "CABLE CLAMPS"],
  "Anchor Cage": ["Anchor Cage", "ANCHOR CAGE"],
  "Tower Bolts": ["Tower Bolts", "TOWER BOLTS"],
  "Service Lift": ["Service Lift", "SERVICE LIFT"],
  Ladder: ["Ladder", "Ladder incl. Fall Arrest", "LADDER", "LADDER INCL. FALL ARREST"],
  "Interior Mechanical Internals": [
    "Interior Mechanical Internals",
    "Mech. Internals",
    "Mechanical Internals",
    "MECH. INTERNALS",
  ],
  "Network Cable": ["Network Cable", "NETWORK CABLE"],
  "Small Parts": ["Small Parts", "Small Items", "SMALL PARTS", "SMALL ITEMS"],
  Tarpaulins: ["Tarpaulins", "TARPAULINS"],
  "Tower Door": ["Tower Door", "Door Frame", "DOOR FRAME", "TOWER DOOR"],
  "Tower Lighting": ["Tower Lighting", "Lighting", "TOWER LIGHTING"],
  "Tower Aviation Light": ["Tower Aviation Light", "Aviation Light", "TOWER AVIATION LIGHT"],
  Damper: ["Damper", "DAMPER"],
  "Ventilation System": ["Ventilation System", "VENTILATION SYSTEM"],
  "Converter Cooler": ["Converter Cooler", "CONVERTER COOLER"],
  "Fire Detection System": ["Fire Detection System", "OPTION: Fire Detection System", "FIRE DETECTION SYSTEM"],
};

export function getInternalsCategoryAliases(category: string): string[] {
  return INTERNALS_CATEGORY_ALIASES[category] || [category];
}

export function doesCategoryMatch(
  candidateCategory: string | null | undefined,
  activeCategory: string
): boolean {
  if (!candidateCategory || !candidateCategory.trim()) return false;
  const normCandidate = candidateCategory.trim().toLowerCase();
  const aliases = getInternalsCategoryAliases(activeCategory).map((a) => a.trim().toLowerCase());
  return normCandidate === activeCategory.trim().toLowerCase() || aliases.includes(normCandidate);
}

export interface FilterLogisticsInput {
  contracts: InternalsLogisticsContract[];
  activeCategory: string;
  inherentDestType: DeliveryDestinationType;
  categorySupplierNames: Set<string>;
  searchQuery?: string;
}

/**
 * Strictly fail-closed filter for Internals Logistics Agreements.
 * - Never falls back to showing agreements from other categories when a category is empty.
 * - If a contract specifies `category`, it must match `activeCategory` (or its canonical aliases).
 * - Legacy contracts without `category` only appear when `categorySupplierNames` is non-empty
 *   and explicitly matches the contract supplier.
 */
export function filterLogisticsContractsByCategory({
  contracts,
  activeCategory,
  inherentDestType,
  categorySupplierNames,
  searchQuery = "",
}: FilterLogisticsInput): InternalsLogisticsContract[] {
  const search = searchQuery.trim().toLowerCase();

  return contracts.filter((c) => {
    const cSup = (c.supplierName || "").trim().toLowerCase();

    if (
      search &&
      !c.id.toLowerCase().includes(search) &&
      !cSup.includes(search) &&
      !(c.logisticsProvider || "").toLowerCase().includes(search) &&
      !(c.destinationName || "").toLowerCase().includes(search) &&
      !(c.destinationCountry || "").toLowerCase().includes(search) &&
      !(c.notes || "").toLowerCase().includes(search)
    ) {
      return false;
    }

    if (c.deliveryDestinationType !== inherentDestType) {
      return false;
    }

    if (c.category && c.category.trim().length > 0) {
      return doesCategoryMatch(c.category, activeCategory);
    }

    if (categorySupplierNames.size === 0) {
      return false;
    }

    return (
      categorySupplierNames.has(cSup) ||
      Array.from(categorySupplierNames).some((name) => cSup.includes(name) || name.includes(cSup))
    );
  });
}
