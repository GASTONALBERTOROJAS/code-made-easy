import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeNextQuotationVersionNumber,
  computeQuotationVersionDelta,
  extractInternalsDeviationsFromContracts,
  filterSubmittedQuotationsOverview,
  shouldRecordQuotationVersion,
  type RfqQuotationVersionRecord,
} from "../src/lib/rfq-quote-versions";

function makeVersion(
  overrides: Partial<RfqQuotationVersionRecord>
): RfqQuotationVersionRecord {
  return {
    id: overrides.id ?? "ver-1",
    rfqId: overrides.rfqId ?? "RFQ-2026-001",
    versionNumber: overrides.versionNumber ?? 1,
    isLatest: overrides.isLatest ?? true,
    submittedAt: overrides.submittedAt ?? "2026-12-20T10:00:00.000Z",
    submittedBy: overrides.submittedBy ?? "supplier@eiffage.com",
    submissionSource: overrides.submissionSource ?? "supplier_portal",
    revisionNote: overrides.revisionNote ?? null,
    supplierErpRef: overrides.supplierErpRef ?? "ERP-100",
    offeredIncoterm: overrides.offeredIncoterm ?? "EXW",
    conversionCurrency: overrides.conversionCurrency ?? "EUR",
    conversionTargetCurrency: overrides.conversionTargetCurrency ?? "EUR",
    conversionExchangeRate: overrides.conversionExchangeRate ?? 1.0,
    flangeCurrency: overrides.flangeCurrency ?? "EUR",
    flangeExchangeRate: overrides.flangeExchangeRate ?? 1.0,
    quoteValidityDays: overrides.quoteValidityDays ?? 30,
    quoteValidUntil: overrides.quoteValidUntil ?? "2027-01-19",
    directBuyTotal: overrides.directBuyTotal ?? 100000,
    handlingFeeAmount: overrides.handlingFeeAmount ?? 2000,
    conversionTotal: overrides.conversionTotal ?? 45000,
    additionalCostsTotal: overrides.additionalCostsTotal ?? 1500,
    towerCost: overrides.towerCost ?? 147000,
    totalLandedCost: overrides.totalLandedCost ?? 147000,
    snapshot: overrides.snapshot ?? {
      project: "Libental",
      manufacturer: "Gesbey",
      model: "TS125-06",
      qty: 21,
      grossSteelTonnage: 1747,
      hasDiscount: false,
      discountTerms: null,
      steelTariff: null,
      conversionItems: [
        { name: "Material - Painting Area", cost: 10000 },
        { name: "Labour - Longitudinal welding", cost: 35000 },
      ],
      additionalCosts: [
        {
          id: "add-1",
          itemNumber: 1,
          description: "C4/C5 Paint Upgrade",
          costPerTower: 1500,
        },
      ],
      internalsDeviations: [],
      proposedSchedule: null,
      drawingSummary: "01430-e0005478782 Rev. 0",
      tcoFile: "TCO_Libental.xlsx",
    },
    project: overrides.project ?? "Libental",
    manufacturer: overrides.manufacturer ?? "Gesbey",
    model: overrides.model ?? "TS125-06",
    qty: overrides.qty ?? 21,
    rfqStatus: overrides.rfqStatus ?? "Cotizado",
    totalVersionsForRfq: overrides.totalVersionsForRfq ?? 1,
  };
}

