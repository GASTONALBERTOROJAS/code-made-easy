import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDrawingSnapshotFromMap,
  compareSnapshotsAgainstCurrentCatalog,
  extractModelNamesFromRfqModelString,
  formatDrawingEntryLabel,
  formatDrawingSnapshotSummary,
  isRfqSnapshotFrozen,
  lookupDrawingInSnapshot,
  resolveImmutableSnapshotsOnSave,
  type RfqDrawingSnapshot,
} from "../src/lib/rfq-snapshots";

describe("rfq-snapshots immutability and catalog drift detection", () => {
  it("extracts deduplicated tower model names from single and multi-model strings", () => {
    assert.deepEqual(
      extractModelNamesFromRfqModelString(
        "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV (21) | Tower N163/5.X IECS TS118-03 (4)"
      ),
      [
        "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV",
        "Tower N163/5.X IECS TS118-03",
      ]
    );

    assert.deepEqual(extractModelNamesFromRfqModelString("TS125-06 (5) | TS125-06 (2)"), [
      "TS125-06",
    ]);
  });

  it("marks RFQs as frozen once dispatched or submitted, while keeping drafts mutable", () => {
    assert.equal(isRfqSnapshotFrozen({ status: "Borrador", accessToken: null }), false);
    assert.equal(isRfqSnapshotFrozen({ status: "Pendiente", accessToken: null }), false);
    assert.equal(isRfqSnapshotFrozen({ status: "Pendiente", accessToken: "tok-123" }), true);
    assert.equal(
      isRfqSnapshotFrozen({ status: "Pendiente", dispatchedToEmail: "supplier@test.com" }),
      true
    );
    assert.equal(
      isRfqSnapshotFrozen({ status: "Pendiente", submittedAt: "2026-12-25T10:00:00.000Z" }),
      true
    );
    assert.equal(isRfqSnapshotFrozen({ status: "Cotizado", accessToken: null }), true);
    assert.equal(isRfqSnapshotFrozen({ status: "Adjudicado", accessToken: null }), true);
  });

  it("preserves frozen TCO and Drawing snapshots when editing an already-dispatched RFQ", () => {
    const frozenDrawing: RfqDrawingSnapshot = {
      capturedAt: "2026-12-01T08:00:00.000Z",
      models: [
        {
          modelName: "Tower N163 TS125-06",
          towerCode: "TS125-06",
          drawingNoIec: "E00011111",
          drawingNoDibt: null,
          drawingRevision: "01",
          statusCode: "40",
          statusLabel: "Released",
          anchorCageDrawing: null,
        },
      ],
    };

    const newerDrawing: RfqDrawingSnapshot = {
      capturedAt: "2026-12-25T08:00:00.000Z",
      models: [
        {
          modelName: "Tower N163 TS125-06",
          towerCode: "TS125-06",
          drawingNoIec: "E00011111",
          drawingNoDibt: null,
          drawingRevision: "02",
          statusCode: "50",
          statusLabel: "Final",
          anchorCageDrawing: null,
        },
      ],
    };

    const frozenTco = { tcoFile: "TCO_ProjectA_Rev01.xlsx", specs: { paintingSystem: "C3/C4" } };
    const newerTco = { tcoFile: "TCO_ProjectA_Rev02.xlsx", specs: { paintingSystem: "C5M" } };

    // Dispatched RFQ must NEVER overwrite TCO or Drawing
    const frozenResult = resolveImmutableSnapshotsOnSave({
      existingRfq: {
        accessToken: "tok-dispatched",
        status: "Pendiente",
        tcoSnapshot: frozenTco,
        drawingSnapshot: frozenDrawing,
      },
      incomingTco: newerTco,
      incomingDrawing: newerDrawing,
    });

    assert.equal(frozenResult.preservedFrozen, true);
    assert.deepEqual(frozenResult.tcoSnapshot, frozenTco);
    assert.deepEqual(frozenResult.drawingSnapshot, frozenDrawing);

    // Brand-new RFQ picks up the updated TCO and Drawing cleanly
    const newRfqResult = resolveImmutableSnapshotsOnSave({
      existingRfq: null,
      incomingTco: newerTco,
      incomingDrawing: newerDrawing,
    });

    assert.equal(newRfqResult.preservedFrozen, false);
    assert.deepEqual(newRfqResult.tcoSnapshot, newerTco);
    assert.deepEqual(newRfqResult.drawingSnapshot, newerDrawing);
  });

  it("detects TCO and Drawing updates after dispatch without mutating snapshots", () => {
    const sentDrawing = buildDrawingSnapshotFromMap(
      ["Tower N163 TS125-06"],
      {
        "Tower N163 TS125-06": {
          towerCode: "TS125-06",
          drawingNoIec: "E00045001",
          drawingNoDibt: null,
          drawingRevision: "01",
          statusCode: "40",
          statusLabel: "Status 40",
          anchorCageDrawing: null,
        },
      },
      "2026-12-01T00:00:00.000Z"
    );

    const currentDrawing = buildDrawingSnapshotFromMap(
      ["Tower N163 TS125-06"],
      {
        "Tower N163 TS125-06": {
          towerCode: "TS125-06",
          drawingNoIec: "E00045001",
          drawingNoDibt: null,
          drawingRevision: "02",
          statusCode: "50",
          statusLabel: "Status 50",
          anchorCageDrawing: null,
        },
      },
      "2026-12-25T00:00:00.000Z"
    );

    const sentTco = {
      tcoFile: "TCO_Libental_R1.xlsx",
      specs: { tcoRevision: "Rev 01", paintingSystem: "C3 (h)/C4 (h) - standard" },
      activeOptions: [{ name: "Aviation Lights", status: "YES" }],
    };
    const currentTco = {
      tcoFile: "TCO_Libental_R2.xlsx",
      specs: { tcoRevision: "Rev 02", paintingSystem: "C4/C5 Offshore" },
      activeOptions: [{ name: "Aviation Lights", status: "YES" }],
    };

    const alert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: true,
      sentTco,
      currentTco,
      sentDrawing,
      currentDrawing,
    });

    assert.equal(alert.hasAnyUpdate, true);
    assert.equal(alert.hasTcoUpdate, true);
    assert.equal(alert.hasDrawingUpdate, true);
    assert.equal(alert.summaryLabel, "TCO & Drawing Updated");
    assert.deepEqual(
      alert.tcoDiffs.map((d) => d.label),
      ["TCO Document", "TCO Revision", "Painting System"]
    );
    assert.equal(alert.drawingDiffs.length, 1);
    assert.equal(alert.drawingDiffs[0].sentDrawing, "E00045001 (Rev 01)");
    assert.equal(alert.drawingDiffs[0].currentDrawing, "E00045001 (Rev 02)");

    // Unfrozen draft does not emit post-dispatch update alerts
    const draftAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: false,
      sentTco,
      currentTco,
      sentDrawing,
      currentDrawing,
    });
    assert.equal(draftAlert.hasAnyUpdate, false);
    assert.equal(draftAlert.summaryLabel, null);

    // Legacy RFQ without a persisted drawingSnapshot does not emit false-positive Drawing alerts
    const legacyAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: true,
      sentTco,
      currentTco: sentTco,
      sentDrawing: null,
      currentDrawing,
    });
    assert.equal(legacyAlert.hasDrawingUpdate, false);
    assert.equal(legacyAlert.hasAnyUpdate, false);

    // Dispatched RFQ explicitly frozen with 0 drawings alerts once Engineering releases a drawing
    const newlyReleasedAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: true,
      sentTco,
      currentTco: sentTco,
      sentDrawing: { capturedAt: "2026-12-01T00:00:00.000Z", models: [] },
      currentDrawing,
    });
    assert.equal(newlyReleasedAlert.hasDrawingUpdate, true);
    assert.equal(newlyReleasedAlert.summaryLabel, "Drawing Updated");
  });

  it("looks up models in snapshot by canonical tower code and formats labels cleanly", () => {
    const snap = buildDrawingSnapshotFromMap(["Tower N163 TS125-06"], {
      "Tower N163 TS125-06": {
        towerCode: "TS125-06",
        drawingNoIec: "E00099999",
        drawingNoDibt: "D00088888",
        drawingRevision: "03",
        statusCode: "40",
        statusLabel: "Status 40",
        anchorCageDrawing: null,
      },
    });

    const found = lookupDrawingInSnapshot(snap, "TS125-06");
    assert.equal(found?.drawingNoIec, "E00099999");
    assert.equal(formatDrawingEntryLabel(found), "IEC: E00099999 / DIBt: D00088888 (Rev 03)");
    assert.equal(
      formatDrawingSnapshotSummary(snap),
      "IEC: E00099999 / DIBt: D00088888 (Rev 03)"
    );
  });

  it("preserves sourceFile & documentDate in snapshots, falls back to sourceFile when drawingNo is null, and detects sourceFile updates without legacy false positives", () => {
    const mlcSnap = buildDrawingSnapshotFromMap(["TC120N-04"], {
      "TC120N-04": {
        towerCode: "TC120N-04",
        drawingNoIec: null,
        drawingNoDibt: null,
        drawingRevision: null,
        statusCode: "MLC_ONLY",
        statusLabel: "Engineering Loads / MLC Only",
        anchorCageDrawing: null,
        sourceFile: "Delta4000 N175 6.X TC120N-04_02_02 _for MLC.xlsx",
        documentDate: "2026-01-16",
      },
    });

    const mlcEntry = lookupDrawingInSnapshot(mlcSnap, "TC120N-04");
    assert.equal(mlcEntry?.sourceFile, "Delta4000 N175 6.X TC120N-04_02_02 _for MLC.xlsx");
    assert.equal(mlcEntry?.documentDate, "2026-01-16");
    assert.equal(
      formatDrawingEntryLabel(mlcEntry),
      "Delta4000 N175 6.X TC120N-04_02_02 _for MLC.xlsx"
    );

    // Frozen snapshot with recorded sourceFile alerts when a newer file is uploaded
    const sentWithFile = buildDrawingSnapshotFromMap(["TCS164B-03"], {
      "TCS164B-03": {
        towerCode: "TCS164B-03",
        drawingNoIec: "01430-e0005478782",
        drawingNoDibt: null,
        drawingRevision: "01",
        statusCode: "40",
        statusLabel: "Status 40",
        anchorCageDrawing: null,
        sourceFile: "TCS164B-03_Rev01_for_Procurement.xlsm",
      },
    });
    const currentWithNewFile = buildDrawingSnapshotFromMap(["TCS164B-03"], {
      "TCS164B-03": {
        towerCode: "TCS164B-03",
        drawingNoIec: "01430-e0005478782",
        drawingNoDibt: null,
        drawingRevision: "01",
        statusCode: "40",
        statusLabel: "Status 40",
        anchorCageDrawing: null,
        sourceFile: "TCS164B-03_Rev02_for_Procurement.xlsm",
      },
    });

    const fileChangedAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: true,
      sentTco: null,
      currentTco: null,
      sentDrawing: sentWithFile,
      currentDrawing: currentWithNewFile,
    });
    assert.equal(fileChangedAlert.hasDrawingUpdate, true);

    // Legacy frozen snapshot (sourceFile === undefined) must NOT trigger a false-positive alert
    const legacySentNoFileField: RfqDrawingSnapshot = {
      capturedAt: "2026-12-01T00:00:00.000Z",
      models: [
        {
          modelName: "TCS164B-03",
          towerCode: "TCS164B-03",
          drawingNoIec: "01430-e0005478782",
          drawingNoDibt: null,
          drawingRevision: "01",
          statusCode: "40",
          statusLabel: "Status 40",
          anchorCageDrawing: null,
        },
      ],
    };
    const legacyAlert = compareSnapshotsAgainstCurrentCatalog({
      isFrozen: true,
      sentTco: null,
      currentTco: null,
      sentDrawing: legacySentNoFileField,
      currentDrawing: currentWithNewFile,
    });
    assert.equal(legacyAlert.hasDrawingUpdate, false);
  });
});
