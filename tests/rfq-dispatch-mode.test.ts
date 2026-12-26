import assert from "node:assert/strict";
import test from "node:test";
import {
  getRfqDispatchModeMeta,
  isLogisticsOnlyMode,
  mergeLogisticsSupplierNames,
  normalizeBaseManufacturerNames,
  OFFICIAL_LOGISTICS_TEAM_RECIPIENTS,
  RFQ_DISPATCH_MODE_OPTIONS,
  shouldDispatchLogisticsForRfq,
  validateTowerLogisticsRequest,
} from "../src/lib/rfq-dispatch-mode";

test("RFQ dispatch modes expose the 3 exact routing options with proper tab visibility", () => {
  assert.equal(RFQ_DISPATCH_MODE_OPTIONS.length, 3);

  const tmAndLog = getRfqDispatchModeMeta("tm_and_logistics");
  assert.equal(tmAndLog.sendsToManufacturers, true);
  assert.equal(tmAndLog.sendsToLogistics, true);
  assert.deepEqual(tmAndLog.visibleTabs, ["scope", "manufacturers", "contracts", "schedule", "tco"]);
  assert.equal(isLogisticsOnlyMode("tm_and_logistics"), false);

  const tmOnly = getRfqDispatchModeMeta("tm_only");
  assert.equal(tmOnly.sendsToManufacturers, true);
  assert.equal(tmOnly.sendsToLogistics, false);
  assert.deepEqual(tmOnly.visibleTabs, ["scope", "manufacturers", "contracts", "schedule", "tco"]);
  assert.equal(isLogisticsOnlyMode("tm_only"), false);

  const logOnly = getRfqDispatchModeMeta("logistics_only");
  assert.equal(logOnly.sendsToManufacturers, false);
  assert.equal(logOnly.sendsToLogistics, true);
  assert.deepEqual(logOnly.visibleTabs, ["scope", "manufacturers"]);
  assert.equal(isLogisticsOnlyMode("logistics_only"), true);
});

test("shouldDispatchLogisticsForRfq respects tm_only, tm_and_logistics, boolean flags, and explicit overrides", () => {
  assert.equal(shouldDispatchLogisticsForRfq("tm_and_logistics"), true);
  assert.equal(shouldDispatchLogisticsForRfq("logistics_only"), true);
  assert.equal(shouldDispatchLogisticsForRfq("tm_only"), false);
  assert.equal(shouldDispatchLogisticsForRfq(false), false);
  assert.equal(shouldDispatchLogisticsForRfq(true), true);
  assert.equal(shouldDispatchLogisticsForRfq(null), true);
  assert.equal(shouldDispatchLogisticsForRfq(true, false), false);
  assert.equal(shouldDispatchLogisticsForRfq(false, true), true);
  assert.equal(OFFICIAL_LOGISTICS_TEAM_RECIPIENTS.length, 5);
});

test("normalizeBaseManufacturerNames strips variant tags and deduplicates case-insensitively", () => {
  const normalized = normalizeBaseManufacturerNames([
    "Gesbey",
    "Gesbey [Var. B]",
    "  gesbey  ",
    "KGW",
    "KGW [Var. Alt]",
    "",
  ]);
  assert.deepEqual(normalized, ["Gesbey", "KGW"]);
});

test("mergeLogisticsSupplierNames preserves quoted rows, merges origins + RFQs, and fails closed to empty", () => {
  const merged = mergeLogisticsSupplierNames(
    [
      { supplierName: "Welcon", pricePerTower: 18500, projectTotal: 37000 },
      { supplierName: "UnquotedLegacy", pricePerTower: 0, projectTotal: 0 },
    ],
    ["Gesbey [Var. B]", "KGW"],
    ["Gesbey", "Windar"]
  );
  assert.deepEqual(merged, ["Welcon", "Gesbey", "KGW", "Windar"]);

  const empty = mergeLogisticsSupplierNames([], [], []);
  assert.deepEqual(empty, []);
});

test("validateTowerLogisticsRequest enforces project, WTG > 0, and at least one origin factory", () => {
  assert.equal(
    validateTowerLogisticsRequest({
      projectName: "",
      wtgQty: 5,
      originManufacturers: ["Gesbey"],
    }).valid,
    false
  );

  assert.equal(
    validateTowerLogisticsRequest({
      projectName: "Libental",
      wtgQty: 0,
      originManufacturers: ["Gesbey"],
    }).valid,
    false
  );

  assert.equal(
    validateTowerLogisticsRequest({
      projectName: "Libental",
      wtgQty: 10,
      originManufacturers: [],
    }).valid,
    false
  );

  const ok = validateTowerLogisticsRequest({
    projectName: "Libental",
    wtgQty: 21,
    originManufacturers: ["Gesbey", "Gesbey [Var. B]", "CSWind Turkey"],
  });
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.normalizedManufacturers, ["Gesbey", "CSWind Turkey"]);
});
