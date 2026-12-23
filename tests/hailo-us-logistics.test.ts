import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseFixedPackagingUsd,
  parseMinQtyQuoteRequired,
  simulateLogisticsContractCost,
} from "../src/lib/ladder-logistics";
import {
  resolveLogisticsAgreementForLot,
  type CatalogLogisticsAgreement,
} from "../src/lib/internals-assignment-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

function assertClose(actual: number | null | undefined, expected: number, eps = 0.01) {
  assert.ok(actual !== null && actual !== undefined, `Expected near ${expected}, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= eps, `Expected ${actual} within ${eps} of ${expected}`);
}

describe("Hailo US Lift & Ladder Logistics (USD, Buyer FX, <17 manual quote)", () => {
  const vnSeaLift: InternalsLogisticsContract = {
    id: "LOG-2027-HAILO-US-LIFT-VN-CSWIND",
    supplyContractId: null,
    supplierName: "Hailo",
    category: "Service Lift",
    logisticsProvider: "Hailo USA",
    incoterm: "CIF",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "CSWind Vietnam — Ho Chi Minh Port",
    originCountry: "USA",
    destinationCountry: "Vietnam",
    transitTimeWeeks: null,
    currency: "USD",
    exchangeRate: 1,
    status: "active",
    notes:
      "Region: Asia-Pacific | Variant: US Lift (CIF Port · +TM inland) | min_qty_quote_required=17 | packaging_usd=1229.00",
    tiers: [
      {
        id: "vn-17",
        logisticsContractId: "LOG-2027-HAILO-US-LIFT-VN-CSWIND",
        minQuantity: 17,
        maxQuantity: null,
        costPerSet: 282.3529,
        currency: "USD",
        notes: "shipment_usd=4800.00",
      },
    ],
  };

  const arcosaLift: InternalsLogisticsContract = {
    id: "LOG-2027-HAILO-US-LIFT-US-ARCOSA",
    supplyContractId: null,
    supplierName: "Hailo",
    category: "Service Lift",
    logisticsProvider: "Hailo USA",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Arcosa — Dallas TX",
    originCountry: "USA",
    destinationCountry: "United States",
    transitTimeWeeks: null,
    currency: "USD",
    exchangeRate: 1,
    status: "active",
    notes: "Region: Americas | Variant: US Lift (Truck)",
    tiers: [1, 2, 3, 4, 5, 6, 7].map((q) => ({
      id: `arc-lift-${q}`,
      logisticsContractId: "LOG-2027-HAILO-US-LIFT-US-ARCOSA",
      minQuantity: q,
      maxQuantity: q === 7 ? null : q,
      costPerSet: Number((3400 / q).toFixed(4)),
      currency: "USD",
      notes: "shipment_usd=3400.00",
    })),
  };

  const arcosaLadder: InternalsLogisticsContract = {
    id: "LOG-2027-HAILO-US-LADDER-US-ARCOSA",
    supplyContractId: null,
    supplierName: "Hailo",
    category: "Ladder",
    logisticsProvider: "Hailo USA",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: "Arcosa — Dallas TX",
    originCountry: "USA",
    destinationCountry: "United States",
    transitTimeWeeks: null,
    currency: "USD",
    exchangeRate: 1,
    status: "active",
    notes: "Region: Americas | Variant: Without fall arrest rail",
    tiers: Array.from({ length: 15 }, (_, idx) => {
      const q = idx + 1;
      return {
        id: `arc-lad-${q}`,
        logisticsContractId: "LOG-2027-HAILO-US-LADDER-US-ARCOSA",
        minQuantity: q,
        maxQuantity: q === 15 ? null : q,
        costPerSet: Number((3400 / q).toFixed(4)),
        currency: "USD",
        notes: "shipment_usd=3400.00",
      };
    }),
  };

  it("enforces fail-closed manual quote when < 17 lifts on USA -> APAC sea freight", () => {
    assert.equal(parseMinQtyQuoteRequired(vnSeaLift.notes), 17);
    assert.equal(parseFixedPackagingUsd(vnSeaLift.notes), 1229);

    const sim10 = simulateLogisticsContractCost(vnSeaLift, 10);
    assert.equal(sim10.requiresManualQuote, true);
    assert.equal(sim10.minQtyRequired, 17);
    assert.equal(sim10.unitCostEur, null);
    assert.equal(sim10.unitCostNative, null);

    // At 17+ lifts with NO buyer FX defined: keeps exact USD (282.35 + 1229 = 1511.35 USD) and does not invent EUR
    const sim17NoFx = simulateLogisticsContractCost(vnSeaLift, 17, { usdToEurRate: null });
    assert.equal(sim17NoFx.requiresManualQuote, false);
    assert.equal(sim17NoFx.needsFxRate, true);
    assert.equal(sim17NoFx.unitCostEur, null);
    assertClose(sim17NoFx.unitCostNative, 1511.35, 0.01);

    // Once buyer sets FX (e.g. 1 EUR = 1.10 USD), converts accurately
    const sim17WithFx = simulateLogisticsContractCost(vnSeaLift, 17, { usdToEurRate: 1.1 });
    assert.equal(sim17WithFx.needsFxRate, false);
    assertClose(sim17WithFx.unitCostEur, 1511.3529 / 1.1, 0.01);
  });

  it("divides US truck cost by project tower count (<7 lifts / <15 ladders) without adding 1229 USD fee", () => {
    const sim4Lifts = simulateLogisticsContractCost(arcosaLift, 4, { usdToEurRate: null });
    assert.equal(sim4Lifts.packagingNative, 0);
    assertClose(sim4Lifts.unitCostNative, 850.0, 0.01);

    const sim7Lifts = simulateLogisticsContractCost(arcosaLift, 7, { usdToEurRate: null });
    assertClose(sim7Lifts.unitCostNative, 485.71, 0.01);

    const sim10Lifts = simulateLogisticsContractCost(arcosaLift, 10, { usdToEurRate: null });
    assertClose(sim10Lifts.unitCostNative, 485.71, 0.01);

    const sim15Ladders = simulateLogisticsContractCost(arcosaLadder, 15, { usdToEurRate: null });
    assertClose(sim15Ladders.unitCostNative, 226.67, 0.01);
  });

  it("resolves Arcosa Newton/Tulsa in engine and enforces <17 manual quote fail-closed", () => {
    const toCatalog = (c: InternalsLogisticsContract): CatalogLogisticsAgreement => ({
      id: c.id,
      supplierId: "SUP-hailo",
      supplierName: c.supplierName,
      category: c.category ?? null,
      logisticsProvider: c.logisticsProvider,
      incoterm: c.incoterm,
      deliveryDestinationType: c.deliveryDestinationType,
      destinationName: c.destinationName,
      originCountry: c.originCountry ?? null,
      destinationCountry: c.destinationCountry ?? null,
      transitTimeWeeks: null,
      currency: c.currency,
      exchangeRate: 1,
      status: "active",
      notes: c.notes ?? null,
      tiers: (c.tiers || []).map((t) => ({
        id: t.id,
        minQuantity: t.minQuantity,
        maxQuantity: t.maxQuantity,
        costPerSet: t.costPerSet,
        currency: t.currency,
        notes: t.notes ?? null,
      })),
    });

    const agreements = [toCatalog(vnSeaLift), toCatalog(arcosaLift), toCatalog(arcosaLadder)];

    // Arcosa Newton (4 lifts, no FX set -> native USD 850.00)
    const rArc4 = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Arcosa Newton",
      towerManufacturerCountry: "USA",
      projectCountry: "USA",
      setsAssigned: 4,
      logisticsUsdEurRate: null,
      logisticsAgreements: agreements,
    });
    assert.equal(rArc4.found, true);
    assert.equal(rArc4.currency, "USD");
    assert.equal(rArc4.costPerSet, 850);

    // Vietnam USA Sea Freight with 12 lifts (< 17 -> fail-closed found: false)
    const rVn12 = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Vietnam",
      towerManufacturerCountry: "Vietnam",
      projectCountry: "Australia",
      setsAssigned: 12,
      logisticsUsdEurRate: 1.1,
      logisticsAgreements: agreements,
    });
    assert.equal(rVn12.found, false);

    // Vietnam USA Sea Freight with 17 lifts + buyer FX 1.10 -> EUR
    const rVn17 = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Vietnam",
      towerManufacturerCountry: "Vietnam",
      projectCountry: "Australia",
      setsAssigned: 17,
      logisticsUsdEurRate: 1.1,
      logisticsAgreements: agreements,
    });
    assert.equal(rVn17.found, true);
    assert.equal(rVn17.currency, "EUR");
    assertClose(rVn17.costPerSet, 1511.35 / 1.1, 0.02);
  });
});
