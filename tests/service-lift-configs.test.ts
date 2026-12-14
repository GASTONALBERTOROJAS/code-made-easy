import test from "node:test";
import assert from "node:assert/strict";
import {
  buildServiceLiftSupplierTemplateData,
  computeServiceLiftConfiguredPrice,
  matchMasterScheduleTowerToLiftRow,
  parseServiceLiftSupplierTemplateRows,
  parseSpacedEuroNumber,
  resolveServiceLiftConfigForProject,
  type ServiceLiftExcelSourceRow,
  type ServiceLiftPriceConfig,
} from "../src/lib/service-lift-configs";
import {
  resolveServiceLiftMaterialCostForTower,
  type CatalogPricelistOption,
} from "../src/lib/internals-assignment-engine";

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

test("computeServiceLiftConfiguredPrice sums active norm (EN81-44, Standard, US, NZ/AU) + add-ons and fails closed", () => {
  const hailoConfig: ServiceLiftPriceConfig = {
    baseStandard: 6950.0,
    baseEn8144: 7352.74,
    baseUs: 22711.52,
    baseNzAu: null,
    signalingAndSound: 126.86,
    emergencyPullCord: 1778.97,
    callFunction: 1006.15,
  };

  const enWithAllAddons = computeServiceLiftConfiguredPrice(hailoConfig, "en81_44", [
    "signalingAndSound",
    "emergencyPullCord",
    "callFunction",
  ]);
  assert.equal(enWithAllAddons.isOffered, true);
  assert.equal(enWithAllAddons.addonsTotal, 2911.98);
  assert.equal(enWithAllAddons.totalPrice, 10264.72);

  const usBase = computeServiceLiftConfiguredPrice(hailoConfig, "us", []);
  assert.equal(usBase.isOffered, true);
  assert.equal(usBase.totalPrice, 22711.52);

  const nzMissing = computeServiceLiftConfiguredPrice(hailoConfig, "nz_au", []);
  assert.equal(nzMissing.isOffered, false);
  assert.equal(nzMissing.totalPrice, 0);

  const threeSConfig: ServiceLiftPriceConfig = {
    baseStandard: null,
    baseEn8144: 7100.0,
    baseUs: null,
    baseNzAu: null,
    signalingAndSound: null,
    emergencyPullCord: 350.0,
    callFunction: 680.0,
  };

  const usThreeS = computeServiceLiftConfiguredPrice(threeSConfig, "us", []);
  assert.equal(usThreeS.isOffered, false);
  assert.equal(usThreeS.totalPrice, 0);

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

test("buildServiceLiftSupplierTemplateData round-trips all 4 base norms and 3 add-ons losslessly", () => {
  const exported = buildServiceLiftSupplierTemplateData({
    supplierName: "Hailo Wind Systems GmbH & Co. KG",
    incoterm: "FCA",
    rows: [
      {
        fullTowerName: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
        incoterm: "FCA",
        liftPrices: {
          baseStandard: null,
          baseEn8144: 8152.35,
          baseUs: 22711.52,
          baseNzAu: null,
          signalingAndSound: 126.86,
          emergencyPullCord: 1457.28,
          callFunction: 855.23,
        },
      },
    ],
  });

  const parsed = parseServiceLiftSupplierTemplateRows(exported.sheetRows, "FCA");
  assert.equal(parsed.isServiceLiftFormat, true);
  assert.equal(parsed.items.length, 1);
  assert.deepEqual(parsed.items[0], {
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    fullTowerName: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    incoterm: "FCA",
    liftPrices: {
      baseStandard: null,
      baseEn8144: 8152.35,
      baseUs: 22711.52,
      baseNzAu: null,
      signalingAndSound: 126.86,
      emergencyPullCord: 1457.28,
      callFunction: 855.23,
    },
  });
});

test("resolveServiceLiftConfigForProject & resolveServiceLiftMaterialCostForTower match tower + country + TCO options", () => {
  // 1. European project with TCO requesting Pull Cord + Call Function and mandatory Hailo
  const spainTcoRes = resolveServiceLiftConfigForProject("Spain", {
    elevatorSpec: "Comments: Lift supplier must be Hailo, since existing WF equipped with it.",
    activeOptionNames: [
      "Tower service lift option emergency pull chord",
      "Tower service lift option “Call function” control panel bottom & top",
    ],
  });
  assert.equal(spainTcoRes.status, "resolved");
  assert.equal(spainTcoRes.normMode, "en81_44");
  assert.deepEqual(spainTcoRes.addons, ["emergencyPullCord", "callFunction"]);
  assert.equal(spainTcoRes.requiredSupplierKeyword, "hailo");

  const hailoPl: CatalogPricelistOption = {
    id: "PL-2027-HAILO-SERVICE_LIFT",
    supplierId: "SUP-hailo",
    supplierName: "Hailo Wind Systems GmbH & Co. KG",
    supplierCountry: "Germany",
    category: "Service Lift",
    year: 2027,
    round: "Final",
    currency: "EUR",
    status: "active",
    isAwarded: false,
    awardedSow: 0,
    incoterm: "FCA",
    manufacturingSite: "Haiger [Germany]",
    items: [
      {
        towerModel: "TS125-06",
        fullTowerName: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
        componentName: "Service Lift",
        cuContentKg: 0,
        hollowPrice: 8152.35,
        unitPriceExw: null,
        fcaPrice: 8152.35,
        freightCost: 0,
        quantity: 1,
        salesPriceDapGermany: null,
        salesPriceDapSpain: null,
        salesPriceDapTurkey: null,
        salesPriceDapChina: null,
        liftPrices: {
          baseStandard: null,
          baseEn8144: 8152.35,
          baseUs: 22711.52,
          baseNzAu: null,
          signalingAndSound: 126.86,
          emergencyPullCord: 1457.28,
          callFunction: 855.23,
        },
      },
      {
        towerModel: "TS90-00",
        fullTowerName: "Tower N133/4800 IECS TS90-00 TiN 50HZ NCV",
        componentName: "Service Lift",
        cuContentKg: 0,
        hollowPrice: 7176.5,
        unitPriceExw: null,
        fcaPrice: 7176.5,
        freightCost: 0,
        quantity: 1,
        salesPriceDapGermany: null,
        salesPriceDapSpain: null,
        salesPriceDapTurkey: null,
        salesPriceDapChina: null,
        liftPrices: {
          baseStandard: 6338.72,
          baseEn8144: 7176.5,
          baseUs: null,
          baseNzAu: 7168.6,
          signalingAndSound: 126.86,
          emergencyPullCord: 1216.0,
          callFunction: 764.69,
        },
      },
    ],
  };

  const s3Pl: CatalogPricelistOption = {
    ...hailoPl,
    id: "PL-2027-3S-SERVICE_LIFT",
    supplierId: "SUP-3s",
    supplierName: "3S",
    supplierCountry: "China",
    items: [
      {
        ...hailoPl.items[0],
        hollowPrice: 5839.48,
        fcaPrice: 5839.48,
        liftPrices: {
          baseStandard: null,
          baseEn8144: 5839.48,
          baseUs: null,
          baseNzAu: null,
          signalingAndSound: null,
          emergencyPullCord: 350,
          callFunction: 869,
        },
      },
    ],
  };

  // Hailo gets 8152.35 + 1457.28 + 855.23 = 10464.86, while 3S is excluded by TCO supplier restriction
  const hailoQuote = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    normMode: spainTcoRes.normMode,
    addons: spainTcoRes.addons,
    requiredSupplierKeyword: spainTcoRes.requiredSupplierKeyword,
  });
  assert.equal(hailoQuote.matchQuality, "exact");
  assert.equal(hailoQuote.materialCostPerSet, 10464.86);

  const s3Excluded = resolveServiceLiftMaterialCostForTower({
    pricelist: s3Pl,
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    normMode: spainTcoRes.normMode,
    addons: spainTcoRes.addons,
    requiredSupplierKeyword: spainTcoRes.requiredSupplierKeyword,
  });
  assert.equal(s3Excluded.matchQuality, "none");
  assert.equal(s3Excluded.excludedBySupplierRestriction, true);

  // 2. United States project automatically uses US norm (22711.52 on Hailo, fail-closed none on 3S)
  const usRes = resolveServiceLiftConfigForProject("United States", null);
  assert.equal(usRes.normMode, "us");
  const hailoUs = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    normMode: usRes.normMode,
    addons: usRes.addons,
  });
  assert.equal(hailoUs.materialCostPerSet, 22711.52);

  const s3Us = resolveServiceLiftMaterialCostForTower({
    pricelist: s3Pl,
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    normMode: usRes.normMode,
    addons: usRes.addons,
  });
  assert.equal(s3Us.matchQuality, "none");

  // 3. New Zealand project on TS90-00 automatically uses NZ/AU norm (7168.60 EUR instead of 7176.50 EUR)
  const nzRes = resolveServiceLiftConfigForProject("New Zealand", null);
  assert.equal(nzRes.normMode, "nz_au");
  const hailoNz = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N133/4800 IECS TS90-00 TiN 50HZ NCV",
    normMode: nzRes.normMode,
    addons: nzRes.addons,
    allowEn8144FallbackForNzAu: nzRes.allowEn8144FallbackForNzAu,
  });
  assert.equal(hailoNz.materialCostPerSet, 7168.6);
});
