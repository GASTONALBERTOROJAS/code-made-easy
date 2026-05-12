import { useMemo, useState } from "react";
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
  Search,
  Ship,
  Tag,
  Truck,
  Wrench,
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
import { PageShell } from "@/components/page-shell";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/internals")({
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
  country: string;
  region: string;
  role: "Manufacturer" | "Distributor" | "Both";
  components: string[];
};

const suppliers: Supplier[] = [
  { id: "S-001", name: "Avanti Wind Systems", country: "🇩🇰 DK", region: "Europe North", role: "Manufacturer", components: ["Service lift 1000kg", "Service lift 500kg", "Fall arrest"] },
  { id: "S-002", name: "Hailo Wind Systems", country: "🇩🇪 DE", region: "Europe North", role: "Manufacturer", components: ["Internal ladder kit", "Platforms", "Fall arrest"] },
  { id: "S-003", name: "Niedax Group", country: "🇩🇪 DE", region: "Europe North", role: "Both", components: ["Cable tray section", "Cable ladder", "Mounting brackets"] },
  { id: "S-004", name: "Schneider Electric", country: "🇫🇷 FR", region: "Europe South", role: "Manufacturer", components: ["Switchgear cabinet 36kV", "MV transformer", "Control panel"] },
  { id: "S-005", name: "R. Stahl", country: "🇩🇪 DE", region: "Europe North", role: "Manufacturer", components: ["LED lighting set", "Ex-proof junction box", "Emergency lighting"] },
  { id: "S-006", name: "Nord-Lock Group", country: "🇸🇪 SE", region: "Europe North", role: "Manufacturer", components: ["Bolting M48 set", "Bolting M36 set", "Washers"] },
  { id: "S-007", name: "Power-Tech Electrics", country: "🇮🇳 IN", region: "APAC", role: "Distributor", components: ["Cable tray section", "Switchgear cabinet 36kV", "LV cabinet"] },
  { id: "S-008", name: "Marmon Towers", country: "🇨🇳 CN", region: "APAC", role: "Manufacturer", components: ["Internal ladder kit", "Platforms", "Service lift 500kg"] },
  { id: "S-009", name: "Iberica Componentes", country: "🇪🇸 ES", region: "Europe South", role: "Distributor", components: ["LED lighting set", "Cable ladder", "Mounting brackets"] },
  { id: "S-010", name: "TurkSteel Internals", country: "🇹🇷 TR", region: "MEA", role: "Both", components: ["Platforms", "Internal ladder kit", "Bolting M36 set"] },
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
  { id: "P-2026-029", code: "NDX-029", name: "Texas Plains II", towersCount: 36, towerModel: "Delta4000 / T032 · 145m", location: "Amarillo, TX", country: "🇺🇸 US", region: "North America", leadWeeks: 20, status: "delayed" },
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
}: {
  label: string;
  value: string;
  hint?: string;
  icon: typeof Boxes;
  accent: string;
}) {
  return (
    <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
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

function InternalsDashboard() {
  const { t, lang } = useI18n();
  const fmtCur = (v: number, c = "EUR") =>
    new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(v);

  return (
    <PageShell
      title={t("internals.title")}
      subtitle={t("internals.subtitle")}
      actions={
        <>
          <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] hover:bg-muted">
            <Download className="h-4 w-4" strokeWidth={1.75} /> {t("common.export")}
          </Button>
          <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px]">
            <PackageCheck className="h-4 w-4" strokeWidth={1.75} /> Import BOM
          </Button>
        </>
      }
    >
      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
        <Kpi label={t("internals.kpi.platforms")} value="4" hint="Delta3000 · 4000 · 5X · Gamma" icon={Layers3} accent="var(--color-primary)" />
        <Kpi label={t("internals.kpi.towers")} value="38" hint="50/60Hz · 105–165m" icon={Building2} accent="var(--color-info)" />
        <Kpi label={t("internals.kpi.commodities")} value="186" hint="12 categorías" icon={Boxes} accent="var(--color-chart-5)" />
        <Kpi label={t("internals.kpi.suppliers")} value="56" hint="14 países" icon={Factory} accent="var(--color-warning)" />
        <Kpi label={t("internals.kpi.prices")} value="2,418" hint="Vigentes hoy" icon={Tag} accent="var(--color-success)" />
        <Kpi label={t("internals.kpi.coverage")} value="91.4%" hint="BOM con precio activo" icon={Wrench} accent="var(--color-danger)" />
      </div>

      {/* Charts row 1 */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)] xl:col-span-2">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="text-[15px] font-medium text-foreground">{t("internals.spendByCategory")}</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.spendByCategory.sub")}</p>
            </div>
            <span className="text-[11px] text-muted-foreground">M€</span>
          </div>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categorySpend} margin={{ top: 5, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="category" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {categorySpend.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground">{t("internals.suppliersByCountry")}</h3>
          <p className="text-[12px] text-muted-foreground mt-0.5">56 proveedores activos</p>
          <div className="h-[280px] mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={suppliersByCountry}
                  dataKey="count"
                  nameKey="country"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {suppliersByCountry.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Logistics + BOM coverage */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)] xl:col-span-2">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
                <Truck className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
                {t("internals.logistics")}
              </h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.logistics.sub")}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "var(--color-primary)" }} /><Ship className="h-3 w-3" /> Sea</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: "var(--color-warning)" }} /><Truck className="h-3 w-3" /> Road</span>
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={logisticsByRegion} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="region" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                />
                <Bar dataKey="sea" stackId="a" fill="var(--color-primary)" radius={[0, 0, 0, 0]} />
                <Bar dataKey="road" stackId="a" fill="var(--color-warning)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground">{t("internals.bomCoverage")}</h3>
          <p className="text-[12px] text-muted-foreground mt-0.5 mb-4">{t("internals.bomCoverage.sub")}</p>
          <ul className="space-y-3.5">
            {bomCoverage.map((b) => {
              const pct = Math.round((b.priced / b.required) * 100);
              const tone = pct >= 95 ? "text-success" : pct >= 85 ? "text-warning" : "text-danger";
              return (
                <li key={b.tower}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[12.5px] font-medium text-foreground truncate pr-2">{b.tower}</span>
                    <span className={`text-[11.5px] font-mono ${tone}`}>{pct}%</span>
                  </div>
                  <Progress value={pct} className="h-1.5" />
                  <p className="text-[10.5px] text-muted-foreground mt-1 font-mono">{b.priced} / {b.required} componentes</p>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Recent prices */}
      <Card className="p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div>
            <h3 className="text-[15px] font-medium text-foreground">{t("internals.recentPrices")}</h3>
            <p className="text-[12px] text-muted-foreground mt-0.5">Tower × Commodity × Supplier × Region · incoterm</p>
          </div>
          <Button variant="ghost" className="h-8 text-[12px] text-primary hover:bg-primary-tint">
            {t("common.viewAll")} →
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/40">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Tower</th>
                <th className="px-3 py-2.5 font-semibold">Commodity</th>
                <th className="px-3 py-2.5 font-semibold">Supplier</th>
                <th className="px-3 py-2.5 font-semibold">Region</th>
                <th className="px-3 py-2.5 font-semibold">Incoterm</th>
                <th className="px-3 py-2.5 font-semibold text-right">Price</th>
                <th className="px-5 py-2.5 font-semibold">Date</th>
              </tr>
            </thead>
            <tbody>
              {recentPrices.map((r, i) => (
                <tr key={i} className="border-t border-border hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3 font-mono text-[12px] text-foreground">{r.tower}</td>
                  <td className="px-3 py-3 text-foreground">{r.commodity}</td>
                  <td className="px-3 py-3 text-muted-foreground">{r.supplier}</td>
                  <td className="px-3 py-3 text-muted-foreground">{r.region}</td>
                  <td className="px-3 py-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-info-bg text-info">{r.incoterm}</span>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-[12.5px] text-foreground">{fmtCur(r.price, r.currency)}</td>
                  <td className="px-5 py-3 font-mono text-[11.5px] text-muted-foreground">{r.date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageShell>
  );
}