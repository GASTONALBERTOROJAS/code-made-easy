import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { simulateLogisticsContractCost } from "../src/lib/ladder-logistics";
import {
  resolveLogisticsAgreementForLot,
  type CatalogLogisticsAgreement,
} from "../src/lib/internals-assignment-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

function make3SLift(params: {
  id: string;
  destinationName: string;
  country: string;
  region: string;
  rates10: number[];
}): InternalsLogisticsContract {
  const specs: Array<[number, number | null]> = [
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
    [5, 5],
    [6, 6],
    [7, 7],
    [8, 8],
    [9, 15],
    [16, null],
  ];
  return {
    id: params.id,
    supplyContractId: null,
    supplierName: "3S",
    category: "Service Lift",
    logisticsProvider: "3S Industry",
    incoterm: "DAP",
    deliveryDestinationType: "to_tower_manufacturer",
    destinationName: params.destinationName,
    originCountry: "China",
    destinationCountry: params.country,
    transitTimeWeeks: null,
    currency: "EUR",
    exchangeRate: 1,
    status: "active",
    notes: `Region: ${params.region} | Valid: 2027 | Source: 3S Lift DAP per tower`,
    tiers: specs.map(([minQ, maxQ], idx) => ({
      id: `T-${params.id}-${minQ}`,
      logisticsContractId: params.id,
      minQuantity: minQ,
      maxQuantity: maxQ,
      costPerSet: params.rates10[idx],
      currency: "EUR",
      notes: "3S DAP per lift",
    })),
  };
}

describe("3S Service Lift Logistics (2027, EUR/tower DAP)", () => {
  const kgw = make3SLift({
    id: "LOG-2027-3S-LIFT-DE-KGW",
    destinationName: "KGW — Schwerin",
    country: "Germany",
    region: "Germany",
    rates10: [1431, 1108.5862, 870, 825, 772.5, 738.75, 708.75, 686.25, 686.25, 410],
  });

  const windarAviles = make3SLift({
    id: "LOG-2027-3S-LIFT-ES-WINDAR-AVILES",
    destinationName: "WINDAR AVILES — Avilés",
    country: "Spain",
    region: "Europe",
    rates10: [1495, 1158.1666, 918.75, 870, 821.25, 787.5, 757.5, 731.25, 731.25, 420],
  });

  const windarLin = make3SLift({
    id: "LOG-2027-3S-LIFT-ES-WINDAR-LIN",
    destinationName: "Windar Lin — Linares",
    country: "Spain",
    region: "Europe",
    rates10: [1495, 1158.1666, 918.75, 870, 821.25, 787.5, 757.5, 731.25, 731.25, 420],
  });

  const windarMx = make3SLift({
    id: "LOG-2027-3S-LIFT-MX-WINDAR",
    destinationName: "Windar Mexico — Altamira",
    country: "Mexico",
    region: "Americas",
    rates10: [2212.36, 1713.9006, 1368.525, 1307.82, 1230.075, 1182.15, 1139.55, 1107.6, 1107.6, 617.7],
  });

  const broadwindMtw = make3SLift({
    id: "LOG-2027-3S-LIFT-US-BROADWIND-MTW",
    destinationName: "Broadwind MTW — Manitowoc WI",
    country: "United States",
    region: "Americas",
    rates10: [1549, 1200, 700, 700, 700, 625, 625, 625, 518.1818, 518.1818],
  });

  const broadwindAbi = make3SLift({
    id: "LOG-2027-3S-LIFT-US-BROADWIND-ABI",
    destinationName: "Broadwind ABI — Abilene TX",
    country: "United States",
    region: "Americas",
    rates10: [1549, 1200, 700, 700, 700, 625, 625, 625, 518.1818, 518.1818],
  });

  const griCalvino = make3SLift({
    id: "LOG-2027-3S-LIFT-AR-GRICALVINO",
    destinationName: "GRI Calvino — Argentina",
    country: "Argentina",
    region: "Americas",
    rates10: [1428, 1106.2621, 550, 550, 550, 500, 500, 500, 434.5455, 434.5455],
  });

  it("applies direct EUR/tower prices without dividing by quantity and keeps 16+ rate above 16", () => {
    assert.equal(simulateLogisticsContractCost(kgw, 1).unitCostEur, 1431);
    assert.equal(simulateLogisticsContractCost(kgw, 6).unitCostEur, 738.75);
    assert.equal(simulateLogisticsContractCost(kgw, 12).unitCostEur, 686.25);
    assert.equal(simulateLogisticsContractCost(kgw, 16).unitCostEur, 410);
    assert.equal(simulateLogisticsContractCost(kgw, 25).unitCostEur, 410);
  });

  it("disambiguates Windar, Broadwind and GRI plants cleanly and isolates 3S from Hailo", () => {
    const toCatalog = (c: InternalsLogisticsContract): CatalogLogisticsAgreement => ({
      id: c.id,
      supplierId: "SUP-3s",
      supplierName: "3S",
      category: "Service Lift",
      logisticsProvider: "3S Industry",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: c.destinationName,
      originCountry: "China",
      destinationCountry: c.destinationCountry ?? null,
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      notes: c.notes ?? null,
      tiers: (c.tiers || []).map((t) => ({
        id: t.id,
        minQuantity: t.minQuantity,
        maxQuantity: t.maxQuantity,
        costPerSet: t.costPerSet,
        currency: "EUR",
        notes: t.notes ?? null,
      })),
    });

    const list = [kgw, windarAviles, windarLin, windarMx, broadwindMtw, broadwindAbi, griCalvino].map(toCatalog);

    const rLin = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Windar Lin",
      towerManufacturerCountry: "Spain",
      projectCountry: "Spain",
      setsAssigned: 16,
      logisticsAgreements: list,
    });
    assert.equal(rLin.found, true);
    assert.equal(rLin.logisticsContractId, "LOG-2027-3S-LIFT-ES-WINDAR-LIN");
    assert.equal(rLin.costPerSet, 420);

    const rMx = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Windar Mexico",
      towerManufacturerCountry: "Mexico",
      projectCountry: "Mexico",
      setsAssigned: 18,
      logisticsAgreements: list,
    });
    assert.equal(rMx.found, true);
    assert.equal(rMx.logisticsContractId, "LOG-2027-3S-LIFT-MX-WINDAR");
    assert.equal(rMx.costPerSet, 617.7);

    const rMtw = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Broadwind MTW",
      towerManufacturerCountry: "USA",
      projectCountry: "USA",
      setsAssigned: 10,
      logisticsAgreements: list,
    });
    assert.equal(rMtw.found, true);
    assert.equal(rMtw.logisticsContractId, "LOG-2027-3S-LIFT-US-BROADWIND-MTW");
    assert.equal(rMtw.costPerSet, 518.18);

    const rArg = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "GRI Calvino",
      towerManufacturerCountry: "Argentina",
      projectCountry: "Argentina",
      setsAssigned: 6,
      logisticsAgreements: list,
    });
    assert.equal(rArg.found, true);
    assert.equal(rArg.logisticsContractId, "LOG-2027-3S-LIFT-AR-GRICALVINO");
    assert.equal(rArg.costPerSet, 500);

    // Supplier isolation: Hailo must NOT match 3S agreements
    const rHailoIso = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "GRI Calvino",
      towerManufacturerCountry: "Argentina",
      projectCountry: "Argentina",
      setsAssigned: 6,
      logisticsAgreements: list,
    });
    assert.equal(rHailoIso.found, false);
  });
});
