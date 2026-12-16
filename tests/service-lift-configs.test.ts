import test from "node:test";
import assert from "node:assert/strict";
import {
  buildServiceLiftSupplierTemplateData,
  computeServiceLiftConfiguredPrice,
  extractNormalizedTcoServiceLiftOptions,
  matchMasterScheduleTowerToLiftRow,
  normalizeTcoServiceLiftOption,
  normalizeTcoServiceLiftSupplier,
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

test("computeServiceLiftConfiguredPrice matches exact normalized country options and isolates country add-ons", () => {
  const hailoConfig: ServiceLiftPriceConfig = {
    baseStandard: 6950.0,
    baseEn8144: 7352.74,
    countryBases: {
      "United States": 22711.52,
      Australia: null,
      "New Zealand": null,
    },
    signalingAndSound: 126.86,
    emergencyPullCord: 1778.97,
    callFunction: 1006.15,
    countryAddons: {
      "United States": null,
      Australia: null,
      "New Zealand": null,
    },
  };

  const enWithAllAddons = computeServiceLiftConfiguredPrice(hailoConfig, "en81_44", [
    "signalingAndSound",
    "emergencyPullCord",
    "callFunction",
  ]);
  assert.equal(enWithAllAddons.isOffered, true);
  assert.equal(enWithAllAddons.addonsTotal, 2911.98);
  assert.equal(enWithAllAddons.totalPrice, 10264.72);

  // United States option does not mix European add-ons when United States add-ons are empty
  const usWithAddonsRequested = computeServiceLiftConfiguredPrice(
    hailoConfig,
    "United States",
    ["signalingAndSound", "emergencyPullCord"]
  );
  assert.equal(usWithAddonsRequested.isOffered, true);
  assert.equal(usWithAddonsRequested.addonsTotal, 0);
  assert.equal(usWithAddonsRequested.totalPrice, 22711.52);
  assert.deepEqual(usWithAddonsRequested.missingAddons, [
    "signalingAndSound",
    "emergencyPullCord",
  ]);

  const auMissing = computeServiceLiftConfiguredPrice(hailoConfig, "Australia", []);
  assert.equal(auMissing.isOffered, false);
  assert.equal(auMissing.totalPrice, 0);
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

test("buildServiceLiftSupplierTemplateData round-trips normalized country columns (United States, Australia, New Zealand)", () => {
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
          countryBases: {
            "United States": 22711.52,
            Australia: null,
            "New Zealand": null,
          },
          signalingAndSound: 126.86,
          emergencyPullCord: 1457.28,
          callFunction: 855.23,
          countryAddons: {
            "United States": null,
            Australia: null,
            "New Zealand": null,
          },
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
      countryBases: {
        "United States": 22711.52,
        Australia: null,
        "New Zealand": null,
      },
      signalingAndSound: 126.86,
      emergencyPullCord: 1457.28,
      callFunction: 855.23,
      countryAddons: {
        "United States": null,
        Australia: null,
        "New Zealand": null,
      },
    },
  });
});

