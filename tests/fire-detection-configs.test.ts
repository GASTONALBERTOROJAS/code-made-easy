import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFireDetectionTemplateData,
  computeFireSystemConfiguredPrice,
  isFireDetectionSheet,
  normalizeTcoFireSystemSelection,
  parseFireDetectionSheet,
  type FireSystemPriceConfig,
} from "../src/lib/fire-detection-configs";

test("computes A, B, Both (A+B), and None prices strictly (fail-closed)", () => {
  const fullQuote: FireSystemPriceConfig = {
    detectionSapNo: "8001111-00",
    detectionPriceEur: 420.5,
    extinctionSapNo: "8002222-00",
    extinctionPriceEur: 615.25,
  };

  const noneRes = computeFireSystemConfiguredPrice(fullQuote, "none");
  assert.equal(noneRes.available, true);
  assert.equal(noneRes.totalEur, 0);
  assert.deepEqual(noneRes.breakdown, []);

  const detRes = computeFireSystemConfiguredPrice(fullQuote, "detection");
  assert.equal(detRes.available, true);
  assert.equal(detRes.totalEur, 420.5);
  assert.equal(detRes.breakdown[0]?.sapNo, "8001111-00");

  const extRes = computeFireSystemConfiguredPrice(fullQuote, "extinction");
  assert.equal(extRes.available, true);
  assert.equal(extRes.totalEur, 615.25);
  assert.equal(extRes.breakdown[0]?.sapNo, "8002222-00");

  const bothRes = computeFireSystemConfiguredPrice(fullQuote, "both");
  assert.equal(bothRes.available, true);
  assert.equal(bothRes.totalEur, 1035.75);
  assert.equal(bothRes.breakdown.length, 2);

  // Fail-closed when Extinction (B) is missing and customer selects Both or Extinction
  const partialQuote: FireSystemPriceConfig = {
    detectionSapNo: "8001111-00",
    detectionPriceEur: 420.5,
    extinctionSapNo: null,
    extinctionPriceEur: null,
  };
  assert.equal(computeFireSystemConfiguredPrice(partialQuote, "extinction").available, false);
  assert.equal(computeFireSystemConfiguredPrice(partialQuote, "both").available, false);
  assert.equal(computeFireSystemConfiguredPrice(partialQuote, "detection").available, true);
});

test("builds Fire Detection & Extinction Excel template and round-trips losslessly", () => {
  const sheetRows = buildFireDetectionTemplateData({
    supplierName: "Henning Fire Supplier",
    defaultIncoterm: "EXW",
    rows: [
      {
        towerModel: "Tower N163/6.X IECS TS118-01 TiN 50HZ NCV",
        incoterm: "EXW",
        fireSystemPrices: {
          detectionSapNo: "8009001-00",
          detectionPriceEur: 350.4,
          extinctionSapNo: "8009002-00",
          extinctionPriceEur: 499.6,
        },
      },
      {
        towerModel: "Tower N175/6.X IECS TCS179B-01 TiN 50HZ NCV",
        incoterm: "EXW",
        fireSystemPrices: null,
      },
    ],
  });

  assert.equal(isFireDetectionSheet(sheetRows), true);
  const parsed = parseFireDetectionSheet(sheetRows, "EXW");
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].towerModel, "Tower N163/6.X IECS TS118-01 TiN 50HZ NCV");
  assert.equal(parsed[0].incoterm, "EXW");
  assert.equal(parsed[0].fireSystemPrices.detectionSapNo, "8009001-00");
  assert.equal(parsed[0].fireSystemPrices.detectionPriceEur, 350.4);
  assert.equal(parsed[0].fireSystemPrices.extinctionSapNo, "8009002-00");
  assert.equal(parsed[0].fireSystemPrices.extinctionPriceEur, 499.6);
});

test("normalizes TCO Fire Detection / Extinction strings", () => {
  assert.equal(normalizeTcoFireSystemSelection("None"), "none");
  assert.equal(normalizeTcoFireSystemSelection("Fire detection system"), "detection");
  assert.equal(normalizeTcoFireSystemSelection("Fire extinction system"), "extinction");
  assert.equal(normalizeTcoFireSystemSelection("Both (Detection + Extinction)"), "both");
  assert.equal(normalizeTcoFireSystemSelection(""), null);
});
