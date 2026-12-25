import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeDirectBuyDueAtIso,
  detectMissingDirectBuyPrices,
  evaluatePriceRequestSlaStatus,
  filterPriceRequestsForRole,
  formatPriceRequestNotificationContent,
  isPriceRequestNotificationContent,
  recommendDirectBuySlaDays,
  stripPriceRequestNotificationPrefix,
  type DirectBuyPriceRequestSummary,
} from "../src/lib/direct-buy-price-alerts";

describe("direct-buy missing price list detection, 1-2d SLA, and role routing", () => {
  it("detects missing Steel, Flanges, Door Frames, and specific unpriced Internals components", () => {
    const gaps = detectMissingDirectBuyPrices({
      towerModel: "Tower N163/5.X IECS TS125-06 TiN 50HZ CCV",
      steelRequiredT: 2500,
      steelProvider: "ArcelorMittal",
      steelContractId: "CTR-STEEL-01",
      flangesRequiredSets: 10,
      flangesProvider: "",
      flangesContractId: "",
      doorFramesRequiredSets: 10,
      doorFramesProvider: "Hugo Dreves",
      doorFramesContractId: "CTR-DF-01",
      bomItems: [
        { type: "steel", name: "Steel Plates", totalPrice: 3_125_000 },
        { type: "flanges", name: "Flanges", totalPrice: 0 },
        { type: "doorframes", name: "Door Frames", totalPrice: 0 },
      ],
      internalsRows: [
        { component: "LV-Cables", hasPrice: true, nordexPriceEur: 12000 },
        { component: "Service Lift", hasPrice: false, nordexPriceEur: 0 },
        { component: "Tower Door", hasPrice: false, nordexPriceEur: 0 },
      ],
    });

    assert.deepEqual(
      gaps.map((g) => g.moduleType),
      ["flanges", "door_frames", "internals"]
    );
    assert.equal(gaps[0].targetRoleId, "flanges");
    assert.equal(gaps[1].targetRoleId, "flanges");
    assert.equal(gaps[2].targetRoleId, "internals");
    assert.deepEqual(gaps[2].missingItems, ["Service Lift", "Tower Door"]);
  });

  it("excludes Door Frames on TCS concrete hybrid towers and returns empty when all prices exist", () => {
    const gaps = detectMissingDirectBuyPrices({
      towerModel: "Tower N163/6.X IECS TCS164B-03 TiN 50HZ NCV",
      steelRequiredT: 1200,
      steelProvider: "Dillinger",
      steelContractId: "CTR-STL-02",
      flangesRequiredSets: 6,
      flangesProvider: "Iraeta",
      flangesContractId: "CTR-FLG-02",
      doorFramesRequiredSets: 6,
      doorFramesProvider: "",
      doorFramesContractId: "",
      bomItems: [
        { type: "steel", name: "Steel", totalPrice: 1_500_000 },
        { type: "flanges", name: "Flanges", totalPrice: 300_000 },
        { type: "doorframes", name: "Door Frames", totalPrice: 0 },
      ],
      internalsRows: [
        { component: "LV-Cables", hasPrice: true, nordexPriceEur: 12000 },
        { component: "Service Lift", hasPrice: true, nordexPriceEur: 24000 },
      ],
    });

    assert.deepEqual(gaps, []);
  });

  it("assigns 1 business day SLA for urgent projects and 2 business days for standard, skipping weekends", () => {
    assert.equal(recommendDirectBuySlaDays("critical"), 1);
    assert.equal(recommendDirectBuySlaDays("due_soon"), 1);
    assert.equal(recommendDirectBuySlaDays("on_track"), 2);
    assert.equal(recommendDirectBuySlaDays("no_date"), 2);

    // Friday 2026-12-25 -> +1 business day = Monday 2026-12-28
    const friday = new Date("2026-12-25T10:00:00.000Z");
    assert.equal(computeDirectBuyDueAtIso(1, friday).slice(0, 10), "2026-12-28");
    // Friday 2026-12-25 -> +2 business days = Tuesday 2026-12-29
    assert.equal(computeDirectBuyDueAtIso(2, friday).slice(0, 10), "2026-12-29");

    const overdue = evaluatePriceRequestSlaStatus(
      "2026-12-24T10:00:00.000Z",
      "pending",
      friday
    );
    assert.equal(overdue.state, "overdue");

    const resolved = evaluatePriceRequestSlaStatus(
      "2026-12-24T10:00:00.000Z",
      "resolved",
      friday
    );
    assert.equal(resolved.state, "resolved");
  });

  it("enforces fail-closed role isolation and formats in-app notification payloads cleanly", () => {
    const sample: DirectBuyPriceRequestSummary[] = [
      {
        id: "PRQ-1",
        projectId: "p1",
        projectName: "Libental",
        rfqId: "RFQ-2026-009",
        towerModel: "TS125-06",
        moduleType: "steel",
        targetRoleId: "steel",
        missingItems: ["Steel plate price list rate"],
        urgencyLevel: "critical",
        slaDays: 1,
        dueAt: "2026-12-28T10:00:00.000Z",
        status: "pending",
        requestedBy: "Oriol Arana",
        requestedByRole: "Conversion",
        notes: null,
        createdAt: "2026-12-25T10:00:00.000Z",
        resolvedAt: null,
        resolvedBy: null,
      },
      {
        id: "PRQ-2",
        projectId: "p1",
        projectName: "Libental",
        rfqId: "RFQ-2026-009",
        towerModel: "TS125-06",
        moduleType: "internals",
        targetRoleId: "internals",
        missingItems: ["Service Lift", "Tower Door"],
        urgencyLevel: "critical",
        slaDays: 1,
        dueAt: "2026-12-28T10:00:00.000Z",
        status: "pending",
        requestedBy: "Oriol Arana",
        requestedByRole: "Conversion",
        notes: null,
        createdAt: "2026-12-25T10:00:00.000Z",
        resolvedAt: null,
        resolvedBy: null,
      },
    ];

    assert.deepEqual(
      filterPriceRequestsForRole(sample, "steel").map((r) => r.id),
      ["PRQ-1"]
    );
    assert.deepEqual(
      filterPriceRequestsForRole(sample, "internals").map((r) => r.id),
      ["PRQ-2"]
    );
    assert.deepEqual(filterPriceRequestsForRole(sample, "flanges"), []);
    assert.deepEqual(filterPriceRequestsForRole(sample, "financial"), []);
    assert.equal(filterPriceRequestsForRole(sample, "conversion").length, 2);

    const msg = formatPriceRequestNotificationContent({
      moduleType: "internals",
      projectName: "Libental",
      towerModel: "TS125-06",
      rfqId: "RFQ-2026-009",
      missingItems: ["Service Lift", "Tower Door"],
      slaDays: 1,
      dueAtIso: "2026-12-28T10:00:00.000Z",
    });
    assert.equal(isPriceRequestNotificationContent(msg), true);
    assert.ok(stripPriceRequestNotificationPrefix(msg).includes("1 business day"));
  });
});