test("resolveServiceLiftConfigForProject performs exact 1-to-1 Master Schedule Country match", () => {
  const spainTcoRes = resolveServiceLiftConfigForProject("Spain", {
    elevatorSpec: "Comments: Lift supplier must be Hailo, since existing WF equipped with it.",
    activeOptionNames: [
      "Tower service lift option emergency pull chord",
      "Tower service lift option “Call function” control panel bottom & top",
    ],
  });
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
          countryBases: {
            "United States": 22711.52,
            Australia: null,
            "New Zealand": null,
          },
          signalingAndSound: 126.86,
          emergencyPullCord: 1457.28,
          callFunction: 855.23,
          countryAddons: {
            "United States": null,
            Australia: null,
            "New Zealand": null,
          },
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
          countryBases: {
            "United States": null,
            Australia: 7168.6,
            "New Zealand": 7168.6,
          },
          signalingAndSound: 126.86,
          emergencyPullCord: 1216.0,
          callFunction: 764.69,
          countryAddons: {
            "United States": null,
            Australia: {
              signalingAndSound: 126.86,
              emergencyPullCord: 1216.0,
              callFunction: 764.69,
            },
            "New Zealand": {
              signalingAndSound: 126.86,
              emergencyPullCord: 1216.0,
              callFunction: 764.69,
            },
          },
        },
      },
    ],
  };

  // Exact match for "United States"
  const usRes = resolveServiceLiftConfigForProject("United States", null);
  assert.equal(usRes.normMode, "United States");
  const hailoUs = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N163/5.X IECS TS125-06 TiN 60HZ CCV",
    normMode: usRes.normMode,
    addons: usRes.addons,
  });
  assert.equal(hailoUs.materialCostPerSet, 22711.52);

  // Exact match for "New Zealand" and "Australia"
  const nzRes = resolveServiceLiftConfigForProject("New Zealand", null);
  assert.equal(nzRes.normMode, "New Zealand");
  const auRes = resolveServiceLiftConfigForProject("Australia", null);
  assert.equal(auRes.normMode, "Australia");

  const hailoNz = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N133/4800 IECS TS90-00 TiN 50HZ NCV",
    normMode: nzRes.normMode,
    addons: [],
  });
  assert.equal(hailoNz.materialCostPerSet, 7168.6);

  const hailoAu = resolveServiceLiftMaterialCostForTower({
    pricelist: hailoPl,
    towerModel: "Tower N133/4800 IECS TS90-00 TiN 50HZ NCV",
    normMode: auRes.normMode,
    addons: [],
  });
  assert.equal(hailoAu.materialCostPerSet, 7168.6);
});

test("TCO Service Lift option and supplier normalizers produce exact 1-to-1 canonical labels", () => {
  assert.equal(
    normalizeTcoServiceLiftOption("Tower service lift option signaling & sound"),
    "Signaling & Sound"
  );
  assert.equal(normalizeTcoServiceLiftOption("signal & sound"), "Signaling & Sound");
  assert.equal(
    normalizeTcoServiceLiftOption("Tower service lift option emergency pull chord"),
    "Emergency Pull Cord"
  );
  assert.equal(normalizeTcoServiceLiftOption("emergency pull cord"), "Emergency Pull Cord");
  assert.equal(
    normalizeTcoServiceLiftOption('Tower service lift option “Call function” control panel bottom & top'),
    "Call Function (Bottom & Top)"
  );
  assert.equal(
    normalizeTcoServiceLiftOption('call function" control panel bottom & top'),
    "Call Function (Bottom & Top)"
  );
  assert.equal(normalizeTcoServiceLiftOption("Fire detection system (tower & nacelle)"), null);

  assert.deepEqual(extractNormalizedTcoServiceLiftOptions([]), ["None"]);
  assert.deepEqual(
    extractNormalizedTcoServiceLiftOptions([
      "Tower service lift option “Call function” control panel bottom",
      "Tower service lift option “Call function” control panel top",
      "Tower service lift option signaling & sound",
    ]),
    ["Signaling & Sound", "Call Function (Bottom & Top)"]
  );

  assert.equal(normalizeTcoServiceLiftSupplier("Lift supplier Hailo"), "Hailo");
  assert.equal(normalizeTcoServiceLiftSupplier("Lift supplier 3S"), "3S");
  assert.equal(normalizeTcoServiceLiftSupplier("Lift supplier indifferent"), "Indifferent");
  assert.equal(
    normalizeTcoServiceLiftSupplier("Service lift will be supplied by Procurement NA, sent to the site, and installed by the customer."),
    "Customer Scope"
  );
  assert.equal(
    normalizeTcoServiceLiftSupplier("Lift supplier Jaso (concrete tower, except BR)"),
    "Concrete (Out of Scope)"
  );
});
