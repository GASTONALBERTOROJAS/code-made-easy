import "dotenv/config";
import { runWeeklyAssignmentEscalation } from "../src/server/assignment-escalation-service";

async function main() {
  const isManual = process.argv.includes("--manual");
  const actorArg = process.argv.find((arg) => arg.startsWith("--by="));
  const triggeredBy = actorArg ? actorArg.slice("--by=".length) : "Azure Weekly Cron Job";

  const result = await runWeeklyAssignmentEscalation({
    triggerMode: isManual ? "manual" : "automatic",
    triggeredBy,
  });

  console.log(
    JSON.stringify(
      {
        executed: result.executed,
        skippedReason: result.skippedReason ?? null,
        weekKey: result.plan.weekKey,
        pendingProjects: result.plan.totalPendingProjects,
        escalatedProjects: result.plan.totalEscalatedProjects,
        notifiedUsers: result.run?.notifiedUsersCount ?? 0,
        escalatedUsers: result.run?.escalatedUsersCount ?? 0,
      },
      null,
      2
    )
  );
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error("[run-weekly-escalation] Fatal error:", err);
  process.exit(1);
});
