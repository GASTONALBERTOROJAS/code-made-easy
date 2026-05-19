import { useMemo, useState, lazy, Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Boxes,
  Building2,
  Calendar,
  Download,
  Factory,
  Globe2,
  LayoutGrid,
  Layers3,
  List,
  MapPin,
  PackageCheck,
  Plus,
  Trash2,
  Search,
  Ship,
  Tag,
  Truck,
  Warehouse,
  Wrench,
  AlertTriangle,
  Clock,
  TrendingDown,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PageShell } from "@/components/page-shell";
import { useI18n } from "@/lib/i18n";
import type { MapProject } from "@/components/project-map";

// Lazy load ProjectMap to avoid SSR Leaflet window errors
const ProjectMap = lazy(() =>
  import("@/components/project-map").then((m) => ({ default: m.ProjectMap }))
);

export const Route = createFileRoute("/internals")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "overview",
    };
  },
  component: InternalsDashboard,
  head: () => ({
    meta: [
      { title: "Internals — VEGA ERP" },
      { name: "description", content: "Internals dashboard: BOM, prices, logistics." },
    ],
  }),
});

const CHART_COLORS = [
  "var(--color-primary)",
  "var(--color-info)",
  "var(--color-chart-5)",
  "var(--color-warning)",
  "var(--color-success)",
  "var(--color-danger)",
];

const categorySpend = [
  { category: "Access & Safety", value: 3.84 },
  { category: "Electrical", value: 6.12 },
  { category: "Lighting", value: 1.46 },
  { category: "Lifting", value: 2.71 },
  { category: "HVAC", value: 1.92 },
  { category: "Bolting", value: 0.88 },
];

const logisticsByRegion = [
  { region: "Europe North", sea: 420, road: 180 },
  { region: "Europe South", sea: 360, road: 220 },
  { region: "LATAM", sea: 980, road: 140 },
  { region: "MEA", sea: 760, road: 90 },
  { region: "APAC", sea: 1120, road: 60 },
  { region: "North America", sea: 690, road: 200 },
];

const suppliersByCountry = [
  { country: "🇩🇪 DE", count: 14 },
  { country: "🇩🇰 DK", count: 6 },
  { country: "🇪🇸 ES", count: 9 },
  { country: "🇮🇹 IT", count: 5 },
  { country: "🇵🇱 PL", count: 7 },
  { country: "🇹🇷 TR", count: 4 },
  { country: "🇨🇳 CN", count: 8 },
  { country: "🇮🇳 IN", count: 3 },
];

const bomCoverage = [
  { tower: "Delta3000 / T001 · 105m", required: 142, priced: 138 },
  { tower: "Delta3000 / T014 · 120m", required: 148, priced: 142 },
  { tower: "Delta4000 / T021 · 138m", required: 156, priced: 121 },
  { tower: "Delta4000 / T032 · 145m", required: 161, priced: 158 },
  { tower: "Delta5X / T044 · 165m", required: 174, priced: 132 },
];

const recentPrices = [
  { tower: "T032", commodity: "Service lift 1000kg", supplier: "Avanti Wind", region: "Europe North", incoterm: "DAP", currency: "EUR", price: 38420, date: "2026-05-08" },
  { tower: "T021", commodity: "Internal ladder kit", supplier: "Hailo Wind", region: "Europe South", incoterm: "EXW", currency: "EUR", price: 6240, date: "2026-05-07" },
  { tower: "T014", commodity: "Cable tray section", supplier: "Niedax", region: "LATAM", incoterm: "DDP", currency: "USD", price: 184, date: "2026-05-06" },
  { tower: "T044", commodity: "Switchgear cabinet 36kV", supplier: "Schneider", region: "APAC", incoterm: "DAP", currency: "EUR", price: 24780, date: "2026-05-06" },
  { tower: "T001", commodity: "LED lighting set", supplier: "R. Stahl", region: "MEA", incoterm: "DDP", currency: "EUR", price: 1820, date: "2026-05-05" },
  { tower: "T032", commodity: "Bolting M48 set", supplier: "Nord-Lock", region: "Europe North", incoterm: "EXW", currency: "EUR", price: 412, date: "2026-05-04" },
];

// ============ Mock data: Suppliers ============
type Supplier = {
  id: string;
  name: string;
  email: string;
  country: string;
  region: string;
  incoterm: string;
  role: "Manufacturer" | "Distributor" | "Both";
  components: string[];
  active: boolean;
};

const suppliers: Supplier[] = [
  { id: "S-001", name: "Avanti Wind Systems", email: "sales@avanti-wind.dk", country: "🇩🇰 DK", region: "Europe North", incoterm: "DDP", role: "Manufacturer", components: ["Service lift 1000kg", "Service lift 500kg", "Fall arrest"], active: true },
  { id: "S-002", name: "Hailo Wind Systems", email: "contact@hailo.de", country: "🇩🇪 DE", region: "Europe North", incoterm: "EXW", role: "Manufacturer", components: ["Internal ladder kit", "Platforms", "Fall arrest"], active: true },
  { id: "S-003", name: "Niedax Group", email: "sales@niedax.de", country: "🇩🇪 DE", region: "Europe North", incoterm: "DAP", role: "Both", components: ["Cable tray section", "Cable ladder", "Mounting brackets"], active: true },
  { id: "S-004", name: "Schneider Electric", email: "wind@se.com", country: "🇫🇷 FR", region: "Europe South", incoterm: "DDP", role: "Manufacturer", components: ["Switchgear cabinet 36kV", "MV transformer", "Control panel"], active: true },
  { id: "S-005", name: "R. Stahl", email: "info@rstahl.com", country: "🇩🇪 DE", region: "Europe North", incoterm: "EXW", role: "Manufacturer", components: ["LED lighting set", "Ex-proof junction box", "Emergency lighting"], active: true },
  { id: "S-006", name: "Nord-Lock Group", email: "sales@nord-lock.se", country: "🇸🇪 SE", region: "Europe North", incoterm: "DAP", role: "Manufacturer", components: ["Bolting M48 set", "Bolting M36 set", "Washers"], active: true },
  { id: "S-007", name: "Power-Tech Electrics", email: "export@powertech.in", country: "🇮🇳 IN", region: "APAC", incoterm: "FCA", role: "Distributor", components: ["Cable tray section", "Switchgear cabinet 36kV", "LV cabinet"], active: true },
  { id: "S-008", name: "Marmon Towers", email: "sales@marmon.cn", country: "🇨🇳 CN", region: "APAC", incoterm: "DDP", role: "Manufacturer", components: ["Internal ladder kit", "Platforms", "Service lift 500kg"], active: false },
  { id: "S-009", name: "Iberica Componentes", email: "contacto@ibericacomp.es", country: "🇪🇸 ES", region: "Europe South", incoterm: "EXW", role: "Distributor", components: ["LED lighting set", "Cable ladder", "Mounting brackets"], active: true },
  { id: "S-010", name: "TurkSteel Internals", email: "info@turksteel.tr", country: "🇹🇷 TR", region: "MEA", incoterm: "DAP", role: "Both", components: ["Platforms", "Internal ladder kit", "Bolting M36 set"], active: true },
];

