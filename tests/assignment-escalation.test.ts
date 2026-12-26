import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWeeklyEscalationPlan,
  computePendingDays,
  ESCALATION_2W_PREFIX,
  formatOverdueEscalationNotification,
  formatWeeklyModuleNotification,
  getIsoWeekKey,
  WEEKLY_REMINDER_PREFIX,
  type EscalationCandidateProjectInput,
} from "../src/lib/assignment-escalation";

const FIXED_NOW = new Date("2026-12-28T09:00:00Z");

test("getIsoWeekKey computes canonical ISO calendar week keys cleanly", () => {
  assert.equal(getIsoWeekKey(new Date("2026-12-28T09:00:00Z")), "2026-W53");
  assert.equal(getIsoWeekKey(new Date("2026-01-05T09:00:00Z")), "2026-W02");
});

test("computePendingDays calculates whole elapsed days safely and returns 0 on missing/future dates", () => {
  assert.equal(computePendingDays("2026-12-10T09:00:00Z", FIXED_NOW), 18);
  assert.equal(computePendingDays("2026-12-14T09:00:00Z", FIXED_NOW), 14);
  assert.equal(computePendingDays("2026-12-30T09:00:00Z", FIXED_NOW), 0);
  assert.equal(computePendingDays(null, FIXED_NOW), 0);
});

test("buildWeeklyEscalationPlan enforces Option A scope (active + in-process or urgent) and >2 weeks GSM/Director escalation", () => {
  const candidates: EscalationCandidateProjectInput[] = [
    // 1. Ordered / awarded -> excluded completely
    {
      projectKey: "p-ordered",
      projectName: "Ordered Farm",
      country: "Germany",
      towerModel: "TS125",
      qtyTowers: 5,
      assignedGsm: "Ana",
      isAwardedOrOrdered: true,
      urgencyLevel: "ordered",
      daysUntilOi: -50,
      firstExwDate: "2026-06-01",
      hasActiveRfq: true,
      hasPendingDirectBuyRequest: true,
      hasPendingTowerLogRequest: true,
      missingModules: ["steel", "logistics"],
    },
    // 2. Active On-Track and NOT in process -> excluded under Option A (prevents spam)
    {
      projectKey: "p-far-out",
      projectName: "Future Farm 2028",
      country: "Spain",
      towerModel: "TS125",
      qtyTowers: 10,
      assignedGsm: "Carlos",
      isAwardedOrOrdered: false,
      urgencyLevel: "on_track",
      daysUntilOi: 120,
      firstExwDate: "2028-06-01",
      hasActiveRfq: false,
      hasPendingDirectBuyRequest: false,
      hasPendingTowerLogRequest: false,
      missingModules: ["steel", "flanges", "internals", "logistics"],
    },
    // 3. Active In-Process (RFQ active) and pending > 14 days (18d) -> included + escalated!
    {
      projectKey: "p-libental",
      projectName: "Libental",
      country: "Ukraine",
      towerModel: "TS125-06",
      qtyTowers: 21,
      assignedGsm: "Gaston Rojas",
      isAwardedOrOrdered: false,
      urgencyLevel: "on_track",
      daysUntilOi: 80,
      firstExwDate: "2027-11-18",
      hasActiveRfq: true,
      hasPendingDirectBuyRequest: false,
      hasPendingTowerLogRequest: true,
      missingModules: ["steel", "logistics"],
      pendingSinceByModule: {
        steel: "2026-12-10T09:00:00Z", // 18 days -> > 14d escalates!
        logistics: "2026-12-20T09:00:00Z", // 8 days -> weekly reminder only
      },
    },
    // 4. Urgent (Critical < 0d) with 10 days pending -> included in weekly reminder, NOT > 14d escalated yet
    {
      projectKey: "p-critical",
      projectName: "Frettertal",
      country: "Germany",
      towerModel: "TCS164-03",
      qtyTowers: 5,
      assignedGsm: null,
      isAwardedOrOrdered: false,
      urgencyLevel: "critical",
      daysUntilOi: -170,
      firstExwDate: "2027-03-29",
      hasActiveRfq: false,
      hasPendingDirectBuyRequest: false,
      hasPendingTowerLogRequest: false,
      missingModules: ["flanges", "internals"],
      pendingSinceByModule: {
        flanges: "2026-12-18T09:00:00Z", // 10 days
        internals: "2026-12-18T09:00:00Z", // 10 days
      },
    },
  ];

  const plan = buildWeeklyEscalationPlan(candidates, FIXED_NOW);
  assert.equal(plan.evaluatedActiveProjects, 3);
  assert.equal(plan.totalPendingProjects, 2); // Libental + Frettertal only
  assert.equal(plan.totalEscalatedProjects, 1); // Libental (steel = 18d > 14d)

  assert.equal(plan.digestsByModule.steel.totalPending, 1);
  assert.equal(plan.digestsByModule.steel.escalatedCount, 1);
  assert.equal(plan.digestsByModule.logistics.totalPending, 1);
  assert.equal(plan.digestsByModule.logistics.escalatedCount, 0);
  assert.equal(plan.digestsByModule.flanges.totalPending, 1);
  assert.equal(plan.digestsByModule.flanges.criticalCount, 1);
  assert.equal(plan.digestsByModule.internals.totalPending, 1);

  assert.equal(plan.escalatedProjects[0].projectName, "Libental");
  assert.deepEqual(plan.escalatedProjects[0].missingModules, ["steel"]);
  assert.equal(plan.escalatedProjects[0].maxPendingDays, 18);

  const steelNotif = formatWeeklyModuleNotification(plan.digestsByModule.steel, plan.weekKey);
  assert.ok(steelNotif.title.startsWith(WEEKLY_REMINDER_PREFIX));
  assert.equal(steelNotif.linkUrl, "/steel");

  const escNotif = formatOverdueEscalationNotification(
    plan.escalatedProjects,
    plan.weekKey,
    "director"
  );
  assert.ok(escNotif.title.startsWith(ESCALATION_2W_PREFIX));
  assert.ok(escNotif.message.includes("Director / VP"));
  assert.ok(escNotif.message.includes("Libental"));
});
