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
  FinancialGlobalSummary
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
        projects: [],
        summary: {
          annualTowersQty: 129,
          totalBudgetPool: 36420000,
          totalActualCommitted: 35499000,
          netAnnualSavings: 921000,
          netSavingsPercentage: 2.5,
          projectsCount: 8,
          projectsWithSavingsCount: 6,
          projectsWithOverrunCount: 2,
          awardedProjectsCount: 4,
          ruleBasedProjectsCount: 2,
          departmentalSavings: { steel: 362000, flanges: 161000, internals: 114000, conversion: 184000, logistics: 100000 }
        }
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
  const summary: FinancialGlobalSummary = loaderData?.summary || {
    annualTowersQty: 129,
    totalBudgetPool: 36420000,
    totalActualCommitted: 35499000,
    netAnnualSavings: 921000,
    netSavingsPercentage: 2.5,
    projectsCount: 8,
    projectsWithSavingsCount: 6,
    projectsWithOverrunCount: 2,
    awardedProjectsCount: 4,
    ruleBasedProjectsCount: 2,
    departmentalSavings: { steel: 362000, flanges: 161000, internals: 114000, conversion: 184000, logistics: 100000 }
  };

  // UI Filters
  const [statusFilter, setStatusFilter] = useState<"ALL" | "AWARDED" | "RULES" | "OPEN">("ALL");
  const [savingsFilter, setSavingsFilter] = useState<"ALL" | "SAVINGS" | "OVERRUN">("ALL");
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
  const [activeCalcProjectName, setActiveCalcProjectName] = useState(projects[0]?.name || "Wilfersdorf Wind Farm");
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

  // Filtered Projects List
  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      if (statusFilter === "AWARDED" && p.allocationType !== "Awarded") return false;
      if (statusFilter === "RULES" && p.allocationType !== "AllocationRules") return false;
      if (statusFilter === "OPEN" && p.allocationType !== "OpenRFQ") return false;

      if (savingsFilter === "SAVINGS" && !p.hasSavings) return false;
      if (savingsFilter === "OVERRUN" && p.hasSavings) return false;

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
  }, [projects, statusFilter, savingsFilter, searchQuery]);

  const areAllExpanded = useMemo(() => {
    return filteredProjects.length > 0 && filteredProjects.every(p => !!expandedProjects[p.id]);
  }, [filteredProjects, expandedProjects]);

  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  const handlePORelease = (projectId: string, name: string) => {
    setProjects(prev =>
      prev.map(p => (p.id === projectId ? { ...p, allocationType: "Awarded" as const, signedBy: "Finance Committee Release" } : p))
    );
    toast.success(`Project ${name} budget officially released for purchase order issuance.`);
  };

  const handleExportMatrix = () => {
    try {
      // Build corporate CSV structure
      const headers = [
        "Project ID",
        "Project Name",
        "Country",
        "Region",
        "Tower Model",
        "WTG Qty",
        "Hub Height",
        "Allocation Status",
        "Target Budget / WTG (EUR)",
        "Target Budget Total (EUR)",
        "Committed Cost / WTG (EUR)",
        "Committed Cost Total (EUR)",
        "Net Savings Total (EUR)",
        "Savings (%)",
        "Variance Diagnostic",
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
        p.targetBudgetPerTower,
        p.targetBudgetTotalProject,
        p.actualTotalCostPerTower,
        p.actualTotalCostProject,
        p.savingsTotalProject,
        `${p.savingsPercentage}%`,
        `"${p.hasSavings ? "Within Baseline" : p.overrunReason || "Overrun"}"`,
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
      link.setAttribute("download", `Nordex_Financial_Procurement_Matrix_2026_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Corporate Financial Matrix exported to Excel-ready CSV.");
    } catch (err) {
      console.error("Export failed:", err);
      toast.error("Failed to export financial matrix.");
    }
  };

  return (
    <PageShell
      title="Financial Cost & Procurement Matrix"
      subtitle="Corporate portfolio accounting, multi-tier module cost breakdown, baseline budget variances, and departmental savings."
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
      {/* 1. CORPORATE MACRO KPI TILES (FOTO GLOBAL ANUAL - LIMPIO Y EMPRESARIAL)     */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3.5">
        {/* KPI 1: Annual Volume */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Annual Tower Sourcing Volume
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {summary.annualTowersQty}
            </span>
            <span className="text-xs font-semibold text-muted-foreground">Towers (WTG)</span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            8 strategic projects · 2026/2027 pipeline
          </div>
        </div>

        {/* KPI 2: Total Budget Pool vs Committed */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Committed Sourcing / Target Budget
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-foreground">
              € {(summary.totalActualCommitted / 1000000).toFixed(2)}M
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              / € {(summary.totalBudgetPool / 1000000).toFixed(2)}M
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1.5">
            <span className="font-semibold text-foreground">97.5%</span> of annual procurement committed
          </div>
        </div>

        {/* KPI 3: Net Annual Savings */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Net Program Procurement Savings
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
              +€ {(summary.netAnnualSavings / 1000).toLocaleString()}k
            </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-1.5 py-0.2 rounded">
              +{summary.netSavingsPercentage}%
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            Savings achieved vs client initial baseline target
          </div>
        </div>

        {/* KPI 4: Sourcing Health */}
        <div className="p-4 bg-card border border-border rounded-lg shadow-xs">
          <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            Portfolio Allocation & Savings
          </div>
          <div className="mt-1.5 flex items-baseline gap-3">
            <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              {summary.projectsWithSavingsCount} with Savings (75%)
            </span>
            <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              {summary.projectsWithOverrunCount} Overruns (25%)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-muted-foreground">
            {summary.awardedProjectsCount} Awarded · {summary.ruleBasedProjectsCount} Rule-Allocated · 2 Under Tender
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. DEPARTMENTAL SAVINGS STRIP (LIMPIO, ELEGANTE Y EMPRESARIAL)            */}
      {/* ========================================================================= */}
      <div className="p-3.5 bg-card border border-border rounded-lg shadow-xs mb-4">
        <div className="flex items-center justify-between pb-2 border-b border-border/60">
          <div className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Annual Procurement Savings by Department (Ahorros Anuales por Departamento)
          </div>
          <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
            Total Sourcing Savings: +€ {(summary.netAnnualSavings / 1000).toLocaleString()}k
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-2.5">
          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Layers className="h-3 w-3 text-blue-500" /> 1. Steel Plates
            </div>
            <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              +€ {(summary.departmentalSavings.steel / 1000).toLocaleString()}k
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">39.3% of total savings · Mill indexing</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Disc className="h-3 w-3 text-purple-500" /> 2. Tower Flanges
            </div>
            <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              +€ {(summary.departmentalSavings.flanges / 1000).toLocaleString()}k
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">17.5% of total · Forging volume rebate</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Package className="h-3 w-3 text-cyan-500" /> 3. Internal Kits
            </div>
            <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              +€ {(summary.departmentalSavings.internals / 1000).toLocaleString()}k
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">12.4% of total · Modular plug & play</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Factory className="h-3 w-3 text-amber-500" /> 4. Conversion (Fab)
            </div>
            <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              +€ {(summary.departmentalSavings.conversion / 1000).toLocaleString()}k
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">20.0% of total · Shell rolling tender</div>
          </div>

          <div className="p-2.5 bg-muted/30 rounded border border-border/40">
            <div className="text-[10.5px] font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <Truck className="h-3 w-3 text-orange-500" /> 5. Tower Logistics
            </div>
            <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
              +€ {(summary.departmentalSavings.logistics / 1000).toLocaleString()}k
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">10.8% of total · Route optimization</div>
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

              {/* Status Filter */}
              <div className="flex items-center gap-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">Allocation:</span>
                <button
                  onClick={() => setStatusFilter("ALL")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${statusFilter === "ALL" ? "bg-primary text-primary-foreground font-semibold" : "bg-muted/50 hover:bg-muted text-muted-foreground"}`}
                >
                  All ({projects.length})
                </button>
                <button
                  onClick={() => setStatusFilter("AWARDED")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${statusFilter === "AWARDED" ? "bg-emerald-600 text-white font-semibold" : "bg-muted/50 hover:bg-muted text-muted-foreground"}`}
                >
                  Awarded ({summary.awardedProjectsCount})
                </button>
                <button
                  onClick={() => setStatusFilter("RULES")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${statusFilter === "RULES" ? "bg-blue-600 text-white font-semibold" : "bg-muted/50 hover:bg-muted text-muted-foreground"}`}
                >
                  Allocation Rules ({summary.ruleBasedProjectsCount})
                </button>
                <button
                  onClick={() => setStatusFilter("OPEN")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${statusFilter === "OPEN" ? "bg-amber-600 text-white font-semibold" : "bg-muted/50 hover:bg-muted text-muted-foreground"}`}
                >
                  Under Tender ({projects.filter(p => p.allocationType === "OpenRFQ").length})
                </button>
              </div>

              {/* Savings Filter */}
              <div className="flex items-center gap-1 border-l border-border pl-3">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase mr-1">Variance:</span>
                <button
                  onClick={() => setSavingsFilter("ALL")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${savingsFilter === "ALL" ? "bg-muted text-foreground font-semibold" : "text-muted-foreground hover:bg-muted/40"}`}
                >
                  All
                </button>
                <button
                  onClick={() => setSavingsFilter("SAVINGS")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${savingsFilter === "SAVINGS" ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold" : "text-muted-foreground hover:bg-muted/40"}`}
                >
                  With Savings ({summary.projectsWithSavingsCount})
                </button>
                <button
                  onClick={() => setSavingsFilter("OVERRUN")}
                  className={`px-2 py-1 rounded text-xs transition-colors ${savingsFilter === "OVERRUN" ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold" : "text-muted-foreground hover:bg-muted/40"}`}
                >
                  Overruns ({summary.projectsWithOverrunCount})
                </button>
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
                    <TableHead className="px-3 py-2.5 font-bold">Allocation Status</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Target Budget</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Committed Cost</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Net Savings / Variance</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-center">Diagnostic Status</TableHead>
                    <TableHead className="px-3 py-2.5 font-bold text-right">Action</TableHead>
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
                            {p.allocationType === "Awarded" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                                <Award className="h-3 w-3" /> Awarded
                              </span>
                            ) : p.allocationType === "AllocationRules" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20">
                                <ClipboardList className="h-3 w-3" /> Allocation Rule
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                                <Clock className="h-3 w-3" /> Under Tender
                              </span>
                            )}
                            {p.signedBy && (
                              <span className="block text-[9.5px] text-muted-foreground mt-0.5 truncate max-w-[140px]">
                                {p.signedBy}
                              </span>
                            )}
                          </TableCell>

                          {/* Target Budget */}
                          <TableCell className="px-3 py-2.5 text-right font-mono">
                            <div className="font-semibold text-foreground">€ {(p.targetBudgetPerTower / 1000).toFixed(0)}k/wtg</div>
                            <div className="text-[10px] text-muted-foreground">€ {(p.targetBudgetTotalProject / 1000000).toFixed(2)}M tot</div>
                          </TableCell>

                          {/* Actual Cost */}
                          <TableCell className="px-3 py-2.5 text-right font-mono">
                            <div className="font-bold text-foreground">€ {(p.actualTotalCostPerTower / 1000).toFixed(0)}k/wtg</div>
                            <div className="text-[10px] text-muted-foreground">€ {(p.actualTotalCostProject / 1000000).toFixed(2)}M tot</div>
                          </TableCell>

                          {/* Net Savings */}
                          <TableCell className="px-3 py-2.5 text-right font-mono">
                            {p.hasSavings ? (
                              <div>
                                <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                                  +€ {(p.savingsPerTower / 1000).toFixed(0)}k/wtg
                                </div>
                                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                                  +€ {(p.savingsTotalProject / 1000).toLocaleString()}k (+{p.savingsPercentage}%)
                                </div>
                              </div>
                            ) : (
                              <div>
                                <div className="text-danger font-bold">
                                  -€ {(Math.abs(p.savingsPerTower) / 1000).toFixed(0)}k/wtg
                                </div>
                                <div className="text-[10px] font-semibold text-danger">
                                  -€ {(Math.abs(p.savingsTotalProject) / 1000).toLocaleString()}k ({p.savingsPercentage}%)
                                </div>
                              </div>
                            )}
                          </TableCell>

                          {/* Diagnostic */}
                          <TableCell className="px-3 py-2.5 text-center">
                            {p.hasSavings ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded">
                                <Check className="h-3 w-3" /> Baseline Met
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-700 dark:text-amber-300 font-bold bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded">
                                <AlertTriangle className="h-3 w-3 text-amber-600" /> Overrun: {p.overrunCategory}
                              </span>
                            )}
                          </TableCell>

                          {/* Action */}
                          <TableCell className="px-3 py-2.5 text-right">
                            {p.allocationType !== "Awarded" ? (
                              <Button
                                size="sm"
                                onClick={() => handlePORelease(p.id, p.name)}
                                className="h-6 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded px-2"
                              >
                                Release PO
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground font-medium">Approved</span>
                            )}
                          </TableCell>
                        </TableRow>

                        {/* ========================================================================= */}
                        {/* EXPANDED DOSSIER (FORMATO EMPRESARIAL LIMPIO: LOS 4 MÓDULOS EN TABLA CLARA)*/}
                        {/* ========================================================================= */}
                        {isExpanded && (
                          <TableRow className="bg-muted/15 border-t border-b border-border">
                            <TableCell colSpan={9} className="p-4">
                              <div className="bg-card border border-border rounded-lg p-4 space-y-3.5 shadow-xs">
                                
                                {/* Overrun Explanation (Por qué no hay ahorro) */}
                                {!p.hasSavings && p.overrunReason && (
                                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded text-xs flex items-start gap-2.5">
                                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                                    <div>
                                      <div className="font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider text-[11px]">
                                        Variance Diagnostic (Por qué no hay ahorros en este proyecto):
                                      </div>
                                      <div className="text-foreground/90 mt-0.5 leading-relaxed">
                                        {p.overrunReason}
                                      </div>
                                    </div>
                                  </div>
                                )}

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
