import { createFileRoute } from "@tanstack/react-router";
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
} from "recharts";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { PageShell } from "@/components/page-shell";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/dashboard")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Dashboard — VEGA ERP" },
      { name: "description", content: "Steel Towers operations overview." },
    ],
  }),
});

const spendData = [
  { m: "Jul", steel: 12.4, internals: 4.1, logistics: 1.8 },
  { m: "Aug", steel: 14.1, internals: 4.6, logistics: 2.0 },
  { m: "Sep", steel: 11.8, internals: 5.2, logistics: 1.7 },
  { m: "Oct", steel: 16.2, internals: 5.8, logistics: 2.4 },
  { m: "Nov", steel: 18.7, internals: 6.1, logistics: 2.6 },
  { m: "Dec", steel: 17.3, internals: 6.8, logistics: 2.9 },
];

const pipelineData = [
  { phase: "phase.analysis", count: 8, color: "var(--color-info)" },
  { phase: "phase.steel", count: 12, color: "var(--color-primary)" },
  { phase: "phase.internals", count: 9, color: "var(--color-chart-5)" },
  { phase: "phase.conversion", count: 6, color: "var(--color-warning)" },
  { phase: "phase.awarded", count: 4, color: "var(--color-success)" },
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
    <Card className="p-5 border-border shadow-[var(--shadow-sm)] hover:shadow-[var(--shadow-md)] transition-shadow rounded-xl">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[12px] font-medium text-muted-foreground uppercase tracking-wider">{label}</p>
          <p className="mt-2 text-[28px] font-semibold tracking-tight text-foreground leading-none">{value}</p>
          <div className={`mt-3 inline-flex items-center gap-1 text-[12px] font-medium ${positive ? "text-success" : "text-danger"}`}>
            {positive ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            {delta}
          </div>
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

function StatusBadge({ tone, children }: { tone: "success" | "warning" | "danger" | "info"; children: React.ReactNode }) {
  const map = {
    success: "bg-success-bg text-success",
    warning: "bg-warning-bg text-warning",
    danger: "bg-danger-bg text-danger",
    info: "bg-info-bg text-info",
  };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${map[tone]}`}>
      {children}
    </span>
  );
}

function Dashboard() {
  const { t } = useI18n();

  const projects = [
    { name: "Markbygden Ext.", country: "🇸🇪 SE", phase: "Steel", progress: 62, status: "onTrack", towers: 48 },
    { name: "Cádiz Offshore II", country: "🇪🇸 ES", phase: "Conversion", progress: 81, status: "atRisk", towers: 22 },
    { name: "Aydın Wind Park", country: "🇹🇷 TR", phase: "Internals", progress: 44, status: "onTrack", towers: 36 },
    { name: "Brandenburg North", country: "🇩🇪 DE", phase: "Awarded", progress: 100, status: "approved", towers: 60 },
    { name: "Patagonia Sur", country: "🇦🇷 AR", phase: "Analysis", progress: 18, status: "delayed", towers: 28 },
  ];

  const activity = [
    { who: "Pablo G.", action: "submitted RFQ to Dillinger Hütte", target: "Markbygden Ext. · §2", time: "12m" },
    { who: "Jhonas K.", action: "approved internals quote", target: "Aydın Wind Park", time: "1h" },
    { who: "Oriol A.", action: "selected torrero (Gestamp)", target: "Cádiz Offshore II", time: "3h" },
    { who: "Ecko L.", action: "negotiated -4.2% on plates", target: "Patagonia Sur", time: "5h" },
    { who: "System", action: "FX alert TRY/EUR ±3%", target: "Aydın Wind Park", time: "8h" },
  ];

  const alerts = [
    { tone: "danger" as const, title: "Cádiz Offshore II", msg: "Conversion deadline in 3 days, 2 quotes missing" },
    { tone: "warning" as const, title: "Aydın Wind Park", msg: "TRY exposure above 1.2M€ threshold" },
    { tone: "warning" as const, title: "Patagonia Sur", msg: "Steel baseline +6.4% over budget" },
    { tone: "info" as const, title: "Brandenburg North", msg: "Awarding signed — logistics handover" },
  ];

  const milestones = [
    { date: "May 12", label: "Markbygden — Awarding committee", days: 3 },
    { date: "May 15", label: "Aydın — Internals freeze", days: 6 },
    { date: "May 22", label: "Patagonia — Analysis review", days: 13 },
    { date: "Jun 02", label: "Cádiz — Decision matrix lock", days: 24 },
  ];

  return (
    <PageShell
      title={t("dash.title")}
      subtitle={t("dash.subtitle")}
      actions={
        <>
          <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] text-foreground hover:bg-muted">
            <Download className="h-4 w-4" strokeWidth={1.75} /> {t("common.export")}
          </Button>
          <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px]">
            <FileBarChart className="h-4 w-4" strokeWidth={1.75} /> Reports
          </Button>
        </>
      }
    >
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <Kpi label={t("dash.kpi.activeProjects")} value="39" delta="+4 vs last mo." positive icon={FolderKanban} accent="var(--color-primary)" />
        <Kpi label={t("dash.kpi.openRfqs")} value="127" delta="+12 this week" positive icon={Layers} accent="var(--color-info)" />
        <Kpi label={t("dash.kpi.pendingAward")} value="6" delta="2 overdue" icon={Gavel} accent="var(--color-warning)" />
        <Kpi label={t("dash.kpi.savings")} value="€ 4.82M" delta="+1.3 pts" positive icon={TrendingUp} accent="var(--color-success)" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card className="xl:col-span-2 p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <div className="flex items-start justify-between mb-4">
            <div>
              <h3 className="text-[15px] font-medium text-foreground">{t("dash.spend")}</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">{t("dash.spend.sub")}</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <Legend color="var(--color-primary)" label={t("nav.steel")} />
              <Legend color="var(--color-chart-5)" label={t("nav.internals")} />
              <Legend color="var(--color-warning)" label={t("nav.logistics")} />
            </div>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spendData} margin={{ top: 5, right: 8, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-primary)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-primary)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-5)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--color-chart-5)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="g3" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-warning)" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="var(--color-warning)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="m" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="steel" stroke="var(--color-primary)" strokeWidth={2} fill="url(#g1)" />
                <Area type="monotone" dataKey="internals" stroke="var(--color-chart-5)" strokeWidth={2} fill="url(#g2)" />
                <Area type="monotone" dataKey="logistics" stroke="var(--color-warning)" strokeWidth={2} fill="url(#g3)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground">{t("dash.pipeline")}</h3>
          <p className="text-[12px] text-muted-foreground mt-0.5">{t("dash.pipeline.sub")}</p>
          <div className="h-[230px] mt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineData.map((p) => ({ ...p, phase: t(p.phase as never) }))} margin={{ top: 5, right: 4, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="phase" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "var(--color-muted)" }}
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Projects table + alerts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
        <Card className="xl:col-span-2 p-0 border-border rounded-xl shadow-[var(--shadow-sm)] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <div>
              <h3 className="text-[15px] font-medium text-foreground">{t("nav.projects")}</h3>
              <p className="text-[12px] text-muted-foreground mt-0.5">Top 5 active</p>
            </div>
            <Button variant="ghost" className="h-8 text-[12px] text-primary hover:bg-primary-tint">
              {t("common.viewAll")} →
            </Button>
          </div>
          <table className="w-full text-[13px]">
            <thead className="bg-muted/40">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Project</th>
                <th className="px-3 py-2.5 font-semibold">Phase</th>
                <th className="px-3 py-2.5 font-semibold">Towers</th>
                <th className="px-3 py-2.5 font-semibold w-[180px]">Progress</th>
                <th className="px-5 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.name} className="border-t border-border hover:bg-muted/30 transition-colors">
                  <td className="px-5 py-3">
                    <div className="font-medium text-foreground">{p.name}</div>
                    <div className="text-[11px] text-muted-foreground">{p.country}</div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{p.phase}</td>
                  <td className="px-3 py-3 font-mono text-[12px] text-foreground">{p.towers}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Progress value={p.progress} className="h-1.5 flex-1" />
                      <span className="text-[11px] font-mono text-muted-foreground w-9 text-right">{p.progress}%</span>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    {p.status === "onTrack" && <StatusBadge tone="success"><CheckCircle2 className="h-3 w-3" />{t("status.onTrack")}</StatusBadge>}
                    {p.status === "atRisk" && <StatusBadge tone="warning"><AlertTriangle className="h-3 w-3" />{t("status.atRisk")}</StatusBadge>}
                    {p.status === "delayed" && <StatusBadge tone="danger"><Clock className="h-3 w-3" />{t("status.delayed")}</StatusBadge>}
                    {p.status === "approved" && <StatusBadge tone="info"><CheckCircle2 className="h-3 w-3" />{t("status.approved")}</StatusBadge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground mb-3">{t("dash.alerts")}</h3>
          <div className="space-y-2.5">
            {alerts.map((a, i) => {
              const tones = {
                danger: "border-l-danger bg-danger-bg/40",
                warning: "border-l-warning bg-warning-bg/40",
                info: "border-l-info bg-info-bg/40",
                success: "border-l-success bg-success-bg/40",
              };
              return (
                <div key={i} className={`border-l-2 rounded-r-md px-3 py-2.5 ${tones[a.tone]}`}>
                  <div className="text-[12.5px] font-semibold text-foreground">{a.title}</div>
                  <div className="text-[11.5px] text-muted-foreground mt-0.5">{a.msg}</div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Activity + milestones */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card className="xl:col-span-2 p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground mb-4">{t("dash.activity")}</h3>
          <ul className="space-y-3.5">
            {activity.map((a, i) => (
              <li key={i} className="flex items-start gap-3">
                <div className="h-7 w-7 shrink-0 rounded-full bg-primary-tint text-primary flex items-center justify-center text-[11px] font-semibold">
                  {a.who.split(" ").map((s) => s[0]).join("").slice(0, 2)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-foreground">
                    <span className="font-medium">{a.who}</span>{" "}
                    <span className="text-muted-foreground">{a.action}</span>{" "}
                    <span className="font-mono text-[11.5px] text-warning">{a.target}</span>
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">{a.time}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
          <h3 className="text-[15px] font-medium text-foreground mb-4">{t("dash.upcoming")}</h3>
          <ul className="space-y-3">
            {milestones.map((m, i) => (
              <li key={i} className="flex items-center gap-3">
                <div className="flex flex-col items-center justify-center h-11 w-11 rounded-md bg-primary-tint text-primary shrink-0">
                  <span className="text-[9px] font-medium uppercase leading-none">{m.date.split(" ")[0]}</span>
                  <span className="text-[14px] font-semibold leading-none mt-0.5">{m.date.split(" ")[1]}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[12.5px] font-medium text-foreground truncate">{m.label}</p>
                  <p className="text-[11px] text-muted-foreground">in {m.days} days</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </PageShell>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
