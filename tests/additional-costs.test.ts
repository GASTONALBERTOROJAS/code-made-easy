import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_ADDITIONAL_COST_LINES,
  sanitizeAdditionalCosts,
  summarizeAdditionalCosts,
} from "../src/lib/additional-costs";

describe("Supplier Additional / Optional Costs (Module 7)", () => {
  it("caps rows strictly at 10 items, numbers them 1..10, and strips blank rows on submit", () => {
    assert.equal(MAX_ADDITIONAL_COST_LINES, 10);

    const fifteenRows = Array.from({ length: 15 }, (_, idx) => ({
      id: `r-${idx + 1}`,
      description: `Optional item #${idx + 1}`,
      costPerTower: 100 * (idx + 1),
      notes: idx === 0 ? "FAS proposed" : "",
    }));

    const sanitized = sanitizeAdditionalCosts(fifteenRows);
    assert.equal(sanitized.length, 10);
    assert.equal(sanitized[0].itemNumber, 1);
    assert.equal(sanitized[0].notes, "FAS proposed");
    assert.equal(sanitized[9].itemNumber, 10);
    assert.equal(sanitized[9].costPerTower, 1000);

    // Blank rows removed when keepEmpty is false
    const withBlanks = sanitizeAdditionalCosts([
      { description: "", costPerTower: 0, notes: "" },
      { description: "Optional storage", costPerTower: 450, notes: "3 months free" },
    ]);
    assert.equal(withBlanks.length, 1);
    assert.equal(withBlanks[0].itemNumber, 1);
    assert.equal(withBlanks[0].description, "Optional storage");
  });

  it("computes exact totals per tower and per full project", () => {
    const items = sanitizeAdditionalCosts([
      { description: "C4/C5 Painting upgrade", costPerTower: 1250.5, notes: "Marine" },
      { description: "Optional storage > 3 months", costPerTower: 320, notes: "Per month" },
    ]);

    const summary = summarizeAdditionalCosts(items, 21);
    assert.equal(summary.count, 2);
    assert.equal(summary.totalPerTower, 1570.5);
    assert.equal(summary.totalPerProject, 32980.5);

    const empty = summarizeAdditionalCosts([], 21);
    assert.equal(empty.count, 0);
    assert.equal(empty.totalPerTower, 0);
    assert.equal(empty.totalPerProject, 0);
    assert.equal(empty.logisticsPerTower, 0);
    assert.equal(empty.otherPerTower, 0);
  });

  it("classifies Additional Logistics separately from Other/Optional costs and defaults legacy items safely", () => {
    const items = sanitizeAdditionalCosts([
      {
        category: "logistics",
        description: "Port marshalling & barge loading",
        costPerTower: 2400,
        notes: "FAS port requirement",
      },
      {
        category: "logistics",
        description: "Extra yard storage (>3 months)",
        costPerTower: 600,
      },
      {
        // Legacy item without category defaults to "other"
        description: "Optional spare paint kit",
        costPerTower: 450,
      },
    ]);

    assert.equal(items[0].category, "logistics");
    assert.equal(items[1].category, "logistics");
    assert.equal(items[2].category, "other");

    const summary = summarizeAdditionalCosts(items, 10);
    assert.equal(summary.logisticsCount, 2);
    assert.equal(summary.logisticsPerTower, 3000);
    assert.equal(summary.logisticsPerProject, 30000);
    assert.equal(summary.otherCount, 1);
    assert.equal(summary.otherPerTower, 450);
    assert.equal(summary.otherPerProject, 4500);
    assert.equal(summary.totalPerTower, 3450);
    assert.equal(summary.totalPerProject, 34500);
  });
});
