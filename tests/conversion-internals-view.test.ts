import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInternalsSummaryFields,
  evaluateInternalsLogisticsEditability,
  findUnjustifiedInternalsDeviations,
  formatCleanInternalsSupplierName,
  isDeliveredToTmIncoterm,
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

  it("enforces Incoterm-driven logistics editability in Supplier Portal (DAP/DDP locked vs EXW/FCA/CIF editable)", () => {
    assert.equal(isDeliveredToTmIncoterm("DAP"), true);
    assert.equal(isDeliveredToTmIncoterm("DDP"), true);
    assert.equal(isDeliveredToTmIncoterm("DPU"), true);
    assert.equal(isDeliveredToTmIncoterm("CIF"), false);
    assert.equal(isDeliveredToTmIncoterm("FCA"), false);
    assert.equal(isDeliveredToTmIncoterm("EXW"), false);

    // Case A: Price List is DAP -> locked at €0
    const dapPl = evaluateInternalsLogisticsEditability({ contractIncoterm: "DAP" });
    assert.equal(dapPl.canTmEditLogistics, false);
    assert.equal(dapPl.mode, "included_in_pricelist");
    assert.equal(dapPl.lockedValueEur, 0);

    // Case B: EXW Price List + Nordex Logistics Agreement in DAP -> locked at Nordex rate
    const exwWithDapLog = evaluateInternalsLogisticsEditability({
      contractIncoterm: "EXW",
      hasNordexLogisticsAgreement: true,
      nordexLogisticsIncoterm: "DAP",
      nordexLogisticsCostEur: 780,
    });
    assert.equal(exwWithDapLog.canTmEditLogistics, false);
    assert.equal(exwWithDapLog.mode, "covered_by_logistics_dap");
    assert.equal(exwWithDapLog.lockedValueEur, 780);

    // Case C: FCA Price List without Logistics Agreement -> editable by TM
    const fcaNoLog = evaluateInternalsLogisticsEditability({
      contractIncoterm: "FCA",
      hasNordexLogisticsAgreement: false,
    });
    assert.equal(fcaNoLog.canTmEditLogistics, true);
    assert.equal(fcaNoLog.mode, "tm_quotes_full_logistics");

    // Case D: EXW Price List + Nordex Logistics Agreement in CIF (port-only) -> editable by TM to add port-to-plant inland transport
    const cifPortOnly = evaluateInternalsLogisticsEditability({
      contractIncoterm: "EXW",
      hasNordexLogisticsAgreement: true,
      nordexLogisticsIncoterm: "CIF",
      nordexLogisticsCostEur: 1200,
    });
    assert.equal(cifPortOnly.canTmEditLogistics, true);
    assert.equal(cifPortOnly.mode, "partial_logistics_port_only");
    assert.equal(cifPortOnly.nordexLogisticsCostEur, 1200);
    assert.equal(cifPortOnly.nordexLogisticsIncoterm, "CIF");
  });

  it("handles header-only pricelists missing .items without throwing when resolving Tower Lighting or Fire Detection", () => {
    const headerOnlyLighting = {
      id: "pl-lighting-header-only",
      supplierId: "sup-w",
      supplierName: "Wieland",
      supplierCountry: "Germany",
      category: "Tower Lighting",
      year: 2027,
      round: "Round 1",
      currency: "EUR",
      status: "active",
      isAwarded: true,
      awardedSow: 100,
      incoterm: "DAP",
      manufacturingSite: "Germany",
    } as unknown as CatalogPricelistOption;

    const headerOnlyFire = {
      ...headerOnlyLighting,
      id: "pl-fire-header-only",
      supplierName: "Lapp",
      category: "Fire Detection System",
    } as unknown as CatalogPricelistOption;

    const rows = resolveTowerInternalsForRfq({
      towerModel: "Tower N175/6.X IECS TCS179B-01 TiN 50HZ NCV",
      towerQty: 2,
      towerManufacturer: "KGW",
      towerManufacturerCountry: "Germany",
      projectCountry: "Germany",
      pricelists: [headerOnlyLighting, headerOnlyFire],
      logisticsAgreements: [],
    });

    assert.equal(rows.length, 12);
    const lightingRow = rows.find((r) => r.component === "Tower Lighting");
    assert.ok(lightingRow);
    assert.equal(lightingRow.baselinePrice, 0);
  });
});
