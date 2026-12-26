import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  getWeeklyEscalationDashboard,
  runWeeklyAssignmentEscalation,
  type AssignmentEscalationRunRecord,
  type RunWeeklyEscalationResult,
  type WeeklyEscalationDashboardData,
} from "@/server/assignment-escalation-service";

export type {
  AssignmentEscalationRunRecord,
  RunWeeklyEscalationResult,
  WeeklyEscalationDashboardData,
};

export const getWeeklyEscalationDashboardFn = createServerFn({ method: "GET" }).handler(
  async (): Promise<WeeklyEscalationDashboardData> => {
    return await getWeeklyEscalationDashboard();
  }
);

const TriggerWeeklyEscalationSchema = z.object({
  triggeredBy: z.string().min(1).max(120).optional(),
  triggerMode: z.enum(["automatic", "manual"]).optional(),
});

export const triggerWeeklyEscalationFn = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof TriggerWeeklyEscalationSchema>) =>
    TriggerWeeklyEscalationSchema.parse(d)
  )
  .handler(async ({ data }): Promise<RunWeeklyEscalationResult> => {
    return await runWeeklyAssignmentEscalation({
      triggerMode: data.triggerMode ?? "manual",
      triggeredBy: data.triggeredBy?.trim() || "Conversion User",
    });
  });
