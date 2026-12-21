import test from "node:test";
import assert from "node:assert/strict";
import {
  buildNanhuaLightingWorkbookSheets,
  buildWeidmullerLightingPriceConfig,
  buildWeidmullerLightingWorkbookSheet,
  buildWielandLightingPriceConfig,
  buildWielandLightingWorkbookSheet,
  computeTowerLightingConfiguredPrice,
  convertNanhuaUsdToEur,
  expandNanhuaTowerTokens,
  isNanhuaLightingWorkbook,
  isWeidmullerLightingWorkbook,
  isWielandLightingWorkbook,
  NANHUA_EXW_DESTINATION_KEY,
  parseNanhuaLightingWorkbook,
  parseWeidmullerLightingWorkbook,
  parseWielandLightingWorkbook,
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

test("resolveLightingVolumeTier selects 1-4 (lt5), 5-9 (gte5), and >=10 (gte10) automatically", () => {
  assert.equal(resolveLightingVolumeTier(1), "lt5");
  assert.equal(resolveLightingVolumeTier(4), "lt5");
  assert.equal(resolveLightingVolumeTier(5), "gte5");
  assert.equal(resolveLightingVolumeTier(9), "gte5");
  assert.equal(resolveLightingVolumeTier(10), "gte10");
  assert.equal(resolveLightingVolumeTier(22), "gte10");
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
  assert.equal(largeProject.volumeTier, "gte10");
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

test("buildWielandLightingPriceConfig applies exact EXW x factor rules across all 3 volume tiers", () => {
  const cfg = buildWielandLightingPriceConfig({ exwEur: 2581.64 });

  // EXW flat, no invented leadTimeDays
  const exw = computeTowerLightingConfiguredPrice(cfg, {
    towerQty: 12,
    destinationKey: NANHUA_EXW_DESTINATION_KEY,
  });
  assert.equal(exw.available, true);
  assert.equal(exw.priceEur, 2581.64);
  assert.equal(exw.leadTimeDays, null);

  // DE (+0%) and EU (+3%)
  const de = computeTowerLightingConfiguredPrice(cfg, { towerQty: 2, destinationKey: "de_kgw_siag" });
  const es = computeTowerLightingConfiguredPrice(cfg, { towerQty: 15, destinationKey: "es_eiffage" });
  assert.equal(de.priceEur, 2581.64);
  assert.equal(de.surchargePct, 0);
  assert.equal(es.priceEur, 2659.09);
  assert.equal(es.surchargePct, 3);

  // Turkey 3 tiers: +12% / +9% / +6%
  const tr1 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 3, tmName: "Gesbey", tmCountry: "Turkey" });
  const tr2 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 7, tmName: "Cimtas", tmCountry: "Turkey" });
  const tr3 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 12, tmName: "Ates", tmCountry: "Turkey" });
  assert.equal(tr1.priceEur, 2891.44);
  assert.equal(tr1.surchargePct, 12);
  assert.equal(tr2.priceEur, 2813.99);
  assert.equal(tr2.surchargePct, 9);
  assert.equal(tr3.priceEur, 2736.54);
  assert.equal(tr3.surchargePct, 6);

  // APAC / China / US Seafreight 3 tiers: +15% / +12% / +10%
  const sea1 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 4, tmName: "Dajin", tmCountry: "China" });
  const sea2 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 5, tmName: "Kenertec", tmCountry: "Indonesia" });
  const sea3 = computeTowerLightingConfiguredPrice(cfg, { towerQty: 10, tmName: "Arcosa", tmCountry: "United States" });
  assert.equal(sea1.priceEur, 2968.89);
  assert.equal(sea1.surchargePct, 15);
  assert.equal(sea2.priceEur, 2891.44);
  assert.equal(sea2.surchargePct, 12);
  assert.equal(sea3.priceEur, 2839.8);
  assert.equal(sea3.surchargePct, 10);

  // FCA Shanghai is not offered by Wieland (fail-closed)
  const fca = computeTowerLightingConfiguredPrice(cfg, { towerQty: 8, preferredIncoterm: "FCA" });
  assert.equal(fca.available, false);
  assert.equal(fca.priceEur, null);
});

