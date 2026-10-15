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
  X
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
          annualTowersQty: 0,
          totalBudgetPool: 0,
          totalActualCommitted: 0,
          netAnnualSavings: 0,
          netSavingsPercentage: 0,
          projectsCount: 0,
          projectsWithSavingsCount: 0,
          projectsWithOverrunCount: 0,
          awardedProjectsCount: 0,
          ruleBasedProjectsCount: 0,
          departmentalSavings: { steel: 0, flanges: 0, internals: 0, conversion: 0, logistics: 0 }
        }
      };
    }
  },
  component: FinancialPage,
  head: () => ({
    meta: [
      { title: "Financial Module & Project Cost Matrix — Nordex ERP" },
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
    "PRJ-FIN-001": true,
    "PRJ-FIN-007": true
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
  const computedSteelCost = (estSteelWeight * baseSteelPrice) / 1000000;
  const computedTotalCost = (activeProject ? activeProject.actualTotalCostProject / 1000000 : 3.9) * (1 + inflationPercent / 100);
  const estNetMargin = calcSalesValue > 0 ? ((calcSalesValue - computedTotalCost) / calcSalesValue) * 100 : 0;

  // Toggle Project Expansion
  const toggleProjectExpansion = (id: string) => {
    setExpandedProjects(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  // Filtered Projects List
  const filteredProjects = useMemo(() => {
    return projects.filter(p => {
      // Status Filter
      if (statusFilter === "AWARDED" && p.allocationType !== "Awarded") return false;
      if (statusFilter === "RULES" && p.allocationType !== "AllocationRules") return false;
      if (statusFilter === "OPEN" && p.allocationType !== "OpenRFQ") return false;

      // Savings Filter
      if (savingsFilter === "SAVINGS" && !p.hasSavings) return false;
      if (savingsFilter === "OVERRUN" && p.hasSavings) return false;

      // Search Query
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

  // Tab switcher
  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  // PO Release Handler
  const handlePORelease = (projectId: string, name: string) => {
    setProjects(prev =>
      prev.map(p => (p.id === projectId ? { ...p, allocationType: "Awarded" as const, signedBy: "Finance Committee Release" } : p))
    );
    toast.success(`Project ${name} budget officially released for purchase order generation.`);
  };

  const handleExportMatrix = () => {
    toast.success("Exporting Consolidated Financial Matrix to Excel (.xlsx)...");
  };

  return (
    <PageShell
      title="Financial & Cost Management"
      subtitle="Executive multi-module cost control, departmental savings tracking, allocation breakdown and risk mitigation."
      actions={
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExportMatrix}
            className="h-9 gap-1.5 border-border text-[13px] text-foreground hover:bg-muted font-semibold"
          >
            <Download className="h-4 w-4" strokeWidth={1.75} /> Export Sourcing Matrix
          </Button>
          <Button
            onClick={() => handleTabChange("consolidated")}
            className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px] text-white font-semibold"
          >
            <Layers className="h-4 w-4" strokeWidth={1.75} /> Cost Control Matrix
          </Button>
        </div>
      }
    >
      {/* ========================================================================= */}
      {/* 1. FOTO GLOBAL ANUAL (MACRO EXECUTIVE SNAPSHOT DECK)                      */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
        {/* KPI 1: Annual Towers Volume */}
        <Card className="p-5 border-border shadow-xs rounded-xl bg-card relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11.5px] font-bold text-muted-foreground uppercase tracking-wider">
                Annual Tower Sourcing Volume
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[28px] font-extrabold tracking-tight text-foreground leading-none">
                  {summary.annualTowersQty}
                </span>
                <span className="text-xs font-bold text-primary bg-primary/10 px-2 py-0.5 rounded-md">
                  WTG Towers
                </span>
              </div>
              <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="font-medium">{projects.length} strategic projects in 2026/2027 pipeline</span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
              <Factory className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* KPI 2: Total Committed vs Budget Pool */}
        <Card className="p-5 border-border shadow-xs rounded-xl bg-card relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11.5px] font-bold text-muted-foreground uppercase tracking-wider">
                Total Committed / Budget Pool
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[28px] font-extrabold tracking-tight text-foreground leading-none">
                  € {(summary.totalActualCommitted / 1000000).toFixed(2)}M
                </span>
                <span className="text-xs font-semibold text-muted-foreground">
                  / € {(summary.totalBudgetPool / 1000000).toFixed(2)}M
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                <Progress value={Math.round((summary.totalActualCommitted / summary.totalBudgetPool) * 100)} className="h-1.5 w-20" />
                <span className="font-mono font-bold text-foreground">
                  {Math.round((summary.totalActualCommitted / summary.totalBudgetPool) * 100)}% committed
                </span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-500">
              <Wallet className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* KPI 3: Net Annual Savings (€ & %) */}
        <Card className="p-5 border-border shadow-xs rounded-xl bg-card relative overflow-hidden border-emerald-500/30">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11.5px] font-bold text-muted-foreground uppercase tracking-wider">
                Net Annual Procurement Savings
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[28px] font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400 leading-none">
                  +€ {(summary.netAnnualSavings / 1000).toLocaleString()}k
                </span>
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-md flex items-center gap-0.5">
                  <ArrowUpRight className="h-3 w-3" /> +{summary.netSavingsPercentage}%
                </span>
              </div>
              <div className="mt-3 text-[11px] text-muted-foreground">
                <span className="text-foreground font-semibold">Net program savings</span> achieved vs initial client target budgets
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-500/15 text-emerald-600">
              <TrendingUp className="h-5 w-5" />
            </div>
          </div>
        </Card>

        {/* KPI 4: Sourcing Allocation Health */}
        <Card className="p-5 border-border shadow-xs rounded-xl bg-card relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11.5px] font-bold text-muted-foreground uppercase tracking-wider">
                Portfolio Savings Health
              </p>
              <div className="mt-2 flex items-baseline gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" />
                  <span className="text-[20px] font-extrabold text-foreground">{summary.projectsWithSavingsCount}</span>
                  <span className="text-[11px] text-muted-foreground font-medium">with Savings</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-amber-500" />
                  <span className="text-[20px] font-extrabold text-foreground">{summary.projectsWithOverrunCount}</span>
                  <span className="text-[11px] text-muted-foreground font-medium">Overrun</span>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 border-emerald-500/20 font-bold py-0">
                  {summary.awardedProjectsCount} Awarded
                </Badge>
                <Badge variant="outline" className="text-[10px] bg-blue-500/10 text-blue-600 border-blue-500/20 font-bold py-0">
                  {summary.ruleBasedProjectsCount} Rule Alloc.
                </Badge>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-500">
              <Award className="h-5 w-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* ========================================================================= */}
      {/* 2. DEPARTMENTAL SAVINGS BREAKDOWN STRIP                                   */}
      {/* ========================================================================= */}
      <Card className="p-4 mb-6 border-border/80 bg-muted/20 rounded-xl shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2.5 border-b border-border/50">
          <div>
            <h4 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Annual Savings by Procurement Department (Foto de Ahorros por Departamento)
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Cumulative financial savings achieved by each commodity team across the entire 2026/2027 tower sourcing portfolio.
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md">
              Total Sourcing Savings: +€ {(summary.netAnnualSavings / 1000).toLocaleString()}k
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-3">
          {/* Steel Department */}
          <div className="p-3 bg-card border border-border/60 rounded-lg">
            <div className="flex items-center gap-1.5 text-muted-foreground text-[10.5px] font-bold uppercase tracking-wider">
              <Layers className="h-3.5 w-3.5 text-blue-500" />
              <span>Steel Plates</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[17px] font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                +€ {(summary.departmentalSavings.steel / 1000).toLocaleString()}k
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground block mt-0.5">Heavy plate framework index</span>
          </div>

          {/* Flanges Department */}
          <div className="p-3 bg-card border border-border/60 rounded-lg">
            <div className="flex items-center gap-1.5 text-muted-foreground text-[10.5px] font-bold uppercase tracking-wider">
              <Disc className="h-3.5 w-3.5 text-purple-500" />
              <span>Flanges & Door Frames</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[17px] font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                +€ {(summary.departmentalSavings.flanges / 1000).toLocaleString()}k
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground block mt-0.5">Ring forged volume rebate</span>
          </div>

          {/* Internals Department */}
          <div className="p-3 bg-card border border-border/60 rounded-lg">
            <div className="flex items-center gap-1.5 text-muted-foreground text-[10.5px] font-bold uppercase tracking-wider">
              <Package className="h-3.5 w-3.5 text-cyan-500" />
              <span>Internal Components</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[17px] font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                +€ {(summary.departmentalSavings.internals / 1000).toLocaleString()}k
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground block mt-0.5">Bundled ladders, lift & platforms</span>
          </div>

          {/* Conversion Department */}
          <div className="p-3 bg-card border border-border/60 rounded-lg">
            <div className="flex items-center gap-1.5 text-muted-foreground text-[10.5px] font-bold uppercase tracking-wider">
              <Factory className="h-3.5 w-3.5 text-amber-500" />
              <span>Tower Conversion</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[17px] font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                +€ {(summary.departmentalSavings.conversion / 1000).toLocaleString()}k
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground block mt-0.5">Shell fabrication tender</span>
          </div>

          {/* Logistics Department */}
          <div className="p-3 bg-card border border-border/60 rounded-lg">
            <div className="flex items-center gap-1.5 text-muted-foreground text-[10.5px] font-bold uppercase tracking-wider">
              <Truck className="h-3.5 w-3.5 text-orange-500" />
              <span>Tower Logistics</span>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[17px] font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                +€ {(summary.departmentalSavings.logistics / 1000).toLocaleString()}k
              </span>
            </div>
            <span className="text-[10px] text-muted-foreground block mt-0.5">Optimized port & rail transit</span>
          </div>
        </div>
      </Card>

      {/* ========================================================================= */}
      {/* 3. NAVIGATION TABS                                                        */}
      {/* ========================================================================= */}
      <div className="w-full">
        <div className="flex h-10 items-center rounded-lg bg-muted p-1 text-muted-foreground mb-6 w-full sm:w-[720px]">
          <button
            onClick={() => handleTabChange("consolidated")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "consolidated" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-primary" />
              Project Cost Control Matrix
            </span>
          </button>
          <button
            onClick={() => handleTabChange("overview")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "overview" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <Coins className="h-3.5 w-3.5 text-chart-3" />
              Spend & Cashflow Forecast
            </span>
          </button>
          <button
            onClick={() => handleTabChange("salesForecast")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "salesForecast" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Sales Calc & Margin Planner
            </span>
          </button>
          <button
            onClick={() => handleTabChange("fx")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "fx" ? "bg-card text-foreground shadow-xs font-bold" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1.5">
              <RefreshCw className="h-3.5 w-3.5" />
              FX Hedging & Risk
            </span>
          </button>
        </div>

        {/* ========================================================================= */}
        {/* TAB 1: CONSOLIDATED PROJECT COST CONTROL MATRIX                          */}
        {/* ========================================================================= */}
        {tab === "consolidated" && (
          <div className="space-y-4">
            {/* Filter and Search Bar */}
            <Card className="p-4 border-border bg-card rounded-xl shadow-xs">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                {/* Search Input */}
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search by project, country, tower model, supplier..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 pl-8 text-xs bg-background"
                  />
                </div>

                {/* Status Segmentation Pills (Awarded vs Rule-Based vs Open) */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase mr-1 flex items-center gap-1">
                    <Filter className="h-3 w-3" /> Status:
                  </span>
                  <button
                    onClick={() => setStatusFilter("ALL")}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all ${
                      statusFilter === "ALL"
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted"
                    }`}
                  >
                    All ({projects.length})
                  </button>
                  <button
                    onClick={() => setStatusFilter("AWARDED")}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all flex items-center gap-1 ${
                      statusFilter === "AWARDED"
                        ? "bg-emerald-600 text-white border-emerald-600 font-bold"
                        : "bg-background text-emerald-600 dark:text-emerald-400 border-border hover:bg-muted"
                    }`}
                  >
                    <Award className="h-3 w-3" /> Awarded ({summary.awardedProjectsCount})
                  </button>
                  <button
                    onClick={() => setStatusFilter("RULES")}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all flex items-center gap-1 ${
                      statusFilter === "RULES"
                        ? "bg-blue-600 text-white border-blue-600 font-bold"
                        : "bg-background text-blue-600 dark:text-blue-400 border-border hover:bg-muted"
                    }`}
                  >
                    <ClipboardList className="h-3 w-3" /> Allocation Rules ({summary.ruleBasedProjectsCount})
                  </button>
                  <button
                    onClick={() => setStatusFilter("OPEN")}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all flex items-center gap-1 ${
                      statusFilter === "OPEN"
                        ? "bg-amber-600 text-white border-amber-600 font-bold"
                        : "bg-background text-amber-600 dark:text-amber-400 border-border hover:bg-muted"
                    }`}
                  >
                    <Clock className="h-3 w-3" /> Open RFQ ({projects.filter(p => p.allocationType === "OpenRFQ").length})
                  </button>
                </div>

                {/* Savings Filter */}
                <div className="flex items-center gap-1.5 border-t lg:border-t-0 lg:border-l border-border pt-2 lg:pt-0 lg:pl-3">
                  <span className="text-[11px] font-bold text-muted-foreground uppercase mr-1">Savings:</span>
                  <button
                    onClick={() => setSavingsFilter("ALL")}
                    className={`px-2 py-0.5 text-xs rounded border ${savingsFilter === "ALL" ? "bg-muted text-foreground font-bold" : "text-muted-foreground border-transparent"}`}
                  >
                    All
                  </button>
                  <button
                    onClick={() => setSavingsFilter("SAVINGS")}
                    className={`px-2 py-0.5 text-xs rounded border flex items-center gap-1 ${savingsFilter === "SAVINGS" ? "bg-emerald-500/15 text-emerald-600 border-emerald-500/30 font-bold" : "text-muted-foreground border-transparent"}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> With Savings ({summary.projectsWithSavingsCount})
                  </button>
                  <button
                    onClick={() => setSavingsFilter("OVERRUN")}
                    className={`px-2 py-0.5 text-xs rounded border flex items-center gap-1 ${savingsFilter === "OVERRUN" ? "bg-amber-500/15 text-amber-600 border-amber-500/30 font-bold" : "text-muted-foreground border-transparent"}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" /> Overruns ({summary.projectsWithOverrunCount})
                  </button>
                </div>
              </div>
            </Card>

            {/* Main Projects Table */}
            <Card className="p-0 border-border bg-card rounded-xl shadow-xs overflow-hidden">
              <div className="px-5 py-3.5 border-b border-border bg-muted/20 flex justify-between items-center">
                <div>
                  <h3 className="text-sm font-bold text-foreground">Consolidated Multi-Tier Project Sourcing Matrix</h3>
                  <p className="text-[11px] text-muted-foreground">
                    Click any project row to drill down into detailed Steel, Conversion, Flanges, Internals breakdown, Logistics, Risks and Savings Rationale.
                  </p>
                </div>
                <div className="text-xs text-muted-foreground font-medium">
                  Showing <span className="font-bold text-foreground">{filteredProjects.length}</span> of {projects.length} projects
                </div>
              </div>

              <div className="overflow-x-auto">
                <Table className="text-[12.5px] w-full border-collapse">
                  <TableHeader className="bg-muted/40">
                    <TableRow className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                      <TableHead className="w-8 px-2 py-2.5 text-center"></TableHead>
                      <TableHead className="px-4 py-2.5 font-bold">Project / Location</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Model / WTG</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Sourcing Type</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Target Budget</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Committed Cost</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Net Savings / Variance</TableHead>
                      <TableHead className="px-3 py-2.5 font-bold">Savings Diagnostic</TableHead>
                      <TableHead className="px-4 py-2.5 font-bold text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProjects.map((p) => {
                      const isExpanded = !!expandedProjects[p.id];

                      return (
                        <Fragment key={p.id}>
                          {/* Main Row */}
                          <TableRow className="border-t border-border hover:bg-muted/30 transition-colors">
                            <TableCell className="px-2 py-3 text-center cursor-pointer" onClick={() => toggleProjectExpansion(p.id)}>
                              {isExpanded ? (
                                <ChevronUp className="h-4 w-4 text-primary mx-auto" />
                              ) : (
                                <ChevronDown className="h-4 w-4 text-muted-foreground mx-auto" />
                              )}
                            </TableCell>

                            {/* Project Name & Country */}
                            <TableCell className="px-4 py-3 cursor-pointer" onClick={() => toggleProjectExpansion(p.id)}>
                              <div className="font-bold text-foreground hover:text-primary transition-colors flex items-center gap-1.5">
                                <span>{p.countryFlag}</span>
                                <span>{p.name}</span>
                              </div>
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                {p.country} · {p.region}
                              </div>
                            </TableCell>

                            {/* Model & Qty */}
                            <TableCell className="px-3 py-3">
                              <div className="font-mono font-semibold text-foreground text-xs">{p.towerModel}</div>
                              <div className="text-[10.5px] font-bold text-primary">{p.towersQty} WTG ({p.hubHeight})</div>
                            </TableCell>

                            {/* Sourcing Allocation Type (DIFERENCIAR AWARDED DE REGLAS DE ALLOCATION) */}
                            <TableCell className="px-3 py-3">
                              {p.allocationType === "Awarded" ? (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10.5px] font-bold gap-1 py-0.5">
                                  <Award className="h-3 w-3" /> Awarded
                                </Badge>
                              ) : p.allocationType === "AllocationRules" ? (
                                <Badge className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30 text-[10.5px] font-bold gap-1 py-0.5">
                                  <ClipboardList className="h-3 w-3" /> Allocation Rule
                                </Badge>
                              ) : (
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10.5px] font-bold gap-1 py-0.5">
                                  <Clock className="h-3 w-3" /> Under Tender
                                </Badge>
                              )}
                              {p.signedBy && (
                                <span className="block text-[9.5px] text-muted-foreground mt-0.5 truncate max-w-[130px]">
                                  {p.signedBy}
                                </span>
                              )}
                            </TableCell>

                            {/* Target Budget */}
                            <TableCell className="px-3 py-3 font-mono">
                              <div className="font-bold text-foreground">€ {(p.targetBudgetPerTower / 1000).toFixed(0)}k <span className="text-[10px] text-muted-foreground">/wtg</span></div>
                              <div className="text-[10px] text-muted-foreground">€ {(p.targetBudgetTotalProject / 1000000).toFixed(2)}M tot</div>
                            </TableCell>

                            {/* Actual Cost */}
                            <TableCell className="px-3 py-3 font-mono">
                              <div className="font-bold text-foreground">€ {(p.actualTotalCostPerTower / 1000).toFixed(0)}k <span className="text-[10px] text-muted-foreground">/wtg</span></div>
                              <div className="text-[10px] text-muted-foreground">€ {(p.actualTotalCostProject / 1000000).toFixed(2)}M tot</div>
                            </TableCell>

                            {/* Net Savings / Variance */}
                            <TableCell className="px-3 py-3">
                              {p.hasSavings ? (
                                <div>
                                  <div className="text-emerald-600 dark:text-emerald-400 font-extrabold font-mono text-xs flex items-center gap-1">
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                    +€ {(p.savingsPerTower / 1000).toFixed(0)}k/wtg
                                  </div>
                                  <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                                    +€ {(p.savingsTotalProject / 1000).toLocaleString()}k (+{p.savingsPercentage}%)
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="text-danger font-extrabold font-mono text-xs flex items-center gap-1">
                                    <ArrowDownRight className="h-3.5 w-3.5" />
                                    -€ {(Math.abs(p.savingsPerTower) / 1000).toFixed(0)}k/wtg
                                  </div>
                                  <div className="text-[10px] font-bold text-danger font-mono">
                                    -€ {(Math.abs(p.savingsTotalProject) / 1000).toLocaleString()}k ({p.savingsPercentage}%)
                                  </div>
                                </div>
                              )}
                            </TableCell>

                            {/* Savings Diagnostic / Rationale */}
                            <TableCell className="px-3 py-3">
                              {p.hasSavings ? (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded">
                                  <Check className="h-3 w-3" /> Baseline Met
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded">
                                  <AlertTriangle className="h-3 w-3 text-amber-500" /> Overrun: {p.overrunCategory}
                                </span>
                              )}
                            </TableCell>

                            {/* Actions */}
                            <TableCell className="px-4 py-3 text-right">
                              {p.allocationType !== "Awarded" ? (
                                <Button
                                  size="sm"
                                  onClick={() => handlePORelease(p.id, p.name)}
                                  className="h-7 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md"
                                >
                                  <Lock className="h-3 w-3 mr-1" /> Authorize PO
                                </Button>
                              ) : (
                                <Badge className="bg-muted text-muted-foreground border-0 text-[10.5px] font-medium">
                                  Locked
                                </Badge>
                              )}
                            </TableCell>
                          </TableRow>

                          {/* ========================================================================= */}
                          {/* EXPANDED VIEW: COMPLETE 4 MODULES BREAKDOWN + LOGISTICS + RISKS           */}
                          {/* ========================================================================= */}
                          {isExpanded && (
                            <TableRow className="bg-muted/15 border-t border-b border-border/80">
                              <TableCell colSpan={9} className="px-6 py-4">
                                <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm animate-fadeIn">
                                  {/* Overrun Rationale Banner (DETECTAR EN CUALES NO HAY AHORROS Y POR QUÉ) */}
                                  {!p.hasSavings && p.overrunReason && (
                                    <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-3">
                                      <div className="p-1.5 bg-amber-500/20 text-amber-600 rounded">
                                        <AlertTriangle className="h-4 w-4" />
                                      </div>
                                      <div className="flex-1">
                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
                                            Cost Overrun Diagnostic (Por qué no hay ahorro):
                                          </span>
                                          <Badge className="bg-amber-500/20 text-amber-700 dark:text-amber-300 border-0 text-[10px] font-bold">
                                            {p.overrunCategory}
                                          </Badge>
                                        </div>
                                        <p className="text-xs text-foreground/90 mt-1 leading-relaxed">
                                          {p.overrunReason}
                                        </p>
                                      </div>
                                    </div>
                                  )}

                                  {/* Header info */}
                                  <div className="flex justify-between items-center border-b border-border/60 pb-3">
                                    <div className="flex items-center gap-2">
                                      <h4 className="text-sm font-bold text-foreground">
                                        Full Sourcing Financial Breakdown: {p.name}
                                      </h4>
                                      <span className="text-xs text-muted-foreground font-mono">
                                        ({p.towersQty} WTG · {p.towerModel})
                                      </span>
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      Total Delivered Cost: <span className="font-mono font-bold text-foreground">€ {p.actualTotalCostPerTower.toLocaleString()} / tower</span> (Project: <span className="font-mono font-bold text-foreground">€ {(p.actualTotalCostProject / 1000000).toFixed(2)}M</span>)
                                    </div>
                                  </div>

                                  {/* The 4 Modules Grid */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                    {/* 1. STEEL MODULE */}
                                    <div className="border border-border/80 rounded-xl p-4 bg-muted/20 space-y-3">
                                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                        <div className="flex items-center gap-1.5">
                                          <Layers className="h-4 w-4 text-blue-500" />
                                          <span className="text-xs font-bold text-foreground uppercase tracking-wider">Steel Plates (Chapa)</span>
                                        </div>
                                        <Badge className="bg-blue-500/10 text-blue-500 border-0 text-[9px] font-mono">
                                          {p.steel.currency}
                                        </Badge>
                                      </div>

                                      <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Total Plate Cost:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.steel.totalCostProject.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Cost per Tower:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.steel.costPerTower.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-1.5 border-t border-border/40">
                                          <span className="text-muted-foreground">Price / Ton:</span>
                                          <span className="font-mono font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded text-[11px]">
                                            € {p.steel.pricePerTon} / t
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Plate Weight / Tower:</span>
                                          <span className="font-mono font-semibold text-foreground">
                                            {p.steel.weightPerTowerTons} t <span className="text-[10px] text-muted-foreground font-normal">(Gross: {p.steel.grossWeightPerTowerTons} t)</span>
                                          </span>
                                        </div>
                                        <div className="pt-2 border-t border-border/40">
                                          <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Assigned Supplier:</span>
                                          <span className="font-bold text-foreground block text-xs">{p.steel.provider}</span>
                                          <span className="font-mono text-[10px] text-muted-foreground block">{p.steel.contractId}</span>
                                          <span className="text-[10px] text-muted-foreground block mt-0.5">{p.steel.steelGrade}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* 2. FLANGES MODULE */}
                                    <div className="border border-border/80 rounded-xl p-4 bg-muted/20 space-y-3">
                                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                        <div className="flex items-center gap-1.5">
                                          <Disc className="h-4 w-4 text-purple-500" />
                                          <span className="text-xs font-bold text-foreground uppercase tracking-wider">Flanges & Rings</span>
                                        </div>
                                        <Badge className="bg-purple-500/10 text-purple-500 border-0 text-[9px] font-mono">
                                          {p.flanges.currency}
                                        </Badge>
                                      </div>

                                      <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Total Flanges Cost:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.flanges.totalCostProject.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Cost per Tower:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.flanges.costPerTower.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between items-center pt-1.5 border-t border-border/40">
                                          <span className="text-muted-foreground">Price / Ton:</span>
                                          <span className="font-mono font-bold text-purple-600 dark:text-purple-400 bg-purple-500/10 px-1.5 py-0.5 rounded text-[11px]">
                                            € {p.flanges.pricePerTon} / t
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Weight per Tower:</span>
                                          <span className="font-mono font-semibold text-foreground">
                                            {p.flanges.weightPerTowerTons} t <span className="text-[10px] text-muted-foreground font-normal">({p.flanges.flangeRingsQty} rings set)</span>
                                          </span>
                                        </div>
                                        <div className="pt-2 border-t border-border/40">
                                          <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Assigned Supplier:</span>
                                          <span className="font-bold text-foreground block text-xs">{p.flanges.provider}</span>
                                          <span className="font-mono text-[10px] text-muted-foreground block">{p.flanges.contractId}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* 3. CONVERSION (PURE FABRICATION ONLY) */}
                                    <div className="border border-border/80 rounded-xl p-4 bg-muted/20 space-y-3">
                                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                        <div className="flex items-center gap-1.5">
                                          <Factory className="h-4 w-4 text-amber-500" />
                                          <span className="text-xs font-bold text-foreground uppercase tracking-wider">Conversion (Pure Fab Only)</span>
                                        </div>
                                        <Badge className="bg-amber-500/10 text-amber-600 border-0 text-[9px] font-bold">
                                          {p.conversion.status}
                                        </Badge>
                                      </div>

                                      <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Cost per Tower (Only):</span>
                                          <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-[13px]">
                                            € {p.conversion.costPerTowerOnly.toLocaleString()}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Total Project (Only):</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.conversion.totalCostProjectOnly.toLocaleString()}</span>
                                        </div>
                                        <div className="pt-2 border-t border-border/40">
                                          <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Assigned Manufacturer:</span>
                                          <span className="font-bold text-foreground block text-xs">{p.conversion.manufacturer}</span>
                                          <span className="text-[10.5px] text-muted-foreground block">{p.conversion.plantLocation}</span>
                                          <span className="font-mono text-[10px] text-muted-foreground block mt-0.5">{p.conversion.rfqId}</span>
                                        </div>
                                        <p className="text-[10px] text-muted-foreground italic leading-tight pt-1">
                                          *Strictly fabrication work (cutting, bending, welding, blasting, painting & QC). Excludes logistics.
                                        </p>
                                      </div>
                                    </div>

                                    {/* 4. TOWER LOGISTICS */}
                                    <div className="border border-border/80 rounded-xl p-4 bg-muted/20 space-y-3">
                                      <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                        <div className="flex items-center gap-1.5">
                                          <Truck className="h-4 w-4 text-orange-500" />
                                          <span className="text-xs font-bold text-foreground uppercase tracking-wider">Tower Logistics</span>
                                        </div>
                                        <Badge className="bg-orange-500/10 text-orange-600 border-0 text-[9px] font-mono">
                                          EUR
                                        </Badge>
                                      </div>

                                      <div className="space-y-2 text-xs">
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Freight per Tower:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.logistics.costPerTower.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-muted-foreground">Total Project Freight:</span>
                                          <span className="font-mono font-bold text-foreground">€ {p.logistics.totalProjectCost.toLocaleString()}</span>
                                        </div>
                                        <div className="pt-2 border-t border-border/40">
                                          <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Logistics Provider:</span>
                                          <span className="font-bold text-foreground block text-xs">{p.logistics.provider}</span>
                                          <span className="text-[10.5px] text-muted-foreground block mt-0.5">{p.logistics.scope}</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  {/* INTERNALS DETAILED BREAKDOWN (COSTE DE C/U, LOGISTICA DE C/U, PROVEEDOR, MONEDA) */}
                                  <div className="border border-border/80 rounded-xl p-4 bg-muted/20">
                                    <div className="flex items-center justify-between mb-3">
                                      <div className="flex items-center gap-2">
                                        <Package className="h-4 w-4 text-cyan-500" />
                                        <h5 className="text-xs font-bold text-foreground uppercase tracking-wider">
                                          Tower Internals: Component-by-Component Financial Breakdown
                                        </h5>
                                      </div>
                                      <div className="text-xs font-mono font-bold text-foreground">
                                        Total Internals: € {p.internals.totalInternalsCostPerTower.toLocaleString()} / tower (Total: € {p.internals.totalProjectCost.toLocaleString()})
                                      </div>
                                    </div>

                                    <Table className="text-xs border">
                                      <TableHeader className="bg-muted/50">
                                        <TableRow className="text-[10.5px] uppercase text-muted-foreground">
                                          <TableHead className="font-bold">Component Name</TableHead>
                                          <TableHead className="font-bold">Assigned Supplier</TableHead>
                                          <TableHead className="font-bold text-right">Equipment Cost (€)</TableHead>
                                          <TableHead className="font-bold text-right">Component Logistics (€)</TableHead>
                                          <TableHead className="font-bold text-center">Currency</TableHead>
                                          <TableHead className="font-bold text-right">Total Line Item (€)</TableHead>
                                        </TableRow>
                                      </TableHeader>
                                      <TableBody>
                                        {p.internals.components.map((c) => (
                                          <TableRow key={c.id} className="hover:bg-muted/30">
                                            <TableCell className="font-semibold text-foreground py-2">{c.name}</TableCell>
                                            <TableCell className="text-muted-foreground py-2">{c.provider}</TableCell>
                                            <TableCell className="font-mono text-right py-2">€ {c.componentCost.toLocaleString()}</TableCell>
                                            <TableCell className="font-mono text-right text-orange-600 dark:text-orange-400 py-2">
                                              +€ {c.logisticsCost.toLocaleString()}
                                            </TableCell>
                                            <TableCell className="text-center py-2">
                                              <Badge variant="outline" className="font-mono text-[9px] px-1.5 py-0">
                                                {c.currency} {c.currency !== "EUR" && `(FX: ${c.fxRateToEur})`}
                                              </Badge>
                                            </TableCell>
                                            <TableCell className="font-mono font-bold text-right py-2 text-foreground">
                                              € {(c.componentCost + c.logisticsCost).toLocaleString()}
                                            </TableCell>
                                          </TableRow>
                                        ))}
                                        <TableRow className="bg-muted/40 font-bold border-t">
                                          <TableCell colSpan={2} className="py-2 text-foreground">Internals Subtotals & Freight</TableCell>
                                          <TableCell className="font-mono text-right py-2">€ {p.internals.totalEquipmentCostPerTower.toLocaleString()}</TableCell>
                                          <TableCell className="font-mono text-right text-orange-600 dark:text-orange-400 py-2">
                                            € {p.internals.totalLogisticsCostPerTower.toLocaleString()}
                                          </TableCell>
                                          <TableCell></TableCell>
                                          <TableCell className="font-mono font-extrabold text-right py-2 text-primary">
                                            € {p.internals.totalInternalsCostPerTower.toLocaleString()}
                                          </TableCell>
                                        </TableRow>
                                      </TableBody>
                                    </Table>
                                  </div>

                                  {/* RISKS AND OPPORTUNITIES (RIESGOS Y OPORTUNIDADES) */}
                                  {p.risksAndOpportunities && p.risksAndOpportunities.length > 0 && (
                                    <div className="border border-border/80 rounded-xl p-4 bg-muted/20 space-y-2.5">
                                      <h5 className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                                        <ShieldCheck className="h-4 w-4 text-emerald-500" />
                                        Financial Risks & Commercial Opportunities (Riesgos y Oportunidades)
                                      </h5>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {p.risksAndOpportunities.map((ro, i) => (
                                          <div
                                            key={i}
                                            className={`p-3 rounded-lg border text-xs ${
                                              ro.type === "risk"
                                                ? "bg-danger-bg/20 border-danger/30 text-foreground"
                                                : "bg-emerald-500/10 border-emerald-500/30 text-foreground"
                                            }`}
                                          >
                                            <div className="flex items-center justify-between mb-1">
                                              <span className="font-bold flex items-center gap-1">
                                                {ro.type === "risk" ? (
                                                  <AlertCircle className="h-3.5 w-3.5 text-danger" />
                                                ) : (
                                                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                                                )}
                                                {ro.title}
                                              </span>
                                              <span
                                                className={`font-mono font-bold ${
                                                  ro.type === "risk" ? "text-danger" : "text-emerald-600 dark:text-emerald-400"
                                                }`}
                                              >
                                                {ro.impactEur > 0 ? `+€ ${ro.impactEur.toLocaleString()}` : `-€ ${Math.abs(ro.impactEur).toLocaleString()}`}
                                              </span>
                                            </div>
                                            <p className="text-[11px] text-muted-foreground">{ro.description}</p>
                                            {ro.mitigationOrAction && (
                                              <div className="mt-1.5 text-[10.5px] text-foreground font-medium bg-background/60 p-1.5 rounded">
                                                <span className="font-bold">Mitigation Action:</span> {ro.mitigationOrAction}
                                              </div>
                                            )}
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
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: OVERVIEW & CASHFLOW FORECAST                                       */}
        {/* ========================================================================= */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card className="xl:col-span-2 p-5 border-border rounded-xl shadow-xs bg-card">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-[15px] font-bold text-foreground">
                    Spend Over Time & Multi-Milestone Sourcing
                  </h3>
                  <p className="text-[12px] text-muted-foreground mt-0.5">
                    Planned vs committed cashflow for 2026/2027 manufacturing releases (M€)
                  </p>
                </div>
                <Badge variant="outline" className="text-xs">
                  Updated Today
                </Badge>
              </div>

              <div className="h-[280px] w-full">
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
                        borderRadius: "8px",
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

            <Card className="p-5 border-border rounded-xl shadow-xs bg-card">
              <h3 className="text-[15px] font-bold text-foreground">Active Financial Sourcing Alerts</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">High-priority cost & margin triggers</p>

              <div className="mt-4 space-y-3">
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs space-y-1">
                  <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" /> Vardar Wind Overrun Alert
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Project exceeds initial target budget by -5.0% (-€140k) due to spot Turkish plate and Balkan transit tolls.
                  </p>
                </div>
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs space-y-1">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" /> Wilfersdorf Savings Locked
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Titan Wind quotation confirmed +€196k savings vs target budget. Production slot secured in W46 2026.
                  </p>
                </div>
                <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-lg text-xs space-y-1">
                  <div className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" /> CBAM Exemption Verified
                  </div>
                  <p className="text-muted-foreground text-[11px]">
                    Celada Fusión 100% domestic Spanish sourcing eliminates EU carbon boundary import tariffs.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: SALES CALCULATION & MARGIN PLANNER                                 */}
        {/* ========================================================================= */}
        {tab === "salesForecast" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 border-border bg-card rounded-xl shadow-xs">
              <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                <Calculator className="h-4 w-4 text-primary" />
                Sales Calculation Manual Sheet Planner
              </h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">
                Simulate base variables, steel spot rates and net manufacturing margin
              </p>

              <div className="mt-4 space-y-3.5 text-xs">
                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Select Active Project</label>
                  <select
                    value={activeCalcProjectName}
                    onChange={(e) => setActiveCalcProjectName(e.target.value)}
                    className="w-full mt-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold"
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
                    className="h-8 text-xs font-mono font-bold mt-1"
                  />
                </div>

                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Base Steel Price (€ / ton)</label>
                  <Input
                    type="number"
                    step="10"
                    value={baseSteelPrice}
                    onChange={(e) => setBaseSteelPrice(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs font-mono font-bold mt-1"
                  />
                </div>

                <div>
                  <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Logistics Multiplier</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={logisticsFactor}
                    onChange={(e) => setLogisticsFactor(parseFloat(e.target.value) || 0)}
                    className="h-8 text-xs font-mono font-bold mt-1"
                  />
                </div>

                <div className="p-3 bg-muted/40 rounded-lg space-y-2 pt-2 border border-border">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Sales Revenue:</span>
                    <span className="font-mono font-bold text-foreground">€ {calcSalesValue.toFixed(2)}M</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Estimated Total Cost:</span>
                    <span className="font-mono font-bold text-foreground">€ {computedTotalCost.toFixed(2)}M</span>
                  </div>
                  <div className="flex justify-between text-xs pt-1 border-t border-border">
                    <span className="font-bold text-foreground">Simulated Net Margin:</span>
                    <span className="font-mono font-extrabold text-emerald-600 text-[13px]">{estNetMargin.toFixed(1)}%</span>
                  </div>
                </div>

                <Button
                  onClick={() => toast.success("Sales calculation committed to official forecast model.")}
                  className="w-full h-8 text-xs font-bold bg-primary text-white"
                >
                  Apply to Official Forecast
                </Button>
              </div>
            </Card>

            <Card className="lg:col-span-2 p-5 border-border bg-card rounded-xl shadow-xs">
              <h3 className="text-[15px] font-bold text-foreground">Monthly Cash Flow Forecast Model</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">Projected revenue vs cost outflows</p>

              <div className="h-[280px] w-full mt-4">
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
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-card)",
                        borderColor: "var(--color-border)",
                        borderRadius: "8px",
                        fontSize: 12
                      }}
                    />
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
        {/* TAB 4: FX HEDGING & CURRENCY RISK                                         */}
        {/* ========================================================================= */}
        {tab === "fx" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="p-5 border-border bg-card rounded-xl shadow-xs">
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-primary animate-spin-slow" />
                  Real-Time Currency Feeds
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">Reference market rates against EUR</p>
                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground">USD / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-0.5">1.0820</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0">+0.04%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground">CNY (RMB) / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-0.5">7.8450</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0">-0.11%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground">SEK / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-0.5">11.450</p>
                    </div>
                    <Badge className="bg-emerald-500/10 text-emerald-600 border-0">-0.22%</Badge>
                  </div>
                </div>
              </Card>

              <Card className="lg:col-span-2 p-5 border-border bg-card rounded-xl shadow-xs">
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <Coins className="h-4.5 w-4.5 text-chart-3" />
                  Forward Currency Hedge Simulator
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">
                  Lock future exchange rates to protect tower procurement margins
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4 text-xs">
                  <div>
                    <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Target Project</label>
                    <select
                      value={calcProject}
                      onChange={(e) => setCalcProject(e.target.value)}
                      className="w-full mt-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold"
                    >
                      {projects.map(p => (
                        <option key={p.id} value={p.name}>{p.name} ({p.country})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Currency</label>
                    <select
                      value={calcCurrency}
                      onChange={(e) => setCalcCurrency(e.target.value)}
                      className="w-full mt-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="USD">USD (US Dollar)</option>
                      <option value="CNY">CNY (Chinese Yuan RMB)</option>
                      <option value="SEK">SEK (Swedish Krona)</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Exposure Amount ({calcCurrency})</label>
                    <Input
                      type="number"
                      value={calcAmount}
                      onChange={(e) => setCalcAmount(parseFloat(e.target.value) || 0)}
                      className="h-8 text-xs font-mono font-bold mt-1"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-muted-foreground uppercase text-[10.5px]">Maturity Quarter</label>
                    <select
                      value={calcMaturity}
                      onChange={(e) => setCalcMaturity(e.target.value)}
                      className="w-full mt-1 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="Q3 2026">Q3 2026</option>
                      <option value="Q4 2026">Q4 2026</option>
                      <option value="Q1 2027">Q1 2027</option>
                    </select>
                  </div>
                </div>

                <div className="mt-4 p-3 bg-muted/40 rounded-lg flex items-center justify-between border border-border">
                  <div className="text-xs">
                    <span className="text-muted-foreground">Locked Equivalent in EUR:</span>
                    <span className="font-mono font-bold text-foreground text-sm ml-2">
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
                      toast.success(`Forward contract ${newHedge.id} executed successfully.`);
                    }}
                    className="h-8 text-xs font-bold bg-primary text-white"
                  >
                    Execute Forward Hedge
                  </Button>
                </div>
              </Card>
            </div>

            {/* Active Hedges List */}
            <Card className="p-4 border-border bg-card rounded-xl shadow-xs">
              <h4 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">
                Active Forward Contracts Pool (Hedging Register)
              </h4>
              <Table className="text-xs">
                <TableHeader className="bg-muted/50">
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
                      <TableCell className="font-mono font-bold text-foreground">{h.id}</TableCell>
                      <TableCell className="font-semibold text-foreground">{h.project}</TableCell>
                      <TableCell className="text-muted-foreground">{h.bank}</TableCell>
                      <TableCell className="font-mono text-right">{h.notional.toLocaleString()}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="font-mono text-[9.5px]">{h.currency}</Badge>
                      </TableCell>
                      <TableCell className="font-mono font-bold text-right">€ {h.valueEur.toFixed(2)}M</TableCell>
                      <TableCell className="text-muted-foreground">{h.maturity}</TableCell>
                      <TableCell className="text-center">
                        <Badge className={`border-0 text-[10px] ${h.status === "Active" ? "bg-emerald-500/15 text-emerald-600 font-bold" : "bg-muted text-muted-foreground"}`}>
                          {h.status}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          </div>
        )}
      </div>
    </PageShell>
  );
}
