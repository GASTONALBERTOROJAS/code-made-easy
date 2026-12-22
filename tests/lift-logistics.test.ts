import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractLogisticsVariantLabel,
  getLogisticsSupplierColumnKey,
  isTcsTowerModel,
  parseTsOnlyPackagingEur,
  simulateLogisticsContractCost,
} from "../src/lib/ladder-logistics";
import {
  resolveLogisticsAgreementForLot,
  type CatalogLogisticsAgreement,
} from "../src/lib/internals-assignment-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

function makeLiftContract(params: {
  id: string;
  destinationName: string;
  destinationCountry: string;
  region: string;
  shipments20: number[];
}): InternalsLogisticsContract {
  const { id, destinationName, destinationCountry, region, shipments20 } = params;
  return {
    id,
    supplyContractId: null,
    supplierName: "Hailo",
    category: "Service Lift",
    logisticsProvider: "Hailo Wind Systems",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName,
    originCountry: "Germany",
    destinationCountry,
    transitTimeWeeks: null,
    currency: "EUR",
    exchangeRate: 1,
    status: "active",
    notes: `Region: ${region} | Valid: 2027 | Source: Hailo EMEA Service Lift TOPlift Z2 (1-20 sets, 20+ uses 20-set unit rate)`,
    tiers: shipments20.map((ship, idx) => {
      const qty = idx + 1;
      return {
        id: `TIER-${id}-${qty}`,
        logisticsContractId: id,
        minQuantity: qty,
        maxQuantity: qty === 20 ? null : qty,
        costPerSet: Number((ship / qty).toFixed(4)),
        currency: "EUR",
        notes: `shipment_eur=${ship.toFixed(2)} | Total truck shipment EUR`,
      };
    }),
  };
}

