import { useState, useEffect, useMemo, useRef, Fragment } from "react";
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
  ChevronsLeft, 
  ChevronsRight,
  ChevronDown, 
  Info, 
  Download, 
  ArrowUpDown, 
  ArrowUp, 
  ArrowDown, 
  Building2, 
  Wind, 
  Layers, 
  ShieldCheck, 
  CalendarDays, 
  ExternalLink, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  Package, 
  Scale,
  Factory,
  Check,
  X 
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_COLORS, COUNTRY_NAMES, REGIONS, incotermIncludesFreight } from "@/lib/constants";
import { type Project, type ProjectStatus } from "@/lib/types";
import { getFlangesDemandProjects, getFlangesContracts, getProjectAssignments, saveProjectAssignment, deleteProjectAssignment, updateCbamCost } from "@/functions/flanges-contracts";
import { setProjectSpotStatus } from "@/functions/projects";
import { getFlangesSuppliers } from "@/functions/flanges-suppliers";
import { getTowerBOMs } from "@/functions/master-data";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/flanges/projects/")({
  loader: async () => {
    const res = await getFlangesDemandProjects();
    const projects = Array.isArray(res) ? res : (res?.projects || []);
    const contracts = Array.isArray(res) ? [] : (res?.contracts || []);
    const [allContracts, assignments, suppliers, towersCatalog] = await Promise.all([
      getFlangesContracts(),
      getProjectAssignments(),
      getFlangesSuppliers(),
      getTowerBOMs()
    ]);
    return { projects: projects as unknown as Project[], contracts, allContracts, assignments, suppliers, towersCatalog };
  },
  component: ProjectsPage,
});

type SortField = "name" | "country" | "towerQty" | "flangesReqT" | "status";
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

interface OrderIntakeWeeksInfo {
  diffWeeks: number;
  absWeeks: number;
  isPast: boolean;
  isBreached: boolean;
}

function getOrderIntakeWeeksInfo(dateStr: string | null | undefined, isPending: boolean): OrderIntakeWeeksInfo | null {
  if (!dateStr || dateStr === "-") return null;
  const target = new Date(dateStr);
  if (isNaN(target.getTime())) return null;

  const today = new Date();
  const diffMs = today.getTime() - target.getTime();
  const diffWeeks = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 7));
  const isPast = diffWeeks >= 0;
  const absWeeks = Math.abs(diffWeeks);

  // 32 weeks pending rule
  const isBreached = isPending && isPast && diffWeeks > 32;

  return {
    diffWeeks,
    absWeeks,
    isPast,
    isBreached,
  };
}

function calculateProjectDoorFrameWeightKg(project: any, towersCatalog: any[]): number {
  const sets = Number(project.doorFramesRequiredSets ?? project.flangesRequiredSets) || Number(project.numTowers) || Number(project.wtgTotal) || 0;
  if (project.towers && project.towers.length > 0) {
    let totalKg = 0;
    for (const tw of project.towers) {
      const model = tw.model || tw.towerType;
      const count = Number(tw.count) || 0;
      const bom = towersCatalog.find((b: any) => b.towerType?.toUpperCase() === model?.toUpperCase());
      totalKg += count * (Number(bom?.doorFrameWeightKg) || 0);
    }
    if (totalKg > 0) return Math.round(totalKg);
  }
  const bom = towersCatalog.find((b: any) => b.towerType?.toUpperCase() === project.towerType?.toUpperCase());
  return Math.round(sets * (Number(bom?.doorFrameWeightKg) || 0));
}

