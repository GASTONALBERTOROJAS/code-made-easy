import { createFileRoute } from "@tanstack/react-router";
import { Fragment, useState, useMemo } from "react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  getFinancialProjectsData,
  type FinancialProjectDetail,
  type FinancialGlobalSummary,
  type SalesSqlProjectComparisonItem,
} from "@/functions/financial";
import { FileSpreadsheet, Search, ChevronDown, ChevronRight, Leaf } from "lucide-react";
import { CbamControlPanel } from "@/components/financial/cbam-control-panel";

export const Route = createFileRoute("/financial")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "consolidated",
    };
  },
  loader: async () => {
    try {
      const data = await getFinancialProjectsData();
      return data;
    } catch (e) {
      console.error("Error loading financial projects data:", e);
      return {
        projects: [] as FinancialProjectDetail[],
        summary: {
          annualTowersQty: 0,
          totalActualCommitted: 0,
          avgCostPerTower: 0,
          projectsCount: 0,
          awardedProjectsCount: 0,
          targetBudgetPool: null,
          netAnnualSavings: null,
          netSavingsPercentage: null,
          departmentalCommitted: { steel: 0, flanges: 0, internals: 0, conversion: 0, logistics: 0 },
        } as FinancialGlobalSummary,
        salesSqlComparisons: [] as SalesSqlProjectComparisonItem[],
      };
    }
  },
  component: FinancialPage,
  head: () => ({
    meta: [
      { title: "Cost Baseline Comparison — Nordex ERP" },
      { name: "description", content: "Component-level cost comparison across Gate 3, Gate 4, Sales Calculation and Actual Cost." },
    ],
  }),
});

type BreakdownLine = { label: string; amount: number | null };

type ComparisonRow = {
  label: string;
  isTotal?: boolean;
  g3: number | null;
  g3Breakdown: BreakdownLine[];
  g4: number | null;
  g4Breakdown: BreakdownLine[];
  sc: number | null;
  scBreakdown: BreakdownLine[];
  erp: number | null;
  erpBreakdown: BreakdownLine[];
};

function formatCostValue(
  v: number | null | undefined,
  wtgDiv: number,
  unitMode: "total" | "per_wtg"
): string {
  if (v === null || v === undefined) return "—";
  const scaled = unitMode === "per_wtg" ? Math.round(v / wtgDiv) : Math.round(v);
  return `€ ${scaled.toLocaleString()}`;
}

