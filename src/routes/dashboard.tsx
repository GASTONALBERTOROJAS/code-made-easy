import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  FileBarChart,
  FolderKanban,
  Gavel,
  Layers,
  TrendingUp,
  MapPin,
  ShieldAlert,
  Activity,
  Euro,
  Target,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from "recharts";

import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageShell } from "@/components/page-shell";
import { useI18n } from "@/lib/i18n";

const ProjectMap = lazy(() =>
  import("@/components/project-map").then((m) => ({ default: m.ProjectMap })),
);

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Control Tower — VEGA ERP" },
      { name: "description", content: "Global Procurement Control Tower." },
    ],
  }),
});

// Mock Data para la evolución de precios
const priceTrendData = [
  { month: "Ene", steel: 1200, conversion: 35000, target: 1250 },
  { month: "Feb", steel: 1180, conversion: 35000, target: 1250 },
  { month: "Mar", steel: 1150, conversion: 34800, target: 1250 },
  { month: "Abr", steel: 1120, conversion: 34800, target: 1250 },
  { month: "May", steel: 1190, conversion: 35200, target: 1250 },
  { month: "Jun", steel: 1250, conversion: 35500, target: 1250 },
];

const budgetData = [
  { name: "Acero", value: 60, color: "#ef4444" }, // Red
  { name: "Conversión", value: 20, color: "#3b82f6" }, // Blue
  { name: "Bridas", value: 10, color: "#10b981" }, // Green
  { name: "Internos", value: 10, color: "#8b5cf6" }, // Purple
];

const leadTimeData = [
  { project: "Wilfersdorf", elapsed: 12, remaining: 18, total: 30, limit: 32, status: "ok" },
  { project: "Patagonia Sur", elapsed: 24, remaining: 10, total: 34, limit: 32, status: "danger" },
  {
    project: "Aydın Wind Park",
    elapsed: 20,
    remaining: 11,
    total: 31,
    limit: 32,
    status: "warning",
  },
  { project: "Cádiz Offshore", elapsed: 5, remaining: 25, total: 30, limit: 32, status: "ok" },
];

function Kpi({
  label,
  value,
  delta,
  positive,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  delta: string;
  positive?: boolean;
  icon: typeof FolderKanban;
  accent: string;
}) {
  return (
    <Card className="relative overflow-hidden border-border/50 bg-card/60 backdrop-blur-xl shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-all rounded-2xl group">
      <div
        className="absolute -right-6 -top-6 w-24 h-24 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
        style={{ background: accent, filter: "blur(20px)" }}
      />
      <div className="p-5 flex items-start justify-between relative z-10">
        <div>
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">
            {label}
          </p>
          <p className="mt-2 text-[28px] font-bold tracking-tight text-foreground leading-none">
            {value}
          </p>
          <div
            className={`mt-3 inline-flex items-center gap-1 text-[12px] font-bold ${positive ? "text-emerald-500" : "text-rose-500"}`}
          >
            {positive ? (
              <ArrowUpRight className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownRight className="h-3.5 w-3.5" />
            )}
            {delta}
          </div>
        </div>
        <div
          className="flex h-12 w-12 items-center justify-center rounded-xl shadow-inner"
          style={{ background: `color-mix(in oklab, ${accent} 15%, transparent)` }}
        >
          <Icon className="h-6 w-6" strokeWidth={2} style={{ color: accent }} />
        </div>
      </div>
    </Card>
  );
}

