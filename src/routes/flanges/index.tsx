import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Factory,
  AlertTriangle,
  ArrowRight,
  PieChart,
  Activity,
  CheckCircle,
  Calendar,
  Layers,
  ExternalLink,
  CircleDot,
  DoorOpen,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { getFlangesDemandProjects } from "@/functions/flanges-contracts";
import {
  getFlangesVolumeAssessment,
  type FlangesVolumeAssessmentResponse,
} from "@/functions/flanges-volume-assessment";
import {
  FLANGES_VA_REGIONS,
  MONTHS_SHORT,
  computeFlangesAndDoorFrameAssessment,
  type FlangesVolumeMode,
} from "@/lib/flanges-volume-engine";
import { useI18n } from "@/lib/i18n";

interface FlangesAssignmentItem {
  contractId: string;
  contractName?: string;
  tonnageAssigned?: number;
  setsAssigned?: number;
  source?: string;
}

interface ExworksMonthItem {
  month: string;
  tonnage: number;
}

interface FlangesDemandProject {
  id: string;
  projectId?: string;
  name?: string;
  status: string;
  region: string;
  numTowers?: number;
  flangesRequiredSets?: number;
  flangesRequiredT?: number;
  spotRequired?: boolean;
  volumeShortfall?: boolean;
  exworksSchedule?: ExworksMonthItem[];
  contractAssignments?: FlangesAssignmentItem[];
}

interface FlangesContractSummary {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  status: string;
  year: number;
  componentType?: string;
  targetVolumeSets?: number;
  consumedVolumeSets?: number;
}

interface FlangesContractMetric {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  componentType: string;
  year: number;
  targetSets: number;
  baseConsumedSets: number;
  assignedSets: number;
  consumedTotalSets: number;
  availableSets: number;
  utilizationPct: number;
  assignedProjectCount: number;
  monthlyMap: Record<string, number>;
}

interface LiveAlert {
  id: string;
  severity: "CRITICAL" | "HIGH" | "INFO";
  title: string;
  details: string[];
  linkTo?: string;
}

export const Route = createFileRoute("/flanges/")({
  loader: async () => {
    const [demandData, volumeAssessment] = await Promise.all([
      getFlangesDemandProjects(),
      getFlangesVolumeAssessment({ data: {} }),
    ]);
    return {
      projects: demandData.projects as unknown as FlangesDemandProject[],
      contracts: demandData.contracts as unknown as FlangesContractSummary[],
      volumeAssessment,
    };
  },
  component: FlangesDashboard,
});

const CONTRACT_COLORS = [
  "#0D3A6B",
  "#2563eb",
  "#0d9488",
  "#d97706",
  "#7c3aed",
  "#db2777",
  "#059669",
  "#ea580c",
];

const REGION_COLORS = [
  "#0D3A6B",
  "#2563eb",
  "#0d9488",
  "#d97706",
  "#7c3aed",
  "#e11d48",
  "#16a34a",
  "#64748b",
];

