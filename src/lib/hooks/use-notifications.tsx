import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { Notification } from "@/lib/types";
import { MOCK_NOTIFICATIONS } from "@/lib/constants";
import { toast } from "sonner";

interface NotificationsContextType {
  notifications: Notification[];
  unreadCount: number;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
  triggerMockAlert: (type: "gap" | "price_rise") => void;
}

const NotificationsContext = createContext<NotificationsContextType | undefined>(undefined);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>(MOCK_NOTIFICATIONS);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAsRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const markAllAsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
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
      value={{ notifications, unreadCount, markAsRead, markAllAsRead, triggerMockAlert }}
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
