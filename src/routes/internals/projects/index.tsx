import { useState, useMemo, useRef } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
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
  Package,
  X
} from "lucide-react";
import { 
  getInternalsDemandProjects, 
  saveProjectAssignment, 
  removeProjectAssignment, 
  validateProjectAssignments 
} from "@/functions/internals-contracts";
import { getTowersCatalog } from "@/functions/internals-catalog";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const Route = createFileRoute("/internals/projects/")({
  loader: async () => {
    const [demandData, towersCatalog] = await Promise.all([
      getInternalsDemandProjects(),
      getTowersCatalog()
    ]);
    return { 
      projects: demandData.projects, 
      contracts: demandData.contracts || [], 
      towersCatalog,
      autoAllocationEnabled: demandData.autoAllocationEnabled || false
    };
  },
  component: InternalsProjectsDashboard,
});

type SortField = "name" | "country" | "towerQty" | "internalsReq" | "status";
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

  // Regla de las 32 semanas: un proyecto nunca puede tener más de 32 semanas pendiente
  const isBreached = isPending && isPast && diffWeeks > 32;

  return {
    diffWeeks,
    absWeeks,
    isPast,
    isBreached,
  };
}

function getProjectComponents(project: any, towersCatalog: any[]) {
  const towersToProcess = project.towers && project.towers.length > 0 
    ? project.towers 
    : [{ model: project.towerType || "Generic", count: Number(project.numTowers) || 1 }];

  const aggregatedComponents = new Map<string, { name: string; category?: string; qtyPerTower: number; totalQty: number; unit?: string; destination?: string }>();

  towersToProcess.forEach((tw: any) => {
    const rawModel = (tw.model || "").trim().toUpperCase();
    
    // 1. Exact or substring match
    let towerMatch = towersCatalog.find((t: any) => {
      const catModel = (t.model || "").trim().toUpperCase();
      return rawModel && catModel && (rawModel.includes(catModel) || catModel.includes(rawModel));
    });

    // 2. Token match (e.g. TCS164-00, TS105-04, TS125-01, TS78, etc.)
    if (!towerMatch && rawModel) {
      const matchKey = rawModel.match(/T[C]?S\d+[-]?\d*/i);
      if (matchKey) {
        const token = matchKey[0].toUpperCase();
        towerMatch = towersCatalog.find((t: any) => (t.model || "").toUpperCase().includes(token));
      }
    }
    
    if (towerMatch && towerMatch.components) {
      towerMatch.components.forEach((c: any) => {
        const isAnchorCage = c.name?.toUpperCase() === "ANCHOR CAGE";
        const existing = aggregatedComponents.get(c.name);
        const addedTotal = (Number(c.qty) || 1) * (Number(tw.count) || 1);
        if (existing) {
          existing.totalQty += addedTotal;
        } else {
          aggregatedComponents.set(c.name, {
            name: c.name,
            category: c.category,
            qtyPerTower: Number(c.qty) || 1,
            totalQty: addedTotal,
            unit: c.unit || "ud",
            destination: isAnchorCage ? "Wind Farm" : (c.destination || "Factory")
          });
        }
      });
    }
  });

  const totalWtg = towersToProcess.reduce((sum: number, t: any) => sum + (Number(t.count) || 1), 0);
  if (!aggregatedComponents.has("ANCHOR CAGE")) {
    aggregatedComponents.set("ANCHOR CAGE", {
      name: "ANCHOR CAGE",
      category: "Foundation",
      qtyPerTower: 1,
      totalQty: totalWtg,
      unit: "set",
      destination: "Direct to Site"
    });
  }

  return Array.from(aggregatedComponents.values());
}

function normalizeToken(str: string): string {
  return (str || "").toLowerCase().replace(/[^a-z0-9]/g, " ").trim();
}

function tokensOverlap(tokA: string, tokB: string): boolean {
  const normA = normalizeToken(tokA);
  const normB = normalizeToken(tokB);
  if (!normA || !normB) return false;
  if (normA.includes(normB) || normB.includes(normA)) return true;
  
  const wordsA = normA.split(" ").filter(w => w.length >= 3);
  const wordsB = normB.split(" ").filter(w => w.length >= 3);
  return wordsA.some(wa => wordsB.some(wb => wa === wb || (wa.length > 4 && wb.length > 4 && (wa.includes(wb) || wb.includes(wa)))));
}

function getContractCompatibility(contract: any, project: any, projectComponents: any[]) {
  if (!contract) return null;
  
  // 1. Scope check (internal components match)
  const contractPrices = contract.currencies || [];
  const contractItemTokens: string[] = contractPrices.flatMap((cp: any) => [
    cp.componentName?.toLowerCase()?.trim(),
    cp.componentCategory?.toLowerCase()?.trim()
  ]).filter(Boolean);

  let scopeMatches: string[] = [];
  let isScopeMatch = true;

  if (contractItemTokens.length > 0) {
    scopeMatches = projectComponents
      .map((c: any) => c.name)
      .filter((name: string) => {
        return contractItemTokens.some((tok: string) => tokensOverlap(name, tok));
      });
    isScopeMatch = scopeMatches.length > 0;
  }

  // 2. Factory / Tower Manufacturer check
  const projFactories: string[] = [project.supplier1Name, project.supplier2Name]
    .filter((f: any) => f && f !== "-" && f !== "Unassigned" && f !== "Sin asignar");

  const contractManufacturers: string[] = (contract.allowedManufacturers || []).map((m: any) => (m.manufacturerId || "").toLowerCase().trim());

  let isFactoryMatch = true;
  let matchingFactories: string[] = [];
  if (projFactories.length > 0 && contractManufacturers.length > 0) {
    matchingFactories = projFactories.filter((pf: string) => 
      contractManufacturers.some((cm: string) => tokensOverlap(pf, cm))
    );
    isFactoryMatch = matchingFactories.length > 0;
  }

  return {
    isScopeMatch,
    scopeMatches,
    contractItemTokens,
    isFactoryMatch,
    projFactories,
    matchingFactories,
    allowedManufacturers: contract.allowedManufacturers || []
  };
}

