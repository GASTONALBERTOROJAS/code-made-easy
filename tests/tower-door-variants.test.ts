import test from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_TOWER_DOOR_VARIANTS,
  buildTowerDoorTemplateSheetData,
  parseTowerDoorPricelistRows,
  resolveTowerDoorVariantFromTco,
  type TowerDoorTemplateRowInput,
} from "../src/lib/tower-door-variants";
import {
  resolveMaterialCostForTower,
  type CatalogPricelistOption,
} from "../src/lib/internals-assignment-engine";

test("canonical Tower Door catalog contains exactly 14 TS & TCS variants and excludes Concrete", () => {
  assert.equal(CANONICAL_TOWER_DOOR_VARIANTS.length, 14);
  assert.equal(
    CANONICAL_TOWER_DOOR_VARIANTS.some((v) => v.canonicalLabel.toLowerCase().includes("concrete")),
    false
  );
  assert.equal(
    CANONICAL_TOWER_DOOR_VARIANTS.filter((v) => v.towerScope === "Steel Only").every((v) => v.securityClass === "RC4"),
    true
  );
});

test("resolveTowerDoorVariantFromTco normalizes real TCO strings and fails closed on missing/concrete/incompatible specs", () => {
  const a1 = resolveTowerDoorVariantFromTco(
    "Tower door variant Steel & NX hybrid tower: A1 - RC2, panic handle, single lock",
    "Tower N149/5.X IECS TCS164-01 (N21) TiN 50HZ NCV"
  );
  assert.equal(a1.status, "resolved");
  assert.equal(a1.variantCode, "A1");

  const c2Steel = resolveTowerDoorVariantFromTco(
    "Tower door variant Steel tower: C2 - RC4, horizontal panic bar, single lock",
    "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV"
  );
  assert.equal(c2Steel.status, "resolved");
  assert.equal(c2Steel.variantCode, "C2");

  // RC4 on TCS hybrid tower must flag conflict
  const c2Tcs = resolveTowerDoorVariantFromTco(
    "Tower door variant C2 - RC4, horizontal panic bar, single lock",
    "Tower N175/6.X IECS TCS179N-00 TiN 50HZ NCV"
  );
  assert.equal(c2Tcs.status, "incompatible_tcs_rc4");
  assert.equal(c2Tcs.variantCode, "C2");

  // Hybrid Bögl standard & optional
  const boglStd = resolveTowerDoorVariantFromTco(
    "Tower door variant Hybrid tower (Bögl) standard door: RC2, panic handle, single lock",
    "Tower N149/5.X DIBTS TCS164-01 (N21) TiN 50HZ NCV"
  );
  assert.equal(boglStd.status, "resolved");
  assert.equal(boglStd.variantCode, "BOGL-STD");

  const boglOpt = resolveTowerDoorVariantFromTco(
    "Tower door variant Hybrid tower (Bögl) optional door: RC2, panic handle, double lock"
  );
  assert.equal(boglOpt.status, "resolved");
  assert.equal(boglOpt.variantCode, "BOGL-OPT");

  // Concrete doors out of Steel Towers scope
  assert.equal(
    resolveTowerDoorVariantFromTco("Concrete tower door, panic handle, padlock").status,
    "out_of_scope_concrete"
  );
  assert.equal(
    resolveTowerDoorVariantFromTco("Concrete tower door, reinforced, panic handle, single lock").status,
    "out_of_scope_concrete"
  );

  // Fail-closed: never invent default A1 when TCO is missing, generic fallback, or non-standard
  assert.equal(resolveTowerDoorVariantFromTco("Not specified in TCO").status, "pending_tco");
  assert.equal(resolveTowerDoorVariantFromTco("").status, "pending_tco");
  assert.equal(
    resolveTowerDoorVariantFromTco("RC2 Security Cylinder & Panic Latch (DIN EN 1627)").status,
    "pending_tco"
  );
  assert.equal(
    resolveTowerDoorVariantFromTco("Tower door variant A0 - RC1, panic handle, single lock").status,
    "unrecognized"
  );
});

