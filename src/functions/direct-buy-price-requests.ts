import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  createDirectBuyPriceRequestsAndNotifyInApp,
  listDirectBuyPriceRequests,
  resolveDirectBuyPriceRequest,
} from "@/server/direct-buy-price-request-service";
import type {
  DirectBuyModuleType,
  DirectBuyPriceRequestSummary,
  DirectBuySlaDays,
} from "@/lib/direct-buy-price-alerts";

export type DirectBuyPriceRequest = DirectBuyPriceRequestSummary;

const directBuyModuleEnum = z.enum(["steel", "flanges", "door_frames", "internals"]);

const notifyMissingPricesSchema = z.object({
  projectId: z.string().min(1),
  projectName: z.string().min(1),
  rfqId: z.string().nullable().optional(),
  towerModel: z.string().min(1),
  urgencyLevel: z.string().nullable().optional(),
  slaDays: z.union([z.literal(1), z.literal(2)]),
  requestedBy: z.string().min(1),
  requestedByRole: z.string().nullable().optional(),
  gaps: z.array(
    z.object({
      moduleType: directBuyModuleEnum,
      missingItems: z.array(z.string().min(1)).min(1),
      notes: z.string().nullable().optional(),
    })
  ),
});

const getRequestsForRoleSchema = z.object({
  roleId: z.string().nullable().optional(),
  isAdmin: z.boolean().optional(),
});

const resolveRequestSchema = z.object({
  requestId: z.string().min(1),
  resolvedBy: z.string().min(1),
});

export const notifyMissingDirectBuyPrices = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      projectId: string;
      projectName: string;
      rfqId?: string | null;
      towerModel: string;
      urgencyLevel?: string | null;
      slaDays: DirectBuySlaDays;
      requestedBy: string;
      requestedByRole?: string | null;
      gaps: Array<{
        moduleType: DirectBuyModuleType;
        missingItems: string[];
        notes?: string | null;
      }>;
    }) => notifyMissingPricesSchema.parse(d)
  )
  .handler(async ({ data }) => {
    return await createDirectBuyPriceRequestsAndNotifyInApp(data);
  });

export const getDirectBuyPriceRequestsForRole = createServerFn({ method: "GET" })
  .inputValidator((d: { roleId?: string | null; isAdmin?: boolean }) =>
    getRequestsForRoleSchema.parse(d)
  )
  .handler(async ({ data }): Promise<DirectBuyPriceRequest[]> => {
    try {
      return await listDirectBuyPriceRequests({
        roleId: data.roleId ?? null,
        isAdmin: Boolean(data.isAdmin),
      });
    } catch (error) {
      console.error("Error fetching direct buy price requests:", error);
      return [];
    }
  });

export const resolveDirectBuyPriceRequestFn = createServerFn({ method: "POST" })
  .inputValidator((d: { requestId: string; resolvedBy: string }) =>
    resolveRequestSchema.parse(d)
  )
  .handler(async ({ data }) => {
    return await resolveDirectBuyPriceRequest(data);
  });
