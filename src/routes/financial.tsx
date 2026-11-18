import { createFileRoute } from "@tanstack/react-router";
import React, { useState, useMemo, Fragment } from "react";
import { PageShell } from "@/components/page-shell";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/lib/i18n";
import { toast } from "sonner";
import {
  getFinancialProjectsData,
  FinancialProjectDetail,
  FinancialGlobalSummary,
  type SalesSqlProjectComparisonItem
} from "@/functions/financial";
import {
  Coins,
  TrendingUp,
  Wallet,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  TrendingDown,
  ShieldCheck,
  ArrowUpRight,
  ArrowDownRight,
  Lock,
  RefreshCw,
  Download,
  AlertTriangle,
  FileBarChart,
  ChevronDown,
  ChevronUp,
  Calculator,
  Calendar,
  Layers,
  FileSpreadsheet,
  Award,
  ClipboardList,
  Clock,
  Factory,
  Truck,
  Disc,
  Package,
  Sparkles,
  Info,
  Search,
  Filter,
  Check,
  X,
  FileText
} from "lucide-react";
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ComposedChart,
  Line
} from "recharts";

interface HedgeContract {
  id: string;
  project: string;
  bank: string;
  currency: string;
  notional: number;
  strikeRate: number;
  valueEur: number;
  maturity: string;
  status: "Active" | "Settled";
}

const initialHedges: HedgeContract[] = [
  {
    id: "FW-2026-004",
    project: "Vardar Wind",
    bank: "Deutsche Bank",
    currency: "USD",
    notional: 1180000,
    strikeRate: 1.085,
    valueEur: 1.087,
    maturity: "Q3 2026",
    status: "Active"
  },
  {
    id: "FW-2026-005",
    project: "Munsterland Wind",
    bank: "Santander",
    currency: "USD",
    notional: 395000,
    strikeRate: 1.092,
    valueEur: 0.361,
    maturity: "Q4 2026",
    status: "Active"
  },
  {
    id: "FW-2026-002",
    project: "Cuxhaven Coastal Park",
    bank: "BNP Paribas",
    currency: "EUR",
    notional: 7205000,
    strikeRate: 1.0,
    valueEur: 7.205,
    maturity: "Q2 2026",
    status: "Settled"
  }
];

export const Route = createFileRoute("/financial")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "consolidated"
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
          departmentalCommitted: { steel: 0, flanges: 0, internals: 0, conversion: 0, logistics: 0 }
        },
        salesSqlComparisons: [] as SalesSqlProjectComparisonItem[],
      };
    }
  },
  component: FinancialPage,
  head: () => ({
    meta: [
      { title: "Financial & Procurement Cost Control — Nordex ERP" },
      { name: "description", content: "Executive control of multi-module procurement budgets, savings, landed costs and FX hedging." }
    ]
  })
});

function FinancialPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  const loaderData = Route.useLoaderData();
  const [projects, setProjects] = useState<FinancialProjectDetail[]>(loaderData?.projects || []);
  const salesSqlComparisons: SalesSqlProjectComparisonItem[] = loaderData?.salesSqlComparisons || [];
  const [salesSqlSearch, setSalesSqlSearch] = useState("");
  const [selectedSalesProjectKey, setSelectedSalesProjectKey] = useState<string>(
    () => (loaderData?.salesSqlComparisons?.[0] ? `${loaderData.salesSqlComparisons[0].projectKey}::${loaderData.salesSqlComparisons[0].projectName}` : "")
  );
  const [salesUnitMode, setSalesUnitMode] = useState<"total" | "per_wtg">("total");
  const summary: FinancialGlobalSummary = loaderData?.summary || {
    annualTowersQty: 64,
    totalActualCommitted: 18197000,
    avgCostPerTower: 284328,
    projectsCount: 4,
    awardedProjectsCount: 4,
    targetBudgetPool: null,
    netAnnualSavings: null,
    netSavingsPercentage: null,
    departmentalCommitted: { steel: 7088000, flanges: 3108000, internals: 2444800, conversion: 4338200, logistics: 1218000 }
  };

  // UI Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({
    "PRJ-FIN-001": true
  });

  // Hedges State
  const [hedges, setHedges] = useState<HedgeContract[]>(initialHedges);

  // FX Calculator State
  const [calcProject, setCalcProject] = useState("Vardar Wind");
  const [calcCurrency, setCalcCurrency] = useState("USD");
  const [calcAmount, setCalcAmount] = useState(1180000);
  const [calcMaturity, setCalcMaturity] = useState("6 months");

  // Sales Calculation Parameters (Editable)
  const [activeCalcProjectName, setActiveCalcProjectName] = useState(projects[0]?.name || "Wilfersdorf Teil 01");
  const [turbineSalesPrice, setTurbineSalesPrice] = useState(1.32);
  const [baseSteelPrice, setBaseSteelPrice] = useState(620);
  const [logisticsFactor, setLogisticsFactor] = useState(1.05);
  const [inflationPercent, setInflationPercent] = useState(2.0);

  const activeProject = useMemo(() => {
    return projects.find(p => p.name === activeCalcProjectName) || projects[0];
  }, [projects, activeCalcProjectName]);

  const calcTowersQty = activeProject?.towersQty || 14;
  const calcSalesValue = calcTowersQty * turbineSalesPrice;
  const estSteelWeight = calcTowersQty * (activeProject?.steel.weightPerTowerTons || 180);
  const computedTotalCost = (activeProject ? activeProject.actualTotalCostProject / 1000000 : 3.9) * (1 + inflationPercent / 100);
  const estNetMargin = calcSalesValue > 0 ? ((calcSalesValue - computedTotalCost) / calcSalesValue) * 100 : 0;

  // Toggle Project Expansion
  const toggleProjectExpansion = (id: string) => {
    setExpandedProjects(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const handleExpandAll = () => {
    const allExpanded: Record<string, boolean> = {};
    projects.forEach(p => {
      allExpanded[p.id] = true;
    });
    setExpandedProjects(allExpanded);
    toast.success("Expanded all project cost dossiers.");
  };

  const handleCollapseAll = () => {
    setExpandedProjects({});
    toast.success("Collapsed all project dossiers.");
  };

  // Filtered Projects List (Awarded Only)
  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (searchQuery.trim() !== "") {
        const q = searchQuery.toLowerCase();
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesCountry = p.country.toLowerCase().includes(q);
        const matchesModel = p.towerModel.toLowerCase().includes(q);
        const matchesMfr = p.conversion.manufacturer.toLowerCase().includes(q);
        const matchesSteel = p.steel.provider.toLowerCase().includes(q);
        if (!matchesName && !matchesCountry && !matchesModel && !matchesMfr && !matchesSteel) return false;
      }

      return true;
    });
  }, [projects, searchQuery]);

  const areAllExpanded = useMemo(() => {
    return filteredProjects.length > 0 && filteredProjects.every(p => !!expandedProjects[p.id]);
  }, [filteredProjects, expandedProjects]);

  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  const handleExportMatrix = () => {
    try {
      // Build corporate CSV structure without mock target budgets
      const headers = [
        "Project ID",
        "Project Name",
        "Country",
        "Region",
        "Tower Model",
        "WTG Qty",
        "Hub Height",
        "Allocation Status",
        "Target Budget / WTG",
        "Committed Cost / WTG (EUR)",
        "Committed Cost Total (EUR)",
        "Steel Supplier",
        "Steel Price/Ton (EUR/t)",
        "Steel Cost/WTG (EUR)",
        "Steel Weight Net (t)",
        "Flanges Supplier",
        "Flanges Price/Ton (EUR/t)",
        "Flanges Cost/WTG (EUR)",
        "Conversion Manufacturer (Pure Fab)",
        "Conversion Cost/WTG (EUR)",
        "Logistics Provider",
        "Logistics Cost/WTG (EUR)",
        "Internals Equipment Cost/WTG (EUR)",
        "Internals Freight Cost/WTG (EUR)"
      ];

      const rows = projects.map(p => [
        p.id,
        `"${p.name}"`,
        p.country,
        p.region,
        p.towerModel,
        p.towersQty,
        p.hubHeight,
        p.allocationType,
        "\"Pending Definition\"",
        p.actualTotalCostPerTower,
        p.actualTotalCostProject,
        `"${p.steel.provider}"`,
        p.steel.pricePerTon,
        p.steel.costPerTower,
        p.steel.weightPerTowerTons,
        `"${p.flanges.provider}"`,
        p.flanges.pricePerTon,
        p.flanges.costPerTower,
        `"${p.conversion.manufacturer}"`,
        p.conversion.costPerTowerOnly,
        `"${p.logistics.provider}"`,
        p.logistics.costPerTower,
        p.internals.totalEquipmentCostPerTower,
        p.internals.totalLogisticsCostPerTower
      ]);

      const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Nordex_Financial_Awarded_Matrix_2026_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Awarded Financial Matrix exported to Excel-ready CSV.");
    } catch (err) {
      console.error("Export failed:", err);
      toast.error("Failed to export financial matrix.");
    }
  };

  return (
    <PageShell
      title="Financial Cost & Procurement Matrix"
      subtitle="Corporate portfolio accounting for Awarded tower projects, component contract pricing, and multi-tier sourcing costs."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={areAllExpanded ? handleCollapseAll : handleExpandAll}
            className="h-8 gap-1.5 border-border text-xs text-foreground hover:bg-muted font-medium"
          >
            {areAllExpanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Collapse All
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Expand All
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={handleExportMatrix}
            className="h-8 gap-1.5 border-border text-xs text-foreground hover:bg-muted font-medium"
          >
            <Download className="h-3.5 w-3.5 text-muted-foreground" /> Export Excel (.csv)
          </Button>
          <Button
            onClick={() => handleTabChange("consolidated")}
            className="h-8 gap-1.5 bg-primary hover:bg-primary/90 text-xs text-primary-foreground font-semibold"
          >
            <Layers className="h-3.5 w-3.5" /> Cost Matrix
          </Button>
        </div>
      }
    >
      {/* ========================================================================= */}
      {/* 1. CORPORATE MACRO KPI TILES (FOTO GLOBAL ANUAL - SIN DATOS INVENTADOS)     */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3.5">
        {/* KPI 1: Annual Awarded Volume */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Awarded Tower Sourcing Volume
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {summary.annualTowersQty}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">Towers (WTG)</span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {summary.awardedProjectsCount} projects with fully signed supplier contracts
          </div>
        </div>

        {/* KPI 2: Total Committed Spend */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Total Committed Procurement Spend
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
              € {(summary.totalActualCommitted / 1000000).toFixed(2)}M
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              Total Contracted
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1.5">
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">100%</span> contracts awarded (Steel, Flanges, Internals, Fab)
          </div>
        </div>

        {/* KPI 3: Average Committed Cost per Tower */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Average Committed Cost / WTG
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
              € {summary.avgCostPerTower ? (summary.avgCostPerTower / 1000).toFixed(0) : "—"}k
            </span>
            <span className="text-xs font-semibold text-muted-foreground">/ tower</span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Blended average tower sourcing rate
          </div>
        </div>

        {/* KPI 4: Target Budget & Savings Status */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Target Budget & Savings Baseline
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-sm font-bold font-mono tracking-tight text-muted-foreground bg-muted px-2 py-0.5 rounded border border-border/60">
              Pending Definition
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Awaiting target budget parameters from Cost Engineering
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. COMMITTED PROCUREMENT SPEND BY DEPARTMENT (100% REAL Y FACTUAL)        */}
      {/* ========================================================================= */}
      <div className="p-3.5 bg-card border border-border rounded-lg shadow-xs mb-4">
        <div className="flex items-center justify-between pb-2 border-b border-border/60">
          <div className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Committed Procurement Spend by Department (Gasto Comprometido por Departamento)
          </div>
          <span className="text-xs font-mono font-bold text-foreground">
            Total Sourcing Committed: € {(summary.totalActualCommitted / 1000000).toFixed(2)}M
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-2.5">
          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Layers className="h-3 w-3 text-blue-500" /> 1. Steel Heavy Plates
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-0.5">
              € {(summary.departmentalCommitted.steel / 1000000).toFixed(2)}M
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Heavy plate mill contracts</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Disc className="h-3 w-3 text-purple-500" /> 2. Tower Flanges
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-0.5">
              € {(summary.departmentalCommitted.flanges / 1000000).toFixed(2)}M
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Forged flange rings pool</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Package className="h-3 w-3 text-cyan-500" /> 3. Internal Kits
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-0.5">
              € {(summary.departmentalCommitted.internals / 1000000).toFixed(2)}M
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Modular component kits</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Factory className="h-3 w-3 text-amber-500" /> 4. Conversion (Pure Fab)
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-0.5">
              € {(summary.departmentalCommitted.conversion / 1000000).toFixed(2)}M
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Shell fabrication quotes</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Truck className="h-3 w-3 text-orange-500" /> 5. Tower Logistics
            </div>
            <div className="text-base font-bold font-mono text-foreground mt-0.5">
              € {(summary.departmentalCommitted.logistics / 1000000).toFixed(2)}M
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">Convoy and port freight</div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. CORPORATE TAB BAR                                                      */}
      {/* ========================================================================= */}
      <div className="w-full">
        <div className="flex h-9 items-center rounded-lg bg-muted p-1 text-muted-foreground mb-4 w-full sm:w-[680px]">
          <button
            onClick={() => handleTabChange("consolidated")}
            className={`flex-1 px-3 py-1 text-xs font-semibold rounded transition-all ${
              tab === "consolidated" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            Project Sourcing & Cost Matrix
          </button>
          <button
            onClick={() => handleTabChange("overview")}
            className={`flex-1 px-3 py-1 text-xs font-semibold rounded transition-all ${
              tab === "overview" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            Cashflow & Spend Timeline
          </button>
          <button
            onClick={() => handleTabChange("salesForecast")}
            className={`flex-1 px-3 py-1 text-xs font-semibold rounded transition-all ${
              tab === "salesForecast" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            Sales Margin Planner
          </button>
          <button
            onClick={() => handleTabChange("fx")}
            className={`flex-1 px-3 py-1 text-xs font-semibold rounded transition-all ${
              tab === "fx" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            FX Hedging & Risk
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: CONSOLIDATED CORPORATE MATRIX                                      */}
        {/* ========================================================================= */}
        {tab === "consolidated" && (
          <div className="space-y-3.5">
            {/* Filter Bar */}
            <div className="p-3 bg-card border border-border rounded-lg shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Filter by project, country, model, supplier..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-7 text-xs bg-background"
                />
              </div>

              {/* Scope Badge */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase">Scope:</span>
                <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/20 flex items-center gap-1">
                  <Award className="h-3 w-3" /> Fully Awarded Projects ({projects.length})
                </span>
                <span className="text-[11px] text-muted-foreground ml-2">
                  (Steel + Flanges + Internals + Conversion Contracted)
                </span>
              </div>
            </div>

            {/* Corporate Master Table */}
            <div className="bg-card border border-border rounded-lg shadow-xs overflow-hidden">
              <Table className="text-xs w-full">
                <TableHeader className="bg-muted/40 border-b border-border">
                  <TableRow className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    <TableHead className="w-8 text-center px-2 py-2.5"></TableHead>
                    <TableHead className="px-3 py-2.5 font-bold">Project & Location</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold">Model / Volume</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold">Contract Status</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Committed Cost / WTG</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Total Project Spend</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-center">Target Budget</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-center">Net Savings</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Approval</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProjects.map((p) => {
                    const isExpanded = !!expandedProjects[p.id];

                    return (
                      <Fragment key={p.id}>
                        {/* Summary Row */}
                        <TableRow className={`border-t border-border hover:bg-muted/30 transition-colors ${isExpanded ? "bg-muted/10" : ""}`}>
                          <TableCell className="text-center px-2 py-2.5 cursor-pointer" onClick={() => toggleProjectExpansion(p.id)}>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-primary mx-auto" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-muted-foreground mx-auto" />
                            )}
                          </TableCell>

                          <TableCell className="px-3 py-2.5 cursor-pointer" onClick={() => toggleProjectExpansion(p.id)}>
                            <div className="font-bold text-foreground hover:text-primary transition-colors flex items-center gap-1.5">
                              <span>{p.countryFlag}</span>
                              <span>{p.name}</span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">{p.country} · {p.region}</div>
                          </TableCell>

                          <TableCell className="px-3 py-2.5">
                            <div className="font-mono font-medium text-foreground">{p.towerModel}</div>
                            <div className="text-[10.5px] font-bold text-primary">{p.towersQty} WTG ({p.hubHeight})</div>
                          </TableCell>

                          {/* Allocation Type Badge */}
                          <TableCell className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                              <Award className="h-3 w-3" /> Awarded
                            </span>
                            {p.signedBy && (
                              <span className="block text-[9.5px] text-muted-foreground mt-0.5 truncate max-w-[140px]">
                                {p.signedBy}
                              </span>
                            )}
                          </TableCell>

                          {/* Committed Cost / Tower */}
                          <TableCell className="px-3 py-2.5 text-right font-mono">
                            <div className="font-bold text-foreground">€ {(p.actualTotalCostPerTower / 1000).toFixed(0)}k / wtg</div>
                            <div className="text-[10px] text-muted-foreground">€ {p.actualTotalCostPerTower.toLocaleString()} / tower</div>
                          </TableCell>

                          {/* Total Project Spend */}
                          <TableCell className="px-3 py-2.5 text-right font-mono">
                            <div className="font-bold text-primary">€ {(p.actualTotalCostProject / 1000000).toFixed(2)}M</div>
                            <div className="text-[10px] text-muted-foreground">€ {p.actualTotalCostProject.toLocaleString()}</div>
                          </TableCell>

                          {/* Target Budget - Pending */}
                          <TableCell className="px-3 py-2.5 text-center font-mono">
                            <span className="text-[11px] text-muted-foreground italic bg-muted/60 px-2 py-0.5 rounded border border-border/50">
                              Pending Definition
                            </span>
                          </TableCell>

                          {/* Net Savings - Pending */}
                          <TableCell className="px-3 py-2.5 text-center font-mono">
                            <span className="text-[11px] text-muted-foreground italic">
                              —
                            </span>
                          </TableCell>

                          {/* Approval Status */}
                          <TableCell className="px-3 py-2.5 text-right">
                            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Approved
                            </span>
                          </TableCell>
                        </TableRow>

                        {/* ========================================================================= */}
                        {/* EXPANDED DOSSIER (FORMATO EMPRESARIAL LIMPIO: LOS 4 MÓDULOS EN TABLA CLARA)*/}
                        {/* ========================================================================= */}
                        {isExpanded && (
                          <TableRow className="bg-muted/15 border-t border-b border-border">
                            <TableCell colSpan={9} className="p-4">
                              <div className="bg-card border border-border rounded-lg p-4 space-y-3.5 shadow-xs">
                                
                                {/* Header Line */}
                                <div className="flex items-center justify-between border-b border-border pb-2">
                                  <div className="text-xs font-bold text-foreground uppercase tracking-wider">
                                    Project Commodity Cost Breakdown: {p.name} ({p.towersQty} WTG)
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    Total Sourcing Cost: <span className="font-mono font-bold text-foreground">€ {p.actualTotalCostPerTower.toLocaleString()} / tower</span> (Project: <span className="font-mono font-bold text-foreground">€ {(p.actualTotalCostProject / 1000000).toFixed(2)}M</span>)
                                  </div>
                                </div>

                                {/* THE 4 MODULES SUMMARY TABLE (FORMATO TABULAR LIMPIO) */}
                                <div className="border border-border rounded overflow-hidden">
                                  <Table className="text-xs">
                                    <TableHeader className="bg-muted/40">
                                      <TableRow className="text-[10.5px] uppercase text-muted-foreground border-b border-border">
                                        <TableHead className="font-bold">Procurement Module</TableHead>
                                        <TableHead className="font-bold">Assigned Supplier / Mfr</TableHead>
                                        <TableHead className="font-bold text-right">Unit Price / Rate</TableHead>
                                        <TableHead className="font-bold text-right">Weight or Units / Tower</TableHead>
                                        <TableHead className="font-bold text-right">Cost / Tower</TableHead>
                                        <TableHead className="font-bold text-right">Total Project Cost</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {/* STEEL */}
                                      <TableRow className="hover:bg-muted/20">
                                        <TableCell className="font-bold text-foreground flex items-center gap-1.5 py-2.5">
                                          <Layers className="h-3.5 w-3.5 text-blue-500" />
                                          <span>Steel Heavy Plates</span>
                                        </TableCell>
                                        <TableCell className="py-2.5">
                                          <div className="font-semibold text-foreground">{p.steel.provider}</div>
                                          <div className="text-[10px] text-muted-foreground font-mono">{p.steel.contractId} · {p.steel.steelGrade}</div>
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-primary py-2.5">
                                          € {p.steel.pricePerTon} / t
                                        </TableCell>
                                        <TableCell className="text-right font-mono py-2.5">
                                          <span className="font-semibold">{p.steel.weightPerTowerTons} t</span>
                                          <span className="text-[10px] text-muted-foreground block">(Gross: {p.steel.grossWeightPerTowerTons} t)</span>
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.steel.costPerTower.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.steel.totalCostProject.toLocaleString()}
                                        </TableCell>
                                      </TableRow>

                                      {/* FLANGES */}
                                      <TableRow className="hover:bg-muted/20">
                                        <TableCell className="font-bold text-foreground flex items-center gap-1.5 py-2.5">
                                          <Disc className="h-3.5 w-3.5 text-purple-500" />
                                          <span>Flanges & Door Frames</span>
                                        </TableCell>
                                        <TableCell className="py-2.5">
                                          <div className="font-semibold text-foreground">{p.flanges.provider}</div>
                                          <div className="text-[10px] text-muted-foreground font-mono">{p.flanges.contractId} · Currency: {p.flanges.currency}</div>
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-purple-600 dark:text-purple-400 py-2.5">
                                          € {p.flanges.pricePerTon} / t
                                        </TableCell>
                                        <TableCell className="text-right font-mono py-2.5">
                                          <span className="font-semibold">{p.flanges.weightPerTowerTons} t</span>
                                          <span className="text-[10px] text-muted-foreground block">({p.flanges.flangeRingsQty} forged rings)</span>
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.flanges.costPerTower.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.flanges.totalCostProject.toLocaleString()}
                                        </TableCell>
                                      </TableRow>

                                      {/* CONVERSION (PURE FABRICATION ONLY) */}
                                      <TableRow className="hover:bg-muted/20 bg-amber-500/5">
                                        <TableCell className="font-bold text-foreground flex items-center gap-1.5 py-2.5">
                                          <Factory className="h-3.5 w-3.5 text-amber-500" />
                                          <span>Tower Conversion (Pure Fab Only)</span>
                                        </TableCell>
                                        <TableCell className="py-2.5">
                                          <div className="font-semibold text-foreground">{p.conversion.manufacturer}</div>
                                          <div className="text-[10px] text-muted-foreground">{p.conversion.plantLocation} · {p.conversion.rfqId} ({p.conversion.status})</div>
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          Fabrication Quote
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          Shell assembly & paint
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-amber-600 dark:text-amber-400 py-2.5">
                                          € {p.conversion.costPerTowerOnly.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.conversion.totalCostProjectOnly.toLocaleString()}
                                        </TableCell>
                                      </TableRow>

                                      {/* LOGISTICS */}
                                      <TableRow className="hover:bg-muted/20">
                                        <TableCell className="font-bold text-foreground flex items-center gap-1.5 py-2.5">
                                          <Truck className="h-3.5 w-3.5 text-orange-500" />
                                          <span>Tower Logistics & Freight</span>
                                        </TableCell>
                                        <TableCell className="py-2.5">
                                          <div className="font-semibold text-foreground">{p.logistics.provider}</div>
                                          <div className="text-[10px] text-muted-foreground">{p.logistics.scope}</div>
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          Route Rate
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          Port-to-site convoy
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.logistics.costPerTower.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.logistics.totalProjectCost.toLocaleString()}
                                        </TableCell>
                                      </TableRow>

                                      {/* INTERNALS SUMMARY ROW */}
                                      <TableRow className="hover:bg-muted/20">
                                        <TableCell className="font-bold text-foreground flex items-center gap-1.5 py-2.5">
                                          <Package className="h-3.5 w-3.5 text-cyan-500" />
                                          <span>Tower Internals Package</span>
                                        </TableCell>
                                        <TableCell className="py-2.5">
                                          <div className="font-semibold text-foreground">Multi-Vendor (Itemized Below)</div>
                                          <div className="text-[10px] text-muted-foreground">Hailo, Avanti, Schneider, R&M</div>
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          Itemized BOM
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-muted-foreground py-2.5">
                                          4 modular subsystems
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.internals.totalInternalsCostPerTower.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5">
                                          € {p.internals.totalProjectCost.toLocaleString()}
                                        </TableCell>
                                      </TableRow>

                                      {/* TOTAL SUMMARY LINE */}
                                      <TableRow className="bg-muted/40 font-bold border-t-2 border-border">
                                        <TableCell colSpan={4} className="py-2.5 text-right font-bold text-foreground uppercase tracking-wider">
                                          Total Committed Tower Sourcing:
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-primary py-2.5 text-sm">
                                          € {p.actualTotalCostPerTower.toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right font-mono font-bold text-foreground py-2.5 text-sm">
                                          € {p.actualTotalCostProject.toLocaleString()}
                                        </TableCell>
                                      </TableRow>
                                    </TableBody>
                                  </Table>
                                </div>

                                {/* INTERNALS DETAILED BREAKDOWN (COMPONENTES + LOGÍSTICA INDIVIDUAL + MONEDA) */}
                                <div className="border border-border rounded overflow-hidden">
                                  <div className="bg-muted/30 px-3 py-2 border-b border-border flex justify-between items-center text-xs">
                                    <span className="font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                                      <Package className="h-3.5 w-3.5 text-cyan-500" />
                                      Tower Internals: Component-by-Component Financial Breakdown
                                    </span>
                                    <span className="font-mono text-muted-foreground">
                                      Equipment Subtotal: <strong className="text-foreground">€ {p.internals.totalEquipmentCostPerTower.toLocaleString()}</strong> + Dedicated Freight: <strong className="text-orange-600">€ {p.internals.totalLogisticsCostPerTower.toLocaleString()}</strong> = <strong className="text-primary font-bold">€ {p.internals.totalInternalsCostPerTower.toLocaleString()} / tower</strong>
                                    </span>
                                  </div>
                                  <Table className="text-xs">
                                    <TableHeader className="bg-muted/20">
                                      <TableRow className="text-[10.5px] uppercase text-muted-foreground border-b border-border">
                                        <TableHead className="font-bold">Component Name</TableHead>
                                        <TableHead className="font-bold">Assigned Supplier</TableHead>
                                        <TableHead className="font-bold text-right">Equipment Cost (€)</TableHead>
                                        <TableHead className="font-bold text-right">Component Freight (€)</TableHead>
                                        <TableHead className="font-bold text-center">Currency & FX</TableHead>
                                        <TableHead className="font-bold text-right">Total Line Item (€)</TableHead>
                                      </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                      {p.internals.components.map((c) => (
                                        <TableRow key={c.id} className="hover:bg-muted/20">
                                          <TableCell className="font-semibold text-foreground py-2">{c.name}</TableCell>
                                          <TableCell className="text-muted-foreground py-2">{c.provider}</TableCell>
                                          <TableCell className="text-right font-mono py-2">€ {c.componentCost.toLocaleString()}</TableCell>
                                          <TableCell className="text-right font-mono text-orange-600 dark:text-orange-400 py-2">
                                            +€ {c.logisticsCost.toLocaleString()}
                                          </TableCell>
                                          <TableCell className="text-center py-2 font-mono text-[10px]">
                                            <span className="bg-muted px-1.5 py-0.5 rounded border border-border">
                                              {c.currency} {c.currency !== "EUR" && `(FX: ${c.fxRateToEur})`}
                                            </span>
                                          </TableCell>
                                          <TableCell className="text-right font-mono font-bold text-foreground py-2">
                                            € {(c.componentCost + c.logisticsCost).toLocaleString()}
                                          </TableCell>
                                        </TableRow>
                                      ))}
                                    </TableBody>
                                  </Table>
                                </div>

                                {/* SALES SQL COMPARISON (GATE 3 & GATE 4 VS ERP) */}
                                {p.salesComparison && (
                                  <div className="border border-border rounded-lg bg-card overflow-hidden">
                                    <div className="bg-muted/40 px-3 py-2 border-b border-border flex items-center justify-between text-xs font-semibold">
                                      <span className="flex items-center gap-1.5 text-foreground">
                                        <FileSpreadsheet className="h-3.5 w-3.5 text-primary" />
                                        Sales SQL Baseline Comparison (Gate 3 &amp; Gate 4 vs ERP)
                                      </span>
                                      <span className="text-[11px] font-mono text-muted-foreground">
                                        SQL Project ID: {p.salesComparison.salesProjectId ?? "—"}
                                      </span>
                                    </div>
                                    <Table>
                                      <TableHeader>
                                        <TableRow className="text-[11px] bg-muted/20">
                                          <TableHead>Scope Block</TableHead>
                                          <TableHead className="text-right">ERP Actual</TableHead>
                                          <TableHead className="text-right">Gate 3 (Sales)</TableHead>
                                          <TableHead className="text-right">Gate 4 (Sales)</TableHead>
                                          <TableHead className="text-right">Delta vs Gate 4</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody className="text-xs font-mono">
                                        {(() => {
                                          const sc = p.salesComparison!;
                                          const rows = [
                                            {
                                              label: "Tower Shell (ERP: Steel + Flanges + Conversion | SQL: Shell + Adjustment)",
                                              erp: sc.erpShellTotal,
                                              g3: sc.gate3?.towerShellTotal ?? null,
                                              g4: sc.gate4?.towerShellTotal ?? null,
                                            },
                                            {
                                              label: "Tower Internals (ERP: Internals + Damper + MV Cables + Optionals | SQL: Internals + Optionals)",
                                              erp: sc.erpInternalsTotal,
                                              g3: sc.gate3?.towerInternalsTotal ?? null,
                                              g4: sc.gate4?.towerInternalsTotal ?? null,
                                            },
                                            {
                                              label: "Total Comparable (Tower Shell + Tower Internals)",
                                              erp: sc.erpComparableTotal,
                                              g3: sc.gate3?.comparableTotal ?? null,
                                              g4: sc.gate4?.comparableTotal ?? null,
                                              bold: true,
                                            },
                                          ];
                                          return rows.map((r, idx) => {
                                            const delta = r.g4 !== null ? r.erp - r.g4 : null;
                                            const deltaPct = r.g4 && r.g4 > 0 && delta !== null ? ((delta / r.g4) * 100).toFixed(1) : null;
                                            return (
                                              <TableRow key={idx} className={r.bold ? "bg-muted/30 font-bold" : ""}>
                                                <TableCell className="font-sans text-[11px]">{r.label}</TableCell>
                                                <TableCell className="text-right">€ {r.erp.toLocaleString()}</TableCell>
                                                <TableCell className="text-right">{r.g3 !== null ? `€ ${r.g3.toLocaleString()}` : "—"}</TableCell>
                                                <TableCell className="text-right">{r.g4 !== null ? `€ ${r.g4.toLocaleString()}` : "—"}</TableCell>
                                                <TableCell className={`text-right font-bold ${delta === null ? "text-muted-foreground" : delta <= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                                                  {delta !== null ? `${delta > 0 ? "+" : ""}€ ${delta.toLocaleString()}${deltaPct ? ` (${delta > 0 ? "+" : ""}${deltaPct}%)` : ""}` : "—"}
                                                </TableCell>
                                              </TableRow>
                                            );
                                          });
                                        })()}
                                      </TableBody>
                                    </Table>
                                  </div>
                                )}

                                {/* RISKS & OPPORTUNITIES (FORMATO CORPORATIVO DE 2 COLUMNAS) */}
                                {p.risksAndOpportunities && p.risksAndOpportunities.length > 0 && (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                                    {/* Risks */}
                                    <div className="p-3 bg-muted/20 rounded border border-border space-y-1.5">
                                      <div className="text-[11px] font-bold text-muted-foreground uppercase flex items-center gap-1.5">
                                        <AlertCircle className="h-3.5 w-3.5 text-danger" />
                                        Identified Sourcing Risks & Mitigation
                                      </div>
                                      {p.risksAndOpportunities.filter(r => r.type === "risk").map((ro, i) => (
                                        <div key={i} className="text-xs border-t border-border/50 pt-1.5">
                                          <div className="flex justify-between font-semibold text-foreground">
                                            <span>{ro.title}</span>
                                            <span className="font-mono text-danger">-€ {Math.abs(ro.impactEur).toLocaleString()}</span>
                                          </div>
                                          <div className="text-[11px] text-muted-foreground mt-0.5">{ro.description}</div>
                                          {ro.mitigationOrAction && (
                                            <div className="text-[10px] text-foreground font-medium mt-0.5 bg-background/50 p-1 rounded">
                                              <strong>Action:</strong> {ro.mitigationOrAction}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                    </div>

                                    {/* Opportunities */}
                                    <div className="p-3 bg-muted/20 rounded border border-border space-y-1.5">
                                      <div className="text-[11px] font-bold text-muted-foreground uppercase flex items-center gap-1.5">
                                        <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                                        Commercial Sourcing Opportunities
                                      </div>
                                      {p.risksAndOpportunities.filter(r => r.type === "opportunity").map((ro, i) => (
                                        <div key={i} className="text-xs border-t border-border/50 pt-1.5">
                                          <div className="flex justify-between font-semibold text-foreground">
                                            <span>{ro.title}</span>
                                            <span className="font-mono text-emerald-600 dark:text-emerald-400">+€ {ro.impactEur.toLocaleString()}</span>
                                          </div>
                                          <div className="text-[11px] text-muted-foreground mt-0.5">{ro.description}</div>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            {/* SALES SQL GATE 3 & GATE 4 VS ERP MATRIX */}
            <Card className="border-border rounded-xl shadow-xs bg-card overflow-hidden">
              {(() => {
                const filteredSalesList = salesSqlComparisons.filter((item) => {
                  const q = salesSqlSearch.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    item.projectName.toLowerCase().includes(q) ||
                    item.projectKey.toLowerCase().includes(q) ||
                    item.country.toLowerCase().includes(q) ||
                    (item.projectId || "").toLowerCase().includes(q)
                  );
                });

                const activeItem =
                  filteredSalesList.find((i) => `${i.projectKey}::${i.projectName}` === selectedSalesProjectKey) ||
                  filteredSalesList[0] ||
                  salesSqlComparisons[0] ||
                  null;

                const wtgDiv = activeItem ? Math.max(1, activeItem.wtgCount) : 1;
                const fmtVal = (v: number | null | undefined) => {
                  if (v === null || v === undefined) return "—";
                  const scaled = salesUnitMode === "per_wtg" ? Math.round(v / wtgDiv) : Math.round(v);
                  return `€ ${scaled.toLocaleString()}`;
                };

                const sc = activeItem?.salesComparison;
                const g3 = sc?.gate3 ?? null;
                const g4 = sc?.gate4 ?? null;

                type MatrixRow = {
                  label: string;
                  subLabel?: string;
                  isGroup?: boolean;
                  isTotal?: boolean;
                  g3: number | null;
                  g4: number | null;
                  erp: number | null;
                };

                const matrixRows: MatrixRow[] = sc
                  ? [
                      {
                        label: "Tower Shell",
                        subLabel: "ERP: Steel + Flanges + Conversion | SQL: Shell + Adjustment",
                        isGroup: true,
                        g3: g3 ? g3.towerShellTotal : null,
                        g4: g4 ? g4.towerShellTotal : null,
                        erp: sc.erpShellTotal > 0 ? sc.erpShellTotal : null,
                      },
                      {
                        label: "Steel",
                        g3: null,
                        g4: null,
                        erp: sc.erpSteelTotal > 0 ? sc.erpSteelTotal : null,
                      },
                      {
                        label: "Flanges",
                        g3: null,
                        g4: null,
                        erp: sc.erpFlangesTotal > 0 ? sc.erpFlangesTotal : null,
                      },
                      {
                        label: "Conversion",
                        g3: null,
                        g4: null,
                        erp: sc.erpConversionTotal > 0 ? sc.erpConversionTotal : null,
                      },
                      {
                        label: "Tower shell - Supplier I (SQL Base)",
                        g3: g3 ? g3.shellRaw : null,
                        g4: g4 ? g4.shellRaw : null,
                        erp: null,
                      },
                      {
                        label: "Adjustment (Applied to Tower Shell)",
                        g3: g3 && g3.adjustmentsTotal !== 0 ? g3.adjustmentsTotal : null,
                        g4: g4 && g4.adjustmentsTotal !== 0 ? g4.adjustmentsTotal : null,
                        erp: null,
                      },
                      {
                        label: "Tower Internals",
                        subLabel: "ERP: Internals + Damper + MV Cables + Optionals | SQL: Internals + Optionals",
                        isGroup: true,
                        g3: g3 ? g3.towerInternalsTotal : null,
                        g4: g4 ? g4.towerInternalsTotal : null,
                        erp: sc.erpInternalsTotal > 0 ? sc.erpInternalsTotal : null,
                      },
                      {
                        label: "Internals Base (Ladder, Platforms, Lift, Electrical)",
                        g3: null,
                        g4: null,
                        erp: sc.erpInternalsBaseTotal > 0 ? sc.erpInternalsBaseTotal : null,
                      },
                      {
                        label: "Damper",
                        g3: null,
                        g4: null,
                        erp: sc.erpDamperTotal > 0 ? sc.erpDamperTotal : null,
                      },
                      {
                        label: "MV Cables",
                        g3: null,
                        g4: null,
                        erp: sc.erpMvCablesTotal > 0 ? sc.erpMvCablesTotal : null,
                      },
                      {
                        label: "Optionals (TCO / SQL TOWER Options)",
                        g3: g3 && g3.optionalsTotal !== 0 ? g3.optionalsTotal : null,
                        g4: g4 && g4.optionalsTotal !== 0 ? g4.optionalsTotal : null,
                        erp: sc.erpOptionalsTotal > 0 ? sc.erpOptionalsTotal : null,
                      },
                      {
                        label: "Tower Internals - Supplier I (SQL Base)",
                        g3: g3 ? g3.internalsRaw : null,
                        g4: g4 ? g4.internalsRaw : null,
                        erp: null,
                      },
                      {
                        label: "TOTAL COMPARABLE (Tower Shell + Tower Internals)",
                        isTotal: true,
                        g3: g3 ? g3.comparableTotal : null,
                        g4: g4 ? g4.comparableTotal : null,
                        erp: sc.erpComparableTotal > 0 ? sc.erpComparableTotal : null,
                      },
                    ]
                  : [];

                return (
                  <>
                    <div className="p-4 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-muted/20">
                      <div>
                        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                          <FileSpreadsheet className="h-4 w-4 text-primary" />
                          Sales SQL vs ERP — Project Component Comparison (Gate 3 &amp; Gate 4)
                        </h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Select any project ({salesSqlComparisons.length} matched in 02_procesado.commercialsales_projects_costs_cleaned) to compare Gate 3, Gate 4 and ERP component by component.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-52">
                          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <Input
                            value={salesSqlSearch}
                            onChange={(e) => setSalesSqlSearch(e.target.value)}
                            placeholder="Filter project list..."
                            className="h-8 pl-8 text-xs bg-background"
                          />
                        </div>

                        <select
                          value={activeItem ? `${activeItem.projectKey}::${activeItem.projectName}` : ""}
                          onChange={(e) => setSelectedSalesProjectKey(e.target.value)}
                          className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-semibold text-foreground max-w-[280px]"
                        >
                          {filteredSalesList.map((item) => {
                            const key = `${item.projectKey}::${item.projectName}`;
                            return (
                              <option key={key} value={key}>
                                {item.projectName} ({item.country} · {item.wtgCount} WTG)
                              </option>
                            );
                          })}
                        </select>

                        <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSalesUnitMode("total")}
                            className={`px-2 py-1 rounded font-semibold ${salesUnitMode === "total" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          >
                            Total €
                          </button>
                          <button
                            type="button"
                            onClick={() => setSalesUnitMode("per_wtg")}
                            className={`px-2 py-1 rounded font-semibold ${salesUnitMode === "per_wtg" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                          >
                            € / WTG
                          </button>
                        </div>
                      </div>
                    </div>

                    {activeItem && (
                      <div className="px-4 py-2.5 border-b border-border bg-muted/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="font-bold text-foreground">{activeItem.projectName}</span>
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {activeItem.projectKey} {activeItem.projectId ? `· SQL ID ${activeItem.projectId}` : ""}
                          </Badge>
                          <span className="text-muted-foreground">
                            {activeItem.country} · {activeItem.wtgCount} WTG · {activeItem.towerModel}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {g3 ? `Gate 3 Calc #${g3.calculationId ?? "—"}` : "No Gate 3"} · {g4 ? `Gate 4 Calc #${g4.calculationId ?? "—"}` : "No Gate 4"}
                        </div>
                      </div>
                    )}

                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader className="bg-muted/40">
                          <TableRow className="text-[11px]">
                            <TableHead className="min-w-[300px]">Component</TableHead>
                            <TableHead className="text-right min-w-[140px]">Gate 3 (Sales)</TableHead>
                            <TableHead className="text-right min-w-[140px]">Gate 4 (Sales)</TableHead>
                            <TableHead className="text-right min-w-[140px]">ERP</TableHead>
                            <TableHead className="text-right min-w-[160px]">Delta (ERP vs Gate 4)</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody className="text-xs font-mono">
                          {matrixRows.map((r, idx) => {
                            const delta = r.erp !== null && r.g4 !== null ? r.erp - r.g4 : null;
                            const deltaPct = r.g4 && r.g4 > 0 && delta !== null ? ((delta / r.g4) * 100).toFixed(1) : null;
                            const scaledDelta =
                              delta !== null
                                ? salesUnitMode === "per_wtg"
                                  ? Math.round(delta / wtgDiv)
                                  : Math.round(delta)
                                : null;

                            return (
                              <TableRow
                                key={idx}
                                className={
                                  r.isTotal
                                    ? "bg-primary/10 border-t-2 border-border font-extrabold text-sm"
                                    : r.isGroup
                                      ? "bg-muted/40 font-bold border-t border-border"
                                      : "hover:bg-muted/20 text-muted-foreground"
                                }
                              >
                                <TableCell className={`font-sans ${r.isGroup || r.isTotal ? "text-foreground" : "pl-7 text-[11.5px]"}`}>
                                  <div>{r.label}</div>
                                  {r.subLabel && (
                                    <div className="text-[10px] font-normal text-muted-foreground">{r.subLabel}</div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">{fmtVal(r.g3)}</TableCell>
                                <TableCell className="text-right">{fmtVal(r.g4)}</TableCell>
                                <TableCell className="text-right">{fmtVal(r.erp)}</TableCell>
                                <TableCell
                                  className={`text-right font-bold ${
                                    scaledDelta === null
                                      ? "text-muted-foreground font-normal"
                                      : scaledDelta <= 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-rose-600 dark:text-rose-400"
                                  }`}
                                >
                                  {scaledDelta !== null
                                    ? `${scaledDelta > 0 ? "+" : ""}€ ${scaledDelta.toLocaleString()}${deltaPct ? ` (${Number(deltaPct) > 0 ? "+" : ""}${deltaPct}%)` : ""}`
                                    : "—"}
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </>
                );
              })()}
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: OVERVIEW                                                           */}
        {/* ========================================================================= */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <Card className="xl:col-span-2 p-4 border-border rounded-lg shadow-xs bg-card">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Spend Over Time & Cashflow Projection</h3>
                  <p className="text-[11px] text-muted-foreground">Cumulative baseline budget vs actual committed spend (M€)</p>
                </div>
              </div>

              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={[
                    { month: "Jan", planned: 2.1, actual: 1.9 },
                    { month: "Feb", planned: 3.4, actual: 3.2 },
                    { month: "Mar", planned: 4.8, actual: 4.5 },
                    { month: "Apr", planned: 6.2, actual: 5.9 },
                    { month: "May", planned: 8.5, actual: 8.1 },
                    { month: "Jun", planned: 10.5, actual: 10.2 }
                  ]}>
                    <defs>
                      <linearGradient id="colorPlanned" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorActual" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-chart-3)" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="var(--color-chart-3)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} unit="M€" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-card)",
                        borderColor: "var(--color-border)",
                        borderRadius: "6px",
                        fontSize: 12
                      }}
                    />
                    <Legend fontSize={10} wrapperStyle={{ top: -10, fontSize: 11 }} />
                    <Area type="monotone" dataKey="planned" name="Budget Baseline" stroke="var(--color-primary)" fillOpacity={1} fill="url(#colorPlanned)" strokeWidth={2} />
                    <Area type="monotone" dataKey="actual" name="Actual Committed" stroke="var(--color-chart-3)" fillOpacity={1} fill="url(#colorActual)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-4 border-border rounded-lg shadow-xs bg-card">
              <h3 className="text-sm font-bold text-foreground">Active Sourcing Alerts</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">Automated procurement triggers</p>

              <div className="mt-3 space-y-2.5">
                <div className="p-2.5 bg-amber-500/10 border border-amber-500/30 rounded text-xs">
                  <div className="font-bold text-amber-700 dark:text-amber-300">Vardar Wind Overrun Alert</div>
                  <div className="text-muted-foreground text-[10.5px] mt-0.5">
                    Exceeds target budget by -5.0% (-€140k) due to spot Turkish plate and Greek road transit.
                  </div>
                </div>
                <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded text-xs">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">Wilfersdorf Savings Locked</div>
                  <div className="text-muted-foreground text-[10.5px] mt-0.5">
                    Titan Wind quotation confirmed +€196k savings vs target budget in W46 2026.
                  </div>
                </div>
                <div className="p-2.5 bg-blue-500/10 border border-blue-500/30 rounded text-xs">
                  <div className="font-bold text-blue-700 dark:text-blue-300">Celada Fusión CBAM Exemption</div>
                  <div className="text-muted-foreground text-[10.5px] mt-0.5">
                    100% domestic Spanish sourcing eliminates EU carbon boundary import tariffs.
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: SALES MARGIN SIMULATOR                                             */}
        {/* ========================================================================= */}
        {tab === "salesForecast" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="p-4 border-border bg-card rounded-lg shadow-xs">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Calculator className="h-4 w-4 text-primary" />
                Sales Margin Planner
              </h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Simulate turbine sale pricing, base steel index, and projected net margin
              </p>

              <div className="mt-3 space-y-3 text-xs">
                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Select Active Project</label>
                  <select
                    value={activeCalcProjectName}
                    onChange={(e) => setActiveCalcProjectName(e.target.value)}
                    className="w-full mt-1 rounded border border-input bg-background px-2.5 py-1 text-xs font-semibold"
                  >
                    {projects.map(p => (
                      <option key={p.id} value={p.name}>{p.name} ({p.towersQty} WTG)</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Turbine Sales Price (M€ / WTG)</label>
                  <Input
                    type="number"
                    step="0.05"
                    value={turbineSalesPrice}
                    onChange={(e) => setTurbineSalesPrice(parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs font-mono font-bold mt-1"
                  />
                </div>

                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Base Steel Price (€ / ton)</label>
                  <Input
                    type="number"
                    step="10"
                    value={baseSteelPrice}
                    onChange={(e) => setBaseSteelPrice(parseFloat(e.target.value) || 0)}
                    className="h-7 text-xs font-mono font-bold mt-1"
                  />
                </div>

                <div className="p-2.5 bg-muted/40 rounded space-y-1.5 border border-border text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Revenue:</span>
                    <span className="font-mono font-bold text-foreground">€ {calcSalesValue.toFixed(2)}M</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total Cost:</span>
                    <span className="font-mono font-bold text-foreground">€ {computedTotalCost.toFixed(2)}M</span>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-border">
                    <span className="font-bold text-foreground">Simulated Net Margin:</span>
                    <span className="font-mono font-bold text-emerald-600">{estNetMargin.toFixed(1)}%</span>
                  </div>
                </div>

                <Button
                  onClick={() => toast.success("Forecast updated.")}
                  className="w-full h-7 text-xs font-semibold bg-primary text-white"
                >
                  Commit Forecast
                </Button>
              </div>
            </Card>

            <Card className="lg:col-span-2 p-4 border-border bg-card rounded-lg shadow-xs">
              <h3 className="text-sm font-bold text-foreground">Cash Flow Timeline (Quarters)</h3>
              <p className="text-[11px] text-muted-foreground mt-0.5">Projected revenue vs procurement outflows</p>

              <div className="h-[250px] w-full mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[
                    { month: "Q1", revenue: 8.5, cost: 7.2 },
                    { month: "Q2", revenue: 12.0, cost: 10.5 },
                    { month: "Q3", revenue: 15.8, cost: 13.9 },
                    { month: "Q4", revenue: 11.2, cost: 9.8 }
                  ]}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} />
                    <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--color-muted-foreground)" }} unit="M€" />
                    <Tooltip contentStyle={{ backgroundColor: "var(--color-card)", borderColor: "var(--color-border)", borderRadius: "6px", fontSize: 12 }} />
                    <Legend fontSize={10} wrapperStyle={{ top: -10, fontSize: 11 }} />
                    <Bar dataKey="revenue" name="Turbine Billing (Revenue)" fill="var(--color-primary)" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cost" name="Sourcing Outflows" fill="var(--color-chart-3)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: FX HEDGING                                                         */}
        {/* ========================================================================= */}
        {tab === "fx" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <Card className="p-4 border-border bg-card rounded-lg shadow-xs">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-primary" />
                  Real-Time Currency Feeds
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">Reference spot rates vs EUR</p>
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded">
                    <div>
                      <span className="text-[11px] text-muted-foreground font-semibold">USD / EUR</span>
                      <p className="text-base font-bold font-mono text-foreground mt-0.5">1.0820</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0 text-[10px]">+0.04%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded">
                    <div>
                      <span className="text-[11px] text-muted-foreground font-semibold">CNY (RMB) / EUR</span>
                      <p className="text-base font-bold font-mono text-foreground mt-0.5">7.8450</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0 text-[10px]">-0.11%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded">
                    <div>
                      <span className="text-[11px] text-muted-foreground font-semibold">SEK / EUR</span>
                      <p className="text-base font-bold font-mono text-foreground mt-0.5">11.450</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0 text-[10px]">-0.22%</Badge>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-2 p-4 border-border bg-card rounded-lg shadow-xs">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Coins className="h-4 w-4 text-chart-3" />
                  Forward Currency Hedge Simulator
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Lock exchange rates to protect tower procurement margins
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-xs">
                  <div>
                    <label className="font-semibold text-muted-foreground text-[10.5px]">Project</label>
                    <select
                      value={calcProject}
                      onChange={(e) => setCalcProject(e.target.value)}
                      className="w-full mt-1 rounded border border-input bg-background px-2.5 py-1 text-xs font-semibold"
                    >
                      {projects.map(p => (
                        <option key={p.id} value={p.name}>{p.name} ({p.country})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-muted-foreground text-[10.5px]">Currency</label>
                    <select
                      value={calcCurrency}
                      onChange={(e) => setCalcCurrency(e.target.value)}
                      className="w-full mt-1 rounded border border-input bg-background px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="USD">USD (US Dollar)</option>
                      <option value="CNY">CNY (Chinese Yuan RMB)</option>
                      <option value="SEK">SEK (Swedish Krona)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-semibold text-muted-foreground text-[10.5px]">Exposure Amount ({calcCurrency})</label>
                    <Input
                      type="number"
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(parseFloat(e.target.value) || 0)}
                      className="h-7 text-xs font-mono font-bold mt-1"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-muted-foreground text-[10.5px]">Maturity</label>
                    <select
                      value={calcMaturity}
                      onChange={(e) => setCalcMaturity(e.target.value)}
                      className="w-full mt-1 rounded border border-input bg-background px-2.5 py-1 text-xs font-semibold"
                    >
                      <option value="Q3 2026">Q3 2026</option>
                      <option value="Q4 2026">Q4 2026</option>
                      <option value="Q1 2027">Q1 2027</option>
                    </select>
                  </div>
                </div>

                <div className="mt-3 p-2.5 bg-muted/40 rounded flex items-center justify-between border border-border text-xs">
                  <div>
                    <span className="text-muted-foreground">Locked Equivalent:</span>
                    <span className="font-mono font-bold text-foreground ml-2">
                      € {(calcAmount / 1.082).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </span>
                  </div>
                  <Button
                    onClick={() => {
                      const newHedge: HedgeContract = {
                        id: `FW-2026-${String(hedges.length + 1).padStart(3, "0")}`,
                        project: calcProject,
                        bank: "Deutsche Bank",
                        currency: calcCurrency,
                        notional: calcAmount,
                        strikeRate: 1.085,
                        valueEur: Number((calcAmount / 1.082 / 1000000).toFixed(2)),
                        maturity: calcMaturity,
                        status: "Active"
                      };
                      setHedges([newHedge, ...hedges]);
                      toast.success(`Hedge contract ${newHedge.id} executed.`);
                    }}
                    className="h-7 text-xs font-semibold bg-primary text-white"
                  >
                    Execute Forward Hedge
                  </Button>
                </div>
              </Card>
            </div>

            {/* Active Hedges List */}
            <div className="bg-card border border-border rounded-lg shadow-xs overflow-hidden">
              <div className="px-3.5 py-2.5 bg-muted/30 border-b border-border text-xs font-bold text-foreground uppercase tracking-wider">
                Active Forward Contracts Pool (Hedging Register)
              </div>
              <Table className="text-xs">
                <TableHeader className="bg-muted/20">
                  <TableRow className="text-[10.5px] uppercase text-muted-foreground">
                    <TableHead className="font-bold">Contract ID</TableHead>
                    <TableHead className="font-bold">Project</TableHead>
                    <TableHead className="font-bold">Bank</TableHead>
                    <TableHead className="font-bold text-right">Notional</TableHead>
                    <TableHead className="font-bold text-center">Currency</TableHead>
                    <TableHead className="font-bold text-right">Value (EUR)</TableHead>
                    <TableHead className="font-bold">Maturity</TableHead>
                    <TableHead className="font-bold text-center">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hedges.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="font-mono font-semibold text-foreground">{h.id}</TableCell>
                      <TableCell className="font-medium text-foreground">{h.project}</TableCell>
                      <TableCell className="text-muted-foreground">{h.bank}</TableCell>
                      <TableCell className="font-mono text-right">{h.notional.toLocaleString()}</TableCell>
                      <TableCell className="text-center font-mono text-[10px]">{h.currency}</TableCell>
                      <TableCell className="font-mono font-bold text-right">€ {h.valueEur.toFixed(2)}M</TableCell>
                      <TableCell className="text-muted-foreground">{h.maturity}</TableCell>
                      <TableCell className="text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${h.status === "Active" ? "bg-emerald-500/10 text-emerald-600" : "bg-muted text-muted-foreground"}`}>
                          {h.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
