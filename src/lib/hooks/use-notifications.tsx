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

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  roleOverrides: ContractOverrideNotification[];
  pendingOverridesCount: number;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  reviewOverride: (id: string, action: "approved" | "rejected") => Promise<void>;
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

  const refreshNotifications = useCallback(async () => {
    try {
      const [rows, overrides] = await Promise.all([
        getUserNotifications({ data: { userId: currentUser.id } }),
        getOverrideNotificationsForRole({
          data: {
            roleId: currentUser.roleId,
            isAdmin: Boolean(currentUser.isAdmin),
          },
        }).catch(() => [] as ContractOverrideNotification[]),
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
    } catch {
      // Keep current notifications if offline/loading
    }
  }, [currentUser.id, currentUser.roleId, currentUser.isAdmin]);

  useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  const pendingOverridesCount = roleOverrides.filter((o) => o.status === "pending").length;
  const unreadCount = notifications.filter((n) => !n.isRead).length;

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
        markAsRead,
        markAllAsRead,
        reviewOverride,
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
