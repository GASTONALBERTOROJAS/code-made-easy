import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Factory,
  FolderKanban,
  AlertTriangle,
  ArrowRight,
  PieChart,
  Activity,
  CheckCircle,
  Calendar,
  Layers,
  ExternalLink,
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
import { getSteelDemandProjects } from "@/functions/steel-contracts";
import {
  getSteelVolumeAssessment,
  type SteelVolumeAssessmentResponse,
} from "@/functions/steel-volume-assessment";
import {
  MONTHS_EXW,
  STEEL_VA_REGIONS,
  computeSteelVolumeAssessment,
  type VolumeAssessmentMode,
} from "@/lib/steel-volume-engine";
import { useI18n } from "@/lib/i18n";

interface ContractAssignmentItem {
  contractId: string;
  contractName?: string;
  tonnageAssigned: number;
  source?: string;
}

interface ExworksMonthItem {
  month: string;
  tonnage: number;
}

interface SteelDemandProject {
  id: string;
  projectId?: string;
  name?: string;
  status: string;
  region: string;
  steelRequiredT: number;
  spotRequired?: boolean;
  volumeShortfall?: boolean;
  shortfallTonnage?: number;
  exworksSchedule?: ExworksMonthItem[];
  contractAssignments?: ContractAssignmentItem[];
}

interface SteelContractSummary {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  status: string;
  year: number;
  targetVolumeT: number;
  consumedVolumeT: number;
}