function Dashboard() {
  const { t } = useI18n();

  return (
    <PageShell
      title="Sourcing Control Tower"
      subtitle="Centro de Mando Global de Operaciones y Adjudicaciones"
      actions={
        <Button className="h-9 gap-2 shadow-sm rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground font-semibold">
          <Download className="h-4 w-4" />
          Descargar Reporte Ejecutivo
        </Button>
      }
    >
      <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
        {/* ROW 1: KPIs FINANCIEROS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi
            label="TCO Promedio (Torre)"
            value="€315.4k"
            delta="-2.4% vs T-1"
            positive={true}
            icon={Euro}
            accent="#10b981" // Emerald
          />
          <Kpi
            label="Ahorros Generados (Q3)"
            value="€1.24M"
            delta="+14% sobre objetivo"
            positive={true}
            icon={Target}
            accent="#3b82f6" // Blue
          />
          <Kpi
            label="Volumen Asegurado"
            value="450 MW"
            delta="100% de la demanda"
            positive={true}
            icon={Activity}
            accent="#8b5cf6" // Purple
          />
          <Kpi
            label="Riesgo de Inflación"
            value="Alerta"
            delta="+5.1% en Acero"
            positive={false}
            icon={TrendingUp}
            accent="#ef4444" // Red
          />
        </div>

        {/* ROW 2: ACTION CENTER & LEAD TIMES */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Action Center */}
          <Card className="lg:col-span-1 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm overflow-hidden flex flex-col">
            <CardHeader className="bg-muted/10 border-b pb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-rose-500" />
                <CardTitle className="text-base font-bold">Action Center</CardTitle>
              </div>
              <CardDescription>Prioridades que requieren tu atención</CardDescription>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-y-auto">
              <div className="divide-y divide-border/50">
                <div className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-1">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400">
                      Riesgo Crítico
                    </span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Hace 2h
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground group-hover:text-rose-500 transition-colors">
                    Patagonia Sur - Retraso Lead Time
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    El proyecto supera la regla de oro de 32 semanas de Nordex. Requiere Fast-Track.
                  </p>
                </div>

                <div className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-1">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400">
                      Atención
                    </span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Hace 5h
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground group-hover:text-amber-500 transition-colors">
                    Wilfersdorf - Sin Contrato de Acero
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    La orden de compra no tiene un proveedor de acero asignado.
                  </p>
                </div>

                <div className="p-4 hover:bg-muted/20 transition-colors cursor-pointer group">
                  <div className="flex justify-between items-start mb-1">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400">
                      Pendiente
                    </span>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Ayer
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground group-hover:text-blue-500 transition-colors">
                    3 RFQs de Conversión Expirados
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    GRI Towers y CS Wind no han respondido a la ronda 2 de precios.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lead Time Radar */}
          <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
            <CardHeader className="bg-muted/10 border-b pb-4">
              <CardTitle className="text-base font-bold">
                Radar de Tiempos de Entrega (Regla de Oro: 32 Semanas)
              </CardTitle>
              <CardDescription>
                Monitoreo del ciclo de vida de producción de los proyectos adjudicados.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="space-y-6">
                {leadTimeData.map((item, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between text-sm mb-2">
                      <span className="font-semibold">{item.project}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {item.elapsed + item.remaining} semanas totales (Límite: 32)
                      </span>
                    </div>
                    <div className="relative h-3 w-full bg-muted rounded-full overflow-hidden flex">
                      {/* Porción transcurrida */}
                      <div
                        className={`h-full ${item.status === "danger" ? "bg-rose-500" : item.status === "warning" ? "bg-amber-500" : "bg-emerald-500"}`}
                        style={{ width: `${(item.elapsed / 40) * 100}%` }}
                      />
                      {/* Porción restante */}
                      <div
                        className="h-full bg-blue-500/30 border-l border-background/50"
                        style={{ width: `${(item.remaining / 40) * 100}%` }}
                      />

                      {/* Línea de Límite (32 semanas) */}
                      <div
                        className="absolute top-0 bottom-0 border-l-2 border-dashed border-rose-600 z-10"
                        style={{ left: `${(32 / 40) * 100}%` }}
                        title="Límite 32 semanas"
                      />
                    </div>
                    <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                      <span>0</span>
                      <span>10</span>
                      <span>20</span>
                      <span className="text-rose-600 font-bold ml-4">Límite 32</span>
                      <span>40</span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ROW 3: MAPA GEOESPACIAL Y TENDENCIA DE PRECIOS */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Evolución de Precios */}
          <Card className="lg:col-span-2 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
            <CardHeader className="bg-muted/10 border-b pb-4">
              <CardTitle className="text-base font-bold">
                Evolución del Índice de Acero vs Objetivo
              </CardTitle>
              <CardDescription>
                Fluctuación global del coste de chapa gruesa (Heavy Plate).
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={priceTrendData}
                    margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorSteel" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                      tickFormatter={(val) => `€${val}`}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        border: "1px solid hsl(var(--border))",
                        backgroundColor: "hsl(var(--card))",
                        color: "hsl(var(--foreground))",
                      }}
                      itemStyle={{ color: "hsl(var(--foreground))", fontWeight: "bold" }}
                    />
                    <Area
                      type="monotone"
                      dataKey="steel"
                      name="Precio Base Acero"
                      stroke="#ef4444"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorSteel)"
                    />
                    <Area
                      type="monotone"
                      dataKey="target"
                      name="Target Objective"
                      stroke="#10b981"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      fill="none"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Distribución del Gasto */}
          <Card className="lg:col-span-1 rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm">
            <CardHeader className="bg-muted/10 border-b pb-4">
              <CardTitle className="text-base font-bold">Distribución del TCO Global</CardTitle>
              <CardDescription>
                Desglose porcentual del costo de fabricación de torres.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center pt-6">
              <div className="h-[220px] w-full relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={budgetData}
                      cx="50%"
                      cy="50%"
                      innerRadius={65}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      {budgetData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "8px",
                        border: "none",
                        backgroundColor: "hsl(var(--card))",
                      }}
                      itemStyle={{ color: "hsl(var(--foreground))" }}
                      formatter={(val: number) => [`${val}%`, "Participación"]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-3xl font-black">€315k</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-bold">
                    Avg Cost
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 w-full mt-4">
                {budgetData.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-xs font-medium">{item.name}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ROW 4: MAPA GEOESPACIAL */}
        <Card className="rounded-2xl border-border/50 bg-card/40 backdrop-blur-md shadow-sm overflow-hidden">
          <CardHeader className="bg-muted/10 border-b pb-4">
            <div className="flex justify-between items-center">
              <div>
                <CardTitle className="text-base font-bold flex items-center gap-2">
                  <MapPin className="h-5 w-5 text-primary" />
                  Mapa de Logística y Suministro
                </CardTitle>
                <CardDescription>
                  Trazabilidad visual de proyectos vs. ubicación de torreros (fábricas).
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="h-[400px] w-full relative">
              <Suspense
                fallback={
                  <div className="h-full w-full flex flex-col items-center justify-center bg-muted/20 gap-4 text-muted-foreground">
                    <div className="h-10 w-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm font-medium">Cargando mapa interactivo...</p>
                  </div>
                }
              >
                <ProjectMap
                  projects={[
                    {
                      id: "1",
                      name: "Wilfersdorf",
                      lat: 48.5833,
                      lng: 16.65,
                      active: true,
                      info: "Req: 12 Torres SG-145",
                    },
                    {
                      id: "2",
                      name: "Patagonia Sur",
                      lat: -45.8641,
                      lng: -67.4965,
                      active: true,
                      info: "Req: 28 Torres V150",
                    },
                    {
                      id: "3",
                      name: "Aydın Wind Park",
                      lat: 37.848,
                      lng: 27.8455,
                      active: true,
                      info: "Req: 36 Torres N163",
                    },
                  ]}
                  manufacturers={[
                    {
                      id: "m1",
                      name: "GRI Towers (Galicia)",
                      lat: 43.3623,
                      lng: -8.4115,
                      active: true,
                      capabilities: ["SG-145", "N163"],
                    },
                    {
                      id: "m2",
                      name: "CS Wind (Vietnam)",
                      lat: 10.7626,
                      lng: 106.6601,
                      active: true,
                      capabilities: ["V150", "N175"],
                    },
                  ]}
                />
              </Suspense>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
