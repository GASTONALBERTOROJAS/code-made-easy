import test from "node:test";
import assert from "node:assert/strict";
import {
  buildScheduleProposalFromEdits,
  computeWeekDelta,
  hasScheduleDeviation,
  shiftScheduleEntriesByWeeks,
  validateScheduleProposal,
} from "../src/lib/schedule-proposal";

test("shifts production schedule by weeks and computes exact 1st EXW delta", () => {
  const initial = [
    { date: "2027-11-22", cw: 47, sections: 3 },
    { date: "2027-11-29", cw: 48, sections: 3 },
  ];

  const shifted = shiftScheduleEntriesByWeeks(initial, 2);
  assert.equal(shifted[0].date, "2027-12-06");
  assert.equal(shifted[1].date, "2027-12-13");
  assert.equal(computeWeekDelta("2027-11-22", shifted[0].date), 2);

  const proposal = buildScheduleProposalFromEdits({
    status: "proposed",
    initialWeeklySchedule: initial,
    initialFirstExwDate: "2027-11-22",
    totalRequiredSections: 6,
    proposedWeeklySchedule: shifted,
    reason: "Line full in CW47",
  });

  assert.equal(proposal.deltaWeeks, 2);
  assert.equal(proposal.proposedTotalSections, 6);
  assert.equal(validateScheduleProposal(proposal).valid, true);
  assert.equal(hasScheduleDeviation(proposal), true);
});

test("validates total sections match and detects unchanged confirmed schedule", () => {
  const initial = [
    { date: "2027-11-22", cw: 47, sections: 3 },
    { date: "2027-11-29", cw: 48, sections: 3 },
  ];

  const confirmed = buildScheduleProposalFromEdits({
    status: "confirmed",
    initialWeeklySchedule: initial,
    initialFirstExwDate: "2027-11-22",
    totalRequiredSections: 6,
    proposedWeeklySchedule: initial,
    reason: "",
  });
  assert.equal(validateScheduleProposal(confirmed).valid, true);
  assert.equal(hasScheduleDeviation(confirmed), false);

  const mismatched = buildScheduleProposalFromEdits({
    status: "proposed",
    initialWeeklySchedule: initial,
    initialFirstExwDate: "2027-11-22",
    totalRequiredSections: 6,
    proposedWeeklySchedule: [{ date: "2027-12-06", cw: 49, sections: 4 }],
    reason: "Only 4 sections",
  });
  assert.equal(validateScheduleProposal(mismatched).valid, false);
});
