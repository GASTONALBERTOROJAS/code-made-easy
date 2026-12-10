import test from "node:test";
import assert from "node:assert/strict";
import {
  doesCategoryMatch,
  filterLogisticsContractsByCategory,
} from "../src/lib/internals-isolation";
import { isTcsTowerModel } from "../src/lib/flanges-volume-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

const SAMPLE_LOGISTICS: InternalsLogisticsContract[] = [
  {
    id: "LOG-2027-LYNXEO-DEU",
    supplyContractId: null,
    supplierName: "Lynxeo",
    category: "Supply Cable (LV)",
    logisticsProvider: "Lynxeo",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Germany & Denmark",
    originCountry: "Germany",
    destinationCountry: "Germany & Denmark",
    transitTimeWeeks: 2,
    currency: "EUR",
    exchangeRate: 1.0,
    status: "active",
    tiers: [{ id: "t1", logisticsContractId: "LOG-2027-LYNXEO-DEU", minQuantity: 1, maxQuantity: 4, costPerSet: 360, currency: "EUR" }],
  },
  {
    id: "LOG-2027-FAREAST-TUR",
    supplyContractId: null,
    supplierName: "Far East",
    category: "Supply Cable (LV)",
    logisticsProvider: "Far East",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Turkey",
    originCountry: "China",
    destinationCountry: "Turkey",
    transitTimeWeeks: 6,
    currency: "EUR",
    exchangeRate: 1.0,
    status: "active",
    tiers: [{ id: "t2", logisticsContractId: "LOG-2027-FAREAST-TUR", minQuantity: 1, maxQuantity: 4, costPerSet: 410, currency: "EUR" }],
  },
  {
    id: "LOG-2027-LEGACY-UNTAGGED",
    supplyContractId: null,
    supplierName: "Legacy Supplier",
    category: null,
    logisticsProvider: "Legacy Supplier",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Spain",
    originCountry: "Spain",
    destinationCountry: "Spain",
    transitTimeWeeks: 1,
    currency: "EUR",
    exchangeRate: 1.0,
    status: "active",
    tiers: [],
  },
];

test("fail-closed: empty category (Tower Door) returns zero logistics contracts", () => {
  const result = filterLogisticsContractsByCategory({
    contracts: SAMPLE_LOGISTICS,
    activeCategory: "Tower Door",
    inherentDestType: "to_tower_manufacturer",
    categorySupplierNames: new Set<string>(),
  });
  assert.equal(result.length, 0);
});

test("category isolation: supplier registered in two categories does not leak logistics across categories", () => {
  const result = filterLogisticsContractsByCategory({
    contracts: SAMPLE_LOGISTICS,
    activeCategory: "Tower Door",
    inherentDestType: "to_tower_manufacturer",
    // Even if Lynxeo were also registered under Tower Door, LV-Cable logistics must not appear
    categorySupplierNames: new Set<string>(["lynxeo"]),
  });
  assert.equal(result.length, 0);
});

test("category match: Supply Cable (LV) returns only LV-Cable contracts", () => {
  const result = filterLogisticsContractsByCategory({
    contracts: SAMPLE_LOGISTICS,
    activeCategory: "Supply Cable (LV)",
    inherentDestType: "to_tower_manufacturer",
    categorySupplierNames: new Set<string>(["lynxeo", "far east"]),
  });
  assert.deepEqual(
    result.map((c) => c.id),
    ["LOG-2027-LYNXEO-DEU", "LOG-2027-FAREAST-TUR"]
  );
});

test("category alias matching supports canonical LV-Cables alias", () => {
  assert.equal(doesCategoryMatch("LV-Cables", "Supply Cable (LV)"), true);
  assert.equal(doesCategoryMatch("Supply Cable (LV)", "Tower Door"), false);
  assert.equal(doesCategoryMatch(null, "Tower Door"), false);
});

test("volume assessment invariant: Door Frames excludes TCS concrete hybrid towers", () => {
  assert.equal(isTcsTowerModel("TCS164-00"), true);
  assert.equal(isTcsTowerModel("TCS179N-00"), true);
  assert.equal(isTcsTowerModel("TS125-06"), false);
  assert.equal(isTcsTowerModel("TS105-01"), false);
});