function buildComparisonRows(item: SalesSqlProjectComparisonItem): ComparisonRow[] {
  const sc = item.salesComparison;
  if (!sc) return [];
  const g3 = sc.gate3 ?? null;
  const g4 = sc.gate4 ?? null;
  const calc = sc.salesCalculation ?? null;

  return [
    {
      label: "Tower Shell",
      g3: g3 ? g3.towerShellTotal : null,
      g3Breakdown: g3
        ? [
            { label: "Base Shell", amount: g3.shellRaw > 0 ? g3.shellRaw : null },
            { label: "Adjustment", amount: g3.adjustmentsTotal !== 0 ? g3.adjustmentsTotal : null },
          ]
        : [],
      g4: g4 ? g4.towerShellTotal : null,
      g4Breakdown: g4
        ? [
            { label: "Base Shell", amount: g4.shellRaw > 0 ? g4.shellRaw : null },
            { label: "Adjustment", amount: g4.adjustmentsTotal !== 0 ? g4.adjustmentsTotal : null },
          ]
        : [],
      sc: calc && calc.towerShellTotal > 0 ? calc.towerShellTotal : null,
      scBreakdown: calc && calc.towerShellTotal > 0
        ? [
            { label: "Steel", amount: calc.steelTotal > 0 ? calc.steelTotal : null },
            { label: "Flanges", amount: calc.flangesTotal > 0 ? calc.flangesTotal : null },
            { label: "Conversion", amount: calc.conversionTotal > 0 ? calc.conversionTotal : null },
          ]
        : [],
      erp: sc.erpShellTotal > 0 ? sc.erpShellTotal : null,
      erpBreakdown: [
        { label: "Steel", amount: sc.erpSteelTotal > 0 ? sc.erpSteelTotal : null },
        { label: "Flanges", amount: sc.erpFlangesTotal > 0 ? sc.erpFlangesTotal : null },
        { label: "Conversion", amount: sc.erpConversionTotal > 0 ? sc.erpConversionTotal : null },
      ],
    },
    {
      label: "Tower Internals",
      g3: g3 ? g3.towerInternalsTotal : null,
      g3Breakdown: g3
        ? [
            { label: "Internals Base", amount: g3.internalsRaw > 0 ? g3.internalsRaw : null },
            { label: "Optionals", amount: g3.optionalsTotal !== 0 ? g3.optionalsTotal : null },
          ]
        : [],
      g4: g4 ? g4.towerInternalsTotal : null,
      g4Breakdown: g4
        ? [
            { label: "Internals Base", amount: g4.internalsRaw > 0 ? g4.internalsRaw : null },
            { label: "Optionals", amount: g4.optionalsTotal !== 0 ? g4.optionalsTotal : null },
          ]
        : [],
      sc: calc && calc.towerInternalsTotal > 0 ? calc.towerInternalsTotal : null,
      scBreakdown: calc && calc.towerInternalsTotal > 0
        ? [
            { label: "Internals Base", amount: calc.internalsBaseTotal > 0 ? calc.internalsBaseTotal : null },
            { label: "Damper", amount: calc.damperTotal > 0 ? calc.damperTotal : null },
            { label: "MV Cables", amount: calc.mvCablesTotal > 0 ? calc.mvCablesTotal : null },
            { label: "Bolts & Anchor", amount: calc.boltsAndAnchorTotal > 0 ? calc.boltsAndAnchorTotal : null },
            { label: "Optionals", amount: calc.optionalsTotal > 0 ? calc.optionalsTotal : null },
          ]
        : [],
      erp: sc.erpInternalsTotal > 0 ? sc.erpInternalsTotal : null,
      erpBreakdown: [
        { label: "Internals Base", amount: sc.erpInternalsBaseTotal > 0 ? sc.erpInternalsBaseTotal : null },
        { label: "Damper", amount: sc.erpDamperTotal > 0 ? sc.erpDamperTotal : null },
        { label: "MV Cables", amount: sc.erpMvCablesTotal > 0 ? sc.erpMvCablesTotal : null },
        { label: "Optionals", amount: sc.erpOptionalsTotal > 0 ? sc.erpOptionalsTotal : null },
      ],
    },
    {
      label: "Total Cost",
      isTotal: true,
      g3: g3 ? g3.comparableTotal : null,
      g3Breakdown: [],
      g4: g4 ? g4.comparableTotal : null,
      g4Breakdown: [],
      sc: calc && calc.comparableTotal > 0 ? calc.comparableTotal : null,
      scBreakdown: [],
      erp: sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null,
      erpBreakdown: [],
    },
  ];
}

function getProjectRowKey(item: SalesSqlProjectComparisonItem): string {
  return `${item.projectKey}::${item.projectName}`;
}

