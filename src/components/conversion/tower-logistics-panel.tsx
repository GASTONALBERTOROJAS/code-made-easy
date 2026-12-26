import { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Factory,
  Mail,
  Plus,
  Send,
  Truck,
  Building2,
  AlertCircle,
} from "lucide-react";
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
  OFFICIAL_LOGISTICS_TEAM_RECIPIENTS,
  RFQ_DISPATCH_MODE_OPTIONS,
  type RfqDispatchMode,
} from "@/lib/rfq-dispatch-mode";
import type {
  DispatchTowerLogisticsResult,
  TowerLogisticsRequestSummary,
} from "@/functions/logistics";

interface RfqDispatchModeSelectorProps {
  value: RfqDispatchMode;
  onChange: (mode: RfqDispatchMode) => void;
  disabled?: boolean;
}

export function RfqDispatchModeSelector({
  value,
  onChange,
  disabled = false,
}: RfqDispatchModeSelectorProps) {
  return (
    <div className="px-6 py-2.5 border-b border-border bg-muted/15 shrink-0">
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            RFQ Target / Recipient Routing
          </span>
          <span className="text-[11px] text-muted-foreground">
            Choose whether to send to Tower Manufacturers, Logistics (TOWER LOG), or both
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {RFQ_DISPATCH_MODE_OPTIONS.map((opt) => {
            const isSelected = value === opt.mode;
            const Icon =
              opt.mode === "logistics_only"
                ? Truck
                : opt.mode === "tm_only"
                ? Factory
                : Send;

            return (
              <button
                key={opt.mode}
                type="button"
                disabled={disabled}
                onClick={() => onChange(opt.mode)}
                className={`text-left rounded-lg border px-3 py-2 transition-all flex items-start gap-2.5 ${
                  isSelected
                    ? opt.mode === "logistics_only"
                      ? "bg-[#0D3A6B]/10 border-[#0D3A6B] ring-1 ring-[#0D3A6B]/40"
                      : "bg-primary/10 border-primary ring-1 ring-primary/30"
                    : "bg-background border-border hover:bg-muted/40"
                } ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
              >
                <div
                  className={`mt-0.5 h-7 w-7 rounded-md flex items-center justify-center shrink-0 ${
                    isSelected
                      ? opt.mode === "logistics_only"
                        ? "bg-[#0D3A6B] text-white"
                        : "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-foreground leading-tight">
                      {opt.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug mt-0.5 line-clamp-2">
                    {opt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface TowerLogisticsConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  projectCode: string;
  country: string;
  towerModel: string;
  wtgQty: number;
  originManufacturers: string[];
  notes: string;
  isSubmitting: boolean;
  result: DispatchTowerLogisticsResult | null;
  onConfirm: () => void;
  onCloseAfterSuccess: () => void;
}

export function TowerLogisticsConfirmDialog({
  open,
  onOpenChange,
  projectName,
  projectCode,
  country,
  towerModel,
  wtgQty,
  originManufacturers,
  notes,
  isSubmitting,
  result,
  onConfirm,
  onCloseAfterSuccess,
}: TowerLogisticsConfirmDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    if (!result?.logisticsUrl) return;
    navigator.clipboard.writeText(result.logisticsUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl bg-background border-border text-foreground shadow-2xl">
        {result ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                TOWER LOG Request Sent to Logistics Team
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                No RFQ was created or emailed to Tower Manufacturers. Logistics can now enter transport costs in VEGA.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Project</div>
                  <div className="font-semibold text-foreground mt-0.5">{result.projectName}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">{result.projectCode}</div>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Origin Factories</div>
                  <div className="font-semibold text-foreground mt-0.5">
                    {result.originManufacturers.join(", ")}
                  </div>
                </div>
              </div>

              <div
                className={`p-3 rounded-lg border flex items-start gap-2.5 ${
                  result.emailSent
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200"
                    : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200"
                }`}
              >
                {result.emailSent ? (
                  <Mail className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                )}
                <div className="space-y-1">
                  <div className="font-semibold">
                    {result.emailSent
                      ? "Email notification dispatched to Logistics Team"
                      : "Portal evaluation created (email delivery fallback)"}
                  </div>
                  <div className="text-[11px] opacity-90 break-all">
                    Recipients: {result.targetEmail}
                  </div>
                  {result.emailError && (
                    <div className="text-[11px] opacity-90">Detail: {result.emailError}</div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-muted-foreground">
                  Direct Logistics Portal Link
                </div>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={result.logisticsUrl}
                    className="flex-1 h-8 px-2.5 rounded-md border border-border bg-muted/30 font-mono text-[11px] text-foreground"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={handleCopyLink} className="h-8 text-xs gap-1.5">
                    <Copy className="h-3.5 w-3.5" />
                    {copied ? "Copied" : "Copy"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => window.open(result.logisticsUrl, "_blank", "noopener,noreferrer")}
                    className="h-8 text-xs gap-1.5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open
                  </Button>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" size="sm" onClick={onCloseAfterSuccess} className="h-8 text-xs">
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2 text-foreground">
                <Truck className="h-5 w-5 text-[#0D3A6B] dark:text-blue-400" />
                Confirm TOWER LOG Request (Logistics Team Only)
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                This will notify the Nordex Logistics team to quote transport costs for the selected factory origins without sending RFQs to Tower Manufacturers.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Project</div>
                  <div className="font-semibold text-foreground truncate" title={projectName}>
                    {projectName}
                  </div>
                  <div className="text-[10px] font-mono text-muted-foreground truncate">
                    {projectCode || "—"}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Site Country</div>
                  <div className="font-semibold text-foreground truncate">{country || "—"}</div>
                </div>
                <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Tower Model</div>
                  <div className="font-semibold text-foreground truncate" title={towerModel}>
                    {towerModel || "—"}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-border bg-muted/20">
                  <div className="text-[10px] uppercase font-bold text-muted-foreground">Volume</div>
                  <div className="font-semibold text-foreground font-mono">{wtgQty} WTG</div>
                </div>
              </div>

              <div className="p-3 rounded-lg border border-border bg-background space-y-1.5">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">
                  Origin Factories to Quote ({originManufacturers.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {originManufacturers.map((name) => (
                    <Badge key={name} variant="secondary" className="text-xs font-medium gap-1">
                      <Factory className="h-3 w-3 text-[#0D3A6B] dark:text-blue-400" />
                      {name}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="p-3 rounded-lg border border-border bg-muted/20 space-y-1">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">
                  Logistics Distribution List ({OFFICIAL_LOGISTICS_TEAM_RECIPIENTS.length} recipients)
                </div>
                <div className="text-[11px] font-mono text-foreground break-all">
                  {OFFICIAL_LOGISTICS_TEAM_RECIPIENTS.join(", ")}
                </div>
                {notes.trim() && (
                  <div className="pt-2 mt-2 border-t border-border/60">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      Notes for Logistics
                    </div>
                    <p className="text-xs text-foreground mt-0.5 whitespace-pre-wrap">{notes}</p>
                  </div>
                )}
              </div>

              <div className="p-3 rounded-lg bg-[#0D3A6B]/10 border border-[#0D3A6B]/30 text-xs flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400 shrink-0 mt-0.5" />
                <span className="text-foreground">
                  <strong>Tower Manufacturers will NOT be contacted.</strong> You can dispatch RFQs to Tower Manufacturers later and any TOWER LOG costs entered by Logistics will link automatically.
                </span>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
                className="h-8 text-xs"
              >
                ← Back & Edit
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={onConfirm}
                disabled={isSubmitting}
                className="h-8 text-xs bg-[#0D3A6B] hover:bg-[#0D3A6B]/90 text-white gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Clock className="h-3.5 w-3.5 animate-spin" />
                    Sending Request...
                  </>
                ) : (
                  <>
                    <Truck className="h-3.5 w-3.5" />
                    Send TOWER LOG Request
                  </>
                )}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface TowerLogisticsRequestsPanelProps {
  requests: TowerLogisticsRequestSummary[];
  loading: boolean;
  searchQuery: string;
  onRefresh: () => void;
  onNewLogisticsRequest: () => void;
  onCreateTmRfqForProject: (projectName: string) => void;
}

export function TowerLogisticsRequestsPanel({
  requests,
  loading,
  searchQuery,
  onRefresh,
  onNewLogisticsRequest,
  onCreateTmRfqForProject,
}: TowerLogisticsRequestsPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filtered = requests.filter((req) => {
    if (!normalizedQuery) return true;
    return (
      req.projectName.toLowerCase().includes(normalizedQuery) ||
      req.projectCode.toLowerCase().includes(normalizedQuery) ||
      req.towerType.toLowerCase().includes(normalizedQuery) ||
      req.items.some((it) => it.supplierName.toLowerCase().includes(normalizedQuery))
    );
  });

  const handleCopyPortalUrl = (req: TowerLogisticsRequestSummary) => {
    const url = `${window.location.origin}/portal/logistics?project=${encodeURIComponent(req.projectName)}`;
    navigator.clipboard.writeText(url);
    setCopiedId(req.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-background">
      <div className="px-4 py-2.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <Truck className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400" />
          <span className="text-xs font-bold text-foreground">
            TOWER LOG Cost Requests ({filtered.length})
          </span>
          <span className="text-[11px] text-muted-foreground hidden sm:inline">
            Independent or RFQ-linked transport cost evaluations handled by Nordex Logistics
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={loading}
            className="h-7 px-2.5 text-xs"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onNewLogisticsRequest}
            className="h-7 px-2.5 text-xs bg-[#0D3A6B] hover:bg-[#0D3A6B]/90 text-white gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            New TOWER LOG Request
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {loading && filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Loading TOWER LOG requests...
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-xl border border-dashed border-border bg-muted/10 space-y-2.5">
            <Truck className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <div className="text-sm font-semibold text-foreground">
              No TOWER LOG requests found
            </div>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              You can request transport costs directly from the Logistics team before or without dispatching RFQs to Tower Manufacturers.
            </p>
            <Button
              type="button"
              size="sm"
              onClick={onNewLogisticsRequest}
              className="h-8 text-xs bg-[#0D3A6B] hover:bg-[#0D3A6B]/90 text-white gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Request TOWER LOG Costs
            </Button>
          </div>
        ) : (
          filtered.map((req) => {
            const isCompleted =
              req.status === "Completado" ||
              (req.totalSupplierCount > 0 && req.quotedSupplierCount === req.totalSupplierCount);
            const portalUrl = `/portal/logistics?project=${encodeURIComponent(req.projectName)}`;

            return (
              <div
                key={req.id}
                className="rounded-xl border border-border bg-card shadow-2xs overflow-hidden"
              >
                <div className="px-4 py-3 bg-muted/20 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <Building2 className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
                    <span className="text-sm font-bold text-foreground">{req.projectName}</span>
                    <Badge variant="outline" className="text-[10px] font-mono">
                      {req.projectCode}
                    </Badge>
                    <Badge
                      variant="outline"
                      className={`text-[10px] font-semibold ${
                        isCompleted
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30"
                      }`}
                    >
                      {isCompleted ? "Completed" : req.status || "Pending"}
                    </Badge>
                    {req.requestSource === "logistics_only" ? (
                      <Badge
                        variant="outline"
                        className="text-[10px] bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 font-semibold"
                      >
                        Logistics Only (Pre-RFQ)
                      </Badge>
                    ) : req.requestSource === "tm_and_logistics" ? (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        TM + Logistics
                      </Badge>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleCopyPortalUrl(req)}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedId === req.id ? "Copied" : "Copy Link"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(portalUrl, "_blank", "noopener,noreferrer")}
                      className="h-7 px-2.5 text-[11px] gap-1"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Logistics Portal
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onCreateTmRfqForProject(req.projectName)}
                      className="h-7 px-2.5 text-[11px] gap-1 border-primary/40 text-primary hover:bg-primary/10"
                      title="Open New RFQ workbench for this project in Tower Manufacturer Only mode (keeps existing TOWER LOG costs)"
                    >
                      <Factory className="h-3 w-3" />
                      Send TM RFQ
                    </Button>
                  </div>
                </div>

                <div className="px-4 py-2.5 text-xs space-y-2.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span>
                      <strong className="text-foreground">Model:</strong> {req.towerType}
                    </span>
                    <span>
                      <strong className="text-foreground">Volume:</strong> {req.projectSize} WTG ({req.qtySections} sec/tw)
                    </span>
                    <span>
                      <strong className="text-foreground">Quoted Origins:</strong>{" "}
                      <span className="font-mono">
                        {req.quotedSupplierCount}/{req.totalSupplierCount}
                      </span>
                    </span>
                    {req.notifiedAt && (
                      <span>
                        <strong className="text-foreground">Requested:</strong>{" "}
                        {new Date(req.notifiedAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                        {req.requestedBy ? ` by ${req.requestedBy}` : ""}
                      </span>
                    )}
                  </div>

                  {req.requestNotes && (
                    <div className="px-2.5 py-1.5 rounded-md bg-muted/30 border border-border/60 text-[11px] text-muted-foreground">
                      <strong className="text-foreground">Notes:</strong> {req.requestNotes}
                    </div>
                  )}

                  {req.items.length === 0 ? (
                    <div className="text-[11px] text-muted-foreground italic py-1">
                      No origin factories assigned yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-border/70">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-muted/40 text-muted-foreground border-b border-border/70">
                            <th className="py-1.5 px-2.5 font-semibold">Origin Factory</th>
                            <th className="py-1.5 px-2.5 font-semibold">Route (POL → POD)</th>
                            <th className="py-1.5 px-2.5 font-semibold">Mode</th>
                            <th className="py-1.5 px-2.5 font-semibold text-right">Cost / Tower</th>
                            <th className="py-1.5 px-2.5 font-semibold text-right">Project Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                          {req.items.map((item) => (
                            <tr key={item.id} className="hover:bg-muted/20">
                              <td className="py-1.5 px-2.5 font-semibold text-foreground">
                                {item.supplierName}
                              </td>
                              <td className="py-1.5 px-2.5 text-muted-foreground">
                                {item.pol || item.pod
                                  ? `${item.pol || "—"} → ${item.pod || "—"}`
                                  : "Pending route"}
                              </td>
                              <td className="py-1.5 px-2.5 text-muted-foreground">
                                {item.transportMode || "Single"}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-foreground">
                                {item.pricePerTower > 0
                                  ? `${req.currency} ${Math.round(item.pricePerTower).toLocaleString()}`
                                  : "Pending"}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-mono text-muted-foreground">
                                {item.projectTotal > 0
                                  ? `${req.currency} ${Math.round(item.projectTotal).toLocaleString()}`
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