function fmtSets(v: number): string {
  const rounded = Math.round(v);
  if (Math.abs(v - rounded) < 0.05) return rounded.toLocaleString("en-US");
  return v.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function fmtMonthLabel(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const mIdx = Number(parts[1]) - 1;
  const yr = parts[0].slice(-2);
  if (mIdx >= 0 && mIdx < 12) return `${MONTHS_SHORT[mIdx]} '${yr}`;
  return ym;
}

function FlangesDashboard() {
  const { t } = useI18n();
  const { projects, contracts, volumeAssessment } = Route.useLoaderData() as {
    projects: FlangesDemandProject[];
    contracts: FlangesContractSummary[];
    volumeAssessment: FlangesVolumeAssessmentResponse;
  };

  // Interactive controls
  const [vaComponent, setVaComponent] = useState<"flanges" | "door_frames">("flanges");
  const [vaMode, setVaMode] = useState<FlangesVolumeMode>("all");
  const [vaRegion, setVaRegion] = useState<string>("ALL");
  const [selectedContractId, setSelectedContractId] = useState<string>("ALL");

  // Strictly active contracts (exclude Eliminado / deleted / expired)
  const activeContracts = useMemo(
    () =>
      contracts
        .filter((c) => (c.status || "").trim().toLowerCase() === "active")
        .sort((a, b) => (Number(b.targetVolumeSets) || 0) - (Number(a.targetVolumeSets) || 0)),
    [contracts]
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => !["delivered", "sourcing_rejected"].includes(p.status)),
    [projects]
  );

  // Project monthly WTG shares from live Volume Assessment snapshot
  const vaProjectMonthlyShare = useMemo(() => {
    const planYear = volumeAssessment.activeSnapshot?.planYear || 2027;
    const map = new Map<string, Array<{ ym: string; share: number }>>();
    for (const ln of volumeAssessment.lines) {
      const key = (ln.projectKey || "").trim().toUpperCase();
      if (!key) continue;
      const wtgs = Array.isArray(ln.wtgsMonthly) ? ln.wtgsMonthly : [];
      const total = wtgs.reduce((s, v) => s + (Number(v) || 0), 0);
      if (total <= 0) continue;
      const existing = map.get(key) ?? [];
      for (let m = 0; m < 12; m++) {
        const w = Number(wtgs[m]) || 0;
        if (w <= 0) continue;
        const ym = `${planYear}-${String(m + 1).padStart(2, "0")}`;
        const found = existing.find((e) => e.ym === ym);
        if (found) found.share += w;
        else existing.push({ ym, share: w });
      }
      map.set(key, existing);
    }
    for (const [k, list] of map.entries()) {
      const sum = list.reduce((s, e) => s + e.share, 0);
      if (sum > 0) {
        map.set(
          k,
          list.map((e) => ({ ym: e.ym, share: e.share / sum }))
        );
      }
    }
    return map;
  }, [volumeAssessment]);

  // Real dynamic Contract Consumption & Monthly Breakdown in Sets
  const { contractMetrics, consumptionMonths } = useMemo(() => {
    const metricsMap = new Map<string, FlangesContractMetric>();
    const monthSet = new Set<string>();

    for (const c of activeContracts) {
      const targetSets = Number(c.targetVolumeSets) || 0;
      const baseConsumedSets = Number(c.consumedVolumeSets) || 0;
      metricsMap.set(c.id, {
        id: c.id,
        contractName: c.contractName || c.id,
        supplierName: (c.supplierName || "Unknown Supplier").trim(),
        supplierCountry: c.supplierCountry || "",
        componentType: c.componentType || "flanges",
        year: c.year,
        targetSets,
        baseConsumedSets,
        assignedSets: 0,
        consumedTotalSets: baseConsumedSets,
        availableSets: Math.max(targetSets - baseConsumedSets, 0),
        utilizationPct: 0,
        assignedProjectCount: 0,
        monthlyMap: {},
      });
    }

    for (const p of activeProjects) {
      const assignments = p.contractAssignments ?? [];
      if (assignments.length === 0) continue;

      const projKeyUp = (p.projectId || p.id || "").trim().toUpperCase();
      const vaMonthly = vaProjectMonthlyShare.get(projKeyUp);

      for (const a of assignments) {
        const metric = metricsMap.get(a.contractId);
        if (!metric) continue;
        const setsAssigned = Number(a.setsAssigned) || 0;
        if (setsAssigned <= 0) continue;

        metric.assignedSets += setsAssigned;
        metric.assignedProjectCount += 1;

        if (vaMonthly && vaMonthly.length > 0) {
          for (const item of vaMonthly) {
            metric.monthlyMap[item.ym] = (metric.monthlyMap[item.ym] || 0) + setsAssigned * item.share;
            monthSet.add(item.ym);
          }
        } else if (p.exworksSchedule && p.exworksSchedule.length > 0) {
          const schedSum = p.exworksSchedule.reduce((s, ex) => s + (Number(ex.tonnage) || 0), 0);
          for (const ex of p.exworksSchedule) {
            const ym = (ex.month || "").slice(0, 7);
            if (!/^\d{4}-\d{2}$/.test(ym)) continue;
            const share = schedSum > 0 ? (Number(ex.tonnage) || 0) / schedSum : 1 / p.exworksSchedule.length;
            metric.monthlyMap[ym] = (metric.monthlyMap[ym] || 0) + setsAssigned * share;
            monthSet.add(ym);
          }
        }
      }
    }

    const metrics: FlangesContractMetric[] = [];
    for (const m of metricsMap.values()) {
      m.consumedTotalSets = m.baseConsumedSets + m.assignedSets;
      m.availableSets = Math.max(m.targetSets - m.consumedTotalSets, 0);
      m.utilizationPct = m.targetSets > 0 ? (m.consumedTotalSets / m.targetSets) * 100 : 0;
      metrics.push(m);
    }

    return {
      contractMetrics: metrics,
      consumptionMonths: [...monthSet].sort((a, b) => a.localeCompare(b)),
    };
  }, [activeContracts, activeProjects, vaProjectMonthlyShare]);

  // Portfolio KPIs (Sets)
  const totalContractTargetSets = contractMetrics.reduce((s, c) => s + c.targetSets, 0);
  const totalContractConsumedSets = contractMetrics.reduce((s, c) => s + c.consumedTotalSets, 0);
  const totalContractAvailableSets = Math.max(totalContractTargetSets - totalContractConsumedSets, 0);
  const portfolioUtilPct =
    totalContractTargetSets > 0 ? (totalContractConsumedSets / totalContractTargetSets) * 100 : 0;

  // SPOT / Shortfall KPIs (Sets)
  const spotOrShortfallProjects = activeProjects.filter(
    (p) => p.spotRequired || p.volumeShortfall
  );
  const spotExposureSets = spotOrShortfallProjects.reduce((sum, p) => {
    const req = Number(p.flangesRequiredSets) || Number(p.numTowers) || 0;
    const assigned = (p.contractAssignments ?? []).reduce(
      (s, a) => s + (Number(a.setsAssigned) || 0),
      0
    );
    return sum + Math.max(req - assigned, 0);
  }, 0);

  // Embedded Volume Assessment (Flanges = all towers; Door Frames = TS only, TCS excluded)
  const vaComputed = useMemo(
    () => computeFlangesAndDoorFrameAssessment(volumeAssessment.lines, vaMode),
    [volumeAssessment.lines, vaMode]
  );

  const activeVaSummary = vaComponent === "flanges" ? vaComputed.flanges : vaComputed.doorFrames;

  const vaMonthlyChartData = useMemo(() => {
    if (vaRegion === "ALL") {
      return MONTHS_SHORT.map((month, idx) => ({
        month,
        sets: activeVaSummary.monthlyTotals[idx] || 0,
      }));
    }
    const row = activeVaSummary.rows.find((r) => r.region === vaRegion);
    return MONTHS_SHORT.map((month, idx) => ({
      month,
      sets: row?.monthlySets[idx] || 0,
    }));
  }, [activeVaSummary, vaRegion]);

  const vaSelectedTotalSets = useMemo(
    () => vaMonthlyChartData.reduce((s, d) => s + d.sets, 0),
    [vaMonthlyChartData]
  );

  const vaRegionPieData = useMemo(
    () =>
      [...activeVaSummary.rows]
        .filter((r) => r.activeSets > 0)
        .sort((a, b) => b.activeSets - a.activeSets)
        .map((r) => ({ name: r.region, value: Math.round(r.activeSets) })),
    [activeVaSummary.rows]
  );

  // Monthly Contract Consumption Chart Data
  const visibleContractsForChart = useMemo(() => {
    if (selectedContractId === "ALL") {
      return contractMetrics.filter((c) => c.assignedSets > 0 || c.consumedTotalSets > 0);
    }
    return contractMetrics.filter((c) => c.id === selectedContractId);
  }, [contractMetrics, selectedContractId]);

  const monthlyConsumptionChartData = useMemo(
    () =>
      consumptionMonths.map((ym) => {
        const point: Record<string, string | number> = {
          month: fmtMonthLabel(ym),
          ym,
        };
        for (const c of visibleContractsForChart) {
          point[c.id] = Number((c.monthlyMap[ym] || 0).toFixed(1));
        }
        return point;
      }),
    [consumptionMonths, visibleContractsForChart]
  );

  // Operational alerts computed from contracts, projects, and demand coverage
  const liveAlerts = useMemo<LiveAlert[]>(() => {
    const alerts: LiveAlert[] = [];

    for (const c of contractMetrics.filter((cm) => cm.utilizationPct >= 85)) {
      alerts.push({
        id: `contract-${c.id}`,
        severity: c.utilizationPct >= 98 ? "CRITICAL" : "HIGH",
        title: `${c.supplierName} (${c.contractName}) at ${c.utilizationPct.toFixed(1)}% utilization`,
        details: [
          `Consumed / Assigned: ${fmtSets(c.consumedTotalSets)} of ${fmtSets(c.targetSets)} Sets`,
          `Available remaining: ${fmtSets(c.availableSets)} Sets`,
        ],
        linkTo: `/flanges/contracts/${c.id}`,
      });
    }

    if (spotOrShortfallProjects.length > 0) {
      alerts.push({
        id: "spot-shortfall",
        severity: "CRITICAL",
        title: `${spotOrShortfallProjects.length} projects require SPOT or exceed contract capacity`,
        details: [
          `Uncovered demand: ${fmtSets(spotExposureSets)} Sets`,
          "Assign contracts in Flanges Demand / Projects or update Allocation Rules",
        ],
        linkTo: "/flanges/projects",
      });
    }

    const doorFrameContracts = contractMetrics.filter((c) => c.componentType === "door_frames");
    if (doorFrameContracts.length === 0) {
      alerts.push({
        id: "no-df-contracts",
        severity: "HIGH",
        title: "No active Door Frame contracts registered",
        details: [
          `2027 Door Frame Volume Assessment requires ${fmtSets(vaComputed.doorFrames.fyTotalSets)} Sets (${fmtSets(vaComputed.doorFrames.openTotalSets)} open)`,
          "Register active Door Frame contracts under Flanges → Contracts",
        ],
        linkTo: "/flanges/contracts",
      });
    }

    if (vaComputed.flanges.openTotalSets > 0) {
      alerts.push({
        id: "va-open-sets",
        severity: "INFO",
        title: `${volumeAssessment.activeSnapshot?.planYear || 2027} Volume Assessment: ${fmtSets(vaComputed.flanges.openTotalSets)} Flange Sets & ${fmtSets(vaComputed.doorFrames.openTotalSets)} Door Frame Sets open`,
        details: [
          `Door Frames automatically exclude ${fmtSets(vaComputed.totalTcsSets)} TCS concrete-steel hybrid towers`,
        ],
        linkTo: "/flanges/volume-assessment",
      });
    }

    return alerts;
  }, [contractMetrics, spotOrShortfallProjects, spotExposureSets, vaComputed, volumeAssessment.activeSnapshot]);

  return (
    <PageShell
      title={t("flanges.dashboard.title")}
      subtitle={t("flanges.dashboard.subtitle")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/flanges/volume-assessment">
            <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Full Volume Assessment
            </Button>
          </Link>
          <Link to="/flanges/contracts">
            <Button size="sm" className="h-9 text-xs gap-1.5 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white">
              <Factory className="w-3.5 h-3.5" />
              Manage Contracts
            </Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6">
        {/* TOP KPIs (IN SETS) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] flex flex-col justify-between bg-gradient-to-br from-card to-primary/5 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Factory className="h-20 w-20" />
            </div>
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  <Factory className="h-4 w-4" />
                </div>
                <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Available Contract Capacity
                </p>
              </div>
              <p className="text-3xl font-bold font-mono text-foreground">
                {fmtSets(totalContractAvailableSets)}
                <span className="text-sm font-normal text-muted-foreground ml-1.5">Sets</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                {fmtSets(totalContractConsumedSets)} consumed ({portfolioUtilPct.toFixed(1)}%) of{" "}
                {fmtSets(totalContractTargetSets)} · {activeContracts.length} active contracts
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] flex flex-col justify-between bg-card rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-600">
                <CircleDot className="h-4 w-4" />
              </div>
              <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                {volumeAssessment.activeSnapshot?.planYear || 2027} Flanges Demand
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold font-mono text-foreground">
                {fmtSets(vaComputed.flanges.fyTotalSets)}
                <span className="text-sm font-normal text-muted-foreground ml-1.5">Sets</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                1 set/tower ({fmtSets(vaComputed.totalTsSets)} TS + {fmtSets(vaComputed.totalTcsSets)} TCS) ·{" "}
                {fmtSets(vaComputed.flanges.openTotalSets)} open
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] flex flex-col justify-between bg-card rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600">
                <DoorOpen className="h-4 w-4" />
              </div>
              <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                {volumeAssessment.activeSnapshot?.planYear || 2027} Door Frames Demand
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold font-mono text-foreground">
                {fmtSets(vaComputed.doorFrames.fyTotalSets)}
                <span className="text-sm font-normal text-muted-foreground ml-1.5">Sets</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                Steel TS towers only · {fmtSets(vaComputed.totalTcsSets)} TCS excluded
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-danger/25 shadow-[var(--shadow-card)] flex flex-col justify-between bg-gradient-to-br from-danger/10 to-danger/5 rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-danger/20 flex items-center justify-center text-danger">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <p className="text-[11.5px] font-bold text-danger-dark uppercase tracking-wider">
                SPOT / Uncovered Exposure
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold font-mono text-danger-dark">
                {fmtSets(spotExposureSets)}
                <span className="text-sm font-normal text-danger/70 ml-1.5">Sets</span>
              </p>
              <p className="text-xs text-danger-dark/80 mt-1.5 font-medium">
                {spotOrShortfallProjects.length} active projects without full contract coverage
              </p>
            </div>
          </Card>
        </div>

        {/* SECTION 1: CONTRACTS OVERVIEW (AVAILABLE VS CONSUMED IN SETS) */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Factory className="h-4.5 w-4.5 text-primary" />
                Flanges &amp; Door Frames Contracts Overview — Available vs. Consumed (Sets)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live contract balance across all {contractMetrics.length} active contracts computed from Allocation Rules
                &amp; Project Assignments (deleted contracts excluded).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/flanges/rules">
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                  Allocation Rules
                </Button>
              </Link>
              <Link to="/flanges/contracts">
                <Button variant="ghost" size="sm" className="h-8 text-xs gap-1 text-primary">
                  View All <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="overflow-x-auto border border-border/70 rounded-xl">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                  <th className="px-3.5 py-2.5 text-left font-semibold">Supplier / Contract</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Component</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Year</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Target (Sets)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Consumed / Assigned</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Available (Sets)</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold min-w-[175px]">Utilization</th>
                  <th className="px-2.5 py-2.5 text-center font-semibold">Projects</th>
                  <th className="px-2.5 py-2.5 text-right font-semibold">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {contractMetrics.map((c) => {
                  const barColor =
                    c.utilizationPct >= 90
                      ? "bg-red-500"
                      : c.utilizationPct >= 75
                        ? "bg-amber-500"
                        : "bg-emerald-600";
                  return (
                    <tr key={c.id} className="hover:bg-muted/25 transition-colors">
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-foreground">{c.supplierName}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">{c.contractName}</p>
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <Badge variant="outline" className="text-[10px]">
                          {c.componentType === "door_frames" ? "Door Frames" : "Flanges"}
                        </Badge>
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono">{c.year}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {fmtSets(c.targetSets)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {fmtSets(c.consumedTotalSets)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {fmtSets(c.availableSets)}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-2 flex-1 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor}`}
                              style={{ width: `${Math.min(c.utilizationPct, 100)}%` }}
                            />
                          </div>
                          <span className="font-mono text-[11px] font-semibold w-11 text-right">
                            {c.utilizationPct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <Badge variant="outline" className="font-mono text-[10.5px]">
                          {c.assignedProjectCount}
                        </Badge>
                      </td>
                      <td className="px-2.5 py-2.5 text-right">
                        <Link to="/flanges/contracts/$id" params={{ id: c.id }}>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-muted-foreground hover:text-primary"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-muted/70 font-bold border-t-2 border-border">
                  <td className="px-3.5 py-2.5" colSpan={3}>
                    Total Portfolio ({contractMetrics.length} active contracts)
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmtSets(totalContractTargetSets)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-blue-700 dark:text-blue-400">
                    {fmtSets(totalContractConsumedSets)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {fmtSets(totalContractAvailableSets)}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono">{portfolioUtilPct.toFixed(1)}% used</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {/* SECTION 2: MONTHLY CONSUMPTION BY CONTRACT (SETS) */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Calendar className="h-4.5 w-4.5 text-primary" />
                Monthly Contract Consumption (Sets)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Monthly set drawdowns derived automatically from projects assigned to each contract.
              </p>
            </div>
            <select
              value={selectedContractId}
              onChange={(e) => setSelectedContractId(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
            >
              <option value="ALL">All Active Contracts</option>
              {contractMetrics.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.supplierName} ({fmtSets(c.consumedTotalSets)} / {fmtSets(c.targetSets)} Sets)
                </option>
              ))}
            </select>
          </div>

          {monthlyConsumptionChartData.length > 0 ? (
            <>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyConsumptionChartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <RechartsTooltip
                      formatter={(value: unknown, name?: string | number) => {
                        const c = contractMetrics.find((cm) => cm.id === String(name));
                        return [`${fmtSets(Number(value) || 0)} Sets`, c?.supplierName || String(name || "")];
                      }}
                      contentStyle={{
                        borderRadius: "10px",
                        border: "1px solid var(--border)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend
                      formatter={(val: string) => {
                        const c = contractMetrics.find((cm) => cm.id === val);
                        return c?.supplierName || val;
                      }}
                      wrapperStyle={{ fontSize: "11px" }}
                    />
                    {visibleContractsForChart.map((c, idx) => (
                      <Bar
                        key={c.id}
                        dataKey={c.id}
                        stackId="contracts"
                        fill={CONTRACT_COLORS[idx % CONTRACT_COLORS.length]}
                        radius={[3, 3, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="overflow-x-auto border border-border/70 rounded-xl">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                      <th className="px-3 py-2 text-left font-semibold sticky left-0 bg-muted/90 z-10 min-w-[170px]">
                        Contract
                      </th>
                      {consumptionMonths.map((ym) => (
                        <th key={ym} className="px-2 py-2 text-right font-semibold min-w-[64px]">
                          {fmtMonthLabel(ym)}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-right font-bold">Total Assigned</th>
                      <th className="px-3 py-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                        Available
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {visibleContractsForChart.map((c) => (
                      <tr key={c.id} className="hover:bg-muted/25">
                        <td className="px-3 py-2 font-semibold sticky left-0 bg-card z-10 border-r border-border/40">
                          {c.supplierName}
                        </td>
                        {consumptionMonths.map((ym) => {
                          const v = c.monthlyMap[ym] || 0;
                          return (
                            <td
                              key={ym}
                              className={`px-2 py-2 text-right font-mono ${
                                v > 0 ? "text-foreground" : "text-muted-foreground/40"
                              }`}
                            >
                              {v > 0 ? fmtSets(v) : "—"}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-right font-mono font-bold text-blue-700 dark:text-blue-400">
                          {fmtSets(c.consumedTotalSets)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {fmtSets(c.availableSets)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
              No monthly contract allocations scheduled yet. Assign projects in{" "}
              <Link to="/flanges/projects" className="text-primary font-semibold hover:underline">
                Demand / Projects
              </Link>{" "}
              or configure{" "}
              <Link to="/flanges/rules" className="text-primary font-semibold hover:underline">
                Allocation Rules
              </Link>{" "}
              to populate monthly set consumption automatically.
            </div>
          )}
        </Card>

        {/* SECTION 3: EMBEDDED VOLUME ASSESSMENT (FLANGES & DOOR FRAMES IN SETS) */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Layers className="h-4.5 w-4.5 text-primary" />
                {vaComponent === "flanges"
                  ? "Flanges Volume Assessment — Monthly Demand by Region (Sets)"
                  : "Door Frames Volume Assessment — Monthly Demand by Region (Sets, Excl. TCS)"}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {volumeAssessment.activeSnapshot?.planYear || 2027} ·{" "}
                {volumeAssessment.activeSnapshot?.msVersion || "MS"} ·{" "}
                {vaComponent === "flanges"
                  ? "1 set per tower (all TS & TCS towers)"
                  : `1 set per Steel TS tower (${fmtSets(vaComputed.totalTcsSets)} TCS hybrids excluded)`}{" "}
                · Selected total: <strong>{fmtSets(vaSelectedTotalSets)} Sets</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 bg-muted/50 p-0.5 rounded-lg border border-border/60">
                <button
                  type="button"
                  onClick={() => setVaComponent("flanges")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    vaComponent === "flanges"
                      ? "bg-[#0D3A6B] text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Flanges ({fmtSets(vaComputed.flanges.activeTotalSets)})
                </button>
                <button
                  type="button"
                  onClick={() => setVaComponent("door_frames")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    vaComponent === "door_frames"
                      ? "bg-blue-600 text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Door Frames ({fmtSets(vaComputed.doorFrames.activeTotalSets)})
                </button>
              </div>
              <select
                value={vaRegion}
                onChange={(e) => setVaRegion(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
              >
                <option value="ALL">All 8 Regions</option>
                {FLANGES_VA_REGIONS.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1 bg-muted/50 p-0.5 rounded-lg border border-border/60">
                <button
                  type="button"
                  onClick={() => setVaMode("all")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    vaMode === "all"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Full Year
                </button>
                <button
                  type="button"
                  onClick={() => setVaMode("not_awarded")}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    vaMode === "not_awarded"
                      ? "bg-background text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Not Awarded
                </button>
              </div>
              <Link to="/flanges/volume-assessment">
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                  Full Matrix <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vaMonthlyChartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <RechartsTooltip
                  formatter={(value: unknown) => [
                    `${fmtSets(Number(value) || 0)} Sets`,
                    vaComponent === "flanges" ? "Flanges Demand" : "Door Frames Demand",
                  ]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid var(--border)",
                    fontSize: "12px",
                  }}
                />
                <Bar
                  dataKey="sets"
                  fill={vaComponent === "flanges" ? "#0D3A6B" : "#2563eb"}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* BOTTOM SPLIT: REGIONAL DISTRIBUTION + LIVE ALERTS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15px] font-bold flex items-center gap-2">
                <PieChart className="h-4.5 w-4.5 text-primary" />
                Regional {vaComponent === "flanges" ? "Flanges" : "Door Frames"} Distribution (Sets)
              </h3>
              <Badge variant="outline" className="font-mono text-xs">
                {fmtSets(activeVaSummary.activeTotalSets)} Sets
              </Badge>
            </div>
            <div className="flex-1 min-h-[260px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie
                    data={vaRegionPieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={62}
                    outerRadius={90}
                    paddingAngle={2}
                    dataKey="value"
                    stroke="none"
                  >
                    {vaRegionPieData.map((entry, index) => (
                      <Cell key={entry.name} fill={REGION_COLORS[index % REGION_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value: unknown, name?: string | number) => [
                      `${fmtSets(Number(value) || 0)} Sets`,
                      String(name || ""),
                    ]}
                    contentStyle={{
                      borderRadius: "10px",
                      border: "1px solid var(--border)",
                      fontSize: "12px",
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    height={40}
                    iconType="circle"
                    wrapperStyle={{ fontSize: "11px" }}
                  />
                </RechartsPieChart>
              </ResponsiveContainer>
              <div className="absolute top-[41%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                <p className="text-[10px] text-muted-foreground uppercase font-semibold">Total</p>
                <p className="text-sm font-bold font-mono text-foreground">
                  {fmtSets(activeVaSummary.activeTotalSets)}
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-bold flex items-center gap-2">
                <Activity className="h-4.5 w-4.5 text-warning" />
                Live Flanges &amp; Door Frames Alerts
              </h3>
              <Badge variant="outline" className="text-xs font-mono">
                {liveAlerts.length} active
              </Badge>
            </div>
            <div className="space-y-3 flex-1 overflow-y-auto max-h-[300px] pr-1">
              {liveAlerts.length > 0 ? (
                liveAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3.5 rounded-xl border ${
                      alert.severity === "CRITICAL"
                        ? "bg-danger/5 border-danger/25"
                        : alert.severity === "HIGH"
                          ? "bg-amber-500/5 border-amber-500/25"
                          : "bg-blue-500/5 border-blue-500/25"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-foreground">{alert.title}</p>
                        <ul className="mt-1.5 space-y-0.5">
                          {alert.details.map((d, i) => (
                            <li key={i} className="text-[11.5px] text-muted-foreground">
                              • {d}
                            </li>
                          ))}
                        </ul>
                      </div>
                      {alert.linkTo && (
                        <Link to={alert.linkTo}>
                          <Button size="sm" variant="ghost" className="h-7 text-[11px] shrink-0">
                            Open <ArrowRight className="w-3 h-3 ml-1" />
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-xs py-8">
                  <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center mb-3">
                    <CheckCircle className="h-6 w-6 text-emerald-600" />
                  </div>
                  <p className="font-semibold text-foreground">All contracts and allocations healthy</p>
                  <p className="mt-1">No capacity breaches or uncovered SPOT volumes detected.</p>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </PageShell>
  );
}