function renderDeltaBadge(
  actual: number | null,
  g3: number | null | undefined,
  g4: number | null | undefined,
  sc: number | null | undefined
) {
  if (actual === null || actual <= 0) return null;

  let baseline: number | null = null;
  let label = "";
  let tooltip = "";

  if (g3 !== null && g3 !== undefined && g3 > 0) {
    baseline = g3;
    label = "G3";
    tooltip = "ERP Cost vs Gate 3";
  } else if (g4 !== null && g4 !== undefined && g4 > 0) {
    baseline = g4;
    label = "G4";
    tooltip = "ERP Cost vs Gate 4 (G3 not available)";
  } else if (sc !== null && sc !== undefined && sc > 0) {
    baseline = sc;
    label = "SC";
    tooltip = "ERP Cost vs Sales Calculation (G3 and G4 not available)";
  }

  if (baseline === null || baseline <= 0) return null;

  const diff = actual - baseline;
  const pct = (diff / baseline) * 100;
  const sign = diff > 0 ? "+" : diff < 0 ? "-" : "";
  const formattedAmt = Math.round(Math.abs(diff)).toLocaleString("en-US");
  const isOver = diff > 0;

  return (
    <span
      className={`inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-semibold whitespace-nowrap ${
        isOver
          ? "bg-rose-500/10 text-rose-700 dark:text-rose-400"
          : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
      }`}
      title={`${tooltip}: ${sign}€ ${formattedAmt} (${sign}${Math.abs(pct).toFixed(1)}%)`}
    >
      {sign}€ {formattedAmt} ({sign}{Math.abs(pct).toFixed(1)}%) vs {label}
    </span>
  );
}

