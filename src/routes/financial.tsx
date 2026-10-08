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
  Coins,
  TrendingUp,
  Wallet,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  TrendingDown,
  ShieldCheck,
  ArrowUpRight,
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
  FileSpreadsheet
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

// Types
interface ComponentBreakdown {
  budget: number;
  committed: number;
  provider: string;
  contractId: string;
  status: string;
}

interface ProjectBudget {
  name: string;
  country: string;
  towers: number;
  height: string;
  budget: number;
  committed: number;
  margin: number;
  targetMargin: number;
  status: "Released" | "Pending Release" | "Under Review";
  // Component details
  steel: ComponentBreakdown;
  flanges: ComponentBreakdown;
  internals: ComponentBreakdown;
  conversion: ComponentBreakdown;
  logistics: ComponentBreakdown;
  contingency: number;
}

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

// Extended dataset representing all projects with deep sub-component financials
const initialProjects: ProjectBudget[] = [
  {
    name: "Markbygden Ext.",
    country: "🇸🇪 SE",
    towers: 48,
    height: "150m",
    budget: 62.4,
    committed: 44.2,
    margin: 19.2,
    targetMargin: 17.0,
    status: "Released",
    steel: { budget: 22.1, committed: 20.5, provider: "ArcelorMittal", contractId: "CTR-2024-899-AM", status: "Delivered" },
    flanges: { budget: 3.1, committed: 3.1, provider: "Iraeta Flanges", contractId: "CTR-2024-301-IF", status: "Delivered" },
    internals: { budget: 14.8, committed: 11.2, provider: "WEC Towers", contractId: "CTR-2024-505-WEC", status: "Delivered" },
    conversion: { budget: 15.2, committed: 7.2, provider: "Torres del Norte SA", contractId: "RFQ-2024-001", status: "In Fabrication" },
    logistics: { budget: 7.2, committed: 2.2, provider: "Nordex Logistics", contractId: "CTR-2024-Log-99", status: "In Transit" },
    contingency: 3.0
  },
  {
    name: "Cádiz Offshore II",
    country: "🇪🇸 ES",
    towers: 22,
    height: "120m",
    budget: 48.2,
    committed: 32.1,
    margin: 17.5,
    targetMargin: 17.0,
    status: "Released",
    steel: { budget: 18.5, committed: 15.4, provider: "ThyssenKrupp", contractId: "CTR-2024-502-TK", status: "In Transit" },
    flanges: { budget: 2.2, committed: 2.2, provider: "Iraeta Flanges", contractId: "CTR-2024-302-IF", status: "Delivered" },
    internals: { budget: 9.2, committed: 8.5, provider: "Hailo Wind", contractId: "CTR-2024-118-HW", status: "Delivered" },
    conversion: { budget: 13.9, committed: 6.0, provider: "GRI Renewable", contractId: "RFQ-2024-004", status: "In Fabrication" },
    logistics: { budget: 4.4, committed: 0.0, provider: "DSV Transport", contractId: "CTR-2024-Log-12", status: "Pending" },
    contingency: 2.0
  },
  {
    name: "Aydın Wind Park",
    country: "🇹🇷 TR",
    towers: 36,
    height: "145m",
    budget: 38.5,
    committed: 28.9,
    margin: 15.8,
    targetMargin: 16.5,
    status: "Pending Release",
    steel: { budget: 12.2, committed: 11.8, provider: "Baosteel Corp", contractId: "CTR-2024-108-BS", status: "Delivered" },
    flanges: { budget: 1.8, committed: 1.8, provider: "FlangeCorp Ltd", contractId: "CTR-2024-114-FC", status: "Delivered" },
    internals: { budget: 11.4, committed: 10.0, provider: "Hailo Wind", contractId: "CTR-2024-119-HW", status: "In Transit" },
    conversion: { budget: 7.8, committed: 5.3, provider: "SinoTower Corp", contractId: "RFQ-2024-002", status: "Pending PO" },
    logistics: { budget: 5.3, committed: 0.0, provider: "Nordex Logistics", contractId: "CTR-2024-Log-45", status: "Pending" },
    contingency: 1.8
  },
  {
    name: "Brandenburg North",
    country: "🇩🇪 DE",
    towers: 60,
    height: "160m",
    budget: 58.0,
    committed: 58.0,
    margin: 18.9,
    targetMargin: 16.0,
    status: "Released",
    steel: { budget: 26.4, committed: 26.4, provider: "ArcelorMittal", contractId: "CTR-2024-899-AM", status: "Delivered" },
    flanges: { budget: 3.5, committed: 3.5, provider: "Iraeta Flanges", contractId: "CTR-2024-301-IF", status: "Delivered" },
    internals: { budget: 18.2, committed: 18.2, provider: "WEC Towers", contractId: "CTR-2024-505-WEC", status: "Delivered" },
    conversion: { budget: 9.9, committed: 9.9, provider: "Eurometal Towers", contractId: "RFQ-2024-003", status: "Delivered" },
    logistics: { budget: 13.4, committed: 13.4, provider: "DSV Transport", contractId: "CTR-2024-Log-15", status: "Delivered" },
    contingency: 2.0
  },
  {
    name: "Patagonia Sur",
    country: "🇦🇷 AR",
    towers: 28,
    height: "130m",
    budget: 41.4,
    committed: 19.1,
    margin: 18.5,
    targetMargin: 16.0,
    status: "Under Review",
    steel: { budget: 11.5, committed: 11.5, provider: "Acindar SA", contractId: "CTR-2024-802-AC", status: "Delivered" },
    flanges: { budget: 2.0, committed: 2.0, provider: "FlangeCorp Ltd", contractId: "CTR-2024-115-FC", status: "Delivered" },
    internals: { budget: 5.2, committed: 3.0, provider: "WEC Towers", contractId: "CTR-2024-506-WEC", status: "In Fabrication" },
    conversion: { budget: 20.3, committed: 2.6, provider: "SteelStructures LLC", contractId: "RFQ-2024-005", status: "Under Review" },
    logistics: { budget: 2.4, committed: 0.0, provider: "DSV Transport", contractId: "CTR-2024-Log-19", status: "Pending" },
    contingency: 2.0
  }
];

