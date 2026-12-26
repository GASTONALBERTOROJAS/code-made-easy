import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  ArrowUpRight,
  ArrowDownRight,
  MessageSquare,
} from "lucide-react";
import {
  computeDeviationBeforeAfterDiff,
  formatDeviationScopeLabel,
  getDeviationStatusLabel,
  TOP_LEVEL_DEVIATION_SCOPES,
  type CostDeviationRecord,
  type DirectBuyReviewModule,
} from "@/lib/cost-deviations";
import {
  requestRfqCostDeviation,
  reviewDeviationVpFinalFn,
  reviewDeviationVpUnlockFn,
  submitDirectBuyGsmDeviationFeedbackFn,
} from "@/functions/cost-deviations";

function fmtEur(value: number): string {
  return `€ ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDeltaEur(delta: number): string {
  const abs = Math.abs(delta).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (delta > 0.005) return `+€ ${abs}`;
  if (delta < -0.005) return `-€ ${abs}`;
  return "€ 0.00";
}

function DeviationStatusBadge({ status }: { status: CostDeviationRecord["status"] }) {
  const label = getDeviationStatusLabel(status);
  const styles: Record<CostDeviationRecord["status"], string> = {
    pending_vp_unlock: "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40",
    vp_unlock_rejected: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40",
    open_for_tm: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40",
    pending_gsm_review: "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/40",
    pending_vp_final_approval: "bg-amber-500/20 text-amber-900 dark:text-amber-200 border-amber-500/50 font-bold",
    approved: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
    rejected: "bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/40",
  };
  return (
    <Badge variant="outline" className={`text-[10px] font-mono h-5 px-2 ${styles[status]}`}>
      {label}
    </Badge>
  );
}

export function RequestCostDeviationDialog({
  open,
  onOpenChange,
  rfqId,
  projectName,
  manufacturerName,
  isPostAward,
  availableInternalsComponents,
  requestedBy,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rfqId: string;
  projectName: string;
  manufacturerName: string;
  isPostAward: boolean;
  availableInternalsComponents: string[];
  requestedBy: string;
  onCreated: (deviation: CostDeviationRecord) => void;
}) {
  const [selectedScopes, setSelectedScopes] = useState<string[]>([]);
  const [justification, setJustification] = useState("");
  const [deadlineDays, setDeadlineDays] = useState("7");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const uniqueInternals = useMemo(
    () =>
      Array.from(
        new Set(
          availableInternalsComponents
            .map((c) => c.trim())
            .filter((c) => c.length > 0)
        )
      ),
    [availableInternalsComponents]
  );

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleSubmit = async () => {
    if (selectedScopes.length === 0) {
      toast.error("Select at least one component or section to unlock.");
      return;
    }
    if (justification.trim().length < 5) {
      toast.error("Please provide a clear justification for this deviation.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await requestRfqCostDeviation({
        data: {
          rfqId,
          unlockedScopes: selectedScopes,
          conversionJustification: justification.trim(),
          requestedBy,
          deadlineDays: Math.max(1, Math.min(60, Math.round(Number(deadlineDays) || 7))),
        },
      });
      toast.success(
        res.deviation.status === "pending_vp_unlock"
          ? `Post-award deviation ${res.deviation.id} submitted for VP unlock approval.`
          : `Scoped deviation ${res.deviation.id} opened — only selected components are editable by the supplier.`
      );
      setSelectedScopes([]);
      setJustification("");
      onOpenChange(false);
      onCreated(res.deviation);
    } catch (err: unknown) {
      toast.error(
        "Could not create deviation request: " +
          (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg bg-background border-border text-foreground">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400" />
            {isPostAward
              ? "Request Post-Award Cost Deviation (VP Approval Required)"
              : "Open Scoped Cost Deviation"}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Project <strong>{projectName}</strong> · Supplier <strong>{manufacturerName}</strong> (
            <span className="font-mono">{rfqId}</span>).{" "}
            {isPostAward
              ? "Because this project is already awarded, the VP must authorize unlocking before the supplier can edit the selected components, and then re-approve Before vs After."
              : "Only the exact components you select below will be unlocked in the Supplier Portal; all other sections remain locked."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2 text-xs max-h-[60vh] overflow-y-auto pr-1">
          <div className="space-y-2">
            <label className="font-semibold text-foreground block">
              1. Select Components Authorized for Supplier Modification *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {TOP_LEVEL_DEVIATION_SCOPES.map((item) => {
                const checked = selectedScopes.includes(item.key);
                return (
                  <label
                    key={item.key}
                    className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? "border-[#0D3A6B] bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 font-semibold"
                        : "border-border bg-muted/20 hover:bg-muted/40 text-foreground"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScope(item.key)}
                      className="rounded border-border"
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>

            {uniqueInternals.length > 0 && !selectedScopes.includes("internals") && (
              <div className="pt-2 space-y-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground block">
                  Or unlock specific Tower Internals component(s) only:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {uniqueInternals.map((comp) => {
                    const key = `internals:${comp}`;
                    const checked = selectedScopes.includes(key);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleScope(key)}
                        className={`px-2 py-1 rounded-md text-[11px] border transition-colors ${
                          checked
                            ? "bg-[#0D3A6B] text-white border-[#0D3A6B] font-semibold"
                            : "bg-background text-foreground border-border hover:bg-muted/50"
                        }`}
                      >
                        {comp}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="font-semibold text-foreground block">
              2. Deviation Justification (Required) *
            </label>
            <textarea
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explain why this deviation is required (e.g. Service Lift sub-supplier updated quotation due to spec/delivery adjustment)..."
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#0D3A6B]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-foreground block">
              Supplier Portal Window (Days once unlocked)
            </label>
            <Input
              type="number"
              min={1}
              max={60}
              value={deadlineDays}
              onChange={(e) => setDeadlineDays(e.target.value)}
              className="h-8 w-28 font-mono text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || selectedScopes.length === 0}
            className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
          >
            <Unlock className="h-3.5 w-3.5 mr-1.5" />
            {isSubmitting
              ? "Submitting..."
              : isPostAward
                ? "Submit to VP for Unlock Authorization"
                : "Unlock Selected Components for Supplier"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CostDeviationWorkflowCard({
  deviation,
  isVpUser,
  currentUserRoleId,
  currentUserName,
  currentUserId,
  isAdmin = false,
  onUpdated,
}: {
  deviation: CostDeviationRecord;
  isVpUser: boolean;
  currentUserRoleId: string | null | undefined;
  currentUserName: string;
  currentUserId?: string;
  isAdmin?: boolean;
  onUpdated: (updated: CostDeviationRecord) => void;
}) {
  const [actionNotes, setActionNotes] = useState("");
  const [gsmFeedbackText, setGsmFeedbackText] = useState<Record<string, string>>({});
  const [isWorking, setIsWorking] = useState(false);

  const diff = useMemo(
    () => computeDeviationBeforeAfterDiff(deviation.baselineSnapshot, deviation.revisedSnapshot),
    [deviation.baselineSnapshot, deviation.revisedSnapshot]
  );

  const handleVpUnlock = async (approve: boolean) => {
    setIsWorking(true);
    try {
      const updated = await reviewDeviationVpUnlockFn({
        data: {
          deviationId: deviation.id,
          approve,
          vpName: currentUserName,
          vpUserId: currentUserId,
          notes: actionNotes.trim() || undefined,
        },
      });
      toast.success(
        approve
          ? `VP authorized unlock for ${deviation.id}. Supplier can now edit only the authorized components.`
          : `VP rejected unlock request ${deviation.id}.`
      );
      setActionNotes("");
      onUpdated(updated);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const handleGsmReview = async (
    module: DirectBuyReviewModule,
    status: "verified" | "flagged"
  ) => {
    const fb = (gsmFeedbackText[module] || "").trim();
    if (fb.length < 3) {
      toast.error("Please enter brief verification feedback before submitting.");
      return;
    }
    setIsWorking(true);
    try {
      const updated = await submitDirectBuyGsmDeviationFeedbackFn({
        data: {
          deviationId: deviation.id,
          module,
          status,
          feedback: fb,
          reviewedBy: currentUserName,
        },
      });
      toast.success(`Direct Buy GSM feedback recorded (${module.toUpperCase()}).`);
      onUpdated(updated);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const handleVpFinal = async (approve: boolean) => {
    setIsWorking(true);
    try {
      const updated = await reviewDeviationVpFinalFn({
        data: {
          deviationId: deviation.id,
          approve,
          vpName: currentUserName,
          vpUserId: currentUserId,
          notes: actionNotes.trim() || undefined,
        },
      });
      toast.success(
        approve
          ? `Deviation ${deviation.id} approved and project re-approved.`
          : `Deviation ${deviation.id} rejected — original approved baseline retained.`
      );
      setActionNotes("");
      onUpdated(updated);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setIsWorking(false);
    }
  };

  const normalizedRole = (currentUserRoleId || "").trim().toLowerCase();

  return (
    <div className="rounded-xl border border-[#0D3A6B]/30 bg-card p-4 space-y-3 text-xs shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-mono font-bold text-[#0D3A6B] dark:text-blue-300">
            {deviation.id}
          </span>
          <Badge variant="outline" className="text-[10px] font-mono h-5">
            {deviation.isPostAward ? "Post-Award (VP Governed)" : "Pre-Award Scoped"}
          </Badge>
          <DeviationStatusBadge status={deviation.status} />
        </div>
        <span className="text-[11px] text-muted-foreground font-mono">
          {deviation.projectName} · {deviation.manufacturerName} ({deviation.wtgQty} WTG)
        </span>
      </div>

      {/* Authorized Scopes & Conversion Justification */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10.5px] uppercase font-bold text-muted-foreground">
            Authorized Scope:
          </span>
          {deviation.unlockedScopes.map((scope) => (
            <Badge
              key={scope}
              variant="outline"
              className="text-[10px] font-mono bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30"
            >
              {formatDeviationScopeLabel(scope)}
            </Badge>
          ))}
        </div>
        <p className="text-foreground/90 bg-muted/30 rounded-lg p-2.5 border border-border/50">
          <span className="font-semibold text-muted-foreground mr-1">
            Conversion Justification ({deviation.requestedBy}):
          </span>
          {deviation.conversionJustification}
        </p>
      </div>

      {/* STEP 2: VP UNLOCK AUTHORIZATION (#1) */}
      {deviation.status === "pending_vp_unlock" && (
        <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-2.5">
          <div className="flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
            <Lock className="h-3.5 w-3.5" />
            <span>Step 1 of 2 — Pending VP Unlock Authorization</span>
          </div>
          {isVpUser ? (
            <div className="space-y-2">
              <Input
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder="VP unlock note / instructions (optional)..."
                className="h-8 text-xs bg-background"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  disabled={isWorking}
                  onClick={() => handleVpUnlock(true)}
                  className="h-8 px-3 text-xs bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
                >
                  <Unlock className="h-3.5 w-3.5 mr-1.5" />
                  Authorize Scoped Modification
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isWorking}
                  onClick={() => handleVpUnlock(false)}
                  className="h-8 px-3 text-xs border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <XCircle className="h-3.5 w-3.5 mr-1.5" />
                  Reject Unlock
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              Waiting for VP authorization before unlocking the supplier portal for the selected components.
            </p>
          )}
        </div>
      )}

      {/* OPEN FOR TM BANNER */}
      {deviation.status === "open_for_tm" && (
        <div className="p-2.5 rounded-lg border border-blue-500/30 bg-blue-500/10 text-blue-900 dark:text-blue-200 text-[11px]">
          Portal is currently unlocked for <strong>{deviation.manufacturerName}</strong> strictly on
          the authorized scopes above. All other sections are locked in read-only mode.
        </div>
      )}

      {/* BEFORE VS AFTER COMPARISON TABLE (once TM submitted revised quote) */}
      {diff && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-300">
              Before (Approved Baseline) vs After (With Deviation{deviation.tmVersionNumber ? ` · v${deviation.tmVersionNumber}` : ""})
            </span>
            <span
              className={`font-mono font-bold text-xs inline-flex items-center gap-1 ${
                diff.deltaLandedPerTowerEur > 0.01
                  ? "text-amber-700 dark:text-amber-300"
                  : diff.deltaLandedPerTowerEur < -0.01
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-muted-foreground"
              }`}
            >
              {diff.deltaLandedPerTowerEur > 0.01 && <ArrowUpRight className="h-3.5 w-3.5" />}
              {diff.deltaLandedPerTowerEur < -0.01 && <ArrowDownRight className="h-3.5 w-3.5" />}
              {fmtDeltaEur(diff.deltaLandedPerTowerEur)} / TW ({fmtDeltaEur(diff.deltaProjectEur)}{" "}
              total {diff.wtgQty} WTG)
            </span>
          </div>

          <div className="rounded-lg border border-border overflow-hidden">
            <table className="w-full text-[11px]">
              <thead className="bg-[#0D3A6B] text-white">
                <tr>
                  <th className="text-left py-1.5 px-2.5 font-semibold">Cost Component</th>
                  <th className="text-right py-1.5 px-2.5 font-semibold">Before (€/TW)</th>
                  <th className="text-right py-1.5 px-2.5 font-semibold">After (€/TW)</th>
                  <th className="text-right py-1.5 px-2.5 font-semibold">Delta (€/TW)</th>
                  <th className="text-right py-1.5 px-2.5 font-semibold">
                    Project Impact ({diff.wtgQty} WTG)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {diff.rows
                  .filter(
                    (row) =>
                      row.beforePerTowerEur > 0 ||
                      row.afterPerTowerEur > 0 ||
                      Math.abs(row.deltaPerTowerEur) >= 0.01
                  )
                  .map((row) => {
                    const changed = Math.abs(row.deltaPerTowerEur) >= 0.01;
                    return (
                      <tr key={row.key} className={changed ? "bg-amber-500/10 font-semibold" : ""}>
                        <td className="py-1.5 px-2.5 text-foreground">{row.label}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-muted-foreground">
                          {fmtEur(row.beforePerTowerEur)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-foreground">
                          {fmtEur(row.afterPerTowerEur)}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-mono ${
                            row.deltaPerTowerEur > 0.01
                              ? "text-amber-700 dark:text-amber-300"
                              : row.deltaPerTowerEur < -0.01
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-muted-foreground"
                          }`}
                        >
                          {fmtDeltaEur(row.deltaPerTowerEur)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          {fmtDeltaEur(row.deltaProjectEur)}
                        </td>
                      </tr>
                    );
                  })}
                {diff.internalsDiffs.map((iRow) => (
                  <tr key={iRow.key} className="bg-blue-50/40 dark:bg-blue-950/25">
                    <td className="py-1.5 px-2.5 pl-6 text-[#0D3A6B] dark:text-blue-300 font-medium">
                      ↳ Internals: {iRow.label}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-muted-foreground">
                      {fmtEur(iRow.beforePerTowerEur)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-foreground">
                      {fmtEur(iRow.afterPerTowerEur)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-amber-700 dark:text-amber-300">
                      {fmtDeltaEur(iRow.deltaPerTowerEur)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-semibold">
                      {fmtDeltaEur(iRow.deltaProjectEur)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-muted/60 font-bold border-t-2 border-border">
                  <td className="py-2 px-2.5 uppercase text-foreground">Total Landed Cost</td>
                  <td className="py-2 px-2.5 text-right font-mono text-muted-foreground">
                    {fmtEur(diff.beforeLandedPerTowerEur)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono text-[#0D3A6B] dark:text-blue-300">
                    {fmtEur(diff.afterLandedPerTowerEur)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono">
                    {fmtDeltaEur(diff.deltaLandedPerTowerEur)}
                  </td>
                  <td className="py-2 px-2.5 text-right font-mono">
                    {fmtDeltaEur(diff.deltaProjectEur)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DIRECT BUY GSM REVIEWS */}
      {deviation.gsmReviews.length > 0 && deviation.revisedSnapshot && (
        <div className="space-y-2">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <MessageSquare className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400" />
            Direct Buy GSM Verification &amp; Feedback
          </span>
          <div className="space-y-2">
            {deviation.gsmReviews.map((review) => {
              const canReviewThis =
                deviation.status === "pending_gsm_review" &&
                review.status === "pending" &&
                (isAdmin || normalizedRole === review.module);
              return (
                <div
                  key={review.module}
                  className="p-2.5 rounded-lg border border-border bg-muted/20 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-foreground">
                      {review.moduleLabel} ({review.affectedComponents.join(", ")})
                    </span>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-mono h-5 ${
                        review.status === "verified"
                          ? "bg-emerald-500/15 text-emerald-700 border-emerald-500/30"
                          : review.status === "flagged"
                            ? "bg-amber-500/15 text-amber-800 border-amber-500/40"
                            : "bg-slate-500/10 text-muted-foreground"
                      }`}
                    >
                      {review.status === "verified"
                        ? "Verified"
                        : review.status === "flagged"
                          ? "Flagged Concern"
                          : "Pending GSM Check"}
                    </Badge>
                  </div>
                  {review.feedback && (
                    <p className="text-[11px] text-foreground/90">
                      &ldquo;{review.feedback}&rdquo; —{" "}
                      <span className="text-muted-foreground">{review.reviewedBy}</span>
                    </p>
                  )}
                  {canReviewThis && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <Input
                        value={gsmFeedbackText[review.module] || ""}
                        onChange={(e) =>
                          setGsmFeedbackText((prev) => ({
                            ...prev,
                            [review.module]: e.target.value,
                          }))
                        }
                        placeholder="Enter Direct Buy price verification feedback..."
                        className="h-8 text-xs bg-background flex-1"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          disabled={isWorking}
                          onClick={() => handleGsmReview(review.module, "verified")}
                          className="h-8 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                          Verify
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isWorking}
                          onClick={() => handleGsmReview(review.module, "flagged")}
                          className="h-8 px-2.5 text-xs border-amber-500/40 text-amber-800 dark:text-amber-300"
                        >
                          Flag
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 4: VP FINAL APPROVAL (#2 — Before vs After Re-Approval) */}
      {deviation.status === "pending_vp_final_approval" && (
        <div className="p-3 rounded-lg border border-[#0D3A6B]/40 bg-[#0D3A6B]/5 space-y-2.5">
          <div className="font-semibold text-[#0D3A6B] dark:text-blue-300">
            Step 2 of 2 — VP Final Approval (Confirm Before vs After &amp; Re-Approve Project)
          </div>
          {isVpUser ? (
            <div className="space-y-2">
              <Input
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder="VP final sign-off note (optional)..."
                className="h-8 text-xs bg-background"
              />
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  type="button"
                  size="sm"
                  disabled={isWorking}
                  onClick={() => handleVpFinal(true)}
                  className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                  Approve Deviation &amp; Re-Approve Project
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isWorking}
                  onClick={() => handleVpFinal(false)}
                  className="h-8 px-3 text-xs border-red-500/40 text-red-700 dark:text-red-300 hover:bg-red-500/10"
                >
                  <XCircle className="h-3.5 w-3.5 mr-1.5" />
                  Reject &amp; Keep Original Baseline
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Waiting for VP final review of Before vs After comparison to re-approve the project.
            </p>
          )}
        </div>
      )}

      {/* Final Sign-off Summary */}
      {(deviation.status === "approved" || deviation.status === "rejected") &&
        deviation.vpFinalBy && (
          <div className="text-[11px] text-muted-foreground border-t border-border/60 pt-2">
            <strong>{deviation.status === "approved" ? "Approved" : "Rejected"}</strong> by{" "}
            {deviation.vpFinalBy}
            {deviation.vpFinalNotes ? ` — "${deviation.vpFinalNotes}"` : ""}
          </div>
        )}
    </div>
  );
}
