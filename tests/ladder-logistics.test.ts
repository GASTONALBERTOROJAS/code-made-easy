import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  classifyLogisticsRegion,
  extractLogisticsVariantLabel,
  getLogisticsSupplierColumnKey,
  simulateLogisticsContractCost,
  splitDestinationLabel,
} from "../src/lib/ladder-logistics";
import {
  resolveLogisticsAgreementForLot,
  type CatalogLogisticsAgreement,
} from "../src/lib/internals-assignment-engine";
import type { InternalsLogisticsContract } from "../src/lib/types";

function makeHailoContract(params: {
  id: string;
  destinationName: string;
  destinationCountry: string;
  region: string;
  shipments: number[];
  zeroCost?: boolean;
}): InternalsLogisticsContract {
  const { id, destinationName, destinationCountry, region, shipments, zeroCost } = params;
  return {
    id,
    supplyContractId: null,
    supplierName: "Hailo",
    category: "Ladder",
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
    notes: zeroCost
      ? `Region: ${region} | No additional costs (0.00 EUR) | Valid: 2027`
      : `Region: ${region} | Valid: 2027`,
    tiers: shipments.map((ship, idx) => {
      const qty = idx + 1;
      return {
        id: `TIER-${id}-${qty}`,
        logisticsContractId: id,
        minQuantity: qty,
        maxQuantity: qty === 8 ? null : qty,
        costPerSet: ship === 0 ? 0 : Number((ship / qty).toFixed(4)),
        currency: "EUR",
        notes: zeroCost
          ? "shipment_eur=0.00 | No additional costs"
          : `shipment_eur=${ship.toFixed(2)} | Total truck shipment EUR`,
      };
    }),
  };
}

