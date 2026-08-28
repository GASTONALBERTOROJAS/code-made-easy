import { useState, useMemo, Fragment } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Search, FolderKanban, AlertTriangle, CalendarDays, MapPin, Check, Factory, ChevronRight, ChevronDown } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS, COUNTRY_NAMES, REGIONS } from "@/lib/constants";
import { type Project, type ProjectStatus } from "@/lib/types";
import { getFlangesDemandProjects } from "@/functions/flanges-contracts";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/flanges/projects/")({
  loader: async () => {
    const { projects } = await getFlangesDemandProjects();
    return projects;
  },
  component: ProjectsPage,
});

function ProjectsPage() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const projects = Route.useLoaderData() as unknown as Project[];
  const [q, setQ] = useState<string[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [expandedYears, setExpandedYears] = useState<Record<string, boolean>>({});

  const toggleYear = (year: string) => {
    setExpandedYears(prev => ({ ...prev, [year]: !prev[year] }));
  };

  const searchOptions = useMemo(() => {
    const options = new Set<string>();
    projects.forEach(p => {
      options.add(p.name);
      options.add(p.customer);
      options.add(p.id);
    });
    return Array.from(options).sort();
  }, [projects]);

  const filtered = useMemo(() => {
    const res = projects.filter(p => {
      let matchesSearch = true;
      if (q.length > 0) {
        matchesSearch = q.some(term => 
          p.name === term || p.customer === term || p.id === term
        );
      }
      if (!matchesSearch) return false;
      if (filterStatus !== "all" && p.status !== filterStatus) return false;
      return true;
    });

    return res.sort((a, b) => {
      // Priority 1: Volume Shortfall
      if (a.volumeShortfall && !b.volumeShortfall) return -1;
      if (!a.volumeShortfall && b.volumeShortfall) return 1;
      
      // Priority 2: Spot Required
      if (a.spotRequired && !b.spotRequired) return -1;
      if (!a.spotRequired && b.spotRequired) return 1;
      
      return 0;
    });
  }, [q, filterStatus]);

  // Aggregation for Master Schedule (Region x Manufacturer x Month)
  const masterSchedule = useMemo(() => {
    const data: Record<string, Record<string, Record<string, { total: number, uncovered: number }>>> = {};
    const allMonths = new Set<string>();
    
    filtered.forEach(p => {
      const mName = p.supplier1Name && p.supplier1Name !== "-" ? p.supplier1Name : "Unassigned";
      
      let region = "Global";
      if (mName !== "Unassigned") {
        const parts = mName.split("-");
        const countryName = parts.length > 1 ? parts[parts.length - 1].trim() : "";
        const countryCode = Object.keys(COUNTRY_NAMES).find(code => COUNTRY_NAMES[code].toLowerCase() === countryName.toLowerCase()) || countryName;
        const foundRegion = Object.keys(REGIONS).find(reg => REGIONS[reg].includes(countryCode));
        if (foundRegion) region = foundRegion;
      }

      if (!data[region]) data[region] = {};
      if (!data[region][mName]) data[region][mName] = {};
      
      const totalAssigned = p.contractAssignments.reduce((sum, a) => sum + a.tonnageAssigned, 0);
      const uncoveredRatio = p.flangesRequiredT > 0 ? Math.max(0, (p.flangesRequiredT - totalAssigned) / p.flangesRequiredT) : 0;

      p.exworksSchedule.forEach(exw => {
        allMonths.add(exw.month);
        if (!data[region][mName][exw.month]) {
          data[region][mName][exw.month] = { total: 0, uncovered: 0 };
        }
        data[region][mName][exw.month].total += exw.tonnage;
        data[region][mName][exw.month].uncovered += exw.tonnage * uncoveredRatio;
      });
    });

    const months = Array.from(allMonths).sort();
    
    // Group by year
    const byYear: Record<string, string[]> = {};
    months.forEach(m => {
      const year = m.split('-')[0];
      if (!byYear[year]) byYear[year] = [];
      byYear[year].push(m);
    });
    
    const scheduleByYear = Object.entries(byYear).sort(([a], [b]) => a.localeCompare(b));

    return { data, months, scheduleByYear };
  }, [filtered]);

  const krAlerts = useMemo(() => {
    const alerts: { supplier: string, projectName: string, projectId: string, deadline: string, deadlineDate: Date }[] = [];
    const now = new Date();
    // For testing/mock purposes, since all projects are delivered in 2026, let's treat "now" as a specific date close to project deadlines if needed, 
    // but the task just requires the logic. We will use the actual current date.
    
    filtered.forEach(p => {
      p.contractAssignments.forEach(a => {
        const cName = (a.contractName || "").toLowerCase();
        const isSamsung = cName.includes("samsung");
        const isPosco = cName.includes("posco");
        
        if (isSamsung || isPosco) {
          p.exworksSchedule.forEach(exw => {
            const [y, m] = exw.month.split('-');
            const exwMonth = new Date(parseInt(y), parseInt(m) - 1, 1);
            const targetMonth = new Date(exwMonth.getFullYear(), exwMonth.getMonth() - 2, 1);
            let deadlineDate = new Date(targetMonth);
            
            if (isSamsung) {
              let tuesdaysCount = 0;
              for (let d = 1; d <= 31; d++) {
                deadlineDate.setDate(d);
                if (deadlineDate.getDay() === 2) tuesdaysCount++;
                if (tuesdaysCount === 3) break;
              }
            } else if (isPosco) {
              deadlineDate = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);
              while (deadlineDate.getDay() !== 4) {
                deadlineDate.setDate(deadlineDate.getDate() - 1);
              }
            }
            
            // Just for demonstration, we will show alerts that are in the future or recently passed.
            const diffDays = (deadlineDate.getTime() - now.getTime()) / (1000 * 3600 * 24);
            if (diffDays <= 90 && diffDays >= -30) {
              alerts.push({
                supplier: isSamsung ? "Samsung" : "Posco",
                projectName: p.name,
                projectId: p.id,
                deadline: deadlineDate.toLocaleDateString(),
                deadlineDate
              });
            }
          });
        }
      });
    });
    
    return alerts.sort((a, b) => a.deadlineDate.getTime() - b.deadlineDate.getTime()).slice(0, 5); // top 5
  }, [filtered]);

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(v);

  const formatMonth = (yyyy_mm: string) => {
    const [y, m] = yyyy_mm.split('-');
    const date = new Date(parseInt(y), parseInt(m) - 1, 1);
    const monthName = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { month: 'long' }).format(date);
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${y}`;
  };

  return (
    <PageShell 
      title={t("projects.title" as never)} 
      subtitle={t("projects.subtitle" as never)}
    >
      {krAlerts.length > 0 && (
        <div className="mb-6 bg-warning/10 border border-warning/30 rounded-xl p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-warning-foreground font-semibold">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <span>Alertas de Nominación (KR Mills)</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-1">
            {krAlerts.map((alert, i) => (
              <div key={i} className="bg-white/60 p-3 rounded-lg border border-warning/20 shadow-sm text-[13px]">
                <div className="font-bold flex items-center justify-between">
                  <span>{alert.supplier}</span>
                  <span className="text-danger font-mono text-[11px] bg-danger/10 px-1.5 py-0.5 rounded">Vence: {alert.deadline}</span>
                </div>
                <div className="text-muted-foreground mt-1">
                  Proyecto: <span className="font-medium text-foreground">{alert.projectName}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Tabs defaultValue="list" className="w-full">
        <TabsList className="mb-6 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="list" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><FolderKanban className="h-3.5 w-3.5" /> {t("projects.tab.list" as never)}</TabsTrigger>
          <TabsTrigger value="schedule" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary"><CalendarDays className="h-3.5 w-3.5" /> {t("projects.tab.schedule" as never)}</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-0">
          <Card className="p-0 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
            <div className="px-6 py-5 border-b border-muted/30 flex flex-wrap items-center justify-between gap-4">
              <div className="relative w-[320px]">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="w-full justify-start text-left font-normal bg-muted/20 border-0 shadow-none h-10 px-3 hover:bg-muted/30">
                      <Search className="mr-2 h-4 w-4 text-muted-foreground shrink-0" />
                      {q.length > 0 ? (
                        <div className="flex gap-1 overflow-hidden">
                          {q.map(term => <Badge variant="secondary" key={term} className="truncate max-w-[80px] text-[10px] py-0 font-medium">{term}</Badge>)}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-[13.5px]">{t("projects.search.placeholder" as never)}</span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[320px] p-0" align="start">
                    <Command>
                      <CommandInput placeholder={t("projects.search.type" as never)} className="h-9 text-[13px]" />
                      <CommandList>
                        <CommandEmpty className="py-4 text-center text-sm text-muted-foreground">{t("projects.search.empty" as never)}</CommandEmpty>
                        <CommandGroup>
                          {searchOptions.map(opt => {
                            const isSelected = q.includes(opt);
                            return (
                              <CommandItem
                                key={opt}
                                onSelect={() => {
                                  if (isSelected) setQ(q.filter(v => v !== opt));
                                  else setQ([...q, opt]);
                                }}
                                className="text-[13px]"
                              >
                                <div
                                  className={cn(
                                    "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                                    isSelected
                                      ? "bg-primary text-primary-foreground"
                                      : "opacity-50 [&_svg]:invisible"
                                  )}
                                >
                                  <Check className="h-4 w-4" />
                                </div>
                                {opt}
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                        {q.length > 0 && (
                          <>
                            <div className="h-px bg-border" />
                            <CommandGroup>
                              <CommandItem onSelect={() => setQ([])} className="justify-center text-center text-[12px] text-muted-foreground cursor-pointer">
                                {t("projects.search.clear" as never)}
                              </CommandItem>
                            </CommandGroup>
                          </>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[12.5px] font-medium text-muted-foreground mr-2">{t("projects.filter.quick" as never)}</span>
                <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="h-10 rounded-xl border-0 bg-muted/20 px-4 text-[13px] font-medium text-foreground focus:ring-1 focus:ring-primary/30 outline-none cursor-pointer">
                  <option value="all">{t("projects.filter.all" as never)}</option>
                  <option value="cao">CAO</option>
                  <option value="pre_release">Pre-Release</option>
                  <option value="pre_approved">Pre-Aprobados</option>
                  <option value="approved">Aprobados</option>
                  <option value="sourcing_rejected">Rechazados (Sourcing)</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="bg-muted/10 border-b border-muted/30">
                  <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-6 py-4 font-bold">{t("projects.table.project" as never)}</th>
                    <th className="px-4 py-4 font-bold">{t("projects.table.destination" as never)}</th>
                    <th className="px-4 py-4 font-bold">{t("projects.table.towers" as never)}</th>
                    <th className="px-4 py-4 font-bold">Tower Suppliers</th>
                    <th className="px-4 py-4 font-bold text-right">Requirements</th>
                    <th className="px-4 py-4 font-bold">{t("projects.table.status" as never)}</th>
                    <th className="px-4 py-4 font-bold">{t("projects.table.contracts" as never)}</th>
                    <th className="px-6 py-4 font-bold text-right">{t("projects.table.actions" as never)}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-muted/20">
                  {filtered.map((p, rowIdx) => (
                    <tr 
                      key={p.id} 
                      onClick={() => navigate({ to: '/flanges/projects/$id', params: { id: p.id } })} 
                      className={cn(
                        "hover:bg-primary/5 transition-colors group cursor-pointer",
                        rowIdx % 2 === 0 ? "bg-white" : "bg-muted/30"
                      )}
                    >
                      <td className="px-6 py-5">
                        <div className="font-semibold text-[14px] text-foreground flex items-center gap-2">
                          {p.name}
                          {p.spotRequired && (
                            <span className="flex items-center gap-1 text-[10px] uppercase font-bold bg-danger/10 text-danger px-1.5 py-0.5 rounded shadow-sm" title="Condiciones de la brida no compatibles con ningún contrato. Requiere negociación SPOT.">
                              <AlertTriangle className="h-3.5 w-3.5" /> SPOT
                            </span>
                          )}
                          {p.volumeShortfall && (
                            <span className="flex items-center gap-1 text-[10px] uppercase font-black bg-orange-600 text-white px-2 py-0.5 rounded ring-2 ring-orange-600/40 animate-pulse shadow-md" title={`Volumen de contrato insuficiente. Faltan ${p.shortfallTonnage}t.`}>
                              <AlertTriangle className="h-3.5 w-3.5" /> {t("flanges.projects.vol_insufficient" as any)}
                            </span>
                          )}
                        </div>
                        <div className="text-[12px] text-muted-foreground mt-1">
                          <span className="font-mono bg-muted/30 px-1.5 py-0.5 rounded text-[11px]">{p.id}</span> · {p.customer}
                        </div>
                      </td>
                      <td className="px-4 py-5">
                        <div className="flex items-center gap-1.5 text-muted-foreground">
                          <MapPin className="h-4 w-4" />
                          <span className="font-medium text-foreground">{COUNTRY_NAMES[p.destination] || p.destination}</span>
                        </div>
                      </td>
                      <td className="px-4 py-5">
                        <div className="font-medium">{p.numTowers}x</div>
                        <div className="text-[11px] text-muted-foreground">{p.towerType}</div>
                      </td>
                      <td className="px-4 py-5">
                        <div className="flex flex-col gap-1.5">
                           {(p.supplier1Count ?? 0) > 0 && (
                             <div className="flex items-center gap-2">
                               <span className="text-[12.5px] font-medium text-foreground">{p.supplier1Name}</span>
                               <span className="text-[10px] font-mono font-semibold text-muted-foreground bg-muted/20 px-1.5 py-0.5 rounded">{p.supplier1Count}x</span>
                             </div>
                           )}
                           {(p.supplier2Count ?? 0) > 0 && (
                             <div className="flex items-center gap-2">
                               <span className="text-[12.5px] font-medium text-foreground">{p.supplier2Name}</span>
                               <span className="text-[10px] font-mono font-semibold text-muted-foreground bg-muted/20 px-1.5 py-0.5 rounded">{p.supplier2Count}x</span>
                             </div>
                           )}
                           {((p.supplier1Count ?? 0) === 0 && (p.supplier2Count ?? 0) === 0) && (
                             <span className="text-muted-foreground italic text-[12px]">Sin Asignar</span>
                           )}
                        </div>
                      </td>
                      <td className="px-4 py-5 text-right">
                        <div className="flex flex-col gap-1.5 items-end">
                          <div className="flex items-center gap-1.5">
                             <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/70">Flanges</span>
                             <Badge variant="outline" className="font-mono text-[11.5px] bg-primary/5 text-primary border-primary/20 py-0 px-2 rounded-md">{fmt(p.flangesRequiredT)}t <span className="opacity-60 ml-1 font-sans font-normal text-[10px]">({p.flangesRequiredSets} sets)</span></Badge>
                          </div>
                          <div className="flex items-center gap-1.5">
                             <span className="text-[10px] uppercase font-bold tracking-wider text-muted-foreground/70">Frames</span>
                             <Badge variant="outline" className="font-mono text-[11.5px] bg-chart-4/10 text-chart-4 border-chart-4/20 py-0 px-2 rounded-md">{p.doorFramesRequiredSets ?? p.flangesRequiredSets} <span className="opacity-60 ml-1 font-sans font-normal text-[10px]">sets</span></Badge>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-5">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide border ${PROJECT_STATUS_COLORS[p.status] || 'bg-muted/10 text-muted-foreground border-muted-foreground/30'}`}>
                          {PROJECT_STATUS_LABELS[p.status] || p.status?.toUpperCase() || 'UNKNOWN'}
                        </span>
                      </td>
                      <td className="px-4 py-5">
                        {p.contractAssignments.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {p.contractAssignments.map(a => (
                              <span key={a.contractId} className="px-2 py-1 rounded-md bg-muted/50 text-[11px] text-muted-foreground font-medium border border-border/50">
                                {a.contractName || a.contractId}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11.5px] text-muted-foreground italic bg-muted/20 px-2 py-1 rounded">{t("projects.table.unassigned" as never)}</span>
                        )}
                      </td>
                      <td className="px-6 py-5 text-right">
                        <Link to="/flanges/projects/$id" params={{ id: p.id }}>
                          <Button variant="ghost" size="sm" className="h-8 px-3 text-[12px] font-medium rounded-lg transition-colors bg-primary/5 text-primary hover:bg-primary/10">
                            {t("projects.table.manage" as never)}
                          </Button>
                        </Link>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={8} className="px-5 py-10 text-center text-muted-foreground">{t("projects.table.empty" as never)}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </TabsContent>

        <TabsContent value="schedule" className="mt-0">
          <Card className="p-0 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
            <div className="px-6 py-5 border-b border-muted/30">
              <h3 className="text-[16px] font-semibold flex items-center gap-2">
                <CalendarDays className="h-4.5 w-4.5 text-primary" /> {t("projects.schedule.title" as never)}
              </h3>
              <p className="text-[13px] text-muted-foreground mt-1">{t("projects.schedule.subtitle" as never)}</p>
            </div>
            {masterSchedule.months.length > 0 ? (() => {
              const totalColumns = 1 + masterSchedule.scheduleByYear.reduce((sum, [year, months]) => sum + (expandedYears[year] ? months.length : 1), 0);
              
              const renderCell = (val: { total: number, uncovered: number }, key: string) => {
                const covered = val.total - val.uncovered;
                const coveredPct = val.total > 0 ? (covered / val.total) * 100 : 0;
                const uncoveredPct = val.total > 0 ? (val.uncovered / val.total) * 100 : 0;
                return (
                  <td key={key} className="px-4 py-5 text-right font-mono text-[13px] min-w-[120px] align-middle border-l border-muted/30 transition-all">
                    {val.total > 0 ? (
                      <div className="flex flex-col gap-2 w-full mt-1">
                        <div className="flex w-full h-2 rounded-full overflow-hidden bg-muted/40 shadow-inner">
                          {coveredPct > 0 && <div className="h-full bg-emerald-500" style={{ width: `${coveredPct}%` }} title={`Cubierto: ${fmt(Math.round(covered))}t`} />}
                          {uncoveredPct > 0 && <div className="h-full bg-danger" style={{ width: `${uncoveredPct}%` }} title={`Descubierto: ${fmt(Math.round(val.uncovered))}t`} />}
                        </div>
                        <div className="flex items-center justify-between w-full text-[10.5px] font-semibold tracking-tight">
                          {covered > 0 ? (
                            <span className="text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded" title="Volumen Cubierto">{fmt(Math.round(covered))}t</span>
                          ) : <span />}
                          
                          {val.uncovered > 0 ? (
                            <span className="text-danger bg-danger/10 px-1.5 py-0.5 rounded" title="Volumen Descubierto">{fmt(Math.round(val.uncovered))}t</span>
                          ) : <span />}
                        </div>
                      </div>
                    ) : (
                      <div className="text-center opacity-30">
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground inline-block mx-auto" />
                      </div>
                    )}
                  </td>
                );
              };

              return (
              <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-250px)] relative">
                <table className="w-full text-[13px]">
                  <thead className="bg-muted/10 border-b border-muted/30 sticky top-0 z-20 shadow-sm">
                    <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground bg-muted/10">
                      <th rowSpan={2} className="px-6 py-4 font-bold border-r border-muted/30 align-middle sticky left-0 bg-muted/10 z-30">Tower Manufacturer</th>
                      {masterSchedule.scheduleByYear.map(([year, months]) => (
                        <th 
                          key={year} 
                          colSpan={expandedYears[year] ? months.length : 1}
                          className="px-4 py-2 font-bold text-center border-l border-muted/30 cursor-pointer hover:bg-muted/20 transition-colors group bg-muted/10"
                          onClick={() => toggleYear(year)}
                        >
                          <div className="flex items-center justify-center gap-1.5 text-foreground group-hover:text-primary transition-colors">
                            {expandedYears[year] ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            {year}
                          </div>
                        </th>
                      ))}
                    </tr>
                    <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground bg-muted/10">
                      {masterSchedule.scheduleByYear.map(([year, months]) => {
                        if (expandedYears[year]) {
                          return months.map(m => (
                            <th key={m} className="px-4 py-2 font-semibold text-center border-l border-muted/30 border-t bg-muted/10">
                              {formatMonth(m).split(' ')[0].substring(0, 3)} {year}
                            </th>
                          ));
                        } else {
                          return (
                            <th key={`summary-${year}`} className="px-4 py-2 font-semibold text-center border-l border-muted/30 border-t bg-muted/10">
                              Total {year}
                            </th>
                          );
                        }
                      })}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-muted/20">
                    {Object.entries(masterSchedule.data).map(([region, countriesData]) => (
                      <Fragment key={region}>
                        <tr className="bg-muted/20 border-b border-muted/30">
                          <td colSpan={totalColumns} className="px-6 py-3 font-bold text-[11px] uppercase tracking-widest text-foreground">
                            {region}
                          </td>
                        </tr>
                        {Object.entries(countriesData).map(([mName, monthsData], rowIdx) => (
                          <tr 
                            key={mName} 
                            className={cn(
                              "hover:bg-primary/5 transition-colors group",
                              rowIdx % 2 === 0 ? "bg-white" : "bg-muted/30"
                            )}
                          >
                            <td className="px-6 py-5 pl-10 font-semibold text-[13.5px] border-r border-muted/30 flex items-center gap-3 sticky left-0 z-10" style={{ backgroundColor: rowIdx % 2 === 0 ? 'white' : 'var(--muted-30, #f8fafc)' }}>
                              <div className="bg-white p-1.5 rounded-md shadow-sm border border-muted/30">
                                <Factory className="h-4 w-4 text-primary" />
                              </div>
                              <span className="text-foreground whitespace-nowrap">{mName.replace(/-/g, ' - ')}</span>
                            </td>
                            {masterSchedule.scheduleByYear.map(([year, months]) => {
                              if (expandedYears[year]) {
                                return months.map(m => {
                                  const val = monthsData[m] || { total: 0, uncovered: 0 };
                                  return renderCell(val, m);
                                });
                              } else {
                                const yearTotal = months.reduce((acc, m) => {
                                  const v = monthsData[m] || { total: 0, uncovered: 0 };
                                  return { total: acc.total + v.total, uncovered: acc.uncovered + v.uncovered };
                                }, { total: 0, uncovered: 0 });
                                return renderCell(yearTotal, `summary-${year}-${mName}`);
                              }
                            })}
                          </tr>
                        ))}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              );
            })() : (
              <div className="p-16 text-center text-muted-foreground">
                <CalendarDays className="h-10 w-10 text-muted-foreground/30 mx-auto mb-4" />
                No hay datos de planificación mensual para los proyectos actuales.
              </div>
            )}
          </Card>
        </TabsContent>

      </Tabs>
    </PageShell>
  );
}

function NewProjectDialog({ projects }: { projects: Project[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  // Form state
  const [name, setName] = useState("");
  const [customer, setCustomer] = useState("");
  const [projectRegion, setProjectRegion] = useState("");
  const [projectCountry, setProjectCountry] = useState("");

  // Manufacturer Selection
  const [manufRegion, setManufRegion] = useState("");
  const [manufCountry, setManufCountry] = useState("");
  const [manufacturerId, setManufacturerId] = useState("");

  const handleSave = () => {
    toast.error("Para guardar un proyecto, necesitamos crear la API POST a la base de datos.");
    
    setOpen(false);

    setOpen(false);
    // Reset form
    setName("");
    setCustomer("");
    setProjectRegion("");
    setProjectCountry("");
    setManufRegion("");
    setManufCountry("");
    setManufacturerId("");
  };

  const manufCountriesInRegion = useMemo(() => {
    return Array.from(new Set(projects.map(p => p.country))).filter(Boolean);
  }, [projects]);

  const manufacturersInCountry = useMemo(() => {
    return Array.from(new Set(projects.map(p => p.supplier1Name).filter(Boolean))).filter(s => s && s !== "-").map(s => ({ id: s as string, name: s as string, country: "Global", fabricationTimeDays: 0 }));
  }, [projects]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-primary text-primary-foreground gap-2 h-10 px-4 shadow-sm font-medium">
          <Factory className="h-4 w-4" /> {t("topbar.new" as never) || "New Project"}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[700px]">
        <DialogHeader className="mb-4">
          <DialogTitle className="text-xl">Crear Nuevo Proyecto</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1.5">
            Ingresa los datos del proyecto y selecciona el Fabricante de Torre que requerirá las bridas.
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-2">
          {/* PROJECT DETAILS */}
          <div className="space-y-4">
            <h4 className="text-[13.5px] font-semibold flex items-center gap-2 text-foreground border-b pb-2">
              <FolderKanban className="h-4 w-4 text-primary" /> Datos del Proyecto (Destino)
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nombre del Proyecto</Label>
                <Input value={name} onChange={e => setName(e.target.value)} placeholder="Ej. Aragón Wind" />
              </div>
              <div className="space-y-2">
                <Label>Cliente</Label>
                <Input value={customer} onChange={e => setCustomer(e.target.value)} placeholder="Ej. Iberdrola" />
              </div>
              <div className="space-y-2">
                <Label>Región de Instalación</Label>
                <Select value={projectRegion} onValueChange={setProjectRegion}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar Región" /></SelectTrigger>
                  <SelectContent>
                    {Object.keys(REGIONS).map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>País de Instalación</Label>
                <Select value={projectCountry} onValueChange={setProjectCountry}>
                  <SelectTrigger><SelectValue placeholder="Seleccionar País" /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(COUNTRY_NAMES).map(([code, cName]) => (
                      <SelectItem key={code} value={code}>{cName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* TOWER MANUFACTURER SELECTION */}
          <div className="space-y-4 mt-2">
            <h4 className="text-[13.5px] font-semibold flex items-center gap-2 text-foreground border-b pb-2">
              <Factory className="h-4 w-4 text-primary" /> Suministro de Torre (Origen)
            </h4>
            <div className="bg-muted/10 p-4 rounded-xl border border-muted/20 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Región del Torrero</Label>
                      <Select value={manufRegion} onValueChange={setManufRegion}>
                        <SelectTrigger><SelectValue placeholder="Región..." /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Global">Global</SelectItem>
                        </SelectContent>
                      </Select>
                </div>
                <div className="space-y-2">
                  <Label>País del Torrero</Label>
                  <Select value={manufCountry} onValueChange={(v) => { setManufCountry(v); setManufacturerId(""); }} disabled={!manufRegion}>
                    <SelectTrigger className="bg-white"><SelectValue placeholder="Ej. ES" /></SelectTrigger>
                    <SelectContent>
                      {manufCountriesInRegion.map(c => (
                        <SelectItem key={c} value={c}>{COUNTRY_NAMES[c] || c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Fabricante Específico (Torrero)</Label>
                <Select value={manufacturerId} onValueChange={setManufacturerId} disabled={!manufCountry}>
                  <SelectTrigger className="bg-white border-primary/20 focus:ring-primary/30 h-11"><SelectValue placeholder="Seleccionar Fabricante" /></SelectTrigger>
                  <SelectContent>
                    {manufacturersInCountry.map(m => (
                      <SelectItem key={m.id!} value={m.id!}>
                        <div className="flex items-center justify-between w-full min-w-[200px]">
                          <span className="font-semibold">{m.name}</span>
                          <span className="text-[11px] text-muted-foreground ml-4 bg-muted/30 px-1.5 py-0.5 rounded">Lead time: {m.fabricationTimeDays}d</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {manufacturerId && (
                  <p className="text-[12px] text-muted-foreground mt-2 flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-success" /> Este fabricante determinará a qué contratos se podrán asignar las bridas del proyecto.
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        <DialogFooter className="mt-6 border-t pt-4">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={!name || !customer || !manufacturerId}>Crear Proyecto</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
