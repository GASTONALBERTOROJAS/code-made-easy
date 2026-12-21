import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNanhuaLightingWorkbookSheets,
  computeTowerLightingConfiguredPrice,
  convertNanhuaUsdToEur,
  expandNanhuaTowerTokens,
  isNanhuaLightingWorkbook,
  NANHUA_EXW_DESTINATION_KEY,
  parseNanhuaLightingWorkbook,
  resolveLightingDestinationKeyFromFilter,
  resolveLightingVolumeTier,
  resolveNanhuaDestinationKey,
  TOWER_LIGHTING_COUNTRY_GROUPS,
  type TowerLightingPriceConfig,
} from "../src/lib/tower-lighting-configs";
import {
  resolveTowerLightingMaterialCostForTower,
  type CatalogPricelistOption,
} from "../src/lib/internals-assignment-engine";

const SAMPLE_CONFIG: TowerLightingPriceConfig = {
  exwEur: 2213,
  tiers: {
    lt5: {
      fca_shanghai: { priceEur: 2225, incoterm: "FCA", leadTimeDays: 50, currency: "EUR" },
      cn_penglai_dajin: { priceEur: 2230, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      cn_lianyungang_cswind: { priceEur: 2199, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      cn_shanghai_tsp: { priceEur: 2199, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      tr_istanbul_cimtas_cswind: { priceEur: 2560, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      tr_bandirma_gesbey_ates: { priceEur: 2760, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      de_kgw_siag: { priceEur: 2477, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      id_kenertec: {
        priceEur: convertNanhuaUsdToEur(2857),
        incoterm: "DAP",
        leadTimeDays: 80,
        currency: "USD",
        originalPrice: 2857,
      },
      us_kenertec: { priceEur: 2510, incoterm: "DAP", leadTimeDays: 120, currency: "EUR" },
      mx_windar: { priceEur: 2790, incoterm: "DAP", leadTimeDays: 120, currency: "EUR" },
    },
    gte5: {
      fca_shanghai: { priceEur: 2225, incoterm: "FCA", leadTimeDays: 50, currency: "EUR" },
      cn_penglai_dajin: { priceEur: 2230, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      cn_lianyungang_cswind: { priceEur: 2199, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      cn_shanghai_tsp: { priceEur: 2199, incoterm: "DAP", leadTimeDays: 50, currency: "EUR" },
      tr_istanbul_cimtas_cswind: { priceEur: 2340, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      tr_bandirma_gesbey_ates: { priceEur: 2530, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      de_kgw_siag: { priceEur: 2277, incoterm: "DAP", leadTimeDays: 140, currency: "EUR" },
      id_kenertec: {
        priceEur: convertNanhuaUsdToEur(2648),
        incoterm: "DAP",
        leadTimeDays: 80,
        currency: "USD",
        originalPrice: 2648,
      },
      us_kenertec: { priceEur: 2310, incoterm: "DAP", leadTimeDays: 120, currency: "EUR" },
      mx_windar: { priceEur: 2650, incoterm: "DAP", leadTimeDays: 120, currency: "EUR" },
    },
  },
};

test("resolveLightingVolumeTier selects <5 vs >=5 automatically by tower count", () => {
  assert.equal(resolveLightingVolumeTier(1), "lt5");
  assert.equal(resolveLightingVolumeTier(4), "lt5");
  assert.equal(resolveLightingVolumeTier(5), "gte5");
  assert.equal(resolveLightingVolumeTier(22), "gte5");
});

test("convertNanhuaUsdToEur applies fixed Nanhua FX (6.80 / 7.87)", () => {
  assert.equal(convertNanhuaUsdToEur(2857), 2468.56);
  assert.equal(convertNanhuaUsdToEur(2648), 2287.98);
});

test("resolveNanhuaDestinationKey disambiguates Country + Tower Manufacturer routes", () => {
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Dajin", tmCountry: "China" }), "cn_penglai_dajin");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "CSWind China", tmCountry: "China" }), "cn_lianyungang_cswind");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "TSP", tmCountry: "China" }), "cn_shanghai_tsp");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Cimtas", tmCountry: "Turkey" }), "tr_istanbul_cimtas_cswind");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "CSWind TR", tmCountry: "Turkey" }), "tr_istanbul_cimtas_cswind");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Ates", tmCountry: "Turkey" }), "tr_istanbul_cimtas_cswind");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Gesbey", tmCountry: "Turkey" }), "tr_bandirma_gesbey_ates");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Kenertec", tmCountry: "Indonesia" }), "id_kenertec");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Arcosa", tmCountry: "United States" }), "us_kenertec");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "CSWind US", tmCountry: "United States" }), "us_kenertec");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Marmen", tmCountry: "United States" }), "us_kenertec");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Windar", tmCountry: "Mexico" }), "mx_windar");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Eiffage", tmCountry: "Spain" }), "es_eiffage");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "GRI", tmCountry: "Spain" }), "es_eiffage");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Windar", tmCountry: "Spain" }), "es_eiffage");
  assert.equal(resolveNanhuaDestinationKey({ tmName: "Unknown TM", tmCountry: "Brazil" }), null);
});