function assertClose(actual: number | null | undefined, expected: number, eps = 0.01) {
  assert.ok(actual !== null && actual !== undefined, `Expected number near ${expected}, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= eps, `Expected ${actual} to be within ${eps} of ${expected}`);
}

describe("Hailo EMEA Ladder Logistics (2027)", () => {
  const siag = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-DE-SIAG",
    destinationName: "SIAG Germany — Leipzig",
    destinationCountry: "Germany",
    region: "Germany",
    shipments: [547.74, 590.7, 601.44, 633.66, 735.69, 784.02, 1009.56, 1020.3],
  });

  const kgw = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-DE-KGW",
    destinationName: "KGW — Schwerin",
    destinationCountry: "Germany",
    region: "Germany",
    shipments: [569.22, 655.14, 665.88, 708.84, 923.64, 1041.78, 1192.14, 1278.06],
  });

  const eiffage = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-ES-EIFFAGE",
    destinationName: "EIFFAGE — Albacete",
    destinationCountry: "Spain",
    region: "Europe",
    shipments: [665.88, 1052.52, 1245.84, 1632.48, 2019.12, 2212.44, 2599.08, 2792.4],
  });

  const windarSpain = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-ES-WINDAR",
    destinationName: "WINDAR AVILES — Avilés",
    destinationCountry: "Spain",
    region: "Europe",
    shipments: [665.88, 1052.52, 1245.84, 1632.48, 2019.12, 2212.44, 2599.08, 2792.4],
  });

  const windarPoland = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-PL-WINDAR",
    destinationName: "WINDAR Poland — Legnica",
    destinationCountry: "Poland",
    region: "Europe",
    shipments: [494.04, 719.58, 837.72, 1020.3, 1159.92, 1235.1, 1363.98, 1503.6],
  });

  const gesbey = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-TR-GESBEY",
    destinationName: "Gesbey — Gönen",
    destinationCountry: "Turkey",
    region: "Turkey",
    shipments: [218, 265, 298, 371, 402, 432, 496, 525],
  });

  const csWindTr = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-TR-CSWIND",
    destinationName: "CSWind Turkey — Izmir",
    destinationCountry: "Turkey",
    region: "Turkey",
    shipments: [0, 0, 0, 0, 0, 0, 0, 0],
    zeroCost: true,
  });

  const ates = makeHailoContract({
    id: "LOG-2027-HAILO-LADDER-TR-ATESCELIK",
    destinationName: "Ates Celik — Bergama",
    destinationCountry: "Turkey",
    region: "Turkey",
    shipments: [139, 232, 232, 232, 278, 278, 278, 278],
  });

  it("verifies all 6 random Excel sample cross-checks (unit cost and exact shipment)", () => {
    const s1 = simulateLogisticsContractCost(siag, 1);
    assertClose(s1.totalShipmentEur, 547.74, 0.005);
    assertClose(s1.unitCostEur, 547.74, 0.005);

    const s2 = simulateLogisticsContractCost(kgw, 6);
    assertClose(s2.totalShipmentEur, 1041.78, 0.005);
    assertClose(s2.unitCostEur, 173.63, 0.005);

    const s3 = simulateLogisticsContractCost(eiffage, 6);
    assertClose(s3.totalShipmentEur, 2212.44, 0.005);
    assertClose(s3.unitCostEur, 368.74, 0.005);

    const s4 = simulateLogisticsContractCost(windarPoland, 4);
    assertClose(s4.totalShipmentEur, 1020.3, 0.005);
    assertClose(s4.unitCostEur, 255.075, 0.005);

    const s5 = simulateLogisticsContractCost(gesbey, 8);
    assertClose(s5.totalShipmentEur, 525.0, 0.005);
    assertClose(s5.unitCostEur, 65.625, 0.005);

    const s6 = simulateLogisticsContractCost(csWindTr, 5);
    assert.equal(s6.unitCostEur, 0);
    assert.equal(s6.totalShipmentEur, 0);
    assert.equal(s6.isZeroCostIncluded, true);
  });

  it("applies the 8-set unit rate for projects with > 8 towers (Option A)", () => {
    const sim12 = simulateLogisticsContractCost(eiffage, 12);
    assert.equal(sim12.usesMaxTierUnitRate, true);
    assert.equal(sim12.tierLabel, "8+ sets");
    assertClose(sim12.unitCostEur, 349.05, 0.005);
    assertClose(sim12.totalShipmentEur, 349.05 * 12, 0.01);

    const sim10Ates = simulateLogisticsContractCost(ates, 10);
    assertClose(sim10Ates.unitCostEur, 34.75, 0.005);
    assertClose(sim10Ates.totalShipmentEur, 347.5, 0.01);
  });

  it("classifies EMEA regions consistently", () => {
    assert.equal(classifyLogisticsRegion(kgw), "Germany");
    assert.equal(classifyLogisticsRegion(windarPoland), "Europe");
    assert.equal(classifyLogisticsRegion(gesbey), "Turkey");
  });

  it("splits destination labels cleanly into Tower Manufacturer and Location", () => {
    assert.deepEqual(splitDestinationLabel("KGW — Schwerin", "Germany"), {
      manufacturer: "KGW",
      location: "Schwerin, Germany",
    });
    assert.deepEqual(splitDestinationLabel("WINDAR Poland — Legnica", "Poland"), {
      manufacturer: "WINDAR Poland",
      location: "Legnica, Poland",
    });
    assert.deepEqual(splitDestinationLabel("Gesbey — Gönen", "Turkey"), {
      manufacturer: "Gesbey",
      location: "Gönen, Turkey",
    });
  });

  it("resolves TM routes accurately and enforces fail-closed category isolation", () => {
    const catalogAgreements: CatalogLogisticsAgreement[] = [
      siag,
      kgw,
      eiffage,
      windarSpain,
      windarPoland,
      gesbey,
      csWindTr,
      ates,
    ].map((c) => ({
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
    }));

    const rEiffage = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "EIFFAGE",
      towerManufacturerCountry: "Spain",
      projectCountry: "Spain",
      setsAssigned: 6,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rEiffage.found, true);
    assert.equal(rEiffage.logisticsContractId, "LOG-2027-HAILO-LADDER-ES-EIFFAGE");
    assert.equal(rEiffage.costPerSet, 368.74);

    const rWindarPl = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "WINDAR Poland",
      towerManufacturerCountry: "Poland",
      projectCountry: "Germany",
      setsAssigned: 4,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rWindarPl.found, true);
    assert.equal(rWindarPl.logisticsContractId, "LOG-2027-HAILO-LADDER-PL-WINDAR");
    assert.equal(rWindarPl.costPerSet, 255.08);

    const rCsWindTr = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Turkey",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Turkey",
      setsAssigned: 5,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rCsWindTr.found, true);
    assert.equal(rCsWindTr.logisticsContractId, "LOG-2027-HAILO-LADDER-TR-CSWIND");
    assert.equal(rCsWindTr.costPerSet, 0);

    const rAtes = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Ates Celik",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Turkey",
      setsAssigned: 10,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rAtes.found, true);
    assert.equal(rAtes.logisticsContractId, "LOG-2027-HAILO-LADDER-TR-ATESCELIK");
    assert.equal(rAtes.costPerSet, 34.75);

    const rLiftLeak = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Service Lift",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "EIFFAGE",
      towerManufacturerCountry: "Spain",
      projectCountry: "Spain",
      setsAssigned: 6,
      logisticsAgreements: catalogAgreements,
    });
    assert.equal(rLiftLeak.found, false);
  });

  it("extracts ladder variant labels and resolves Hailo APAC China/Vietnam/Indonesia routes", () => {
    const emeaVariant = extractLogisticsVariantLabel({
      notes: "Region: Germany | Valid: 2027 | Source: Hailo EMEA Ladder (1-8 sets)",
      category: "Ladder",
      originCountry: "Germany",
    });
    const apacVariant = extractLogisticsVariantLabel({
      notes: "Region: Asia-Pacific | Variant: With / without rail | Valid: 2027 | Source: Hailo APAC Ladder",
      category: "Ladder",
      originCountry: "China",
    });
    assert.equal(emeaVariant, "With Avanti rail");
    assert.equal(apacVariant, "With / without rail");
    assert.notEqual(
      getLogisticsSupplierColumnKey({
        supplierName: "Hailo",
        notes: "Source: Hailo EMEA Ladder",
        category: "Ladder",
        originCountry: "Germany",
      }),
      getLogisticsSupplierColumnKey({
        supplierName: "Hailo",
        notes: "Variant: With / without rail | Source: Hailo APAC Ladder",
        category: "Ladder",
        originCountry: "China",
      })
    );

    const csWindCn: CatalogLogisticsAgreement = {
      id: "LOG-2027-HAILO-LADDER-CN-CSWIND",
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo China",
      incoterm: "DAP",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "CSWind China — Lianyungang",
      originCountry: "China",
      destinationCountry: "China",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      tiers: [
        { id: "t6", minQuantity: 6, maxQuantity: 6, costPerSet: 94.8795, currency: "EUR", notes: "shipment_eur=569.28" },
        { id: "t24", minQuantity: 24, maxQuantity: null, costPerSet: 33.7349, currency: "EUR", notes: "shipment_eur=809.64" },
      ],
    };

    const csWindVn: CatalogLogisticsAgreement = {
      id: "LOG-2027-HAILO-LADDER-VN-CSWIND",
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo China",
      incoterm: "CIF",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "CSWind Vietnam — Baria-Vungtau",
      originCountry: "China",
      destinationCountry: "Vietnam",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      tiers: [
        { id: "v5", minQuantity: 5, maxQuantity: 5, costPerSet: 429.028, currency: "EUR", notes: "shipment_eur=2145.14" },
        { id: "v10", minQuantity: 10, maxQuantity: null, costPerSet: 327.6728, currency: "EUR", notes: "shipment_eur=3276.73" },
      ],
    };

    const kenertecId: CatalogLogisticsAgreement = {
      id: "LOG-2027-HAILO-LADDER-ID-KENERTEC",
      supplierId: "SUP-hailo",
      supplierName: "Hailo",
      category: "Ladder",
      logisticsProvider: "Hailo China",
      incoterm: "CIF",
      deliveryDestinationType: "to_tower_manufacturer",
      destinationName: "Kenertec — Banten",
      originCountry: "China",
      destinationCountry: "Indonesia",
      transitTimeWeeks: null,
      currency: "EUR",
      exchangeRate: 1,
      status: "active",
      tiers: [
        { id: "k10", minQuantity: 10, maxQuantity: null, costPerSet: 347.3292, currency: "EUR", notes: "shipment_eur=3473.29" },
      ],
    };

    const rCn = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind China",
      towerManufacturerCountry: "China",
      projectCountry: "Australia",
      setsAssigned: 6,
      logisticsAgreements: [csWindCn, csWindVn, kenertecId],
    });
    assert.equal(rCn.found, true);
    assert.equal(rCn.logisticsContractId, "LOG-2027-HAILO-LADDER-CN-CSWIND");
    assert.equal(rCn.costPerSet, 94.88);

    const rVn = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "CSWind Vietnam",
      towerManufacturerCountry: "Vietnam",
      projectCountry: "Australia",
      setsAssigned: 5,
      logisticsAgreements: [csWindCn, csWindVn, kenertecId],
    });
    assert.equal(rVn.found, true);
    assert.equal(rVn.logisticsContractId, "LOG-2027-HAILO-LADDER-VN-CSWIND");
    assert.equal(rVn.costPerSet, 429.03);

    const rId15 = resolveLogisticsAgreementForLot({
      supplierName: "Hailo",
      category: "Ladder",
      deliveryDestination: "Tower Manufacturer",
      towerManufacturer: "Kenertec",
      towerManufacturerCountry: "Indonesia",
      projectCountry: "Australia",
      setsAssigned: 15,
      logisticsAgreements: [csWindCn, csWindVn, kenertecId],
    });
    assert.equal(rId15.found, true);
    assert.equal(rId15.logisticsContractId, "LOG-2027-HAILO-LADDER-ID-KENERTEC");
    assert.equal(rId15.costPerSet, 347.33);
  });
});
