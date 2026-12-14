import test from "node:test";
import assert from "node:assert/strict";
import {
  buildServiceLiftSupplierTemplateData,
  computeServiceLiftConfiguredPrice,
  matchMasterScheduleTowerToLiftRow,
  parseServiceLiftSupplierTemplateRows,
  parseSpacedEuroNumber,
  type ServiceLiftExcelSourceRow,
  type ServiceLiftPriceConfig,
} from "../src/lib/service-lift-configs";

test("parseSpacedEuroNumber parses European numbers containing stray internal whitespace and currency symbols", () => {
  assert.equal(parseSpacedEuroNumber("1 .778,97"), 1778.97);
  assert.equal(parseSpacedEuroNumber("1 .006,15"), 1006.15);
  assert.equal(parseSpacedEuroNumber("8 25,08"), 825.08);
  assert.equal(parseSpacedEuroNumber("7.168,60 €"), 7168.6);
  assert.equal(parseSpacedEuroNumber("7,352.74\u00a0"), 7352.74);
  assert.equal(parseSpacedEuroNumber(""), null);
  assert.equal(parseSpacedEuroNumber("-"), null);
  assert.equal(parseSpacedEuroNumber(0), null);
});

test("computeServiceLiftConfiguredPrice sums active norm + add-ons and fails closed when base norm is not offered", () => {
  const hailoConfig: ServiceLiftPriceConfig = {
    baseStandard: 6950.0,
    baseEn8144: 7352.74,
    signalingAndSound: 126.86,
    emergencyPullCord: 1778.97,
    callFunction: 1006.15,
  };

  const enBaseOnly = computeServiceLiftConfiguredPrice(hailoConfig, "en81_44", []);
  assert.equal(enBaseOnly.isOffered, true);
  assert.equal(enBaseOnly.totalPrice, 7352.74);
  assert.equal(enBaseOnly.addonsTotal, 0);

  const enWithAllAddons = computeServiceLiftConfiguredPrice(hailoConfig, "en81_44", [
    "signalingAndSound",
    "emergencyPullCord",
    "callFunction",
  ]);
  assert.equal(enWithAllAddons.isOffered, true);
  assert.equal(enWithAllAddons.addonsTotal, 2911.98);
  assert.equal(enWithAllAddons.totalPrice, 10264.72);
  assert.deepEqual(enWithAllAddons.missingAddons, []);

  const threeSConfig: ServiceLiftPriceConfig = {
    baseStandard: null,
    baseEn8144: 7100.0,
    signalingAndSound: null,
    emergencyPullCord: 350.0,
    callFunction: 680.0,
  };

  // Fail-closed when Standard norm is selected on a tower where 3S only offers EN81-44
  const stdMissing = computeServiceLiftConfiguredPrice(threeSConfig, "standard", [
    "emergencyPullCord",
  ]);
  assert.equal(stdMissing.isOffered, false);
  assert.equal(stdMissing.totalPrice, 0);

  // Reports missing Signaling & Sound add-on explicitly rather than pretending it is 0 EUR included
  const enThreeS = computeServiceLiftConfiguredPrice(threeSConfig, "en81_44", [
    "signalingAndSound",
    "emergencyPullCord",
  ]);
  assert.equal(enThreeS.isOffered, true);
  assert.equal(enThreeS.totalPrice, 7450.0);
  assert.deepEqual(enThreeS.missingAddons, ["signalingAndSound"]);
});

test("matchMasterScheduleTowerToLiftRow preserves NCV vs CCV (+450 EUR) pricing and fails closed for absent families", () => {
  const sourceRows: ServiceLiftExcelSourceRow[] = [
    {
      fullName: "Tower N163/6.X IECS TS105 50HZ NCV",
      shortTower: "TS105",
      frequency: "50HZ",
      climate: "NCV",
      liftPrices: {
        baseStandard: 6900,
        baseEn8144: 7352.74,
        signalingAndSound: 126.86,
        emergencyPullCord: 1778.97,
        callFunction: 1006.15,
      },
    },
    {
      fullName: "Tower N163/6.X IECS TS105 50HZ CCV",
      shortTower: "TS105",
      frequency: "50HZ",
      climate: "CCV",
      liftPrices: {
        baseStandard: 7350,
        baseEn8144: 7802.74,
        signalingAndSound: 126.86,
        emergencyPullCord: 1778.97,
        callFunction: 1006.15,
      },
    },
  ];

  const ncvMatch = matchMasterScheduleTowerToLiftRow(
    { shortTower: "TS105-01", fullTower: "Tower N163/6.X IECS TS105-01 50HZ NCV" },
    sourceRows
  );
  assert.equal(ncvMatch?.liftPrices.baseEn8144, 7352.74);

  const ccvMatch = matchMasterScheduleTowerToLiftRow(
    { shortTower: "TS105-01", fullTower: "Tower N163/6.X IECS TS105-01 50HZ CCV" },
    sourceRows
  );
  assert.equal(ccvMatch?.liftPrices.baseEn8144, 7802.74);

  const absentMatch = matchMasterScheduleTowerToLiftRow(
    { shortTower: "TS999-00", fullTower: "Tower N175/6.X IECS TS999-00 50HZ NCV" },
    sourceRows
  );
  assert.equal(absentMatch, null);
});

test("buildServiceLiftSupplierTemplateData round-trips losslessly through parseServiceLiftSupplierTemplateRows", () => {
  const exported = buildServiceLiftSupplierTemplateData({
    supplierName: "Hailo Wind Systems GmbH & Co. KG",
    incoterm: "FCA",
    rows: [
      {
        fullTowerName: "Tower N163/6.X IECS TS105 50HZ NCV",
        incoterm: "FCA",
        liftPrices: {
          baseStandard: 6900,
          baseEn8144: 7352.74,
          signalingAndSound: 126.86,
          emergencyPullCord: 1778.97,
          callFunction: 1006.15,
        },
      },
    ],
  });

  const parsed = parseServiceLiftSupplierTemplateRows(exported.sheetRows, "FCA");
  assert.equal(parsed.isServiceLiftFormat, true);
  assert.equal(parsed.items.length, 1);
  assert.deepEqual(parsed.items[0], {
    towerModel: "Tower N163/6.X IECS TS105 50HZ NCV",
    fullTowerName: "Tower N163/6.X IECS TS105 50HZ NCV",
    incoterm: "FCA",
    liftPrices: {
      baseStandard: 6900,
      baseEn8144: 7352.74,
      signalingAndSound: 126.86,
      emergencyPullCord: 1778.97,
      callFunction: 1006.15,
    },
  });
});