test("buildWielandLightingWorkbookSheet + parseWielandLightingWorkbook round-trip losslessly", () => {
  const cfg = buildWielandLightingPriceConfig({ exwEur: 2641.64 });
  const sheet = buildWielandLightingWorkbookSheet({
    supplierName: "Wieland",
    rows: [
      {
        towerModel: "Tower N133/4800 DIBTS TCS164-00 (N20) TiN 50HZ NCV",
        lightingPrices: cfg,
      },
    ],
  });

  assert.equal(isWielandLightingWorkbook([sheet.sheetName]), true);
  const parsed = parseWielandLightingWorkbook([sheet]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].lightingPrices.exwEur, 2641.64);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["de_kgw_siag"]?.priceEur, 2641.64);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["es_eiffage"]?.priceEur, 2720.89);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["tr_istanbul_cimtas_cswind"]?.priceEur, 2958.64);
  assert.equal(parsed[0].lightingPrices.tiers.gte5["tr_istanbul_cimtas_cswind"]?.priceEur, 2879.39);
  assert.equal(parsed[0].lightingPrices.tiers.gte10?.["tr_istanbul_cimtas_cswind"]?.priceEur, 2800.14);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["id_kenertec"]?.priceEur, 3037.89);
  assert.equal(parsed[0].lightingPrices.tiers.gte5["id_kenertec"]?.priceEur, 2958.64);
  assert.equal(parsed[0].lightingPrices.tiers.gte10?.["id_kenertec"]?.priceEur, 2905.8);
});

test("buildWeidmullerLightingPriceConfig maps EU/TR, VN/ID/CN/KR, and US/CA flat across volumes and fails closed elsewhere", () => {
  const cfg = buildWeidmullerLightingPriceConfig({
    dapEuTrEur: 2823.45,
    dapApacEur: 3105.79,
    dapUsCaEur: 3190.5,
  });

  // EU and Turkey share EU/TR DAP flat across 1-4, 5-9, >=10
  for (const qty of [2, 7, 15]) {
    assert.equal(
      computeTowerLightingConfiguredPrice(cfg, { towerQty: qty, destinationKey: "de_kgw_siag" }).priceEur,
      2823.45,
    );
    assert.equal(
      computeTowerLightingConfiguredPrice(cfg, { towerQty: qty, destinationKey: "tr_bandirma_gesbey_ates" }).priceEur,
      2823.45,
    );
  }

  // VN, ID, CN, KR all receive APAC DAP
  for (const destKey of ["vn_cswind", "id_kenertec", "cn_penglai_dajin", "cn_shanghai_tsp", "kr_dongkuk_winp"]) {
    const res = computeTowerLightingConfiguredPrice(cfg, { towerQty: 6, destinationKey: destKey });
    assert.equal(res.available, true);
    assert.equal(res.priceEur, 3105.79);
    assert.equal(res.leadTimeDays, null);
  }

  // US/Canada receives US/CA DAP
  const us = computeTowerLightingConfiguredPrice(cfg, { towerQty: 12, tmName: "Arcosa", tmCountry: "United States" });
  assert.equal(us.available, true);
  assert.equal(us.priceEur, 3190.5);

  // Mexico, EXW, and FCA Shanghai fail closed
  assert.equal(computeTowerLightingConfiguredPrice(cfg, { towerQty: 5, destinationKey: "mx_windar" }).available, false);
  assert.equal(
    computeTowerLightingConfiguredPrice(cfg, { towerQty: 5, destinationKey: NANHUA_EXW_DESTINATION_KEY }).available,
    false,
  );
  assert.equal(computeTowerLightingConfiguredPrice(cfg, { towerQty: 5, preferredIncoterm: "FCA" }).available, false);
});

test("buildWeidmullerLightingWorkbookSheet + parseWeidmullerLightingWorkbook round-trip losslessly", () => {
  const cfg = buildWeidmullerLightingPriceConfig({
    dapEuTrEur: 3191.47,
    dapApacEur: 3510.62,
    dapUsCaEur: null,
  });
  const sheet = buildWeidmullerLightingWorkbookSheet({
    supplierName: "Weidmüller",
    rows: [
      {
        towerModel: "Tower N133/4800 IECS TS100-00 TiN 50HZ NCV",
        lightingPrices: cfg,
      },
    ],
  });

  assert.equal(isWeidmullerLightingWorkbook([sheet.sheetName]), true);
  const parsed = parseWeidmullerLightingWorkbook([sheet]);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].lightingPrices.exwEur, null);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["de_kgw_siag"]?.priceEur, 3191.47);
  assert.equal(parsed[0].lightingPrices.tiers.gte10?.["kr_dongkuk_winp"]?.priceEur, 3510.62);
  assert.equal(parsed[0].lightingPrices.tiers.lt5["us_kenertec"], undefined);
});
