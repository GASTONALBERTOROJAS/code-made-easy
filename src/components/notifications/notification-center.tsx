import { useState } from "react";
import {
  X,
  Check,
  CheckCircle2,
  AlertCircle,
  Info,
  BellRing,
  ExternalLink,
  ShieldAlert,
  XCircle,
  Clock,
  FileWarning,
} from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useNotifications } from "@/lib/hooks/use-notifications";
import { useRole } from "@/lib/role";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getOverrideComponentLabel } from "@/lib/rfq-override-helpers";
import {
  evaluatePriceRequestSlaStatus,
  getDirectBuyModuleLabel,
  getDirectBuyModuleRoute,
} from "@/lib/direct-buy-price-alerts";
import { CostDeviationWorkflowCard } from "@/components/conversion/cost-deviation-panel";

export function NotificationCenter({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const {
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
  } = useNotifications();
  const { currentUser } = useRole();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"alerts" | "price_requests" | "deviations" | "overrides">("alerts");

  if (!isOpen) return null;

  const handleOpenProject = (notifId: string, type: string, projectKey?: string) => {
    markAsRead(notifId);
    if (type === "rfq_override") {
      setActiveTab("overrides");
      return;
    }
    if (type === "price_list_request") {
      setActiveTab("price_requests");
      return;
    }
    if ((type === "weekly_reminder" || type === "escalation_2w") && projectKey?.startsWith("/")) {
      onClose();
      void navigate({ to: projectKey as "/" });
      return;
    }
    onClose();
    if (projectKey) {
      void navigate({
        to: "/awarding",
        search: { project: projectKey, tab: "comments" } as Record<string, string>,
      });
    }
  };

  return (
    <div className="absolute right-0 top-12 z-50 w-[430px] rounded-xl border border-border bg-card shadow-lg flex flex-col max-h-[85vh] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border p-4 bg-muted/20">
        <div>
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-primary" />
            <h3 className="font-semibold text-foreground">Notifications</h3>
            {unreadCount + pendingOverridesCount + pendingPriceRequestsCount + pendingDeviationsCount > 0 && (
              <span className="ml-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">
                {unreadCount + pendingOverridesCount + pendingPriceRequestsCount + pendingDeviationsCount}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {currentUser.name} · {currentUser.roleTitle}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeTab === "alerts" && unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-[12px] text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
            >
              <Check className="h-3.5 w-3.5" /> Mark all read
            </button>
          )}
          <button onClick={onClose} className="rounded-full p-1 hover:bg-muted text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border bg-muted/10 px-2 pt-2 gap-1">
        <button
          type="button"
          onClick={() => setActiveTab("alerts")}
          className={`flex-1 rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
            activeTab === "alerts"
              ? "bg-card text-foreground border border-b-0 border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="rounded-full bg-primary/15 text-primary px-1.5 py-0.2 text-[10px] font-semibold">
              {unreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("price_requests")}
          className={`flex-1 rounded-t-md px-2.5 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
            activeTab === "price_requests"
              ? "bg-card text-foreground border border-b-0 border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <FileWarning className="h-3.5 w-3.5" />
          <span>Price Lists</span>
          {pendingPriceRequestsCount > 0 && (
            <span className="rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 px-1.5 py-0.2 text-[10px] font-semibold">
              {pendingPriceRequestsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("deviations")}
          className={`flex-1 rounded-t-md px-2 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
            activeTab === "deviations"
              ? "bg-card text-foreground border border-b-0 border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>Deviations</span>
          {pendingDeviationsCount > 0 && (
            <span className="rounded-full bg-[#0D3A6B] text-white px-1.5 py-0.2 text-[10px] font-semibold">
              {pendingDeviationsCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("overrides")}
          className={`flex-1 rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
            activeTab === "overrides"
              ? "bg-card text-foreground border border-b-0 border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5" />
          <span>RFQ Overrides</span>
          {pendingOverridesCount > 0 && (
            <span className="rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.2 text-[10px] font-semibold">
              {pendingOverridesCount}
            </span>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 custom-scrollbar">
        {activeTab === "alerts" ? (
          notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <CheckCircle2 className="h-10 w-10 mb-3 opacity-20" />
              <p className="text-sm font-medium">You&apos;re all caught up!</p>
              <p className="text-xs mt-1">No new mentions or alerts for {currentUser.name}.</p>
            </div>
          ) : (
            notifications.map((notif) => {
              const isCritical = notif.severity === "CRITICAL";
              const isHigh = notif.severity === "HIGH";
              const isOverride = notif.type === "rfq_override";

              return (
                <div
                  key={notif.id}
                  onClick={() => handleOpenProject(notif.id, notif.type, notif.relatedProjectId)}
                  className={`group relative rounded-lg border p-3 transition-colors cursor-pointer hover:border-primary/40 ${
                    !notif.isRead
                      ? "bg-muted/30 border-primary/20"
                      : "bg-background border-border opacity-75"
                  }`}
                >
                  {!notif.isRead && (
                    <div className="absolute left-0 top-3 h-2 w-2 -translate-x-1/2 rounded-full bg-primary" />
                  )}

                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 rounded-full p-1.5 ${
                        isCritical
                          ? "bg-destructive/10 text-destructive"
                          : isHigh
                            ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                            : "bg-info/10 text-info"
                      }`}
                    >
                      {isOverride ? (
                        <ShieldAlert className="h-4 w-4" />
                      ) : isCritical || isHigh ? (
                        <AlertCircle className="h-4 w-4" />
                      ) : (
                        <Info className="h-4 w-4" />
                      )}
                    </div>

                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between">
                        <p className="text-[12.5px] font-medium leading-snug text-foreground">
                          {notif.message}
                        </p>
                        <span className="text-[10px] text-muted-foreground whitespace-nowrap ml-2">
                          {new Date(notif.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>

                      <div className="space-y-0.5 mt-1.5">
                        {notif.context.map((ctx, i) => (
                          <p
                            key={i}
                            className="text-[11px] text-muted-foreground flex items-center gap-1.5"
                          >
                            <span className="h-1 w-1 rounded-full bg-muted-foreground/40 shrink-0" />
                            {ctx}
                          </p>
                        ))}
                      </div>

                      <div className="mt-2.5 flex gap-2">
                        {isOverride ? (
                          <Button
                            variant="default"
                            size="sm"
                            className="h-7 text-[11px] px-3 gap-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(notif.id);
                              setActiveTab("overrides");
                            }}
                          >
                            <ShieldAlert className="h-3 w-3" />
                            Review Override
                          </Button>
                        ) : notif.type === "price_list_request" ? (
                          <Button
                            variant="default"
                            size="sm"
                            className="h-7 text-[11px] px-3 gap-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(notif.id);
                              setActiveTab("price_requests");
                            }}
                          >
                            <FileWarning className="h-3 w-3" />
                            View Price Request
                          </Button>
                        ) : notif.relatedProjectId ? (
                          <Button
                            variant="default"
                            size="sm"
                            className="h-7 text-[11px] px-3 gap-1"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenProject(notif.id, notif.type, notif.relatedProjectId);
                            }}
                          >
                            <ExternalLink className="h-3 w-3" />
                            Open Project in Awarding
                          </Button>
                        ) : null}
                        {!notif.isRead && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-[11px] px-3"
                            onClick={(e) => {
                              e.stopPropagation();
                              markAsRead(notif.id);
                            }}
                          >
                            Mark Read
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )
        ) : activeTab === "price_requests" ? (
          priceRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <CheckCircle2 className="h-10 w-10 mb-3 opacity-20" />
              <p className="text-sm font-medium">No missing price list requests</p>
              <p className="text-xs mt-1">
                Direct Buy price list update alerts triggered during RFQ creation will appear here.
              </p>
            </div>
          ) : (
            priceRequests.map((req) => {
              const isPending = req.status === "pending";
              const sla = evaluatePriceRequestSlaStatus(req.dueAt, req.status);
              const moduleRoute = getDirectBuyModuleRoute(req.moduleType);
              return (
                <div
                  key={req.id}
                  className={`rounded-lg border p-3 space-y-2 ${
                    isPending
                      ? sla.state === "overdue" || req.slaDays === 1
                        ? "bg-rose-500/5 border-rose-500/35"
                        : "bg-amber-500/5 border-amber-500/35"
                      : "bg-background border-border opacity-80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Badge variant="outline" className="text-[10px] font-mono uppercase">
                        {getDirectBuyModuleLabel(req.moduleType)}
                      </Badge>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-mono gap-1 ${
                          sla.state === "resolved"
                            ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                            : sla.state === "overdue"
                              ? "border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300 font-bold"
                              : req.slaDays === 1
                                ? "border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold"
                                : "border-blue-500/40 text-blue-700 dark:text-blue-300"
                        }`}
                      >
                        <Clock className="h-2.5 w-2.5" />
                        {req.slaDays}d SLA · {sla.label}
                      </Badge>
                    </div>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      Due {req.dueAt.slice(0, 10)}
                    </span>
                  </div>

                  <div className="text-xs">
                    <div className="font-semibold text-foreground">{req.projectName}</div>
                    <div className="text-[11px] font-mono text-primary truncate" title={req.towerModel}>
                      {req.towerModel}
                      {req.rfqId ? ` · ${req.rfqId}` : ""}
                    </div>
                  </div>

                  <div className="rounded bg-muted/40 p-2 text-[11px] space-y-0.5">
                    <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                      Missing Price List Items ({req.missingItems.length})
                    </div>
                    <div className="text-foreground font-medium">
                      {req.missingItems.join(", ")}
                    </div>
                  </div>

                  <div className="text-[11px] text-muted-foreground">
                    Requested by <span className="font-medium text-foreground">{req.requestedBy}</span>
                    {req.resolvedBy && <span> · Updated by {req.resolvedBy}</span>}
                  </div>

                  <div className="flex gap-2 pt-1 flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px] px-2.5 gap-1"
                      onClick={() => {
                        onClose();
                        void navigate({ to: moduleRoute as "/steel" | "/flanges" | "/internals/pricelists" });
                      }}
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open {getDirectBuyModuleLabel(req.moduleType)}
                    </Button>
                    {isPending && (
                      <Button
                        variant="default"
                        size="sm"
                        className="h-7 text-[11px] px-2.5 gap-1"
                        onClick={() => void resolvePriceRequest(req.id)}
                      >
                        <Check className="h-3 w-3" />
                        Mark Price Updated
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )
        ) : activeTab === "deviations" ? (
          costDeviations.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
              <CheckCircle2 className="h-10 w-10 mb-3 opacity-20" />
              <p className="text-sm font-medium">No cost deviations</p>
              <p className="text-xs mt-1">
                Scoped pre-award and post-award VP cost deviations relevant to your role will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 p-1">
              {costDeviations.map((dev) => (
                <CostDeviationWorkflowCard
                  key={dev.id}
                  deviation={dev}
                  isVpUser={
                    Boolean(currentUser.isVp) ||
                    currentUser.roleId === "director" ||
                    currentUser.id === "roberto-de-castro-director"
                  }
                  currentUserRoleId={currentUser.roleId}
                  currentUserName={currentUser.name}
                  currentUserId={currentUser.id}
                  isAdmin={Boolean(currentUser.isAdmin)}
                  onUpdated={() => {
                    void refreshNotifications();
                  }}
                />
              ))}
            </div>
          )
        ) : roleOverrides.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <CheckCircle2 className="h-10 w-10 mb-3 opacity-20" />
            <p className="text-sm font-medium">No RFQ contract overrides</p>
            <p className="text-xs mt-1">
              Changes made to your component contracts during RFQ dispatch will appear here.
            </p>
          </div>
        ) : (
          roleOverrides.map((ovr) => {
            const isPending = ovr.status === "pending";
            return (
              <div
                key={ovr.id}
                className={`rounded-lg border p-3 space-y-2 ${
                  isPending
                    ? "bg-amber-500/5 border-amber-500/30"
                    : "bg-background border-border opacity-85"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Badge variant="outline" className="text-[10px] font-mono uppercase">
                      {getOverrideComponentLabel(ovr.componentType)}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`text-[10px] uppercase ${
                        ovr.status === "approved"
                          ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                          : ovr.status === "rejected"
                            ? "border-destructive/40 text-destructive"
                            : "border-amber-500/40 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {ovr.status}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {ovr.createdAt ? new Date(ovr.createdAt).toLocaleDateString() : ""}
                  </span>
                </div>

                <div className="text-xs">
                  <div className="font-semibold text-foreground">
                    {ovr.projectName || ovr.projectId}
                  </div>
                  {(ovr.rfqId || ovr.manufacturerName) && (
                    <div className="text-[11px] font-mono text-primary">
                      {[ovr.rfqId, ovr.manufacturerName].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>

                <div className="rounded bg-muted/40 p-2 text-[11px] font-mono space-y-0.5">
                  <div className="text-muted-foreground line-through truncate" title={ovr.originalContractId || ""}>
                    {ovr.originalContractId || "Unassigned"}
                  </div>
                  <div className="text-foreground font-semibold truncate" title={ovr.overriddenContractId}>
                    → {ovr.overriddenContractId}
                  </div>
                </div>

                <div className="text-[11px] text-muted-foreground">
                  <span className="italic text-foreground/90">
                    &ldquo;{ovr.reason || "No justification provided"}&rdquo;
                  </span>
                  <div className="mt-0.5">
                    By <span className="font-medium text-foreground">{ovr.changedBy || "Conversion"}</span>
                    {ovr.reviewedBy && (
                      <span> · Reviewed by {ovr.reviewedBy}</span>
                    )}
                  </div>
                </div>

                {isPending && (
                  <div className="flex gap-2 pt-1">
                    <Button
                      variant="default"
                      size="sm"
                      className="h-7 text-[11px] px-3 gap-1"
                      onClick={() => void reviewOverride(ovr.id, "approved")}
                    >
                      <Check className="h-3 w-3" />
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-[11px] px-3 gap-1 text-destructive hover:text-destructive"
                      onClick={() => void reviewOverride(ovr.id, "rejected")}
                    >
                      <XCircle className="h-3 w-3" />
                      Flag
                    </Button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
