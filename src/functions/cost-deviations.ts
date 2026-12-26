import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  createCostDeviationRequest,
  listCostDeviations,
  reviewDeviationVpFinal,
  reviewDeviationVpUnlock,
  submitDirectBuyGsmDeviationFeedback,
} from "@/server/cost-deviation-service";
import type { CostDeviationRecord, DirectBuyReviewModule } from "@/lib/cost-deviations";

export type { CostDeviationRecord, DirectBuyReviewModule };

const requestDeviationSchema = z.object({
  rfqId: z.string().min(1),
  unlockedScopes: z.array(z.string().min(1)).min(1),
  conversionJustification: z.string().min(5, "Please provide a clear justification for this cost deviation.").max(1000),
  requestedBy: z.string().min(1).max(120),
  deadlineDays: z.number().int().min(1).max(60).optional(),
});

export type RequestCostDeviationInput = z.infer<typeof requestDeviationSchema>;

export const requestRfqCostDeviation = createServerFn({ method: "POST" })
  .inputValidator((d: RequestCostDeviationInput) => requestDeviationSchema.parse(d))
  .handler(async ({ data }) => {
    return await createCostDeviationRequest(data);
  });

const vpUnlockSchema = z.object({
  deviationId: z.string().min(1),
  approve: z.boolean(),
  vpName: z.string().min(1).max(120),
  vpUserId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  deadlineDays: z.number().int().min(1).max(60).optional(),
});

export type ReviewDeviationVpUnlockInput = z.infer<typeof vpUnlockSchema>;

export const reviewDeviationVpUnlockFn = createServerFn({ method: "POST" })
  .inputValidator((d: ReviewDeviationVpUnlockInput) => vpUnlockSchema.parse(d))
  .handler(async ({ data }): Promise<CostDeviationRecord> => {
    return await reviewDeviationVpUnlock(data);
  });

const gsmFeedbackSchema = z.object({
  deviationId: z.string().min(1),
  module: z.enum(["steel", "flanges", "internals"]),
  status: z.enum(["verified", "flagged"]),
  feedback: z.string().min(3, "Please provide brief verification feedback.").max(1000),
  reviewedBy: z.string().min(1).max(120),
});

export type SubmitGsmDeviationFeedbackInput = z.infer<typeof gsmFeedbackSchema>;

export const submitDirectBuyGsmDeviationFeedbackFn = createServerFn({ method: "POST" })
  .inputValidator((d: SubmitGsmDeviationFeedbackInput) => gsmFeedbackSchema.parse(d))
  .handler(async ({ data }): Promise<CostDeviationRecord> => {
    return await submitDirectBuyGsmDeviationFeedback(data);
  });

const vpFinalSchema = z.object({
  deviationId: z.string().min(1),
  approve: z.boolean(),
  vpName: z.string().min(1).max(120),
  vpUserId: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

export type ReviewDeviationVpFinalInput = z.infer<typeof vpFinalSchema>;

export const reviewDeviationVpFinalFn = createServerFn({ method: "POST" })
  .inputValidator((d: ReviewDeviationVpFinalInput) => vpFinalSchema.parse(d))
  .handler(async ({ data }): Promise<CostDeviationRecord> => {
    return await reviewDeviationVpFinal(data);
  });

const listDeviationsSchema = z.object({
  rfqId: z.string().nullable().optional(),
  projectName: z.string().nullable().optional(),
  roleId: z.string().nullable().optional(),
  isAdmin: z.boolean().optional(),
});

export type ListCostDeviationsInput = z.infer<typeof listDeviationsSchema>;

export const getCostDeviationsForContext = createServerFn({ method: "GET" })
  .inputValidator((d: ListCostDeviationsInput) => listDeviationsSchema.parse(d))
  .handler(async ({ data }): Promise<CostDeviationRecord[]> => {
    try {
      return await listCostDeviations(data);
    } catch (error) {
      console.error("Error fetching cost deviations:", error);
      return [];
    }
  });