test("Tower Door Excel parser supports horizontal Hugo Dreves benchmark and round-trips VEGA vertical template losslessly", () => {
  const horizontalSample: unknown[][] = [
    [
      "Tower Model",
      "Steel & NX hybrid tower: A1 - RC2, panic handle, single lock",
      "Steel tower: A2 - RC4, panic handle, single lock",
      "Steel & NX hybrid tower: C1 - RC2, horizontal panic bar, single lock",
      "Steel tower: E2 - RC4, vertical panic bar, single lock - Not available",
    ],
    ["Tower N133/4.8 IECs TS83", 1280, 2817, 1680, "Not available"],
  ];

  const hParsed = parseTowerDoorPricelistRows(horizontalSample, "EXW");
  assert.equal(hParsed.isTowerDoorFormat, true);
  assert.equal(hParsed.detectedLayout, "horizontal_benchmark");
  assert.equal(hParsed.items.length, 4);
  assert.deepEqual(hParsed.items.find((i) => i.variantCode === "A1"), {
    variantCode: "A1",
    canonicalLabel: "A1 - RC2, panic handle, single lock",
    priceEur: 1280,
    availability: "available",
    incoterm: "EXW",
  });
  assert.deepEqual(hParsed.items.find((i) => i.variantCode === "E2"), {
    variantCode: "E2",
    canonicalLabel: "E2 - RC4, vertical panic bar, single lock",
    priceEur: null,
    availability: "not_available",
    incoterm: "EXW",
  });

  // Build VEGA editable template and round-trip back through parser
  const existingMap = new Map<string, TowerDoorTemplateRowInput>([
    ["A1", { variantCode: "A1", priceEur: 1280, availability: "available", incoterm: "EXW" }],
    ["C1", { variantCode: "C1", priceEur: 1680, availability: "available", incoterm: "EXW" }],
    ["E2", { variantCode: "E2", priceEur: null, availability: "not_available", incoterm: "EXW" }],
  ]);

  const built = buildTowerDoorTemplateSheetData({
    supplierName: "Hugo Dreves",
    incoterm: "EXW",
    existingByCode: existingMap,
    generatedDate: "2026-12-11",
  });

  const vParsed = parseTowerDoorPricelistRows(built.sheetRows, "EXW");
  assert.equal(vParsed.isTowerDoorFormat, true);
  assert.equal(vParsed.detectedLayout, "vertical_template");
  // Only offered / explicitly not_available variants are returned; unquoted BOGL variants are NOT invented
  assert.equal(vParsed.items.length, 3);
  assert.equal(vParsed.items.find((i) => i.variantCode === "A1")?.priceEur, 1280);
  assert.equal(vParsed.items.find((i) => i.variantCode === "C1")?.priceEur, 1680);
  assert.equal(vParsed.items.find((i) => i.variantCode === "E2")?.availability, "not_available");
  assert.equal(vParsed.items.find((i) => i.variantCode === "BOGL-STD"), undefined);
});

test("resolveMaterialCostForTower matches Tower Door variants strictly (fail-closed on E2 Not available and unquoted Bögl)", () => {
  const hugoPl: CatalogPricelistOption = {
    id: "PL-HUGO",
    supplierId: "SUP-HUGO",
    supplierName: "Hugo Dreves",
    supplierCountry: "Germany",
    category: "Tower Door",
    year: 2027,
    round: "Final / Awarded",
    currency: "EUR",
    status: "active",
    isAwarded: true,
    awardedSow: 1,
    incoterm: "EXW",
    manufacturingSite: "Germany",
    items: [
      {
        towerModel: "A1",
        fullTowerName: "A1 - RC2, panic handle, single lock",
        componentName: "Tower Door",
        cuContentKg: 0,
        hollowPrice: 1280,
        unitPriceExw: 1280,
        fcaPrice: null,
        freightCost: 0,
        quantity: 1,
        salesPriceDapGermany: null,
        salesPriceDapSpain: null,
        salesPriceDapTurkey: null,
        salesPriceDapChina: null,
      },
      {
        towerModel: "E2",
        fullTowerName: "E2 - RC4, vertical panic bar, single lock",
        componentName: "Tower Door",
        cuContentKg: 0,
        hollowPrice: 0,
        unitPriceExw: null,
        fcaPrice: null,
        freightCost: 0,
        quantity: 1,
        salesPriceDapGermany: null,
        salesPriceDapSpain: null,
        salesPriceDapTurkey: null,
        salesPriceDapChina: null,
      },
    ],
  };

  const mA1 = resolveMaterialCostForTower(hugoPl, "A1", 8.5, "Germany");
  assert.equal(mA1.matchQuality, "exact");
  assert.equal(mA1.materialCostPerSet, 1280);
  assert.equal(mA1.incoterm, "EXW");

  const mE2 = resolveMaterialCostForTower(hugoPl, "E2", 8.5, "Germany");
  assert.equal(mE2.matchQuality, "none");
  assert.equal(mE2.materialCostPerSet, 0);

  const mBogl = resolveMaterialCostForTower(hugoPl, "BOGL-STD", 8.5, "Germany");
  assert.equal(mBogl.matchQuality, "none");
  assert.equal(mBogl.materialCostPerSet, 0);
});
