import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { 
  Factory, FolderKanban, AlertTriangle, ArrowRight,
  PieChart, Activity, Bell, CheckCircle
} from "lucide-react";
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart as RechartsPieChart, Pie, Cell, Legend
} from "recharts";
import { getFlangesDemandProjects, getFlangesContracts } from "@/functions/flanges-contracts";
import { type Project, type Contract } from "@/lib/types";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/flanges/")({
  loader: async () => {
    const { projects } = await getFlangesDemandProjects();
    const contracts = await getFlangesContracts();
    return { projects, contracts };
  },
  component: SteelDashboard,
});

// Mock data for the Capacity vs Demand chart
const chartData = [
  { month: "Jul '26", capacity: 20000, demand: 8000 },
  { month: "Aug '26", capacity: 20000, demand: 15000 },
  { month: "Sep '26", capacity: 20000, demand: 25000 }, // Demand exceeds capacity
  { month: "Oct '26", capacity: 20000, demand: 18000 },
  { month: "Nov '26", capacity: 20000, demand: 12000 },
  { month: "Dec '26", capacity: 20000, demand: 10000 },
];

function SteelDashboard() {
  const { t, lang } = useI18n();
  const { projects: loadedProjects, contracts: loadedContracts } = Route.useLoaderData();
  const projects = loadedProjects as unknown as Project[];
  const contracts = loadedContracts as unknown as Contract[];
  
  // KPIs Contratos
  const activeContracts = contracts; // Assuming all returned are active or we filter if needed
  const totalVolume = activeContracts.reduce((acc, c) => acc + (c.targetVolumeT || 0), 0);
  const totalConsumed = activeContracts.reduce((acc, c) => acc + (c.consumedVolumeT || 0), 0);
  const totalAvailable = totalVolume - totalConsumed;

  // KPIs Proyectos
  const activeProjects = projects.filter(p => !["delivered", "sourcing_rejected"].includes(p.status));
  const totalDemand = activeProjects.reduce((acc, p) => acc + (p.flangesRequiredT || 0), 0);
  
  const spotProjects = activeProjects.filter(p => p.spotRequired);
  const spotVolume = spotProjects.reduce((acc, p) => acc + (p.flangesRequiredT || 0), 0);

  const unreadAlerts: Array<{ id: string; severity: string; message: string; context: string[] }> = [];
  const criticalAlerts = unreadAlerts.filter(n => n.severity === "CRITICAL");

  // Regional Distribution
  const regionData = activeProjects.reduce((acc, p) => {
    const reqT = p.flangesRequiredT || 0;
    const existing = acc.find((item) => item.name === p.region);
    if (existing) existing.value += reqT;
    else acc.push({ name: p.region, value: reqT });
    return acc;
  }, [] as { name: string; value: number }[]).sort((a,b) => b.value - a.value);
  
  const REGION_COLORS = ['var(--color-primary)', 'var(--color-info)', 'var(--color-success)', 'var(--color-warning)', 'var(--color-danger)'];

  const fmt = (v: number) => new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US").format(Math.round(v));

  return (
    <PageShell 
      title={t("flanges.dashboard.title")} 
      subtitle={t("flanges.dashboard.subtitle")}
    >
      <div className="grid gap-6">
        
        {/* TOP KPIs - Glassmorphic / Clean Aesthetics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] flex flex-col justify-between bg-gradient-to-br from-white to-primary/5 rounded-2xl relative overflow-hidden transition-all duration-300 hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <Factory className="h-24 w-24" />
            </div>
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-3">
                <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary backdrop-blur-md">
                  <Factory className="h-4 w-4" />
                </div>
                <p className="text-[12.5px] font-medium text-muted-foreground uppercase tracking-wider">{t("flanges.dashboard.kpi.availableCapacity")}</p>
              </div>
              <div>
                <p className="text-4xl font-light text-foreground">{fmt(totalAvailable)}<span className="text-lg font-normal text-muted-foreground ml-1">t</span></p>
                <p className="text-[13px] text-muted-foreground mt-2 font-medium">{t("flanges.dashboard.kpi.availableCapacitySub", { total: fmt(totalVolume), count: activeContracts.length })}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6 border-0 shadow-[var(--shadow-card)] flex flex-col justify-between bg-white rounded-2xl transition-all duration-300 hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-full bg-info/10 flex items-center justify-center text-info">
                <FolderKanban className="h-4 w-4" />
              </div>
              <p className="text-[12.5px] font-medium text-muted-foreground uppercase tracking-wider">{t("flanges.dashboard.kpi.pendingDemand")}</p>
            </div>
            <div>
              <p className="text-4xl font-light text-foreground">{fmt(totalDemand)}<span className="text-lg font-normal text-muted-foreground ml-1">t</span></p>
              <p className="text-[13px] text-muted-foreground mt-2 font-medium">{t("flanges.dashboard.kpi.pendingDemandSub", { count: activeProjects.length })}</p>
            </div>
          </Card>

          <Card className="p-6 border-0 shadow-[var(--shadow-card)] flex flex-col justify-between bg-gradient-to-br from-danger/10 to-danger/5 rounded-2xl transition-all duration-300 hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5 group relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10">
              <AlertTriangle className="h-24 w-24 text-danger" />
            </div>
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-3">
                <div className="h-8 w-8 rounded-full bg-danger/20 flex items-center justify-center text-danger group-hover:bg-danger/30 transition-colors">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <p className="text-[12.5px] font-bold text-danger-dark uppercase tracking-wider">{t("flanges.dashboard.kpi.spotExposure")}</p>
              </div>
              <div>
                <p className="text-4xl font-light text-danger-dark">{fmt(spotVolume)}<span className="text-lg font-normal text-danger/60 ml-1">t</span></p>
                <p className="text-[13px] text-danger-dark/80 mt-2 font-medium">{t("flanges.dashboard.kpi.spotExposureSub", { count: spotProjects.length })}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6 border-0 shadow-[var(--shadow-card)] flex flex-col justify-between bg-white rounded-2xl transition-all duration-300 hover:shadow-[var(--shadow-md)] hover:-translate-y-0.5">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-full bg-warning/10 flex items-center justify-center text-warning">
                <Bell className="h-4 w-4" />
              </div>
              <p className="text-[12.5px] font-medium text-muted-foreground uppercase tracking-wider">{t("flanges.dashboard.kpi.activeAlerts")}</p>
            </div>
            <div>
              <p className="text-4xl font-light text-foreground">{unreadAlerts.length}</p>
              <p className="text-[13px] text-muted-foreground mt-2 font-medium">{t("flanges.dashboard.kpi.activeAlertsSub", { count: criticalAlerts.length })}</p>
            </div>
          </Card>
        </div>

        {/* MAIN CHART - Capacity vs Demand */}
        <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-semibold flex items-center gap-2 text-foreground">{t("flanges.dashboard.chart.title")}</h3>
              <p className="text-[13px] text-muted-foreground mt-0.5">{t("flanges.dashboard.chart.subtitle")}</p>
            </div>
          </div>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorCapacity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorDemand" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-warning)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="var(--color-warning)" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" opacity={0.5} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--color-muted-foreground)' }} />
                <RechartsTooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: 'var(--shadow-lg)', backgroundColor: 'var(--color-card)', fontSize: '13px' }}
                  itemStyle={{ color: 'var(--color-foreground)', fontWeight: 500 }}
                />
                <Area type="monotone" dataKey="capacity" name={t("flanges.dashboard.chart.capacity")} stroke="var(--color-primary)" strokeWidth={3} fillOpacity={1} fill="url(#colorCapacity)" />
                <Area type="monotone" dataKey="demand" name={t("flanges.dashboard.chart.demand")} stroke="var(--color-warning)" strokeWidth={3} fillOpacity={1} fill="url(#colorDemand)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* BOTTOM SPLIT */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Regional Distribution */}
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-semibold flex items-center gap-2"><PieChart className="h-5 w-5 text-primary" /> {t("flanges.dashboard.regional.title")}</h3>
            </div>
            <div className="flex-1 min-h-[250px] w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <RechartsPieChart>
                  <Pie
                    data={regionData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={85}
                    paddingAngle={2}
                    dataKey="value"
                    stroke="none"
                  >
                    {regionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={REGION_COLORS[index % REGION_COLORS.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip 
                    formatter={(value: number, name: string) => [`${fmt(value)} t`, name]}
                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: 'var(--shadow-lg)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }} />
                </RechartsPieChart>
              </ResponsiveContainer>
              <div className="absolute top-[40%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                <p className="text-[10px] text-muted-foreground uppercase font-semibold">{t("flanges.dashboard.regional.total")}</p>
                <p className="text-[16px] font-bold text-foreground">{fmt(totalDemand)}t</p>
              </div>
            </div>
          </Card>

          {/* Contracts Summary */}
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[16px] font-semibold flex items-center gap-2"><Factory className="h-5 w-5 text-primary" /> {t("flanges.dashboard.contracts.title")}</h3>
              <Link to="/flanges/contracts">
                <Button variant="ghost" size="sm" className="h-8 text-[13px] gap-1.5 text-primary hover:bg-primary/5 rounded-lg">{t("flanges.dashboard.contracts.viewAll")} <ArrowRight className="h-3.5 w-3.5"/></Button>
              </Link>
            </div>
            <div className="space-y-6 flex-1">
              {activeContracts.slice(0, 4).map(c => {
                const targetT = c.targetVolumeT || 1;
                const consumedT = c.consumedVolumeT || 0;
                const pct = (consumedT / targetT) * 100;
                return (
                  <div key={c.id} className="group">
                    <div className="flex justify-between items-end mb-2">
                      <div>
                        <p className="font-semibold text-[14px] text-foreground">{c.supplierName}</p>
                        <p className="text-[12px] text-muted-foreground">{c.id}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-[13px] font-medium text-foreground">{fmt(consumedT)} / {fmt(targetT)}t</p>
                        <p className="text-[11px] font-medium text-muted-foreground">{t("flanges.dashboard.contracts.consumed", { pct: pct.toFixed(1) })}</p>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-muted/50 overflow-hidden rounded-full shadow-inner">
                      <div 
                        className={`h-full rounded-full transition-all duration-1000 ease-out ${pct > 90 ? "bg-gradient-to-r from-danger to-danger/80" : pct > 75 ? "bg-gradient-to-r from-warning to-warning/80" : "bg-gradient-to-r from-primary to-primary-light"}`} 
                        style={{ width: `${Math.min(pct, 100)}%` }} 
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Alerts Center */}
          <Card className="p-6 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-[16px] font-semibold flex items-center gap-2"><Activity className="h-5 w-5 text-warning" /> {t("flanges.dashboard.alerts.title")}</h3>
            </div>
            <div className="space-y-3 flex-1 overflow-y-auto max-h-[340px] pr-2 custom-scrollbar">
              {unreadAlerts.length > 0 ? unreadAlerts.map(alert => (
                <div key={alert.id} className={`p-4 rounded-xl border-0 shadow-[var(--shadow-sm)] transition-all hover:shadow-[var(--shadow-md)] ${alert.severity === "CRITICAL" ? "bg-gradient-to-r from-danger/10 to-danger/5" : alert.severity === "HIGH" ? "bg-gradient-to-r from-warning/10 to-warning/5" : "bg-gradient-to-r from-info/10 to-info/5"}`}>
                  <div className="flex gap-3.5">
                    <div className="mt-0.5 shrink-0">
                      {alert.severity === "CRITICAL" ? (
                        <div className="h-8 w-8 rounded-full bg-danger/20 flex items-center justify-center backdrop-blur-sm">
                          <AlertTriangle className="h-4 w-4 text-danger" />
                        </div>
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-warning/20 flex items-center justify-center backdrop-blur-sm">
                          <Bell className="h-4 w-4 text-warning-dark" />
                        </div>
                      )}
                    </div>
                    <div>
                      <p className={`text-[14px] font-semibold ${alert.severity === "CRITICAL" ? "text-danger-dark" : "text-warning-dark"}`}>{alert.message}</p>
                      <ul className="mt-2 space-y-1">
                        {alert.context.map((ctx: string, i: number) => (
                          <li key={i} className="text-[12px] text-muted-foreground/90 font-medium flex items-center gap-1.5">
                            <div className="h-1 w-1 rounded-full bg-muted-foreground/50" /> {ctx}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )) : (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground text-[14px]">
                  <div className="h-16 w-16 rounded-full bg-success/10 flex items-center justify-center mb-4">
                    <CheckCircle className="h-8 w-8 text-success" />
                  </div>
                  <p className="font-medium">{t("flanges.dashboard.alerts.empty")}</p>
                  <p className="text-[12px] mt-1">{t("flanges.dashboard.alerts.caughtUp")}</p>
                </div>
              )}
            </div>
          </Card>

        </div>
      </div>
    </PageShell>
  );
}