test("computeTowerLightingConfiguredPrice applies flat EXW and tiered DAP prices fail-closed", () => {
  const exwLt5 = computeTowerLightingConfiguredPrice(SAMPLE_CONFIG, {
    towerQty: 3,
    destinationKey: NANHUA_EXW_DESTINATION_KEY,
  });
  const exwGte5 = computeTowerLightingConfiguredPrice(SAMPLE_CONFIG, {
    towerQty: 12,
    destinationKey: NANHUA_EXW_DESTINATION_KEY,
  });
  assert.equal(exwLt5.available, true);
  assert.equal(exwLt5.priceEur, 2213);
  assert.equal(exwGte5.priceEur, 2213);
  assert.equal(exwGte5.incoterm, "EXW");

  const deLt5 = computeTowerLightingConfiguredPrice(SAMPLE_CONFIG, {
    towerQty: 4,
    tmName: "KGW",
    tmCountry: "Germany",
  });
  assert.equal(deLt5.available, true);
  assert.equal(deLt5.volumeTier, "lt5");
  assert.equal(deLt5.priceEur, 2477);
  assert.equal(deLt5.leadTimeDays, 140);

  const deGte5 = computeTowerLightingConfiguredPrice(SAMPLE_CONFIG, {
    towerQty: 5,
    tmName: "SIAG",
    tmCountry: "Germany",
  });
  assert.equal(deGte5.available, true);
  assert.equal(deGte5.volumeTier, "gte5");
  assert.equal(deGte5.priceEur, 2277);

  // Unquoted destination fails closed
  const missing = computeTowerLightingConfiguredPrice(SAMPLE_CONFIG, {
    towerQty: 8,
    destinationKey: "pl_baltic",
  });
  assert.equal(missing.available, false);
  assert.equal(missing.priceEur, null);
});

test("expandNanhuaTowerTokens normalizes bare, spaced, and comma-grouped tower models", () => {
  assert.deepEqual(expandNanhuaTowerTokens("TS100"), ["TS100-00"]);
  assert.deepEqual(expandNanhuaTowerTokens("TS 133-00"), ["TS133-00"]);
  assert.deepEqual(expandNanhuaTowerTokens("TS105-00,01,02"), ["TS105-00", "TS105-01", "TS105-02"]);
});

test("buildNanhuaLightingWorkbookSheets + parseNanhuaLightingWorkbook round-trip losslessly", () => {
  const sheets = buildNanhuaLightingWorkbookSheets({
    supplierName: "Nanhua",
    rows: [
      {
        towerModel: "Tower N131/3000 IECS TS114 TiT 50HZ NCV",
        lightingPrices: SAMPLE_CONFIG,
      },
    ],
  });

  assert.equal(isNanhuaLightingWorkbook(sheets.map((s) => s.sheetName)), true);

  const parsed = parseNanhuaLightingWorkbook(sheets);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].towerModel, "Tower N131/3000 IECS TS114 TiT 50HZ NCV");
  assert.equal(parsed[0].lightingPrices.exwEur, 2213);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["de_kgw_siag"]?.priceEur, 2477);
  assert.equal(parsed[0].lightingPrices.tiers.gte5["de_kgw_siag"]?.priceEur, 2277);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["id_kenertec"]?.priceEur, 2468.56);
  assert.equal(parsed[0].lightingPrices.tiers.gte5["id_kenertec"]?.priceEur, 2287.98);
  assert.equal(parsed[0].lightingPrices.tiers.gte5["fca_shanghai"]?.leadTimeDays, 50);
});