describe("RFQ submitted quotation versions retention and overview", () => {
  it("records versions strictly on official quotation submissions and never on dispatches, drafts, or revision requests", () => {
    assert.equal(shouldRecordQuotationVersion("dispatch"), false);
    assert.equal(shouldRecordQuotationVersion("save_draft"), false);
    assert.equal(shouldRecordQuotationVersion("request_revision"), false);
    assert.equal(shouldRecordQuotationVersion("submit_portal_quote"), true);
    assert.equal(shouldRecordQuotationVersion("submit_internal_quote"), true);
  });

  it("assigns sequential version numbers v1 -> v2 -> v3 safely", () => {
    assert.equal(computeNextQuotationVersionNumber([]), 1);
    assert.equal(computeNextQuotationVersionNumber([1]), 2);
    assert.equal(computeNextQuotationVersionNumber([1, 2]), 3);
    assert.equal(computeNextQuotationVersionNumber([2, 1]), 3);
  });

  it("computes exact v2 vs v1 deltas across conversion lines, additional costs, landed total, and terms", () => {
    const v1 = makeVersion({
      id: "ver-1",
      versionNumber: 1,
      isLatest: false,
      offeredIncoterm: "EXW",
      quoteValidityDays: 30,
      conversionTotal: 45000,
      additionalCostsTotal: 1500,
      totalLandedCost: 147000,
      snapshot: {
        project: "Libental",
        manufacturer: "Gesbey",
        model: "TS125-06",
        qty: 21,
        grossSteelTonnage: 1747,
        hasDiscount: false,
        discountTerms: null,
        steelTariff: null,
        conversionItems: [
          { name: "Material - Painting Area", cost: 10000 },
          { name: "Labour - Longitudinal welding", cost: 35000 },
        ],
        additionalCosts: [
          { id: "a1", itemNumber: 1, description: "C4/C5", costPerTower: 1500 },
        ],
        internalsDeviations: [],
        proposedSchedule: null,
        drawingSummary: null,
        tcoFile: null,
      },
    });

    const v2 = makeVersion({
      id: "ver-2",
      versionNumber: 2,
      isLatest: true,
      submittedAt: "2026-12-22T14:00:00.000Z",
      offeredIncoterm: "FCA",
      quoteValidityDays: 45,
      conversionTotal: 41500,
      additionalCostsTotal: 1200,
      totalLandedCost: 143500,
      snapshot: {
        project: "Libental",
        manufacturer: "Gesbey",
        model: "TS125-06",
        qty: 21,
        grossSteelTonnage: 1747,
        hasDiscount: false,
        discountTerms: null,
        steelTariff: null,
        conversionItems: [
          { name: "Material - Painting Area", cost: 10000 },
          { name: "Labour - Longitudinal welding", cost: 31500 },
        ],
        additionalCosts: [
          { id: "a1", itemNumber: 1, description: "C4/C5", costPerTower: 1200 },
        ],
        internalsDeviations: [],
        proposedSchedule: null,
        drawingSummary: null,
        tcoFile: null,
      },
    });

    const delta = computeQuotationVersionDelta(v2, v1);
    assert.ok(delta);
    assert.equal(delta.previousVersionNumber, 1);
    assert.equal(delta.conversionDelta, -3500);
    assert.equal(delta.additionalCostsDelta, -300);
    assert.equal(delta.landedDelta, -3500);
    assert.equal(delta.validityDaysDelta, 15);
    assert.equal(delta.incotermChanged, true);
    assert.equal(delta.changedConversionLines.length, 1);
    assert.deepEqual(delta.changedConversionLines[0], {
      name: "Labour - Longitudinal welding",
      previousCost: 35000,
      currentCost: 31500,
      delta: -3500,
    });
    assert.equal(computeQuotationVersionDelta(v1, null), null);
  });

  it("extracts only genuine Tower Manufacturer Price deviations on Internals", () => {
    const devs = extractInternalsDeviationsFromContracts([
      {
        component: "Service Lift",
        supplier: "3S Lift",
        totalEur: 12000,
        tmPriceEur: 12000,
      },
      {
        component: "Ladder",
        supplier: "Hailo",
        totalEur: 4000,
        tmPriceEur: 4350,
        tmPriceJustification: "Updated local handling surcharge",
      },
      {
        component: "Lighting",
        supplier: "Wieland",
        totalEur: 1800,
        tmPriceEur: null,
      },
    ]);

    assert.equal(devs.length, 1);
    assert.equal(devs[0].component, "Ladder");
    assert.equal(devs[0].deltaEur, 350);
    assert.equal(devs[0].justification, "Updated local handling surcharge");
  });

  it("filters Submitted Quotations Overview between Latest Only and All Versions cleanly", () => {
    const v1 = makeVersion({
      id: "v1",
      rfqId: "RFQ-2026-009",
      versionNumber: 1,
      isLatest: false,
      submittedAt: "2026-12-20T09:00:00.000Z",
      project: "Libental",
      manufacturer: "Gesbey",
      totalVersionsForRfq: 2,
    });
    const v2 = makeVersion({
      id: "v2",
      rfqId: "RFQ-2026-009",
      versionNumber: 2,
      isLatest: true,
      submittedAt: "2026-12-23T11:00:00.000Z",
      project: "Libental",
      manufacturer: "Gesbey",
      totalVersionsForRfq: 2,
    });
    const other = makeVersion({
      id: "v3",
      rfqId: "RFQ-2026-008",
      versionNumber: 1,
      isLatest: true,
      submittedAt: "2026-12-22T08:00:00.000Z",
      project: "Cluster Terrer",
      manufacturer: "CSWind Turkey",
      rfqStatus: "Adjudicado",
      totalVersionsForRfq: 1,
    });

    const latestOnly = filterSubmittedQuotationsOverview([v1, v2, other], {
      latestOnly: true,
    });
    assert.deepEqual(
      latestOnly.map((r) => r.id),
      ["v2", "v3"]
    );

    const allVersions = filterSubmittedQuotationsOverview([v1, v2, other], {
      latestOnly: false,
    });
    assert.deepEqual(
      allVersions.map((r) => r.id),
      ["v2", "v3", "v1"]
    );

    const searchGesbey = filterSubmittedQuotationsOverview([v1, v2, other], {
      latestOnly: false,
      searchQuery: "gesbey",
    });
    assert.deepEqual(
      searchGesbey.map((r) => r.id),
      ["v2", "v1"]
    );
  });
});
