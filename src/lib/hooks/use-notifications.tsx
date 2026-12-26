import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import { Notification } from "@/lib/types";
import { toast } from "sonner";
import { useRole } from "@/lib/role";
import {
  getUserNotifications,
  markUserNotificationRead,
  markAllUserNotificationsRead,
} from "@/functions/notifications";
import {
  getOverrideNotificationsForRole,
  reviewContractOverride,
  type ContractOverrideNotification,
} from "@/functions/conversion-governance";
import {
  isOverrideNotificationContent,
  stripOverrideNotificationPrefix,
} from "@/lib/rfq-override-helpers";
import {
  getDirectBuyPriceRequestsForRole,
  resolveDirectBuyPriceRequestFn,
  type DirectBuyPriceRequest,
} from "@/functions/direct-buy-price-requests";
import {
  getCostDeviationsForContext,
  type CostDeviationRecord,
} from "@/functions/cost-deviations";
import {
  isPriceRequestNotificationContent,
  stripPriceRequestNotificationPrefix,
} from "@/lib/direct-buy-price-alerts";
import {
  ESCALATION_2W_PREFIX,
  WEEKLY_REMINDER_PREFIX,
} from "@/lib/assignment-escalation";

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  roleOverrides: ContractOverrideNotification[];
  pendingOverridesCount: number;
  priceRequests: DirectBuyPriceRequest[];
  pendingPriceRequestsCount: number;
  costDeviations: CostDeviationRecord[];
  pendingDeviationsCount: number;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  reviewOverride: (id: string, action: "approved" | "rejected") => Promise<void>;
  resolvePriceRequest: (id: string) => Promise<void>;
  refreshNotifications: () => Promise<void>;
  triggerMockAlert: (type: "gap" | "price_rise") => void;
  addNotification: (n: {
    type: string;
    severity?: "CRITICAL" | "HIGH" | "INFO";
    message: string;
    context?: string[];
    relatedProjectId?: string;
  }) => void;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useRole();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [roleOverrides, setRoleOverrides] = useState<ContractOverrideNotification[]>([]);
  const [priceRequests, setPriceRequests] = useState<DirectBuyPriceRequest[]>([]);
  const [costDeviations, setCostDeviations] = useState<CostDeviationRecord[]>([]);

  const refreshNotifications = useCallback(async () => {
    try {
      const [rows, overrides, requests, deviations] = await Promise.all([
        getUserNotifications({ data: { userId: currentUser.id } }),
        getOverrideNotificationsForRole({
          data: {
            roleId: currentUser.roleId,
            isAdmin: Boolean(currentUser.isAdmin),
          },
        }).catch(() => [] as ContractOverrideNotification[]),
        getDirectBuyPriceRequestsForRole({
          data: {
            roleId: currentUser.roleId,
            isAdmin: Boolean(currentUser.isAdmin),
          },
        }).catch(() => [] as DirectBuyPriceRequest[]),
        getCostDeviationsForContext({
          data: {
            roleId: currentUser.roleId,
            isAdmin: Boolean(currentUser.isAdmin),
          },
        }).catch(() => [] as CostDeviationRecord[]),
      ]);
      const mapped: Notification[] = rows.map((r) => {
        const isOverride = isOverrideNotificationContent(r.commentContent);
        if (isOverride) {
          return {
            id: r.id,
            type: "rfq_override",
            severity: "HIGH",
            message: stripOverrideNotificationPrefix(r.commentContent),
            context: [
              `Project: ${r.projectName} · RFQ: ${r.projectKey}`,
              `Modified by: ${r.authorName} (${r.authorRole})`,
            ],
            relatedProjectId: r.projectKey,
            isRead: r.isRead,
            timestamp: r.createdAt || new Date().toISOString(),
          };
        }
        const isPriceRequest = isPriceRequestNotificationContent(r.commentContent);
        if (isPriceRequest) {
          const cleanMsg = stripPriceRequestNotificationPrefix(r.commentContent);
          const isUrgent = cleanMsg.includes("1 business day");
          return {
            id: r.id,
            type: "price_list_request",
            severity: isUrgent ? "CRITICAL" : "HIGH",
            message: cleanMsg,
            context: [
              `Project: ${r.projectName} · Ref: ${r.projectKey}`,
              `Requested by: ${r.authorName} (${r.authorRole})`,
            ],
            relatedProjectId: r.projectKey,
            isRead: r.isRead,
            timestamp: r.createdAt || new Date().toISOString(),
          };
        }
        const trimmedContent = (r.commentContent || "").trim();
        if (trimmedContent.startsWith(ESCALATION_2W_PREFIX)) {
          return {
            id: r.id,
            type: "escalation_2w",
            severity: "CRITICAL",
            message: trimmedContent.slice(ESCALATION_2W_PREFIX.length).trim(),
            context: [
              `Scope: ${r.projectName}`,
              `Triggered by: ${r.authorName}`,
            ],
            relatedProjectId: r.projectKey,
            isRead: r.isRead,
            timestamp: r.createdAt || new Date().toISOString(),
          };
        }
        if (trimmedContent.startsWith(WEEKLY_REMINDER_PREFIX)) {
          return {
            id: r.id,
            type: "weekly_reminder",
            severity: "HIGH",
            message: trimmedContent.slice(WEEKLY_REMINDER_PREFIX.length).trim(),
            context: [
              `Module: ${r.projectName}`,
              `Triggered by: ${r.authorName}`,
            ],
            relatedProjectId: r.projectKey,
            isRead: r.isRead,
            timestamp: r.createdAt || new Date().toISOString(),
          };
        }
        return {
          id: r.id,
          type: "mention",
          severity: "INFO",
          message: `${r.authorName} mentioned you in ${r.projectName}`,
          context: [
            `Project: ${r.projectName} (${r.projectKey})`,
            `Comment: "${r.commentContent}"`,
            `From: ${r.authorName} (${r.authorRole})`,
          ],
          relatedProjectId: r.projectKey,
          isRead: r.isRead,
          timestamp: r.createdAt || new Date().toISOString(),
        };
      });
      setNotifications(mapped);
      setRoleOverrides(overrides);
      setPriceRequests(requests);
      setCostDeviations(deviations);
    } catch {
      // Keep current notifications if offline/loading
    }
  }, [currentUser.id, currentUser.roleId, currentUser.isAdmin]);

  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  const pendingOverridesCount = roleOverrides.filter((o) => o.status === "pending").length;
  const pendingPriceRequestsCount = priceRequests.filter((p) => p.status === "pending").length;
  const pendingDeviationsCount = costDeviations.filter((d) => {
    if (d.status === "approved" || d.status === "rejected" || d.status === "vp_unlock_rejected") {
      return false;
    }
    const role = (currentUser.roleId || "").toLowerCase();
    if (currentUser.isVp || role === "director") {
      return d.status === "pending_vp_unlock" || d.status === "pending_vp_final_approval";
    }
    if (role === "steel" || role === "flanges" || role === "internals") {
      return (
        d.status === "pending_gsm_review" &&
        d.gsmReviews.some((g) => g.module === role && g.status === "pending")
      );
    }
    return true;
  }).length;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const resolvePriceRequest = async (id: string) => {
    const resolver = currentUser.name || currentUser.email || "Direct Buy Owner";
    const resolvedAt = new Date().toISOString();
    setPriceRequests((prev) =>
      prev.map((p) =>
        p.id === id ? { ...p, status: "resolved", resolvedBy: resolver, resolvedAt } : p
      )
    );
    try {
      await resolveDirectBuyPriceRequestFn({
        data: { requestId: id, resolvedBy: resolver },
      });
      toast.success("Price list update request marked as resolved.");
    } catch (err) {
      console.error("Failed to resolve price list request:", err);
      toast.error("Could not update price list request status.");
      void refreshNotifications();
    }
  };

  const reviewOverride = async (id: string, action: "approved" | "rejected") => {
    const reviewer = currentUser.name || currentUser.email || "Reviewer";
    const reviewedAt = new Date().toISOString();
    setRoleOverrides((prev) =>
      prev.map((o) =>
        o.id === id ? { ...o, status: action, reviewedBy: reviewer, reviewedAt } : o,
      ),
    );
    try {
      await reviewContractOverride({
        data: { notificationId: id, action, reviewedBy: reviewer },
      });
      toast.success(
        action === "approved"
          ? "RFQ override acknowledged."
          : "RFQ override flagged for follow-up.",
      );
    } catch (err) {
      console.error("Failed to review contract override:", err);
      toast.error("Could not save override review.");
      void refreshNotifications();
    }
  };

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    void markUserNotificationRead({ data: { id } });
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    void markAllUserNotificationsRead({ data: { userId: currentUser.id } });
  };

  const addNotification = (n: {
    type: string;
    severity?: "CRITICAL" | "HIGH" | "INFO";
    message: string;
    context?: string[];
    relatedProjectId?: string;
  }) => {
    const newNotif: Notification = {
      id: `NOT-${Date.now()}`,
      type: n.type,
      severity: n.severity || "INFO",
      message: n.message,
      context: n.context || [],
      relatedProjectId: n.relatedProjectId,
      isRead: false,
      timestamp: new Date().toISOString(),
    };
    setNotifications((prev) => [newNotif, ...prev]);
  };

  const triggerMockAlert = (type: "gap" | "price_rise") => {
    let newAlert: Notification;
    if (type === "gap") {
      newAlert = {
        id: `NOT-${Date.now()}`,
        type: "gap_detected",
        severity: "CRITICAL",
        message: "Gap Detected: Missing 150 tonnes for Project Iberia",
        context: ["Contract: Shanghai Steel", "Required: 850.5t", "Shortfall: 150t"],
        isRead: false,
        timestamp: new Date().toISOString(),
      };
    } else {
      newAlert = {
        id: `NOT-${Date.now()}`,
        type: "price_rise",
        severity: "HIGH",
        message: "MEPS +4.3% (815 → 850)",
        context: ["Affected contracts: 5", "Total impact: €2,847.35"],
        isRead: false,
        timestamp: new Date().toISOString(),
      };
    }

    setNotifications((prev) => [newAlert, ...prev]);

    // Show toast
    toast(newAlert.severity === "CRITICAL" ? "⚠️ CRITICAL ALERT" : "🟡 HIGH ALERT", {
      description: newAlert.message,
      action: {
        label: "View Now",
        onClick: () => console.log("View alert", newAlert.id),
      },
      duration: 5000,
    });
    
    // Play sound (mock)
    const audio = new Audio("/notification.mp3");
    audio.play().catch(() => {}); // catch in case file doesn't exist or browser blocks
  };

  return (
    <NotificationsContext.Provider
      value={{
        notifications,
        unreadCount,
        roleOverrides,
        pendingOverridesCount,
        priceRequests,
        pendingPriceRequestsCount,
        costDeviations,
        pendingDeviationsCount,
        markAsRead,
        markAllAsRead,
        reviewOverride,
        resolvePriceRequest,
        refreshNotifications,
        triggerMockAlert,
        addNotification,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationsProvider");
  }
  return context;
}