test("resolveTowerLightingMaterialCostForTower resolves automatic tier and TM route from catalog pricelist", () => {
  const pl: CatalogPricelistOption = {
    id: "PL-2027-nanhua-tower-lighting",
    supplierId: "SUP-nanhua",
    supplierName: "Nanhua",
    supplierCountry: "China",
    category: "Tower Lighting",
    year: 2027,
    round: "Round 1",
    currency: "EUR",
    status: "active",
    isAwarded: false,
    awardedSow: 0,
    incoterm: "DAP",
    manufacturingSite: "China",
    items: [
      {
        towerModel: "TS114",
        fullTowerName: "Tower N131/3000 IECS TS114 TiT 50HZ NCV",
        componentName: "Tower Lighting",
        cuContentKg: 0,
        hollowPrice: 2277,
        unitPriceExw: 2213,
        fcaPrice: null,
        freightCost: 0,
        quantity: 1,
        salesPriceDapGermany: 2277,
        salesPriceDapSpain: null,
        salesPriceDapTurkey: 2340,
        salesPriceDapChina: 2230,
        lightingPrices: SAMPLE_CONFIG,
      },
    ],
  };

  const smallProject = resolveTowerLightingMaterialCostForTower(
    pl,
    "Tower N131/3000 IECS TS114 TiT 50HZ NCV",
    { towerQty: 3, tmName: "Gesbey", tmCountry: "Turkey" },
  );
  assert.equal(smallProject.found, true);
  assert.equal(smallProject.volumeTier, "lt5");
  assert.equal(smallProject.materialCostPerSet, 2760);
  assert.equal(smallProject.leadTimeDays, 140);

  const largeProject = resolveTowerLightingMaterialCostForTower(
    pl,
    "Tower N131/3000 IECS TS114 TiT 50HZ NCV",
    { towerQty: 10, tmName: "Gesbey", tmCountry: "Turkey" },
  );
  assert.equal(largeProject.found, true);
  assert.equal(largeProject.volumeTier, "gte5");
  assert.equal(largeProject.materialCostPerSet, 2530);

  const unquotedTower = resolveTowerLightingMaterialCostForTower(
    pl,
    "Tower N163/6.X IECS TCS164-00 TiN 50HZ NCV",
    { towerQty: 10, tmName: "Gesbey", tmCountry: "Turkey" },
  );
  assert.equal(unquotedTower.found, false);
  assert.equal(unquotedTower.materialCostPerSet, 0);
});

test("resolveLightingDestinationKeyFromFilter resolves Terms, Country, and conditional China/Turkey hubs", () => {
  assert.equal(resolveLightingDestinationKeyFromFilter("EXW", "Germany", null), NANHUA_EXW_DESTINATION_KEY);
  assert.equal(resolveLightingDestinationKeyFromFilter("FCA", "Germany", null), "fca_shanghai");
  assert.equal(resolveLightingDestinationKeyFromFilter("DAP", "Germany", null), "de_kgw_siag");
  assert.equal(resolveLightingDestinationKeyFromFilter("DAP", "Turkey", null), "tr_istanbul_cimtas_cswind");
  assert.equal(
    resolveLightingDestinationKeyFromFilter("DAP", "Turkey", "tr_bandirma_gesbey_ates"),
    "tr_bandirma_gesbey_ates",
  );
  assert.equal(resolveLightingDestinationKeyFromFilter("DAP", "China", "cn_shanghai_tsp"), "cn_shanghai_tsp");
  const china = TOWER_LIGHTING_COUNTRY_GROUPS.find((g) => g.country === "China");
  const turkey = TOWER_LIGHTING_COUNTRY_GROUPS.find((g) => g.country === "Turkey");
  assert.equal(china?.routes.length, 3);
  assert.equal(turkey?.routes.length, 2);
});