function ProjectsPage() {
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const loaderData = Route.useLoaderData();
  const rawProjects: Project[] = Array.isArray(loaderData) ? loaderData : (loaderData?.projects || []);
  const contracts: any[] = Array.isArray(loaderData) ? [] : (loaderData?.contracts || []);
  const allContracts: any[] = (loaderData as any)?.allContracts || [];
  const suppliers: any[] = (loaderData as any)?.suppliers || [];
  const towersCatalog: any[] = (loaderData as any)?.towersCatalog || [];
  const [assignments, setAssignments] = useState<any[]>((loaderData as any)?.assignments || []);

  useEffect(() => {
    setAssignments((loaderData as any)?.assignments || []);
  }, [loaderData]);

  const projects = rawProjects;

  // Filter states
  const [q, setQ] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Sorting state
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // Expandable row state (in-place drawer)
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  // Assignment form state per project
  const [assignForm, setAssignForm] = useState<Record<string, {
    towerModel: string;
    towerManufacturer: string;
    towerManufacturerCountry: string;
    contractId: string;
    numTowers: number;
    open: boolean;
    saving: boolean;
  }>>({});

  const [spotUI, setSpotUI] = useState<Record<string, {
    action: "none" | "manual"; 
    proveedor: string;
    towerModel: string;
    numTowers: number;
    tonnage: string;
    incoterm: string;
    currency: string;
    basePrice: string;
    routes: { id: string; origin: string; destination: string; cost: string }[];
    logistica: string;
    saving: boolean;
  }>>({});

  // CBAM cost editing state
  const [cbamEditing, setCbamEditing] = useState<Record<string, string>>({});

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | "all">(25);

  // Schedule matrix state
  const [expandedYears, setExpandedYears] = useState<Record<string, boolean>>({});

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

  const toggleYear = (year: string) => {
    setExpandedYears(prev => ({ ...prev, [year]: !prev[year] }));
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(prev => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  // Unique countries list
  const uniqueCountries = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p: any) => {
      const dest = p.destination || p.country;
      if (dest && dest !== "Unknown") set.add(dest);
    });
    return Array.from(set).sort();
  }, [projects]);

  // Executive KPI summary calculations
  const kpis = useMemo(() => {
    let totalWtgs = 0;
    let totalFlangesReqT = 0;
    let totalFlangesReqSets = 0;
    let totalDoorFramesReqSets = 0;
    let totalAssignedT = 0;

    projects.forEach((p: any) => {
      const wtg = (p.towers && p.towers.length > 0)
        ? p.towers.reduce((sum: number, tw: any) => sum + (Number(tw.count) || 0), 0)
        : (Number(p.numTowers) || Number(p.wtgTotal) || 1);
      totalWtgs += wtg;

      const reqT = Number(p.flangesRequiredT) || 0;
      totalFlangesReqT += reqT;

      const reqSets = Number(p.flangesRequiredSets) || wtg;
      totalFlangesReqSets += reqSets;

      const frameSets = Number(p.doorFramesRequiredSets ?? p.flangesRequiredSets) || wtg;
      totalDoorFramesReqSets += frameSets;

      const pAss = assignments.filter((a: any) => a.projectKey === p.id);
      const pManualTowers = pAss.reduce((s: number, a: any) => s + (Number(a.numTowersAssigned) || 0), 0);
      const pTotalTowers = Number(p.numTowers) || 1;
      const pManualT = (pManualTowers / pTotalTowers) * (Number(p.flangesRequiredT) || 0);
      const autoAssignedT = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
      totalAssignedT += Math.max(pManualT, autoAssignedT);
    });

    const coveragePct = totalFlangesReqT > 0 ? Math.round((totalAssignedT / totalFlangesReqT) * 100) : 0;

    return {
      totalProjects: projects.length,
      totalWtgs,
      totalFlangesReqT,
      totalFlangesReqSets,
      totalDoorFramesReqSets,
      totalAssignedT,
      coveragePct
    };
  }, [projects, assignments]);

  // Filtered & sorted dataset
  const filtered = useMemo(() => {
    let result = [...projects];

    if (assignmentFilter === "assigned") {
      result = result.filter((p: any) => {
        const pAss = assignments.filter((a: any) => a.projectKey === p.id);
        const assigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
        return pAss.length > 0 || assigned > 0;
      });
    } else if (assignmentFilter === "unassigned") {
      result = result.filter((p: any) => {
        const pAss = assignments.filter((a: any) => a.projectKey === p.id);
        const assigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
        return pAss.length === 0 && assigned === 0;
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
        p.projectName?.toLowerCase().includes(lowerQ) ||
        p.id?.toLowerCase().includes(lowerQ) ||
        p.customer?.toLowerCase().includes(lowerQ) ||
        p.destination?.toLowerCase().includes(lowerQ) ||
        p.country?.toLowerCase().includes(lowerQ) ||
        p.supplier1Name?.toLowerCase().includes(lowerQ) ||
        p.supplier2Name?.toLowerCase().includes(lowerQ) ||
        p.towerType?.toLowerCase().includes(lowerQ)
      );
    }

    // Apply sorting
    result.sort((a: any, b: any) => {
      let valA: any = "";
      let valB: any = "";

      switch (sortField) {
        case "name":
          valA = (a.name || a.projectName || a.id || "").toLowerCase();
          valB = (b.name || b.projectName || b.id || "").toLowerCase();
          break;
        case "country":
          valA = (COUNTRY_NAMES[a.destination || a.country] || a.destination || a.country || "").toLowerCase();
          valB = (COUNTRY_NAMES[b.destination || b.country] || b.destination || b.country || "").toLowerCase();
          break;
        case "towerQty": {
          const countA = (a.towers && a.towers.length > 0)
            ? a.towers.reduce((sum: number, tw: any) => sum + (Number(tw.count) || 0), 0)
            : (Number(a.numTowers) || 1);
          const countB = (b.towers && b.towers.length > 0)
            ? b.towers.reduce((sum: number, tw: any) => sum + (Number(tw.count) || 0), 0)
            : (Number(b.numTowers) || 1);
          valA = countA;
          valB = countB;
          break;
        }
        case "flangesReqT":
          valA = Number(a.flangesRequiredT) || 0;
          valB = Number(b.flangesRequiredT) || 0;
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

  // Reset page when filters change
  useMemo(() => {
    setCurrentPage(1);
  }, [q, assignmentFilter, countryFilter, statusFilter, pageSize]);

  // Paginated dataset
  const totalItems = filtered.length;
  const totalPages = pageSize === "all" ? 1 : Math.ceil(totalItems / (pageSize as number)) || 1;
  const effectivePage = Math.min(currentPage, totalPages);

  const paginatedProjects = useMemo(() => {
    if (pageSize === "all") return filtered;
    const start = (effectivePage - 1) * (pageSize as number);
    return filtered.slice(start, start + (pageSize as number));
  }, [filtered, effectivePage, pageSize]);

  const fromItem = totalItems === 0 ? 0 : pageSize === "all" ? 1 : (effectivePage - 1) * (pageSize as number) + 1;
  const toItem = pageSize === "all" ? totalItems : Math.min(effectivePage * (pageSize as number), totalItems);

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
      
      const totalAssigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
      const reqT = Number(p.flangesRequiredT) || 0;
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
    
    const byYear: Record<string, string[]> = {};
    months.forEach(m => {
      const year = m.split('-')[0];
      if (!byYear[year]) byYear[year] = [];
      byYear[year].push(m);
    });
    
    const scheduleByYear = Object.entries(byYear).sort(([a], [b]) => a.localeCompare(b));

    return { data, months, scheduleByYear };
  }, [filtered]);

  // South Korea alerts
  const krAlerts = useMemo(() => {
    const alerts: { supplier: string, projectName: string, projectId: string, deadline: string, deadlineDate: Date }[] = [];
    const now = new Date();
    
    filtered.forEach(p => {
      (p.contractAssignments || []).forEach((a: any) => {
        const cName = (a.contractName || "").toLowerCase();
        const isSamsung = cName.includes("samsung");
        const isPosco = cName.includes("posco");
        
        if (isSamsung || isPosco) {
          (p.exworksSchedule || []).forEach((exw: any) => {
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
    
    return alerts.sort((a, b) => a.deadlineDate.getTime() - b.deadlineDate.getTime()).slice(0, 5);
  }, [filtered]);

  const fmt = (v: number) => new Intl.NumberFormat("en-US").format(v);

  const formatMonth = (yyyy_mm: string) => {
    const [y, m] = yyyy_mm.split('-');
    const date = new Date(parseInt(y), parseInt(m) - 1, 1);
    const monthName = new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-US', { month: 'long' }).format(date);
    return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${y}`;
  };

  // CSV Export Handler
  const handleExportCSV = () => {
    const headers = [
      "Project Name",
      "Project ID",
      "Customer",
      "Destination Country",
      "Tower Models",
      "Total Towers",
      "Supplier 1",
      "Qty 1",
      "Supplier 2",
      "Qty 2",
      "Flanges Required (t)",
      "Flanges Required (sets)",
      "Door Frames Required (sets)",
      "Assigned Contracts",
      "Assigned Tonnage (t)",
      "Coverage %",
      "Status",
      "Alerts"
    ];

    const rows = filtered.map((p: any) => {
      const towerModels = (p.towers && p.towers.length > 0)
        ? p.towers.map((tw: any) => `${tw.count}x ${tw.model}`).join(" | ")
        : `${p.numTowers || 1}x ${p.towerType || "Generic"}`;

      const totalTowers = (p.towers && p.towers.length > 0)
        ? p.towers.reduce((sum: number, tw: any) => sum + (Number(tw.count) || 0), 0)
        : (Number(p.numTowers) || 1);

      const contractsStr = (p.contractAssignments && p.contractAssignments.length > 0)
        ? p.contractAssignments.map((a: any) => `${a.contractName || a.contractId} (${a.tonnageAssigned}t)`).join(" | ")
        : "Sin contrato";

      const assignedTonnage = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
      const reqT = Number(p.flangesRequiredT) || 0;
      const covPct = reqT > 0 ? Math.round((assignedTonnage / reqT) * 100) : 0;

      const alerts: string[] = [];
      if (p.spotRequired) alerts.push("SPOT Required");
      if (p.volumeShortfall) alerts.push(`Volume Shortfall (${p.shortfallTonnage}t)`);

      const countryName = COUNTRY_NAMES[p.destination || p.country] || p.destination || p.country || "Unknown";

      return [
        `"${p.name || p.projectName || p.id}"`,
        `"${p.id}"`,
        `"${p.customer || "-"}"`,
        `"${countryName}"`,
        `"${towerModels}"`,
        totalTowers,
        `"${p.supplier1Name || "-"}"`,
        p.supplier1Count || 0,
        `"${p.supplier2Name || "-"}"`,
        p.supplier2Count || 0,
        reqT,
        p.flangesRequiredSets || 0,
        p.doorFramesRequiredSets ?? p.flangesRequiredSets ?? 0,
        `"${contractsStr}"`,
        assignedTonnage,
        covPct,
        `"${p.status || "Pending"}"`,
        `"${alerts.join(" | ") || "-"}"`
      ].join(",");
    });

    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `flanges_projects_demand_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(t("flanges.projects.export.success"));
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
      subtitle={t("projects.subtitle" as never) || "Plan and monitor flanges and door frames requirements across wind farm projects"}
    >
      {/* South Korea Nominations Alert Banner */}
      {krAlerts.length > 0 && (
        <div className="mb-4 bg-warning/10 border border-warning/30 rounded-xl p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-warning-foreground font-semibold">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <span>{t("flanges.projects.alerts.nomination")}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 mt-1">
            {krAlerts.map((alert, i) => (
              <div key={i} className="bg-white/60 p-3 rounded-lg border border-warning/20 shadow-sm text-[13px]">
                <div className="font-bold flex items-center justify-between">
                  <span>{alert.supplier}</span>
                  <span className="text-danger font-mono text-[11px] bg-danger/10 px-1.5 py-0.5 rounded">{lang === "es" ? "Vence:" : "Due:"} {alert.deadline}</span>
                </div>
                <div className="text-muted-foreground mt-1">
                  {lang === "es" ? "Proyecto:" : "Project:"} <span className="font-medium text-foreground">{alert.projectName}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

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
              {/* Total Projects */}
              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalProjects") || "Total Projects"}</p>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalProjects}</span>
                      {filtered.length !== projects.length && (
                        <span className="text-[11.5px] text-muted-foreground">({filtered.length} filtrados)</span>
                      )}
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                    <Building2 className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              {/* Total WTGs / Towers */}
              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalWtgs") || "Total Towers"}</p>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalWtgs.toLocaleString()}</span>
                      <span className="text-[11.5px] text-muted-foreground">{lang === "es" ? "torres" : "towers"}</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                    <Wind className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              {/* Total Demand (Flanges Tonnage & Sets) */}
              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[12px] font-medium text-muted-foreground">{lang === "es" ? "Demanda Total Bridas" : "Total Flanges Demand"}</p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{fmt(Math.round(kpis.totalFlangesReqT))}t</span>
                      <span className="text-[11.5px] text-muted-foreground">({kpis.totalFlangesReqSets.toLocaleString()} sets)</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                    <Scale className="h-5 w-5" />
                  </div>
                </div>
              </Card>

              {/* Coverage Rate */}
              <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
                <div className="flex items-center justify-between">
                  <div className="flex-1 mr-2">
                    <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.coverageRate") || "Coverage Rate"}</p>
                    <div className="flex items-baseline gap-2 mt-1">
                      <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.coveragePct}%</span>
                      <span className="text-[11px] text-muted-foreground">
                        {fmt(Math.round(kpis.totalAssignedT))}t / {fmt(Math.round(kpis.totalFlangesReqT))}t
                      </span>
                    </div>
                    {/* Mini Progress Bar */}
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

            {/* 2. TOOLBAR, FILTERS, SEARCH & EXPORT */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-xs">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[300px]">
                {/* Search */}
                <div className="relative w-full sm:w-[260px]">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder={lang === "es" ? "Buscar proyecto, ID, cliente..." : "Search project, ID, client..."} 
                    value={q} 
                    onChange={e => setQ(e.target.value)} 
                    className="pl-9 h-9 text-[13px] bg-background" 
                  />
                </div>

                {/* Assignment Filter */}
                <select 
                  value={assignmentFilter} 
                  onChange={e => setAssignmentFilter(e.target.value as any)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="all">{lang === "es" ? "Todos los proyectos" : "All projects"}</option>
                  <option value="assigned">{lang === "es" ? "Con contrato asignado" : "Assigned contracts"}</option>
                  <option value="unassigned">{lang === "es" ? "Sin contrato (Pendientes)" : "Unassigned (Pending)"}</option>
                </select>

                {/* Country Dropdown Filter */}
                <select 
                  value={countryFilter} 
                  onChange={e => setCountryFilter(e.target.value)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[170px]"
                >
                  <option value="all">{t("flanges.projects.filter.allCountries")}</option>
                  {uniqueCountries.map(c => (
                    <option key={c} value={c}>{COUNTRY_NAMES[c] || c}</option>
                  ))}
                </select>

                {/* Status Filter */}
                <select 
                  value={statusFilter} 
                  onChange={e => setStatusFilter(e.target.value)} 
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value="all">{lang === "es" ? "Todos los estados" : "All statuses"}</option>
                  <option value="cao">CAO</option>
                  <option value="pre_release">Pre-Release</option>
                  <option value="pre_approved">{lang === "es" ? "Pre-Aprobado" : "Pre-Approved"}</option>
                  <option value="approved">{lang === "es" ? "Aprobado" : "Approved"}</option>
                  <option value="in_progress">{lang === "es" ? "En Progreso" : "In Progress"}</option>
                  <option value="sourcing_rejected">{lang === "es" ? "Rechazado por Sourcing" : "Sourcing Rejected"}</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                {/* Mode Indicator Linking to Allocation Rules */}
                <Link 
                  to="/flanges/rules"
                  className="h-9 px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer bg-muted/60 text-muted-foreground border-border/80 hover:bg-muted"
                  title={t("flanges.projects.rules.manage")}
                >
                  <span className="h-2 w-2 rounded-full shrink-0 bg-primary" />
                  <span>{t("flanges.projects.rules.title")}</span>
                </Link>

                {/* Export CSV Button */}
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 text-[12.5px] gap-1.5 font-medium border-border/80 hover:bg-muted"
                  onClick={handleExportCSV}
                  title={lang === "es" ? "Exportar CSV" : "Export CSV"}
                >
                  <Download className="h-3.5 w-3.5 text-primary" />
                  <span className="hidden sm:inline">{lang === "es" ? "Exportar CSV" : "Export CSV"}</span>
                </Button>

                {/* Quick Horizontal Scroll Buttons */}
                <div className="flex items-center gap-1 border-l border-border pl-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    onClick={handleScrollLeft}
                    title={lang === "es" ? "Desplazar a la izquierda" : "Scroll left"}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-foreground"
                    onClick={handleScrollRight}
                    title={lang === "es" ? "Desplazar a la derecha" : "Scroll right"}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                <div className="text-[12px] text-muted-foreground font-medium pl-1">
                  <span className="font-semibold text-foreground">{filtered.length}</span> {lang === "es" ? "proyectos" : "projects"}
                </div>

              </div>
            </div>

            {/* 3. SCROLL-CONTAINED PROJECTS TABLE */}
            <Card className="p-0 border border-border shadow-xs rounded-xl bg-card overflow-hidden flex flex-col">
              <div 
                ref={scrollContainerRef}
                className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-320px)] min-h-[380px] relative scrollbar-thin"
              >
                <table className="w-full text-[13px] border-collapse min-w-[1100px]">
                  {/* Sticky Top Header with Sorting */}
                  <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur shadow-xs border-b border-border/60">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground select-none">
                      {/* Sticky Left Column: Project Name */}
                      <th 
                        className="sticky left-0 z-40 bg-muted/95 px-4 py-3 font-bold border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] min-w-[220px] cursor-pointer hover:text-foreground transition-colors"
                        onClick={() => handleSort("name")}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.project" as never) || "Project"}</span>
                          {renderSortIndicator("name")}
                        </div>
                      </th>

                      {/* Destination */}
                      <th 
                        className="px-3.5 py-3 font-semibold min-w-[140px] cursor-pointer hover:text-foreground transition-colors"
                        onClick={() => handleSort("country")}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.destination" as never) || "Destination"}</span>
                          {renderSortIndicator("country")}
                        </div>
                      </th>

                      {/* Tower Model */}
                      <th className="px-3 py-3 font-semibold min-w-[130px]">
                        {t("projects.table.towers" as never) || "Tower Model"}
                      </th>

                      {/* Tower Quantity */}
                      <th 
                        className="px-3 py-3 font-semibold text-center min-w-[85px] cursor-pointer hover:text-foreground transition-colors"
                        onClick={() => handleSort("towerQty")}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span>{lang === "es" ? "Cant." : "Qty."}</span>
                          {renderSortIndicator("towerQty")}
                        </div>
                      </th>

                      {/* Tower Suppliers */}
                      <th className="px-3.5 py-3 font-semibold min-w-[150px]">
                        {lang === "es" ? "Fabricante Torre" : "Tower Manufacturer"}
                      </th>

                      {/* Supplier Quantity */}
                      <th className="px-3 py-3 font-semibold text-center min-w-[85px]">
                        {lang === "es" ? "Sets Torrero" : "Sets / Supplier"}
                      </th>

                      {/* Requirements: Flanges & Frames */}
                      <th 
                        className="px-3.5 py-3 font-semibold text-right min-w-[140px] cursor-pointer hover:text-foreground transition-colors"
                        onClick={() => handleSort("flangesReqT")}
                      >
                        <div className="inline-flex items-center justify-end gap-1" title={lang === "es" ? "Demanda total de bridas en toneladas y juegos" : "Total flange demand in tons and sets"}>
                          <span>{lang === "es" ? "Requerimientos" : "Requirements"}</span>
                          <Info className="h-3.5 w-3.5 text-muted-foreground/80 cursor-help" />
                          {renderSortIndicator("flangesReqT")}
                        </div>
                      </th>

                      {/* Status */}
                      <th 
                        className="px-3 py-3 font-semibold min-w-[105px] cursor-pointer hover:text-foreground transition-colors"
                        onClick={() => handleSort("status")}
                      >
                        <div className="flex items-center gap-1.5">
                          <span>{t("projects.table.status" as never) || "Status"}</span>
                          {renderSortIndicator("status")}
                        </div>
                      </th>

                      {/* Contracts & Coverage Status */}
                      <th className="px-4 py-3 font-semibold min-w-[180px]">
                        {t("projects.table.contracts" as never) || "Contracts"}
                      </th>


                    </tr>
                  </thead>

                  <tbody className="divide-y divide-border/40">
                    {paginatedProjects.map((p: any) => {
                      const hasSupplier1 = p.supplier1Name && p.supplier1Name !== "-" && p.supplier1Name !== "Sin Asignar";
                      const hasSupplier2 = p.supplier2Name && p.supplier2Name !== "-" && p.supplier2Name !== "Sin Asignar";

                      const towerList: { model: string; count: number }[] = (p.towers && p.towers.length > 0)
                        ? p.towers
                        : [{ model: p.towerType || p.wtgType || "Generic", count: p.numTowers || p.wtgTotal || 1 }];

                      const totalTowerCount = towerList.reduce((acc, tw) => acc + (Number(tw.count) || 0), 0);
                      const hasMultipleTowerTypes = towerList.length > 1;

                      // Coverage calculation
                      const pAssignments = assignments.filter((a: any) => a.projectKey === p.id);
                      
                      let manualAssignedTonnage = 0;
                      let assignedTowersCount = 0;
                      for (const a of pAssignments) {
                        const towerWeight = towersCatalog.find((t: any) => t.towerType?.toUpperCase() === a.towerModel?.toUpperCase())?.flangesWeightKg || 0;
                        manualAssignedTonnage += (a.numTowersAssigned * (towerWeight / 1000));
                        assignedTowersCount += Number(a.numTowersAssigned || 0);
                      }
                      
                      const autoAssignedTonnage = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.tonnageAssigned) || 0), 0);
                      
                      const assignedTonnage = Math.max(manualAssignedTonnage, autoAssignedTonnage);
                      const requiredTonnage = Number(p.flangesRequiredT) || 0;
                      
                      const isFullyCoveredByTowers = assignedTowersCount >= totalTowerCount && totalTowerCount > 0;
                      const isFullyCovered = (assignedTonnage >= requiredTonnage && requiredTonnage > 0) || isFullyCoveredByTowers;
                      
                      const isPartiallyCovered = assignedTonnage > 0 && !isFullyCovered;
                      const coverageRatio = requiredTonnage > 0 ? Math.round((Math.min(assignedTonnage, requiredTonnage) / requiredTonnage) * 100) : 0;

                      const localSpotRequired = p.spotRequired && assignedTonnage === 0 && !isFullyCoveredByTowers;
                      const localVolumeShortfall = !isFullyCovered && assignedTonnage > 0 && requiredTonnage > assignedTonnage;
                      const localShortfallTonnage = Math.max(0, requiredTonnage - assignedTonnage);

                      const isPending = requiredTonnage > assignedTonnage;
                      const rawOrderIntake = p.orderIntakeDate || p.exworksSchedule?.[0]?.month;
                      const orderIntakeWeeks = getOrderIntakeWeeksInfo(rawOrderIntake, isPending);

                      const isExpanded = expandedProjectId === p.id;
                      const countryName = COUNTRY_NAMES[p.destination || p.country] || p.destination || p.country || "Unknown";

                      return (
                        <Fragment key={p.id}>
                          <tr 
                            className={cn(
                              "transition-colors group hover:bg-muted/20 cursor-pointer",
                              isExpanded && "bg-primary/[0.03]"
                            )}
                            onClick={() => setExpandedProjectId(prev => prev === p.id ? null : p.id)}
                          >
                            {/* Sticky Left: Expand Chevron + Project Name and Key */}
                            <td className="sticky left-0 z-20 bg-card group-hover:bg-muted/30 transition-colors px-4 py-2.5 border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                              <div className="flex items-center gap-2">
                                <button 
                                  type="button" 
                                  className="text-muted-foreground hover:text-primary transition-transform"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedProjectId(prev => prev === p.id ? null : p.id);
                                  }}
                                >
                                  <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", !isExpanded && "-rotate-90")} />
                                </button>
                                <div className="min-w-0">
                                  <div className="font-semibold text-[13.5px] text-foreground truncate max-w-[190px] flex items-center gap-1.5" title={p.name || p.projectName}>
                                    <span className="truncate">{p.name || p.projectName || p.id}</span>
                                    {localSpotRequired && (
                                      <span className="flex items-center gap-0.5 text-[9px] uppercase font-bold bg-danger/10 text-danger px-1 py-0.2 rounded shrink-0 shadow-2xs" title={t("flanges.projects.spot.required")}>
                                        <AlertTriangle className="h-3 w-3" /> SPOT
                                      </span>
                                    )}
                                    {localVolumeShortfall && (
                                      <span className="flex items-center gap-0.5 text-[9px] uppercase font-bold bg-orange-600 text-white px-1.5 py-0.2 rounded shrink-0 shadow-2xs" title={t("flanges.projects.shortfall", { amount: fmt(p.shortfallTonnage) })}>
                                        <AlertTriangle className="h-3 w-3" /> {t("flanges.projects.shortfallLabel")}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                                    <span className="font-mono bg-muted/40 px-1.5 py-0.5 rounded text-[10.5px] text-foreground/80 font-medium">
                                      {p.id}
                                    </span>
                                    {p.customer && (
                                      <span className="truncate max-w-[120px] text-[11px]">· {p.customer}</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Destination / Country */}
                            <td className="px-3.5 py-2.5">
                              <div className="flex items-center gap-1.5 text-muted-foreground">
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                                <span className="font-medium text-foreground text-[12.5px] truncate max-w-[130px]" title={countryName}>
                                  {countryName}
                                </span>
                              </div>
                            </td>

                            {/* Tower Model */}
                            <td className="px-3 py-2.5">
                              <div className="flex flex-col gap-1">
                                {towerList.map((tw, idx) => (
                                  <div key={idx} className="text-[12.5px] font-medium text-foreground leading-5 truncate max-w-[140px]" title={tw.model}>
                                    {tw.model}
                                  </div>
                                ))}
                              </div>
                            </td>

                            {/* Tower Quantity */}
                            <td className="px-3 py-2.5 text-center">
                              <div className="flex flex-col items-center gap-1">
                                {towerList.map((tw, idx) => (
                                  <div key={idx} className="font-mono font-bold text-foreground text-[12.5px] leading-5">
                                    {tw.count}x
                                  </div>
                                ))}
                                {hasMultipleTowerTypes && (
                                  <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1 rounded border border-primary/20 leading-4" title={t("flanges.projects.totalTowers")}>
                                    Σ {totalTowerCount}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Tower Suppliers */}
                            <td className="px-3.5 py-2.5">
                              <div className="flex flex-col gap-1">
                                {hasSupplier1 && (
                                  <div className="text-[12.5px] font-medium text-foreground truncate max-w-[145px] leading-5" title={p.supplier1Name}>
                                    {p.supplier1Name}
                                  </div>
                                )}
                                {hasSupplier2 && (
                                  <div className="text-[12.5px] font-medium text-foreground truncate max-w-[145px] leading-5" title={p.supplier2Name}>
                                    {p.supplier2Name}
                                  </div>
                                )}
                                {!hasSupplier1 && !hasSupplier2 && (
                                  <span className="text-[11.5px] text-muted-foreground italic leading-5">
                                    {t("flanges.projects.unassigned")}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* Supplier Quantity */}
                            <td className="px-3 py-2.5 text-center">
                              <div className="flex flex-col items-center gap-1">
                                {hasSupplier1 && (
                                  <span className="font-mono text-[11.5px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded leading-4">
                                    {p.supplier1Count}x
                                  </span>
                                )}
                                {hasSupplier2 && (
                                  <span className="font-mono text-[11.5px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded leading-4">
                                    {p.supplier2Count}x
                                  </span>
                                )}
                                {!hasSupplier1 && !hasSupplier2 && (
                                  <span className="text-muted-foreground font-bold leading-5">-</span>
                                )}
                              </div>
                            </td>

                            {/* Requirements: Flanges Tonnage + Sets & Frames */}
                            <td className="px-3.5 py-2.5 text-right">
                              <div className="flex flex-col gap-1 items-end">
                                <div className="font-mono font-semibold text-[13px] text-foreground">
                                  <span className="bg-primary/5 px-1.5 py-0.5 rounded border border-primary/15 text-primary">
                                    {fmt(p.flangesRequiredT)}t
                                  </span>
                                </div>
                                <span className="text-[11px] text-muted-foreground">
                                  {p.flangesRequiredSets} {t("flanges.projects.sets")} · {p.doorFramesRequiredSets ?? p.flangesRequiredSets} {t("flanges.projects.frames")}
                                  {(() => {
                                    const frameKg = calculateProjectDoorFrameWeightKg(p, towersCatalog);
                                    return frameKg > 0 ? ` (${fmt(frameKg)} kg)` : "";
                                  })()}
                                </span>
                              </div>
                            </td>

                            {/* Project Status */}
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide border ${(PROJECT_STATUS_COLORS as any)[p.status] || 'bg-muted/10 text-muted-foreground border-muted-foreground/30'}`}>
                                {PROJECT_STATUS_LABELS[p.status as ProjectStatus] || p.status?.toUpperCase() || 'UNKNOWN'}
                              </span>
                            </td>

                            {/* Contracts & Visual Coverage Indicator */}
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
                                    {t("flanges.projects.unassigned")}
                                  </span>
                                )}

                                {/* Assigned Contract Badges */}
                                {(() => {
                                  const displayAssignments = (p.contractAssignments && p.contractAssignments.length > 0)
                                    ? p.contractAssignments
                                    : pAssignments.map((ma: any) => {
                                        const c = (allContracts.length > 0 ? allContracts : contracts).find((cnt: any) => cnt.id === ma.contractId);
                                        const totalSets = Number(p.flangesRequiredSets) || Number(p.numTowers) || 1;
                                        const tVal = (Number(ma.numTowersAssigned || 0) / Math.max(1, totalSets)) * (Number(p.flangesRequiredT) || 0);
                                        return {
                                          contractName: c?.contractName || c?.supplierName || ma.contractId,
                                          tonnageAssigned: tVal,
                                          setsAssigned: Number(ma.numTowersAssigned) || 0
                                        };
                                      });
                                  if (displayAssignments.length === 0) return null;
                                  return (
                                    <div className="flex flex-wrap gap-1">
                                      {displayAssignments.map((a: any, i: number) => (
                                        <Badge 
                                          key={i} 
                                          variant="outline" 
                                          className="text-[9.5px] px-1.5 py-0 leading-tight bg-primary/5 text-primary border-primary/20"
                                        >
                                          {a.contractName || a.contractId} ({fmt(Math.round(a.tonnageAssigned))}t)
                                        </Badge>
                                      ))}
                                    </div>
                                  );
                                })()}
                              </div>
                            </td>


                          </tr>

                          {/* 4. EXPANDED QUICK-PREVIEW DRAWER ROW */}
                          {isExpanded && (
                            <tr className="bg-muted/15 border-t border-b border-primary/20">
                              <td colSpan={10} className="p-4 pl-8 bg-muted/10">
                                <div className="flex flex-col gap-3">
                                  {/* Master Schedule Header Banner */}
                                  <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[12px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                        <CalendarDays className="h-3.5 w-3.5 text-primary" /> {t("flanges.projects.schedule.summary")}
                                      </span>
                                      <span className="text-muted-foreground text-[11.5px]">|</span>
                                      <span className="text-[12.5px] font-medium text-foreground">{p.name || p.projectName}</span>
                                    </div>
                                    <div className="text-[11px] text-muted-foreground font-mono">
                                      {t("flanges.projects.snapshot")}: <span className="font-bold text-foreground">{p.msIndex || "Latest"}</span>
                                    </div>
                                  </div>

                                  {/* 4 Informational Cards */}
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[12.5px]">
                                    
                                    {/* 1. Identificadores MS */}
                                    <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold block mb-1">
                                        {t("flanges.projects.msIdentifiers")}
                                      </span>
                                      <div className="space-y-1 text-[12px]">
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{lang === "es" ? "ID de Oferta" : "Offer ID"}</span>
                                          <span className="font-mono font-medium text-foreground">{p.offerId || "-"}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{lang === "es" ? "ID Proyecto / SAP" : "Project ID / SAP"}</span>
                                          <span className="font-mono font-medium text-foreground">{p.id}</span>
                                        </div>

                                        <div className="flex justify-between items-center py-0.5">
                                          <span className="text-muted-foreground">{t("flanges.projects.keyMilestone")}</span>
                                          <span className="font-semibold text-primary">{p.milestone || "04_3_0 (Exworks)"}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* 2. Hitos del Cronograma */}
                                    <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1">
                                        <CalendarDays className="h-3.5 w-3.5 text-primary" />
                                        {t("flanges.projects.scheduleMilestones")}
                                      </span>
                                      <div className="space-y-1 text-[12px]">
                                        <div className="py-1 border-b border-border/30 space-y-1">
                                          <div className="flex justify-between items-center">
                                            <span className="text-muted-foreground">{lang === "es" ? "Order Intake (Entrada Pedido)" : "Order Intake"}</span>
                                            <span className="font-medium text-foreground font-mono">{formatDate(p.orderIntakeDate || p.exworksSchedule?.[0]?.month)}</span>
                                          </div>
                                          {orderIntakeWeeks && (
                                            <div className="flex justify-between items-center text-[11px] pt-0.5">
                                              <span className="text-muted-foreground">{t("flanges.projects.elapsedWeeks")}</span>
                                              <span className={cn(
                                                "font-mono font-semibold px-2 py-0.5 rounded text-[11px] border shadow-2xs",
                                                orderIntakeWeeks.isBreached 
                                                  ? "bg-red-500/10 text-red-600 border-red-500/30 font-bold" 
                                                  : orderIntakeWeeks.isPast
                                                    ? "bg-muted/50 text-foreground border-border/40"
                                                    : "bg-blue-500/10 text-blue-600 border-blue-500/20"
                                              )}
                                              title={orderIntakeWeeks.isBreached ? t("flanges.projects.schedule.limitWarning") : undefined}
                                              >
                                                {orderIntakeWeeks.isPast 
                                                  ? t("flanges.projects.pastWeeks", { weeks: orderIntakeWeeks.diffWeeks })
                                                  : t("flanges.projects.inWeeks", { weeks: orderIntakeWeeks.absWeeks })
                                                }
                                              </span>
                                            </div>
                                          )}
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{t("flanges.projects.schedule.installStart")}</span>
                                          <span className="font-medium text-foreground font-mono">{formatDate(p.installationStartDate)}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{t("flanges.projects.schedule.installAC")}</span>
                                          <span className="font-medium text-foreground font-mono">{formatDate(p.acInstallationStart)}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5">
                                          <span className="text-muted-foreground">{t("flanges.projects.substantialCompletion")}</span>
                                          <span className="font-medium text-foreground font-mono">{formatDate(p.substComplDate)}</span>
                                        </div>
                                      </div>
                                    </div>

                                    {/* 3. Especificaciones de Bridas & Marcos (BOM / Specs) */}
                                    <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1">
                                        <Package className="h-3.5 w-3.5 text-primary" />
                                        {t("flanges.projects.demands")}
                                      </span>
                                      <div className="space-y-1.5 text-[12px]">
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{t("flanges.projects.flangesWeight")}</span>
                                          <span className="font-mono font-bold text-foreground">{fmt(Math.round(p.flangesRequiredT * 1000))} kg</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{t("flanges.projects.flangesSets")}</span>
                                          <span className="font-mono font-bold text-foreground">{p.flangesRequiredSets} {t("flanges.projects.sets")}</span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                          <span className="text-muted-foreground">{t("flanges.projects.doorFrames")}</span>
                                          <span className="font-mono font-bold text-foreground">
                                            {p.doorFramesRequiredSets ?? p.flangesRequiredSets} {t("flanges.projects.sets")}
                                            {(() => {
                                              const frameKg = calculateProjectDoorFrameWeightKg(p, towersCatalog);
                                              return frameKg > 0 ? <span className="text-[11px] font-normal text-muted-foreground ml-1.5 font-sans">({fmt(frameKg)} kg)</span> : null;
                                            })()}
                                          </span>
                                        </div>
                                        <div className="flex justify-between items-center py-0.5">
                                          <span className="text-muted-foreground">{t("flanges.projects.mainManufacturer")}</span>
                                          <span className="font-medium text-foreground truncate max-w-[130px]">{p.supplier1Name || t("flanges.projects.unassigned")}</span>
                                        </div>
                                      </div>

                                      {/* Alert indicators inside drawer */}
                                      {(localSpotRequired || localVolumeShortfall) && (
                                        <div className="mt-2 pt-2 border-t border-border/40">
                                          {localSpotRequired && p.spotStatus !== "pending_conversion" && (
                                            <div className="flex flex-col gap-2">
                                              <div className="text-[10.5px] text-danger bg-danger/10 border border-danger/20 p-2 rounded flex flex-col gap-2">
                                                <div className="flex items-center gap-1.5">
                                                  <AlertTriangle className="h-4 w-4 shrink-0" />
                                                  <span>{t("flanges.projects.spot.confirm")}</span>
                                                </div>
                                                <div className="flex gap-2 justify-end">
                                                  <Button
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-6 text-[10px] bg-white text-danger border-danger/20 hover:bg-danger/10"
                                                    onClick={() => {
                                                      setSpotUI({
                                                        ...spotUI,
                                                        [p.id]: { action: "manual", proveedor: "", towerModel: "", numTowers: 0, tonnage: String(p.shortfallTonnage || p.flangesRequiredT), incoterm: "", currency: "EUR", basePrice: "", routes: [], logistica: "", saving: false }
                                                      });
                                                    }}
                                                  >
                                                    {t("flanges.projects.spot.addPrices")}
                                                  </Button>
                                                  <Button
                                                    size="sm"
                                                    className="h-6 text-[10px] bg-danger hover:bg-danger/90"
                                                    onClick={async () => {
                                                      try {
                                                        const s = {...spotUI}; delete s[p.id]; setSpotUI(s);
                                                        await setProjectSpotStatus({ data: { projectKey: p.id, spotStatus: "pending_conversion" } });
                                                        toast.success(t("flanges.projects.spot.delegateSuccess"));
                                                        navigate({ to: ".", replace: true });
                                                      } catch (e: any) {
                                                        toast.error((lang === "es" ? "Error al actualizar: " : "Error updating: ") + e.message);
                                                      }
                                                    }}
                                                  >
                                                    {t("flanges.projects.spot.delegateBtn")}
                                                  </Button>
                                                </div>
                                              </div>
                                            </div>
                                          )}


                                      {/* Spot Manual Form */}
                                      {spotUI[p.id]?.action === "manual" && p.spotStatus !== "pending_conversion" && (() => {
                                        const towerList = (p.towers && p.towers.length > 0 ? p.towers : [{ model: p.towerType, count: p.numTowers }]) as { model: string; count: number }[];
                                        const normalizedTowerList = towerList.map(t => ({...t, model: t.model?.toUpperCase() || ""}));
                                        const selectedTowerCat = towersCatalog.find((t: any) => t.towerType?.toUpperCase() === spotUI[p.id].towerModel?.toUpperCase());
                                        const towerWeight = selectedTowerCat?.flangesWeightKg;
                                        const calculatedTonnage = towerWeight ? (spotUI[p.id].numTowers || 0) * towerWeight : 0;
                                        const currencySymbol = spotUI[p.id].currency === "USD" ? "$" : spotUI[p.id].currency === "CNY" ? "¥" : spotUI[p.id].currency === "INR" ? "₹" : "€";

                                        return (
                                          <div className="bg-muted/30 border border-border/50 rounded-md p-3 space-y-3 relative mt-1 shadow-sm">
                                            <Button 
                                              variant="ghost" 
                                              size="icon" 
                                              className="absolute top-1 right-1 h-5 w-5 rounded-full"
                                              onClick={() => {
                                                const s = {...spotUI}; delete s[p.id]; setSpotUI(s);
                                              }}
                                            >
                                              <X className="h-3 w-3" />
                                            </Button>
                                            <h5 className="text-[11.5px] font-semibold text-foreground border-b border-border/60 pb-1.5">{t("flanges.projects.spot.manualTitle")}</h5>
                                            
                                            <div className="flex flex-col gap-y-4 px-2 pb-1 mt-3">
                                              

                                                      
                                                      {/* Proveedor */}
                                                      <div>
                                                        <label className="text-[10.5px] font-medium text-muted-foreground ml-1">{t("flanges.projects.spot.supplier")} <span className="text-danger">*</span></label>
                                                        <Select value={spotUI[p.id].proveedor} onValueChange={(val) => setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], proveedor: val}})}>
                                                          <SelectTrigger className="h-7 text-[11px] focus:ring-1 focus:ring-primary/30">
                                                            <SelectValue placeholder={t("flanges.projects.spot.select")} />
                                                          </SelectTrigger>
                                                          <SelectContent>
                                                            {suppliers.map((s: any) => (
                                                              <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>
                                                            ))}
                                                          </SelectContent>
                                                        </Select>
                                                      </div>

                                                      {/* Modelo de Torre */}
                                                      <div>
                                                        <label className="text-[10.5px] font-medium text-muted-foreground ml-1">{t("flanges.projects.spot.towerModel")} <span className="text-danger">*</span></label>
                                                        <Select value={spotUI[p.id].towerModel} onValueChange={(val) => setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], towerModel: val}})}>
                                                          <SelectTrigger className="h-7 text-[11px] focus:ring-1 focus:ring-primary/30">
                                                            <SelectValue placeholder={t("flanges.projects.spot.select")} />
                                                          </SelectTrigger>
                                                          <SelectContent>
                                                            {normalizedTowerList.map((t: any) => (
                                                              <SelectItem key={t.model} value={t.model}>{t.model}</SelectItem>
                                                            ))}
                                                          </SelectContent>
                                                        </Select>
                                                      </div>

                                                      {/* Cantidad de Torres */}
                                                      <div className="flex flex-col gap-y-4">
                                                        <div>
                                                          <label className="text-[10.5px] font-medium text-muted-foreground ml-1 flex items-center gap-1">
                                                            {t("flanges.projects.spot.towerQty")} <span className="text-danger">*</span>
                                                            {(() => {
                                                              const tModel = spotUI[p.id].towerModel;
                                                              if (!tModel) return null;
                                                              const totalForModel = p.towers?.find((t: any) => t.model?.toUpperCase() === tModel.toUpperCase())?.count || p.numTowers || 0;
                                                              const assignedForModel = assignments.filter((a: any) => a.projectKey === p.id && a.towerModel?.toUpperCase() === tModel.toUpperCase()).reduce((acc: number, curr: any) => acc + (curr.numTowersAssigned || 0), 0);
                                                              const maxTowersAllowed = Math.max(0, totalForModel - assignedForModel);
                                                              return <span className="text-[9px] text-muted-foreground/70 font-normal">(Max: {maxTowersAllowed})</span>;
                                                            })()}
                                                          </label>
                                                          <Input 
                                                            type="number" 
                                                            min="0"
                                                            className="h-7 text-[11px]" 
                                                            placeholder="0"
                                                            value={spotUI[p.id].numTowers || ""}
                                                            onChange={(e) => {
                                                              let val = parseInt(e.target.value);
                                                              if (isNaN(val)) val = 0;
                                                              if (val < 0) val = 0;
                                                              
                                                              const tModel = spotUI[p.id].towerModel;
                                                              if (tModel) {
                                                                const totalForModel = p.towers?.find((t: any) => t.model?.toUpperCase() === tModel.toUpperCase())?.count || p.numTowers || 0;
                                                                const assignedForModel = assignments.filter((a: any) => a.projectKey === p.id && a.towerModel?.toUpperCase() === tModel.toUpperCase()).reduce((acc: number, curr: any) => acc + (curr.numTowersAssigned || 0), 0);
                                                                const maxAllowed = Math.max(0, totalForModel - assignedForModel);
                                                                if (val > maxAllowed) val = maxAllowed;
                                                              }
                                                              
                                                              setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], numTowers: val}});
                                                            }}
                                                          />
                                                        </div>
                                                        <div>
                                                          <label className="text-[10.5px] font-medium text-muted-foreground ml-1">{t("flanges.projects.spot.totalWeight")}</label>
                                                          <div className="h-7 text-[11px] flex items-center px-2 bg-muted/50 border border-border/50 rounded-md text-muted-foreground font-semibold">
                                                            {towerWeight ? `${calculatedTonnage.toLocaleString()} kg` : <span className="text-danger italic text-[10px] whitespace-nowrap">{t("flanges.projects.spot.noBom")}</span>}
                                                          </div>
                                                        </div>
                                                      </div>

                                                      {/* Precio Base */}
                                                      <div>
                                                        <label className="text-[10.5px] font-medium text-muted-foreground ml-1">{t("flanges.projects.spot.basePrice")} <span className="text-danger">*</span></label>
                                                        <div className="flex">
                                                          <Select value={spotUI[p.id].currency || "EUR"} onValueChange={(val) => setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], currency: val}})}>
                                                            <SelectTrigger className="h-7 w-[70px] text-[11px] rounded-r-none border-r-0 focus:ring-1 focus:ring-primary/30">
                                                              <SelectValue placeholder={t("flanges.projects.spot.currency")} />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                              <SelectItem value="EUR">€/kg</SelectItem>
                                                              <SelectItem value="USD">$/kg</SelectItem>
                                                              <SelectItem value="CNY">¥/kg</SelectItem>
                                                              <SelectItem value="INR">₹/kg</SelectItem>
                                                            </SelectContent>
                                                          </Select>
                                                          <Input 
                                                            type="number" 
                                                            className="h-7 text-[11px] rounded-l-none focus:ring-1 focus:ring-primary/30" 
                                                            placeholder="0.00"
                                                            value={spotUI[p.id].basePrice || ""}
                                                            onChange={(e) => setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], basePrice: e.target.value}})}
                                                          />
                                                        </div>
                                                      </div>

                                                      {/* Incoterm */}
                                                      <div>
                                                        <label className="text-[10.5px] font-medium text-muted-foreground ml-1">Incoterm <span className="text-danger">*</span></label>
                                                        <Select 
                                                          value={spotUI[p.id].incoterm} 
                                                          onValueChange={(val) => {
                                                            const needsFreight = !incotermIncludesFreight(val);
                                                            setSpotUI({
                                                              ...spotUI, 
                                                              [p.id]: {
                                                                ...spotUI[p.id], 
                                                                incoterm: val, 
                                                                routes: needsFreight ? (spotUI[p.id].routes?.length > 0 ? spotUI[p.id].routes : [{ id: Date.now().toString(), origin: "", destination: "", cost: "" }]) : []
                                                              }
                                                            });
                                                          }}
                                                        >
                                                          <SelectTrigger className="h-7 text-[11px] focus:ring-1 focus:ring-primary/30">
                                                            <SelectValue placeholder={t("flanges.projects.spot.select")} />
                                                          </SelectTrigger>
                                                          <SelectContent>
                                                            <SelectItem value="EXW">EXW</SelectItem>
                                                            <SelectItem value="FCA">FCA</SelectItem>
                                                            <SelectItem value="FAS">FAS</SelectItem>
                                                            <SelectItem value="FOB">FOB</SelectItem>
                                                            <SelectItem value="CPT">CPT</SelectItem>
                                                            <SelectItem value="CIP">CIP</SelectItem>
                                                            <SelectItem value="CFR">CFR</SelectItem>
                                                            <SelectItem value="CIF">CIF</SelectItem>
                                                            <SelectItem value="DAP">DAP</SelectItem>
                                                            <SelectItem value="DPU">DPU</SelectItem>
                                                            <SelectItem value="DDP">DDP</SelectItem>
                                                          </SelectContent>
                                                        </Select>
                                                      </div>

                                                      {/* Flete Condicional (Rutas) */}
                                                      {!incotermIncludesFreight(spotUI[p.id].incoterm) && spotUI[p.id].incoterm && (
                                                        <div className="space-y-3 mt-2 bg-background/50 p-3 rounded-md border border-border/50">
                                                          <div className="flex justify-between items-center">
                                                            <label className="text-[10.5px] font-medium text-muted-foreground ml-1">{t("flanges.projects.spot.freightRoutes")} ({currencySymbol}/kg) <span className="text-danger">*</span></label>
                                                            <Button 
                                                              type="button" 
                                                              variant="outline" 
                                                              size="sm" 
                                                              className="h-6 text-[10px] px-2"
                                                              onClick={() => {
                                                                const currentRoutes = spotUI[p.id].routes || [];
                                                                setSpotUI({
                                                                  ...spotUI, 
                                                                  [p.id]: {
                                                                    ...spotUI[p.id], 
                                                                    routes: [...currentRoutes, { id: Date.now().toString(), origin: "", destination: "", cost: "" }]
                                                                  }
                                                                });
                                                              }}
                                                            >
                                                              + {t("flanges.projects.spot.addRoute")}
                                                            </Button>
                                                          </div>
                                                          
                                                          {(spotUI[p.id].routes || []).length === 0 ? (
                                                            <div className="text-[10px] text-muted-foreground italic text-center py-2">
                                                              {t("flanges.projects.spot.routeRequired", { incoterm: spotUI[p.id].incoterm })}
                                                            </div>
                                                          ) : (
                                                            <div className="space-y-2">
                                                              {spotUI[p.id].routes.map((route, idx) => (
                                                                <div key={route.id} className="flex items-center gap-2">
                                                                  <Input 
                                                                    placeholder={t("flanges.projects.spot.origin")} 
                                                                    className="h-7 text-[11px]" 
                                                                    value={route.origin}
                                                                    onChange={(e) => {
                                                                      const newRoutes = [...spotUI[p.id].routes];
                                                                      newRoutes[idx].origin = e.target.value;
                                                                      setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], routes: newRoutes}});
                                                                    }}
                                                                  />
                                                                  <Input 
                                                                    placeholder={t("flanges.projects.spot.destination")} 
                                                                    className="h-7 text-[11px]" 
                                                                    value={route.destination}
                                                                    onChange={(e) => {
                                                                      const newRoutes = [...spotUI[p.id].routes];
                                                                      newRoutes[idx].destination = e.target.value;
                                                                      setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], routes: newRoutes}});
                                                                    }}
                                                                  />
                                                                  <div className="relative flex items-center">
                                                                    <span className="absolute left-2 text-[10px] text-muted-foreground">{currencySymbol}</span>
                                                                    <Input 
                                                                      type="number" 
                                                                      placeholder={t("flanges.projects.spot.cost")} 
                                                                      className="h-7 text-[11px] pl-5 w-[90px]" 
                                                                      value={route.cost}
                                                                      onChange={(e) => {
                                                                        const newRoutes = [...spotUI[p.id].routes];
                                                                        newRoutes[idx].cost = e.target.value;
                                                                        setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], routes: newRoutes}});
                                                                      }}
                                                                    />
                                                                  </div>
                                                                  <Button 
                                                                    variant="ghost" 
                                                                    size="icon" 
                                                                    className="h-7 w-7 text-danger hover:bg-danger/10 hover:text-danger"
                                                                    onClick={() => {
                                                                      const newRoutes = spotUI[p.id].routes.filter((_, i) => i !== idx);
                                                                      setSpotUI({...spotUI, [p.id]: {...spotUI[p.id], routes: newRoutes}});
                                                                    }}
                                                                  >
                                                                    <X className="h-3 w-3" />
                                                                  </Button>
                                                                </div>
                                                              ))}
                                                            </div>
                                                          )}
                                                        </div>
                                                      )}

                                                      {/* Save button */}
                                                      <div className="flex justify-end mt-4 pt-3 border-t border-border/30">
                                                        <Button 
                                                          className="h-7 text-[11px] px-6"
                                                          disabled={(() => {
                                                            const needsFreight = !incotermIncludesFreight(spotUI[p.id].incoterm);
                                                            const hasRoutes = spotUI[p.id].routes?.length > 0;
                                                            const routesValid = !spotUI[p.id].routes?.some(r => !r.origin || !r.destination || !r.cost);
                                                            return !spotUI[p.id].proveedor || !spotUI[p.id].incoterm || !spotUI[p.id].numTowers || !spotUI[p.id].towerModel || !spotUI[p.id].basePrice || (needsFreight && (!hasRoutes || !routesValid)) || spotUI[p.id].saving || !towerWeight;
                                                          })()}
                                                          onClick={async () => {
                                                            const form = spotUI[p.id];
                                                            setSpotUI({...spotUI, [p.id]: {...form, saving: true}});
                                                            try {
                                                              const newId = `SPOT-${form.proveedor.replace(/\s+/g, '-').toUpperCase()}-${Date.now().toString().slice(-4)}`;
                                                              await saveProjectAssignment({
                                                                data: {
                                                                  projectKey: p.id,
                                                                  towerModel: form.towerModel, 
                                                                  towerManufacturer: form.proveedor, 
                                                                  towerManufacturerCountry: "XX", 
                                                                  contractId: newId,
                                                                  numTowersAssigned: form.numTowers, 
                                                                  supplierCountry: suppliers.find((s: any) => s.name === form.proveedor)?.country || "XX"
                                                                }
                                                              });
                                                              await setProjectSpotStatus({ data: { projectKey: p.id, spotStatus: "manual_pricing" } });
                                                              toast.success(t("flanges.projects.spot.savedManual"));
                                                              const s = {...spotUI}; delete s[p.id]; setSpotUI(s);
                                                              navigate({ to: ".", replace: true });
                                                            } catch (e: any) {
                                                              toast.error((lang === "es" ? "Error al guardar SPOT: " : "Error saving SPOT: ") + e.message);
                                                              setSpotUI({...spotUI, [p.id]: {...form, saving: false}});
                                                            }
                                                          }}
                                                        >
                                                          {spotUI[p.id].saving ? t("flanges.projects.saving") : t("flanges.projects.spot.save")}
                                                        </Button>
                                                      </div>
                                                    </div>
                                                  </div>
                                                );
                                              })()}
                                          {localSpotRequired && p.spotStatus === "pending_conversion" && (
                                            <div className="flex flex-col gap-2 mb-2">
                                              <div className="text-[10.5px] text-amber-900 bg-amber-50 border border-amber-200 p-2 rounded flex items-center justify-between">
                                                <div className="flex items-center gap-1.5 font-medium">
                                                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                                                  <span>{t("flanges.projects.spot.inProgress")}</span>
                                                </div>
                                                <Button
                                                  size="sm"
                                                  variant="outline"
                                                  className="h-6 text-[10px] bg-white text-muted-foreground hover:text-foreground border-border/50"
                                                  onClick={async () => {
                                                    try {
                                                      await setProjectSpotStatus({ data: { projectKey: p.id, spotStatus: "pending" } });
                                                      toast.success(t("flanges.projects.spot.delegateCancelled"));
                                                      navigate({ to: ".", replace: true });
                                                    } catch (e: any) {
                                                      toast.error((lang === "es" ? "Error al cancelar: " : "Error cancelling: ") + e.message);
                                                    }
                                                  }}
                                                >
                                                  {t("flanges.projects.spot.undelegateBtn")}
                                                </Button>
                                              </div>
                                            </div>
                                          )}
                                          {localVolumeShortfall && (
                                            <div className="text-[10.5px] text-orange-700 bg-orange-50 border border-orange-200 p-1.5 rounded flex items-center gap-1">
                                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                              <span>{t("flanges.projects.shortfallVolume")} <strong>{fmt(Math.round(localShortfallTonnage * 1000))} kg</strong>.</span>
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    {/* 4. Contratos Asignados — Manual Assignment */}
                                    {(() => {
                                      const pAssignments = assignments.filter((a: any) => a.projectKey === p.id);
                                      const form = assignForm[p.id] || { towerModel: "", towerManufacturer: "", towerManufacturerCountry: "", contractId: "", numTowers: 1, open: false, saving: false };

                                      // Compute assigned towers per model
                                      const assignedByModel: Record<string, number> = {};
                                      for (const a of pAssignments) {
                                        assignedByModel[a.towerModel] = (assignedByModel[a.towerModel] || 0) + (a.numTowersAssigned || 0);
                                      }

                                      // Tower list for the project
                                      const towerList = (p.towers && p.towers.length > 0 ? p.towers : [{ model: p.towerType, count: p.numTowers }]) as { model: string; count: number }[];

                                      // Total towers in project
                                      const totalTowers = towerList.reduce((s: number, t: any) => s + (t.count || 0), 0);
                                      const totalAssigned = pAssignments.reduce((s: number, a: any) => s + (a.numTowersAssigned || 0), 0);
                                      const allAssigned = totalAssigned >= totalTowers;

                                      // Remaining for selected tower model in the form
                                      const selectedTowerTotal = towerList.find((t: any) => t.model === form.towerModel)?.count || 0;
                                      const selectedTowerAssigned = assignedByModel[form.towerModel] || 0;
                                      const selectedTowerRemaining = Math.max(0, selectedTowerTotal - selectedTowerAssigned);

                                      const openForm = () => {
                                        // Find first tower model that still has remaining capacity
                                        const firstAvailableTower = towerList.find((t: any) => (assignedByModel[t.model] || 0) < t.count);
                                        if (!firstAvailableTower) return;
                                        const remaining = firstAvailableTower.count - (assignedByModel[firstAvailableTower.model] || 0);
                                        setAssignForm(prev => ({
                                          ...prev,
                                          [p.id]: {
                                            towerModel: firstAvailableTower.model,
                                            towerManufacturer: p.supplier1Name?.split("-")[0] || "",
                                            towerManufacturerCountry: p.towerManufacturerCountry || "",
                                            contractId: allContracts.find((c: any) => c.status === "active")?.id || "",
                                            numTowers: remaining,
                                            open: true,
                                            saving: false,
                                          }
                                        }));
                                      };

                                      const closeForm = () => setAssignForm(prev => ({ ...prev, [p.id]: { ...form, open: false } }));

                                      const handleSave = async () => {
                                        if (!form.contractId || !form.towerModel) return;
                                        setAssignForm(prev => ({ ...prev, [p.id]: { ...form, saving: true } }));
                                        try {
                                          const selectedContract = allContracts.find((c: any) => c.id === form.contractId);
                                          const result = await saveProjectAssignment({
                                            data: {
                                              projectKey: p.id,
                                              towerModel: form.towerModel,
                                              towerManufacturer: form.towerManufacturer,
                                              towerManufacturerCountry: form.towerManufacturerCountry,
                                              projectCountry: p.country || p.projectInstallationCountry || "",
                                              contractId: form.contractId,
                                              numTowersAssigned: form.numTowers,
                                              supplierCountry: selectedContract?.supplierCountry || "",
                                            }
                                          });
                                          const newAssignment = {
                                            id: result.id,
                                            projectKey: p.id,
                                            towerModel: form.towerModel,
                                            towerManufacturer: form.towerManufacturer,
                                            towerManufacturerCountry: form.towerManufacturerCountry,
                                            contractId: form.contractId,
                                            numTowersAssigned: form.numTowers,
                                            cbamApplies: result.cbamApplies,
                                            cbamCost: null,
                                          };
                                          setAssignments(prev => [...prev.filter((a: any) => a.id !== result.id), newAssignment]);
                                          toast.success(t("flanges.projects.assignments.saved"));
                                          closeForm();
                                        } catch (err: any) {
                                          console.error("Error saving assignment:", err);
                                          toast.error((lang === "es" ? "Error al guardar: " : "Error saving: ") + (err?.message || (lang === "es" ? "Error desconocido" : "Unknown error")));
                                          setAssignForm(prev => ({ ...prev, [p.id]: { ...form, saving: false } }));
                                        }
                                      };

                                      const handleDelete = async (id: string) => {
                                        try {
                                          await deleteProjectAssignment({ data: { id } });
                                          setAssignments(prev => prev.filter((a: any) => a.id !== id));
                                          toast.success(t("flanges.projects.assignments.deleted"));
                                        } catch (err: any) {
                                          console.error("Error deleting assignment:", err);
                                          toast.error((lang === "es" ? "Error al eliminar: " : "Error deleting: ") + (err?.message || (lang === "es" ? "Error desconocido" : "Unknown error")));
                                        }
                                      };

                                      const handleCbamCostSave = async (id: string) => {
                                        try {
                                          const val = cbamEditing[id];
                                          const cost = val === "" ? null : parseFloat(val);
                                          await updateCbamCost({ data: { id, cbamCost: isNaN(cost as number) ? null : cost } });
                                          setAssignments(prev => prev.map((a: any) => a.id === id ? { ...a, cbamCost: cost } : a));
                                          setCbamEditing(prev => { const n = { ...prev }; delete n[id]; return n; });
                                          toast.success(t("flanges.projects.cbamSaved"));
                                        } catch (err: any) {
                                          console.error("Error saving CBAM cost:", err);
                                          toast.error((lang === "es" ? "Error al guardar coste CBAM: " : "Error saving CBAM cost: ") + (err?.message || (lang === "es" ? "Error desconocido" : "Unknown error")));
                                        }
                                      };

                                      return (
                                        <div className="space-y-2 bg-card/60 p-3 rounded-lg border border-border/60 flex flex-col gap-2">
                                          {/* Header */}
                                          <div className="flex items-center justify-between">
                                            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1">
                                              <Scale className="h-3.5 w-3.5 text-primary" />
                                              {t("flanges.projects.assignedContracts")}
                                            </span>
                                            {!form.open && (
                                              allAssigned ? (
                                                <span className="text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-700 px-2 py-0.5 rounded-full">
                                                  {t("flanges.projects.complete")}
                                                </span>
                                              ) : (
                                                <button
                                                  onClick={openForm}
                                                  className="text-[10px] font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-0.5 rounded-full transition-colors flex items-center gap-1"
                                                >
                                                  <Check className="h-3 w-3" /> {t("flanges.projects.assignments.add")}
                                                </button>
                                              )
                                            )}
                                          </div>

                                          {/* Capacity summary per tower model */}
                                          {towerList.length > 0 && (
                                            <div className="space-y-0.5">
                                              {towerList.map((t: any) => {
                                                const assigned = assignedByModel[t.model] || 0;
                                                const pct = Math.min(100, Math.round((assigned / t.count) * 100));
                                                const isComplete = assigned >= t.count;
                                                return (
                                                  <div key={t.model}>
                                                    <div className="flex justify-between text-[9.5px] text-muted-foreground mb-0.5">
                                                      <span className="truncate max-w-[120px] font-mono">{t.model}</span>
                                                      <span className={isComplete ? "text-emerald-600 dark:text-emerald-400 font-bold" : "font-semibold"}>
                                                        {assigned}/{t.count}
                                                      </span>
                                                    </div>
                                                    <div className="w-full h-1 bg-muted/40 rounded-full overflow-hidden">
                                                      <div
                                                        className={`h-full rounded-full transition-all ${isComplete ? 'bg-emerald-500' : 'bg-primary'}`}
                                                        style={{ width: `${pct}%` }}
                                                      />
                                                    </div>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}

                                          {/* Inline assignment form */}
                                          {form.open && (
                                            <div className="bg-muted/30 border border-border/60 rounded-lg p-2.5 space-y-2">
                                              {/* Tower model selector — only shows models with remaining capacity */}
                                              <div>
                                                <label className="text-[10px] uppercase text-muted-foreground font-semibold mb-1 block">{t("flanges.projects.table.towers")}</label>
                                                <Select
                                                  value={form.towerModel}
                                                  onValueChange={(val) => {
                                                    const tower = towerList.find((t: any) => t.model === val);
                                                    const towerAssigned = assignedByModel[val] || 0;
                                                    const remaining = tower ? Math.max(0, tower.count - towerAssigned) : 1;
                                                    setAssignForm(prev => ({
                                                      ...prev,
                                                      [p.id]: {
                                                        ...form,
                                                        towerModel: val,
                                                        numTowers: remaining,
                                                      }
                                                    }));
                                                  }}
                                                >
                                                  <SelectTrigger className="h-7 text-[11px]">
                                                    <SelectValue placeholder={t("flanges.projects.selectTower")} />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {towerList.map((towerItem: any) => {
                                                      const tAssigned = assignedByModel[towerItem.model] || 0;
                                                      const tRemaining = towerItem.count - tAssigned;
                                                      return (
                                                        <SelectItem key={towerItem.model} value={towerItem.model} className="text-[11px]" disabled={tRemaining <= 0}>
                                                          {towerItem.model} — {tAssigned}/{towerItem.count} {t("flanges.projects.assigned")}{tRemaining <= 0 ? " ✓" : ` (${tRemaining} ${t("flanges.projects.avail")})`}
                                                        </SelectItem>
                                                      );
                                                    })}
                                                  </SelectContent>
                                                </Select>
                                              </div>

                                              {/* Contract selector */}
                                              <div>
                                                <label className="text-[10px] uppercase text-muted-foreground font-semibold mb-1 block">{t("flanges.projects.table.contracts")}</label>
                                                <Select
                                                  value={form.contractId}
                                                  onValueChange={(val) => setAssignForm(prev => ({ ...prev, [p.id]: { ...form, contractId: val } }))}
                                                >
                                                  <SelectTrigger className="h-7 text-[11px]">
                                                    <SelectValue placeholder={t("flanges.projects.selectContract")} />
                                                  </SelectTrigger>
                                                  <SelectContent>
                                                    {allContracts.filter((c: any) => c.status === "active").map((c: any) => (
                                                      <SelectItem key={c.id} value={c.id} className="text-[11px]">
                                                        {c.supplierName} ({c.supplierCountry}) — {c.contractName}
                                                      </SelectItem>
                                                    ))}
                                                  </SelectContent>
                                                </Select>
                                              </div>

                                              {/* Number of towers — capped to remaining */}
                                              <div>
                                                <label className="text-[10px] uppercase text-muted-foreground font-semibold mb-1 flex items-center justify-between">
                                                  <span>{t("flanges.projects.towersToAssign")}</span>
                                                  {form.towerModel && (
                                                    <span className="text-primary font-bold">{selectedTowerRemaining} {t("flanges.projects.avail")}</span>
                                                  )}
                                                </label>
                                                <input
                                                  type="number"
                                                  min={1}
                                                  max={selectedTowerRemaining}
                                                  value={form.numTowers}
                                                  onChange={(e) => {
                                                    const val = parseInt(e.target.value) || 1;
                                                    setAssignForm(prev => ({ ...prev, [p.id]: { ...form, numTowers: Math.min(val, selectedTowerRemaining) } }));
                                                  }}
                                                  className="w-full h-7 px-2 text-[11px] rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                                                />
                                              </div>

                                              {/* Actions */}
                                              <div className="flex gap-1.5 pt-1">
                                                <Button size="sm" className="h-6 text-[10px] px-3 flex-1" onClick={handleSave} disabled={form.saving || !form.contractId || !form.towerModel}>
                                                  {form.saving ? t("flanges.projects.saving") : t("flanges.projects.confirm")}
                                                </Button>
                                                <Button size="sm" variant="ghost" className="h-6 text-[10px] px-2" onClick={closeForm}>
                                                  <X className="h-3 w-3" />
                                                </Button>
                                              </div>
                                            </div>
                                          )}

                                          {/* Saved assignments list */}
                                          {pAssignments.length > 0 ? (
                                            <div className="space-y-1.5">
                                              {pAssignments.map((a: any) => {
                                                const c = allContracts.find((ct: any) => ct.id === a.contractId);
                                                const isEditingCbam = a.id in cbamEditing;
                                                return (
                                                  <div key={a.id} className="bg-background border border-border/60 rounded-lg p-2 space-y-1.5">
                                                    <div className="flex items-start justify-between gap-1">
                                                      <div className="flex-1 min-w-0">
                                                        <div className="text-[10.5px] font-mono font-semibold text-foreground truncate">{a.towerModel}</div>
                                                        <div className="text-[10px] text-muted-foreground truncate">{c?.supplierName || a.contractId} · {a.numTowersAssigned}x {t("flanges.projects.towers")}</div>
                                                      </div>
                                                      <div className="flex items-center gap-1 shrink-0">
                                                        {a.cbamApplies && (
                                                          <span className="text-[9px] font-bold bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-300 dark:border-orange-700 px-1.5 py-0.5 rounded-full">
                                                            ⚠ CBAM
                                                          </span>
                                                        )}
                                                        <button onClick={() => handleDelete(a.id)} className="text-muted-foreground hover:text-destructive transition-colors">
                                                          <X className="h-3.5 w-3.5" />
                                                        </button>
                                                      </div>
                                                    </div>
                                                    {/* CBAM cost field — only shown when CBAM applies */}
                                                    {a.cbamApplies && (
                                                      <div className="flex items-center gap-1.5 pt-1 border-t border-border/40">
                                                        <span className="text-[9.5px] text-muted-foreground whitespace-nowrap">{t("flanges.projects.cbamCost")} (€):</span>
                                                        <input
                                                          type="number"
                                                          min={0}
                                                          placeholder="0.00"
                                                          value={isEditingCbam ? cbamEditing[a.id] : (a.cbamCost ?? "")}
                                                          onChange={(e) => setCbamEditing(prev => ({ ...prev, [a.id]: e.target.value }))}
                                                          onBlur={() => isEditingCbam && handleCbamCostSave(a.id)}
                                                          onFocus={() => setCbamEditing(prev => ({ ...prev, [a.id]: a.cbamCost?.toString() ?? "" }))}
                                                          className="flex-1 h-5 px-1.5 text-[10px] rounded border border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-900/20 focus:outline-none focus:ring-1 focus:ring-orange-400"
                                                        />
                                                        {isEditingCbam && (
                                                          <button onClick={() => handleCbamCostSave(a.id)} className="text-[9px] font-semibold text-orange-700 dark:text-orange-400 hover:underline">
                                                            {t("flanges.projects.save")}
                                                          </button>
                                                        )}
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          ) : (
                                            !form.open && (
                                              <p className="text-muted-foreground italic text-[11px]">
                                                {t("flanges.projects.noAssignments")}
                                              </p>
                                            )
                                          )}
                                        </div>
                                      );
                                    })()}

                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}

                    {filtered.length === 0 && (
                      <tr>
                        <td colSpan={10} className="px-6 py-14 text-center text-muted-foreground bg-muted/5">
                          <FolderKanban className="h-9 w-9 mx-auto mb-3 opacity-25 text-muted-foreground" />
                          <p className="text-[14px] font-medium text-foreground">
                            {t("flanges.projects.empty.title")}
                          </p>
                          <p className="text-[12px] text-muted-foreground mt-1">
                            {t("flanges.projects.empty.hint")}
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* 5. BOTTOM PAGINATION & SUMMARY BAR */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-muted/10 border-t border-border/60 text-[12.5px] text-muted-foreground">
                <div className="flex items-center gap-2">
                  <span>{lang === "es" ? "Mostrando" : "Showing"}</span>
                  <span className="font-semibold text-foreground">{fromItem} - {toItem}</span>
                  <span>{lang === "es" ? "de" : "of"}</span>
                  <span className="font-semibold text-foreground">{totalItems}</span>
                  <span>{lang === "es" ? "proyectos" : "projects"}</span>
                </div>

                <div className="flex items-center gap-4">
                  {/* Rows Per Page Selector */}
                  <div className="flex items-center gap-1.5">
                    <span>{lang === "es" ? "Filas:" : "Rows:"}</span>
                    <select
                      value={pageSize}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPageSize(val === "all" ? "all" : Number(val));
                      }}
                      className="h-7 text-[12px] rounded-md border border-input bg-background px-2 py-0 text-foreground shadow-2xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                      <option value="all">{lang === "es" ? "Todas" : "All"}</option>
                    </select>
                  </div>

                  {/* Page Navigation Controls */}
                  {pageSize !== "all" && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={effectivePage <= 1}
                        onClick={() => setCurrentPage(1)}
                        title={t("flanges.projects.pagination.first")}
                      >
                        <ChevronsLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={effectivePage <= 1}
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        title={lang === "es" ? "Página anterior" : "Previous page"}
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </Button>
                      <span className="text-[12px] px-2 font-medium">
                        {lang === "es" ? "Página" : "Page"} <strong className="text-foreground">{effectivePage}</strong> {lang === "es" ? "de" : "of"} <strong className="text-foreground">{totalPages}</strong>
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={effectivePage >= totalPages}
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        title={lang === "es" ? "Página siguiente" : "Next page"}
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        disabled={effectivePage >= totalPages}
                        onClick={() => setCurrentPage(totalPages)}
                        title={t("flanges.projects.pagination.last")}
                      >
                        <ChevronsRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </Card>

          </div>
        </TabsContent>

        {/* Master Schedule Tab (Preserved) */}
        <TabsContent value="schedule" className="mt-0">
          <Card className="p-0 border-0 shadow-[var(--shadow-card)] rounded-2xl bg-white overflow-hidden">
            <div className="px-6 py-5 border-b border-muted/30">
              <h3 className="text-[16px] font-semibold flex items-center gap-2">
                <CalendarDays className="h-4.5 w-4.5 text-primary" /> {t("projects.schedule.title" as never) || "Master Schedule Matrix"}
              </h3>
              <p className="text-[13px] text-muted-foreground mt-1">{t("projects.schedule.subtitle" as never) || "Monthly distribution of flanges tonnage by tower manufacturer"}</p>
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
                      <th rowSpan={2} className="px-6 py-4 font-bold border-r border-muted/30 align-middle sticky left-0 bg-muted/10 z-30">{lang === "es" ? "Fabricante de Torre" : "Tower Manufacturer"}</th>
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
  const { lang, t } = useI18n();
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
    toast.error(lang === "es" ? "Para guardar un proyecto, necesitamos crear la API POST a la base de datos." : "To save a project, a POST API to the database is required.");
    setOpen(false);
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
        <Button className="bg-primary text-primary-foreground gap-2 h-9 px-3.5 shadow-sm font-medium text-[12.5px] cursor-pointer">
          <Factory className="h-4 w-4" /> {t("topbar.new" as never) || (lang === "es" ? "Nuevo Proyecto" : "New Project")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[700px]">
        <DialogHeader className="mb-4">
          <DialogTitle className="text-xl">{lang === "es" ? "Crear Nuevo Proyecto" : "Create New Project"}</DialogTitle>
          <DialogDescription className="text-muted-foreground mt-1.5">
            {lang === "es" ? "Ingresa los datos del proyecto y selecciona el Fabricante de Torre que requerirá las bridas." : "Enter project details and select the Tower Manufacturer that will require flanges."}
          </DialogDescription>
        </DialogHeader>
        
        <div className="grid gap-6 py-2">
          {/* PROJECT DETAILS */}
          <div className="space-y-4">
            <h4 className="text-[13.5px] font-semibold flex items-center gap-2 text-foreground border-b pb-2">
              <FolderKanban className="h-4 w-4 text-primary" /> {lang === "es" ? "Datos del Proyecto (Destino)" : "Project Details (Destination)"}
            </h4>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{lang === "es" ? "Nombre del Proyecto" : "Project Name"}</Label>
                <Input value={name} onChange={e => setName(e.target.value)} placeholder={t("flanges.projects.form.namePlaceholder")} />
              </div>
              <div className="space-y-2">
                <Label>{lang === "es" ? "Cliente" : "Customer"}</Label>
                <Input value={customer} onChange={e => setCustomer(e.target.value)} placeholder="Ej. Iberdrola" />
              </div>
              <div className="space-y-2">
                <Label>{t("flanges.projects.form.region")}</Label>
                <Select value={projectRegion} onValueChange={setProjectRegion}>
                  <SelectTrigger><SelectValue placeholder={t("flanges.projects.form.regionPlaceholder")} /></SelectTrigger>
                  <SelectContent>
                    {Object.keys(REGIONS).map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("flanges.projects.form.country")}</Label>
                <Select value={projectCountry} onValueChange={setProjectCountry}>
                  <SelectTrigger><SelectValue placeholder={t("flanges.projects.form.countryPlaceholder")} /></SelectTrigger>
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
              <Factory className="h-4 w-4 text-primary" /> {lang === "es" ? "Suministro de Torre (Origen)" : "Tower Supply (Origin)"}
            </h4>
            <div className="bg-muted/10 p-4 rounded-xl border border-muted/20 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("flanges.projects.form.manufacturerRegion")}</Label>
                  <Select value={manufRegion} onValueChange={setManufRegion}>
                    <SelectTrigger><SelectValue placeholder={t("flanges.projects.form.regionSearchPlaceholder")} /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Global">Global</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("flanges.projects.form.manufacturerCountry")}</Label>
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
                <Label>{t("flanges.projects.form.specificManufacturer")}</Label>
                <Select value={manufacturerId} onValueChange={setManufacturerId} disabled={!manufCountry}>
                  <SelectTrigger className="bg-white border-primary/20 focus:ring-primary/30 h-11"><SelectValue placeholder={lang === "es" ? "Seleccionar Fabricante" : "Select Manufacturer"} /></SelectTrigger>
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
                    <Check className="h-3.5 w-3.5 text-success" /> {lang === "es" ? "Este fabricante determinará a qué contratos se podrán asignar las bridas del proyecto." : "This manufacturer will determine which contracts the project flanges can be assigned to."}
                  </p>
                )}
              </div>
            </div>
          </div>

        </div>

        <DialogFooter className="mt-6 border-t pt-4">
          <Button variant="outline" onClick={() => setOpen(false)}>{lang === "es" ? "Cancelar" : "Cancel"}</Button>
          <Button onClick={handleSave} disabled={!name || !customer || !manufacturerId}>{lang === "es" ? "Crear Proyecto" : "Create Project"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
