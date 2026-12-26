import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildInitialGsmReviewsForScopes,
  computeDeviationBeforeAfterDiff,
  isPortalInternalsComponentEditable,
  isPortalSectionEditable,
  resolveInitialDeviationStatus,
  resolvePostGsmReviewStatus,
  resolvePostTmSubmissionStatus,
  type CostDeviationFinancialSnapshot,
} from "../src/lib/cost-deviations";

function makeSnapshot(
  overrides: Partial<CostDeviationFinancialSnapshot> = {}
): CostDeviationFinancialSnapshot {
  const steel = overrides.steelPerTowerEur ?? 90000;
  const flanges = overrides.flangesPerTowerEur ?? 12000;
  const doorFrames = overrides.doorFramesPerTowerEur ?? 4500;
  const internals = overrides.internalsPerTowerEur ?? 30000;
  const directBuy = steel + flanges + doorFrames + internals;
  const handling = overrides.handlingFeePerTowerEur ?? directBuy * 0.02;
  const conversion = overrides.conversionPerTowerEur ?? 45000;
  const towerCost = directBuy + handling + conversion;
  const transport = overrides.towerTransportPerTowerEur ?? 12000;
  const addLog = overrides.additionalLogisticsPerTowerEur ?? 0;
  const totalLanded = towerCost + transport + addLog;
  const qty = overrides.wtgQty ?? 10;

  return {
    capturedAt: "2026-12-26T10:00:00.000Z",
    versionNumber: overrides.versionNumber ?? 1,
    steelPerTowerEur: steel,
    flangesPerTowerEur: flanges,
    doorFramesPerTowerEur: doorFrames,
    internalsPerTowerEur: internals,
    directBuyPerTowerEur: directBuy,
    handlingFeePerTowerEur: handling,
    conversionPerTowerEur: conversion,
    towerCostPerTowerEur: towerCost,
    towerTransportPerTowerEur: transport,
    additionalLogisticsPerTowerEur: addLog,
    totalLandedPerTowerEur: totalLanded,
    totalProjectEur: totalLanded * qty,
    wtgQty: qty,
    internalsBreakdown: overrides.internalsBreakdown ?? [
      { component: "Service Lift", supplier: "3S Lift", costPerTowerEur: 15000 },
      { component: "Ladder", supplier: "Hailo", costPerTowerEur: 4000 },
    ],
  };
}

describe("Governed Cost Deviations (Pre-Award & Post-Award VP Workflow)", () => {
  it("enforces strict portal locking when only specific components are unlocked (e.g. Service Lift only)", () => {
    const scopes = ["internals:Service Lift"];

    // Only Internals section is open; all other sections are locked
    assert.equal(isPortalSectionEditable(scopes, "internals"), true);
    assert.equal(isPortalSectionEditable(scopes, "steel"), false);
    assert.equal(isPortalSectionEditable(scopes, "flanges"), false);
    assert.equal(isPortalSectionEditable(scopes, "door_frames"), false);
    assert.equal(isPortalSectionEditable(scopes, "conversion"), false);
    assert.equal(isPortalSectionEditable(scopes, "additional_logistics"), false);

    // Within Internals, ONLY Service Lift is editable — Ladder and Lighting stay locked
    assert.equal(isPortalInternalsComponentEditable(scopes, "Service Lift"), true);
    assert.equal(isPortalInternalsComponentEditable(scopes, "Ladder"), false);
    assert.equal(isPortalInternalsComponentEditable(scopes, "Tower Lighting"), false);

    // Normal RFQ without active scoped deviation keeps everything editable
    assert.equal(isPortalSectionEditable(null, "steel"), true);
    assert.equal(isPortalInternalsComponentEditable(null, "Ladder"), true);
  });

  it("enforces pre-award vs post-award VP unlock and Direct Buy GSM review state transitions", () => {
    // Pre-award unlocks immediately; Post-award requires VP unlock authorization first
    assert.equal(resolveInitialDeviationStatus(false), "open_for_tm");
    assert.equal(resolveInitialDeviationStatus(true), "pending_vp_unlock");

    // Direct Buy routing (fail-closed)
    const liftGsm = buildInitialGsmReviewsForScopes(["internals:Service Lift", "conversion"]);
    assert.equal(liftGsm.length, 1);
    assert.equal(liftGsm[0].module, "internals");
    assert.deepEqual(liftGsm[0].affectedComponents, ["Service Lift"]);

    // Pure Conversion deviation requires zero Direct Buy GSM reviews
    const convOnlyGsm = buildInitialGsmReviewsForScopes(["conversion"]);
    assert.equal(convOnlyGsm.length, 0);

    // After TM submits post-award Service Lift revision -> pending_gsm_review
    assert.equal(
      resolvePostTmSubmissionStatus({ isPostAward: true, gsmReviews: liftGsm }),
      "pending_gsm_review"
    );

    // After TM submits post-award Conversion-only revision -> directly pending_vp_final_approval
    assert.equal(
      resolvePostTmSubmissionStatus({ isPostAward: true, gsmReviews: convOnlyGsm }),
      "pending_vp_final_approval"
    );

    // Once Internals GSM verifies -> moves to pending_vp_final_approval for VP Before vs After sign-off
    const verifiedReviews = liftGsm.map((r) => ({ ...r, status: "verified" as const }));
    assert.equal(
      resolvePostGsmReviewStatus({ isPostAward: true, gsmReviews: verifiedReviews }),
      "pending_vp_final_approval"
    );
    // Pre-award verified -> approved directly
    assert.equal(
      resolvePostGsmReviewStatus({ isPostAward: false, gsmReviews: verifiedReviews }),
      "approved"
    );
  });

  it("computes exact Before vs After diffs per tower, total project, and individual Internals component", () => {
    const before = makeSnapshot({
      versionNumber: 1,
      wtgQty: 20,
      internalsPerTowerEur: 30000,
      handlingFeePerTowerEur: 2730,
      internalsBreakdown: [
        { component: "Service Lift", supplier: "3S Lift", costPerTowerEur: 15000 },
        { component: "Ladder", supplier: "Hailo", costPerTowerEur: 4000 },
      ],
    });

    const after = makeSnapshot({
      versionNumber: 2,
      wtgQty: 20,
      internalsPerTowerEur: 31800, // +1,800 on Service Lift
      handlingFeePerTowerEur: 2766, // +36 handling fee (2% of 1,800)
      internalsBreakdown: [
        { component: "Service Lift", supplier: "3S Lift", costPerTowerEur: 16800 },
        { component: "Ladder", supplier: "Hailo", costPerTowerEur: 4000 },
      ],
    });

    const diff = computeDeviationBeforeAfterDiff(before, after);
    assert.ok(diff);
    assert.equal(diff.wtgQty, 20);
    assert.equal(diff.deltaLandedPerTowerEur, 1836);
    assert.equal(diff.deltaProjectEur, 36720);
    assert.equal(diff.internalsDiffs.length, 1);
    assert.equal(diff.internalsDiffs[0].label, "Service Lift");
    assert.equal(diff.internalsDiffs[0].beforePerTowerEur, 15000);
    assert.equal(diff.internalsDiffs[0].afterPerTowerEur, 16800);
    assert.equal(diff.internalsDiffs[0].deltaPerTowerEur, 1800);
    assert.equal(diff.internalsDiffs[0].deltaProjectEur, 36000);
  });
});
