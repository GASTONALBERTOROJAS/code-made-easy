import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInternalsSummaryFields,
  findUnjustifiedInternalsDeviations,
  formatCleanInternalsSupplierName,
  isDetailedComponentBreakdown,
  normalizeRfqInternalsList,
  resolveTowerInternalsForRfq,
  summarizeRfqInternals,
  type RfqInternalsAllocationRecord,
} from "../src/lib/conversion-internals-view";
import {
  BASE_CONVERSION_ITEMS,
  CONVERSION_CATEGORIES,
  ensureCanonicalConversionItems,
} from "../src/lib/constants";
import type {
  CatalogLogisticsAgreement,
  CatalogPricelistOption,
} from "../src/lib/internals-assignment-engine";

describe("Conversion RFQ Tower Internals Breakdown", () => {
  const rfq2026009Records: RfqInternalsAllocationRecord[] = [
    { component: "Interior mechanical internals", contract: "Asia (2026)", currency: "EUR", quantity: 1, baselinePrice: 12606.45, logisticCost: 0, exchangeRate: 1, contractIncoterm: "FCA", deliveryIncoterm: "DAP" },
    { component: "Small parts", contract: "Resolux (2026)", currency: "EUR", quantity: 1, baselinePrice: 6626.3, logisticCost: 0, exchangeRate: 1, contractIncoterm: "FCA", deliveryIncoterm: "DAP" },
    { component: "Supply cable (LV)", contract: "Lynxeo (2027)", currency: "EUR", quantity: 1, baselinePrice: 2821.03, logisticCost: 0, exchangeRate: 1, contractIncoterm: "FCA", deliveryIncoterm: "DAP" },
    { component: "Network cable", contract: "U.I. Lapp GmbH (2027)", currency: "EUR", quantity: 1, baselinePrice: 352.35, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    { component: "Tower Lighting", contract: "Weidmüller (2027)", currency: "EUR", quantity: 1, baselinePrice: 4436.37, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    { component: "Powercable clamps (ID Technik)", contract: "ID Technik (2026)", currency: "EUR", quantity: 1, baselinePrice: 362.33, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    {
      component: "Service lift",
      contract: "Hailo Wind Systems GmbH & Co. KG (2027)",
      currency: "EUR",
      quantity: 1,
      baselinePrice: 8152.35,
      logisticCost: 0,
      exchangeRate: 1,
      contractIncoterm: "FCA",
      deliveryIncoterm: "DAP",
      subSpecs: [
        { label: "signal & sound", value: "no" },
        { label: "emergency pull cord", value: "no" },
      ],
    },
    {
      component: "Ladder",
      contract: "3S (2027)",
      currency: "EUR",
      quantity: 1,
      baselinePrice: 3275,
      logisticCost: 0,
      exchangeRate: 1,
      contractIncoterm: "FCA",
      deliveryIncoterm: "DAP",
      subSpecs: [
        { label: "Fall arrest", value: "Avanti" },
        { label: "Resting platform", value: "Hailo" },
      ],
    },
    {
      component: "Tower door",
      contract: "Standard NDX",
      currency: "EUR",
      quantity: 1,
      baselinePrice: 0,
      logisticCost: 0,
      exchangeRate: 1,
      contractIncoterm: "DAP",
      deliveryIncoterm: "DAP",
      subSpecs: [{ label: "Spec", value: "A1 - RC2, panic handle, single lock" }],
    },
    { component: "Tower Aviation Light (TAVL)", contract: "Quantec / Saprem", currency: "EUR", quantity: 1, baselinePrice: 0, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    { component: "Tarpaulins", contract: "MPASIA (2026)", currency: "EUR", quantity: 1, baselinePrice: 1460, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    { component: "Logistic Tarpaulins", contract: "MPASIA (2026)", currency: "EUR", quantity: 1, baselinePrice: 1460, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
    { component: "Fire Detection System", contract: "Lapp", currency: "EUR", quantity: 1, baselinePrice: 0, logisticCost: 0, exchangeRate: 1, contractIncoterm: "DAP", deliveryIncoterm: "DAP" },
  ];

  it("normalizes all 13 persisted RFQ-2026-009 components with exact names, suppliers, and costs", () => {
    assert.equal(isDetailedComponentBreakdown(rfq2026009Records), true);

    const rows = normalizeRfqInternalsList(rfq2026009Records);
    assert.equal(rows.length, 13);

    // Zero generic "Package #..." labels
    for (const r of rows) {
      assert.ok(!r.component.toLowerCase().startsWith("package #"), `Unexpected fallback label: ${r.component}`);
      assert.notEqual(r.supplierOrContract, "—");
    }

    assert.equal(rows[0].component, "Interior mechanical internals");
    assert.equal(rows[0].supplierName, "Asia");
    assert.equal(rows[0].supplierOrContract, "Asia (2026)");
    assert.equal(rows[0].unitCostEur, 12606.45);

    assert.equal(rows[4].supplierName, "Weidmüller");
    assert.equal(rows[6].supplierName, "Hailo Wind Systems GmbH & Co. KG");
    assert.equal(rows[7].component, "Ladder");
    assert.equal(rows[7].supplierName, "3S");
    assert.equal(rows[7].supplierOrContract, "3S (2027)");
    assert.equal(rows[7].unitCostEur, 3275);
    assert.equal(rows[7].specsSummary, "Fall arrest: Avanti · Resting platform: Hailo");

    assert.equal(formatCleanInternalsSupplierName("Eiffage-NX2026"), "Eiffage");
    assert.equal(formatCleanInternalsSupplierName("MPASIA (2026)"), "MPASIA");
    assert.equal(formatCleanInternalsSupplierName("Standard NDX"), "Standard NDX");
    assert.equal(formatCleanInternalsSupplierName(""), "—");

    const summary = summarizeRfqInternals(rows, 21, 0);
    assert.equal(summary.componentCount, 13);
    assert.equal(summary.pricedCount, 10);
    assert.equal(summary.unquotedCount, 3);
    assert.equal(summary.totalPerTower, 41552.18);
    assert.equal(summary.totalForProject, 872595.78);
    assert.equal(summary.grandTotalWithExtra, 872595.78);

    const legacySummary = buildInternalsSummaryFields(rfq2026009Records, "Fallback", "CTR-FALLBACK");
    assert.ok(legacySummary.internalsProvider.includes("Asia (2026)"));
    assert.ok(legacySummary.internalsContract.includes("Resolux (2026)"));
  });

  it("resolves live pricelist + logistics costs for a new RFQ and fails closed on unquoted components", () => {
    const pricelists: CatalogPricelistOption[] = [
      {
        id: "PL-3S-LADDER-2027",
        supplierId: "SUP-3s",
        supplierName: "3S",
        supplierCountry: "China",
        category: "Ladder",
        year: 2027,
        round: "Final",
        currency: "EUR",
        status: "active",
        isAwarded: true,
        awardedSow: 100,
        incoterm: "FCA",
        manufacturingSite: "China",
        items: [
          {
            towerModel: "TS125-06",
            fullTowerName: "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV",
            componentName: "Ladder",
            cuContentKg: 0,
            hollowPrice: 0,
            unitPriceExw: 3275,
            fcaPrice: 3275,
            freightCost: 0,
            quantity: 1,
            salesPriceDapGermany: null,
            salesPriceDapSpain: null,
            salesPriceDapTurkey: null,
            salesPriceDapChina: null,
          },
        ],
      },
    ];

    const logistics: CatalogLogisticsAgreement[] = [
      {
        id: "LOG-2027-3S-LADDER-TR-GESBEY",
        supplierId: "SUP-3s",
        supplierName: "3S",
        category: "Ladder",
        logisticsProvider: "3S Industry",
        incoterm: "DAP",
        deliveryDestinationType: "to_tower_manufacturer",
        destinationName: "Gesbey — Gönen",
        originCountry: "China",
        destinationCountry: "Turkey",
        transitTimeWeeks: null,
        currency: "EUR",
        exchangeRate: 1,
        status: "active",
        notes: "Region: Turkey | Valid: 2027 | Source: 3S Ladder DAP per tower",
        tiers: [
          { id: "T1", minQuantity: 1, maxQuantity: 3, costPerSet: 1315, currency: "EUR", notes: null },
          { id: "T2", minQuantity: 4, maxQuantity: 7, costPerSet: 1050, currency: "EUR", notes: null },
          { id: "T3", minQuantity: 8, maxQuantity: null, costPerSet: 780, currency: "EUR", notes: null },
        ],
      },
    ];

    const resolved = resolveTowerInternalsForRfq({
      towerModel: "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV",
      towerQty: 21,
      towerManufacturer: "Gesbey",
      towerManufacturerCountry: "Turkey",
      projectCountry: "Ukraine",
      pricelists,
      logisticsAgreements: logistics,
    });

    assert.equal(resolved.length, 12);
    const ladder = resolved.find((r) => r.component === "Ladder");
    assert.ok(ladder);
    assert.equal(ladder.supplierName, "3S");
    assert.equal(ladder.baselinePrice, 3275);
    assert.equal(ladder.logisticCost, 780);
    assert.equal(ladder.deliveryIncoterm, "DAP");

    // Fail-closed: components without pricelists stay at 0 with empty supplier
    const door = resolved.find((r) => r.component === "Tower door");
    assert.ok(door);
    assert.equal(door.baselinePrice, 0);
    assert.equal(door.supplierName, "");
  });

  it("tracks Tower Manufacturer Price deviations, enforces mandatory justification, and summarizes Nordex vs TM totals", () => {
    const withDeviations: RfqInternalsAllocationRecord[] = [
      {
        component: "Ladder",
        contract: "3S (2027)",
        baselinePrice: 3275,
        towerManufacturerPrice: 3450,
        logisticCost: 780,
        currency: "EUR",
        quantity: 1,
        deliveryIncoterm: "DAP",
        comments: "Extra local customs & steel rail bracket",
      },
      {
        component: "Service lift",
        contract: "Hailo (2027)",
        baselinePrice: 8152.35,
        towerManufacturerPrice: 8052.35,
        logisticCost: 0,
        currency: "EUR",
        quantity: 1,
        deliveryIncoterm: "DAP",
        comments: "",
      },
      {
        component: "Tower Lighting",
        contract: "Weidmüller (2027)",
        baselinePrice: 4436.37,
        towerManufacturerPrice: null,
        logisticCost: 0,
        currency: "EUR",
        quantity: 1,
        deliveryIncoterm: "DAP",
        comments: "",
      },
    ];

    const rows = normalizeRfqInternalsList(withDeviations);
    assert.equal(rows[0].nordexPriceEur, 3275);
    assert.equal(rows[0].towerManufacturerPriceEur, 3450);
    assert.equal(rows[0].hasPriceDeviation, true);
    assert.equal(rows[0].priceDeviationEur, 175);
    assert.equal(rows[0].unitCostEur, 4230); // 3450 + 780 logistics
    assert.equal(rows[0].deviationReason, "Extra local customs & steel rail bracket");

    assert.equal(rows[1].hasPriceDeviation, true);
    assert.equal(rows[1].priceDeviationEur, -100);

    assert.equal(rows[2].hasPriceDeviation, false);
    assert.equal(rows[2].towerManufacturerPriceEur, null);
    assert.equal(rows[2].unitCostEur, 4436.37);

    const summary = summarizeRfqInternals(rows, 10, 0);
    assert.equal(summary.deviationCount, 2);
    assert.equal(summary.totalNordexMaterialPerTower, 15863.72);
    assert.equal(summary.totalMaterialPerTower, 15938.72);
    assert.equal(summary.totalDeviationPerTower, 75);
    assert.equal(summary.totalPerTower, 16718.72);
    assert.equal(summary.totalForProject, 167187.2);

    // Traceability guard: Ladder has comment (OK), Service lift missing comment (BLOCKED), Tower Lighting no deviation (OK)
    const missing = findUnjustifiedInternalsDeviations(
      withDeviations.map((r) => ({
        component: r.component || "",
        baselinePrice: r.baselinePrice || 0,
        towerManufacturerPrice: r.towerManufacturerPrice,
        comments: r.comments,
      }))
    );
    assert.deepEqual(missing, ["Service lift"]);
  });

  it("includes Material - Painting System and Material - Welding Parts in Workshop Materials and backfills legacy RFQs safely", () => {
    assert.equal(BASE_CONVERSION_ITEMS[3], "Material - Painting System");
    assert.equal(BASE_CONVERSION_ITEMS[4], "Material - Welding Parts");
    const workshopCat = CONVERSION_CATEGORIES.find((c) => c.category === "Workshop Materials");
    assert.ok(workshopCat);
    assert.deepEqual([...workshopCat.items], [
      "Material - Oil Platform",
      "Material - Heavy Boiling Area",
      "Material - Painting Area",
      "Material - Painting System",
      "Material - Welding Parts",
    ]);

    const legacyRfqItems = [
      { id: "c1", name: "Material - Oil Platform", cost: 1200 },
      { id: "c2", name: "Material - Heavy Boiling Area", cost: 800 },
      { id: "c3", name: "Material - Painting Area", cost: 1500 },
      { id: "c4", name: "Labour - Cutting, Bevelling & Rolling", cost: 4000 },
    ];
    const normalized = ensureCanonicalConversionItems(legacyRfqItems, "RFQ-2026-009");
    assert.equal(normalized.length, 6);
    assert.equal(normalized[3].name, "Material - Painting System");
    assert.equal(normalized[3].cost, 0);
    assert.equal(normalized[4].name, "Material - Welding Parts");
    assert.equal(normalized[4].cost, 0);
    assert.equal(normalized[0].cost, 1200);
    assert.equal(normalized[5].name, "Labour - Cutting, Bevelling & Rolling");
    assert.equal(normalized[5].cost, 4000);

    // Idempotent: calling again does not duplicate
    const again = ensureCanonicalConversionItems(normalized, "RFQ-2026-009");
    assert.equal(again.length, 6);
  });
});
