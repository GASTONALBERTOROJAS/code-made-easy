import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  History,
  RefreshCw,
  Send,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getWeeklyEscalationDashboardFn,
  triggerWeeklyEscalationFn,
  type WeeklyEscalationDashboardData,
} from "@/functions/assignment-escalations";
import { ESCALATION_MODULE_META, ESCALATION_MODULES } from "@/lib/assignment-escalation";

interface WeeklyEscalationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggeredByName?: string;
}

export function WeeklyEscalationDialog({
  open,
  onOpenChange,
  triggeredByName = "Conversion User",
}: WeeklyEscalationDialogProps) {
  const [data, setData] = useState<WeeklyEscalationDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const loadDashboard = () => {
    setLoading(true);
    getWeeklyEscalationDashboardFn()
      .then((res) => setData(res))
      .catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        toast.error("Could not load weekly escalation status: " + msg);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (open) {
      loadDashboard();
    }
  }, [open]);

  const handleRunManual = async () => {
    if (isSending) return;
    setIsSending(true);
    try {
      const res = await triggerWeeklyEscalationFn({
        data: {
          triggerMode: "manual",
          triggeredBy: triggeredByName,
        },
      });
      if (res.executed && res.run) {
        toast.success(
          `Weekly in-app reminder dispatched (${res.run.notifiedUsersCount} stakeholders notified, ${res.run.escalatedUsersCount} GSM/Director escalations).`
        );
        loadDashboard();
      } else if (res.skippedReason) {
        toast.info(res.skippedReason);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error("Failed to dispatch weekly escalation: " + msg);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[88vh] flex flex-col p-0 gap-0 overflow-hidden bg-background border-border text-foreground shadow-2xl">
        <DialogHeader className="px-6 py-4 border-b border-border bg-muted/20 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-[#0D3A6B]/10 border border-[#0D3A6B]/25 flex items-center justify-center text-[#0D3A6B] dark:text-blue-400">
                <Bell className="h-4.5 w-4.5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <span>Weekly Assignment Reminders &amp; Escalation</span>
                  {data && (
                    <Badge variant="outline" className="font-mono text-[10.5px]">
                      {data.currentWeekKey}
                    </Badge>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  Automated weekly in-app reminders for active in-process &amp; urgent projects. Items pending &gt; 2 weeks escalate to Responsible GSM &amp; Director (VP).
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={loadDashboard}
              disabled={loading}
              className="h-7 px-2.5 text-xs gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {loading && !data ? (
            <div className="py-12 text-center text-muted-foreground">
              Loading live assignment escalation preview...
            </div>
          ) : data ? (
            <>
              {/* Top status strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">
                    Weekly Schedule Status
                  </div>
                  <div className="mt-1 flex items-center gap-1.5">
                    {data.alreadyRanThisWeek ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          Sent ({data.currentWeekKey})
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="h-4 w-4 text-amber-500" />
                        <span className="font-bold text-amber-700 dark:text-amber-300">
                          Scheduled ({data.currentWeekKey})
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-0.5">
                    100% in-app · 1 digest / week
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">
                    Option A Pending Projects
                  </div>
                  <div className="text-lg font-mono font-bold text-foreground mt-0.5">
                    {data.plan.totalPendingProjects}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    of {data.plan.evaluatedActiveProjects} active projects
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5">
                  <div className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-300">
                    Escalated (&gt; 2 Weeks)
                  </div>
                  <div className="text-lg font-mono font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                    {data.plan.totalEscalatedProjects}
                  </div>
                  <div className="text-[10px] text-muted-foreground">
                    Routed to Responsible GSM + VP
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">
                    Last Run Recorded
                  </div>
                  <div className="font-mono font-semibold text-foreground mt-1">
                    {data.recentRuns[0]
                      ? new Date(data.recentRuns[0].createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })
                      : "Never"}
                  </div>
                  <div className="text-[10px] text-muted-foreground truncate">
                    {data.recentRuns[0]
                      ? `${data.recentRuns[0].triggerMode} · ${data.recentRuns[0].triggeredBy}`
                      : "No runs yet"}
                  </div>
                </div>
              </div>

              {/* Per-module breakdown */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Pending Assignments by Stakeholder Module (Option A: In-Process + Urgent)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {ESCALATION_MODULES.map((mod) => {
                    const digest = data.plan.digestsByModule[mod];
                    return (
                      <div
                        key={mod}
                        className="rounded-lg border border-border bg-card p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{digest.label}</span>
                          <Badge variant="secondary" className="font-mono text-[10.5px]">
                            {digest.totalPending}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-[10.5px] text-muted-foreground">
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            {digest.criticalCount} Critical
                          </span>
                          <span>·</span>
                          <span className="text-amber-700 dark:text-amber-300 font-medium">
                            {digest.dueSoonCount} Due Soon
                          </span>
                          {digest.escalatedCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-amber-800 dark:text-amber-200">
                                {digest.escalatedCount} &gt;2w
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* >2 Weeks Escalation List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Projects Pending &gt; 2 Weeks (Escalated to Responsible GSM &amp; Director / VP)
                  </h4>
                  <span className="text-[11px] text-muted-foreground">
                    {data.plan.escalatedProjects.length} project(s)
                  </span>
                </div>

                {data.plan.escalatedProjects.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed border-border bg-muted/10 text-center text-muted-foreground">
                    No active projects have exceeded the 2-week (14-day) pending escalation threshold yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-muted/50 border-b text-muted-foreground">
                          <th className="py-2 px-3 font-semibold">Project</th>
                          <th className="py-2 px-3 font-semibold">Responsible GSM</th>
                          <th className="py-2 px-3 font-semibold">Missing Modules</th>
                          <th className="py-2 px-3 font-semibold text-right">Pending Age</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {data.plan.escalatedProjects.slice(0, 15).map((p) => (
                          <tr key={p.projectKey} className="hover:bg-muted/20">
                            <td className="py-2 px-3 font-semibold text-foreground">{p.projectName}</td>
                            <td className="py-2 px-3 text-muted-foreground">
                              {p.assignedGsm || "Unassigned (Conversion team)"}
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex flex-wrap gap-1">
                                {p.missingModules.map((m) => (
                                  <Badge key={m} variant="outline" className="text-[9.5px]">
                                    {ESCALATION_MODULE_META[m].label}
                                  </Badge>
                                ))}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-rose-600 dark:text-rose-400">
                              {p.maxPendingDays}d
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Audit History */}
              <div className="space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  Weekly Reminder Dispatch History
                </h4>
                {data.recentRuns.length === 0 ? (
                  <div className="p-3 rounded-lg border border-dashed border-border text-center text-muted-foreground">
                    No weekly reminder runs recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-muted/50 border-b text-muted-foreground">
                          <th className="py-1.5 px-3 font-semibold">Week</th>
                          <th className="py-1.5 px-3 font-semibold">Mode</th>
                          <th className="py-1.5 px-3 font-semibold">Triggered By</th>
                          <th className="py-1.5 px-3 font-semibold text-right">Pending</th>
                          <th className="py-1.5 px-3 font-semibold text-right">&gt;2w Escalated</th>
                          <th className="py-1.5 px-3 font-semibold text-right">Users Notified</th>
                          <th className="py-1.5 px-3 font-semibold text-right">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {data.recentRuns.map((run) => (
                          <tr key={run.id} className="hover:bg-muted/20">
                            <td className="py-1.5 px-3 font-mono font-semibold text-foreground">
                              {run.weekKey}
                            </td>
                            <td className="py-1.5 px-3">
                              <Badge variant="outline" className="text-[9.5px] uppercase">
                                {run.triggerMode}
                              </Badge>
                            </td>
                            <td className="py-1.5 px-3 text-muted-foreground">{run.triggeredBy}</td>
                            <td className="py-1.5 px-3 text-right font-mono">{run.pendingProjectsCount}</td>
                            <td className="py-1.5 px-3 text-right font-mono">{run.escalatedProjectsCount}</td>
                            <td className="py-1.5 px-3 text-right font-mono">
                              {run.notifiedUsersCount}
                              {run.escalatedUsersCount > 0 ? ` (+${run.escalatedUsersCount} esc.)` : ""}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono text-muted-foreground">
                              {new Date(run.createdAt).toLocaleString("en-GB", {
                                day: "2-digit",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>

        <DialogFooter className="px-6 py-3 border-t border-border bg-muted/20 flex flex-row items-center justify-between shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
            <span>Sends consolidated in-app notifications only (no external emails).</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-8 text-xs"
            >
              Close
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleRunManual}
              disabled={isSending || loading || !data}
              className="h-8 text-xs bg-[#0D3A6B] hover:bg-[#0D3A6B]/90 text-white gap-1.5"
            >
              <Send className="h-3.5 w-3.5" />
              {isSending ? "Sending In-App Reminders..." : "Send Weekly Reminder Now"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
