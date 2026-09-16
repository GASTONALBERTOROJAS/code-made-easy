import { useState, useMemo, useRef, Fragment } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Search, 
  FolderKanban, 
  MapPin, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown, 
  Info, 
  Download, 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  Building2, 
  Wind, 
  Scale, 
  ShieldCheck, 
  CalendarDays, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  Factory,
  Package
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS, COUNTRY_NAMES, REGIONS } from "@/lib/constants";
import { type Project, type ProjectStatus } from "@/lib/types";
import { getSteelDemandProjects } from "@/functions/steel-contracts";
import { updateProjectCbamCost } from "@/functions/projects";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/steel/projects/")({
  loader: async () => {
    const { projects, contracts } = await getSteelDemandProjects();
    return { projects, contracts };
  },
  component: ProjectsPage,
});

type SortField = "name" | "country" | "towerQty" | "steelReqT" | "status";
type SortDirection = "asc" | "desc";

function formatDate(val?: string | null): string {
  if (!val || val === "-") return "-";
  const clean = val.split("T")[0].trim();
  const parts = clean.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  if (parts.length === 2 && parts[0].length === 4) {
    const [year, month] = parts;
    return `${month}/${year}`;
  }
  return val;
}

function ProjectsPage() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const { projects, contracts } = Route.useLoaderData() as { projects: Project[], contracts: any[] };

  // Filter states
  const [q, setQ] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Sorting state
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // Expandable row state
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  // CBAM cost editing state
  const [cbamEditing, setCbamEditing] = useState<Record<string, string>>({});

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const handleScrollLeft = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: -280, behavior: "smooth" });
    }
  };

  const handleScrollRight = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollBy({ left: 280, behavior: "smooth" });
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const uniqueCountries = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p: any) => {
      const dest = p.destination || p.country;
      if (dest && dest !== "Unknown") set.add(dest);
    });
    return Array.from(set).sort();
  }, [projects]);

  const kpis = useMemo(() => {
    let totalWtgs = 0;
    let totalSteelReqT = 0;
    let totalAssignedT = 0;

    projects.forEach((p: any) => {
      totalWtgs += Number(p.numTowers) || 1;
      totalSteelReqT += Number(p.steelRequiredT) || 0;
      totalAssignedT += (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
    });

    const coveragePct = totalSteelReqT > 0 ? Math.round((totalAssignedT / totalSteelReqT) * 100) : 0;

    return {
      totalProjects: projects.length,
      totalWtgs,
      totalSteelReqT,
      totalAssignedT,
      coveragePct
    };
  }, [projects]);

  const filtered = useMemo(() => {
    let result = [...projects];

    if (assignmentFilter === "assigned") {
      result = result.filter((p: any) => {
        const assigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
        return assigned > 0;
      });
    } else if (assignmentFilter === "unassigned") {
      result = result.filter((p: any) => {
        const assigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
        return assigned === 0;
      });
    }

    if (countryFilter !== "all") {
      result = result.filter((p: any) => (p.destination === countryFilter || p.country === countryFilter));
    }

    if (statusFilter !== "all") {
      result = result.filter((p: any) => {
        const normStatus = (p.status || "").toLowerCase().replace(/[-\s]+/g, '_');
        return normStatus === statusFilter.toLowerCase();
      });
    }

    if (q) {
      const lowerQ = q.toLowerCase();
      result = result.filter((p: any) => 
        p.name?.toLowerCase().includes(lowerQ) ||
        p.id?.toLowerCase().includes(lowerQ) ||
        p.customer?.toLowerCase().includes(lowerQ) ||
        p.destination?.toLowerCase().includes(lowerQ)
      );
    }

    result.sort((a: any, b: any) => {
      let valA: any = "";
      let valB: any = "";

      switch (sortField) {
        case "name":
          valA = (a.name || a.id || "").toLowerCase();
          valB = (b.name || b.id || "").toLowerCase();
          break;
        case "country":
          valA = (COUNTRY_NAMES[a.destination || a.country] || a.destination || "").toLowerCase();
          valB = (COUNTRY_NAMES[b.destination || b.country] || b.destination || "").toLowerCase();
          break;
        case "towerQty":
          valA = Number(a.numTowers) || 1;
          valB = Number(b.numTowers) || 1;
          break;
        case "steelReqT":
          valA = Number(a.steelRequiredT) || 0;
          valB = Number(b.steelRequiredT) || 0;
          break;
        case "status":
          valA = (a.status || "").toLowerCase();
          valB = (b.status || "").toLowerCase();
          break;
      }

      if (valA < valB) return sortDirection === "asc" ? -1 : 1;
      if (valA > valB) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return result;
  }, [projects, q, assignmentFilter, countryFilter, statusFilter, sortField, sortDirection]);

  const masterSchedule = useMemo(() => {
    const data: Record<string, Record<string, Record<string, { total: number, uncovered: number }>>> = {};
    const allMonths = new Set<string>();
    
    filtered.forEach(p => {
      const mName = p.supplier1Name && p.supplier1Name !== "-" ? p.supplier1Name : "Unassigned";
      const region = "Global";

      if (!data[region]) data[region] = {};
      if (!data[region][mName]) data[region][mName] = {};
      
      const totalAssigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
      const reqT = Number(p.steelRequiredT) || 0;
      const uncoveredRatio = reqT > 0 ? Math.max(0, (reqT - totalAssigned) / reqT) : 0;

      (p.exworksSchedule || []).forEach((exw: any) => {
        allMonths.add(exw.month);
        if (!data[region][mName][exw.month]) {
          data[region][mName][exw.month] = { total: 0, uncovered: 0 };
        }
        data[region][mName][exw.month].total += exw.tonnage;
        data[region][mName][exw.month].uncovered += exw.tonnage * uncoveredRatio;
      });
    });

    const months = Array.from(allMonths).sort();
    return { data, months };
  }, [filtered]);

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(v);

  const formatMonth = (yyyy_mm: string) => {
    const [y, m] = yyyy_mm.split('-');
    const date = new Date(parseInt(y), parseInt(m) - 1, 1);
    const monthName = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { month: 'long' }).format(date);
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${y}`;
  };

  const handleCbamSave = async (projectKey: string, val: string, currentVal: number | undefined) => {
    const cost = parseFloat(val);
    const costToSave = isNaN(cost) ? null : cost;
    if (costToSave === currentVal || (costToSave === null && currentVal === undefined)) return;
    try {
      await updateProjectCbamCost({ data: { projectKey, steelCbamCost: costToSave } });
      toast.success(lang === "es" ? "Coste CBAM guardado" : "CBAM cost saved");
    } catch (e: any) {
      toast.error("Error: " + e.message);
    }
  };

  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 text-muted-foreground/40 shrink-0" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3 w-3 text-primary shrink-0 font-bold" />
    ) : (
      <ArrowDown className="h-3 w-3 text-primary shrink-0 font-bold" />
    );
  };

  return (
    <PageShell 
      title={t("projects.title" as never) || "Demand / Projects"} 
      subtitle={t("projects.subtitle" as never) || "Plan and monitor steel plates requirements"}
    >
      <Tabs defaultValue="list" className="w-full">
        <TabsList className="mb-4 bg-muted/20 p-1.5 rounded-xl">
          <TabsTrigger value="list" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary">
            <FolderKanban className="h-3.5 w-3.5" /> {t("projects.tab.list" as never) || "Demand / Projects"}
          </TabsTrigger>
          <TabsTrigger value="schedule" className="gap-1.5 rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm data-[state=active]:text-primary">
            <CalendarDays className="h-3.5 w-3.5" /> {t("projects.tab.schedule" as never) || "Master Schedule Matrix"}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-0">
          <div className="flex flex-col gap-4">

            {/* 1. EXECUTIVE KPI SUMMARY RIBBON */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalProjects" as never) || "Total Projects"}</p>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalProjects}</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Building2 className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalWtgs" as never) || "Total Towers"}</p>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalWtgs.toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                    <Wind className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{lang === "es" ? "Demanda Total Chapa" : "Total Steel Demand"}</p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{fmt(Math.round(kpis.totalSteelReqT))}t</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                    <Scale className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div className="flex-1 mr-2">
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.coverageRate" as never) || "Coverage Rate"}</p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.coveragePct}%</span>
                      <span className="text-[11px] text-muted-foreground">
                        {fmt(Math.round(kpis.totalAssignedT))}t / {fmt(Math.round(kpis.totalSteelReqT))}t
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden mt-1.5">
                      <div 
                        className={cn(
                          "h-full rounded-full transition-all duration-500",
                          kpis.coveragePct >= 90 ? "bg-emerald-500" :
                          kpis.coveragePct >= 50 ? "bg-amber-500" : "bg-red-500"
                        )}
                        style={{ width: `${Math.min(100, kpis.coveragePct)}%` }}
                      />
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                </div>
              </Card>
            </div>

            {/* 2. TOOLBAR */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[300px]">
                <div className="relative w-full sm:w-[260px]">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder={lang === "es" ? "Buscar proyecto, ID..." : "Search project, ID..."} 
                    value={q} 
                    onChange={e => setQ(e.target.value)} 
                    className="pl-9 h-9 text-[13px] bg-background" 
                  />
                </div>

                <select 
                  value={assignmentFilter} 
                  onChange={e => setAssignmentFilter(e.target.value as any)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs cursor-pointer"
                >
                  <option value="all">{lang === "es" ? "Todos los proyectos" : "All projects"}</option>
                  <option value="assigned">{lang === "es" ? "Con contrato asignado" : "Assigned contracts"}</option>
                  <option value="unassigned">{lang === "es" ? "Sin contrato (Pendientes)" : "Unassigned (Pending)"}</option>
                </select>

                <select 
                  value={countryFilter} 
                  onChange={e => setCountryFilter(e.target.value)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs cursor-pointer max-w-[170px]"
                >
                  <option value="all">{t("flanges.projects.filter.allCountries" as never) || "All Countries"}</option>
                  {uniqueCountries.map(c => (
                    <option key={c} value={c}>{COUNTRY_NAMES[c] || c}</option>
                  ))}
                </select>

                <select 
                  value={statusFilter} 
                  onChange={e => setStatusFilter(e.target.value)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs cursor-pointer"
                >
                  <option value="all">{lang === "es" ? "Todos los estados" : "All statuses"}</option>
                  <option value="cao">CAO</option>
                  <option value="pre_release">Pre-Release</option>
                  <option value="pre_approved">{lang === "es" ? "Pre-Aprobado" : "Pre-Approved"}</option>
                  <option value="approved">{lang === "es" ? "Aprobado" : "Approved"}</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 border-l border-border pl-2">
                  <Button variant="outline" size="icon" className="h-8 w-8 text-muted-foreground" onClick={handleScrollLeft}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" className="h-8 w-8 text-muted-foreground" onClick={handleScrollRight}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
                <div className="text-[12px] text-muted-foreground font-medium pl-1">
                  <span className="font-semibold text-foreground">{filtered.length}</span> {lang === "es" ? "proyectos" : "projects"}
                </div>
              </div>
            </div>

            {/* 3. TABLE */}
            <Card className="p-0 border border-border shadow-xs rounded-xl bg-card overflow-hidden flex flex-col">
              <div 
                ref={scrollContainerRef}
                className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-320px)] min-h-[380px] relative scrollbar-thin"
              >
                <table className="w-full text-[13px] border-collapse min-w-[1100px]">
                  <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur shadow-xs border-b border-border/60">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground select-none">
                      <th className="sticky left-0 z-40 bg-muted/95 px-4 py-3 font-bold border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] min-w-[220px] cursor-pointer hover:text-foreground" onClick={() => handleSort("name")}>
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.project" as never) || "Project"}</span>
                          {renderSortIndicator("name")}
                        </div>
                      </th>
                      <th className="px-3.5 py-3 font-semibold min-w-[140px] cursor-pointer hover:text-foreground" onClick={() => handleSort("country")}>
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.destination" as never) || "Destination"}</span>
                          {renderSortIndicator("country")}
                        </div>
                      </th>
                      <th className="px-3 py-3 font-semibold min-w-[130px]">
                        {t("projects.table.towers" as never) || "Tower Model"}
                      </th>
                      <th className="px-3 py-3 font-semibold text-center min-w-[85px] cursor-pointer hover:text-foreground" onClick={() => handleSort("towerQty")}>
                        <div className="flex items-center justify-center gap-1">
                          <span>{lang === "es" ? "Cant." : "Qty."}</span>
                          {renderSortIndicator("towerQty")}
                        </div>
                      </th>
                      <th className="px-3.5 py-3 font-semibold min-w-[150px]">
                        {lang === "es" ? "Fabricante Torre" : "Tower Manufacturer"}
                      </th>
                      <th className="px-3 py-3 font-semibold text-center min-w-[85px]">
                        {lang === "es" ? "Cant. Prov." : "Supplier Qty"}
                      </th>
                      <th className="px-3.5 py-3 font-semibold text-right min-w-[140px] cursor-pointer hover:text-foreground" onClick={() => handleSort("steelReqT")}>
                        <div className="inline-flex items-center justify-end gap-1">
                          <span>{lang === "es" ? "Acero (t)" : "Steel (t)"}</span>
                          {renderSortIndicator("steelReqT")}
                        </div>
                      </th>
                      <th className="px-3 py-3 font-semibold min-w-[105px] cursor-pointer hover:text-foreground" onClick={() => handleSort("status")}>
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.status" as never) || "Status"}</span>
                          {renderSortIndicator("status")}
                        </div>
                      </th>
                      <th className="px-4 py-3 font-semibold min-w-[180px]">
                        {t("projects.table.contracts" as never) || "Contracts"}
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border/40">
                    {filtered.map((p: any) => {
                      const hasSupplier1 = p.supplier1Name && p.supplier1Name !== "-" && p.supplier1Name !== "Sin Asignar";
                      const hasSupplier2 = p.supplier2Name && p.supplier2Name !== "-" && p.supplier2Name !== "Sin Asignar";
                      const assignedTonnage = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
                      const requiredTonnage = Number(p.steelRequiredT) || 0;
                      
                      const isFullyCovered = assignedTonnage >= requiredTonnage && requiredTonnage > 0;
                      const isPartiallyCovered = assignedTonnage > 0 && !isFullyCovered;
                      const coverageRatio = requiredTonnage > 0 ? Math.round((Math.min(assignedTonnage, requiredTonnage) / requiredTonnage) * 100) : 0;
                      
                      const isExpanded = expandedProjectId === p.id;
                      const countryName = COUNTRY_NAMES[p.destination || p.country] || p.destination || p.country || "Unknown";

                      return (
                        <Fragment key={p.id}>
                          <tr 
                            className={cn("transition-colors group hover:bg-muted/20 cursor-pointer", isExpanded && "bg-primary/[0.03]")}
                            onClick={() => {
                              setExpandedProjectId(prev => prev === p.id ? null : p.id);
                            }}
                          >
                            <td className="sticky left-0 z-20 bg-card group-hover:bg-muted/30 transition-colors px-4 py-2.5 border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                              <div className="flex items-center gap-2">
                                <button type="button" className="text-muted-foreground hover:text-primary transition-transform">
                                  <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", !isExpanded && "-rotate-90")} />
                                </button>
                                <div className="min-w-0">
                                  <div className="font-semibold text-[13.5px] text-foreground truncate max-w-[190px] flex items-center gap-1.5" title={p.name}>
                                    <span className="truncate">{p.name}</span>
                                    {p.spotRequired && (
                                      <span className="flex items-center gap-0.5 text-[9px] uppercase font-bold bg-danger/10 text-danger px-1 py-0.2 rounded shrink-0 shadow-2xs">
                                        <AlertTriangle className="h-3 w-3" /> SPOT
                                      </span>
                                    )}
                                    {p.volumeShortfall && (
                                      <span className="flex items-center gap-0.5 text-[9px] uppercase font-bold bg-orange-600 text-white px-1.5 py-0.2 rounded shrink-0 shadow-2xs">
                                        <AlertTriangle className="h-3 w-3" /> SHORTFALL
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                                    <span className="font-mono bg-muted/40 px-1.5 py-0.5 rounded text-[10.5px] text-foreground/80 font-medium">{p.id}</span>
                                    {p.customer && <span className="truncate max-w-[120px] text-[11px]">· {p.customer}</span>}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                                <span className="font-medium text-foreground text-[12.5px] truncate max-w-[130px]">{countryName}</span>
                              </div>
                            </td>

                            <td className="px-3 py-2.5">
                              <div className="text-[12.5px] font-medium text-foreground leading-5 truncate max-w-[140px]">{p.towerType || "Generic"}</div>
                            </td>

                            <td className="px-3 py-2.5 text-center">
                              <div className="font-mono font-bold text-foreground text-[12.5px] leading-5">{p.numTowers}x</div>
                            </td>

                            <td className="px-3.5 py-2.5">
                              <div className="flex flex-col gap-1">
                                {hasSupplier1 && <div className="text-[12.5px] font-medium text-foreground truncate max-w-[145px] leading-5">{p.supplier1Name}</div>}
                                {hasSupplier2 && <div className="text-[12.5px] font-medium text-foreground truncate max-w-[145px] leading-5">{p.supplier2Name}</div>}
                                {!hasSupplier1 && !hasSupplier2 && <span className="text-[11.5px] text-muted-foreground italic leading-5">Unassigned</span>}
                              </div>
                            </td>

                            <td className="px-3 py-2.5 text-center">
                              <div className="flex flex-col items-center gap-1">
                                {hasSupplier1 && <span className="font-mono text-[11.5px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded leading-4">{p.supplier1Count}x</span>}
                                {hasSupplier2 && <span className="font-mono text-[11.5px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded leading-4">{p.supplier2Count}x</span>}
                                {!hasSupplier1 && !hasSupplier2 && <span className="text-muted-foreground font-bold leading-5">-</span>}
                              </div>
                            </td>

                            <td className="px-3.5 py-2.5 text-right">
                              <div className="font-mono font-semibold text-[13px] text-foreground">
                                <span className="bg-primary/5 px-1.5 py-0.5 rounded border border-primary/15 text-primary">{fmt(p.steelRequiredT)}t</span>
                              </div>
                            </td>

                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide border ${(PROJECT_STATUS_COLORS as any)[p.status] || 'bg-muted/10 text-muted-foreground border-muted-foreground/30'}`}>
                                {PROJECT_STATUS_LABELS[p.status as ProjectStatus] || p.status?.toUpperCase() || 'UNKNOWN'}
                              </span>
                            </td>

                            <td className="px-4 py-2.5">
                              <div className="flex flex-col gap-1.5">
                                {isFullyCovered ? (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 w-fit">
                                    <CheckCircle2 className="h-3 w-3" />
                                    {t("flanges.projects.covered", { ratio: "100", amount: fmt(Math.round(assignedTonnage)) })}
                                  </span>
                                ) : isPartiallyCovered ? (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 w-fit">
                                    <AlertCircle className="h-3 w-3" />
                                    {t("flanges.projects.partial", { ratio: coverageRatio, assigned: fmt(Math.round(assignedTonnage)), required: fmt(Math.round(requiredTonnage)) })}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded border border-border/40 w-fit">
                                    {t("flanges.projects.unassigned" as never)}
                                  </span>
                                )}

                                {p.contractAssignments && p.contractAssignments.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {p.contractAssignments.map((a: any, i: number) => (
                                      <Badge key={i} variant="outline" className="text-[9.5px] px-1.5 py-0 leading-tight bg-primary/5 text-primary border-primary/20">
                                        {a.contractName || a.contractId} ({fmt(Math.round(a.tonnageAssigned))}t)
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* 4. EXPANDED QUICK-PREVIEW DRAWER ROW */}
                          {isExpanded && (
                            <tr className="bg-muted/15 border-t border-b border-primary/20">
                              <td colSpan={10} className="p-4 pl-8 bg-muted/10">
                                <div className="flex flex-col gap-3">
                                  <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[12px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                        <CalendarDays className="h-3.5 w-3.5 text-primary" /> {t("flanges.projects.schedule.summary" as never) || "Summary"}
                                      </span>
                                      <span className="text-muted-foreground text-[11.5px]">|</span>
                                      <span className="text-[12.5px] font-medium text-foreground">{p.name}</span>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground font-mono">
                                      <Link to="/steel/projects/$id" params={{ id: p.id }}>
                                        <Button variant="outline" size="sm" className="h-7 text-[11px] font-medium">Manage Project</Button>
                                      </Link>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[12.5px]">
                                    
                                    <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold block mb-1">Project Identifiers</span>
                                      <div className="space-y-1 text-[12px]">
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">Offer ID</span>
                                          <span className="font-mono font-medium text-foreground">{p.offerId || "-"}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">Project ID</span>
                                          <span className="font-mono font-medium text-foreground">{p.id}</span>
                                        </div>
                                      </div>
                                    </div>

                                    <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1">
                                        <Package className="h-3.5 w-3.5 text-primary" /> Steel Specifications
                                      </span>
                                      <div className="space-y-1.5 text-[12px]">
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">Total Required (T)</span>
                                          <span className="font-mono font-bold text-foreground">{fmt(p.steelRequiredT)} t</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">Assigned Contracts</span>
                                          <span className="font-mono font-bold text-foreground">{p.contractAssignments?.length || 0}</span>
                                        </div>
                                      </div>
                                    </div>
                                    
                                    {/* CBAM Editing Card */}
                                    {(() => {
                                      const hasImportToEurope = p.contractAssignments?.some((a: any) => {
                                        const contract = contracts.find(c => c.id === a.contractId);
                                        if (!contract) return false;
                                        const countryLower = contract.supplierCountry.toLowerCase().trim();
                                        const euISO = ["es", "de", "dk", "pl", "it", "pt", "fr"];
                                        const isEU = countryLower.includes("europe") || ["spain", "germany", "denmark", "poland", "italy", "portugal", "france"].some(c => countryLower.includes(c)) || euISO.includes(countryLower);
                                        const isSupplierOutsideEU = contract.supplierCountry && !isEU;
                                        const isFactoryInsideEU = p.towerManufacturerRegion === "Europe" || p.towerFactoryCountryISO2 === "ES" || p.towerFactoryCountryISO2 === "DE";
                                        return isSupplierOutsideEU && isFactoryInsideEU;
                                      });

                                      if (hasImportToEurope) {
                                        const isEditing = p.id in cbamEditing;
                                        return (
                                          <div className="space-y-1.5 bg-warning/5 p-3 rounded-lg border border-warning/30">
                                            <span className="text-[11px] uppercase tracking-wider text-warning font-bold flex items-center gap-1 mb-1">
                                              <AlertTriangle className="h-3.5 w-3.5" /> CBAM Required
                                            </span>
                                            <div className="space-y-1.5 text-[12px]">
                                              <div className="flex justify-between items-center py-0.5">
                                                <span className="text-muted-foreground">Estimated Cost (€)</span>
                                                <Input 
                                                  className="h-6 text-[11px] px-1.5 py-0 w-24 bg-white font-mono"
                                                  placeholder="0.00"
                                                  value={isEditing ? cbamEditing[p.id] : (p.steelCbamCost ?? "")}
                                                  onFocus={() => setCbamEditing(prev => ({ ...prev, [p.id]: p.steelCbamCost?.toString() ?? "" }))}
                                                  onChange={(e) => setCbamEditing(prev => ({ ...prev, [p.id]: e.target.value }))}
                                                  onBlur={() => {
                                                    handleCbamSave(p.id, cbamEditing[p.id] || "", p.steelCbamCost);
                                                    setCbamEditing(prev => { const n = {...prev}; delete n[p.id]; return n; });
                                                  }}
                                                  onKeyDown={(e) => {
                                                    if (e.key === 'Enter') e.currentTarget.blur();
                                                  }}
                                                />
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      }
                                      return null;
                                    })()}
                                    
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="schedule" className="mt-0">
          <Card className="p-0 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
             <div className="px-6 py-5 border-b border-muted/30">
               <h3 className="text-[16px] font-semibold flex items-center gap-2">
                 <CalendarDays className="h-4.5 w-4.5 text-primary" /> {t("projects.schedule.title" as never)}
               </h3>
             </div>
             {masterSchedule.months.length > 0 ? (
               <div className="overflow-x-auto">
                 <table className="w-full text-[13px]">
                   <thead className="bg-muted/10 border-b border-muted/30">
                     <tr className="text-left text-[11.5px] uppercase tracking-wider text-muted-foreground">
                       <th className="px-6 py-4 font-semibold border-r border-muted/30">Tower Manufacturer</th>
                       {masterSchedule.months.map(m => (
                         <th key={m} className="px-4 py-4 font-semibold text-right">{formatMonth(m)}</th>
                       ))}
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-muted/20">
                     {Object.entries(masterSchedule.data).map(([region, countriesData]) => (
                       <Fragment key={region}>
                         <tr className="bg-muted/10">
                           <td colSpan={masterSchedule.months.length + 1} className="px-6 py-2.5 font-bold text-[11px] uppercase tracking-wider text-muted-foreground">
                             {region}
                           </td>
                         </tr>
                         {Object.entries(countriesData).map(([mName, monthsData]) => (
                           <tr key={mName} className="hover:bg-muted/5 transition-colors">
                             <td className="px-6 py-3.5 pl-10 font-semibold text-[13.5px] border-r border-muted/30 flex items-center gap-2 bg-muted/5">
                               <Factory className="h-4 w-4 text-primary/70" /> {mName}
                             </td>
                             {masterSchedule.months.map(m => {
                               const val = monthsData[m] || { total: 0, uncovered: 0 };
                               const covered = val.total - val.uncovered;
                               const coveredPct = val.total > 0 ? (covered / val.total) * 100 : 0;
                               const uncoveredPct = val.total > 0 ? (val.uncovered / val.total) * 100 : 0;
 
                               return (
                                 <td key={m} className="px-4 py-3 text-right font-mono text-[13px] min-w-[100px] align-middle">
                                   {val.total > 0 ? (
                                     <div className="flex flex-col gap-1.5 w-full mt-1">
                                       <div className="flex w-full h-1.5 rounded-full overflow-hidden bg-muted/50">
                                         {coveredPct > 0 && <div className="h-full bg-emerald-500" style={{ width: `${coveredPct}%` }} title={`Cubierto: ${fmt(Math.round(covered))}t`} />}
                                         {uncoveredPct > 0 && <div className="h-full bg-danger" style={{ width: `${uncoveredPct}%` }} title={`Descubierto: ${fmt(Math.round(val.uncovered))}t`} />}
                                       </div>
                                       <div className="flex justify-between w-full text-[11px] font-semibold tracking-tight">
                                          {covered > 0 ? <span className="text-emerald-600 text-left" title="Toneladas Cubiertas">{fmt(Math.round(covered))}</span> : <span />}
                                          {val.uncovered > 0 ? <span className="text-danger text-right" title="Toneladas Descubiertas">{fmt(Math.round(val.uncovered))}</span> : <span />}
                                       </div>
                                     </div>
                                   ) : (
                                     <div className="text-center"><span className="text-muted-foreground/30">-</span></div>
                                   )}
                                 </td>
                               );
                             })}
                           </tr>
                         ))}
                       </Fragment>
                     ))}
                   </tbody>
                 </table>
               </div>
             ) : (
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
