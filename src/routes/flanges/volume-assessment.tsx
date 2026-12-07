import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Download,
  FileSpreadsheet,
  CircleDot,
  DoorOpen,
  Eye,
  Search,
  Info,
  Layers,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getFlangesVolumeAssessment,
  type FlangesVolumeAssessmentResponse,
} from "@/functions/flanges-volume-assessment";
import {
  FLANGES_VA_REGIONS,
  MONTHS_SHORT,
  computeFlangesAndDoorFrameAssessment,
  normalizeFlangesMsRegion,
  type FlangesVolumeMode,
  type SetVolumeSummary,
} from "@/lib/flanges-volume-engine";
import { toast } from "sonner";

export const Route = createFileRoute("/flanges/volume-assessment")({
  loader: async () => {
    return await getFlangesVolumeAssessment({ data: {} });
  },
  component: FlangesVolumeAssessmentPage,
});

function fmtSets(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const rounded = Math.round(v);
  if (Math.abs(v - rounded) < 0.05) return rounded.toLocaleString("en-US");
  return v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function fmtMt(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Math.round(v).toLocaleString("en-US");
}

function fmtPct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

type ActiveTab = "flanges" | "door_frames";

function FlangesVolumeAssessmentPage() {
  const initialData = Route.useLoaderData();

  const [payload, setPayload] = useState<FlangesVolumeAssessmentResponse>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>("flanges");
  const [mode, setMode] = useState<FlangesVolumeMode>("all");
  const [loadingSnap, setLoadingSnap] = useState(false);

  // Drill-down modal state
  const [drillTarget, setDrillTarget] = useState<{
    tab: ActiveTab;
    region: string;
    monthIdx: number | null;
  } | null>(null);

  // Underlying lines table search & filter
  const [lineSearch, setLineSearch] = useState("");
  const [lineRegionFilter, setLineRegionFilter] = useState<string>("ALL");
  const [lineAwardFilter, setLineAwardFilter] = useState<"ALL" | "AWARDED" | "NOT_AWARDED">("ALL");

  const computed = useMemo(
    () => computeFlangesAndDoorFrameAssessment(payload.lines, mode),
    [payload.lines, mode]
  );

  const handleSelectSnapshot = async (snapshotId: string) => {
    setLoadingSnap(true);
    try {
      const fresh = await getFlangesVolumeAssessment({ data: { snapshotId } });
      setPayload(fresh);
    } catch (err: unknown) {
      toast.error("Failed to load snapshot: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingSnap(false);
    }
  };

  const activeSummary: SetVolumeSummary =
    activeTab === "flanges" ? computed.flanges : computed.doorFrames;

  const monthlyChartData = useMemo(
    () =>
      MONTHS_SHORT.map((month, idx) => ({
        month,
        sets: activeSummary.monthlyTotals[idx],
      })),
    [activeSummary.monthlyTotals]
  );

  const drillLines = useMemo(() => {
    if (!drillTarget) return [];
    return payload.lines.filter((ln) => {
      if (drillTarget.tab === "door_frames" && ln.isTcs) return false;
      const reg = normalizeFlangesMsRegion(ln.msRegion, ln.steelRegion);
      if (reg !== drillTarget.region) return false;
      if (mode === "not_awarded" && ln.isAwarded) return false;
      if (drillTarget.monthIdx !== null) {
        const w = Number(ln.wtgsMonthly?.[drillTarget.monthIdx]) || 0;
        if (w <= 0) return false;
      }
      return true;
    });
  }, [drillTarget, payload.lines, mode]);

  const filteredLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    return payload.lines.filter((ln) => {
      if (activeTab === "door_frames" && ln.isTcs) return false;
      if (mode === "not_awarded" && ln.isAwarded) return false;
      const reg = normalizeFlangesMsRegion(ln.msRegion, ln.steelRegion);
      if (lineRegionFilter !== "ALL" && reg !== lineRegionFilter) return false;
      if (lineAwardFilter === "AWARDED" && !ln.isAwarded) return false;
      if (lineAwardFilter === "NOT_AWARDED" && ln.isAwarded) return false;
      if (q) {
        const hay = [
          ln.projectKey,
          ln.projectName,
          ln.countryShort,
          ln.towerModel,
          ln.factory,
          reg,
          ln.orderedOrAwarded,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payload.lines, activeTab, mode, lineSearch, lineRegionFilter, lineAwardFilter]);

  const handleExportCsv = () => {
    const isDoor = activeTab === "door_frames";
    const summary = isDoor ? computed.doorFrames : computed.flanges;
    const headers = [
      "Region",
      ...MONTHS_SHORT.map((m) => `${m} (Sets)`),
      "FY (Sets)",
      "Awarded (Sets)",
      "Open Volume (Sets)",
      ...(isDoor ? ["Excluded TCS (Sets)"] : ["MTF Flange Weight (MT)"]),
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = summary.rows.map((r) => [
      r.region,
      ...r.monthlySets,
      r.fySets,
      r.awardedSets,
      r.openSets,
      isDoor ? r.excludedTcsSets : r.mtfFlangeWeightMt,
    ]);
    rows.push([
      "Total (Sets)",
      ...summary.monthlyTotals,
      summary.fyTotalSets,
      summary.awardedTotalSets,
      summary.openTotalSets,
      isDoor ? summary.excludedTcsTotalSets : summary.mtfFlangeWeightTotalMt,
    ]);

    const csv = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const tag = isDoor ? "DoorFrames" : "Flanges";
    a.download = `VEGA_${tag}_Volume_Assessment_${payload.activeSnapshot?.planYear || 2027}_${mode}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${isDoor ? "Door Frames" : "Flanges"} Volume Assessment CSV.`);
  };

  const renderMatrixTab = (tabKey: ActiveTab, summary: SetVolumeSummary) => {
    const isDoor = tabKey === "door_frames";

    return (
      <div className="space-y-4">
        {/* RULE CALLOUT BANNER */}
        <Card
          className={`px-4 py-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            isDoor
              ? "border-blue-500/30 bg-blue-500/5 text-blue-950 dark:text-blue-100"
              : "border-emerald-500/30 bg-emerald-500/5 text-emerald-950 dark:text-emerald-100"
          }`}
        >
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0 opacity-80" />
            {isDoor ? (
              <span>
                <strong>Door Frames Rule:</strong> 1 set per <strong>Steel Tower (TS)</strong> only.{" "}
                <strong>TCS concrete-steel hybrid towers are excluded</strong> (
                <strong>{fmtSets(computed.totalTcsSets)} TCS towers excluded</strong> from{" "}
                {fmtSets(computed.flanges.fyTotalSets)} total MS towers →{" "}
                <strong>{fmtSets(computed.doorFrames.fyTotalSets)} Door Frame sets</strong>).
              </span>
            ) : (
              <span>
                <strong>Flanges Rule:</strong> <strong>1 set per tower</strong> across all Steel (TS) and Concrete-Steel
                Hybrid (TCS) towers in the Master Schedule ({fmtSets(computed.totalTsSets)} TS +{" "}
                {fmtSets(computed.totalTcsSets)} TCS ={" "}
                <strong>{fmtSets(computed.flanges.fyTotalSets)} Flange sets</strong>).
              </span>
            )}
          </div>
          <Badge variant="outline" className="font-mono text-[11px]">
            Synced with {payload.activeSnapshot?.msVersion || "MS"}
          </Badge>
        </Card>

        {/* EXECUTIVE KPI RIBBON */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {mode === "all"
                ? isDoor
                  ? "FY Door Frame Demand"
                  : "FY Flange Demand"
                : isDoor
                  ? "Open Door Frames"
                  : "Open Flanges"}
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-foreground">
                {fmtSets(summary.activeTotalSets)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">Sets</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Across {summary.activeLineCount} Master Schedule lines
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Awarded / Ordered (FY)
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {fmtSets(summary.awardedTotalSets)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">Sets</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              {fmtPct(summary.awardedSharePct)} of FY demand
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Open / Not Awarded (FY)
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {fmtSets(summary.openTotalSets)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">Sets</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
              <AlertCircle className="w-3 h-3 text-amber-600" />
              {fmtPct(summary.openSharePct)} still open in MS
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {isDoor ? "Excluded TCS Towers" : "MTF Flange Mass (Info)"}
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              {isDoor ? (
                <>
                  <span className="text-2xl font-bold font-mono text-slate-600 dark:text-slate-300">
                    {fmtSets(summary.excludedTcsTotalSets)}
                  </span>
                  <span className="text-xs text-muted-foreground font-semibold">TCS</span>
                </>
              ) : (
                <>
                  <span className="text-2xl font-bold font-mono text-primary">
                    {fmtMt(summary.mtfFlangeWeightTotalMt)}
                  </span>
                  <span className="text-xs text-muted-foreground font-semibold">MT</span>
                </>
              )}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {isDoor
                ? "Concrete-steel hybrids do not use steel door frames"
                : "Gross flange weight for models with MTF data"}
            </p>
          </Card>
        </div>

        {/* 8-REGION × 12-MONTH SETS MATRIX */}
        <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
          <div className="px-4 py-3 border-b border-border/60 flex flex-wrap items-center justify-between gap-2 bg-muted/20">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                {isDoor
                  ? "Door Frame Monthly Volume Matrix (Sets — Steel Towers Only)"
                  : "Flanges Monthly Volume Matrix (Sets — All Towers)"}
              </h3>
              <p className="text-xs text-muted-foreground">
                Click any region or month cell to inspect the underlying Master Schedule projects.
              </p>
            </div>
            <Badge variant="outline" className="text-xs font-mono">
              {mode === "all" ? "Full Year (All)" : "Not Awarded Only"} · 8 Regions
            </Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0D3A6B] text-white text-[11px]">
                  <th className="px-3 py-2.5 text-left font-bold sticky left-0 bg-[#0D3A6B] z-10 min-w-[155px]">
                    Region
                  </th>
                  {MONTHS_SHORT.map((m) => (
                    <th key={m} className="px-2 py-2.5 text-right font-semibold min-w-[54px]">
                      {m}
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right font-bold bg-[#092a4e] min-w-[78px]">
                    {mode === "all" ? "FY (Sets)" : "Open (Sets)"}
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold bg-[#092a4e]/90 min-w-[76px]">
                    Awarded
                  </th>
                  <th className="px-3 py-2.5 text-right font-semibold bg-[#092a4e]/90 min-w-[82px]">
                    Open Vol.
                  </th>
                  {isDoor && (
                    <th className="px-2.5 py-2.5 text-right font-semibold bg-slate-800 min-w-[76px]">
                      Excl. TCS
                    </th>
                  )}
                  <th className="px-2 py-2.5 text-center w-9 bg-[#092a4e]"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {summary.rows.map((r) => (
                  <tr key={r.region} className="hover:bg-muted/30 transition-colors">
                    <td className="px-3 py-2 font-semibold text-foreground sticky left-0 bg-card z-10 border-r border-border/40">
                      <button
                        type="button"
                        onClick={() => setDrillTarget({ tab: tabKey, region: r.region, monthIdx: null })}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {r.region}
                      </button>
                    </td>
                    {r.monthlySets.map((val, mIdx) => (
                      <td
                        key={mIdx}
                        className={`px-2 py-2 text-right font-mono ${
                          val > 0
                            ? "text-foreground hover:bg-primary/10 cursor-pointer"
                            : "text-muted-foreground/40"
                        }`}
                        onClick={() => {
                          if (val > 0) {
                            setDrillTarget({ tab: tabKey, region: r.region, monthIdx: mIdx });
                          }
                        }}
                        title={
                          val > 0
                            ? `${r.region} · ${MONTHS_SHORT[mIdx]}: ${fmtSets(val)} sets (click to inspect)`
                            : undefined
                        }
                      >
                        {val > 0 ? fmtSets(val) : "0"}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-mono font-bold text-primary bg-primary/5 border-l border-border/40">
                      {fmtSets(r.activeSets)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                      {fmtSets(r.awardedSets)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono font-semibold text-amber-700 dark:text-amber-400">
                      {fmtSets(r.openSets)}
                    </td>
                    {isDoor && (
                      <td className="px-2.5 py-2 text-right font-mono text-muted-foreground">
                        {r.excludedTcsSets > 0 ? fmtSets(r.excludedTcsSets) : "—"}
                      </td>
                    )}
                    <td className="px-2 py-2 text-center">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-muted-foreground hover:text-primary"
                        onClick={() => setDrillTarget({ tab: tabKey, region: r.region, monthIdx: null })}
                        title={`Inspect ${r.region} projects`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-muted/70 font-bold border-t-2 border-border text-foreground">
                  <td className="px-3 py-2.5 sticky left-0 bg-muted/90 z-10 border-r border-border/40">
                    Total (Sets)
                  </td>
                  {summary.monthlyTotals.map((tot, idx) => (
                    <td key={idx} className="px-2 py-2.5 text-right font-mono">
                      {fmtSets(tot)}
                    </td>
                  ))}
                  <td className="px-3 py-2.5 text-right font-mono text-primary bg-primary/10 border-l border-border/40">
                    {fmtSets(summary.activeTotalSets)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {fmtSets(summary.awardedTotalSets)}
                    <span className="block text-[10px] font-normal text-muted-foreground">
                      {fmtPct(summary.awardedSharePct)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                    {fmtSets(summary.openTotalSets)}
                    <span className="block text-[10px] font-normal text-muted-foreground">
                      {fmtPct(summary.openSharePct)}
                    </span>
                  </td>
                  {isDoor && (
                    <td className="px-2.5 py-2.5 text-right font-mono text-muted-foreground">
                      {fmtSets(summary.excludedTcsTotalSets)}
                    </td>
                  )}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {/* MONTHLY SETS BAR CHART */}
        <Card className="p-4 border border-border/80 rounded-xl bg-card">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Monthly {isDoor ? "Door Frame" : "Flange"} Demand Profile (Sets)
              </h3>
              <p className="text-xs text-muted-foreground">
                EXW delivery distribution across {payload.activeSnapshot?.planYear || 2027}
              </p>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              Peak: {fmtSets(Math.max(...summary.monthlyTotals, 0))} sets/mo
            </Badge>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: unknown) => [
                    `${fmtSets(Number(value) || 0)} Sets`,
                    isDoor ? "Door Frames" : "Flanges",
                  ]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid var(--border)",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="sets"
                  fill={isDoor ? "#2563eb" : "#0D3A6B"}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* SEARCHABLE UNDERLYING MASTER SCHEDULE LINES */}
        <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
          <div className="p-3 border-b border-border/60 flex flex-wrap items-center gap-2.5 bg-muted/15">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={lineSearch}
                onChange={(e) => setLineSearch(e.target.value)}
                placeholder={`Search ${isDoor ? "TS steel tower" : "tower"} projects, key, model, factory...`}
                className="pl-9 h-9 text-xs bg-background"
              />
            </div>
            <select
              value={lineRegionFilter}
              onChange={(e) => setLineRegionFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="ALL">All 8 Regions</option>
              {FLANGES_VA_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={lineAwardFilter}
              onChange={(e) =>
                setLineAwardFilter(e.target.value as "ALL" | "AWARDED" | "NOT_AWARDED")
              }
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="AWARDED">Awarded / Ordered</option>
              <option value="NOT_AWARDED">Not Awarded (Open)</option>
            </select>
            <Badge variant="outline" className="text-xs font-mono">
              {filteredLines.length} lines ·{" "}
              {fmtSets(filteredLines.reduce((s, l) => s + (Number(l.totalWtgs) || 0), 0))} Sets
            </Badge>
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-muted/95 backdrop-blur z-10 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-3 py-2 text-left">Key</th>
                  <th className="px-3 py-2 text-left">Project</th>
                  <th className="px-2 py-2 text-center">Ctry</th>
                  <th className="px-3 py-2 text-left">Tower Model</th>
                  <th className="px-2 py-2 text-center">Type</th>
                  <th className="px-3 py-2 text-left">Factory</th>
                  <th className="px-3 py-2 text-left">Region</th>
                  <th className="px-2 py-2 text-center">Awarded</th>
                  {!isDoor && <th className="px-2 py-2 text-right">MTF Flanges/Set</th>}
                  <th className="px-3 py-2 text-right">Sets</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredLines.map((ln) => {
                  const reg = normalizeFlangesMsRegion(ln.msRegion, ln.steelRegion);
                  return (
                    <tr key={ln.id} className="hover:bg-muted/25">
                      <td className="px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                        {ln.projectKey || "—"}
                      </td>
                      <td
                        className="px-3 py-1.5 font-medium text-foreground max-w-[240px] truncate"
                        title={ln.projectName}
                      >
                        {ln.projectName}
                      </td>
                      <td className="px-2 py-1.5 text-center font-mono">{ln.countryShort || "—"}</td>
                      <td className="px-3 py-1.5 font-mono text-[11px]">{ln.towerModel || "—"}</td>
                      <td className="px-2 py-1.5 text-center">
                        {ln.isTcs ? (
                          <Badge
                            variant="outline"
                            className="bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30 text-[10px]"
                          >
                            TCS
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px]"
                          >
                            TS
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-1.5 text-[11px]">{ln.factory || "—"}</td>
                      <td className="px-3 py-1.5">
                        <Badge variant="outline" className="text-[10px]">
                          {reg}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {ln.isAwarded ? (
                          <Badge
                            variant="outline"
                            className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]"
                          >
                            {ln.orderedOrAwarded}
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px]"
                          >
                            Open
                          </Badge>
                        )}
                      </td>
                      {!isDoor && (
                        <td className="px-2 py-1.5 text-right font-mono text-[11px] text-muted-foreground">
                          {ln.mtfFlangesCount
                            ? `${ln.mtfFlangesCount} pcs${ln.mtfFlangesGrossKg ? ` (${(ln.mtfFlangesGrossKg / 1000).toFixed(1)}t)` : ""}`
                            : "—"}
                        </td>
                      )}
                      <td className="px-3 py-1.5 text-right font-mono font-bold text-primary">
                        {fmtSets(ln.totalWtgs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  };

  return (
    <PageShell
      title="Flanges & Door Frames — Volume Assessment"
      subtitle={`Master Schedule monthly demand in Sets (${payload.activeSnapshot?.msVersion || "No snapshot"} · Plan Year ${payload.activeSnapshot?.planYear || 2027})`}
      actions={
        <Button size="sm" variant="outline" onClick={handleExportCsv} className="h-9 text-xs gap-1.5">
          <Download className="w-3.5 h-3.5" />
          Export {activeTab === "flanges" ? "Flanges" : "Door Frames"} CSV
        </Button>
      }
    >
      <div className="space-y-5">
        {/* TOP FILTER BAR */}
        <Card className="p-3.5 border border-border/80 rounded-xl bg-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              <span className="font-semibold text-muted-foreground">Snapshot:</span>
              <select
                value={payload.activeSnapshot?.id || ""}
                onChange={(e) => void handleSelectSnapshot(e.target.value)}
                disabled={loadingSnap || payload.snapshots.length === 0}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
              >
                {payload.snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.planYear} · {s.msVersion} ({fmtSets(s.totalWtgs)} towers)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setMode("all")}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "all"
                    ? "bg-[#0D3A6B] text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Full Year (All)
              </button>
              <button
                type="button"
                onClick={() => setMode("not_awarded")}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "not_awarded"
                    ? "bg-[#0D3A6B] text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Not Awarded Only
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-mono">
            <Layers className="w-3.5 h-3.5" />
            <span>
              Shared Master Schedule source ({payload.activeSnapshot?.sourceFile || "PostgreSQL"})
            </span>
          </div>
        </Card>

        {/* TWO MAIN TABS: FLANGES (SETS) & DOOR FRAMES (SETS) */}
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as ActiveTab)}
          className="w-full"
        >
          <TabsList className="grid w-full max-w-md grid-cols-2 h-10">
            <TabsTrigger value="flanges" className="gap-2 text-xs font-semibold">
              <CircleDot className="w-3.5 h-3.5" />
              Flanges ({fmtSets(computed.flanges.activeTotalSets)} Sets)
            </TabsTrigger>
            <TabsTrigger value="door_frames" className="gap-2 text-xs font-semibold">
              <DoorOpen className="w-3.5 h-3.5" />
              Door Frames ({fmtSets(computed.doorFrames.activeTotalSets)} Sets)
            </TabsTrigger>
          </TabsList>

          <TabsContent value="flanges" className="mt-4">
            {renderMatrixTab("flanges", computed.flanges)}
          </TabsContent>

          <TabsContent value="door_frames" className="mt-4">
            {renderMatrixTab("door_frames", computed.doorFrames)}
          </TabsContent>
        </Tabs>
      </div>

      {/* DRILL-DOWN MODAL */}
      <Dialog open={drillTarget !== null} onOpenChange={(o) => !o && setDrillTarget(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {drillTarget?.tab === "door_frames" ? "Door Frames" : "Flanges"} Drill-Down:{" "}
              {drillTarget?.region}
              {drillTarget?.monthIdx !== null && drillTarget?.monthIdx !== undefined
                ? ` · ${MONTHS_SHORT[drillTarget.monthIdx]}`
                : " · Full Year"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {drillLines.length} Master Schedule lines ·{" "}
              {fmtSets(
                drillLines.reduce((s, l) => {
                  const v =
                    drillTarget?.monthIdx !== null && drillTarget?.monthIdx !== undefined
                      ? Number(l.wtgsMonthly?.[drillTarget.monthIdx]) || 0
                      : Number(l.totalWtgs) || 0;
                  return s + v;
                }, 0)
              )}{" "}
              Sets ({drillTarget?.tab === "door_frames" ? "TS Steel Towers only — TCS excluded" : "All TS & TCS Towers"})
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2 text-left">Project</th>
                  <th className="px-2 py-2 text-center">Ctry</th>
                  <th className="px-2 py-2 text-left">Tower</th>
                  <th className="px-2 py-2 text-center">Type</th>
                  <th className="px-2 py-2 text-left">Factory</th>
                  <th className="px-2 py-2 text-center">Awarded</th>
                  <th className="px-2.5 py-2 text-right">
                    {drillTarget?.monthIdx !== null && drillTarget?.monthIdx !== undefined
                      ? `${MONTHS_SHORT[drillTarget.monthIdx]} Sets`
                      : "FY Sets"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {drillLines.map((l) => {
                  const setsVal =
                    drillTarget?.monthIdx !== null && drillTarget?.monthIdx !== undefined
                      ? Number(l.wtgsMonthly?.[drillTarget.monthIdx]) || 0
                      : Number(l.totalWtgs) || 0;
                  return (
                    <tr key={l.id} className="hover:bg-muted/20">
                      <td className="px-2.5 py-1.5 font-medium">{l.projectName}</td>
                      <td className="px-2 py-1.5 text-center font-mono">{l.countryShort || "—"}</td>
                      <td className="px-2 py-1.5 font-mono">{l.towerModel || "—"}</td>
                      <td className="px-2 py-1.5 text-center">
                        <Badge variant="outline" className="text-[10px]">
                          {l.isTcs ? "TCS" : "TS"}
                        </Badge>
                      </td>
                      <td className="px-2 py-1.5">{l.factory || "—"}</td>
                      <td className="px-2 py-1.5 text-center font-mono text-[11px]">
                        {l.isAwarded ? l.orderedOrAwarded : "Open"}
                      </td>
                      <td className="px-2.5 py-1.5 text-right font-mono font-bold text-primary">
                        {fmtSets(setsVal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
