import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  COMPARE_STANDARD_CATEGORIES,
  computeCompareRfqMetrics,
  extractCompareOthersLines,
  formatCostDelta,
} from "../src/lib/conversion-compare";

describe("Conversion Bid Comparison (Compare Offers)", () => {
  it("includes all 5 Workshop Materials (with Painting System + Welding Parts) and extracts supplier Others lines + subtotal", () => {
    const workshop = COMPARE_STANDARD_CATEGORIES.find((c) => c.id === "workshop");
    assert.ok(workshop);
    assert.equal(workshop.keys.length, 5);
    assert.equal(workshop.keys[3], "Material - Painting System");
    assert.equal(workshop.keys[4], "Material - Welding Parts");

    const others = extractCompareOthersLines([
      { name: "Material - Oil Platform", cost: 1000 },
      { name: "Material - Welding Parts", cost: 500 },
      { name: "OTHERS", cost: 0, comments: "" }, // untouched placeholder -> ignored
      { name: "Extra grit blasting", cost: 1200, comments: "Special C5-M spec" },
      { name: "OTHERS — Winter packaging", cost: 450, comments: "Export crate" },
    ]);

    assert.equal(others.lines.length, 2);
    assert.equal(others.lines[0].label, "Extra grit blasting");
    assert.equal(others.lines[0].cost, 1200);
    assert.equal(others.lines[0].comments, "Special C5-M spec");
    assert.equal(others.lines[1].label, "Winter packaging");
    assert.equal(others.lines[1].cost, 450);
    assert.equal(others.subtotal, 1650);
  });

  it("reconciles Quoted Conversion total across standard items + Others and captures Internals TM Price deviations", () => {
    const metrics = computeCompareRfqMetrics({
      id: "RFQ-2026-099",
      project: "Libental",
      manufacturer: "Gesbey",
      status: "Cotizado",
      qty: 10,
      offeredIncoterm: "FCA",
      conversionCurrency: "USD",
      conversionExchangeRate: 1.08,
      handlingFeeRate: 0.02,
      towerTransportCost: 12000,
      conversionItems: [
        { name: "Material - Oil Platform", cost: 1000 },
        { name: "Material - Heavy Boiling Area", cost: 500 },
        { name: "Material - Painting Area", cost: 800 },
        { name: "Material - Welding Parts", cost: 400 },
        { name: "Mark-up, Profit, Overheads", cost: 2300, comments: "Firm margin" },
        { name: "Extra ultrasonic NDT", cost: 750, comments: "100% weld scan" },
      ],
      internalsContracts: [
        {
          component: "Ladder",
          contract: "3S (2027)",
          baselinePrice: 3275,
          towerManufacturerPrice: 3450,
          logisticCost: 780,
          quantity: 1,
          deliveryIncoterm: "DAP",
          comments: "Reinforced rail bracket",
        },
      ],
    });

    assert.equal(metrics.others.lines.length, 1);
    assert.equal(metrics.others.subtotal, 750);
    assert.equal(metrics.quotedConversionTotal, 5750); // 1000+500+800+400+2300 + 750
    assert.equal(metrics.internalsCost, 4230); // 3450 + 780
    assert.equal(metrics.internalsDeviations.length, 1);
    assert.equal(metrics.internalsDeviations[0].priceDeviationEur, 175);
    assert.equal(metrics.internalsDeviations[0].deviationReason, "Reinforced rail bracket");
    assert.equal(metrics.conversionCurrency, "USD");
    assert.equal(metrics.conversionExchangeRate, 1.08);
  });

  it("computes deltas safely without Infinity% when minimum value is 0", () => {
    assert.equal(formatCostDelta(100, 100), null);
    assert.deepEqual(formatCostDelta(1250, 1000), { diffEur: 250, pct: 25 });
    assert.deepEqual(formatCostDelta(500, 0), { diffEur: 500, pct: null });
  });

  it("classifies TM Additional Logistics under Logistics & Landed Cost without inflating Conversion or Tower Cost", () => {
    const metrics = computeCompareRfqMetrics({
      id: "RFQ-2026-105",
      project: "Libental",
      manufacturer: "Gesbey",
      status: "Cotizado",
      qty: 10,
      handlingFeeRate: 0.02,
      towerTransportCost: 12000,
      conversionItems: [
        { name: "Material - Painting Area", cost: 10000 },
        { name: "Mark-up, Profit, Overheads", cost: 5000 },
      ],
      additionalCosts: [
        {
          id: "log-1",
          itemNumber: 1,
          category: "logistics",
          description: "Port crane & special loading",
          costPerTower: 3200,
        },
        {
          id: "opt-1",
          itemNumber: 2,
          category: "other",
          description: "Optional extra warranty",
          costPerTower: 1500,
        },
      ],
    });

    // Conversion stays strictly pure (10,000 + 5,000 = 15,000) — never includes logistics or optional items
    assert.equal(metrics.quotedConversionTotal, 15000);
    assert.equal(metrics.towerCost, 15000);
    // Additional Logistics is classified under Logistics and included in Total Landed Cost
    assert.equal(metrics.additionalLogisticsCost, 3200);
    assert.equal(metrics.totalLogisticsCost, 15200); // 12,000 + 3,200
    assert.equal(metrics.totalLandedCost, 30200); // 15,000 + 15,200 (excludes 1,500 optional)
    assert.equal(metrics.additionalCostsSummary.otherPerTower, 1500);
  });
});
