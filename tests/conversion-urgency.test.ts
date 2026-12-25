import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CAPA_OI_LEAD_TIME_DAYS,
  URGENCY_GREEN_THRESHOLD_DAYS,
  compareProjectsForConversionList,
  computeProjectUrgency,
} from "../src/lib/conversion-urgency";

describe("Conversion Projects Capa Planning Urgency Classification", () => {
  const capaSnapshotDate = new Date("2026-12-14T00:00:00Z");

  it("matches exact Capa_Planung_MS12 Steel Demand values across Red, Yellow, and Green samples", () => {
    assert.equal(CAPA_OI_LEAD_TIME_DAYS, 263);
    assert.equal(URGENCY_GREEN_THRESHOLD_DAYS, 30);

    // R93 Honkakangas: 1. exworks = 2026-04-27 -> OI = 2025-08-07 -> -494 days (Red)
    const honkakangas = computeProjectUrgency({
      firstExwDate: "2026-04-27",
      referenceDate: capaSnapshotDate,
    });
    assert.equal(honkakangas.oiNecessaryDate, "2025-08-07");
    assert.equal(honkakangas.daysToOi, -494);
    assert.equal(honkakangas.level, "critical");

    // R581 SNG_Sisecam Lüleburgaz: 1. exworks = 2027-09-06 -> OI = 2026-12-17 -> +3 days (Yellow)
    const sisecam = computeProjectUrgency({
      firstExwDate: "2027-09-06",
      referenceDate: capaSnapshotDate,
    });
    assert.equal(sisecam.oiNecessaryDate, "2026-12-17");
    assert.equal(sisecam.daysToOi, 3);
    assert.equal(sisecam.level, "due_soon");

    // R611 Twistenberg: 1. exworks = 2027-10-04 -> OI = 2027-01-14 -> +31 days (Green)
    const twistenberg = computeProjectUrgency({
      firstExwDate: "2027-10-04",
      referenceDate: capaSnapshotDate,
    });
    assert.equal(twistenberg.oiNecessaryDate, "2027-01-14");
    assert.equal(twistenberg.daysToOi, 31);
    assert.equal(twistenberg.level, "on_track");

    // R750 Dörphof: 1. exworks = 2028-01-31 -> OI = 2027-05-13 -> +150 days (Green)
    const dorphof = computeProjectUrgency({
      firstExwDate: "2028-01-31",
      referenceDate: capaSnapshotDate,
    });
    assert.equal(dorphof.oiNecessaryDate, "2027-05-13");
    assert.equal(dorphof.daysToOi, 150);
    assert.equal(dorphof.level, "on_track");
  });

  it("enforces exact IconSet boundary conditions (-1 Red, 0 Yellow, 29 Yellow, 30 Green) and handles ordered/no_date", () => {
    const ref = new Date("2026-12-14T00:00:00Z");
    const addDaysIso = (daysFromRef: number) =>
      new Date(ref.getTime() + daysFromRef * 86400000).toISOString().slice(0, 10);

    // daysToOi = -1 -> critical
    assert.equal(
      computeProjectUrgency({ firstExwDate: addDaysIso(262), referenceDate: ref }).level,
      "critical"
    );
    // daysToOi = 0 -> due_soon
    assert.equal(
      computeProjectUrgency({ firstExwDate: addDaysIso(263), referenceDate: ref }).level,
      "due_soon"
    );
    // daysToOi = 29 -> due_soon
    assert.equal(
      computeProjectUrgency({ firstExwDate: addDaysIso(292), referenceDate: ref }).level,
      "due_soon"
    );
    // daysToOi = 30 -> on_track
    assert.equal(
      computeProjectUrgency({ firstExwDate: addDaysIso(293), referenceDate: ref }).level,
      "on_track"
    );

    // Awarded project -> ordered (does not trigger red alert)
    const awarded = computeProjectUrgency({
      firstExwDate: "2026-04-27",
      isAwarded: true,
      referenceDate: ref,
    });
    assert.equal(awarded.level, "ordered");
    assert.equal(awarded.daysToOi, -494);

    // Missing date -> fail-closed no_date
    const noDate = computeProjectUrgency({
      firstExwDate: null,
      referenceDate: ref,
    });
    assert.equal(noDate.level, "no_date");
    assert.equal(noDate.daysToOi, null);
    assert.equal(noDate.oiNecessaryDate, null);
  });

  it("sorts projects strictly from most urgent to least urgent, placing no_date and ordered last", () => {
    const projects = [
      { projectName: "Green Far", urgency: computeProjectUrgency({ firstExwDate: "2028-01-31", referenceDate: capaSnapshotDate }) },
      { projectName: "Awarded Past", urgency: computeProjectUrgency({ firstExwDate: "2026-04-27", isAwarded: true, referenceDate: capaSnapshotDate }) },
      { projectName: "No Date Project", urgency: computeProjectUrgency({ firstExwDate: null, referenceDate: capaSnapshotDate }) },
      { projectName: "Yellow Soon", urgency: computeProjectUrgency({ firstExwDate: "2027-09-06", referenceDate: capaSnapshotDate }) },
      { projectName: "Red Severe", urgency: computeProjectUrgency({ firstExwDate: "2026-04-27", referenceDate: capaSnapshotDate }) },
      { projectName: "Red Mild", urgency: computeProjectUrgency({ firstExwDate: "2027-08-20", referenceDate: capaSnapshotDate }) },
      { projectName: "Green Near", urgency: computeProjectUrgency({ firstExwDate: "2027-10-04", referenceDate: capaSnapshotDate }) },
    ];

    const mostUrgent = [...projects].sort((a, b) =>
      compareProjectsForConversionList(a, b, "urgency_desc")
    );
    assert.deepEqual(
      mostUrgent.map((p) => p.projectName),
      [
        "Red Severe",
        "Red Mild",
        "Yellow Soon",
        "Green Near",
        "Green Far",
        "No Date Project",
        "Awarded Past",
      ]
    );

    const leastUrgent = [...projects].sort((a, b) =>
      compareProjectsForConversionList(a, b, "urgency_asc")
    );
    assert.deepEqual(
      leastUrgent.map((p) => p.projectName),
      [
        "Green Far",
        "Green Near",
        "Yellow Soon",
        "Red Mild",
        "Red Severe",
        "No Date Project",
        "Awarded Past",
      ]
    );
  });
});