const initialHedges: HedgeContract[] = [
  {
    id: "FW-2026-004",
    project: "Aydın Wind Park",
    bank: "Deutsche Bank",
    currency: "TRY",
    notional: 50000000,
    strikeRate: 37.20,
    valueEur: 1.34,
    maturity: "Q4 2026",
    status: "Active"
  },
  {
    id: "FW-2026-005",
    project: "Patagonia Sur",
    bank: "Santander",
    currency: "USD",
    notional: 12000000,
    strikeRate: 1.09,
    valueEur: 11.01,
    maturity: "Q3 2026",
    status: "Active"
  },
  {
    id: "FW-2026-002",
    project: "Cádiz Offshore II",
    bank: "BNP Paribas",
    currency: "USD",
    notional: 8000000,
    strikeRate: 1.08,
    valueEur: 7.41,
    maturity: "Q2 2026",
    status: "Settled"
  }
];

// Graph Data for Overview
const cashflowData = [
  { month: "Jul", planned: 24.5, actual: 22.1 },
  { month: "Aug", planned: 28.0, actual: 26.4 },
  { month: "Sep", planned: 32.5, actual: 31.8 },
  { month: "Oct", planned: 38.0, actual: 36.2 },
  { month: "Nov", planned: 42.0, actual: 44.5 },
  { month: "Dec", planned: 48.0, actual: 47.1 }
];

export const Route = createFileRoute("/financial")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "overview"
    };
  },
  component: FinancialPage,
  head: () => ({
    meta: [
      { title: "Área Financiera — VEGA ERP" },
      { name: "description", content: "Control presupuestario, márgenes y riesgos de tipo de cambio." }
    ]
  })
});

function FinancialPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  // State Management
  const [projects, setProjects] = useState<ProjectBudget[]>(initialProjects);
  const [hedges, setHedges] = useState<HedgeContract[]>(initialHedges);
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({ "Aydın Wind Park": true });

  // FX Calculator State
  const [calcProject, setCalcProject] = useState("Aydın Wind Park");
  const [calcCurrency, setCalcCurrency] = useState("TRY");
  const [calcAmount, setCalcAmount] = useState(15000000);
  const [calcMaturity, setCalcMaturity] = useState("6 meses");

  // Sales Calculation Parameters (Editable)
  const [activeCalcProjectName, setActiveCalcProjectName] = useState("Aydın Wind Park");
  const [turbineSalesPrice, setTurbineSalesPrice] = useState(1.25); // M€ per turbine
  const [baseSteelPrice, setBaseSteelPrice] = useState(780); // € / ton
  const [logisticsFactor, setLogisticsFactor] = useState(1.05); // Multiplier
  const [inflationPercent, setInflationPercent] = useState(2.2); // %

  const activeProject = useMemo(() => {
    return projects.find(p => p.name === activeCalcProjectName) || projects[0];
  }, [projects, activeCalcProjectName]);

  // Sales Calculation Computed Formulas
  const calcTowersQty = activeProject.towers;
  const calcSalesValue = calcTowersQty * turbineSalesPrice; // M€
  const estSteelWeight = calcTowersQty * 82.5; // tons
  const computedSteelCost = (estSteelWeight * baseSteelPrice) / 1000000; // M€
  const computedLogisticsCost = activeProject.logistics.budget * logisticsFactor; // M€
  const estimatedCostTotal = (computedSteelCost + activeProject.flanges.budget + activeProject.internals.budget + activeProject.conversion.budget + computedLogisticsCost) * (1 + inflationPercent / 100);
  const estNetMargin = calcSalesValue > 0 ? ((calcSalesValue - estimatedCostTotal) / calcSalesValue) * 100 : 0;

  // Forecast curve generation based on turbine sales price
  const forecastChartData = useMemo(() => {
    const scaleFactor = calcSalesValue / 45.0; // base scale
    return [
      { month: "Jul", billing: 0.0, cost: 4.2 * scaleFactor, accumulatedCost: 4.2 * scaleFactor },
      { month: "Aug", billing: 10.0 * scaleFactor, cost: 6.8 * scaleFactor, accumulatedCost: 11.0 * scaleFactor },
      { month: "Sep", billing: 5.0 * scaleFactor, cost: 5.1 * scaleFactor, accumulatedCost: 16.1 * scaleFactor },
      { month: "Oct", billing: 15.0 * scaleFactor, cost: 8.4 * scaleFactor, accumulatedCost: 24.5 * scaleFactor },
      { month: "Nov", billing: 0.0, cost: 4.2 * scaleFactor, accumulatedCost: 28.7 * scaleFactor },
      { month: "Dec", billing: 15.0 * scaleFactor, cost: 4.7 * scaleFactor, accumulatedCost: 33.4 * scaleFactor }
    ];
  }, [calcSalesValue]);

  // Multi-Language Dictionary
  const dict = {
    es: {
      budgetDetails: "Presupuestos de Torres & Componentes",
      budgetSub: "Consolidación de costes directos por componente (Acero, Internos, Conversión, Logística)",
      hedgesList: "Historial de Instrumentos de Cobertura (Hedging)",
      hedgesSub: "Contratos de Forward activos y liquidados con bancos autorizados",
      calcTitle: "Simulador de Cobertura Forward (FX Hedge)",
      calcSub: "Bloquea tipos de cambio futuros para proteger el margen de fabricación",
      spotLabel: "Tasa Spot Actual",
      forwardLabel: "Tasa Forward Bloqueada",
      costLabel: "Coste Equivalente",
      savingsLabel: "Ahorro Estimado vs Caída 5%",
      executeBtn: "Ejecutar Cobertura Forward",
      releaseBtn: "Liberar Financieramente",
      contingency: "Contingencia",
      margin: "Margen Real",
      targetMargin: "Objetivo",
      status: "Estado",
      rateFeedTitle: "Feeds de Divisas en Tiempo Real",
      rateFeedSub: "Tipos de cambio de referencia frente al EUR",
      alertsTitle: "Alertas Financieras Activas",
      budgetConsumption: "Consumo Presupuestario",
      fxExposureProtected: "Riesgo Cubierto",
      fxUnprotected: "Exposición Abierta",
      fxTotal: "Riesgo Cambiario Bruto",
      salesCalcTitle: "Planificador de Sales Calculation (Manual Sheet)",
      salesCalcSub: "Introduzca variables base y simule costes de acero, logística y margen acumulado",
      commitForecastBtn: "Aplicar al Forecast Oficial",
      turbinePriceLabel: "Precio Turbina (M€)",
      steelBaseLabel: "Precio Acero Base (€/t)",
      logisticsFactorLabel: "Factor Logística",
      inflationLabel: "Ajuste Inflación (%)",
      computedSteelLabel: "Coste Acero Estimado",
      computedSalesLabel: "Ingreso de Venta Total",
      computedTotalCostLabel: "Coste Total Proyectado",
      computedMarginLabel: "Margen Neto Simulado",
      forecastTitle: "Forecast de Flujo de Caja Mensual",
      forecastSub: "Curva proyectada a 12 meses basada en hitos de fabricación y ventas comprometidas (M€)",
      billingLabel: "Facturación (Ingresos)",
      costLabelForecast: "Costes Planificados",
      accumCostLabel: "Coste Acumulado",
      consolidatedTitle: "Matriz Consolidada de Control Financiero",
      consolidatedSub: "Unificación analítica de presupuestos de compras por componente y contratos vigentes"
    },
    en: {
      budgetDetails: "Tower & Component Budgets",
      budgetSub: "Consolidation of direct costs per component (Steel, Internals, Conversion, Logistics)",
      hedgesList: "Hedging Instruments Log",
      hedgesSub: "Active and settled Forward contracts with authorized banks",
      calcTitle: "Forward Currency Hedge Simulator",
      calcSub: "Lock future exchange rates to protect manufacturing margin",
      spotLabel: "Current Spot Rate",
      forwardLabel: "Locked Forward Rate",
      costLabel: "Equivalent Cost",
      savingsLabel: "Estimated Savings vs 5% Drop",
      executeBtn: "Execute Forward Hedge",
      releaseBtn: "Release Budget / PO",
      contingency: "Contingency",
      margin: "Real Margin",
      targetMargin: "Target",
      status: "Status",
      rateFeedTitle: "Real-Time Exchange Rates",
      rateFeedSub: "Reference exchange rates vs EUR",
      alertsTitle: "Active Financial Alerts",
      budgetConsumption: "Budget Consumption",
      fxExposureProtected: "Hedged Exposure",
      fxUnprotected: "Open Exposure",
      fxTotal: "Gross Currency Risk",
      salesCalcTitle: "Sales Calculation Manual Sheet Planner",
      salesCalcSub: "Enter base variables and simulate steel costs, logistics multipliers, and target margins",
      commitForecastBtn: "Commit to Official Forecast",
      turbinePriceLabel: "Turbine Sales Price (M€)",
      steelBaseLabel: "Base Steel Price (€/t)",
      logisticsFactorLabel: "Logistics Factor",
      inflationLabel: "Inflation Adjustment (%)",
      computedSteelLabel: "Estimated Steel Cost",
      computedSalesLabel: "Total Sales Revenue",
      computedTotalCostLabel: "Projected Cost Total",
      computedMarginLabel: "Simulated Net Margin",
      forecastTitle: "Monthly Cash Flow Forecast Model",
      forecastSub: "12-month projected curve based on manufacturing milestones and committed billing (M€)",
      billingLabel: "Billing (Inflow)",
      costLabelForecast: "Cost Outflow",
      accumCostLabel: "Accumulated Costs",
      consolidatedTitle: "Consolidated Financial Control Matrix",
      consolidatedSub: "Analytical unification of component procurement budgets and supplier active contracts"
    }
  }[lang === "es" || lang === "en" ? lang : "es"];

  // FX Rates calculations
  const fxRates: Record<string, { spot: number; forwardMultiplier: number }> = {
    TRY: { spot: 36.42, forwardMultiplier: 1.039 },
    USD: { spot: 1.08, forwardMultiplier: 1.012 },
    SEK: { spot: 11.45, forwardMultiplier: 1.015 }
  };

  const spotRate = fxRates[calcCurrency]?.spot || 1.0;
  const forwardRate = spotRate * (fxRates[calcCurrency]?.forwardMultiplier || 1.0);
  const costEur = calcAmount / forwardRate;
  const dropSpotRate = spotRate * 1.05;
  const dropCostEur = calcAmount / dropSpotRate;
  const savings = Math.max(0, dropCostEur - costEur);

  // Tab Switcher
  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  // PO Release Action handler
  const handlePORelease = (projectName: string) => {
    setProjects(prev =>
      prev.map(p => (p.name === projectName ? { ...p, status: "Released" as const } : p))
    );
    toast.success(`¡Proyecto ${projectName} liberado financieramente! Órdenes de compra autorizadas.`);
  };

  // Commit simulator changes to local state
  const handleCommitForecast = () => {
    setProjects(prev =>
      prev.map(p => {
        if (p.name === activeCalcProjectName) {
          return {
            ...p,
            margin: Number(estNetMargin.toFixed(1)),
            budget: Number(estimatedCostTotal.toFixed(1))
          };
        }
        return p;
      })
    );
    toast.success(`¡Forecast actualizado con éxito para el proyecto ${activeCalcProjectName}!`);
  };

  // Add simulated hedge
  const handleExecuteHedge = () => {
    const newId = `FW-2026-${String(hedges.length + 1).padStart(3, "0")}`;
    const newHedge: HedgeContract = {
      id: newId,
      project: calcProject,
      bank: "Deutsche Bank",
      currency: calcCurrency,
      notional: calcAmount,
      strikeRate: Number(forwardRate.toFixed(4)),
      valueEur: Number(costEur.toFixed(2)) / 1000000,
      maturity: calcMaturity === "3 meses" ? "Q3 2026" : calcMaturity === "6 meses" ? "Q4 2026" : "Q2 2027",
      status: "Active"
    };

    setHedges([newHedge, ...hedges]);
    toast.success(`¡Contrato ${newId} ejecutado con éxito! Cobertura cargada al pool.`);
  };

  // Toggle Project Row Expansion
  const toggleProjectExpansion = (projectName: string) => {
    setExpandedProjects(prev => ({
      ...prev,
      [projectName]: !prev[projectName]
    }));
  };

  // Financial KPIs calculations
  const totalBudget = useMemo(() => projects.reduce((acc, p) => acc + p.budget, 0), [projects]);
  const totalCommitted = useMemo(() => projects.reduce((acc, p) => acc + p.committed, 0), [projects]);
  const avgMargin = useMemo(() => {
    const sum = projects.reduce((acc, p) => acc + p.margin, 0);
    return sum / projects.length;
  }, [projects]);

  const protectedExposure = useMemo(() => {
    return hedges.filter(h => h.status === "Active").reduce((acc, h) => acc + h.valueEur, 0);
  }, [hedges]);

  const grossExposure = 14.5;
  const openExposure = Math.max(0, grossExposure - protectedExposure);

  const fxDistData = [
    { name: dict.fxExposureProtected, val: Number(protectedExposure.toFixed(2)) },
    { name: dict.fxUnprotected, val: Number(openExposure.toFixed(2)) }
  ];

  return (
    <PageShell
      title={t("financial.title" as never)}
      subtitle={t("financial.subtitle" as never)}
      actions={
        <>
          <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] text-foreground hover:bg-muted font-semibold">
            <Download className="h-4 w-4" strokeWidth={1.75} /> {t("common.export")}
          </Button>
          <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px] text-white font-semibold">
            <FileBarChart className="h-4 w-4" strokeWidth={1.75} /> Audit Reports
          </Button>
        </>
      }
    >
      {/* 4 KPIs Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        {/* KPI 1: Total Budget */}
        <Card className="p-5 border-border shadow-[var(--shadow-sm)] rounded-xl bg-card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                {t("financial.kpi.totalBudget" as never)}
              </p>
              <p className="mt-2 text-[26px] font-semibold tracking-tight text-foreground leading-none">
                € {totalBudget.toFixed(1)}M
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-primary" />
                <span>{projects.length} active wind park projects</span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
              <Coins className="h-5 w-5 text-primary" strokeWidth={1.75} />
            </div>
          </div>
        </Card>

        {/* KPI 2: Committed Spend */}
        <Card className="p-5 border-border shadow-[var(--shadow-sm)] rounded-xl bg-card">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                {t("financial.kpi.committed" as never)}
              </p>
              <p className="mt-2 text-[26px] font-semibold tracking-tight text-foreground leading-none">
                € {totalCommitted.toFixed(1)}M
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Progress value={(totalCommitted / totalBudget) * 100} className="h-1.5 flex-1" />
                <span className="text-[11px] font-mono text-muted-foreground font-semibold">
                  {((totalCommitted / totalBudget) * 100).toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-chart-4/15 ml-3">
              <Wallet className="h-5 w-5 text-chart-4" strokeWidth={1.75} />
            </div>
          </div>
        </Card>

        {/* KPI 3: Average Margin */}
        <Card className="p-5 border-border shadow-[var(--shadow-sm)] rounded-xl bg-card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                {t("financial.kpi.margin" as never)}
              </p>
              <p className="mt-2 text-[26px] font-semibold tracking-tight text-foreground leading-none">
                {avgMargin.toFixed(1)}%
              </p>
              <div className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-success">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>+2.1% vs target</span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success-bg text-success">
              <TrendingUp className="h-5 w-5" strokeWidth={1.75} />
            </div>
          </div>
        </Card>

        {/* KPI 4: FX Risk Exposure */}
        <Card className="p-5 border-border shadow-[var(--shadow-sm)] rounded-xl bg-card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
                {t("financial.kpi.fxExposure" as never)}
              </p>
              <p className="mt-2 text-[26px] font-semibold tracking-tight text-foreground leading-none">
                € {openExposure.toFixed(1)}M
              </p>
              <div className="mt-3 flex items-center gap-1 text-[11px] text-warning font-semibold">
                <Lock className="h-3.5 w-3.5" />
                <span>€ {protectedExposure.toFixed(1)}M protected</span>
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning-bg text-warning">
              <RefreshCw className="h-5 w-5" strokeWidth={1.75} />
            </div>
          </div>
        </Card>
      </div>

      {/* Navigation tabs */}
      <div className="w-full">
        <div className="flex h-10 items-center rounded-lg bg-muted p-1 text-muted-foreground mb-6 w-full sm:w-[680px]">
          <button
            onClick={() => handleTabChange("overview")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "overview" ? "bg-card text-foreground shadow-[var(--shadow-sm)]" : "hover:text-foreground"
            }`}
          >
            {t("financial.tab.overview" as never)}
          </button>
          <button
            onClick={() => handleTabChange("salesForecast")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "salesForecast" ? "bg-card text-foreground shadow-[var(--shadow-sm)]" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {t("financial.tab.salesForecast" as never)}
            </span>
          </button>
          <button
            onClick={() => handleTabChange("consolidated")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "consolidated" ? "bg-card text-foreground shadow-[var(--shadow-sm)]" : "hover:text-foreground"
            }`}
          >
            <span className="flex items-center justify-center gap-1">
              <Layers className="h-3.5 w-3.5" />
              {t("financial.tab.consolidated" as never)}
            </span>
          </button>
          <button
            onClick={() => handleTabChange("fx")}
            className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === "fx" ? "bg-card text-foreground shadow-[var(--shadow-sm)]" : "hover:text-foreground"
            }`}
          >
            {t("financial.tab.fx" as never)}
          </button>
        </div>

        {/* Tab 1: Overview */}
        {tab === "overview" && (
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <Card className="xl:col-span-2 p-5 border-border rounded-xl shadow-[var(--shadow-sm)] bg-card">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="text-[15px] font-bold text-foreground">
                    {t("financial.spendOverTime" as never)}
                  </h3>
                  <p className="text-[12px] text-muted-foreground mt-0.5">
                    {t("financial.spendOverTime.sub" as never)}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary/40" /> Planned Budget
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-primary" /> Committed Spend
                  </span>
                </div>
              </div>
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={cashflowData} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="plannedColor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.1} />
                        <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="actualColor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: "var(--color-card)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 8,
                        fontSize: 12
                      }}
                    />
                    <Area type="monotone" dataKey="planned" stroke="var(--color-primary)" strokeWidth={1.5} strokeDasharray="4 4" fill="url(#plannedColor)" />
                    <Area type="monotone" dataKey="actual" stroke="var(--color-primary)" strokeWidth={2.5} fill="url(#actualColor)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)] bg-card">
              <h3 className="text-[15px] font-bold text-foreground">
                {t("financial.fxDistribution" as never)}
              </h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">
                {t("financial.fxDistribution.sub" as never)}
              </p>
              <div className="h-[210px] mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={fxDistData} margin={{ top: 5, right: 4, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--color-muted-foreground)" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip
                      cursor={{ fill: "var(--color-muted)" }}
                      contentStyle={{
                        background: "var(--color-card)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 8,
                        fontSize: 12
                      }}
                    />
                    <Bar dataKey="val" fill="var(--color-chart-3)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 text-[12px] text-center text-muted-foreground font-medium">
                Protected ratio: <span className="font-semibold text-success">{((protectedExposure / grossExposure) * 100).toFixed(1)}%</span> of total FX exposure
              </div>
            </Card>
          </div>
        )}

        {/* Tab 2: Sales & Forecast (NEW) */}
        {tab === "salesForecast" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Sales calculation manual sheet */}
            <Card className="lg:col-span-1 p-5 border-border bg-card rounded-xl shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-1.5">
                  <Calculator className="h-4.5 w-4.5 text-primary" />
                  {dict.salesCalcTitle}
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">{dict.salesCalcSub}</p>

                <div className="space-y-4 mt-5">
                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">Project</label>
                    <select
                      value={activeCalcProjectName}
                      onChange={(e) => setActiveCalcProjectName(e.target.value)}
                      className="w-full mt-1 rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold"
                    >
                      {projects.map(p => (
                        <option key={p.name} value={p.name}>{p.name} ({p.towers} towers)</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">{dict.turbinePriceLabel}</label>
                    <Input
                      type="number"
                      step="0.05"
                      value={turbineSalesPrice}
                      onChange={(e) => setTurbineSalesPrice(Number(e.target.value))}
                      className="mt-1 text-xs bg-background font-mono"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-muted-foreground uppercase">{dict.steelBaseLabel}</label>
                    <Input
                      type="number"
                      value={baseSteelPrice}
                      onChange={(e) => setBaseSteelPrice(Number(e.target.value))}
                      className="mt-1 text-xs bg-background font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">{dict.logisticsFactorLabel}</label>
                      <Input
                        type="number"
                        step="0.01"
                        value={logisticsFactor}
                        onChange={(e) => setLogisticsFactor(Number(e.target.value))}
                        className="mt-1 text-xs bg-background font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">{dict.inflationLabel}</label>
                      <Input
                        type="number"
                        step="0.1"
                        value={inflationPercent}
                        onChange={(e) => setInflationPercent(Number(e.target.value))}
                        className="mt-1 text-xs bg-background font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Calculated Outputs */}
              <div className="mt-6 pt-5 border-t border-border space-y-3 bg-muted/40 p-4 rounded-lg">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{dict.computedSalesLabel}:</span>
                  <span className="font-bold text-foreground font-mono">€ {calcSalesValue.toFixed(2)}M</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{dict.computedSteelLabel}:</span>
                  <span className="font-semibold text-foreground font-mono">€ {computedSteelCost.toFixed(3)}M</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">{dict.computedTotalCostLabel}:</span>
                  <span className="font-semibold text-foreground font-mono">€ {estimatedCostTotal.toFixed(2)}M</span>
                </div>
                <div className="flex items-center justify-between text-xs pt-2 border-t border-border/80">
                  <span className="font-bold text-foreground">{dict.computedMarginLabel}:</span>
                  <span className={`font-bold font-mono text-sm ${estNetMargin >= activeProject.targetMargin ? "text-success" : "text-danger"}`}>
                    {estNetMargin.toFixed(1)}%
                  </span>
                </div>
                <Button onClick={handleCommitForecast} className="w-full mt-4 text-xs bg-primary hover:bg-primary/90 text-white font-semibold shadow-sm">
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" /> {dict.commitForecastBtn}
                </Button>
              </div>
            </Card>

            {/* Forecast graph projection model */}
            <Card className="lg:col-span-2 p-5 border-border bg-card rounded-xl shadow-[var(--shadow-sm)] flex flex-col justify-between">
              <div>
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-1.5">
                  <Calendar className="h-4.5 w-4.5 text-chart-4" />
                  {dict.forecastTitle}
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">{dict.forecastSub}</p>

                <div className="h-[310px] mt-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecastChartData} margin={{ top: 5, right: 5, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                      <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                      <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                      <Tooltip
                        contentStyle={{
                          background: "var(--color-card)",
                          border: "1px solid var(--color-border)",
                          borderRadius: 8,
                          fontSize: 12
                        }}
                      />
                      <Legend fontSize={10} wrapperStyle={{ top: -15, fontSize: 11 }} />
                      <Bar dataKey="billing" name={dict.billingLabel} fill="var(--color-primary)" radius={[4, 4, 0, 0]} barSize={26} />
                      <Bar dataKey="cost" name={dict.costLabelForecast} fill="var(--color-chart-3)" radius={[4, 4, 0, 0]} barSize={16} />
                      <Line type="monotone" dataKey="accumulatedCost" name={dict.accumCostLabel} stroke="var(--color-chart-4)" strokeWidth={3} dot={{ r: 4 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-muted/40 border border-border/80 p-4 rounded-xl text-xs flex items-center justify-between text-muted-foreground mt-4">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary uppercase">
                  <ShieldCheck className="h-4 w-4" /> Active Delivery Handovers Checked
                </span>
                <span>Includes delivery payments baseline logic calculated at current spot rates.</span>
              </div>
            </Card>
          </div>
        )}

        {/* Tab 3: Consolidated View (Vista Consolidada - EXPANDED) */}
        {tab === "consolidated" && (
          <Card className="p-0 border-border bg-card rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
            <div className="px-5 py-4 border-b border-border">
              <h3 className="text-[15px] font-bold text-foreground">{dict.consolidatedTitle}</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">{dict.consolidatedSub}</p>
            </div>
            
            <div className="overflow-x-auto">
              <Table className="text-[13px] w-full border-collapse">
                <TableHeader className="bg-muted/50">
                  <TableRow className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <TableHead className="w-8 px-2 py-3"></TableHead>
                    <TableHead className="px-5 py-3 font-bold">Project</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Total Budget</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Committed</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Consumption</TableHead>
                    <TableHead className="px-3 py-3 font-bold">{dict.margin}</TableHead>
                    <TableHead className="px-3 py-3 font-bold">{dict.status}</TableHead>
                    <TableHead className="px-5 py-3 font-bold text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects.map(p => {
                    const isExpanded = !!expandedProjects[p.name];
                    const isMarginWarning = p.margin < p.targetMargin;
                    const committedPct = Math.round((p.committed / p.budget) * 100);

                    return (
                      <Fragment key={p.name}>
                        {/* Main Project Row */}
                        <TableRow className="border-t border-border hover:bg-muted/30 transition-colors">
                          <td className="px-2 py-3.5 text-center cursor-pointer" onClick={() => toggleProjectExpansion(p.name)}>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-muted-foreground mx-auto" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-muted-foreground mx-auto" />
                            )}
                          </td>
                          <td className="px-5 py-3.5 cursor-pointer" onClick={() => toggleProjectExpansion(p.name)}>
                            <div className="font-bold text-foreground hover:text-primary transition-colors flex items-center gap-1.5">
                              {p.name}
                              <span className="text-[11px] font-normal text-muted-foreground">({p.country})</span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-0.5">{p.towers} towers · Height: {p.height}</div>
                          </td>
                          <td className="px-3 py-3.5 font-mono font-bold text-foreground">€ {p.budget.toFixed(1)}M</td>
                          <td className="px-3 py-3.5 font-mono text-muted-foreground">€ {p.committed.toFixed(1)}M</td>
                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-2 w-[130px]">
                              <Progress value={committedPct} className="h-1.5 flex-1" />
                              <span className="text-[11px] font-mono text-muted-foreground font-bold">{committedPct}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            <div className="flex flex-col">
                              <span className={`font-mono font-bold ${isMarginWarning ? "text-danger" : "text-success"}`}>
                                {p.margin.toFixed(1)}%
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">Target: {p.targetMargin.toFixed(1)}%</span>
                            </div>
                          </td>
                          <td className="px-3 py-3.5">
                            {p.status === "Released" ? (
                              <Badge className="bg-success-bg text-success hover:bg-success-bg/85 border-0 font-medium">Released</Badge>
                            ) : p.status === "Pending Release" ? (
                              <Badge className="bg-warning-bg text-warning hover:bg-warning-bg/85 border-0 font-medium flex items-center gap-1 w-fit">
                                <AlertTriangle className="h-3 w-3" /> Lock Required
                              </Badge>
                            ) : (
                              <Badge className="bg-info-bg text-info hover:bg-info-bg/85 border-0 font-medium">Under Review</Badge>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {p.status === "Pending Release" ? (
                              <Button
                                onClick={() => handlePORelease(p.name)}
                                size="sm"
                                className="h-7 text-[11px] font-bold bg-success hover:bg-success/90 text-white rounded-md transition-colors"
                              >
                                <Lock className="h-3 w-3 mr-1" /> {dict.releaseBtn}
                              </Button>
                            ) : (
                              <Badge className="bg-muted text-muted-foreground border-0 font-medium">Released</Badge>
                            )}
                          </td>
                        </TableRow>

                        {/* Collapsible Component-level Breakdown Grid */}
                        {isExpanded && (
                          <TableRow className="bg-muted/15 border-t border-b border-border/80">
                            <td colSpan={8} className="px-8 py-4">
                              <div className="rounded-lg border border-border bg-card/65 shadow-sm p-4 animate-fadeIn">
                                <h4 className="text-[12px] font-bold uppercase tracking-wider text-primary mb-3">
                                  Component Breakdown & Supplier Handovers
                                </h4>
                                
                                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                                  {/* Steel Plates component */}
                                  <div className="border border-border/60 rounded-lg p-3 bg-muted/20">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Steel Plates</span>
                                    <div className="mt-1.5 flex justify-between items-baseline">
                                      <span className="text-[13px] font-bold text-foreground">€ {p.steel.budget}M</span>
                                      <span className="text-[11px] font-mono text-muted-foreground font-semibold">Com: € {p.steel.committed}M</span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
                                      <span className="font-bold text-foreground">{p.steel.provider}</span>
                                      <div className="font-mono mt-0.5">{p.steel.contractId}</div>
                                      <Badge className="mt-1 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15 border-0 text-[8.5px] py-0">{p.steel.status}</Badge>
                                    </div>
                                  </div>

                                  {/* Tower Flanges component */}
                                  <div className="border border-border/60 rounded-lg p-3 bg-muted/20">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Tower Flanges</span>
                                    <div className="mt-1.5 flex justify-between items-baseline">
                                      <span className="text-[13px] font-bold text-foreground">€ {p.flanges.budget}M</span>
                                      <span className="text-[11px] font-mono text-muted-foreground font-semibold">Com: € {p.flanges.committed}M</span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
                                      <span className="font-bold text-foreground">{p.flanges.provider}</span>
                                      <div className="font-mono mt-0.5">{p.flanges.contractId}</div>
                                      <Badge className="mt-1 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/15 border-0 text-[8.5px] py-0">{p.flanges.status}</Badge>
                                    </div>
                                  </div>

                                  {/* Internal Component Kits */}
                                  <div className="border border-border/60 rounded-lg p-3 bg-muted/20">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Internal Kits</span>
                                    <div className="mt-1.5 flex justify-between items-baseline">
                                      <span className="text-[13px] font-bold text-foreground">€ {p.internals.budget}M</span>
                                      <span className="text-[11px] font-mono text-muted-foreground font-semibold">Com: € {p.internals.committed}M</span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
                                      <span className="font-bold text-foreground">{p.internals.provider}</span>
                                      <div className="font-mono mt-0.5">{p.internals.contractId}</div>
                                      <Badge className="mt-1 bg-blue-500/10 text-blue-400 hover:bg-blue-500/15 border-0 text-[8.5px] py-0">{p.internals.status}</Badge>
                                    </div>
                                  </div>

                                  {/* Conversion (Fabrication Work) */}
                                  <div className="border border-border/60 rounded-lg p-3 bg-muted/20">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Conversion</span>
                                    <div className="mt-1.5 flex justify-between items-baseline">
                                      <span className="text-[13px] font-bold text-foreground">€ {p.conversion.budget}M</span>
                                      <span className="text-[11px] font-mono text-muted-foreground font-semibold">Com: € {p.conversion.committed}M</span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
                                      <span className="font-bold text-foreground">{p.conversion.provider}</span>
                                      <div className="font-mono mt-0.5">{p.conversion.contractId}</div>
                                      <Badge className="mt-1 bg-amber-500/10 text-amber-400 hover:bg-amber-500/15 border-0 text-[8.5px] py-0">{p.conversion.status}</Badge>
                                    </div>
                                  </div>

                                  {/* Logistics / Transportation */}
                                  <div className="border border-border/60 rounded-lg p-3 bg-muted/20">
                                    <span className="text-[10px] font-bold text-muted-foreground uppercase">Logistics</span>
                                    <div className="mt-1.5 flex justify-between items-baseline">
                                      <span className="text-[13px] font-bold text-foreground">€ {p.logistics.budget}M</span>
                                      <span className="text-[11px] font-mono text-muted-foreground font-semibold">Com: € {p.logistics.committed}M</span>
                                    </div>
                                    <div className="mt-2 text-[10px] text-muted-foreground border-t border-border/40 pt-1.5">
                                      <span className="font-bold text-foreground">{p.logistics.provider}</span>
                                      <div className="font-mono mt-0.5">{p.logistics.contractId}</div>
                                      <Badge className="mt-1 bg-zinc-500/10 text-zinc-400 hover:bg-zinc-500/15 border-0 text-[8.5px] py-0">{p.logistics.status}</Badge>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}

        {/* Tab 4: Currency risk & covers */}
        {tab === "fx" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Currency prices feed */}
              <Card className="p-5 border-border bg-card rounded-xl shadow-[var(--shadow-sm)]">
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <RefreshCw className="h-4 w-4 text-primary animate-spin-slow" />
                  {dict.rateFeedTitle}
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">{dict.rateFeedSub}</p>
                <div className="mt-5 space-y-4">
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground font-medium">TRY / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-1">36.42</p>
                    </div>
                    <Badge className="bg-success-bg text-success border-0 hover:bg-success-bg/85">-0.12%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground font-medium">USD / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-1">1.082</p>
                    </div>
                    <Badge className="bg-danger-bg text-danger border-0 hover:bg-danger-bg/85">+0.04%</Badge>
                  </div>
                  <div className="flex items-center justify-between p-3.5 bg-muted/40 rounded-lg">
                    <div>
                      <span className="text-xs font-semibold text-muted-foreground font-medium">SEK / EUR</span>
                      <p className="text-[19px] font-bold font-mono text-foreground mt-1">11.45</p>
                    </div>
                    <Badge className="bg-success-bg text-success border-0 hover:bg-success-bg/85">-0.22%</Badge>
                  </div>
                </div>
              </Card>

              {/* Interactive Hedge simulator */}
              <Card className="lg:col-span-2 p-5 border-border bg-card rounded-xl shadow-[var(--shadow-sm)]">
                <h3 className="text-[15px] font-bold text-foreground flex items-center gap-2">
                  <Coins className="h-4.5 w-4.5 text-chart-3" />
                  {dict.calcTitle}
                </h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">{dict.calcSub}</p>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-5">
                  <div className="space-y-4">
                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">Project</label>
                      <select
                        value={calcProject}
                        onChange={(e) => setCalcProject(e.target.value)}
                        className="w-full mt-1.5 rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold"
                      >
                        <option value="Aydın Wind Park">Aydın Wind Park</option>
                        <option value="Patagonia Sur">Patagonia Sur</option>
                        <option value="Cádiz Offshore II">Cádiz Offshore II</option>
                        <option value="Markbygden Ext.">Markbygden Ext.</option>
                      </select>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Currency</label>
                        <select
                          value={calcCurrency}
                          onChange={(e) => setCalcCurrency(e.target.value)}
                          className="w-full mt-1.5 rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold"
                        >
                          <option value="TRY">TRY (Lira turca)</option>
                          <option value="USD">USD (Dólar)</option>
                          <option value="SEK">SEK (Corona sueca)</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-muted-foreground uppercase">Maturity</label>
                        <select
                          value={calcMaturity}
                          onChange={(e) => setCalcMaturity(e.target.value)}
                          className="w-full mt-1.5 rounded-md border border-input bg-background px-3 py-2 text-xs font-semibold"
                        >
                          <option value="3 meses">3 months</option>
                          <option value="6 meses">6 months</option>
                          <option value="12 meses">12 months</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-muted-foreground uppercase">Amount</label>
                      <Input
                        type="number"
                        value={calcAmount}
                        onChange={(e) => setCalcAmount(Number(e.target.value))}
                        className="mt-1.5 text-xs bg-background font-mono"
                      />
                    </div>
                  </div>

                  {/* Calculations simulation side panel */}
                  <div className="bg-muted/40 border border-border p-4.5 rounded-lg flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Live Simulation</span>
                      
                      <div className="grid grid-cols-2 gap-4 mt-3">
                        <div>
                          <span className="text-[11px] text-muted-foreground">{dict.spotLabel}</span>
                          <p className="text-[15px] font-bold font-mono mt-0.5">{spotRate.toFixed(2)}</p>
                        </div>
                        <div>
                          <span className="text-[11px] text-muted-foreground">{dict.forwardLabel}</span>
                          <p className="text-[15px] font-bold font-mono mt-0.5 text-chart-3">{forwardRate.toFixed(4)}</p>
                        </div>
                      </div>

                      <div className="border-t border-border/80 my-3.5" />

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">{dict.costLabel}:</span>
                          <span className="font-semibold text-foreground font-mono">€ {(costEur / 1000000).toFixed(3)}M</span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">{dict.savingsLabel}:</span>
                          <span className="font-semibold text-success font-mono">€ {savings.toLocaleString("es-ES", { maximumFractionDigits: 0 })}</span>
                        </div>
                      </div>
                    </div>

                    <Button onClick={handleExecuteHedge} className="w-full mt-4 text-xs bg-chart-3 hover:bg-chart-3/90 text-white font-semibold">
                      <Lock className="h-3.5 w-3.5 mr-1.5" /> {dict.executeBtn}
                    </Button>
                  </div>
                </div>
              </Card>
            </div>

            {/* List of active hedges */}
            <Card className="p-0 border-border bg-card rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
              <div className="px-5 py-4 border-b border-border">
                <h3 className="text-[15px] font-bold text-foreground">{dict.hedgesList}</h3>
                <p className="text-[12px] text-muted-foreground mt-0.5">{dict.hedgesSub}</p>
              </div>
              <Table className="text-[13px]">
                <TableHeader className="bg-muted/40">
                  <TableRow className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <TableHead className="px-5 py-3 font-bold">Hedge ID</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Project</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Bank</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Currency</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Notional</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Strike Rate</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Value (EUR)</TableHead>
                    <TableHead className="px-3 py-3 font-bold">Maturity</TableHead>
                    <TableHead className="px-5 py-3 font-bold">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {hedges.map(h => (
                    <TableRow key={h.id} className="border-t border-border hover:bg-muted/30">
                      <td className="px-5 py-3.5 font-bold text-foreground font-mono">{h.id}</td>
                      <td className="px-3 py-3.5 text-foreground">{h.project}</td>
                      <td className="px-3 py-3.5 text-muted-foreground">{h.bank}</td>
                      <td className="px-3 py-3.5 font-bold text-foreground">{h.currency}</td>
                      <td className="px-3 py-3.5 font-mono text-muted-foreground">{h.notional.toLocaleString()}</td>
                      <td className="px-3 py-3.5 font-mono text-foreground">{h.strikeRate.toFixed(4)}</td>
                      <td className="px-3 py-3.5 font-mono font-bold text-foreground">€ {h.valueEur.toFixed(2)}M</td>
                      <td className="px-3 py-3.5 text-muted-foreground">{h.maturity}</td>
                      <td className="px-5 py-3.5">
                        {h.status === "Active" ? (
                          <Badge className="bg-success-bg text-success hover:bg-success-bg/85 border-0 font-medium">Active</Badge>
                        ) : (
                          <Badge className="bg-muted text-muted-foreground hover:bg-muted border-0 font-medium">Settled</Badge>
                        )}
                      </td>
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
