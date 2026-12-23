import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { simulateLogisticsContractCost } from "../src/lib/ladder-logistics";
import {
  resolveLogisticsAgreementForLot,
  type CatalogLogisticsAgreement,
} from "../src/lib/internals-assignment-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

function make3SLadder(params: {
  id: string;
  destinationName: string;
  country: string;
  region: string;
  rates3: [number, number, number];
}): InternalsLogisticsContract {
  const specs: Array<[number, number | null]> = [
    [1, 3],
    [4, 7],
    [8, null],
  ];
  return {
    id: params.id,
    supplyContractId: null,
    supplierName: "3S",
    category: "Ladder",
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
    notes: `Region: ${params.region} | Valid: 2027 | Source: 3S Ladder DAP per tower (1-3, 4-7, 8+ sets)`,
    tiers: specs.map(([minQ, maxQ], idx) => ({
      id: `T-${params.id}-${minQ}`,
      logisticsContractId: params.id,
      minQuantity: minQ,
      maxQuantity: maxQ,
      costPerSet: params.rates3[idx],
      currency: "EUR",
      notes: "3S DAP per tower",
    })),
  };
}

describe("3S Ladder Logistics (2027, EUR/tower DAP)", () => {
  const kgw = make3SLadder({
    id: "LOG-2027-3S-LADDER-DE-KGW",
    destinationName: "KGW — Schwerin",
    country: "Germany",
    region: "Germany",
    rates3: [1248.8705, 950.5, 735.2],
  });

  const arcosa = make3SLadder({
    id: "LOG-2027-3S-LADDER-US-ARCOSA",
    destinationName: "Arcosa — Dallas TX",
    country: "United States",
    region: "Americas",
    rates3: [1575, 1017, 887],
  });

  const broadwindMtw = make3SLadder({
    id: "LOG-2027-3S-LADDER-US-BROADWIND-MTW",
    destinationName: "Broadwind MTW — Manitowoc WI",
    country: "United States",
    region: "Americas",
    rates3: [1575, 1017, 987],
  });

  const marmen = make3SLadder({
    id: "LOG-2027-3S-LADDER-CA-MARMEN",
    destinationName: "Marmen — Trois-Rivières Quebec",
    country: "Canada",
    region: "Americas",
    rates3: [2027, 1318, 1113],
  });

  const windarLin = make3SLadder({
    id: "LOG-2027-3S-LADDER-ES-WINDAR-LIN",
    destinationName: "Windar Lin — Linares",
    country: "Spain",
    region: "Europe",
    rates3: [1248.8705, 950.5, 735.2],
  });

  const tspYangzhou = make3SLadder({
    id: "LOG-2027-3S-LADDER-CN-TSP-YANGZHOU",
    destinationName: "TSP Yangzhou — Dongtai",
    country: "China",
    region: "Asia-Pacific",
    rates3: [103.0625, 100.9375, 95.4],
  });

  const griCalvino = make3SLadder({
    id: "LOG-2027-3S-LADDER-AR-GRICALVINO",
    destinationName: "GRI Calvino — Argentina",
    country: "Argentina",
    region: "Americas",
    rates3: [1193, 950, 658.75],
  });

  it("applies direct EUR/tower prices across 1-3, 4-7, and 8+ tiers without dividing by quantity", () => {
    assert.equal(simulateLogisticsContractCost(kgw, 1).unitCostEur, 1248.8705);
    assert.equal(simulateLogisticsContractCost(kgw, 3).unitCostEur, 1248.8705);
    assert.equal(simulateLogisticsContractCost(kgw, 4).unitCostEur, 950.5);
    assert.equal(simulateLogisticsContractCost(kgw, 7).unitCostEur, 950.5);
    assert.equal(simulateLogisticsContractCost(kgw, 8).unitCostEur, 735.2);
    assert.equal(simulateLogisticsContractCost(kgw, 20).unitCostEur, 735.2);

    assert.equal(simulateLogisticsContractCost(arcosa, 8).unitCostEur, 887);
    assert.equal(simulateLogisticsContractCost(broadwindMtw, 8).unitCostEur, 987);
    assert.equal(simulateLogisticsContractCost(marmen, 12).unitCostEur, 1113);
  });

  it("resolves TM routes accurately and enforces strict category and supplier isolation", () => {
    const toCatalog = (c: InternalsLogisticsContract): CatalogLogisticsAgreement => ({
      id: c.id,
      supplierId: "SUP-3s",
      supplierName: "3S",
      category: "Ladder",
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

    const list = [kgw, arcosa, broadwindMtw, marmen, windarLin, tspYangzhou, griCalvino].map(toCatalog);

    const rMarmen = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Marmen",
      towerManufacturerCountry: "Canada",
      projectCountry: "Canada",
      setsAssigned: 10,
      logisticsAgreements: list,
    });
    assert.equal(rMarmen.found, true);
    assert.equal(rMarmen.logisticsContractId, "LOG-2027-3S-LADDER-CA-MARMEN");
    assert.equal(rMarmen.costPerSet, 1113);

    const rTspY = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "TSP Yangzhou",
      towerManufacturerCountry: "China",
      projectCountry: "China",
      setsAssigned: 5,
      logisticsAgreements: list,
    });
    assert.equal(rTspY.found, true);
    assert.equal(rTspY.logisticsContractId, "LOG-2027-3S-LADDER-CN-TSP-YANGZHOU");
    assert.equal(rTspY.costPerSet, 100.94);

    // Fail-closed: Windar Mexico has no 3S Ladder route
    const rMexico = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Windar Mexico",
      towerManufacturerCountry: "Mexico",
      projectCountry: "Mexico",
      setsAssigned: 8,
      logisticsAgreements: list,
    });
    assert.equal(rMexico.found, false);

    // Category isolation: Service Lift must NOT match Ladder contracts
    const rWrongCat = resolveLogisticsAgreementForLot({
      supplierName: "3S",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Marmen",
      towerManufacturerCountry: "Canada",
      projectCountry: "Canada",
      setsAssigned: 10,
      logisticsAgreements: list,
    });
    assert.equal(rWrongCat.found, false);

    // Supplier isolation: Hailo must NOT match 3S Ladder contracts
    const rWrongSup = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Marmen",
      towerManufacturerCountry: "Canada",
      projectCountry: "Canada",
      setsAssigned: 10,
      logisticsAgreements: list,
    });
    assert.equal(rWrongSup.found, false);
  });
});