// ============ Mock data: Towers (with internals BOM) ============
type TowerComponent = { name: string; category: string; qty: number };
type Tower = {
  id: string;
  model: string;
  platform: string;
  height: string;
  components: TowerComponent[];
};

const towers: Tower[] = [
  {
    id: "T001", model: "T001", platform: "Delta3000", height: "105m",
    components: [
      { name: "Service lift 500kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 4 },
      { name: "LED lighting set", category: "Lighting", qty: 8 },
      { name: "Cable tray section", category: "Electrical", qty: 24 },
      { name: "Bolting M36 set", category: "Bolting", qty: 320 },
    ],
  },
  {
    id: "T014", model: "T014", platform: "Delta3000", height: "120m",
    components: [
      { name: "Service lift 500kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 5 },
      { name: "LED lighting set", category: "Lighting", qty: 10 },
      { name: "Cable tray section", category: "Electrical", qty: 28 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
    ],
  },
  {
    id: "T021", model: "T021", platform: "Delta4000", height: "138m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 6 },
      { name: "Platforms", category: "Access & Safety", qty: 6 },
      { name: "LED lighting set", category: "Lighting", qty: 12 },
      { name: "Cable tray section", category: "Electrical", qty: 32 },
      { name: "Bolting M48 set", category: "Bolting", qty: 280 },
    ],
  },
  {
    id: "T032", model: "T032", platform: "Delta4000", height: "145m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 1 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 7 },
      { name: "Platforms", category: "Access & Safety", qty: 7 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
      { name: "MV transformer", category: "Electrical", qty: 1 },
      { name: "Bolting M48 set", category: "Bolting", qty: 340 },
    ],
  },
  {
    id: "T044", model: "T044", platform: "Delta5X", height: "165m",
    components: [
      { name: "Service lift 1000kg", category: "Lifting", qty: 2 },
      { name: "Internal ladder kit", category: "Access & Safety", qty: 8 },
      { name: "Platforms", category: "Access & Safety", qty: 9 },
      { name: "Switchgear cabinet 36kV", category: "Electrical", qty: 1 },
      { name: "MV transformer", category: "Electrical", qty: 1 },
      { name: "Emergency lighting", category: "Lighting", qty: 6 },
      { name: "Bolting M48 set", category: "Bolting", qty: 410 },
    ],
  },
];

// ============ Mock data: Projects ============
type Project = {
  id: string;
  code: string;
  name: string;
  towersCount: number;
  towerModel: string;
  location: string;
  country: string;
  region: string;
  leadWeeks: number;
  status: "onTrack" | "atRisk" | "delayed";
};

const projects: Project[] = [
  { id: "P-2026-018", code: "NDX-018", name: "Aragón Wind Cluster", towersCount: 24, towerModel: "Delta4000 / T032 · 145m", location: "Zaragoza, Aragón", country: "🇪🇸 ES", region: "Europe South", leadWeeks: 18, status: "onTrack" },
  { id: "P-2026-021", code: "NDX-021", name: "North Sea Offshore IV", towersCount: 42, towerModel: "Delta5X / T044 · 165m", location: "Esbjerg", country: "🇩🇰 DK", region: "Europe North", leadWeeks: 26, status: "onTrack" },
  { id: "P-2026-024", code: "NDX-024", name: "Patagonia Sur", towersCount: 18, towerModel: "Delta3000 / T014 · 120m", location: "Chubut", country: "🇦🇷 AR", region: "LATAM", leadWeeks: 22, status: "atRisk" },
  { id: "P-2026-027", code: "NDX-027", name: "Maharashtra Hills", towersCount: 30, towerModel: "Delta4000 / T021 · 138m", location: "Pune", country: "🇮🇳 IN", region: "APAC", leadWeeks: 24, status: "onTrack" },
  { id: "P-2026-029", code: "NDX-029", name: "Texas Plains II", towersCount: 36, towerModel: "Delta4000 / T032 · 145m", location: "Amarillo, TX", country: "🇺🇸 US", region: "North America", leadWeeks: 34, status: "delayed" },
  { id: "P-2026-031", code: "NDX-031", name: "Ouarzazate Desert", towersCount: 22, towerModel: "Delta3000 / T001 · 105m", location: "Ouarzazate", country: "🇲🇦 MA", region: "MEA", leadWeeks: 19, status: "atRisk" },
  { id: "P-2026-033", code: "NDX-033", name: "Galicia Onshore", towersCount: 16, towerModel: "Delta3000 / T014 · 120m", location: "A Coruña", country: "🇪🇸 ES", region: "Europe South", leadWeeks: 16, status: "onTrack" },
  { id: "P-2026-035", code: "NDX-035", name: "Schleswig Wind Park", towersCount: 28, towerModel: "Delta4000 / T032 · 145m", location: "Schleswig-Holstein", country: "🇩🇪 DE", region: "Europe North", leadWeeks: 21, status: "onTrack" },
  { id: "P-2026-038", code: "NDX-038", name: "Bahia Coastal", towersCount: 20, towerModel: "Delta4000 / T021 · 138m", location: "Bahia", country: "🇧🇷 BR", region: "LATAM", leadWeeks: 23, status: "atRisk" },
  { id: "P-2026-041", code: "NDX-041", name: "Inner Mongolia East", towersCount: 48, towerModel: "Delta5X / T044 · 165m", location: "Hohhot", country: "🇨🇳 CN", region: "APAC", leadWeeks: 28, status: "onTrack" },
];

const statusTone: Record<Project["status"], string> = {
  onTrack: "bg-success-bg text-success",
  atRisk: "bg-warning-bg text-warning",
  delayed: "bg-danger-bg text-danger",
};

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon: typeof Boxes;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <Card
      onClick={onClick}
      className={`p-5 border-border rounded-xl shadow-[var(--shadow-sm)] ${
        onClick ? "cursor-pointer hover:border-primary/50 hover:bg-muted/10 active:scale-[0.98] transition-all" : ""
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="mt-2 text-[26px] font-semibold tracking-tight text-foreground leading-none">{value}</p>
          {hint && <p className="mt-2 text-[11.5px] text-muted-foreground">{hint}</p>}
        </div>
        <div
          className="flex h-10 w-10 items-center justify-center rounded-lg"
          style={{ background: `color-mix(in oklab, ${accent} 12%, transparent)` }}
        >
          <Icon className="h-5 w-5" strokeWidth={1.75} style={{ color: accent }} />
        </div>
      </div>
    </Card>
  );
}

const PROJECT_COORDS: Record<string, { lat: number; lng: number; steel: string; sections: number }> = {
  "P-2026-018": { lat: 41.6488, lng: -0.8891, steel: "TurkSteel Internals", sections: 4 },
  "P-2026-021": { lat: 55.4765, lng: 8.4516, steel: "Nord-Lock Group", sections: 5 },
  "P-2026-024": { lat: -43.3002, lng: -65.1023, steel: "TurkSteel Internals", sections: 3 },
  "P-2026-027": { lat: 18.5204, lng: 73.8567, steel: "Power-Tech Electrics", sections: 4 },
  "P-2026-029": { lat: 35.2220, lng: -101.8313, steel: "Nord-Lock Group", sections: 4 },
  "P-2026-031": { lat: 30.9335, lng: -6.9370, steel: "R. Stahl", sections: 3 },
  "P-2026-033": { lat: 43.3623, lng: -8.4115, steel: "Iberica Componentes", sections: 3 },
  "P-2026-035": { lat: 54.5226, lng: 9.5638, steel: "Hailo Wind Systems", sections: 4 },
  "P-2026-038": { lat: -12.9777, lng: -38.5016, steel: "Schneider Electric", sections: 4 },
  "P-2026-041": { lat: 40.8423, lng: 111.7510, steel: "Marmon Towers", sections: 5 },
};

function InternalsDashboard() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { t, lang } = useI18n();
  const fmtCur = (v: number, c = "EUR") =>
    new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(v);

  const [drilldownType, setDrilldownType] = useState<"total" | "critical" | "assigned" | "pending" | "suppliers" | null>(null);

  const mapProjects: MapProject[] = useMemo(() => {
    return projects.map((p) => {
      const coords = PROJECT_COORDS[p.id] || { lat: 0, lng: 0, steel: "Unknown", sections: 3 };
      return {
        name: p.name,
        weeks: p.leadWeeks,
        location: `${p.location}, ${p.country}`,
        lat: coords.lat,
        lng: coords.lng,
        sections: coords.sections,
        model: p.towerModel,
        steelProvider: coords.steel,
      };
    });
  }, []);

  return (
    <PageShell
      title={t("internals.title")}
      subtitle={t("internals.subtitle")}
      actions={
        tab === "towers" && (
          <>
            <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] hover:bg-muted">
              <Download className="h-4 w-4" strokeWidth={1.75} /> {t("common.export")}
            </Button>
            <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px]">
              <PackageCheck className="h-4 w-4" strokeWidth={1.75} /> Import BOM
            </Button>
          </>
        )
      }
    >
      <Tabs value={tab} className="w-full">
        <TabsContent value="overview" className="mt-0">
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
            <Kpi
              label="Proyectos Activos"
              value={projects.length}
              hint="En proceso de ejecución"
              icon={Building2}
              accent="var(--color-primary)"
              onClick={() => setDrilldownType("total")}
            />
            <Kpi
              label="Plazo Crítico (<32 sem)"
              value={projects.filter((p) => p.leadWeeks < 32).length}
              hint="Requieren seguimiento"
              icon={Calendar}
              accent="var(--color-danger)"
              onClick={() => setDrilldownType("critical")}
            />
            <Kpi
              label="Suministro Asignado"
              value={projects.filter((p) => p.status === "onTrack").length}
              hint="BOM con precio y proveedor"
              icon={PackageCheck}
              accent="var(--color-success)"
              onClick={() => setDrilldownType("assigned")}
            />
            <Kpi
              label="Suministro Pendiente"
              value={projects.filter((p) => p.status !== "onTrack").length}
              hint="En riesgo o demorados"
              icon={Clock}
              accent="var(--color-warning)"
              onClick={() => setDrilldownType("pending")}
            />
            <Kpi
              label="Proveedores Activos"
              value={suppliers.length}
              hint="Homologados en sistema"
              icon={Factory}
              accent="var(--color-info)"
              onClick={() => setDrilldownType("suppliers")}
            />
            <Kpi
              label="Variación de Coste"
              value="-4.2% (-184K €)"
              hint="Ahorro vs baseline"
              icon={TrendingDown}
              accent="var(--color-success)"
            />
          </div>
      
      {/* Map visualization */}
      <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              Geolocalización de Proyectos
            </h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">Ubicación y estado de suministro de internos en los parques eólicos activos</p>
          </div>
        </div>
        <div className="h-[400px] w-full bg-muted/20 relative">
          <Suspense fallback={<div className="h-full w-full flex items-center justify-center text-muted-foreground">Cargando mapa interactivo...</div>}>
            <ProjectMap projects={mapProjects} height="400px" />
          </Suspense>
        </div>
      </Card>




      {/* Regional breakdown panel included directly in Dashboard */}
      <div className="mt-8 pt-8 border-t border-border">
        <RegionsPanel />
      </div>
        </TabsContent>

        <TabsContent value="suppliers" className="mt-0">
          <SuppliersPanel />
        </TabsContent>

        <TabsContent value="towers" className="mt-0">
          <TowersPanel />
        </TabsContent>

        <TabsContent value="projects" className="mt-0">
          <ProjectsPanel />
        </TabsContent>
      </Tabs>

      {/* KPI Drilldown Dialog */}
      <Dialog open={drilldownType !== null} onOpenChange={(open) => !open && setDrilldownType(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              {drilldownType === "total" && "Todos los Proyectos Activos"}
              {drilldownType === "critical" && "Proyectos con Plazo Crítico (< 32 semanas)"}
              {drilldownType === "assigned" && "Proyectos con Suministro Asignado (En Curso)"}
              {drilldownType === "pending" && "Proyectos con Suministro Pendiente (En Riesgo / Retrasados)"}
              {drilldownType === "suppliers" && "Proveedores de Internos Homologados"}
            </DialogTitle>
            <DialogDescription>
              {drilldownType === "total" && "Listado completo de proyectos de internos actualmente en ejecución."}
              {drilldownType === "critical" && "Proyectos con plazos de entrega cortos (menos de 32 semanas) que requieren seguimiento urgente."}
              {drilldownType === "assigned" && "Proyectos que ya cuentan con todos los proveedores asignados y cotizaciones vigentes."}
              {drilldownType === "pending" && "Proyectos con componentes pendientes de asignación o que presentan desviaciones."}
              {drilldownType === "suppliers" && "Proveedores de internos homologados en el sistema con sus datos de contacto."}
            </DialogDescription>
          </DialogHeader>

          {drilldownType !== "suppliers" ? (
            <div className="overflow-x-auto mt-4 rounded-lg border border-border">
              <table className="w-full text-[13px]">
                <thead className="bg-muted/40">
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <th className="px-4 py-2.5 font-semibold">Código / Proyecto</th>
                    <th className="px-4 py-2.5 font-semibold">Modelo de Torre</th>
                    <th className="px-4 py-2.5 font-semibold">Ubicación</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Plazo</th>
                    <th className="px-4 py-2.5 font-semibold text-center">Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {projects
                    .filter((p) => {
                      if (drilldownType === "critical") return p.leadWeeks < 32;
                      if (drilldownType === "assigned") return p.status === "onTrack";
                      if (drilldownType === "pending") return p.status !== "onTrack";
                      return true; // "total"
                    })
                    .map((p) => (
                      <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                        <td className="px-4 py-3 font-medium text-foreground">
                          <div>{p.name}</div>
                          <div className="text-[11px] text-muted-foreground">{p.code}</div>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{p.towerModel}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {p.location} · {p.country}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-medium">
                          {p.leadWeeks} sem
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                              statusTone[p.status]
                            }`}
                          >
                            {p.status === "onTrack" && "En Curso"}
                            {p.status === "atRisk" && "En Riesgo"}
                            {p.status === "delayed" && "Retrasado"}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto mt-4 rounded-lg border border-border">
              <table className="w-full text-[13px]">
                <thead className="bg-muted/40">
                  <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                    <th className="px-4 py-2.5 font-semibold">Proveedor</th>
                    <th className="px-4 py-2.5 font-semibold">País / Región</th>
                    <th className="px-4 py-2.5 font-semibold">Incoterm</th>
                    <th className="px-4 py-2.5 font-semibold">Componentes Principales</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {suppliers.map((s) => (
                    <tr key={s.id} className={`hover:bg-muted/20 transition-colors ${!s.active ? "opacity-50" : ""}`}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{s.name}</div>
                        <div className="text-[11px] text-muted-foreground">{s.email}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {s.country} · {s.region}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10.5px] font-medium bg-muted border border-border">
                          {s.incoterm}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {s.components.map((c, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10.5px]">
                              {c}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}

// ============================================================
// Suppliers panel
// ============================================================
const AVAILABLE_COMPONENTS = ["Service lift 1000kg", "Internal ladder kit", "Cable tray section", "Switchgear cabinet 36kV", "LED lighting set", "Bolting M48 set", "Platforms", "MV transformer"];

function AddSupplierDialog({ onAdd }: { onAdd: (s: Supplier) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("");
  const [incoterm, setIncoterm] = useState("");
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [showDiscounts, setShowDiscounts] = useState(false);
  const [discounts, setDiscounts] = useState([{ qty: "", discount: "" }]);

  const toggleComponent = (c: string) => {
    setSelectedComponents(prev => prev.includes(c) ? prev.filter(x => x !== c) : [...prev, c]);
  };

  const updateDiscount = (index: number, field: 'qty' | 'discount', value: string) => {
    const newD = [...discounts];
    newD[index][field] = value;
    setDiscounts(newD);
  };

  const removeDiscount = (index: number) => {
    setDiscounts(discounts.filter((_, i) => i !== index));
  };

  const handleSave = () => {
    const newSupplier: Supplier = {
      id: `S-${Math.floor(Math.random() * 1000)}`,
      name: name || "Nuevo Proveedor Registrado",
      email: email || "nuevo@proveedor.com",
      country: country || "🌐 XX",
      region: "Global",
      incoterm: incoterm || "TBD",
      role: "Distributor",
      components: selectedComponents.length > 0 ? selectedComponents : ["Componente nuevo"],
      active: true
    };
    onAdd(newSupplier);
    setOpen(false);
    // Reset state
    setName(""); setEmail(""); setCountry(""); setIncoterm("");
    setSelectedComponents([]);
    setShowDiscounts(false);
    setDiscounts([{ qty: "", discount: "" }]);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px] px-3">
          <Plus className="h-4 w-4" strokeWidth={1.75} /> Nuevo Proveedor
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Registrar Proveedor</DialogTitle>
          <DialogDescription>Añade un nuevo proveedor a la base de datos de Internos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="name" className="text-[12px]">Nombre de Empresa</Label>
            <Input id="name" value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Nordex Corp" className="h-9 text-[13px]" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="email" className="text-[12px]">Correo de Contacto</Label>
            <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="contacto@empresa.com" className="h-9 text-[13px]" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="country" className="text-[12px]">País</Label>
              <Input id="country" value={country} onChange={e => setCountry(e.target.value)} placeholder="Ej. 🇩🇪 DE" className="h-9 text-[13px]" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="incoterm" className="text-[12px]">Incoterm</Label>
              <Input id="incoterm" value={incoterm} onChange={e => setIncoterm(e.target.value)} placeholder="Ej. DDP" className="h-9 text-[13px]" />
            </div>
          </div>
          <div className="grid gap-2 mt-2">
            <Label className="text-[12px]">Componentes que fabrica</Label>
            <div className="flex flex-wrap gap-2 mt-1">
              {AVAILABLE_COMPONENTS.map(c => (
                <Badge 
                  key={c} 
                  variant={selectedComponents.includes(c) ? "default" : "outline"} 
                  className="cursor-pointer font-normal" 
                  onClick={() => toggleComponent(c)}
                >
                  {c}
                </Badge>
              ))}
            </div>
          </div>
          <div className="grid gap-2 mt-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <Label className="text-[12px]">Descuentos por Cantidad (Opcional)</Label>
              <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-[11px]" onClick={() => setShowDiscounts(!showDiscounts)}>
                {showDiscounts ? "Ocultar" : <><Plus className="h-3 w-3 mr-1"/> Añadir</>}
              </Button>
            </div>
            {showDiscounts && (
              <div className="space-y-2 border border-border p-3 rounded-md bg-muted/10 mt-1">
                {discounts.map((d, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <Input placeholder="Cant. Mínima (ej. 100)" className="h-8 text-[12px]" value={d.qty} onChange={(e) => updateDiscount(i, 'qty', e.target.value)} />
                    <Input placeholder="% Desc. (ej. 5)" className="h-8 text-[12px]" value={d.discount} onChange={(e) => updateDiscount(i, 'discount', e.target.value)} />
                    <Button type="button" variant="ghost" className="h-8 w-8 p-0 text-muted-foreground hover:text-danger" onClick={() => removeDiscount(i)}><Trash2 className="h-3.5 w-3.5"/></Button>
                  </div>
                ))}
                <Button type="button" variant="ghost" size="sm" className="w-full h-8 text-[11px] mt-1 text-primary hover:text-primary-dark" onClick={() => setDiscounts([...discounts, {qty: "", discount: ""}])}>
                  <Plus className="h-3 w-3 mr-1" /> Añadir escalón de descuento
                </Button>
              </div>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" className="h-9 text-[13px]" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="button" className="h-9 text-[13px] bg-primary" onClick={handleSave}>Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
function SuppliersPanel() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [supplierList, setSupplierList] = useState(suppliers);

  const handleToggleActive = (id: string) => {
    setSupplierList(prev =>
      prev.map(s => (s.id === id ? { ...s, active: !s.active } : s))
    );
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return supplierList;
    return supplierList.filter(
      (sp) =>
        sp.name.toLowerCase().includes(s) ||
        sp.region.toLowerCase().includes(s) ||
        sp.country.toLowerCase().includes(s) ||
        sp.components.some((c) => c.toLowerCase().includes(s)),
    );
  }, [q, supplierList]);

  const roleTone: Record<Supplier["role"], string> = {
    Manufacturer: "bg-primary-tint text-primary",
    Distributor: "bg-info-bg text-info",
    Both: "bg-success-bg text-success",
  };

  return (
    <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
      <div className="px-5 py-4 border-b border-border flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
            <Factory className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
            {t("internals.suppliers.title")}
          </h3>
          <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.suppliers.sub")}</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-[280px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("internals.suppliers.search")}
              className="pl-9 h-9 text-[13px]"
            />
          </div>
          <AddSupplierDialog onAdd={(newSupplier) => setSupplierList([newSupplier, ...supplierList])} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="bg-muted/40">
            <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <th className="px-5 py-2.5 font-semibold">Supplier</th>
              <th className="px-3 py-2.5 font-semibold">Status</th>
              <th className="px-3 py-2.5 font-semibold">Country</th>
              <th className="px-3 py-2.5 font-semibold">Region</th>
              <th className="px-3 py-2.5 font-semibold">Incoterm</th>
              <th className="px-5 py-2.5 font-semibold">{t("internals.suppliers.components")}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((sp) => (
              <tr key={sp.id} className="border-t border-border hover:bg-muted/30 transition-colors align-top">
                <td className="px-5 py-3">
                  <div className={`font-medium ${sp.active ? 'text-foreground' : 'text-muted-foreground'}`}>{sp.name}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5"><span className="font-mono">{sp.id}</span> &middot; {sp.email}</div>
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={sp.active}
                      onCheckedChange={() => handleToggleActive(sp.id)}
                      className="scale-75 origin-left"
                    />
                    <span className={`text-[11px] font-medium ${sp.active ? 'text-success' : 'text-muted-foreground'}`}>
                      {sp.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>
                </td>
                <td className={`px-3 py-3 whitespace-nowrap ${sp.active ? 'text-foreground' : 'text-muted-foreground'}`}>{sp.country}</td>
                <td className={`px-3 py-3 whitespace-nowrap ${sp.active ? 'text-muted-foreground' : 'text-muted-foreground/50'}`}>{sp.region}</td>
                <td className="px-3 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${sp.active ? 'bg-info-bg text-info' : 'bg-muted text-muted-foreground'}`}>
                    {sp.incoterm}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <div className={`flex flex-wrap gap-1.5 max-w-[520px] ${!sp.active && 'opacity-60'}`}>
                    {sp.components.map((c) => (
                      <Badge key={c} variant="secondary" className="font-normal text-[11px] bg-muted text-foreground">
                        {c}
                      </Badge>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="px-5 py-10 text-center text-muted-foreground text-[13px]">No matches</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ============================================================
// Towers panel
// ============================================================
function TowersPanel() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string>(towers[0].id);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return towers;
    return towers.filter(
      (tw) =>
        tw.model.toLowerCase().includes(s) ||
        tw.platform.toLowerCase().includes(s) ||
        tw.height.toLowerCase().includes(s),
    );
  }, [q]);
  const selected = towers.find((tw) => tw.id === selectedId) ?? towers[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4">
      <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="text-[14px] font-medium text-foreground">{t("internals.towers.title")}</h3>
          <p className="text-[11.5px] text-muted-foreground mt-0.5 mb-2">{t("internals.towers.sub")}</p>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("internals.towers.search")}
              className="pl-9 h-9 text-[13px]"
            />
          </div>
        </div>
        <ul className="max-h-[520px] overflow-y-auto">
          {filtered.map((tw) => {
            const active = tw.id === selectedId;
            return (
              <li key={tw.id}>
                <button
                  onClick={() => setSelectedId(tw.id)}
                  className={`w-full text-left px-4 py-3 border-b border-border transition-colors ${
                    active ? "bg-primary-tint" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-mono text-[13px] ${active ? "text-primary font-semibold" : "text-foreground"}`}>{tw.model}</span>
                    <span className="text-[11px] text-muted-foreground">{tw.height}</span>
                  </div>
                  <div className="text-[11.5px] text-muted-foreground mt-0.5">{tw.platform}</div>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
              <Building2 className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              {selected.platform} · {selected.model}
            </h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">{selected.height} · {selected.components.length} {t("internals.towers.components").toLowerCase()}</p>
          </div>
          <Badge variant="secondary" className="bg-info-bg text-info font-normal text-[11px]">
            {selected.components.reduce((a, c) => a + c.qty, 0)} unidades
          </Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/40">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Component</th>
                <th className="px-3 py-2.5 font-semibold">{t("internals.towers.category")}</th>
                <th className="px-5 py-2.5 font-semibold text-right">{t("internals.towers.qty")}</th>
              </tr>
            </thead>
            <tbody>
              {selected.components.map((c, i) => (
                <tr key={i} className="border-t border-border hover:bg-muted/30">
                  <td className="px-5 py-3 text-foreground">{c.name}</td>
                  <td className="px-3 py-3 text-muted-foreground">{c.category}</td>
                  <td className="px-5 py-3 text-right font-mono text-foreground">{c.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// Projects panel
// ============================================================
function ProjectsPanel() {
  const { t } = useI18n();
  const [view, setView] = useState<"list" | "cards">("cards");
  const [openId, setOpenId] = useState<string | null>(null);
  const open = projects.find((p) => p.id === openId);

  if (open) {
    return <ProjectDetail project={open} onBack={() => setOpenId(null)} />;
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-[15px] font-medium text-foreground">{t("internals.projects.title")}</h3>
          <p className="text-[12px] text-muted-foreground mt-0.5">{projects.length} {t("internals.projects.title").toLowerCase()}</p>
        </div>
        <div className="inline-flex rounded-md border border-border overflow-hidden">
          <button
            onClick={() => setView("list")}
            className={`px-3 h-8 inline-flex items-center gap-1.5 text-[12px] ${view === "list" ? "bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"}`}
          >
            <List className="h-3.5 w-3.5" /> {t("internals.projects.view.list")}
          </button>
          <button
            onClick={() => setView("cards")}
            className={`px-3 h-8 inline-flex items-center gap-1.5 text-[12px] border-l border-border ${view === "cards" ? "bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"}`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> {t("internals.projects.view.cards")}
          </button>
        </div>
      </div>

      {view === "cards" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {projects.map((p) => (
            <button
              key={p.id}
              onClick={() => setOpenId(p.id)}
              className="text-left"
            >
              <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)] hover:shadow-md hover:-translate-y-0.5 transition-all h-full">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <div className="text-[11px] font-mono text-muted-foreground">{p.code}</div>
                    <h4 className="text-[15px] font-semibold text-foreground mt-0.5">{p.name}</h4>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${statusTone[p.status]}`}>
                    {t(`status.${p.status}` as never)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-[12px]">
                  <div>
                    <div className="text-muted-foreground">{t("internals.projects.towers")}</div>
                    <div className="font-mono text-[15px] text-foreground mt-0.5">{p.towersCount}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">{t("internals.projects.lead")}</div>
                    <div className="font-mono text-[15px] text-foreground mt-0.5">{p.leadWeeks}<span className="text-[11px] text-muted-foreground ml-1">{t("common.weeks")}</span></div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-muted-foreground">{t("internals.projects.model")}</div>
                    <div className="text-foreground mt-0.5 truncate">{p.towerModel}</div>
                  </div>
                  <div className="col-span-2 flex items-center gap-1.5 text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{p.location} · {p.country}</span>
                  </div>
                </div>
              </Card>
            </button>
          ))}
        </div>
      ) : (
        <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-5 py-2.5 font-semibold">Project</th>
                  <th className="px-3 py-2.5 font-semibold">{t("internals.projects.location")}</th>
                  <th className="px-3 py-2.5 font-semibold">{t("internals.projects.model")}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{t("internals.projects.towers")}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">{t("internals.projects.lead")}</th>
                  <th className="px-5 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id} className="border-t border-border hover:bg-muted/30 transition-colors cursor-pointer" onClick={() => setOpenId(p.id)}>
                    <td className="px-5 py-3">
                      <div className="font-medium text-foreground">{p.name}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">{p.code}</div>
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">{p.location} · {p.country}</td>
                    <td className="px-3 py-3 text-foreground">{p.towerModel}</td>
                    <td className="px-3 py-3 text-right font-mono text-foreground">{p.towersCount}</td>
                    <td className="px-3 py-3 text-right font-mono text-foreground">{p.leadWeeks} <span className="text-muted-foreground text-[11px]">{t("common.weeks")}</span></td>
                    <td className="px-5 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${statusTone[p.status]}`}>
                        {t(`status.${p.status}` as never)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function ProjectDetail({ project, onBack }: { project: Project; onBack: () => void }) {
  const { t, lang } = useI18n();
  const fmtCur = (v: number) =>
    new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(v);

  // Derive initial price-list items from the project's tower BOM.
  const towerCode = project.towerModel.match(/T\d{3}/)?.[0] ?? "T001";
  const tower = towers.find((tw) => tw.id === towerCode) ?? towers[0];

  // Deterministic mock unit prices per category — for presentation purposes.
  const priceByCategory: Record<string, number> = {
    Lifting: 28400,
    "Access & Safety": 4800,
    Electrical: 6200,
    Lighting: 1450,
    Bolting: 38,
    HVAC: 3200,
  };
  const supplierForCategory: Record<string, string> = {
    Lifting: "Avanti Wind Systems",
    "Access & Safety": "Hailo Wind Systems",
    Electrical: "Schneider Electric",
    Lighting: "R. Stahl",
    Bolting: "Nord-Lock Group",
    HVAC: "Niedax Group",
  };

  type PriceItem = {
    id: string;
    name: string;
    category: string;
    supplier: string;
    qty: number;
    unitPrice: number;
    directToPark: boolean;
    extra: boolean;
  };

  const initialItems: PriceItem[] = tower.components.map((c, i) => ({
    id: `BOM-${i + 1}`,
    name: c.name,
    category: c.category,
    supplier: supplierForCategory[c.category] ?? "—",
    qty: c.qty * project.towersCount,
    unitPrice: priceByCategory[c.category] ?? 1000,
    // First mock decision: lifts & electrical big units go direct to park.
    directToPark: c.category === "Lifting" || c.name.includes("transformer"),
    extra: false,
  }));

  const [items, setItems] = useState<PriceItem[]>(initialItems);
  const [open, setOpen] = useState(false);

  const toggleDirect = (id: string) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, directToPark: !it.directToPark } : it)));

  const removeItem = (id: string) => setItems((prev) => prev.filter((it) => it.id !== id));

  const addExtra = (extra: Omit<PriceItem, "id" | "extra">) => {
    const id = `EXT-${Date.now().toString(36).slice(-5).toUpperCase()}`;
    setItems((prev) => [...prev, { ...extra, id, extra: true }]);
    setOpen(false);
  };

  const grandTotal = items.reduce((a, it) => a + it.qty * it.unitPrice, 0);
  const parkCount = items.filter((it) => it.directToPark).length;

  return (
    <div>
      <button onClick={onBack} className="text-[12.5px] text-primary hover:underline mb-4">
        {t("internals.projects.back")}
      </button>

      <Card className="p-6 border-border rounded-xl shadow-[var(--shadow-sm)] mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
          <div>
            <div className="text-[11px] font-mono text-muted-foreground">{project.code}</div>
            <h2 className="text-[22px] font-semibold text-foreground mt-1">{project.name}</h2>
            <div className="text-[13px] text-muted-foreground mt-1 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5" /> {project.location} · {project.country} · {project.region}
            </div>
          </div>
          <span className={`inline-flex items-center px-2.5 py-1 rounded text-[12px] font-medium ${statusTone[project.status]}`}>
            {t(`status.${project.status}` as never)}
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <DetailMetric icon={Building2} label={t("internals.projects.towers")} value={String(project.towersCount)} />
          <DetailMetric icon={Layers3} label={t("internals.projects.model")} value={project.towerModel} />
          <DetailMetric icon={Globe2} label={t("internals.projects.location")} value={`${project.location}`} />
          <DetailMetric icon={Calendar} label={t("internals.projects.lead")} value={`${project.leadWeeks} ${t("common.weeks")}`} />
        </div>
      </Card>

      <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
          <div>
            <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
              <Tag className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
              {t("internals.price.title")}
            </h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.price.sub")}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-3 text-[11.5px] text-muted-foreground mr-2">
              <span><span className="font-mono text-foreground">{items.length}</span> {t("internals.price.itemsCount")}</span>
              <span className="inline-flex items-center gap-1"><Warehouse className="h-3 w-3" /> <span className="font-mono text-foreground">{parkCount}</span> {t("internals.price.parkCount")}</span>
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px]">
                  <Plus className="h-4 w-4" strokeWidth={1.75} /> {t("internals.price.addExtra")}
                </Button>
              </DialogTrigger>
              <ExtraDialogContent onAdd={addExtra} />
            </Dialog>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/40">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">{t("internals.price.item")}</th>
                <th className="px-3 py-2.5 font-semibold">{t("internals.price.category")}</th>
                <th className="px-3 py-2.5 font-semibold">{t("internals.price.supplier")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("internals.price.qty")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("internals.price.unitPrice")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("internals.price.total")}</th>
                <th className="px-3 py-2.5 font-semibold text-center whitespace-nowrap">{t("internals.price.toPark")}</th>
                <th className="px-5 py-2.5 font-semibold"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-foreground">{it.name}</span>
                      {it.extra ? (
                        <Badge className="bg-warning-bg text-warning font-normal text-[10px] px-1.5 py-0">{t("internals.price.extra")}</Badge>
                      ) : (
                        <Badge variant="secondary" className="bg-muted text-muted-foreground font-normal text-[10px] px-1.5 py-0">{t("internals.price.bom")}</Badge>
                      )}
                    </div>
                    <div className="text-[10.5px] font-mono text-muted-foreground mt-0.5">{it.id}</div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{it.category}</td>
                  <td className="px-3 py-3 text-muted-foreground">{it.supplier}</td>
                  <td className="px-3 py-3 text-right font-mono text-foreground">{it.qty}</td>
                  <td className="px-3 py-3 text-right font-mono text-foreground">{fmtCur(it.unitPrice)}</td>
                  <td className="px-3 py-3 text-right font-mono text-foreground">{fmtCur(it.qty * it.unitPrice)}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <Switch checked={it.directToPark} onCheckedChange={() => toggleDirect(it.id)} />
                      <span className={`text-[10.5px] font-medium ${it.directToPark ? "text-success" : "text-muted-foreground"}`}>
                        {it.directToPark ? t("common.yes") : t("common.no")}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {it.extra && (
                      <button
                        onClick={() => removeItem(it.id)}
                        className="inline-flex items-center justify-center h-7 w-7 rounded text-muted-foreground hover:text-danger hover:bg-danger-bg transition-colors"
                        aria-label={t("internals.price.remove")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-muted/30">
                <td colSpan={5} className="px-5 py-3 text-right text-[12px] uppercase tracking-wider text-muted-foreground font-semibold">
                  {t("internals.price.grandTotal")}
                </td>
                <td className="px-3 py-3 text-right font-mono text-[14px] font-semibold text-foreground">{fmtCur(grandTotal)}</td>
                <td colSpan={2}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ============================================================
// Add-extra dialog
// ============================================================
function ExtraDialogContent({
  onAdd,
}: {
  onAdd: (extra: { name: string; category: string; supplier: string; qty: number; unitPrice: number; directToPark: boolean }) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Electrical");
  const [supplier, setSupplier] = useState(suppliers[0].name);
  const [qty, setQty] = useState<number>(1);
  const [unitPrice, setUnitPrice] = useState<number>(0);
  const [directToPark, setDirectToPark] = useState(false);

  const canSave = name.trim().length > 0 && qty > 0 && unitPrice >= 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    onAdd({ name: name.trim(), category, supplier, qty, unitPrice, directToPark });
    setName("");
    setQty(1);
    setUnitPrice(0);
    setDirectToPark(false);
  };

  const categories = ["Access & Safety", "Electrical", "Lighting", "Lifting", "HVAC", "Bolting"];

  return (
    <DialogContent className="sm:max-w-[520px]">
      <DialogHeader>
        <DialogTitle>{t("internals.price.addExtra.title")}</DialogTitle>
        <DialogDescription>{t("internals.price.addExtra.sub")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="grid gap-4 py-2">
        <div className="grid gap-1.5">
          <Label htmlFor="x-name" className="text-[12px]">{t("internals.price.item")}</Label>
          <Input id="x-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Custom HVAC kit, signage, ..." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="x-cat" className="text-[12px]">{t("internals.price.category")}</Label>
            <select
              id="x-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-[13px]"
            >
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="x-sup" className="text-[12px]">{t("internals.price.supplier")}</Label>
            <select
              id="x-sup"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-3 text-[13px]"
            >
              {suppliers.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="x-qty" className="text-[12px]">{t("internals.price.qty")}</Label>
            <Input id="x-qty" type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value))} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="x-price" className="text-[12px]">{t("internals.price.unitPrice")} (EUR)</Label>
            <Input id="x-price" type="number" min={0} value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} />
          </div>
        </div>
        <div className="flex items-center justify-between rounded-md border border-border px-3 py-2.5">
          <div className="flex items-center gap-2">
            <Warehouse className="h-4 w-4 text-muted-foreground" />
            <span className="text-[13px] text-foreground">{t("internals.price.toPark")}</span>
          </div>
          <Switch checked={directToPark} onCheckedChange={setDirectToPark} />
        </div>
        <DialogFooter>
          <Button type="submit" disabled={!canSave} className="bg-primary hover:bg-primary-dark">
            <Plus className="h-4 w-4" /> {t("common.add")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function DetailMetric({ icon: Icon, label, value }: { icon: typeof Boxes; label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border p-4 bg-muted/20">
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground uppercase tracking-wider">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-2 text-[15px] font-medium text-foreground">{value}</div>
    </div>
  );
}

// ============================================================
// Regions panel
// ============================================================
function RegionsPanel() {
  const { t } = useI18n();
  const [selectedRegion, setSelectedRegion] = useState<string | null>(null);

  const groups = useMemo(() => {
    const map = new Map<string, Project[]>();
    for (const p of projects) {
      const arr = map.get(p.region) ?? [];
      arr.push(p);
      map.set(p.region, arr);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
  }, []);

  const chartData = groups.map(([region, items]) => ({
    region,
    projects: items.length,
    towers: items.reduce((a, p) => a + p.towersCount, 0),
  }));

  return (
    <div className="space-y-4">
      <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
        <div className="mb-3">
          <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
            {t("internals.regions.title")}
          </h3>
          <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.regions.sub")}</p>
        </div>
        <div className="h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="region" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: "var(--color-muted)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
              <Bar
                dataKey="projects"
                name={t("internals.regions.projects")}
                fill="var(--color-primary)"
                radius={[6, 6, 0, 0]}
                onClick={(data) => {
                  if (data && (data.region || (data.payload && data.payload.region))) {
                    setSelectedRegion(data.region || data.payload.region);
                  }
                }}
                className="cursor-pointer hover:opacity-85 transition-opacity"
              />
              <Bar
                dataKey="towers"
                name={t("internals.regions.totalTowers")}
                fill="var(--color-info)"
                radius={[6, 6, 0, 0]}
                onClick={(data) => {
                  if (data && (data.region || (data.payload && data.payload.region))) {
                    setSelectedRegion(data.region || data.payload.region);
                  }
                }}
                className="cursor-pointer hover:opacity-85 transition-opacity"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Dialog to show list of projects in selected region */}
      <Dialog open={selectedRegion !== null} onOpenChange={(open) => !open && setSelectedRegion(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe2 className="h-5 w-5 text-primary" />
              Proyectos en la región: {selectedRegion}
            </DialogTitle>
            <DialogDescription>
              Listado completo de parques eólicos activos y suministro de internos contratado en {selectedRegion}.
            </DialogDescription>
          </DialogHeader>

          <div className="overflow-x-auto mt-4 rounded-lg border border-border">
            <table className="w-full text-[13px]">
              <thead className="bg-muted/40">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                  <th className="px-4 py-2.5 font-semibold">Código / Proyecto</th>
                  <th className="px-4 py-2.5 font-semibold">Modelo de Torre</th>
                  <th className="px-4 py-2.5 font-semibold">Ubicación</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Plazo</th>
                  <th className="px-4 py-2.5 font-semibold text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {projects
                  .filter((p) => p.region === selectedRegion)
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3 font-medium text-foreground">
                        <div>{p.name}</div>
                        <div className="text-[11px] text-muted-foreground">{p.code}</div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{p.towerModel}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.location} · {p.country}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium">
                        {p.leadWeeks} sem
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium ${
                            statusTone[p.status]
                          }`}
                        >
                          {p.status === "onTrack" && "En Curso"}
                          {p.status === "atRisk" && "En Riesgo"}
                          {p.status === "delayed" && "Retrasado"}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}