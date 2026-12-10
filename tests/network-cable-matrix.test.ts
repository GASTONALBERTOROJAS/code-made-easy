import test from "node:test";
import assert from "node:assert/strict";
import {
  parseMultiCountryPricelistRows,
  resolveCountryPriceEntry,
} from "../src/lib/internals-country-matrix";

test("multi-country parser extracts Tower, SAP-No., 15 countries + row-3 Incoterms and skips obsolete='x'", () => {
  const sampleSheet: unknown[][] = [
    [],
    ["Category", "Sub-Category", "Tower", "Length", "SAP-No.", "obsolete", "Germany", "Poland", "Spain", "Mexiko"],
    [null, null, null, null, null, null, "DAP Germany", "EXW Lapp Poland", "CPT 3K€", "EXW"],
    ["Cable", "FOC", "TS78", 83, "8039962-00", null, 263.9, 263.9, 274.456, 350.987],
    ["Cable", "FOC", "R75", 92, "8002836-00", "x", 280.5, 280.5, 291.72, 373.065],
    ["Cable", "FOC", "TCS179N-00", 198, "9020184-00", "", 475.85, 475.85, 494.884, 632.8805],
  ];

  const parsed = parseMultiCountryPricelistRows(sampleSheet);
  assert.equal(parsed.isMultiCountryFormat, true);
  assert.equal(parsed.skippedObsoleteCount, 1);
  assert.equal(parsed.items.length, 2);

  const first = parsed.items[0];
  assert.equal(first.towerModel, "TS78");
  assert.equal(first.sapCode, "8039962-00");
  assert.deepEqual(first.countryPrices["Germany"], { price: 263.9, incoterm: "DAP Germany" });
  assert.deepEqual(first.countryPrices["Poland"], { price: 263.9, incoterm: "EXW Lapp Poland" });
  assert.deepEqual(first.countryPrices["Spain"], { price: 274.46, incoterm: "CPT 3K€" });
  // Normalized "Mexiko" -> "Mexico"
  assert.deepEqual(first.countryPrices["Mexico"], { price: 350.99, incoterm: "EXW" });
});

test("resolveCountryPriceEntry resolves ISO codes and country names with exact per-country Incoterm", () => {
  const map = {
    Germany: { price: 470.7, incoterm: "DAP Germany" },
    Poland: { price: 470.7, incoterm: "EXW Lapp Poland" },
    Spain: { price: 489.53, incoterm: "CPT 3K€" },
    USA: { price: 597.79, incoterm: "DAP Indiana" },
  };

  assert.deepEqual(resolveCountryPriceEntry(map, "DE"), {
    country: "Germany",
    price: 470.7,
    incoterm: "DAP Germany",
  });
  assert.deepEqual(resolveCountryPriceEntry(map, "Spain"), {
    country: "Spain",
    price: 489.53,
    incoterm: "CPT 3K€",
  });
  assert.deepEqual(resolveCountryPriceEntry(map, "PL"), {
    country: "Poland",
    price: 470.7,
    incoterm: "EXW Lapp Poland",
  });
  assert.equal(resolveCountryPriceEntry(map, "Brazil"), null);
});