function assertClose(actual: number | null | undefined, expected: number, eps = 0.01) {
  assert.ok(actual !== null && actual !== undefined, `Expected number near ${expected}, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= eps, `Expected ${actual} to be within ${eps} of ${expected}`);
}

describe("Hailo EMEA Service Lift Logistics (2027)", () => {
  const siag = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-DE-SIAG",
    destinationName: "SIAG Germany — Leipzig",
    destinationCountry: "Germany",
    region: "Germany",
    shipments20: [
      547.74, 547.74, 547.74, 547.74, 590.7, 590.7, 601.44, 601.44, 622.92, 622.92,
      633.66, 633.66, 687.36, 687.36, 735.69, 735.69, 784.02, 784.02, 1020.3, 1020.3,
    ],
  });

  const kgw = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-DE-KGW",
    destinationName: "KGW — Schwerin",
    destinationCountry: "Germany",
    region: "Germany",
    shipments20: [
      569.22, 569.22, 569.22, 569.22, 655.14, 655.14, 665.88, 665.88, 676.62, 676.62,
      708.84, 708.84, 837.72, 837.72, 923.64, 923.64, 1041.78, 1041.78, 1278.06, 1278.06,
    ],
  });

  const eiffage = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-ES-EIFFAGE",
    destinationName: "EIFFAGE — Albacete",
    destinationCountry: "Spain",
    region: "Europe",
    shipments20: [
      665.88, 665.88, 853.83, 853.83, 1052.52, 1052.52, 1245.84, 1245.84, 1439.16, 1439.16,
      1632.48, 1632.48, 1825.8, 1825.8, 2019.12, 2019.12, 2212.44, 2212.44, 2405.76, 2405.76,
    ],
  });

  const windarPoland = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-PL-WINDAR",
    destinationName: "WINDAR Poland — Legnica",
    destinationCountry: "Poland",
    region: "Europe",
    shipments20: [
      494.04, 494.04, 837.72, 837.72, 719.58, 719.58, 837.72, 837.72, 955.86, 955.86,
      1020.3, 1020.3, 1095.48, 1095.48, 1159.92, 1159.92, 1235.1, 1235.1, 1288.8, 1288.8,
    ],
  });

  const csWindTr = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-TR-CSWIND",
    destinationName: "CSWind Turkey — Izmir",
    destinationCountry: "Turkey",
    region: "Turkey",
    shipments20: [
      891.42, 891.42, 1224.36, 1224.36, 1664.7, 1664.7, 2019.12, 2019.12, 2405.76, 2405.76,
      2706.48, 2706.48, 2974.98, 2974.98, 3222, 3222, 3576.42, 3576.42, 3920.1, 3920.1,
    ],
  });

  const gesbey = makeLiftContract({
    id: "LOG-2027-HAILO-LIFT-TR-GESBEY",
    destinationName: "Gesbey — Gönen",
    destinationCountry: "Turkey",
    region: "Turkey",
    shipments20: [
      1213.62, 1213.62, 1546.56, 1546.56, 2051.34, 2051.34, 2470.2, 2470.2, 2921.28, 2921.28,
      3286.44, 3286.44, 3554.94, 3554.94, 3801.96, 3801.96, 4156.38, 4156.38, 4564.5, 4564.5,
    ],
  });

  it("verifies all 7 random Excel sample cross-checks and pair-tier differentiation", () => {
    assertClose(simulateLogisticsContractCost(siag, 1).unitCostEur, 547.74, 0.005);
    assertClose(simulateLogisticsContractCost(kgw, 1).unitCostEur, 569.22, 0.005);
    assertClose(simulateLogisticsContractCost(kgw, 2).unitCostEur, 284.61, 0.005);
    assertClose(simulateLogisticsContractCost(kgw, 6).unitCostEur, 109.19, 0.005);
    assertClose(simulateLogisticsContractCost(eiffage, 10).unitCostEur, 143.916, 0.005);
    assertClose(simulateLogisticsContractCost(windarPoland, 12).unitCostEur, 85.025, 0.005);
    assertClose(simulateLogisticsContractCost(csWindTr, 8).unitCostEur, 252.39, 0.005);
    assertClose(simulateLogisticsContractCost(gesbey, 20).unitCostEur, 228.225, 0.005);

    // >20 towers rule: keep 20-set unit rate
    const sim25 = simulateLogisticsContractCost(eiffage, 25);
    assert.equal(sim25.usesMaxTierUnitRate, true);
    assert.equal(sim25.tierLabel, "20+ sets");
    assertClose(sim25.unitCostEur, 120.288, 0.005);
  });

  it("isolates Service Lift vs Ladder and fails closed for unquoted Ates Celik", () => {
    const ladderCsWindTr: CatalogLogisticsAgreement = {
      id: "LOG-2027-HAILO-LADDER-TR-CSWIND",
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo Wind Systems",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "CSWind Turkey — Izmir",
      originCountry: "Germany",
      destinationCountry: "Turkey",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      tiers: [{ id: "t1", minQuantity: 1, maxQuantity: null, costPerSet: 0, currency: "EUR", notes: "No additional costs" }],
    };

    const catalogAgreements: CatalogLogisticsAgreement[] = [
      ladderCsWindTr,
      ...[siag, kgw, eiffage, windarPoland, csWindTr, gesbey].map((c) => ({
        id: c.id,
        supplierId: "SUP-hailo",
        supplierName: c.supplierName,
        category: c.category ?? null,
        logisticsProvider: c.logisticsProvider,
        incoterm: c.incoterm,
        deliveryDestinationType: c.deliveryDestinationType,
        destinationName: c.destinationName,
        originCountry: c.originCountry ?? null,
        destinationCountry: c.destinationCountry ?? null,
        transitTimeWeeks: c.transitTimeWeeks ?? null,
        currency: c.currency,
        exchangeRate: c.exchangeRate ?? 1,
        status: c.status,
        tiers: (c.tiers || []).map((t) => ({
          id: t.id,
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity,
          costPerSet: t.costPerSet,
          currency: t.currency,
          notes: t.notes ?? null,
        })),
      })),
    ];

    // Service Lift CSWind Turkey must resolve 252.39 EUR (NOT Ladder's 0.00 EUR)
    const rLiftTr = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Turkey",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Turkey",
      setsAssigned: 8,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rLiftTr.found, true);
    assert.equal(rLiftTr.logisticsContractId, "LOG-2027-HAILO-LIFT-TR-CSWIND");
    assert.equal(rLiftTr.costPerSet, 252.39);

    // Ladder CSWind Turkey must resolve 0.00 EUR (NOT Service Lift's 252.39 EUR)
    const rLadderTr = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Turkey",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Turkey",
      setsAssigned: 8,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rLadderTr.found, true);
    assert.equal(rLadderTr.logisticsContractId, "LOG-2027-HAILO-LADDER-TR-CSWIND");
    assert.equal(rLadderTr.costPerSet, 0);

    // Fail-closed: Ates Celik is NOT quoted for Service Lift, must NOT fall back to Gesbey/CSWind Turkey
    const rAtesUnquoted = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Ates Celik",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Turkey",
      setsAssigned: 10,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rAtesUnquoted.found, false);
  });

  it("extracts Accessories-Set TOPlift L2+ variant and resolves Dajin China Service Lift tiers", () => {
    const dajinAcc: InternalsLogisticsContract = {
      id: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC",
      supplyContractId: null,
      supplierName: "Hailo",
      category: "Service Lift",
      logisticsProvider: "Hailo China",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "Dajin — Penglai (Yantai)",
      originCountry: "China",
      destinationCountry: "China",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      notes:
        "Region: Asia-Pacific | Variant: Accessories-Set TOPlift L2+ | Valid: 2027 | FX: 8.3 RMB/EUR",
      tiers: [
        { id: "a1", logisticsContractId: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC", minQuantity: 1, maxQuantity: 1, costPerSet: 324.7229, currency: "EUR", notes: "shipment_eur=324.72" },
        { id: "a4", logisticsContractId: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC", minQuantity: 4, maxQuantity: 4, costPerSet: 319.0843, currency: "EUR", notes: "shipment_eur=1276.34" },
        { id: "a6", logisticsContractId: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC", minQuantity: 6, maxQuantity: 6, costPerSet: 195.4699, currency: "EUR", notes: "shipment_eur=1172.82" },
        { id: "a11", logisticsContractId: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC", minQuantity: 11, maxQuantity: 11, costPerSet: 140.5301, currency: "EUR", notes: "shipment_eur=1545.83" },
        { id: "a24", logisticsContractId: "LOG-2027-HAILO-LIFT-CN-DAJIN-ACC", minQuantity: 24, maxQuantity: null, costPerSet: 137.147, currency: "EUR", notes: "shipment_eur=3291.53" },
      ],
    };

    assert.equal(extractLogisticsVariantLabel(dajinAcc), "Accessories-Set TOPlift L2+");
    assert.notEqual(
      getLogisticsSupplierColumnKey(dajinAcc),
      getLogisticsSupplierColumnKey(siag)
    );

    assertClose(simulateLogisticsContractCost(dajinAcc, 1).unitCostEur, 324.72, 0.005);
    assertClose(simulateLogisticsContractCost(dajinAcc, 4).unitCostEur, 319.08, 0.005);
    assertClose(simulateLogisticsContractCost(dajinAcc, 6).unitCostEur, 195.47, 0.005);
    assertClose(simulateLogisticsContractCost(dajinAcc, 11).unitCostEur, 140.53, 0.005);
    assertClose(simulateLogisticsContractCost(dajinAcc, 24).unitCostEur, 137.15, 0.005);
    assertClose(simulateLogisticsContractCost(dajinAcc, 30).unitCostEur, 137.15, 0.005);
  });

  it("applies fixed 327.20 EUR APAC packaging cost to TS towers and exempts TCS towers", () => {
    const apacCsWindCn: InternalsLogisticsContract = {
      id: "LOG-2027-HAILO-LIFT-APAC-CN-CSWIND",
      supplyContractId: null,
      supplierName: "Hailo",
      category: "Service Lift",
      logisticsProvider: "Hailo Wind Systems",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "CSWind China — Lianyungang",
      originCountry: "Germany",
      destinationCountry: "China",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      notes:
        "Region: Asia-Pacific | Variant: TOPlift Z2 | packaging_ts_eur=327.20 | Valid: 2027",
      tiers: [
        { id: "p6", logisticsContractId: "LOG-2027-HAILO-LIFT-APAC-CN-CSWIND", minQuantity: 6, maxQuantity: 6, costPerSet: 456.6667, currency: "EUR", notes: "shipment_eur=2740.00" },
        { id: "p20", logisticsContractId: "LOG-2027-HAILO-LIFT-APAC-CN-CSWIND", minQuantity: 20, maxQuantity: null, costPerSet: 154.5, currency: "EUR", notes: "shipment_eur=3090.00" },
      ],
    };

    assert.equal(parseTsOnlyPackagingEur(apacCsWindCn.notes), 327.2);
    assert.equal(isTcsTowerModel("Tower N163/5.X TCS164-00 TiN 50HZ NCV"), true);
    assert.equal(isTcsTowerModel("Tower N149/5.X IECS TS105-00 TiN 50HZ NCV"), false);

    // Simulation: TS includes +327.20 EUR; TCS excludes it
    const simTs = simulateLogisticsContractCost(apacCsWindCn, 6, { towerType: "TS" });
    assertClose(simTs.freightOnlyEur, 456.67, 0.01);
    assertClose(simTs.packagingCostEur, 327.2, 0.001);
    assertClose(simTs.unitCostEur, 783.87, 0.01);

    const simTcs = simulateLogisticsContractCost(apacCsWindCn, 6, { towerType: "TCS" });
    assertClose(simTcs.freightOnlyEur, 456.67, 0.01);
    assert.equal(simTcs.packagingCostEur, 0);
    assertClose(simTcs.unitCostEur, 456.67, 0.01);

    // End-to-end project assignment engine: TS adds 327.20 EUR, TCS exempts it
    const catalogApac: CatalogLogisticsAgreement[] = [
      {
        id: apacCsWindCn.id,
        supplierId: "SUP-hailo",
        supplierName: "Hailo",
        category: "Service Lift",
        logisticsProvider: "Hailo Wind Systems",
        incoterm: "DAP",
        deliveryDestinationType: "to_tower_manufacturer",
        destinationName: apacCsWindCn.destinationName,
        originCountry: "Germany",
        destinationCountry: "China",
        transitTimeWeeks: null,
        currency: "EUR",
        exchangeRate: 1,
        status: "active",
        notes: apacCsWindCn.notes ?? null,
        tiers: (apacCsWindCn.tiers || []).map((t) => ({
          id: t.id,
          minQuantity: t.minQuantity,
          maxQuantity: t.maxQuantity,
          costPerSet: t.costPerSet,
          currency: t.currency,
          notes: t.notes ?? null,
        })),
      },
    ];

    const resTs = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind China",
      towerManufacturerCountry: "China",
      towerModel: "Tower N149/5.X IECS TS105-00 TiN 50HZ NCV",
      projectCountry: "Australia",
      setsAssigned: 6,
      logisticsAgreements: catalogApac,
    });
    assert.equal(resTs.found, true);
    assert.equal(resTs.costPerSet, 783.87);

    const resTcs = resolveLogisticsAgreementForLot({
      supplierName: "Hailo Wind Systems GmbH & Co. KG",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind China",
      towerManufacturerCountry: "China",
      towerModel: "Tower N163/5.X IECS TCS164-00 TiN 50HZ NCV",
      projectCountry: "Australia",
      setsAssigned: 6,
      logisticsAgreements: catalogApac,
    });
    assert.equal(resTcs.found, true);
    assert.equal(resTcs.costPerSet, 456.67);
  });
});