interface ContractDashboardMetric {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string;
  year: number;
  targetVolumeT: number;
  baseConsumedT: number;
  assignedFromProjectsT: number;
  consumedTotalT: number;
  availableT: number;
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

export const Route = createFileRoute("/steel/")({
  loader: async () => {
    const [demandData, volumeAssessment] = await Promise.all([
      getSteelDemandProjects(),
      getSteelVolumeAssessment({ data: {} }),
    ]);
    return {
      projects: demandData.projects as unknown as SteelDemandProject[],
      contracts: demandData.contracts as unknown as SteelContractSummary[],
      volumeAssessment,
    };
  },
  component: SteelDashboard,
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

function fmt(v: number): string {
  return new Intl.NumberFormat("en-US").format(Math.round(v));
}

function fmtMonthLabel(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  const mIdx = Number(parts[1]) - 1;
  const yr = parts[0].slice(-2);
  if (mIdx >= 0 && mIdx < 12) return `${MONTHS_EXW[mIdx]} '${yr}`;
  return ym;
}

function SteelDashboard() {
  const { t } = useI18n();
  const { projects, contracts, volumeAssessment } = Route.useLoaderData() as {
    projects: SteelDemandProject[];
    contracts: SteelContractSummary[];
    volumeAssessment: SteelVolumeAssessmentResponse;
  };

  // Interactive filters for embedded Volume Assessment & Monthly Contract Consumption
  const [vaMode, setVaMode] = useState<VolumeAssessmentMode>("all");
  const [vaRegion, setVaRegion] = useState<string>("ALL");
  const [selectedContractId, setSelectedContractId] = useState<string>("ALL");

  const activeContracts = useMemo(
    () =>
      contracts
        .filter((c) => (c.status || "").toLowerCase() === "active")
        .sort((a, b) => b.targetVolumeT - a.targetVolumeT),
    [contracts]
  );

  const activeProjects = useMemo(
    () => projects.filter((p) => !["delivered", "sourcing_rejected"].includes(p.status)),
    [projects]
  );

  // Map projectKey -> monthly WTG distribution from Volume Assessment snapshot (if available)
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
    // Normalize shares to sum to 1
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

  // Real dynamic Contract Consumption & Monthly Breakdown from Allocation Rules + Project Assignments
  const { contractMetrics, consumptionMonths } = useMemo(() => {
    const metricsMap = new Map<string, ContractDashboardMetric>();
    const monthSet = new Set<string>();

    for (const c of activeContracts) {
      metricsMap.set(c.id, {
        id: c.id,
        contractName: c.contractName || c.id,
        supplierName: c.supplierName || "Unknown Supplier",
        supplierCountry: c.supplierCountry || "",
        year: c.year,
        targetVolumeT: Number(c.targetVolumeT) || 0,
        baseConsumedT: Number(c.consumedVolumeT) || 0,
        assignedFromProjectsT: 0,
        consumedTotalT: Number(c.consumedVolumeT) || 0,
        availableT: Math.max((Number(c.targetVolumeT) || 0) - (Number(c.consumedVolumeT) || 0), 0),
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
        if (a.source === "spot_manual") continue;
        const metric = metricsMap.get(a.contractId);
        if (!metric) continue;
        const assignedT = Number(a.tonnageAssigned) || 0;
        if (assignedT <= 0) continue;

        metric.assignedFromProjectsT += assignedT;
        metric.assignedProjectCount += 1;

        // Distribute assigned tonnage by month using VA monthly schedule if matched, else project's exworksSchedule
        if (vaMonthly && vaMonthly.length > 0) {
          for (const item of vaMonthly) {
            const mt = assignedT * item.share;
            metric.monthlyMap[item.ym] = (metric.monthlyMap[item.ym] || 0) + mt;
            monthSet.add(item.ym);
          }
        } else if (p.exworksSchedule && p.exworksSchedule.length > 0) {
          const schedSum = p.exworksSchedule.reduce((s, ex) => s + (Number(ex.tonnage) || 0), 0);
          for (const ex of p.exworksSchedule) {
            const ym = (ex.month || "").slice(0, 7);
            if (!/^\d{4}-\d{2}$/.test(ym)) continue;
            const share = schedSum > 0 ? (Number(ex.tonnage) || 0) / schedSum : 1 / p.exworksSchedule.length;
            metric.monthlyMap[ym] = (metric.monthlyMap[ym] || 0) + assignedT * share;
            monthSet.add(ym);
          }
        }
      }
    }

    const metrics: ContractDashboardMetric[] = [];
    for (const m of metricsMap.values()) {
      m.consumedTotalT = m.baseConsumedT + m.assignedFromProjectsT;
      m.availableT = Math.max(m.targetVolumeT - m.consumedTotalT, 0);
      m.utilizationPct = m.targetVolumeT > 0 ? (m.consumedTotalT / m.targetVolumeT) * 100 : 0;
      metrics.push(m);
    }

    const sortedMonths = [...monthSet].sort((a, b) => a.localeCompare(b));
    return { contractMetrics: metrics, consumptionMonths: sortedMonths };
  }, [activeContracts, activeProjects, vaProjectMonthlyShare]);

  // Contract Portfolio KPIs
  const totalContractTarget = contractMetrics.reduce((s, c) => s + c.targetVolumeT, 0);
  const totalContractConsumed = contractMetrics.reduce((s, c) => s + c.consumedTotalT, 0);
  const totalContractAvailable = Math.max(totalContractTarget - totalContractConsumed, 0);
  const portfolioUtilPct = totalContractTarget > 0 ? (totalContractConsumed / totalContractTarget) * 100 : 0;

  // SPOT / Shortfall KPIs
  const spotOrShortfallProjects = activeProjects.filter(
    (p) => p.spotRequired || p.volumeShortfall
  );
  const spotVolume = spotOrShortfallProjects.reduce(
    (acc, p) => acc + (Number(p.shortfallTonnage) || Number(p.steelRequiredT) || 0),
    0
  );

  // Embedded Steel Volume Assessment (live MTF plates + 5% scrap, fallback to MS Excel)
  const effectiveVaLines = useMemo(
    () =>
      volumeAssessment.lines.map((l) => {
        if (l.mtfWeightWithScrapMt === null || l.mtfWeightWithScrapMt <= 0) return l;
        const mtfWt = l.mtfWeightWithScrapMt;
        const mtMonthly = (Array.isArray(l.wtgsMonthly) ? l.wtgsMonthly : []).map((w) =>
          Number(((Number(w) || 0) * mtfWt).toFixed(4))
        );
        const totalMt = Number(mtMonthly.reduce((s, v) => s + v, 0).toFixed(4));
        return { ...l, towerWeightMt: mtfWt, mtMonthly, totalMt };
      }),
    [volumeAssessment.lines]
  );

  const vaComputed = useMemo(
    () =>
      computeSteelVolumeAssessment(
        effectiveVaLines,
        volumeAssessment.cras,
        volumeAssessment.activeSnapshot?.previousRegionTotals ?? null,
        vaMode
      ),
    [effectiveVaLines, volumeAssessment.cras, volumeAssessment.activeSnapshot, vaMode]
  );

  const vaMonthlyChartData = useMemo(() => {
    if (vaRegion === "ALL") {
      return MONTHS_EXW.map((month, idx) => ({
        month,
        demandMt: Math.round(vaComputed.monthlyTotalsMt[idx] || 0),
        wtgs: Number((vaComputed.monthlyTotalsWtgs[idx] || 0).toFixed(1)),
      }));
    }
    const row = vaComputed.regions.find((r) => r.region === vaRegion);
    return MONTHS_EXW.map((month, idx) => ({
      month,
      demandMt: Math.round(row?.monthlyMt[idx] || 0),
      wtgs: Number((row?.monthlyWtgs[idx] || 0).toFixed(1)),
    }));
  }, [vaComputed, vaRegion]);

  const vaSelectedTotalMt = useMemo(
    () => vaMonthlyChartData.reduce((s, d) => s + d.demandMt, 0),
    [vaMonthlyChartData]
  );

  // Regional distribution from real Volume Assessment (top 7 + Others)
  const vaRegionPieData = useMemo(() => {
    const sorted = [...vaComputed.regions]
      .filter((r) => r.totalMt > 0)
      .sort((a, b) => b.totalMt - a.totalMt);
    if (sorted.length <= 7) {
      return sorted.map((r) => ({ name: r.region, value: Math.round(r.totalMt) }));
    }
    const top = sorted.slice(0, 7).map((r) => ({ name: r.region, value: Math.round(r.totalMt) }));
    const rest = sorted.slice(7).reduce((s, r) => s + Math.round(r.totalMt), 0);
    if (rest > 0) top.push({ name: "Other Regions", value: rest });
    return top;
  }, [vaComputed.regions]);

  // Monthly Contract Consumption Chart Data (stacked by active contract)
  const visibleContractsForChart = useMemo(() => {
    if (selectedContractId === "ALL") {
      return contractMetrics.filter((c) => c.assignedFromProjectsT > 0 || c.consumedTotalT > 0);
    }
    return contractMetrics.filter((c) => c.id === selectedContractId);
  }, [contractMetrics, selectedContractId]);

  const monthlyConsumptionChartData = useMemo(() => {
    return consumptionMonths.map((ym) => {
      const point: Record<string, string | number> = {
        month: fmtMonthLabel(ym),
        ym,
      };
      let monthSum = 0;
      for (const c of visibleContractsForChart) {
        const val = Math.round(c.monthlyMap[ym] || 0);
        point[c.id] = val;
        monthSum += val;
      }
      point.total = monthSum;
      return point;
    });
  }, [consumptionMonths, visibleContractsForChart]);

  // Operational alerts computed from contracts, projects, and MTF coverage
  const liveAlerts = useMemo<LiveAlert[]>(() => {
    const alerts: LiveAlert[] = [];

    const nearLimitContracts = contractMetrics.filter((c) => c.utilizationPct >= 85);
    for (const c of nearLimitContracts) {
      alerts.push({
        id: `contract-${c.id}`,
        severity: c.utilizationPct >= 98 ? "CRITICAL" : "HIGH",
        title: `${c.supplierName} (${c.contractName}) at ${c.utilizationPct.toFixed(1)}% utilization`,
        details: [
          `Consumed / Assigned: ${fmt(c.consumedTotalT)} MT of ${fmt(c.targetVolumeT)} MT`,
          `Available remaining: ${fmt(c.availableT)} MT`,
        ],
        linkTo: `/steel/contracts/${c.id}`,
      });
    }

    if (spotOrShortfallProjects.length > 0) {
      alerts.push({
        id: "spot-shortfall",
        severity: "CRITICAL",
        title: `${spotOrShortfallProjects.length} projects require SPOT or exceed contract capacity`,
        details: [
          `Total uncovered / SPOT steel volume: ${fmt(spotVolume)} MT`,
          "Review Allocation Rules or assign contracts in Steel Projects",
        ],
        linkTo: "/steel/projects",
      });
    }

    if (volumeAssessment.mtfCoverage.missingTowerModels.length > 0) {
      alerts.push({
        id: "mtf-missing",
        severity: "HIGH",
        title: `${volumeAssessment.mtfCoverage.missingTowerModels.length} tower models missing in MTF Catalog`,
        details: [
          `${volumeAssessment.mtfCoverage.fallbackLines} MS lines currently using MS Excel fallback weight`,
          `Covered live from MTF (+5% scrap): ${volumeAssessment.mtfCoverage.mtfMatchedLines}/${volumeAssessment.mtfCoverage.totalLines} lines`,
        ],
        linkTo: "/steel/volume-assessment",
      });
    }

    if (vaComputed.corridorTotals.openGapMt > 0) {
      alerts.push({
        id: "va-cra-gap",
        severity: "INFO",
        title: `2027 Volume Assessment net CRA gap: ${fmt(vaComputed.corridorTotals.openGapMt)} MT`,
        details: [
          `Demand: ${fmt(vaComputed.corridorTotals.demandMt)} MT vs. CRA available: ${fmt(vaComputed.corridorTotals.craAvailableMt)} MT`,
        ],
        linkTo: "/steel/volume-assessment",
      });
    }

    return alerts;
  }, [contractMetrics, spotOrShortfallProjects, spotVolume, volumeAssessment.mtfCoverage, vaComputed.corridorTotals]);

  const criticalAlerts = liveAlerts.filter((a) => a.severity === "CRITICAL");

  return (
    <PageShell
      title={t("steel.dashboard.title")}
      subtitle={t("steel.dashboard.subtitle")}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/steel/volume-assessment">
            <Button size="sm" variant="outline" className="h-9 text-xs gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Full Volume Assessment
            </Button>
          </Link>
          <Link to="/steel/contracts">
            <Button size="sm" className="h-9 text-xs gap-1.5 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white">
              <Factory className="w-3.5 h-3.5" />
              Manage Contracts
            </Button>
          </Link>
        </div>
      }
    >
      <div className="grid gap-6">
        {/* TOP KPIs */}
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
                {fmt(totalContractAvailable)}
                <span className="text-sm font-normal text-muted-foreground ml-1">MT</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                {fmt(totalContractConsumed)} MT consumed ({portfolioUtilPct.toFixed(1)}%) of{" "}
                {fmt(totalContractTarget)} MT · {activeContracts.length} contracts
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] flex flex-col justify-between bg-card rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-blue-500/10 flex items-center justify-center text-blue-600">
                <FolderKanban className="h-4 w-4" />
              </div>
              <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                {volumeAssessment.activeSnapshot?.planYear || 2027} Volume Assessment
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold font-mono text-foreground">
                {fmt(vaComputed.grandTotalMt)}
                <span className="text-sm font-normal text-muted-foreground ml-1">MT</span>
              </p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                {volumeAssessment.activeSnapshot?.msVersion || "MS"} · {fmt(vaComputed.grandTotalWtgs)} WTGs (MTF +5% scrap)
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-danger/25 shadow-[var(--shadow-card)] flex flex-col justify-between bg-gradient-to-br from-danger/10 to-danger/5 rounded-2xl relative overflow-hidden">
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-2">
                <div className="h-8 w-8 rounded-full bg-danger/20 flex items-center justify-center text-danger">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <p className="text-[11.5px] font-bold text-danger-dark uppercase tracking-wider">
                  SPOT / Shortfall Volume
                </p>
              </div>
              <p className="text-3xl font-bold font-mono text-danger-dark">
                {fmt(spotVolume)}
                <span className="text-sm font-normal text-danger/70 ml-1">MT</span>
              </p>
              <p className="text-xs text-danger-dark/80 mt-1.5 font-medium">
                {spotOrShortfallProjects.length} active projects exceeding contract coverage
              </p>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] flex flex-col justify-between bg-card rounded-2xl">
            <div className="flex items-center gap-2 mb-2">
              <div className="h-8 w-8 rounded-full bg-warning/10 flex items-center justify-center text-warning">
                <Activity className="h-4 w-4" />
              </div>
              <p className="text-[11.5px] font-semibold text-muted-foreground uppercase tracking-wider">
                Live Operational Alerts
              </p>
            </div>
            <div>
              <p className="text-3xl font-bold font-mono text-foreground">{liveAlerts.length}</p>
              <p className="text-xs text-muted-foreground mt-1.5 font-medium">
                {criticalAlerts.length} critical · live from PostgreSQL & MTF
              </p>
            </div>
          </Card>
        </div>

        {/* SECTION 1: CONTRACTS OVERVIEW (AVAILABLE VS CONSUMED) — ALL ACTIVE CONTRACTS */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Factory className="h-4.5 w-4.5 text-primary" />
                Steel Contracts Overview — Available vs. Consumed
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Live contract balance computed automatically from Allocation Rules &amp; Project Assignments (all{" "}
                {contractMetrics.length} active contracts).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link to="/steel/rules">
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                  Allocation Rules
                </Button>
              </Link>
              <Link to="/steel/contracts">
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
                  <th className="px-2.5 py-2.5 text-center font-semibold">Year</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Target (MT)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Consumed / Assigned (MT)</th>
                  <th className="px-3 py-2.5 text-right font-semibold">Available (MT)</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold min-w-[180px]">Utilization</th>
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
                      <td className="px-2.5 py-2.5 text-center font-mono">{c.year}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        {fmt(c.targetVolumeT)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                        {fmt(c.consumedTotalT)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {fmt(c.availableT)}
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
                        <Link to="/steel/contracts/$id" params={{ id: c.id }}>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground hover:text-primary">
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
                  <td className="px-3.5 py-2.5" colSpan={2}>
                    Total Portfolio ({contractMetrics.length} active contracts)
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{fmt(totalContractTarget)}</td>
                  <td className="px-3 py-2.5 text-right font-mono text-blue-700 dark:text-blue-400">
                    {fmt(totalContractConsumed)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-emerald-700 dark:text-emerald-400">
                    {fmt(totalContractAvailable)}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono">{portfolioUtilPct.toFixed(1)}% used</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>

        {/* SECTION 2: MONTHLY CONSUMPTION BY CONTRACT */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Calendar className="h-4.5 w-4.5 text-primary" />
                Monthly Contract Consumption (MT)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Monthly tonnage drawdowns derived from projects assigned to each contract (EXW schedule).
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedContractId}
                onChange={(e) => setSelectedContractId(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
              >
                <option value="ALL">All Active Contracts</option>
                {contractMetrics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.supplierName} ({fmt(c.consumedTotalT)} / {fmt(c.targetVolumeT)} MT)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {monthlyConsumptionChartData.length > 0 ? (
            <>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={monthlyConsumptionChartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <RechartsTooltip
                      formatter={(value: unknown, name?: string | number) => {
                        const c = contractMetrics.find((cm) => cm.id === String(name));
                        return [`${fmt(Number(value) || 0)} MT`, c?.supplierName || String(name || "")];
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
                              {v > 0 ? fmt(v) : "—"}
                            </td>
                          );
                        })}
                        <td className="px-3 py-2 text-right font-mono font-bold text-blue-700 dark:text-blue-400">
                          {fmt(c.consumedTotalT)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {fmt(c.availableT)}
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
              <Link to="/steel/projects" className="text-primary font-semibold hover:underline">
                Steel Projects
              </Link>{" "}
              or configure{" "}
              <Link to="/steel/rules" className="text-primary font-semibold hover:underline">
                Allocation Rules
              </Link>{" "}
              to populate monthly consumption automatically.
            </div>
          )}
        </Card>

        {/* SECTION 3: EMBEDDED VOLUME ASSESSMENT (MONTHLY MT BY REGION) */}
        <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold flex items-center gap-2 text-foreground">
                <Layers className="h-4.5 w-4.5 text-primary" />
                Steel Volume Assessment — Monthly Demand by Region (MT)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {volumeAssessment.activeSnapshot?.planYear || 2027} ·{" "}
                {volumeAssessment.activeSnapshot?.msVersion || "MS"} · Calculated from MTF Plates (+5% scrap, excl.
                flanges) · Total selected: <strong>{fmt(vaSelectedTotalMt)} MT</strong>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={vaRegion}
                onChange={(e) => setVaRegion(e.target.value)}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
              >
                <option value="ALL">All 13 Steel Regions</option>
                {STEEL_VA_REGIONS.map((reg) => (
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
                      ? "bg-[#0D3A6B] text-white"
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
                      ? "bg-[#0D3A6B] text-white"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Not Awarded
                </button>
              </div>
              <Link to="/steel/volume-assessment">
                <Button variant="outline" size="sm" className="h-8 text-xs gap-1">
                  Full Matrix &amp; CRAs <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vaMonthlyChartData} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.3} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                <RechartsTooltip
                  formatter={(value: unknown) => [
                    `${fmt(Number(value) || 0)} MT`,
                    vaRegion === "ALL" ? "Total Steel Demand" : `${vaRegion} Demand`,
                  ]}
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid var(--border)",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="demandMt" fill="#0D3A6B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* BOTTOM SPLIT: REGIONAL DISTRIBUTION (REAL VA) + LIVE ALERTS CENTER */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[15px] font-bold flex items-center gap-2">
                <PieChart className="h-4.5 w-4.5 text-primary" />
                Regional Steel Demand Distribution ({vaMode === "all" ? "Full Year" : "Not Awarded"})
              </h3>
              <Badge variant="outline" className="font-mono text-xs">
                {fmt(vaComputed.grandTotalMt)} MT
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
                      `${fmt(Number(value) || 0)} MT`,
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
                  {fmt(vaComputed.grandTotalMt)}t
                </p>
              </div>
            </div>
          </Card>

          <Card className="p-5 border border-border/80 shadow-[var(--shadow-card)] rounded-2xl bg-card flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-bold flex items-center gap-2">
                <Activity className="h-4.5 w-4.5 text-warning" />
                Live Steel Operations Alerts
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
                  <p className="font-semibold text-foreground">All Steel contracts and allocations healthy</p>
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
