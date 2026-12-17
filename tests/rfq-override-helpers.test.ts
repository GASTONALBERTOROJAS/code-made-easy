import test from "node:test";
import assert from "node:assert/strict";
import {
  buildOverrideChangeSummary,
  filterOverridesForRole,
  formatContractSnapshotSummary,
  formatOverrideNotificationContent,
  getOverrideComponentLabel,
  getTargetRoleForOverrideComponent,
  isOverrideNotificationContent,
  stripOverrideNotificationPrefix,
  type OverrideNotificationSummary,
} from "../src/lib/rfq-override-helpers";

test("routes each component override to its exact module role", () => {
  assert.equal(getTargetRoleForOverrideComponent("steel"), "steel");
  assert.equal(getTargetRoleForOverrideComponent("flanges"), "flanges");
  assert.equal(getTargetRoleForOverrideComponent("door_frames"), "flanges");
  assert.equal(getTargetRoleForOverrideComponent("internals"), "internals");
});

test("formats contract snapshots and before/after summaries cleanly", () => {
  assert.equal(
    formatContractSnapshotSummary({
      provider: "ArcelorMittal",
      contract: "CRA-2027-01",
      incoterm: "FCA",
    }),
    "ArcelorMittal · CRA-2027-01 (FCA)",
  );

  assert.equal(
    formatContractSnapshotSummary({ provider: "", contract: "", incoterm: "" }),
    "Unassigned",
  );

  assert.equal(
    buildOverrideChangeSummary(
      { provider: "ArcelorMittal", contract: "CRA-2027-01", incoterm: "FCA" },
      { provider: "Tata Steel", contract: "SPOT", incoterm: "DAP" },
    ),
    "ArcelorMittal · CRA-2027-01 (FCA) → Tata Steel · SPOT (DAP)",
  );

  assert.equal(
    buildOverrideChangeSummary(
      { provider: "ArcelorMittal", contract: "CRA-2027-01", incoterm: "FCA" },
      { provider: "ArcelorMittal", contract: "CRA-2027-01", incoterm: "FCA" },
    ),
    null,
  );
});

test("formats and parses in-app override notification content", () => {
  const content = formatOverrideNotificationContent({
    componentType: "door_frames",
    rfqId: "RFQ-2026-0099",
    manufacturerName: "Windar",
    originalSummary: "Hugo Dreves · DF-2026 (EXW)",
    finalSummary: "Berg · SPOT (FCA)",
    reason: "Urgent lead time requirement",
  });

  assert.equal(isOverrideNotificationContent(content), true);
  assert.equal(getOverrideComponentLabel("door_frames"), "Door Frames");
  assert.equal(
    stripOverrideNotificationPrefix(content),
    "Door Frames modified in RFQ-2026-0099 (Windar): Hugo Dreves · DF-2026 (EXW) → Berg · SPOT (FCA). Reason: Urgent lead time requirement",
  );
});

test("enforces fail-closed role isolation when filtering overrides", () => {
  const sample: OverrideNotificationSummary[] = [
    {
      id: "OVR-1",
      projectId: "P1",
      componentType: "steel",
      overriddenContractId: "Steel B",
      status: "pending",
    },
    {
      id: "OVR-2",
      projectId: "P1",
      componentType: "flanges",
      overriddenContractId: "Flange B",
      status: "pending",
    },
    {
      id: "OVR-3",
      projectId: "P1",
      componentType: "door_frames",
      overriddenContractId: "DF B",
      status: "pending",
    },
    {
      id: "OVR-4",
      projectId: "P1",
      componentType: "internals",
      overriddenContractId: "Int B",
      status: "pending",
    },
  ];

  assert.deepEqual(
    filterOverridesForRole(sample, "steel").map((o) => o.id),
    ["OVR-1"],
  );
  assert.deepEqual(
    filterOverridesForRole(sample, "flanges").map((o) => o.id),
    ["OVR-2", "OVR-3"],
  );
  assert.deepEqual(
    filterOverridesForRole(sample, "internals").map((o) => o.id),
    ["OVR-4"],
  );
  assert.equal(filterOverridesForRole(sample, "conversion").length, 4);
  assert.equal(filterOverridesForRole(sample, "director").length, 4);
  assert.equal(filterOverridesForRole(sample, "financial", true).length, 4);
  assert.deepEqual(filterOverridesForRole(sample, "financial", false), []);
  assert.deepEqual(filterOverridesForRole(sample, null, false), []);
});