function InternalsProjectsDashboard() {
  const { projects: initialProjects, contracts, towersCatalog, autoAllocationEnabled } = Route.useLoaderData();
  const { t, lang } = useI18n();

  const [projects, setProjects] = useState(initialProjects);
  const [selectedContractByProject, setSelectedContractByProject] = useState<Record<string, string>>({});
  const [selectedModelByProject, setSelectedModelByProject] = useState<Record<string, string>>({});
  const [assignmentQtyByProject, setAssignmentQtyByProject] = useState<Record<string, number>>({});

  const assignContractToProject = async (projectId: string, contractId: string, model: string | undefined, setsToAssign: number) => {
    const selectedContract = contracts.find((c: any) => c.id === contractId);
    if (!selectedContract) return;

    // Optimistic UI update
    setProjects((prev: any[]) => prev.map((p: any) => {
      if (p.id !== projectId) return p;
      const existing = (p.contractAssignments || []).find((a: any) => 
        a.contractId === contractId && (a.towerModel || "") === (model || "")
      );
      let newAssignments;
      if (existing) {
        newAssignments = p.contractAssignments.map((a: any) => 
          (a.contractId === contractId && (a.towerModel || "") === (model || ""))
            ? { ...a, setsAssigned: a.setsAssigned + setsToAssign, status: "validated", source: "manual" } 
            : a
        );
      } else {
        newAssignments = [
          ...(p.contractAssignments || []),
          { 
            contractId, 
            contractName: selectedContract.contractName || selectedContract.id, 
            towerModel: model || undefined,
            setsAssigned: setsToAssign,
            status: "validated",
            source: "manual"
          }
        ];
      }
      return {
        ...p,
        contractAssignments: newAssignments
      };
    }));

    // Persist to database
    try {
      await saveProjectAssignment({
        data: {
          projectId,
          contractId,
          towerModel: model || undefined,
          setsAssigned: setsToAssign,
          source: "manual",
          status: "validated"
        }
      });
      toast.success(lang === "es" ? "Asignación manual guardada" : "Manual assignment saved");
    } catch (err) {
      console.error("Error saving project assignment:", err);
      toast.error(lang === "es" ? "Error al guardar asignación" : "Error saving assignment");
    }
  };

  const removeContractAssignment = async (projectId: string, contractId: string, model?: string) => {
    // Optimistic UI update
    setProjects((prev: any[]) => prev.map((p: any) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        contractAssignments: (p.contractAssignments || []).filter((a: any) => 
          !(a.contractId === contractId && (a.towerModel || "") === (model || ""))
        )
      };
    }));

    // Persist deletion
    try {
      await removeProjectAssignment({
        data: { projectId, contractId, towerModel: model }
      });
      toast.info(lang === "es" ? "Asignación eliminada" : "Assignment removed");
    } catch (err) {
      console.error("Error removing assignment:", err);
    }
  };

  const validateAssignment = async (projectId: string, contractId: string, model?: string) => {
    // Optimistic UI update
    setProjects((prev: any[]) => prev.map((p: any) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        contractAssignments: (p.contractAssignments || []).map((a: any) => {
          if (a.contractId === contractId && (a.towerModel || "") === (model || "")) {
            return { ...a, status: "validated" };
          }
          return a;
        })
      };
    }));

    try {
      await validateProjectAssignments({
        data: { projectId, contractId, towerModel: model }
      });
      toast.success(lang === "es" ? "Propuesta validada correctamente" : "Proposal validated successfully");
    } catch (err) {
      console.error("Error validating assignment:", err);
      toast.error(lang === "es" ? "Error al validar la propuesta" : "Error validating proposal");
    }
  };

  const validateAllAssignments = async (projectId: string) => {
    // Optimistic UI update
    setProjects((prev: any[]) => prev.map((p: any) => {
      if (p.id !== projectId) return p;
      return {
        ...p,
        contractAssignments: (p.contractAssignments || []).map((a: any) => ({
          ...a,
          status: "validated"
        }))
      };
    }));

    try {
      await validateProjectAssignments({
        data: { projectId }
      });
      toast.success(lang === "es" ? "Todas las propuestas han sido validadas" : "All proposals validated successfully");
    } catch (err) {
      console.error("Error validating all assignments:", err);
      toast.error(lang === "es" ? "Error al validar propuestas" : "Error validating proposals");
    }
  };

  const [q, setQ] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Sorting state
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  // Expandable row state
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | "all">(25);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Quick horizontal scroll handlers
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

  // Toggle sort field or direction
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
      if (p.country && p.country !== "Unknown") set.add(p.country);
    });
    return Array.from(set).sort();
  }, [projects]);

  // Executive KPI summary calculations
  const kpis = useMemo(() => {
    let totalWtgs = 0;
    let totalInternalsReq = 0;
    let totalAssignedSets = 0;

    projects.forEach((p: any) => {
      const wtg = (p.towers && p.towers.length > 0)
        ? p.towers.reduce((sum: number, t: any) => sum + (Number(t.count) || 0), 0)
        : (Number(p.numTowers) || Number(p.wtgTotal) || 1);
      totalWtgs += wtg;

      const req = Number(p.internalsRequiredSets) || wtg;
      totalInternalsReq += req;

      const assigned = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.setsAssigned) || 0), 0);
      totalAssignedSets += assigned;
    });

    const coveragePct = totalInternalsReq > 0 ? Math.round((totalAssignedSets / totalInternalsReq) * 100) : 0;

    return {
      totalProjects: projects.length,
      totalWtgs,
      totalInternalsReq,
      totalAssignedSets,
      coveragePct
    };
  }, [projects]);

  // Filtered & sorted dataset
  const filtered = useMemo(() => {
    let result = [...projects];
    
    if (assignmentFilter === "assigned") {
      result = result.filter((p: any) => p.contractAssignments && p.contractAssignments.length > 0);
    } else if (assignmentFilter === "unassigned") {
      result = result.filter((p: any) => !p.contractAssignments || p.contractAssignments.length === 0);
    }

    if (countryFilter !== "all") {
      result = result.filter((p: any) => p.country === countryFilter);
    }

    if (statusFilter !== "all") {
      result = result.filter((p: any) => {
        const normStatus = (p.status || "").toLowerCase().replace(/[-\s]+/g, '_');
        return normStatus === statusFilter;
      });
    }

    if (q) {
      const lowerQ = q.toLowerCase();
      result = result.filter((p: any) => 
        p.name?.toLowerCase().includes(lowerQ) ||
        p.projectName?.toLowerCase().includes(lowerQ) ||
        p.id?.toLowerCase().includes(lowerQ) ||
        p.projectKey?.toLowerCase().includes(lowerQ) ||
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
          valA = (a.country || "").toLowerCase();
          valB = (b.country || "").toLowerCase();
          break;
        case "towerQty": {
          const countA = (a.towers && a.towers.length > 0)
            ? a.towers.reduce((sum: number, t: any) => sum + (Number(t.count) || 0), 0)
            : (Number(a.numTowers) || 1);
          const countB = (b.towers && b.towers.length > 0)
            ? b.towers.reduce((sum: number, t: any) => sum + (Number(t.count) || 0), 0)
            : (Number(b.numTowers) || 1);
          valA = countA;
          valB = countB;
          break;
        }
        case "internalsReq":
          valA = Number(a.internalsRequiredSets) || 0;
          valB = Number(b.internalsRequiredSets) || 0;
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

  // CSV Export Handler
  const handleExportCSV = () => {
    const headers = [
      "Project Name",
      "Project Key",
      "Destination Country",
      "Destination Region",
      "Tower Models",
      "Total Towers",
      "Supplier 1",
      "Qty 1",
      "Supplier 2",
      "Qty 2",
      "Internals Required Sets",
      "Assigned Contracts",
      "Assigned Sets",
      "Coverage %",
      "Status"
    ];

    const rows = filtered.map((p: any) => {
      const towerModels = (p.towers && p.towers.length > 0)
        ? p.towers.map((t: any) => `${t.count}x ${t.model}`).join(" | ")
        : `${p.numTowers || 1}x ${p.towerType || "Generic"}`;

      const totalTowers = (p.towers && p.towers.length > 0)
        ? p.towers.reduce((sum: number, t: any) => sum + (Number(t.count) || 0), 0)
        : (Number(p.numTowers) || 1);

      const contracts = (p.contractAssignments && p.contractAssignments.length > 0)
        ? p.contractAssignments.map((a: any) => `${a.contractName || a.contractId} (${a.setsAssigned} sets)`).join(" | ")
        : "No contract";

      const assignedSets = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.setsAssigned) || 0), 0);
      const reqSets = Number(p.internalsRequiredSets) || totalTowers;
      const coverage = reqSets > 0 ? Math.round((assignedSets / reqSets) * 100) : 0;

      return [
        `"${(p.name || p.projectName || "").replace(/"/g, '""')}"`,
        `"${p.projectKey || p.id || ""}"`,
        `"${p.country || ""}"`,
        `"${p.region || ""}"`,
        `"${towerModels}"`,
        totalTowers,
        `"${p.supplier1Name || "-"}"`,
        p.supplier1Count || 0,
        `"${p.supplier2Name || "-"}"`,
        p.supplier2Count || 0,
        reqSets,
        `"${contracts}"`,
        assignedSets,
        `${coverage}%`,
        `"${p.status || "Pending"}"`
      ];
    });

    const csvContent = "\uFEFF" + [headers.join(";"), ...rows.map(r => r.join(";"))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `internals_projects_demand_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 text-muted-foreground/50 ml-1 inline shrink-0" />;
    }
    return sortDirection === "asc" ? (
      <ArrowUp className="h-3 w-3 text-primary ml-1 inline shrink-0 font-bold" />
    ) : (
      <ArrowDown className="h-3 w-3 text-primary ml-1 inline shrink-0 font-bold" />
    );
  };

  return (
    <PageShell 
      title={t("internals.projects.demand.title")} 
      subtitle={t("internals.projects.demand.sub")}
    >
      <div className="flex flex-col gap-4">

        {/* 1. EXECUTIVE KPI SUMMARY RIBBON */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Total Projects */}
          <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalProjects")}</p>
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
                <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalWtgs")}</p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalWtgs.toLocaleString()}</span>
                  <span className="text-[11.5px] text-muted-foreground">towers</span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                <Wind className="h-5 w-5" />
              </div>
            </div>
          </Card>

          {/* Total Internals Sets Demand */}
          <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.totalSets")}</p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.totalInternalsReq.toLocaleString()}</span>
                  <span className="text-[11.5px] text-muted-foreground">sets</span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
                <Layers className="h-5 w-5" />
              </div>
            </div>
          </Card>

          {/* Coverage Rate */}
          <Card className="p-3.5 border border-border/80 shadow-xs bg-card/80 backdrop-blur rounded-xl">
            <div className="flex items-center justify-between">
              <div className="flex-1 mr-2">
                <p className="text-[12px] font-medium text-muted-foreground">{t("internals.projects.kpi.coverageRate")}</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold tracking-tight text-foreground">{kpis.coveragePct}%</span>
                  <span className="text-[11px] text-muted-foreground">
                    {kpis.totalAssignedSets.toLocaleString()} / {kpis.totalInternalsReq.toLocaleString()}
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

        {/* 2. TOOLBAR, ADVANCED FILTERS & EXPORT */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[300px]">
            {/* Search */}
            <div className="relative w-full sm:w-[240px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder={lang === "es" ? "Buscar proyecto, clave..." : "Search project, key..."} 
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
              <option value="all">{t("internals.projects.filter.all")}</option>
              <option value="assigned">{t("internals.projects.filter.assigned")}</option>
              <option value="unassigned">{t("internals.projects.filter.unassigned")}</option>
            </select>

            {/* Country / Region Dropdown Filter */}
            <select 
              value={countryFilter} 
              onChange={e => setCountryFilter(e.target.value)} 
              className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer max-w-[160px]"
            >
              <option value="all">{t("internals.projects.filter.allCountries")}</option>
              {uniqueCountries.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* Status Filter */}
            <select 
              value={statusFilter} 
              onChange={e => setStatusFilter(e.target.value)} 
              className="h-9 rounded-md border border-input bg-background px-3 py-1 text-[12.5px] shadow-xs focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
            >
              <option value="all">{lang === "es" ? "Todos los estados" : "All statuses"}</option>
              <option value="approved">Approved</option>
              <option value="in_progress">In Progress</option>
              <option value="cao">CAO</option>
              <option value="pre_release">Pre-Release</option>
              <option value="pre_approved">Pre-Approved</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            {/* Mode indicator badge linking to Allocation Rules */}
            <Link 
              to="/internals/rules"
              className={cn(
                "h-9 px-2.5 rounded-md border text-[12px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer",
                autoAllocationEnabled
                  ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/30 hover:bg-emerald-500/15"
                  : "bg-muted/60 text-muted-foreground border-border/80 hover:bg-muted"
              )}
              title={lang === "es" ? "Haz clic para cambiar el modo en Reglas de Asignación" : "Click to manage in Allocation Rules"}
            >
              <span className={cn("h-2 w-2 rounded-full shrink-0", autoAllocationEnabled ? "bg-emerald-500 animate-pulse" : "bg-muted-foreground/60")} />
              <span>
                {autoAllocationEnabled 
                  ? (lang === "es" ? "Modo: Automático" : "Mode: Automatic") 
                  : (lang === "es" ? "Modo: Manual" : "Mode: Manual")}
              </span>
            </Link>

            {/* Export Excel / CSV Button */}
            <Button
              variant="outline"
              size="sm"
              className="h-9 text-[12.5px] gap-1.5 font-medium border-border/80 hover:bg-muted"
              onClick={handleExportCSV}
              title={t("internals.projects.export.csv")}
            >
              <Download className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">{t("internals.projects.export.csv")}</span>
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
              <span className="font-semibold text-foreground">{filtered.length}</span> {t("internals.projects.table.projects")}
            </div>
          </div>
        </div>

        {/* 3. SCROLL-CONTAINED PROJECTS TABLE */}
        <Card className="p-0 border border-border shadow-xs rounded-xl bg-card overflow-hidden flex flex-col">
          {/* Main scrollable viewport: Horizontal scrollbar is ALWAYS visible on screen */}
          <div 
            ref={scrollContainerRef}
            className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-320px)] min-h-[380px] relative scrollbar-thin"
          >
            <table className="w-full text-[13px] border-collapse min-w-[1000px]">
              {/* Sticky Top Header with Sorting */}
              <thead className="sticky top-0 z-30 bg-muted/95 backdrop-blur shadow-xs border-b border-border/60">
                <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground select-none">
                  {/* Sticky Left Column: Project Name */}
                  <th 
                    className="sticky left-0 z-40 bg-muted/95 px-4 py-3 font-bold border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)] min-w-[210px] cursor-pointer hover:text-foreground transition-colors"
                    onClick={() => handleSort("name")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{t("internals.projects.table.project")}</span>
                      {renderSortIndicator("name")}
                    </div>
                  </th>

                  {/* Destination */}
                  <th 
                    className="px-3.5 py-3 font-semibold min-w-[130px] cursor-pointer hover:text-foreground transition-colors"
                    onClick={() => handleSort("country")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{t("internals.projects.table.destination")}</span>
                      {renderSortIndicator("country")}
                    </div>
                  </th>

                  {/* FIRST: Tower Model */}
                  <th className="px-3 py-3 font-semibold min-w-[140px]">
                    {t("internals.projects.table.towerModel")}
                  </th>

                  {/* SECOND: Tower Quantity */}
                  <th 
                    className="px-3 py-3 font-semibold text-center min-w-[85px] cursor-pointer hover:text-foreground transition-colors"
                    onClick={() => handleSort("towerQty")}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>{t("internals.projects.table.towerQty")}</span>
                      {renderSortIndicator("towerQty")}
                    </div>
                  </th>

                  {/* FIRST: Mfr Name */}
                  <th className="px-3.5 py-3 font-semibold min-w-[145px]">
                    {t("internals.projects.table.mfrName")}
                  </th>

                  {/* SECOND: Mfr Quantity */}
                  <th className="px-3 py-3 font-semibold text-center min-w-[85px]">
                    {t("internals.projects.table.mfrQty")}
                  </th>

                  {/* Internals Required Sets */}
                  <th 
                    className="px-3.5 py-3 font-semibold text-right min-w-[120px] cursor-pointer hover:text-foreground transition-colors"
                    onClick={() => handleSort("internalsReq")}
                  >
                    <div className="inline-flex items-center justify-end gap-1" title={t("internals.projects.table.internalsReqTooltip")}>
                      <span>{t("internals.projects.table.internalsReq")}</span>
                      <Info className="h-3.5 w-3.5 text-muted-foreground/80 cursor-help" />
                      {renderSortIndicator("internalsReq")}
                    </div>
                  </th>

                  {/* Status */}
                  <th 
                    className="px-3 py-3 font-semibold min-w-[105px] cursor-pointer hover:text-foreground transition-colors"
                    onClick={() => handleSort("status")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>{t("internals.projects.table.status")}</span>
                      {renderSortIndicator("status")}
                    </div>
                  </th>

                  {/* Contracts & Coverage Status */}
                  <th className="px-4 py-3 font-semibold min-w-[170px]">
                    {t("internals.projects.table.contracts")}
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

                  const totalTowerCount = towerList.reduce((acc, t) => acc + (Number(t.count) || 0), 0);
                  const hasMultipleTowerTypes = towerList.length > 1;

                  // Coverage calculation
                  const assignedSets = (p.contractAssignments || []).reduce((sum: number, a: any) => sum + (Number(a.setsAssigned) || 0), 0);
                  const requiredSets = Number(p.internalsRequiredSets) || totalTowerCount;
                  const isFullyCovered = assignedSets >= requiredSets && requiredSets > 0;
                  const isPartiallyCovered = assignedSets > 0 && assignedSets < requiredSets;
                  const coverageRatio = requiredSets > 0 ? Math.round((assignedSets / requiredSets) * 100) : 0;
                  const isPending = requiredSets > assignedSets;
                  const rawOrderIntake = p.orderIntakeDate || p.exworksSchedule?.[0]?.month;
                  const orderIntakeWeeks = getOrderIntakeWeeksInfo(rawOrderIntake, isPending);

                  const isExpanded = expandedProjectId === (p.id || p.projectId || p.projectKey);

                  return (
                    <>
                      <tr 
                        key={p.id || p.projectId || p.projectKey} 
                        className={cn(
                          "transition-colors group hover:bg-muted/20 cursor-pointer",
                          isExpanded && "bg-primary/[0.03]"
                        )}
                        onClick={() => setExpandedProjectId(prev => prev === (p.id || p.projectId || p.projectKey) ? null : (p.id || p.projectId || p.projectKey))}
                      >
                        {/* Sticky Left: Expand Chevron + Project Name and Key */}
                        <td className="sticky left-0 z-20 bg-card group-hover:bg-muted/30 transition-colors px-4 py-2.5 border-r border-border/40 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                          <div className="flex items-center gap-2">
                            <button 
                              type="button" 
                              className="text-muted-foreground hover:text-primary transition-transform"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedProjectId(prev => prev === (p.id || p.projectId || p.projectKey) ? null : (p.id || p.projectId || p.projectKey));
                              }}
                            >
                              <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", !isExpanded && "-rotate-90")} />
                            </button>
                            <div className="min-w-0">
                              <div className="font-semibold text-[13.5px] text-foreground truncate max-w-[180px]" title={p.name || p.projectName}>
                                {p.name || p.projectName || p.id || p.projectId}
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                                <span className="font-mono bg-muted/40 px-1.5 py-0.5 rounded text-[10.5px] text-foreground/80 font-medium">
                                  {p.projectKey || p.id || p.projectId}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Destination / Country */}
                        <td className="px-3.5 py-2.5">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/70" />
                            <span className="font-medium text-foreground text-[12.5px] truncate max-w-[125px]">
                              {p.country || "Unknown"}
                            </span>
                            {p.region && (
                              <span className="text-[11px] text-muted-foreground">({p.region})</span>
                            )}
                          </div>
                        </td>

                        {/* FIRST: Tower Model */}
                        <td className="px-3 py-2.5">
                          <div className="flex flex-col gap-1">
                            {towerList.map((t, idx) => (
                              <div key={idx} className="text-[12.5px] font-medium text-foreground leading-5 truncate max-w-[150px]" title={t.model}>
                                {t.model}
                              </div>
                            ))}
                          </div>
                        </td>

                        {/* SECOND: Tower Quantity */}
                        <td className="px-3 py-2.5 text-center">
                          <div className="flex flex-col items-center gap-1">
                            {towerList.map((t, idx) => (
                              <div key={idx} className="font-mono font-bold text-foreground text-[12.5px] leading-5">
                                {t.count}x
                              </div>
                            ))}
                            {hasMultipleTowerTypes && (
                              <span className="text-[10px] font-semibold text-primary bg-primary/10 px-1 rounded border border-primary/20 leading-4" title="Total WTG">
                                Σ {totalTowerCount}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* FIRST: Supplier Name */}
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
                                {lang === "es" ? "Sin asignar" : "Unassigned"}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* SECOND: Supplier Quantity */}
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

                        {/* Internals Required Sets */}
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="font-mono font-semibold text-[13px] text-foreground">
                            {p.internalsRequiredSets > 0 ? (
                              <span 
                                className="bg-primary/5 px-2 py-0.5 rounded border border-primary/15 text-primary"
                                title={`${p.internalsRequiredSets} ${lang === "es" ? "juegos de componentes internos para este proyecto" : "internal component sets for this project"}`}
                              >
                                {p.internalsRequiredSets} sets
                              </span>
                            ) : "-"}
                          </div>
                        </td>

                        {/* Project Status */}
                        <td className="px-3 py-2.5">
                          <span className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide border", 
                            p.status === "approved" ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" :
                            p.status === "in_progress" ? "bg-blue-500/10 text-blue-600 border-blue-500/20" :
                            "bg-muted/30 text-muted-foreground border-border/50"
                          )}>
                            {p.status ? p.status.charAt(0).toUpperCase() + p.status.slice(1).replace("_", " ") : "Pending"}
                          </span>
                        </td>

                        {/* Contracts & Visual Coverage Indicator */}
                        <td className="px-4 py-2.5">
                          <div className="flex flex-col gap-1.5">
                            {/* Visual Coverage Chip */}
                            {isFullyCovered ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 w-fit">
                                <CheckCircle2 className="h-3 w-3" />
                                {t("internals.projects.coverage.full")} ({assignedSets}/{requiredSets})
                              </span>
                            ) : isPartiallyCovered ? (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 w-fit">
                                <AlertCircle className="h-3 w-3" />
                                {t("internals.projects.coverage.partial")} ({coverageRatio}% · {assignedSets}/{requiredSets})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded border border-border/40 w-fit">
                                {t("internals.projects.coverage.none")}
                              </span>
                            )}

                            {/* Assigned Contract Badges */}
                            {p.contractAssignments && p.contractAssignments.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {p.contractAssignments.map((a: any, i: number) => {
                                  const isDraft = a.status === "draft";
                                  return (
                                    <Badge 
                                      key={i} 
                                      variant="outline" 
                                      className={cn(
                                        "text-[9.5px] px-1.5 py-0 leading-tight",
                                        isDraft
                                          ? "bg-amber-500/10 text-amber-800 border-amber-500/30 border-dashed font-medium"
                                          : "bg-primary/5 text-primary border-primary/20"
                                      )}
                                      title={isDraft ? (lang === "es" ? "Propuesta automática pendiente de validación" : "Auto proposal pending validation") : undefined}
                                    >
                                      {isDraft && <span className="font-semibold text-amber-800 mr-1">[Propuesta]</span>}
                                      {a.contractName || a.contractId} ({a.setsAssigned})
                                    </Badge>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* 4. EXPANDED QUICK-PREVIEW DRAWER ROW */}
                      {isExpanded && (
                        <tr className="bg-muted/15 border-t border-b border-primary/20">
                          <td colSpan={9} className="p-4 pl-8 bg-muted/10">
                            <div className="flex flex-col gap-3">
                              {/* Master Schedule Header Banner */}
                              <div className="flex items-center justify-between border-b border-border/50 pb-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-[12px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                                    <CalendarDays className="h-3.5 w-3.5 text-primary" /> {t("internals.projects.drawer.msHeader")}
                                  </span>
                                  <span className="text-muted-foreground text-[11.5px]">|</span>
                                  <span className="text-[12px] font-medium text-foreground">{p.name || p.projectName}</span>
                                </div>
                                <div className="text-[11px] text-muted-foreground font-mono">
                                  Snapshot Index: <span className="font-bold text-foreground">{p.msIndex || "Latest"}</span>
                                </div>
                              </div>

                              {/* 4 Informational Columns */}
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-[12.5px]">
                                
                                {/* 1. Master Schedule Identifiers & Tracking */}
                                <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold block mb-1">
                                    Identificadores MS
                                  </span>
                                  <div className="space-y-1 text-[12px]">
                                    <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.offerId")}</span>
                                      <span className="font-mono font-medium text-foreground">{p.offerId || "-"}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.sapId")}</span>
                                      <span className="font-mono font-medium text-foreground">{p.projectId || p.id || "-"}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.msIndex")}</span>
                                      <span className="font-mono text-foreground">{p.msIndex || "-"}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-0.5">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.milestone")}</span>
                                      <span className="font-semibold text-primary">{p.milestone || p.itemCode || "04_3_0 (Exworks)"}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* 2. Master Schedule Milestone Dates */}
                                <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1">
                                    <CalendarDays className="h-3.5 w-3.5 text-primary" />
                                    Hitos del Cronograma
                                  </span>
                                  <div className="space-y-1 text-[12px]">
                                    <div className="py-1 border-b border-border/30 space-y-1">
                                      <div className="flex justify-between items-center">
                                        <span className="text-muted-foreground">{t("internals.projects.drawer.orderIntake")}</span>
                                        <span className="font-medium text-foreground font-mono">{formatDate(p.orderIntakeDate || p.exworksSchedule?.[0]?.month)}</span>
                                      </div>
                                      {orderIntakeWeeks && (
                                        <div className="flex justify-between items-center text-[11px] pt-0.5">
                                          <span className="text-muted-foreground">
                                            {t("internals.projects.drawer.weeksElapsed")}
                                          </span>
                                          <span className={cn(
                                            "font-mono font-semibold px-2 py-0.5 rounded text-[11px] border shadow-2xs",
                                            orderIntakeWeeks.isBreached 
                                              ? "bg-red-500/10 text-red-600 border-red-500/30 font-bold" 
                                              : orderIntakeWeeks.isPast
                                                ? "bg-muted/50 text-foreground border-border/40"
                                                : "bg-blue-500/10 text-blue-600 border-blue-500/20"
                                          )}
                                          title={orderIntakeWeeks.isBreached ? (lang === "es" ? "Supera el límite de 32 semanas pendiente" : "Exceeds 32-week pending limit") : undefined}
                                          >
                                            {orderIntakeWeeks.isPast 
                                              ? `${orderIntakeWeeks.diffWeeks} ${lang === "es" ? "sem" : "w"}` 
                                              : `${lang === "es" ? "En" : "In"} ${orderIntakeWeeks.absWeeks} ${lang === "es" ? "sem" : "w"}`
                                            }
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.installStart")}</span>
                                      <span className="font-medium text-foreground font-mono">{formatDate(p.installationStartDate)}</span>
                                    </div>
                                    <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.acInstall")}</span>
                                      <span className="font-medium text-foreground font-mono">{formatDate(p.acInstallationStart)}</span>
                                    </div>
                                    {p.instHybridTower && (
                                      <div className="flex justify-between items-center py-0.5 border-b border-border/30">
                                        <span className="text-muted-foreground">{t("internals.projects.drawer.hybrid")}</span>
                                        <span className="font-medium text-foreground font-mono">{formatDate(p.instHybridTower)}</span>
                                      </div>
                                    )}
                                    <div className="flex justify-between items-center py-0.5">
                                      <span className="text-muted-foreground">{t("internals.projects.drawer.substCompl")}</span>
                                      <span className="font-medium text-foreground font-mono">{formatDate(p.substComplDate)}</span>
                                    </div>
                                  </div>
                                </div>

                                {/* 3. Project Internal Components List (BOM) */}
                                <div className="space-y-1.5 bg-card/60 p-3 rounded-lg border border-border/60">
                                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1 mb-1">
                                    <Package className="h-3.5 w-3.5 text-primary" />
                                    {t("internals.projects.drawer.componentsTitle")}
                                  </span>
                                  {(() => {
                                    const projectComponents = getProjectComponents(p, towersCatalog);
                                    return (
                                      <div className="space-y-1 max-h-[140px] overflow-y-auto pr-1 scrollbar-thin">
                                        {projectComponents.map((comp, idx) => (
                                          <div key={idx} className="flex items-center justify-between text-[11.5px] py-1 border-b border-border/30 last:border-0">
                                            <div className="flex items-center gap-1.5 min-w-0">
                                              {(() => {
                                                const n = (comp.name || "").trim().toUpperCase();
                                                const isSite = n === "ANCHOR CAGE" || n === "POWER CABLE (MV)" || n === "TOWER BOLTS" || n === "DAMPER" || comp.destination === "Direct to Site" || comp.destination === "Parque";
                                                return (
                                                  <span className={cn(
                                                    "px-1 py-0.2 rounded text-[10px] font-semibold shrink-0",
                                                    isSite 
                                                      ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20"
                                                      : "bg-muted text-muted-foreground border border-border/40"
                                                  )}>
                                                    {isSite ? "Direct to Site" : "Tower Mfr"}
                                                  </span>
                                                );
                                              })()}
                                              <span className="font-medium text-foreground truncate max-w-[130px]" title={comp.name}>
                                                {comp.name}
                                              </span>
                                            </div>
                                            <span className="font-mono font-bold text-foreground shrink-0 pl-1">
                                              {comp.totalQty} {comp.unit || "ud"}
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    );
                                  })()}
                                </div>

                                {/* 4. Contracts & Direct Assignment */}
                                {(() => {
                                  const projectTowers = p.towers && p.towers.length > 0 
                                    ? p.towers 
                                    : [{ model: p.towerType || "Generic", count: Number(p.numTowers) || 1 }];
                                  const projectComponents = getProjectComponents(p, towersCatalog);

                                  const currentChosenModel = selectedModelByProject[p.id] !== undefined 
                                    ? selectedModelByProject[p.id] 
                                    : (projectTowers[0]?.model || "");

                                  const targetModelObj = projectTowers.find((tw: any) => tw.model === currentChosenModel);
                                  const targetModelRequired = targetModelObj ? Number(targetModelObj.count) : requiredSets;
                                  const targetModelAssigned = (p.contractAssignments || [])
                                    .filter((a: any) => !currentChosenModel || a.towerModel === currentChosenModel)
                                    .reduce((sum: number, a: any) => sum + (Number(a.setsAssigned) || 0), 0);
                                  const targetModelPending = Math.max(1, targetModelRequired - targetModelAssigned);

                                  return (
                                    <div className="space-y-2 bg-card/60 p-3 rounded-lg border border-border/60 flex flex-col justify-between">
                                      <div>
                                        {/* Header */}
                                        <div className="mb-2">
                                          <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-bold block">
                                            {t("internals.projects.drawer.contracts")}
                                          </span>
                                        </div>

                                        {/* Assigned Contract Badges */}
                                        {p.contractAssignments && p.contractAssignments.length > 0 ? (
                                          <div className="space-y-1.5 mb-2">
                                            <div className="flex flex-wrap gap-1 max-h-[85px] overflow-y-auto pr-0.5 scrollbar-thin">
                                              {p.contractAssignments.map((a: any, i: number) => {
                                                const isDraft = a.status === "draft";
                                                return (
                                                  <Badge 
                                                    key={i} 
                                                    variant="outline" 
                                                    className={cn(
                                                      "text-[9.5px] px-1.5 py-0.5 flex items-center gap-1.5 shadow-2xs transition-colors",
                                                      isDraft 
                                                        ? "bg-amber-500/10 text-amber-900 border-amber-500/30 border-dashed" 
                                                        : "bg-card border-border"
                                                    )}
                                                  >
                                                    {a.towerModel && (
                                                      <span className="font-bold text-primary mr-0.5">[{a.towerModel}]</span>
                                                    )}
                                                    <span>
                                                      {isDraft && <span className="font-semibold text-amber-700 mr-1">[Propuesta]</span>}
                                                      {a.contractName || a.contractId}: <strong>{a.setsAssigned}</strong> sets
                                                    </span>
                                                    
                                                    {/* Action buttons inside badge */}
                                                    <div className="flex items-center gap-0.5 ml-1">
                                                      {isDraft && (
                                                        <button
                                                          type="button"
                                                          onClick={(e) => {
                                                            e.stopPropagation();
                                                            validateAssignment(p.id, a.contractId, a.towerModel);
                                                          }}
                                                          className="text-amber-700 hover:text-emerald-700 hover:bg-emerald-500/10 rounded p-0.5 transition-colors cursor-pointer"
                                                          title={lang === "es" ? "Validar propuesta de contrato" : "Validate contract proposal"}
                                                        >
                                                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                                                        </button>
                                                      )}
                                                      <button
                                                        type="button"
                                                        onClick={(e) => {
                                                          e.stopPropagation();
                                                          removeContractAssignment(p.id, a.contractId, a.towerModel);
                                                        }}
                                                        className="text-muted-foreground hover:text-red-500 rounded p-0.5 transition-colors cursor-pointer"
                                                        title={lang === "es" ? (isDraft ? "Descartar propuesta" : "Desasignar contrato") : (isDraft ? "Discard proposal" : "Unassign contract")}
                                                      >
                                                        <X className="h-2.5 w-2.5" />
                                                      </button>
                                                    </div>
                                                  </Badge>
                                                );
                                              })}
                                            </div>

                                            {/* Batch Validate Button if there are draft proposals */}
                                            {p.contractAssignments.some((a: any) => a.status === "draft") && (
                                              <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/25 rounded px-2 py-1">
                                                <span className="text-[10px] text-amber-800 font-medium">
                                                  {lang === "es" ? "Hay propuestas pendientes de validación." : "Proposals pending validation."}
                                                </span>
                                                <Button
                                                  type="button"
                                                  size="sm"
                                                  variant="outline"
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    validateAllAssignments(p.id);
                                                  }}
                                                  className="h-5 text-[10px] px-2 bg-white hover:bg-emerald-50 text-emerald-700 border-emerald-500/40 font-semibold cursor-pointer"
                                                >
                                                  <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                                                  {lang === "es" ? "Validar Todo" : "Validate All"}
                                                </Button>
                                              </div>
                                            )}
                                          </div>
                                        ) : (
                                          <p className="text-muted-foreground italic text-[11px] mb-2">
                                            {t("internals.projects.drawer.noContracts")}
                                          </p>
                                        )}
                                      </div>

                                      {/* Assignment Controls (Tower Select + Contract Select + Qty + Button) */}
                                      <div className="pt-2 border-t border-border/40 space-y-1.5">
                                        <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold block">
                                          {lang === "es" ? "Asignar Contrato a Torre:" : "Assign Contract to Tower:"}
                                        </span>

                                        {/* 1. Tower Model Selector (ALWAYS visible & full-width) */}
                                        <select
                                          value={currentChosenModel}
                                          onChange={(e) => setSelectedModelByProject(prev => ({ ...prev, [p.id]: e.target.value }))}
                                          className="w-full h-7 text-[11px] rounded-md border border-input bg-background px-2 py-0 text-foreground font-semibold shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring truncate cursor-pointer"
                                          title={currentChosenModel}
                                        >
                                          {projectTowers.map((tw: any) => {
                                            const mAssigned = (p.contractAssignments || [])
                                              .filter((a: any) => a.towerModel === tw.model)
                                              .reduce((sum: number, a: any) => sum + (Number(a.setsAssigned) || 0), 0);
                                            const isCovered = mAssigned >= tw.count;
                                            return (
                                              <option key={tw.model} value={tw.model}>
                                                {tw.model} ({tw.count} sets{mAssigned > 0 ? (isCovered ? (lang === "es" ? " - cubierto" : " - covered") : ` - ${mAssigned}/${tw.count}`) : ""})
                                              </option>
                                            );
                                          })}
                                        </select>

                                        {/* 2. Contract Selector + Quantity + Assign Button */}
                                        <div className="flex items-center gap-1.5">
                                          <select
                                            value={selectedContractByProject[p.id] || ""}
                                            onChange={(e) => setSelectedContractByProject(prev => ({ ...prev, [p.id]: e.target.value }))}
                                            className="flex-1 h-7 text-[11px] rounded-md border border-input bg-background px-2 py-0 text-foreground shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring truncate cursor-pointer"
                                          >
                                            <option value="">{t("internals.projects.drawer.selectContract")}</option>
                                            {contracts
                                              .filter((c: any) => c.status === "active")
                                              .map((c: any) => {
                                                const isBlocked = c.paymentTerms === "Pendiente de asignacion" || c.paymentTerms === "Pending assignment";
                                                const compat = getContractCompatibility(c, p, projectComponents);
                                                let statusText = "✓ Match";
                                                if (isBlocked) {
                                                  statusText = lang === "es" ? "⚠️ Pago pendiente" : "⚠️ Payment pending";
                                                } else if (!compat?.isScopeMatch) {
                                                  statusText = lang === "es" ? "⚠️ Sin alcance" : "⚠️ Scope mismatch";
                                                } else if (!compat?.isFactoryMatch) {
                                                  statusText = lang === "es" ? "⚠️ Fábrica no autorizada" : "⚠️ Factory mismatch";
                                                }
                                                return (
                                                  <option key={c.id} value={c.id} disabled={isBlocked}>
                                                    {c.contractName || c.id} {c.supplierName ? `(${c.supplierName})` : ""} [{statusText}]
                                                  </option>
                                                );
                                              })}
                                          </select>

                                          <input
                                            type="number"
                                            min={1}
                                            max={targetModelPending}
                                            value={assignmentQtyByProject[p.id] ?? targetModelPending}
                                            onChange={(e) => setAssignmentQtyByProject(prev => ({ 
                                              ...prev, 
                                              [p.id]: Math.max(1, Math.min(targetModelPending, Number(e.target.value) || 1)) 
                                            }))}
                                            className="w-11 h-7 text-[11px] rounded-md border border-input bg-background px-1 py-0 text-center font-mono font-medium text-foreground shadow-2xs"
                                            title={lang === "es" ? "Sets a asignar" : "Sets to assign"}
                                          />

                                          <Button
                                            size="sm"
                                            variant="default"
                                            disabled={!selectedContractByProject[p.id]}
                                            onClick={() => {
                                              const contractId = selectedContractByProject[p.id];
                                              const qty = assignmentQtyByProject[p.id] ?? targetModelPending;
                                              if (contractId && qty > 0) {
                                                assignContractToProject(p.id, contractId, currentChosenModel || projectTowers[0]?.model, qty);
                                                setSelectedContractByProject(prev => ({ ...prev, [p.id]: "" }));
                                              }
                                            }}
                                            className="h-7 px-2.5 text-[11px] font-semibold gap-1 shrink-0 cursor-pointer"
                                          >
                                            <CheckCircle2 className="h-3 w-3" />
                                            <span>{t("internals.projects.drawer.assignBtn")}</span>
                                          </Button>
                                        </div>

                                        {/* 3. Live Contract Validation & Compatibility Feedback */}
                                        {(() => {
                                          const selContract = contracts.find((c: any) => c.id === selectedContractByProject[p.id]);
                                          if (!selContract) return null;
                                          const compat = getContractCompatibility(selContract, p, projectComponents);
                                          return (
                                            <div className="mt-2 p-2 rounded-md border text-[11px] space-y-1.5 bg-muted/30 border-border/70 shadow-2xs">
                                              <div className="flex items-center justify-between pb-1 border-b border-border/40 font-medium">
                                                <span className="text-foreground font-semibold truncate max-w-[210px]" title={selContract.contractName}>
                                                  {selContract.contractName} {selContract.supplierName ? `(${selContract.supplierName})` : ""}
                                                </span>
                                                <span className="text-[10px] font-mono text-muted-foreground uppercase">{selContract.incoterm || "DAP"}</span>
                                              </div>
                                              
                                              {/* Scope Check */}
                                              <div className="flex items-start gap-1.5">
                                                {compat?.isScopeMatch ? (
                                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                                ) : (
                                                  <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                                                )}
                                                <div className="leading-tight">
                                                  {compat?.isScopeMatch ? (
                                                    <span className="text-emerald-700 font-medium">
                                                      {lang === "es" ? "Alcance compatible: " : "Scope match: "}
                                                      <span className="font-normal text-muted-foreground">
                                                        {compat.scopeMatches.length > 0 
                                                          ? `${compat.scopeMatches.length} ${lang === "es" ? "componentes cubiertos" : "components covered"} (${compat.scopeMatches.slice(0, 3).join(", ")}${compat.scopeMatches.length > 3 ? "..." : ""})`
                                                          : (lang === "es" ? "Alcance general" : "General scope")}
                                                      </span>
                                                    </span>
                                                  ) : (
                                                    <span className="text-amber-700 font-medium">
                                                      {lang === "es" ? "⚠️ Desajuste de alcance: " : "⚠️ Scope mismatch: "}
                                                      <span className="font-normal text-amber-800">
                                                        {lang === "es" 
                                                          ? "El contrato especifica componentes que no figuran en este proyecto." 
                                                          : "Contract specifies components not present in this project BOM."}
                                                      </span>
                                                    </span>
                                                  )}
                                                </div>
                                              </div>

                                              {/* Factory Check */}
                                              <div className="flex items-start gap-1.5">
                                                {compat?.isFactoryMatch ? (
                                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                                ) : (
                                                  <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                                                )}
                                                <div className="leading-tight">
                                                  {compat?.isFactoryMatch ? (
                                                    <span className="text-emerald-700 font-medium">
                                                      {lang === "es" ? "Fábrica autorizada: " : "Factory authorized: "}
                                                      <span className="font-normal text-muted-foreground">
                                                        {compat.matchingFactories.length > 0 
                                                          ? compat.matchingFactories.join(", ")
                                                          : (lang === "es" ? "Fábricas del contrato compatibles" : "Contract factories compatible")}
                                                      </span>
                                                    </span>
                                                  ) : (
                                                    <span className="text-amber-700 font-medium">
                                                      {lang === "es" ? "⚠️ Fábrica no autorizada: " : "⚠️ Factory mismatch: "}
                                                      <span className="font-normal text-amber-800">
                                                        {lang === "es"
                                                          ? `La fábrica del proyecto (${compat?.projFactories.join(", ") || "-"}) no figura entre los fabricantes autorizados del contrato.`
                                                          : `Project factory (${compat?.projFactories.join(", ") || "-"}) is not among contract authorized manufacturers.`}
                                                      </span>
                                                    </span>
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  );
                                })()}

                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}

                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={10} className="px-6 py-14 text-center text-muted-foreground bg-muted/5">
                      <FolderKanban className="h-9 w-9 mx-auto mb-3 opacity-25 text-muted-foreground" />
                      <p className="text-[14px] font-medium text-foreground">
                        {lang === "es" ? "No se encontraron proyectos" : "No projects match your search"}
                      </p>
                      <p className="text-[12px] text-muted-foreground mt-1">
                        {lang === "es" ? "Intenta ajustar los filtros de búsqueda, país o asignación." : "Try adjusting your search, country, or assignment filters."}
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
              <span>{t("internals.projects.table.showing")}</span>
              <span className="font-semibold text-foreground">{fromItem} - {toItem}</span>
              <span>{t("internals.projects.table.of")}</span>
              <span className="font-semibold text-foreground">{totalItems}</span>
              <span>{t("internals.projects.table.projects")}</span>
            </div>

            <div className="flex items-center gap-4">
              {/* Rows Per Page Selector */}
              <div className="flex items-center gap-1.5">
                <span>{t("internals.projects.table.rowsPerPage")}</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value === "all" ? "all" : Number(e.target.value))}
                  className="h-7 rounded border border-input bg-background px-2 text-[12px] font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                >
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value="all">{lang === "es" ? "Todos" : "All"}</option>
                </select>
              </div>

              {/* Page Number & Navigation Buttons */}
              {pageSize !== "all" && totalPages > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(1)}
                    title={lang === "es" ? "Primera página" : "First page"}
                  >
                    <ChevronsLeft className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    title={lang === "es" ? "Página anterior" : "Previous page"}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </Button>

                  <span className="px-2 text-[12px] font-medium text-foreground">
                    {t("internals.projects.table.page")} <span className="font-bold">{effectivePage}</span> / {totalPages}
                  </span>

                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    title={lang === "es" ? "Página siguiente" : "Next page"}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage(totalPages)}
                    title={lang === "es" ? "Última página" : "Last page"}
                  >
                    <ChevronsRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Card>

      </div>
    </PageShell>
  );
}
