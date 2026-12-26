import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  antiDumpingPercentToFraction,
  buildMtfTowerCodeCandidates,
  buildPortalSteelMatrixDefaults,
  computeDefaultGrossSteel,
  normalizeAntiDumpingToPercent,
  resolvePerModelNetSteelMt,
  sanitizeRfqGrossSteel,
} from "../src/lib/rfq-steel-tonnage";

describe("rfq-steel-tonnage MTF resolution, 3% default scrap, and fail-closed behavior", () => {
  it("matches hybrid TCS Master Schedule codes without letter suffix (TCS164-03 -> TCS164B-03)", () => {
    const candidates = buildMtfTowerCodeCandidates(
      "Tower N163/6.X IECS TCS164-03 (N23) TiN 50HZ NCV"
    );
    assert.ok(candidates.includes("TCS164-03"));
    assert.ok(candidates.includes("TCS164B-03"));
    assert.ok(candidates.includes("TCS164N-03"));
  });

  it("computes default Gross Steel at 3% scrap and fails closed to 0 when MTF is missing", () => {
    // Altendonop: 186.11 * 2 = 372 -> +3% = 383
    assert.equal(computeDefaultGrossSteel(372), 383);
    // Cluster Terrer: 339.11 * 5 = 1696 -> +3% = 1747
    assert.equal(computeDefaultGrossSteel(1696), 1747);
    // Libental TS125-06 (missing MTF): 0 -> 0 (never invents 250t!)
    assert.equal(computeDefaultGrossSteel(0), 0);
    assert.equal(computeDefaultGrossSteel(null), 0);
  });

  it("rejects corrupted historical Gross Steel lower than Net Steel (Cluster Terrer 268t / 1473t bug)", () => {
    assert.equal(sanitizeRfqGrossSteel(1696, 268), 1747);
    assert.equal(sanitizeRfqGrossSteel(1696, 1473), 1747);
    assert.equal(sanitizeRfqGrossSteel(1696, 1780), 1780);
    assert.equal(sanitizeRfqGrossSteel(0, 0), 0);
  });

  it("resolves exact per-model net steel in multi-model projects without averaging across models", () => {
    const multiTowers = [
      { model: "Tower N149/5.X IECS TS125-04 TiN 50HZ NCV", count: 3, netSteelPerTowerMt: 354.79 },
      { model: "Tower N163/6.X IECS TCS164-03 (N23) TiN 50HZ NCV", count: 2, netSteelPerTowerMt: 167.06 },
      { model: "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV", count: 1, netSteelPerTowerMt: 0 },
    ];

    const ts125 = resolvePerModelNetSteelMt({
      modelName: "Tower N149/5.X IECS TS125-04 TiN 50HZ NCV",
      towers: multiTowers,
      singleModelProjectTotalSteel: 1399,
      singleModelProjectQty: 6,
    });
    assert.equal(ts125.hasMtfWeight, true);
    assert.equal(ts125.netSteelPerTowerMt, 354.79);

    const tcs164 = resolvePerModelNetSteelMt({
      modelName: "Tower N163/6.X IECS TCS164-03 (N23) TiN 50HZ NCV",
      towers: multiTowers,
      singleModelProjectTotalSteel: 1399,
      singleModelProjectQty: 6,
    });
    assert.equal(tcs164.hasMtfWeight, true);
    assert.equal(tcs164.netSteelPerTowerMt, 167.06);

    // Missing MTF model stays strictly 0 (never averages other models or invents 250t)
    const missing = resolvePerModelNetSteelMt({
      modelName: "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV",
      towers: multiTowers,
      singleModelProjectTotalSteel: 1399,
      singleModelProjectQty: 6,
    });
    assert.equal(missing.hasMtfWeight, false);
    assert.equal(missing.netSteelPerTowerMt, 0);
  });

  it("hydrates Portal default steel matrix from real RFQ contracts instead of fake POSCO/Arcelor mocks", () => {
    const rows = buildPortalSteelMatrixDefaults({
      perTowerGrossMt: 349,
      rfqTotalQty: 5,
      steelContracts: [
        {
          id: "alloc-1",
          supplierName: "Dillinger",
          contractId: "CTR-2027-DILLINGER",
          allocatedQty: 1696,
          incoterm: "FCA",
          portOfEntry: "Dillingen",
        },
      ],
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].component, "Dillinger");
    assert.equal(rows[0].contract, "CTR-2027-DILLINGER");
    assert.equal(rows[0].quantity, 349);

    // When MTF is missing (0t), quantity stays 0 cleanly
    const missingRows = buildPortalSteelMatrixDefaults({
      perTowerGrossMt: 0,
      rfqTotalQty: 21,
      steelProvider: "ArcelorMittal",
      steelContract: "CTR-2027-AM",
    });
    assert.equal(missingRows.length, 1);
    assert.equal(missingRows[0].component, "ArcelorMittal");
    assert.equal(missingRows[0].quantity, 0);
  });

  it("converts Anti-Dumping consistently between Conversion decimals (0.15) and Portal percentages (15%)", () => {
    // Nordex -> Portal: 0.15 fraction becomes 15%
    assert.equal(normalizeAntiDumpingToPercent(null, 0.15), 15);
    assert.equal(normalizeAntiDumpingToPercent(undefined, 0.225), 22.5);
    assert.equal(normalizeAntiDumpingToPercent(null, 0), 0);

    // Explicit Portal antiDumpingPct always wins (even for sub-1% rates like 0.5%)
    assert.equal(normalizeAntiDumpingToPercent(0.5, 0.005), 0.5);
    assert.equal(normalizeAntiDumpingToPercent(15, 0.15), 15);

    // Legacy portal row that previously stored 18.5 directly in antiDumping (without antiDumpingPct)
    assert.equal(normalizeAntiDumpingToPercent(null, 18.5), 18.5);

    // Portal -> Nordex: 15% becomes 0.15 decimal fraction (so Conversion displays 0.15 * 100 = 15%)
    assert.equal(antiDumpingPercentToFraction(15), 0.15);
    assert.equal(antiDumpingPercentToFraction(0.5), 0.005);
    assert.equal(antiDumpingPercentToFraction(""), 0);

    // End-to-end hydration inside buildPortalSteelMatrixDefaults
    const steelRows = buildPortalSteelMatrixDefaults({
      perTowerGrossMt: 172,
      rfqTotalQty: 2,
      steelAntiDumping: 0.15,
      steelContracts: [
        {
          id: "s1",
          supplierName: "Posco",
          contractId: "CTR-POSCO",
          allocatedQty: 344,
          antiDumping: 0.181,
        },
      ],
    });
    assert.equal(steelRows[0].antiDumpingPct, 18.1);
  });
});
