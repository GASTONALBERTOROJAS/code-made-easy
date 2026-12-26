import { createServerFn } from "@tanstack/react-start";
import { db } from "../db";
import { dbUserNotifications } from "../db/migrations/schema";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { triggerWeeklyEscalationCheckIfDue } from "@/server/assignment-escalation-service";

export interface UserNotificationItem {
  id: string;
  recipientUserId: string;
  recipientRoleId: string;
  authorName: string;
  authorRole: string;
  projectKey: string;
  projectName: string;
  commentContent: string;
  isRead: boolean;
  createdAt: string | null;
}

const getUserNotifsSchema = z.object({
  userId: z.string().min(1),
});

export const getUserNotifications = createServerFn({ method: "GET" })
  .inputValidator((d: { userId: string }) => getUserNotifsSchema.parse(d))
  .handler(async ({ data }): Promise<UserNotificationItem[]> => {
    triggerWeeklyEscalationCheckIfDue();
    const rows = await db
      .select()
      .from(dbUserNotifications)
      .where(eq(dbUserNotifications.recipientUserId, data.userId))
      .orderBy(desc(dbUserNotifications.createdAt));
    return rows;
  });

const markNotifReadSchema = z.object({
  id: z.string().min(1),
});

export const markUserNotificationRead = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string }) => markNotifReadSchema.parse(d))
  .handler(async ({ data }) => {
    await db
      .update(dbUserNotifications)
      .set({ isRead: true })
      .where(eq(dbUserNotifications.id, data.id));
    return { success: true };
  });

const markAllNotifsReadSchema = z.object({
  userId: z.string().min(1),
});

export const markAllUserNotificationsRead = createServerFn({ method: "POST" })
  .inputValidator((d: { userId: string }) => markAllNotifsReadSchema.parse(d))
  .handler(async ({ data }) => {
    await db
      .update(dbUserNotifications)
      .set({ isRead: true })
      .where(eq(dbUserNotifications.recipientUserId, data.userId));
    return { success: true };
  });