function renderSumCell(
  total: number | null,
  lines: BreakdownLine[],
  fmt: (v: number | null | undefined) => string,
  deltaBadge?: ReturnType<typeof renderDeltaBadge>
) {
  const hasTotal = total !== null;

  if (!hasTotal && lines.length === 0) {
    return (
      <div className="w-full text-center text-muted-foreground/40 font-normal">
        —
      </div>
    );
  }

  return (
    <div className="mx-auto w-[185px]">
      {lines.length > 0 && (
        <div className="space-y-0.5 text-[11px] font-normal text-muted-foreground pb-1.5 mb-1.5 border-b border-border/80">
          {lines.map((line) => {
            const formatted = fmt(line.amount);
            const isEmpty = formatted === "—";
            return (
              <div key={line.label} className="flex items-center justify-between gap-2">
                <span className="font-sans truncate">{line.label}</span>
                <span
                  className={`font-mono shrink-0 ${
                    isEmpty ? "text-muted-foreground/40" : "text-foreground/90 font-medium"
                  }`}
                >
                  {formatted}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="text-right">
        <div
          className={
            hasTotal
              ? "text-[13px] font-bold text-foreground"
              : "text-muted-foreground/40 font-normal"
          }
        >
          {fmt(total)}
        </div>
        {deltaBadge}
      </div>
    </div>
  );
}

function FinancialPage() {
  const loaderData = Route.useLoaderData();
  const searchParams = Route.useSearch();
  const navigate = Route.useNavigate();
  const activeTab: "consolidated" | "cbam" = searchParams.tab === "cbam" ? "cbam" : "consolidated";
  const salesSqlComparisons: SalesSqlProjectComparisonItem[] = loaderData?.salesSqlComparisons || [];
  const [salesSqlSearch, setSalesSqlSearch] = useState("");
  const [costFilter, setCostFilter] = useState<"all" | "awarded" | "projected" | "with_cost">("all");
  const [salesUnitMode, setSalesUnitMode] = useState<"total" | "per_wtg">("total");
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const awardedCount = useMemo(
    () => salesSqlComparisons.filter((p) => p.costStatus === "awarded").length,
    [salesSqlComparisons]
  );
  const projectedCount = useMemo(
    () => salesSqlComparisons.filter((p) => p.costStatus === "projected").length,
    [salesSqlComparisons]
  );
  const withCostCount = useMemo(
    () => salesSqlComparisons.filter((p) => p.costStatus !== "none").length,
    [salesSqlComparisons]
  );

  const filteredSalesList = useMemo(() => {
    const q = salesSqlSearch.trim().toLowerCase();
    return salesSqlComparisons.filter((item) => {
      if (costFilter === "awarded" && item.costStatus !== "awarded") return false;
      if (costFilter === "projected" && item.costStatus !== "projected") return false;
      if (costFilter === "with_cost" && item.costStatus === "none") return false;
      if (!q) return true;
      return (
        item.projectName.toLowerCase().includes(q) ||
        item.projectKey.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        (item.projectId || "").toLowerCase().includes(q)
      );
    });
  }, [salesSqlComparisons, salesSqlSearch, costFilter]);

  const toggleProjectRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allFilteredExpanded =
    filteredSalesList.length > 0 &&
    filteredSalesList.every((item) => expandedKeys.has(getProjectRowKey(item)));

  const toggleExpandAll = () => {
    if (allFilteredExpanded) {
      setExpandedKeys(new Set());
      return;
    }
    setExpandedKeys(new Set(filteredSalesList.map(getProjectRowKey)));
  };

  return (
    <PageShell title="" subtitle="">
      <div className="max-w-7xl mx-auto space-y-4 pb-10">
        {/* Financial Department Submodule Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border bg-muted/40 p-1 gap-1">
            <button
              type="button"
              onClick={() => void navigate({ search: { tab: "consolidated" } })}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === "consolidated"
                  ? "bg-card text-foreground shadow-sm border border-border/60"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-primary" />
              Cost Baseline Comparison (G3 / G4 / SC / Actual)
            </button>
            <button
              type="button"
              onClick={() => void navigate({ search: { tab: "cbam" } })}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === "cbam"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              CBAM Control (2026 &amp; 2027+ · 50% / 50%)
            </button>
          </div>
        </div>

        {activeTab === "cbam" ? (
          <CbamControlPanel />
        ) : (
        <Card className="border-border rounded-xl shadow-sm bg-card overflow-hidden">
          {/* Top Control Bar */}
          <div className="p-3 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 bg-muted/20">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                Cost Baseline Comparison (Gate 3 · Gate 4 · Sales Calculation · Actual Cost)
              </h3>
              <Badge variant="secondary" className="text-[10px] font-mono">
                {filteredSalesList.length} projects
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                <Input
                  value={salesSqlSearch}
                  onChange={(e) => setSalesSqlSearch(e.target.value)}
                  placeholder="Search project, country, ID..."
                  className="h-8 w-[205px] pl-8 text-xs bg-background"
                />
              </div>

              <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px] gap-0.5">
                <button
                  type="button"
                  onClick={() => setCostFilter("all")}
                  className={`px-2 py-1 rounded font-semibold transition-colors ${costFilter === "all" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                >
                  All ({salesSqlComparisons.length})
                </button>
                <button
                  type="button"
                  onClick={() => setCostFilter("awarded")}
                  className={`px-2 py-1 rounded font-semibold transition-colors flex items-center gap-1 ${costFilter === "awarded" ? "bg-emerald-600 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  title="Only projects with approved Awarding decision"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
                  Actual ({awardedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCostFilter("projected")}
                  className={`px-2 py-1 rounded font-semibold transition-colors flex items-center gap-1 ${costFilter === "projected" ? "bg-sky-600 text-white shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  title="Projects with preassigned module contracts"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-400 inline-block" />
                  Projected ({projectedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setCostFilter("with_cost")}
                  className={`px-2 py-1 rounded font-semibold transition-colors ${costFilter === "with_cost" ? "bg-primary text-primary-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  title="All projects that have either Actual or Projected cost"
                >
                  Any Cost ({withCostCount})
                </button>
              </div>

              <button
                type="button"
                onClick={toggleExpandAll}
                className="h-8 px-2.5 rounded-md border border-border bg-background text-[11px] font-semibold text-foreground hover:bg-muted/50 transition-colors"
              >
                {allFilteredExpanded ? "Collapse all" : "Expand all"}
              </button>

              <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("total")}
                  className={`px-2.5 py-1 rounded font-semibold ${salesUnitMode === "total" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  Total €
                </button>
                <button
                  type="button"
                  onClick={() => setSalesUnitMode("per_wtg")}
                  className={`px-2.5 py-1 rounded font-semibold ${salesUnitMode === "per_wtg" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                >
                  € / WTG
                </button>
              </div>
            </div>
          </div>

          {/* Master Accordion Table: All Projects */}
          <div className="overflow-x-auto">
            <Table className="tabular-nums table-fixed w-full">
              <TableHeader>
                <TableRow className="bg-primary hover:bg-primary border-b border-primary">
                  <TableHead className="text-left w-[28%] text-primary-foreground font-bold uppercase text-xs tracking-wider py-2.5 px-4">
                    Project
                  </TableHead>
                  <TableHead className="text-center w-[18%] text-primary-foreground font-bold uppercase text-xs tracking-wider py-2.5 px-3 border-l border-white/20">
                    Gate 3
                  </TableHead>
                  <TableHead className="text-center w-[18%] text-primary-foreground font-bold uppercase text-xs tracking-wider py-2.5 px-3 border-l border-white/20">
                    Gate 4
                  </TableHead>
                  <TableHead className="text-center w-[18%] text-primary-foreground font-bold uppercase text-xs tracking-wider py-2.5 px-3 border-l border-white/20">
                    Sales Calculation
                  </TableHead>
                  <TableHead className="text-center w-[18%] text-primary-foreground font-bold uppercase text-xs tracking-wider py-2.5 px-3 bg-primary/90 border-l border-white/20">
                    Actual / Projected Cost
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs font-mono">
                {filteredSalesList.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center font-sans text-muted-foreground">
                      No projects match "{salesSqlSearch}".
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredSalesList.map((item) => {
                    const rowKey = getProjectRowKey(item);
                    const isExpanded = expandedKeys.has(rowKey);
                    const wtgDiv = Math.max(1, item.wtgCount);
                    const fmt = (v: number | null | undefined) =>
                      formatCostValue(v, wtgDiv, salesUnitMode);
                    const sc = item.salesComparison;
                    const g3Total = sc?.gate3 ? sc.gate3.comparableTotal : null;
                    const g4Total = sc?.gate4 ? sc.gate4.comparableTotal : null;
                    const scCalcTotal = sc?.salesCalculation ? sc.salesCalculation.comparableTotal : null;
                    const erpTotal = sc && sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null;
                    const detailRows = isExpanded ? buildComparisonRows(item) : [];

                    return (
                      <Fragment key={rowKey}>
                        <TableRow
                          onClick={() => toggleProjectRow(rowKey)}
                          className={`cursor-pointer border-b border-border transition-colors ${
                            isExpanded
                              ? "bg-primary/5 hover:bg-primary/10 border-l-4 border-l-primary"
                              : "hover:bg-muted/25"
                          }`}
                        >
                          <TableCell className="font-sans py-2.5 px-4 align-middle">
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5 text-muted-foreground shrink-0">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5 text-primary" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="font-bold text-foreground truncate">
                                  {item.projectName}
                                </div>
                                <div className="text-[10.5px] text-muted-foreground truncate">
                                  <span className="font-mono">{item.projectKey}</span>
                                  {item.projectId ? ` · ID ${item.projectId}` : ""} · {item.country} ·{" "}
                                  {item.wtgCount} WTG
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell
                            className={`text-center py-2.5 px-3 align-middle font-bold border-l border-border ${
                              g3Total !== null ? "text-foreground" : "text-muted-foreground/40 font-normal"
                            }`}
                          >
                            {fmt(g3Total)}
                          </TableCell>
                          <TableCell
                            className={`text-center py-2.5 px-3 align-middle font-bold border-l border-border ${
                              g4Total !== null ? "text-foreground" : "text-muted-foreground/40 font-normal"
                            }`}
                          >
                            {fmt(g4Total)}
                          </TableCell>
                          <TableCell
                            className={`text-center py-2.5 px-3 align-middle font-bold border-l border-border ${
                              scCalcTotal !== null ? "text-foreground" : "text-muted-foreground/40 font-normal"
                            }`}
                          >
                            {fmt(scCalcTotal)}
                          </TableCell>
                          <TableCell className="text-center py-2.5 px-3 align-middle bg-slate-50/70 dark:bg-slate-900/30 border-l border-border">
                            <div
                              className={
                                erpTotal !== null
                                  ? item.costStatus === "awarded"
                                    ? "font-bold text-foreground text-[13px]"
                                    : "font-semibold text-sky-700 dark:text-sky-400 text-[13px]"
                                  : "text-muted-foreground/40 font-normal"
                              }
                            >
                              {fmt(erpTotal)}
                            </div>
                            {erpTotal !== null && (
                              <div className="flex items-center justify-center gap-1.5 mt-1 flex-wrap">
                                {item.costStatus === "awarded" ? (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-2xs"
                                    title="Final cost closed and approved by the Awarding committee"
                                  >
                                    ✓ ACTUAL
                                  </span>
                                ) : item.costStatus === "projected" ? (
                                  <span
                                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30 shadow-2xs"
                                    title="Projected cost based on preassigned contracts (Pending Awarding)"
                                  >
                                    ◌ PROJECTED
                                  </span>
                                ) : null}
                                {renderDeltaBadge(erpTotal, g3Total, g4Total, scCalcTotal)}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>

                        {isExpanded && (
                          <TableRow className="bg-muted/15 hover:bg-muted/15 border-b border-border border-l-4 border-l-primary">
                            <TableCell colSpan={5} className="p-2.5 space-y-2.5">
                              {/* Sourcing & Contract Allocation Ribbon (Option A) */}
                              <div className="rounded-lg border border-border bg-background/80 p-3 shadow-xs font-sans">
                                <div className="text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                                  <span>📦 Sourcing & Contract Allocation</span>
                                  {item.costStatus === "awarded" ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">· Awarded</span>
                                  ) : item.costStatus === "projected" ? (
                                    <span className="text-sky-600 dark:text-sky-400 font-semibold">· Preassigned</span>
                                  ) : null}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                  {/* Steel */}
                                  <div className="rounded-md border border-border/70 bg-muted/20 p-2">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Steel Plates</div>
                                    {item.sourcing?.steel ? (
                                      <div className="mt-0.5">
                                        <div className="text-xs font-semibold text-foreground truncate" title={item.sourcing.steel.provider}>
                                          {item.sourcing.steel.provider}
                                        </div>
                                        <div className="text-[10.5px] font-mono text-primary mt-0.5 truncate" title={item.sourcing.steel.contractName}>
                                          {item.sourcing.steel.contractName}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-muted-foreground/60 italic mt-0.5">Unassigned</div>
                                    )}
                                  </div>

                                  {/* Flanges */}
                                  <div className="rounded-md border border-border/70 bg-muted/20 p-2">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Flanges</div>
                                    {item.sourcing?.flanges ? (
                                      <div className="mt-0.5">
                                        <div className="text-xs font-semibold text-foreground truncate" title={item.sourcing.flanges.provider}>
                                          {item.sourcing.flanges.provider}
                                        </div>
                                        <div className="text-[10.5px] font-mono text-primary mt-0.5 truncate" title={item.sourcing.flanges.contractName}>
                                          {item.sourcing.flanges.contractName}
                                        </div>
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-muted-foreground/60 italic mt-0.5">Unassigned</div>
                                    )}
                                  </div>

                                  {/* Conversion (Tower Manufacturer) */}
                                  <div className="rounded-md border border-border/70 bg-muted/20 p-2">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Conversion (Tower Mfr)</div>
                                    {item.sourcing?.conversion ? (
                                      <div className="mt-0.5">
                                        <div className="text-xs font-semibold text-foreground truncate" title={item.sourcing.conversion.manufacturer}>
                                          {item.sourcing.conversion.manufacturer}
                                        </div>
                                        {item.sourcing.conversion.plantLocation && (
                                          <div className="text-[10.5px] text-muted-foreground mt-0.5 truncate" title={item.sourcing.conversion.plantLocation}>
                                            {item.sourcing.conversion.plantLocation}
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-muted-foreground/60 italic mt-0.5">Unassigned</div>
                                    )}
                                  </div>

                                  {/* Internals */}
                                  <div className="rounded-md border border-border/70 bg-muted/20 p-2">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Internals</div>
                                    {item.sourcing?.internals && item.sourcing.internals.length > 0 ? (
                                      <div className="mt-0.5 space-y-0.5 max-h-[54px] overflow-y-auto pr-1">
                                        {item.sourcing.internals.map((intItem, idx) => (
                                          <div key={idx} className="text-[11px] flex items-center justify-between gap-1.5 leading-tight">
                                            <span className="text-muted-foreground truncate" title={intItem.component}>
                                              {intItem.component}:
                                            </span>
                                            <span className="font-semibold text-foreground shrink-0 truncate max-w-[110px]" title={intItem.provider}>
                                              {intItem.provider}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-muted-foreground/60 italic mt-0.5">Unassigned</div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="rounded-lg border border-border bg-background overflow-hidden shadow-xs">
                                <Table className="tabular-nums table-fixed w-full">
                                  <TableHeader>
                                    <TableRow className="bg-muted/50 hover:bg-muted/50 border-b border-border">
                                      <TableHead className="text-center w-[28%] text-foreground/80 font-bold uppercase text-[11.5px] tracking-wider py-2 px-3">
                                        Component
                                      </TableHead>
                                      <TableHead className="text-center w-[18%] text-foreground/80 font-bold uppercase text-[11.5px] tracking-wider py-2 px-3 border-l border-border">
                                        Gate 3
                                      </TableHead>
                                      <TableHead className="text-center w-[18%] text-foreground/80 font-bold uppercase text-[11.5px] tracking-wider py-2 px-3 border-l border-border">
                                        Gate 4
                                      </TableHead>
                                      <TableHead className="text-center w-[18%] text-foreground/80 font-bold uppercase text-[11.5px] tracking-wider py-2 px-3 border-l border-border">
                                        Sales Calculation
                                      </TableHead>
                                      <TableHead className="text-center w-[18%] text-foreground/80 font-bold uppercase text-[11.5px] tracking-wider py-2 px-3 border-l border-border">
                                        {item.costStatus === "awarded" ? "Actual Cost (Awarded)" : "Projected Cost (Preassigned)"}
                                      </TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody className="text-xs font-mono">
                                    {detailRows.map((r) => (
                                      <TableRow
                                        key={r.label}
                                        className={
                                          r.isTotal
                                            ? "bg-primary/10 hover:bg-primary/10 border-t-2 border-primary/40 font-extrabold text-[13.5px]"
                                            : "hover:bg-muted/15 border-b border-border/60"
                                        }
                                      >
                                        <TableCell className="text-left font-sans py-2.5 px-4 align-middle font-semibold text-foreground">
                                          {r.label}
                                        </TableCell>
                                        <TableCell className="py-2.5 px-3 align-middle border-l border-border">
                                          {renderSumCell(r.g3, r.g3Breakdown, fmt)}
                                        </TableCell>
                                        <TableCell className="py-2.5 px-3 align-middle border-l border-border">
                                          {renderSumCell(r.g4, r.g4Breakdown, fmt)}
                                        </TableCell>
                                        <TableCell className="py-2.5 px-3 align-middle border-l border-border">
                                          {renderSumCell(r.sc, r.scBreakdown, fmt)}
                                        </TableCell>
                                        <TableCell className="py-2.5 px-3 align-middle bg-slate-50/60 dark:bg-slate-900/20 border-l border-border">
                                          {renderSumCell(
                                            r.erp,
                                            r.erpBreakdown,
                                            fmt,
                                            <div className="flex items-center justify-end gap-1.5 mt-1 flex-wrap">
                                              {r.isTotal && r.erp !== null && (
                                                item.costStatus === "awarded" ? (
                                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                                                    ✓ ACTUAL
                                                  </span>
                                                ) : item.costStatus === "projected" ? (
                                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30">
                                                    ◌ PROJECTED
                                                  </span>
                                                ) : null
                                              )}
                                              {renderDeltaBadge(r.erp, r.g3, r.g4, r.sc)}
                                            </div>
                                          )}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </Card>
        )}
      </div>
    </PageShell>
  );
}
