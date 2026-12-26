import { createFileRoute } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { PageShell } from "@/components/page-shell";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Search, MapPin, Building2, Wrench, CircleOff, GitMerge, Clock, FileText, Compass, ShieldCheck, PaintBucket, Lock, Layers, CheckCircle2, AlertTriangle, Snowflake, Info, Zap, User, ChevronDown, Check, RotateCcw, Filter, Globe, Hash, Calendar, ChevronsUpDown, X, ArrowUpDown, Truck, ExternalLink, Bell } from "lucide-react";
import { getConversionProjects, overrideProjectGsm, resetProjectGsmOverride } from "@/functions/conversion-projects";
import {
  CAPA_OI_LEAD_TIME_DAYS,
  compareProjectsForConversionList,
  computeProjectUrgency,
  type ProjectSortMode,
  type ProjectUrgencyLevel,
  type ProjectUrgencyMetrics,
} from "@/lib/conversion-urgency";
import {
  formatDrawingEntryLabel,
  type RfqDrawingModelSnapshot,
} from "@/lib/rfq-snapshots";
import { REAL_USERS, useRole, type UserProfile } from "@/lib/role";
import { WeeklyEscalationDialog } from "@/components/conversion/weekly-escalation-dialog";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { useI18n } from "@/lib/i18n";
import { SupplyStatusBadge } from "@/components/conversion/SupplyStatusBadge";

import { getTowerManufacturers } from "@/functions/projects";
import { getConversionAllocationRules } from "@/functions/conversion-rules";
import { getConversionCapacities } from "@/functions/conversion-capacity";
import { getConversionRfqs } from "@/functions/conversion-rfqs";
import { getTowerLogisticsRequests, type TowerLogisticsRequestSummary } from "@/functions/logistics";
import {
  convertLogisticsAmountToEur,
  formatTowerLogDateDmy,
  resolveProjectTowerLogCost,
} from "@/lib/tower-log-cost";

export const Route = createFileRoute("/conversion/projects/")({
  component: ConversionProjectsPage,
  loader: async () => {
    const [projects, manufacturers, capacities, rules, rfqs, logisticsRequests] = await Promise.all([
      getConversionProjects().catch((err) => {
        console.error("Error loading conversion projects in loader:", err);
        return [];
      }),
      getTowerManufacturers().catch(() => []),
      getConversionCapacities().catch(() => []),
      getConversionAllocationRules().catch(() => []),
      getConversionRfqs().catch(() => []),
      getTowerLogisticsRequests().catch(() => [] as TowerLogisticsRequestSummary[]),
    ]);
    return { projects: projects ?? [], manufacturers, capacities, rules, rfqs, logisticsRequests };
  },
  errorComponent: ({ error }) => {
    return (
      <div className="p-10 bg-red-900 text-white w-full h-full min-h-screen">
        <h1 className="text-2xl font-bold mb-4">Detailed Error Captured</h1>
        <pre className="bg-black/50 p-4 rounded whitespace-pre-wrap font-mono text-sm">{error.message}</pre>
        <pre className="bg-black/50 p-4 rounded whitespace-pre-wrap font-mono text-xs mt-4">{error.stack}</pre>
      </div>
    );
  }
});

const formatDate = (dateValue?: any) => {
  if (!dateValue) return '-';
  if (typeof dateValue === 'string') {
    const parts = dateValue.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return dateValue;
  }
  if (dateValue instanceof Date && !isNaN(dateValue.getTime())) {
    return dateValue.toLocaleDateString('en-GB');
  }
  return String(dateValue);
};

function SearchableFilterSelect({
  icon,
  placeholder,
  searchPlaceholder,
  value,
  onChange,
  options,
  allLabel = "All",
  allowCustomText = false,
}: {
  icon: React.ReactNode;
  placeholder: string;
  searchPlaceholder: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string }[];
  allLabel?: string;
  allowCustomText?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedOption = options.find((o) => o.value.toLowerCase() === value.toLowerCase());
  const displayLabel = value === "all" || !value ? placeholder : (selectedOption?.label || value);
  const isSelected = value !== "all" && Boolean(value);

  // Filter options based on local search
  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const q = search.trim().toLowerCase();
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q));
  }, [options, search]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="h-8 justify-between text-xs w-full bg-background font-normal px-2.5 hover:bg-muted/60"
        >
          <div className="flex items-center gap-1.5 truncate">
            {icon}
            <span className={`truncate ${isSelected ? "font-medium text-foreground" : "text-muted-foreground"}`}>
              {displayLabel}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0 ml-1">
            {isSelected && (
              <span
                role="button"
                tabIndex={0}
                className="p-0.5 rounded-sm hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange("all");
                  setSearch("");
                }}
              >
                <X className="h-3 w-3" />
              </span>
            )}
            <ChevronsUpDown className="h-3 w-3 opacity-50" />
          </div>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[280px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={searchPlaceholder}
            className="h-8 text-xs"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList className="max-h-[240px] overflow-y-auto">
            <CommandEmpty className="py-2.5 text-center text-xs text-muted-foreground">
              {allowCustomText && search.trim() ? (
                <button
                  type="button"
                  className="w-full text-left px-3 py-1.5 hover:bg-muted text-primary cursor-pointer text-xs"
                  onClick={() => {
                    onChange(search.trim());
                    setOpen(false);
                    setSearch("");
                  }}
                >
                  Filter containing &quot;{search.trim()}&quot;
                </button>
              ) : (
                "No options found"
              )}
            </CommandEmpty>
            <CommandGroup>
              <CommandItem
                value="all"
                onSelect={() => {
                  onChange("all");
                  setOpen(false);
                  setSearch("");
                }}
                className="text-xs flex items-center justify-between cursor-pointer"
              >
                <span>{allLabel} ({options.length})</span>
                {(!isSelected || value === "all") && <Check className="h-3.5 w-3.5 text-primary" />}
              </CommandItem>

              {allowCustomText && search.trim() && !options.some(o => o.value.toLowerCase() === search.trim().toLowerCase()) && (
                <CommandItem
                  value={search.trim()}
                  onSelect={() => {
                    onChange(search.trim());
                    setOpen(false);
                    setSearch("");
                  }}
                  className="text-xs flex items-center justify-between font-medium text-primary cursor-pointer bg-primary/5"
                >
                  <span className="truncate">Search: &quot;{search.trim()}&quot;</span>
                  <Check className="h-3.5 w-3.5 opacity-0" />
                </CommandItem>
              )}

              {filteredOptions.map((opt) => (
                <CommandItem
                  key={opt.value}
                  value={opt.value}
                  onSelect={() => {
                    onChange(opt.value === value ? "all" : opt.value);
                    setOpen(false);
                    setSearch("");
                  }}
                  className="text-xs flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{opt.label}</span>
                  {value.toLowerCase() === opt.value.toLowerCase() && (
                    <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function ConversionProjectsPage() {
  const { t } = useI18n();
  const { currentUser } = useRole();
  const [isWeeklyEscalationOpen, setIsWeeklyEscalationOpen] = useState(false);
  const loaderData = Route.useLoaderData() as any;
  const { projects, manufacturers, capacities, rules, rfqs, logisticsRequests = [] } = loaderData;
  
  const conversionMembers = REAL_USERS.filter((u) => u.roleId === "conversion");
  const [projectsList, setProjectsList] = useState<any[]>(projects);
  const [lifecycleFilter, setLifecycleFilter] = useState<"all" | "active" | "awarded">("all");
  const [projectNameFilter, setProjectNameFilter] = useState("");
  const [pspFilter, setPspFilter] = useState("");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  const [towerModelFilter, setTowerModelFilter] = useState<string>("all");
  const [weeksLeftFilter, setWeeksLeftFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<ProjectSortMode>("urgency_desc");
  const [gsmFilter, setGsmFilter] = useState<string>("all");
  const [steelSupplierFilter, setSteelSupplierFilter] = useState<string>("all");
  const [selectedProject, setSelectedProject] = useState<any | null>(null);
  const [cbamEditing, setCbamEditing] = useState<Record<string, string>>({});

  useEffect(() => {
    setProjectsList(projects);
  }, [projects]);

  const lifecycleCounts = useMemo(() => {
    let active = 0;
    let awarded = 0;
    projectsList.forEach((p: any) => {
      if (p.isAwarded || p.capaStatus === "awarded") {
        awarded++;
      } else {
        active++;
      }
    });
    return { all: projectsList.length, active, awarded };
  }, [projectsList]);

  // Unique sorted countries for filter
  const uniqueCountries = useMemo(() => {
    const set = new Set<string>();
    projectsList.forEach((p: any) => {
      const c = p.location || p.installationCountry || p.masterScheduleData?.country;
      if (c && typeof c === 'string' && c.trim()) {
        set.add(c.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projectsList]);

  // Unique sorted tower models for filter
  const uniqueTowerModels = useMemo(() => {
    const set = new Set<string>();
    projectsList.forEach((p: any) => {
      if (p.towerModel && typeof p.towerModel === 'string' && p.towerModel.trim()) {
        set.add(p.towerModel.trim());
      }
      if (Array.isArray(p.towers)) {
        p.towers.forEach((t: any) => {
          if (t.model && typeof t.model === 'string' && t.model.trim()) {
            set.add(t.model.trim());
          }
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projectsList]);

  const countryOptions = useMemo(() => {
    return uniqueCountries.map((c) => ({ value: c, label: c }));
  }, [uniqueCountries]);

  const towerModelOptions = useMemo(() => {
    return uniqueTowerModels.map((m) => ({ value: m, label: m }));
  }, [uniqueTowerModels]);

  const gsmOptions = useMemo(() => {
    return [
      { value: "unassigned", label: "Unassigned" },
      ...conversionMembers.map((m) => ({ value: m.name, label: m.name }))
    ];
  }, [conversionMembers]);

  // Unique sorted steel suppliers for filter
  const uniqueSteelSuppliers = useMemo(() => {
    const set = new Set<string>();
    projectsList.forEach((p: any) => {
      if (Array.isArray(p.steelAssignments)) {
        p.steelAssignments.forEach((a: any) => {
          const name = a.contractDetails?.supplierName || a.supplierName;
          if (name && typeof name === "string" && name.trim()) {
            set.add(name.trim());
          }
        });
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projectsList]);

  const steelSupplierOptions = useMemo(() => {
    return [
      { value: "unassigned", label: "Unassigned" },
      ...uniqueSteelSuppliers.map((s) => ({ value: s, label: s }))
    ];
  }, [uniqueSteelSuppliers]);

  const projectsWithUrgency = useMemo(() => {
    return projectsList.map((p: any) => ({
      ...p,
      urgency: computeProjectUrgency({
        firstExwDate: p.firstExwDate ?? null,
        isAwarded: Boolean(p.isAwarded),
        capaStatus: p.capaStatus ?? null,
      }) as ProjectUrgencyMetrics,
    }));
  }, [projectsList]);

  const urgencyCounts = useMemo(() => {
    const counts: Record<ProjectUrgencyLevel, number> = {
      critical: 0,
      due_soon: 0,
      on_track: 0,
      no_date: 0,
      ordered: 0,
    };
    projectsWithUrgency.forEach((p: any) => {
      if (lifecycleFilter === "active" && (p.isAwarded || p.capaStatus === "awarded")) return;
      if (lifecycleFilter === "awarded" && !p.isAwarded && p.capaStatus !== "awarded") return;
      const lvl = p.urgency.level as ProjectUrgencyLevel;
      counts[lvl] = (counts[lvl] || 0) + 1;
    });
    return counts;
  }, [projectsWithUrgency, lifecycleFilter]);

  const hasActiveFilters = 
    lifecycleFilter !== "all" ||
    projectNameFilter !== "" || 
    pspFilter !== "" || 
    countryFilter !== "all" || 
    towerModelFilter !== "all" || 
    gsmFilter !== "all" || 
    steelSupplierFilter !== "all" || 
    weeksLeftFilter !== "all" ||
    sortMode !== "urgency_desc";

  const handleResetAllFilters = () => {
    setLifecycleFilter("all");
    setProjectNameFilter("");
    setPspFilter("");
    setCountryFilter("all");
    setTowerModelFilter("all");
    setGsmFilter("all");
    setSteelSupplierFilter("all");
    setWeeksLeftFilter("all");
    setSortMode("urgency_desc");
  };

  const handleOverrideGsm = async (projectId: string, gsmName: string) => {
    try {
      await overrideProjectGsm({ data: { projectId, assignedGsm: gsmName } });
      setProjectsList((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, assignedGsm: gsmName, gsmManualOverride: true }
            : p
        )
      );
      setSelectedProject((prev: any) =>
        prev && prev.id === projectId
          ? { ...prev, assignedGsm: gsmName, gsmManualOverride: true }
          : prev
      );
      toast.success(`Assigned ${gsmName} (Manual Override)`);
    } catch (err) {
      toast.error("Failed to update assigned GSM");
    }
  };

  const handleResetGsm = async (projectId: string) => {
    try {
      const res = await resetProjectGsmOverride({ data: { projectId } });
      const newGsm = res.assignedGsm ?? null;
      setProjectsList((prev) =>
        prev.map((p) =>
          p.id === projectId
            ? { ...p, assignedGsm: newGsm, gsmManualOverride: false }
            : p
        )
      );
      setSelectedProject((prev: any) =>
        prev && prev.id === projectId
          ? { ...prev, assignedGsm: newGsm, gsmManualOverride: false }
          : prev
      );
      toast.success("Reset to country allocation rule");
    } catch (err) {
      toast.error("Failed to reset GSM override");
    }
  };

  const handleCbamSave = async (projectKey: string, val: string) => {
    const cost = parseFloat(val);
    const { updateProjectCbamCost } = await import("@/functions/projects");
    await updateProjectCbamCost({ data: { projectKey, conversionCbamCost: isNaN(cost) ? null : cost } });
    
    // Update local state to reflect the change immediately
    setSelectedProject((prev: any) => {
      if (prev && prev.masterScheduleData && prev.masterScheduleData.projectKey === projectKey) {
        return {
          ...prev,
          masterScheduleData: {
            ...prev.masterScheduleData,
            conversionCbamCost: isNaN(cost) ? null : cost
          }
        };
      }
      return prev;
    });
  };

  const filteredProjects = useMemo(() => {
    const matched = projectsWithUrgency.filter((p: any) => {
      // 0. Lifecycle (Active vs Awarded / Histórico) filter
      if (lifecycleFilter === "active") {
        if (p.isAwarded || p.capaStatus === "awarded") return false;
      } else if (lifecycleFilter === "awarded") {
        if (!p.isAwarded && p.capaStatus !== "awarded") return false;
      }

      // 1. Project Name filter
      if (projectNameFilter.trim()) {
        const query = projectNameFilter.trim().toLowerCase();
        if (!(p.projectName || "").toLowerCase().includes(query)) return false;
      }

      // 2. Project PSP filter
      if (pspFilter.trim()) {
        const query = pspFilter.trim().toLowerCase();
        const psp = (p.pspElement || p.masterScheduleData?.projectId || p.masterScheduleData?.projectKey || "").toLowerCase();
        if (!psp.includes(query)) return false;
      }

      // 3. Demand Country filter
      if (countryFilter !== "all") {
        const c = (p.location || p.installationCountry || p.masterScheduleData?.country || "").trim().toLowerCase();
        if (c !== countryFilter.trim().toLowerCase()) return false;
      }

      // 4. Tower Model filter
      if (towerModelFilter !== "all") {
        const targetModel = towerModelFilter.trim().toLowerCase();
        const mainModel = (p.towerModel || "").trim().toLowerCase();
        const hasInMain = mainModel.includes(targetModel);
        const hasInTowers = Array.isArray(p.towers) && p.towers.some((t: any) => (t.model || "").trim().toLowerCase().includes(targetModel));
        if (!hasInMain && !hasInTowers) return false;
      }

      // 5. GSM Responsible filter
      if (gsmFilter !== "all") {
        if (gsmFilter === "unassigned") {
          if (p.assignedGsm) return false;
        } else {
          if (p.assignedGsm !== gsmFilter) return false;
        }
      }

      // 6. Capa Planning Urgency filter (OI necessary = 1st EXW - 263d vs Today)
      if (weeksLeftFilter !== "all") {
        if (p.urgency.level !== weeksLeftFilter) return false;
      }

      // 7. Steel Supplier filter
      if (steelSupplierFilter !== "all") {
        const suppliers = Array.isArray(p.steelAssignments)
          ? p.steelAssignments
              .map((a: any) => (a.contractDetails?.supplierName || a.supplierName || "").trim())
              .filter(Boolean)
          : [];
        if (steelSupplierFilter === "unassigned") {
          if (suppliers.length > 0) return false;
        } else {
          const target = steelSupplierFilter.trim().toLowerCase();
          if (!suppliers.some((s: string) => s.toLowerCase().includes(target))) return false;
        }
      }

      return true;
    });

    return matched.sort((a: any, b: any) =>
      compareProjectsForConversionList(a, b, sortMode)
    );
  }, [projectsWithUrgency, lifecycleFilter, projectNameFilter, pspFilter, countryFilter, towerModelFilter, gsmFilter, weeksLeftFilter, steelSupplierFilter, sortMode]);

  return (
    <PageShell
      title={t("conversion.projects.title")}
      actions={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setIsWeeklyEscalationOpen(true)}
          className="h-8 px-3 text-xs border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10 gap-1.5 font-medium"
        >
          <Bell className="h-3.5 w-3.5" />
          <span>Weekly Escalation</span>
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Filters Toolbar */}
        <div className="p-3.5 bg-card border rounded-lg shadow-xs space-y-3">
          {/* Segmented Lifecycle Filter */}
          <div className="flex items-center justify-between gap-3 flex-wrap pb-2 border-b border-border/50">
            <div className="inline-flex p-1 bg-muted/60 rounded-xl border border-border/60 gap-1 select-none">
              <button
                type="button"
                onClick={() => setLifecycleFilter("all")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all ${
                  lifecycleFilter === "all"
                    ? "bg-background text-foreground shadow-xs font-semibold border border-border/50"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>All Projects</span>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${lifecycleFilter === "all" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                  {lifecycleCounts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLifecycleFilter("active")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all ${
                  lifecycleFilter === "active"
                    ? "bg-background text-blue-700 dark:text-blue-300 shadow-xs font-semibold border border-blue-500/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>Active Projects (Pending)</span>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${lifecycleFilter === "active" ? "bg-blue-600 text-white" : "bg-muted text-muted-foreground"}`}>
                  {lifecycleCounts.active}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLifecycleFilter("awarded")}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs transition-all ${
                  lifecycleFilter === "awarded"
                    ? "bg-background text-emerald-700 dark:text-emerald-300 shadow-xs font-semibold border border-emerald-500/30"
                    : "text-muted-foreground hover:text-foreground hover:bg-background/40 font-medium"
                }`}
              >
                <span>Historical (Awarded)</span>
                <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full ${lifecycleFilter === "awarded" ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground"}`}>
                  {lifecycleCounts.awarded}
                </span>
              </button>
            </div>

            <span className="text-xs text-muted-foreground">
              Showing <strong className="text-foreground">{filteredProjects.length}</strong> of {projectsList.length} projects
            </span>
          </div>

          {/* Capa Planning EXW Urgency Quick Filter Strip (OI = 1st EXW - 263d) */}
          <div className="flex items-center justify-between gap-2.5 flex-wrap pb-2 border-b border-border/50">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mr-1"
                title={`Capa Planning Steel Demand rule: OI necessary = 1st EXW - ${CAPA_OI_LEAD_TIME_DAYS} days. Red < 0d, Yellow 0-29d, Green >= 30d.`}
              >
                EXW Urgency:
              </span>

              <button
                type="button"
                onClick={() => setWeeksLeftFilter(weeksLeftFilter === "critical" ? "all" : "critical")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                  weeksLeftFilter === "critical"
                    ? "bg-rose-600 text-white border-rose-600 font-semibold shadow-2xs"
                    : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:bg-rose-500/20 font-medium"
                }`}
                title="Time to OI necessary < 0 days (less than 263 days to 1st EXW)"
              >
                <span className={`w-2 h-2 rounded-full ${weeksLeftFilter === "critical" ? "bg-white" : "bg-rose-600"}`} />
                <span>Critical (&lt; 0d)</span>
                <span className="font-mono text-[10px] font-bold opacity-90">{urgencyCounts.critical}</span>
              </button>

              <button
                type="button"
                onClick={() => setWeeksLeftFilter(weeksLeftFilter === "due_soon" ? "all" : "due_soon")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                  weeksLeftFilter === "due_soon"
                    ? "bg-amber-500 text-white border-amber-500 font-semibold shadow-2xs"
                    : "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30 hover:bg-amber-500/20 font-medium"
                }`}
                title="Time to OI necessary between 0 and 29 days (263-292 days to 1st EXW)"
              >
                <span className={`w-2 h-2 rounded-full ${weeksLeftFilter === "due_soon" ? "bg-white" : "bg-amber-500"}`} />
                <span>Due Soon (0–29d)</span>
                <span className="font-mono text-[10px] font-bold opacity-90">{urgencyCounts.due_soon}</span>
              </button>

              <button
                type="button"
                onClick={() => setWeeksLeftFilter(weeksLeftFilter === "on_track" ? "all" : "on_track")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                  weeksLeftFilter === "on_track"
                    ? "bg-emerald-600 text-white border-emerald-600 font-semibold shadow-2xs"
                    : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20 font-medium"
                }`}
                title="Time to OI necessary >= 30 days (293+ days to 1st EXW)"
              >
                <span className={`w-2 h-2 rounded-full ${weeksLeftFilter === "on_track" ? "bg-white" : "bg-emerald-600"}`} />
                <span>On Track (&ge; 30d)</span>
                <span className="font-mono text-[10px] font-bold opacity-90">{urgencyCounts.on_track}</span>
              </button>

              <button
                type="button"
                onClick={() => setWeeksLeftFilter(weeksLeftFilter === "no_date" ? "all" : "no_date")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                  weeksLeftFilter === "no_date"
                    ? "bg-slate-600 text-white border-slate-600 font-semibold shadow-2xs"
                    : "bg-muted/60 text-muted-foreground border-border hover:bg-muted font-medium"
                }`}
                title="No 1st EXW date scheduled in Capa Planning"
              >
                <span className={`w-2 h-2 rounded-full ${weeksLeftFilter === "no_date" ? "bg-white" : "bg-slate-400"}`} />
                <span>No EXW</span>
                <span className="font-mono text-[10px] font-bold opacity-90">{urgencyCounts.no_date}</span>
              </button>

              <button
                type="button"
                onClick={() => setWeeksLeftFilter(weeksLeftFilter === "ordered" ? "all" : "ordered")}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                  weeksLeftFilter === "ordered"
                    ? "bg-[#0D3A6B] text-white border-[#0D3A6B] font-semibold shadow-2xs"
                    : "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 hover:bg-[#0D3A6B]/20 font-medium"
                }`}
                title="Already ordered / awarded in Capa Planning"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Ordered</span>
                <span className="font-mono text-[10px] font-bold opacity-90">{urgencyCounts.ordered}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <Select value={sortMode} onValueChange={(val) => setSortMode(val as ProjectSortMode)}>
                <SelectTrigger className="h-7 text-xs bg-background w-[210px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="urgency_desc">Sort: Most Urgent First</SelectItem>
                  <SelectItem value="urgency_asc">Sort: Least Urgent First</SelectItem>
                  <SelectItem value="exw_asc">Sort: Earliest 1st EXW</SelectItem>
                  <SelectItem value="name_asc">Sort: Project Name (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
            {/* 1. Project Name */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Project Name..."
                className="pl-8 pr-7 bg-background text-xs h-8"
                value={projectNameFilter}
                onChange={(e) => setProjectNameFilter(e.target.value)}
              />
              {projectNameFilter && (
                <button
                  type="button"
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                  onClick={() => setProjectNameFilter("")}
                  title="Clear Project Name"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* 2. Demand Country (Searchable Combobox) */}
            <SearchableFilterSelect
              icon={<Globe className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              placeholder="All Countries"
              searchPlaceholder="Type to search country..."
              value={countryFilter}
              onChange={setCountryFilter}
              options={countryOptions}
              allLabel="All Countries"
            />

            {/* 3. Tower Model (Searchable Combobox with quick-type & custom search) */}
            <SearchableFilterSelect
              icon={<Layers className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              placeholder="All Tower Models"
              searchPlaceholder="Type model (e.g. TS125)..."
              value={towerModelFilter}
              onChange={setTowerModelFilter}
              options={towerModelOptions}
              allLabel="All Tower Models"
              allowCustomText={true}
            />

            {/* 4. Project PSP */}
            <div className="relative">
              <Hash className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder="Project PSP..."
                className="pl-8 pr-7 bg-background text-xs h-8 font-mono"
                value={pspFilter}
                onChange={(e) => setPspFilter(e.target.value)}
              />
              {pspFilter && (
                <button
                  type="button"
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground cursor-pointer"
                  onClick={() => setPspFilter("")}
                  title="Clear Project PSP"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* 5. Capa Planning Urgency (OI necessary = 1st EXW - 263d vs Today) */}
            <Select value={weeksLeftFilter} onValueChange={setWeeksLeftFilter}>
              <SelectTrigger className="h-8 text-xs bg-background">
                <div className="flex items-center gap-1.5 truncate">
                  <Clock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">
                    {weeksLeftFilter === "all" && "All Urgency Levels"}
                    {weeksLeftFilter === "critical" && "Critical (< 0d to OI)"}
                    {weeksLeftFilter === "due_soon" && "Due Soon (0–29d to OI)"}
                    {weeksLeftFilter === "on_track" && "On Track (≥ 30d to OI)"}
                    {weeksLeftFilter === "ordered" && "Ordered / Awarded"}
                    {weeksLeftFilter === "no_date" && "No EXW scheduled"}
                  </span>
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Urgency Levels</SelectItem>
                <SelectItem value="critical">Critical (&lt; 0d to OI)</SelectItem>
                <SelectItem value="due_soon">Due Soon (0–29d to OI)</SelectItem>
                <SelectItem value="on_track">On Track (&ge; 30d to OI)</SelectItem>
                <SelectItem value="ordered">Ordered / Awarded</SelectItem>
                <SelectItem value="no_date">No EXW scheduled</SelectItem>
              </SelectContent>
            </Select>

            {/* 6. GSM Responsible (Searchable Combobox) */}
            <SearchableFilterSelect
              icon={<User className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              placeholder="All Responsible GSMs"
              searchPlaceholder="Type to search GSM..."
              value={gsmFilter}
              onChange={setGsmFilter}
              options={gsmOptions}
              allLabel="All Responsible GSMs"
            />

            {/* 7. Steel Supplier (Searchable Combobox) */}
            <SearchableFilterSelect
              icon={<Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
              placeholder="All Steel Suppliers"
              searchPlaceholder="Type steel supplier..."
              value={steelSupplierFilter}
              onChange={setSteelSupplierFilter}
              options={steelSupplierOptions}
              allLabel="All Steel Suppliers"
              allowCustomText={true}
            />
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/50 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                Showing <span className="font-semibold text-foreground">{filteredProjects.length}</span> of {projectsList.length} projects
              </span>
              {hasActiveFilters && (
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                  Filtered
                </Badge>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetAllFilters}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset all filters
              </button>
            )}
          </div>
        </div>

        <div className="rounded-md border bg-card text-card-foreground shadow-sm overflow-hidden">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead>{t("conversion.projects.table.project")}</TableHead>
                <TableHead
                  className="text-center w-[195px] border-l bg-slate-500/5"
                  title={`Capa Planning Urgency: OI necessary = 1st EXW - ${CAPA_OI_LEAD_TIME_DAYS}d (Red < 0d, Yellow 0-29d, Green >= 30d)`}
                >
                  Urgency / 1st EXW
                </TableHead>
                <TableHead className="text-center">{t("conversion.projects.table.towers")}</TableHead>
                <TableHead className="text-center w-[170px] border-l bg-amber-500/5">Responsible GSM</TableHead>
                <TableHead className="text-center border-l bg-primary/5">{t("conversion.projects.table.conversion")}</TableHead>
                <TableHead className="text-center border-l bg-blue-500/5">{t("conversion.projects.table.steel")}</TableHead>
                <TableHead className="text-center border-l bg-emerald-500/5">{t("conversion.projects.table.flanges")}</TableHead>
                <TableHead className="text-center border-l bg-amber-500/5">{t("conversion.projects.table.internals")}</TableHead>
                <TableHead
                  className="text-center border-l bg-[#0D3A6B]/5 min-w-[160px]"
                  title="TOWER LOG transport cost (assigned manufacturer cost when awarded, or logistics quotation status)"
                >
                  Tower Log Cost
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredProjects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                    No projects found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredProjects.map((project: any, idx: number) => {
                  const urg: ProjectUrgencyMetrics = project.urgency;
                  const urgencyBadgeStyle =
                    urg.level === "critical"
                      ? {
                          dot: "bg-rose-600",
                          pill: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800",
                          label: "Critical",
                        }
                      : urg.level === "due_soon"
                        ? {
                            dot: "bg-amber-500",
                            pill: "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800",
                            label: "Due Soon",
                          }
                        : urg.level === "on_track"
                          ? {
                              dot: "bg-emerald-600",
                              pill: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800",
                              label: "On Track",
                            }
                          : urg.level === "ordered"
                            ? {
                                dot: "bg-[#0D3A6B]",
                                pill: "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30",
                                label: "Ordered",
                              }
                            : {
                                dot: "bg-slate-400",
                                pill: "bg-muted/50 text-muted-foreground border-dashed border-border",
                                label: "No EXW",
                              };

                  return (
                  <TableRow 
                    key={project.id || idx} 
                    className={`cursor-pointer hover:bg-muted/50 transition-colors ${
                      urg.level === "critical" ? "bg-rose-500/[0.03]" : ""
                    }`}
                    onClick={() => setSelectedProject(project)}
                  >
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-[14px]">{project.projectName}</span>
                          {project.pspElement && (
                            <span 
                              className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-mono font-medium rounded border border-slate-200 dark:border-slate-700"
                              title="PSP / WBS Element"
                            >
                              {project.pspElement}
                            </span>
                          )}
                          {project.isAwarded || project.capaStatus === "awarded" ? (
                            <span 
                              className="px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] uppercase font-bold rounded-md border border-emerald-500/30"
                              title={project.capaOrdered ? `Awarded in Capa Planning (Ordered: ${project.capaOrdered})` : "Awarded"}
                            >
                              Awarded · Historical
                            </span>
                          ) : (
                            <span 
                              className="px-2 py-0.5 bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] uppercase font-bold rounded-md border border-blue-500/30"
                            >
                              Active
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center text-[11px] text-muted-foreground gap-2">
                          <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300">
                            <MapPin className="w-3 h-3 text-slate-400" /> {project.location || project.installationCountry || 'N/A'}
                          </span>
                          <span className="px-1.5 py-0.5 bg-muted rounded-sm font-medium text-slate-700 dark:text-slate-200">
                            {project.towerModel}
                          </span>
                          {project.drawingSummary && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 rounded-sm font-mono text-[10px] font-semibold border border-[#0D3A6B]/20"
                              title={`Official Engineering Drawing: ${project.drawingSummary}`}
                            >
                              <FileText className="w-2.5 h-2.5 shrink-0" />
                              Drw: {project.drawingSummary}
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    {/* Urgency / 1st EXW (Capa Planning Steel Demand rule) */}
                    <TableCell className="text-center border-l bg-slate-500/[0.02]">
                      <div
                        className="flex flex-col items-center gap-1"
                        title={
                          urg.firstExwDate
                            ? `1st EXW: ${formatDate(urg.firstExwDate)} | OI necessary (EXW - ${CAPA_OI_LEAD_TIME_DAYS}d): ${formatDate(urg.oiNecessaryDate)} | Margin to OI: ${urg.daysToOi !== null ? `${urg.daysToOi >= 0 ? "+" : ""}${urg.daysToOi} days` : "—"}`
                            : "No 1st EXW Date recorded in Capa Planning"
                        }
                      >
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${urgencyBadgeStyle.pill}`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${urgencyBadgeStyle.dot}`} />
                          <span>{urgencyBadgeStyle.label}</span>
                          {urg.level !== "ordered" && urg.daysToOi !== null && (
                            <span className="font-mono text-[10px] font-bold">
                              ({urg.daysToOi >= 0 ? `+${urg.daysToOi}d` : `${urg.daysToOi}d`})
                            </span>
                          )}
                        </span>
                        {urg.firstExwDate ? (
                          <div className="flex flex-col items-center text-[10px] leading-tight text-muted-foreground">
                            <span className="font-mono font-medium text-foreground/85">
                              EXW: {formatDate(urg.firstExwDate)}
                            </span>
                            {urg.oiNecessaryDate && (
                              <span className="font-mono text-[9.5px] opacity-80">
                                OI: {formatDate(urg.oiNecessaryDate)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-muted-foreground italic">
                            Not scheduled
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <span className="font-medium">{project.qtyTowers}</span>
                    </TableCell>

                    {/* Responsible GSM (with inline overrule dropdown) */}
                    <TableCell className="text-center border-l bg-amber-500/5" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium border border-border/60 bg-background/90 hover:bg-muted transition-colors max-w-[155px] cursor-pointer"
                            title="Click to overrule assigned GSM"
                          >
                            <User className="h-3 w-3 text-muted-foreground shrink-0" />
                            <span className="truncate text-foreground">
                              {project.assignedGsm || "Unassigned"}
                            </span>
                            {project.gsmManualOverride && (
                              <span
                                className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0"
                                title="Manual Overrule active"
                              />
                            )}
                            <ChevronDown className="h-2.5 w-2.5 text-muted-foreground shrink-0 opacity-60" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="center" className="w-[210px]">
                          <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                            Responsible GSM (Overrule)
                          </div>
                          {conversionMembers.map((m) => (
                            <DropdownMenuItem
                              key={m.id}
                              onClick={() => handleOverrideGsm(project.id, m.name)}
                              className="flex items-center justify-between text-xs cursor-pointer"
                            >
                              <span>{m.name}</span>
                              {project.assignedGsm === m.name && (
                                <Check className="h-3.5 w-3.5 text-primary" />
                              )}
                            </DropdownMenuItem>
                          ))}
                          {project.gsmManualOverride && (
                            <>
                              <div className="h-px bg-border my-1" />
                              <DropdownMenuItem
                                onClick={() => handleResetGsm(project.id)}
                                className="text-xs text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1.5"
                              >
                                <RotateCcw className="h-3 w-3" />
                                Reset to Country Rule
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>

                    {/* Towers Status */}
                    <TableCell className="text-center border-l bg-primary/5">
                      {(() => {
                        const awardedRfqs = (rfqs || []).filter((r: any) => r.project === project.projectName && r.status === "Adjudicado");
                        return (
                          <div className="flex flex-col items-center gap-2">
                            {awardedRfqs.length > 0 ? (
                               <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 hover:bg-emerald-500/20 transition-colors">
                                 {awardedRfqs.reduce((acc: number, r: any) => acc + (r.qty || 0), 0)} / {project.qtyTowers} Towers
                               </Badge>
                            ) : (
                               <Badge variant="outline" className="text-muted-foreground border-dashed hover:bg-muted/50 transition-colors">{t("conversion.projects.table.unassigned")}</Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground">
                              {awardedRfqs.length} mfr.
                            </span>
                          </div>
                        );
                      })()}
                    </TableCell>
                    
                    {/* Steel Status */}
                    <TableCell className="text-center border-l bg-blue-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.steelStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.steelRequiredT?.toLocaleString()} {t("conversion.projects.table.tons")}</span>
                      </div>
                    </TableCell>

                    {/* Flanges Status */}
                    <TableCell className="text-center border-l bg-emerald-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.flangesStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.flangesRequiredSets?.toLocaleString()} {t("conversion.projects.table.towers")}</span>
                      </div>
                    </TableCell>

                    {/* Internals Status */}
                    <TableCell className="text-center border-l bg-amber-500/5">
                      <div className="flex flex-col items-center gap-2">
                        <SupplyStatusBadge status={project.internalsStatus} />
                        <span className="text-[10px] text-muted-foreground">{project.internalsRequiredSets?.toLocaleString()} {t("conversion.projects.table.towers")}</span>
                      </div>
                    </TableCell>

                    {/* Tower Log Cost */}
                    <TableCell className="text-center border-l bg-[#0D3A6B]/5">
                      {(() => {
                        const awardedRfqsForProject = (rfqs || []).filter(
                          (r: any) => r.project === project.projectName && r.status === "Adjudicado"
                        );
                        const logSummary = resolveProjectTowerLogCost({
                          projectName: project.projectName,
                          projectCode: project.sapId || project.projectCode || project.psp,
                          psp: project.psp,
                          sapId: project.sapId,
                          qtyTowers: Number(project.qtyTowers) || 1,
                          awardedRfqs: awardedRfqsForProject,
                          evaluations: logisticsRequests as TowerLogisticsRequestSummary[],
                        });

                        const updatedDateLabel = formatTowerLogDateDmy(logSummary.lastUpdatedAt);

                        if (logSummary.state === "assigned" && logSummary.perTowerEur !== null) {
                          return (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="text-xs font-mono font-bold text-[#0D3A6B] dark:text-blue-300">
                                €{Math.round(logSummary.perTowerEur).toLocaleString()} / tw
                              </span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                €{Math.round(logSummary.projectTotalEur ?? 0).toLocaleString()} · {logSummary.supplierLabel}
                              </span>
                              {logSummary.isScopeChanged ? (
                                <Badge
                                  variant="outline"
                                  className="mt-0.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[9px] px-1.5 py-0 h-4"
                                  title={logSummary.updateStatusReason || undefined}
                                >
                                  WTG Changed ({logSummary.evaluatedProjectSize}→{project.qtyTowers})
                                </Badge>
                              ) : updatedDateLabel ? (
                                <span className="text-[9.5px] text-muted-foreground/80">
                                  Updated {updatedDateLabel}
                                </span>
                              ) : null}
                            </div>
                          );
                        }

                        if (logSummary.state === "single_quote" && logSummary.perTowerEur !== null) {
                          return (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="text-xs font-mono font-semibold text-foreground">
                                €{Math.round(logSummary.perTowerEur).toLocaleString()} / tw
                              </span>
                              <span className="text-[10px] text-muted-foreground truncate max-w-[145px]" title={logSummary.supplierLabel || undefined}>
                                {logSummary.supplierLabel} (Quote)
                              </span>
                              {logSummary.isScopeChanged ? (
                                <Badge
                                  variant="outline"
                                  className="mt-0.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[9px] px-1.5 py-0 h-4"
                                  title={logSummary.updateStatusReason || undefined}
                                >
                                  WTG Changed ({logSummary.evaluatedProjectSize}→{project.qtyTowers})
                                </Badge>
                              ) : updatedDateLabel ? (
                                <span className="text-[9.5px] text-muted-foreground/80">
                                  Updated {updatedDateLabel}
                                </span>
                              ) : null}
                            </div>
                          );
                        }

                        if (logSummary.state === "multi_quoted" && logSummary.minPerTowerEur !== null) {
                          return (
                            <div className="flex flex-col items-center gap-0.5">
                              <Badge
                                variant="outline"
                                className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] font-semibold"
                              >
                                Quoted ({logSummary.quotedOriginCount} origins)
                              </Badge>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                From €{Math.round(logSummary.minPerTowerEur).toLocaleString()} / tw
                              </span>
                              {logSummary.isScopeChanged ? (
                                <Badge
                                  variant="outline"
                                  className="mt-0.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 text-[9px] px-1.5 py-0 h-4"
                                  title={logSummary.updateStatusReason || undefined}
                                >
                                  WTG Changed ({logSummary.evaluatedProjectSize}→{project.qtyTowers})
                                </Badge>
                              ) : updatedDateLabel ? (
                                <span className="text-[9.5px] text-muted-foreground/80">
                                  Updated {updatedDateLabel}
                                </span>
                              ) : null}
                            </div>
                          );
                        }

                        if (logSummary.state === "pending") {
                          return (
                            <div className="flex flex-col items-center gap-1">
                              <Badge
                                variant="outline"
                                className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px] font-semibold"
                              >
                                Pending
                              </Badge>
                              <span className="text-[10px] text-muted-foreground">
                                {logSummary.supplierLabel
                                  ? logSummary.supplierLabel
                                  : `${logSummary.quotedOriginCount}/${logSummary.totalOriginCount} origins`}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div className="flex flex-col items-center gap-1">
                            <Badge variant="outline" className="text-muted-foreground border-dashed text-[10px]">
                              Unassigned
                            </Badge>
                            <span className="text-[10px] text-muted-foreground">—</span>
                          </div>
                        );
                      })()}
                    </TableCell>
                  </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>

        {/* Full View 360 Modal */}
        <Sheet open={!!selectedProject} onOpenChange={(open) => !open && setSelectedProject(null)}>
          <SheetContent className="w-[90vw] sm:max-w-[1200px] overflow-y-auto p-0 border-l">
            {selectedProject && (
              <div className="flex flex-col h-full">
                <div className="p-6 bg-muted/30 border-b">
                  <SheetHeader>
                    <div className="flex justify-between items-start">
                      <div>
                        <SheetTitle className="text-2xl flex items-center gap-2">
                          {selectedProject.projectName}
                        </SheetTitle>
                        <SheetDescription className="sr-only">
                          Details and requirements for conversion project {selectedProject.projectName}
                        </SheetDescription>
                      </div>

                    </div>
                  </SheetHeader>
                  
                  {/* MASTER SCHEDULE DETAILED INFO */}
                  {selectedProject.masterScheduleData && (
                    <div className="mt-6 p-4 bg-background border rounded-lg">
                      <h4 className="text-sm font-semibold mb-4 text-primary flex items-center gap-2">
                        <Building2 className="w-4 h-4" />
                        {t("conversion.projects.detail.title")}
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-8 text-sm">
                        {/* Group 1: General */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">{t("conversion.projects.detail.general")}</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Project ID</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.projectId || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">{t("conversion.projects.detail.status")}</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.projectStatus || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Responsible GSM</span>
                            <div className="flex items-center gap-2">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-border bg-background hover:bg-muted transition-colors cursor-pointer"
                                  >
                                    <User className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <span className="font-semibold text-foreground">
                                      {selectedProject.assignedGsm || "Unassigned"}
                                    </span>
                                    {selectedProject.gsmManualOverride ? (
                                      <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 bg-amber-500/10 text-amber-600 border-amber-500/30">
                                        Overruled
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="text-[9px] px-1 py-0 h-3.5 bg-muted text-muted-foreground">
                                        Country Rule
                                      </Badge>
                                    )}
                                    <ChevronDown className="h-3 w-3 text-muted-foreground/60 shrink-0" />
                                  </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="start" className="w-[210px]">
                                  <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                    Change Responsible GSM
                                  </div>
                                  {conversionMembers.map((m) => (
                                    <DropdownMenuItem
                                      key={m.id}
                                      onClick={() => handleOverrideGsm(selectedProject.id, m.name)}
                                      className="flex items-center justify-between text-xs cursor-pointer"
                                    >
                                      <span>{m.name}</span>
                                      {selectedProject.assignedGsm === m.name && (
                                        <Check className="h-3.5 w-3.5 text-primary" />
                                      )}
                                    </DropdownMenuItem>
                                  ))}
                                  {selectedProject.gsmManualOverride && (
                                    <>
                                      <div className="h-px bg-border my-1" />
                                      <DropdownMenuItem
                                        onClick={() => handleResetGsm(selectedProject.id)}
                                        className="text-xs text-muted-foreground hover:text-foreground cursor-pointer flex items-center gap-1.5"
                                      >
                                        <RotateCcw className="h-3 w-3" />
                                        Reset to Country Rule
                                      </DropdownMenuItem>
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Full Tower</span>
                            <span className="font-semibold text-foreground text-sm break-words">{selectedProject.towerModel || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-start border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider pt-0.5">Drawing No.</span>
                            {selectedProject.drawingSnapshot?.models && selectedProject.drawingSnapshot.models.length > 0 ? (
                              <div className="flex flex-col gap-1">
                                {(selectedProject.drawingSnapshot.models as RfqDrawingModelSnapshot[]).map((drw, dIdx) => (
                                  <div key={`${drw.towerCode}-${dIdx}`} className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono text-xs font-semibold text-[#0D3A6B] dark:text-blue-300">
                                      {formatDrawingEntryLabel(drw)}
                                    </span>
                                    {drw.statusLabel && (
                                      <Badge variant="outline" className="text-[9.5px] px-1.5 py-0 h-4 font-mono">
                                        {drw.statusLabel}
                                      </Badge>
                                    )}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground italic">Not available in Tower Catalog</span>
                            )}
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">{t("conversion.projects.detail.qty")}</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.qtyTowers} {selectedProject.qtyTowers === 1 ? t("conversion.projects.table.towers").slice(0, -1) : t("conversion.projects.table.towers")}</span>
                          </div>
                          
                          {/* CBAM Block for Conversion */}
                          {(() => {
                            const isTowerMfrOutsideEU = selectedProject.masterScheduleData.towerManufacturerRegion && selectedProject.masterScheduleData.towerManufacturerRegion !== "Europe" && selectedProject.masterScheduleData.towerManufacturerCountry !== "ES" && selectedProject.masterScheduleData.towerManufacturerCountry !== "DE" && selectedProject.masterScheduleData.towerManufacturerCountry !== "DK" && selectedProject.masterScheduleData.towerManufacturerCountry !== "PL" && selectedProject.masterScheduleData.towerManufacturerCountry !== "IT" && selectedProject.masterScheduleData.towerManufacturerCountry !== "PT";
                            const isCountryInsideEU = ["ES", "DE", "DK", "PL", "IT", "PT", "FR", "FI", "SE", "NL", "BE", "AT"].includes(selectedProject.masterScheduleData.country) || selectedProject.masterScheduleData.country === "Spain" || selectedProject.masterScheduleData.country === "Germany"; // simplified check
                            
                            // Let's use a simpler heuristic for EU: The classification logic might have already figured it out.
                            // But we'll just check if the tower manufacturer is outside Europe, and the project is in Europe.
                            const euCountries = ["Spain", "Germany", "Denmark", "Poland", "Italy", "Portugal", "France", "Finland", "Sweden", "Netherlands", "Belgium", "Austria"];
                            const isFactoryOutsideEU = selectedProject.masterScheduleData.towerManufacturerCountry && !euCountries.includes(selectedProject.masterScheduleData.towerManufacturerCountry);
                            const isProjectInsideEU = euCountries.includes(selectedProject.masterScheduleData.country);
                            
                            if (isFactoryOutsideEU && isProjectInsideEU) {
                              const pKey = selectedProject.masterScheduleData.projectKey;
                              const isEditing = pKey in cbamEditing;
                              const currentVal = selectedProject.masterScheduleData.conversionCbamCost ?? "";
                              
                              return (
                                <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                                  <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider text-primary">CBAM Cost (€)</span>
                                  <Input 
                                    className="h-7 text-[12px] px-2 py-0 w-32 bg-white"
                                    placeholder="Total Cost"
                                    value={isEditing ? cbamEditing[pKey] : currentVal}
                                    onFocus={() => setCbamEditing(prev => ({ ...prev, [pKey]: currentVal.toString() }))}
                                    onChange={(e) => setCbamEditing(prev => ({ ...prev, [pKey]: e.target.value }))}
                                    onBlur={() => {
                                      const val = cbamEditing[pKey];
                                      if (val !== undefined && val !== currentVal.toString()) {
                                        handleCbamSave(pKey, val);
                                      }
                                      setCbamEditing(prev => { const n = {...prev}; delete n[pKey]; return n; });
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') e.currentTarget.blur();
                                    }}
                                  />
                                </div>
                              );
                            }
                            return null;
                          })()}
                        </div>

                        {/* Group 2: Fechas */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">{t("conversion.projects.detail.schedule")}</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Order Intake</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.orderIntakeDate)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">AC Install Start</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.acInstallationStart)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Install Start</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.installationStartDate)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Inst Hybrid Twr</span>
                            <span className="font-semibold text-foreground text-sm">{formatDate(selectedProject.masterScheduleData.instHybridTower)}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Milestone</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.milestone || '-'}</span>
                          </div>
                        </div>

                        {/* Group 3: Fabricación */}
                        <div className="flex flex-col">
                          <h5 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 border-b pb-2">{t("conversion.projects.detail.mfg")}</h5>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Manufacturer</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturer || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Country</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturerCountry || '-'}</span>
                          </div>
                          <div className="grid grid-cols-[110px_1fr] gap-2 items-center border-b border-muted/20 py-2.5">
                            <span className="text-[10px] text-muted-foreground font-medium uppercase tracking-wider">Region</span>
                            <span className="font-semibold text-foreground text-sm">{selectedProject.masterScheduleData.towerManufacturerRegion || '-'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}



                </div>

                <div className="p-6 grid grid-cols-1 md:grid-cols-4 gap-6 flex-1 bg-background">
                  
                  {/* Conversion Module Panel */}
                  {(() => {
                    const awardedRfqs = (rfqs || []).filter((r: any) => r.project === selectedProject.projectName && r.status === "Adjudicado");
                    const assignedTowers = awardedRfqs.reduce((acc: number, r: any) => acc + (r.qty || 0), 0);
                    const isFullyCovered = assignedTowers >= selectedProject.qtyTowers;
                    
                    return (
                      <Card className="border-primary/20 shadow-sm">
                        <CardHeader className="pb-3 border-b bg-primary/5">
                          <CardTitle className="text-sm font-semibold text-primary flex items-center justify-between">
                            Conversion
                            <SupplyStatusBadge status={isFullyCovered ? "Cubierto" : (assignedTowers > 0 ? "En progreso" : "Sin asignar")} />
                          </CardTitle>
                          <p className="text-xs text-muted-foreground mt-1">{t("conversion.projects.detail.req")} {selectedProject.qtyTowers} towers</p>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-3">
                          {awardedRfqs.length > 0 ? (
                            awardedRfqs.map((rfq: any, i: number) => {
                              const steelContracts = selectedProject.steelAssignments || [];
                              const flangesContracts = selectedProject.flangesAssignments || [];

                              const rfqSteelBom = rfq.consolidatedBOM?.find((b: any) => b.type === 'steel');
                              const rfqFlangesBom = rfq.consolidatedBOM?.find((b: any) => b.type === 'flanges');
                              
                              const appliedSteelContract = rfqSteelBom?.assignedContractId;
                              const appliedFlangesContract = rfqFlangesBom?.assignedContractId;

                              const steelDiscrepancy = appliedSteelContract && !steelContracts.some((c: any) => c.contractId === appliedSteelContract);
                              const flangesDiscrepancy = appliedFlangesContract && !flangesContracts.some((c: any) => c.contractId === appliedFlangesContract);

                              return (
                                <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                                  <div className="flex justify-between items-start">
                                    <div className="flex flex-col">
                                      <span className="text-sm font-bold flex items-center gap-1.5">
                                        {rfq.manufacturer}
                                      </span>
                                      <span className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                        <Building2 className="w-3 h-3" />
                                        RFQ ID: {rfq.id}
                                      </span>
                                    </div>
                                    <span className="text-xs text-primary bg-primary/10 px-2 py-0.5 rounded-full mt-0.5 whitespace-nowrap">
                                      {rfq.qty} towers
                                    </span>
                                  </div>
                                  <div className="flex flex-col gap-2 mt-2">
                                    <div className="mt-1 mb-2 bg-primary/5 border border-primary/10 rounded-md p-3 flex flex-col gap-1.5">
                                      <span className="text-[10px] font-semibold text-primary uppercase tracking-wider border-b border-primary/20 pb-1">Supply Traceability (Applied)</span>
                                      
                                      <div className="flex flex-col gap-1 mt-1 text-xs text-foreground/80">
                                        <div className="flex justify-between items-center pl-2">
                                          <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-blue-500/50"></span>Steel:</span>
                                          <div className="flex items-center gap-1">
                                            {steelDiscrepancy && <span title="Discrepancy: The applied contract was not assigned to this project by Procurement"><AlertTriangle className="w-3 h-3 text-destructive" /></span>}
                                            <span className={`font-mono text-[10px] text-right ${steelDiscrepancy ? 'text-destructive font-bold' : ''}`}>
                                              {appliedSteelContract || t("conversion.badge.unassigned")}
                                            </span>
                                          </div>
                                        </div>
                                        <div className="flex justify-between items-center pl-2">
                                          <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-500/50"></span>Flanges:</span>
                                          <div className="flex items-center gap-1">
                                            {flangesDiscrepancy && <span title="Discrepancy: The applied contract was not assigned to this project by Procurement"><AlertTriangle className="w-3 h-3 text-destructive" /></span>}
                                            <span className={`font-mono text-[10px] text-right ${flangesDiscrepancy ? 'text-destructive font-bold' : ''}`}>
                                              {appliedFlangesContract || t("conversion.badge.unassigned")}
                                            </span>
                                          </div>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <div className="flex flex-col items-center justify-center py-6 text-center border-2 border-dashed border-muted rounded-md bg-muted/20">
                              <CircleOff className="w-6 h-6 text-muted-foreground/50 mb-2" />
                              <span className="text-xs text-muted-foreground">{t("conversion.projects.detail.emptyRfq")}</span>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })()}
                  
                  {/* Steel Module Panel */}
                  <Card className="border-blue-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-blue-500/5">
                      <CardTitle className="text-sm font-semibold text-blue-600 dark:text-blue-400 flex items-center justify-between">
                        Steel & Plates
                        <SupplyStatusBadge status={selectedProject.steelStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">{t("conversion.projects.detail.req")} {selectedProject.steelRequiredT?.toLocaleString()} tons</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.steelAssignments?.length > 0 ? (
                        selectedProject.steelAssignments.map((a: any, i: number) => {
                          const basePrice = Number(a.contractDetails?.currencies?.[0]?.basePrice) || 0;
                          const surcharges = a.contractDetails?.surcharges?.reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0) || 0;
                          const freight = Number(a.contractDetails?.specificLogistics?.freightCost) || 0;
                          const unitCost = basePrice + surcharges + freight;
                          const totalCost = unitCost * (a.assignedQty || 0);

                          return (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-start">
                              <div className="flex flex-col">
                                <span className="text-sm font-bold flex items-center gap-1.5 break-all">
                                  {a.contractDetails?.contractName || a.contractId}
                                </span>
                                <span className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                  <Building2 className="w-3 h-3" />
                                  {a.contractDetails?.supplierName || a.supplierName}
                                  {a.contractDetails?.supplierCountry && (
                                    <span>({a.contractDetails.supplierCountry})</span>
                                  )}
                                </span>
                              </div>
                              <span className="text-xs text-blue-700 bg-blue-100 dark:text-blue-300 dark:bg-blue-900/50 px-2 py-0.5 rounded-full mt-0.5">
                                {a.assignedQty?.toLocaleString()} t
                              </span>
                            </div>
                            <div className="flex flex-col gap-2 mt-2">
                              {a.contractDetails && (
                                <>
                                  {/* COST BREAKDOWN (MOST PROMINENT) */}
                                  <div className="mt-1 mb-2 bg-blue-500/10 dark:bg-blue-500/10 border border-blue-500/20 rounded-md p-3 flex flex-col gap-1.5">
                                    <span className="text-[10px] font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wider border-b border-blue-500/20 pb-1">Estimated Assigned Cost</span>
                                    
                                    <div className="flex flex-col gap-1 mt-1 text-xs text-foreground/80">
                                      <span className="font-semibold text-[10px] uppercase text-blue-700/80 dark:text-blue-400/80 mb-0.5">Breakdown per Ton:</span>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-blue-500/50"></span>Base Price:</span>
                                        <span className="font-mono">{basePrice.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / t</span>
                                      </div>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-blue-500/50"></span>Total Surcharges:</span>
                                        <span className="font-mono">{surcharges.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / t</span>
                                      </div>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-blue-500/50"></span>Freight:</span>
                                        <span className="font-mono">{freight.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / t</span>
                                      </div>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-blue-500/20">
                                      <span className="text-xs font-semibold text-foreground/90">= Total Unit Cost:</span>
                                      <span className="text-xs font-mono font-bold text-blue-700 dark:text-blue-400">{unitCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / t</span>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-blue-500/20">
                                      <span className="text-sm font-bold text-blue-700 dark:text-blue-400">Batch Total ({a.assignedQty?.toLocaleString()} t)</span>
                                      <span className="text-sm font-mono font-bold text-blue-700 dark:text-blue-400">{totalCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'}</span>
                                    </div>
                                  </div>

                                  {/* PROJECT COSTS AND LOGISTICS (TOP LEVEL) */}
                                  <div className="flex flex-col gap-3 pt-1">
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 flex items-center justify-between border-b border-border/30 pb-0.5">
                                        <span>Prices & Surcharges</span>
                                        <span>{a.contractDetails.primaryCurrency}</span>
                                      </span>
                                      <div className="flex flex-col gap-1 text-muted-foreground">
                                        {a.contractDetails.currencies?.length > 0 ? a.contractDetails.currencies.map((p: any, idx: number) => (
                                          <div key={idx} className="flex justify-between">
                                            <span>{p.type || 'Base Price'}</span>
                                            <span className="font-mono text-foreground">{p.basePrice || 0} {p.currency} / t</span>
                                          </div>
                                        )) : <span>No registered prices</span>}
                                        {a.contractDetails.surcharges?.length > 0 && a.contractDetails.surcharges.map((s: any, idx: number) => (
                                          <div key={`s-${idx}`} className="flex justify-between text-[9px]">
                                            <span>Surcharge: {s.type || s.description}</span>
                                            <span className="font-mono">{s.isIndexed ? `Index: ${s.indexSource}` : `${s.amount} ${s.currency}`}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                    
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 border-b border-border/30 pb-0.5">Logistics for this Project</span>
                                      <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                                        <div className="flex flex-col">
                                          <span>Freight: <span className="text-foreground">{a.contractDetails.specificLogistics?.freightCost ? `€ ${a.contractDetails.specificLogistics.freightCost}` : 'Included / N/A'}</span></span>
                                          <span>Transit: <span className="text-foreground">{a.contractDetails.specificLogistics?.transitTimeWeeks || 0} wks</span></span>
                                        </div>
                                        <div className="flex flex-col">
                                          <span>MOQ: <span className="text-foreground">{a.contractDetails.specificLogistics?.moqT || 0} t</span></span>
                                          <span>Cut-off: <span className="text-foreground">{a.contractDetails.orderCutOffDate || '-'}</span></span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <Accordion type="single" collapsible className="w-full mt-2 pt-1 border-t border-border/30">
                                    <AccordionItem value="tech-details" className="border-b-0">
                                      <AccordionTrigger className="text-[10px] py-1.5 hover:no-underline text-foreground/70">Master Contract Details</AccordionTrigger>
                                      <AccordionContent className="pb-1">
                                        <div className="grid grid-cols-2 gap-x-2 gap-y-3 pt-1 text-[10px] text-muted-foreground bg-black/5 dark:bg-white/5 p-2 rounded">
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Validity</span>
                                            <span className="flex flex-col mt-0.5">
                                              <span>From: {a.contractDetails.validFrom ? new Date(a.contractDetails.validFrom).toLocaleDateString('en-GB') : '-'}</span>
                                              <span>To: {a.contractDetails.validUntil ? new Date(a.contractDetails.validUntil).toLocaleDateString('en-GB') : '-'}</span>
                                            </span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Global Incoterm</span>
                                            <span>{a.contractDetails.globalIncoterm || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Contract Capacity</span>
                                            <span>{a.contractDetails.targetVolumeT?.toLocaleString() || '-'} t</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Payment</span>
                                            <span className="truncate" title={a.contractDetails.paymentTerms || '-'}>{a.contractDetails.paymentTerms || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Available (Global)</span>
                                            <span>{((a.contractDetails.targetVolumeT || 0) - (a.contractDetails.consumedVolumeT || 0)).toLocaleString()} t</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Base Currency</span>
                                            <span>{a.contractDetails.primaryCurrency || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Production Time</span>
                                            <span>{a.contractDetails.productionTimeWeeks || 0} weeks</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Steel types</span>
                                            <span>{a.contractDetails.plateConditions?.steelGrades?.join(', ') || '-'}</span>
                                          </div>
                                          
                                          <div className="col-span-2 pt-1 mt-1 border-t border-border/30">
                                            <span className="font-semibold text-foreground/80 mb-1 block">Plate Limits</span>
                                            <div className="grid grid-cols-2 gap-2">
                                              <div className="flex flex-col">
                                                <span>Thickness: {a.contractDetails.plateConditions?.minThickness || 0} - {a.contractDetails.plateConditions?.maxThickness || 0} mm</span>
                                                <span>Max width: {a.contractDetails.plateConditions?.maxWidth || 0} mm</span>
                                              </div>
                                              <div className="flex flex-col">
                                                <span>Max length: {a.contractDetails.plateConditions?.maxLength || 0} mm</span>
                                                <span>Max weight: {a.contractDetails.plateConditions?.maxWeight || 0} t</span>
                                              </div>
                                            </div>
                                          </div>
                                          
                                          <div className="col-span-2 pt-1 mt-1 border-t border-border/30">
                                            <span className="font-semibold text-foreground/80 mb-1 block">Additional Conditions</span>
                                            <p className="whitespace-pre-wrap">{a.contractDetails.additionalConditions || 'None'}</p>
                                          </div>
                                        </div>

                                        </AccordionContent>
                                      </AccordionItem>
                                    </Accordion>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">{t("conversion.projects.detail.emptySteel")}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Flanges Module Panel */}
                  <Card className="border-emerald-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-emerald-500/5">
                      <CardTitle className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 flex items-center justify-between">
                        Flanges
                        <SupplyStatusBadge status={selectedProject.flangesStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">{t("conversion.projects.detail.req")} {selectedProject.flangesRequiredSets?.toLocaleString()} towers</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.flangesAssignments?.length > 0 ? (
                        selectedProject.flangesAssignments.map((a: any, i: number) => {
                          const basePrice = Number(a.contractDetails?.currencies?.[0]?.basePrice) || 0;
                          const surcharges = a.contractDetails?.surcharges?.reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0) || 0;
                          const freight = Number(a.contractDetails?.specificLogistics?.freightCost) || 0;
                          const unitCost = basePrice + surcharges + freight;
                          const totalCost = unitCost * (a.assignedQty || 0);

                          return (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-start">
                              <div className="flex flex-col">
                                <span className="text-sm font-bold flex items-center gap-1.5 break-all">
                                  {a.contractDetails?.contractName || a.contractId}
                                </span>
                                <span className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                  <Building2 className="w-3 h-3" />
                                  {a.contractDetails?.supplierName || a.supplierName}
                                  {a.contractDetails?.supplierCountry && (
                                    <span>({a.contractDetails.supplierCountry})</span>
                                  )}
                                </span>
                              </div>
                              <span className="text-xs text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-900/50 px-2 py-0.5 rounded-full mt-0.5">
                                {a.assignedQty?.toLocaleString()} towers
                              </span>
                            </div>

                            <div className="flex flex-col gap-2 mt-2">
                              {a.contractDetails && (
                                <>
                                  {/* COST BREAKDOWN (MOST PROMINENT) */}
                                  <div className="mt-1 mb-2 bg-emerald-500/10 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-md p-3 flex flex-col gap-1.5">
                                    <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider border-b border-emerald-500/20 pb-1">Estimated Assigned Cost</span>
                                    
                                    <div className="flex flex-col gap-1 mt-1 text-xs text-foreground/80">
                                      <span className="font-semibold text-[10px] uppercase text-emerald-700/80 dark:text-emerald-400/80 mb-0.5">Breakdown per Set:</span>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-500/50"></span>Base Price:</span>
                                        <span className="font-mono">{basePrice.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                      </div>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-500/50"></span>Total Surcharges:</span>
                                        <span className="font-mono">{surcharges.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                      </div>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-emerald-500/50"></span>Freight:</span>
                                        <span className="font-mono">{freight.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                      </div>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-emerald-500/20">
                                      <span className="text-xs font-semibold text-foreground/90">= Total Unit Cost:</span>
                                      <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">{unitCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-emerald-500/20">
                                      <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Batch Total ({a.assignedQty?.toLocaleString()} towers)</span>
                                      <span className="text-sm font-mono font-bold text-emerald-700 dark:text-emerald-400">{totalCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'}</span>
                                    </div>
                                  </div>

                                  {/* PROJECT COSTS AND LOGISTICS (TOP LEVEL) */}
                                  <div className="flex flex-col gap-3 pt-1">
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 flex items-center justify-between border-b border-border/30 pb-0.5">
                                        <span>Prices & Surcharges</span>
                                        <span>{a.contractDetails.primaryCurrency}</span>
                                      </span>
                                      <div className="flex flex-col gap-1 text-muted-foreground">
                                        {a.contractDetails.currencies?.length > 0 ? a.contractDetails.currencies.map((p: any, idx: number) => (
                                          <div key={idx} className="flex justify-between">
                                            <span>{p.type || 'Base Price'}</span>
                                            <span className="font-mono text-foreground">{p.basePrice || 0} {p.currency} / set</span>
                                          </div>
                                        )) : <span>No registered prices</span>}
                                        {a.contractDetails.surcharges?.length > 0 && a.contractDetails.surcharges.map((s: any, idx: number) => (
                                          <div key={`s-${idx}`} className="flex justify-between text-[9px]">
                                            <span>Surcharge: {s.type || s.description}</span>
                                            <span className="font-mono">{s.isIndexed ? `Index: ${s.indexSource}` : `${s.amount} ${s.currency}`}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                    
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 border-b border-border/30 pb-0.5">Logistics for this Project</span>
                                      <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                                        <div className="flex flex-col">
                                          <span>Freight: <span className="text-foreground">{a.contractDetails.specificLogistics?.freightCost ? `€ ${a.contractDetails.specificLogistics.freightCost}` : 'Included / N/A'}</span></span>
                                          <span>Transit: <span className="text-foreground">{a.contractDetails.specificLogistics?.transitTimeWeeks || 0} wks</span></span>
                                        </div>
                                        <div className="flex flex-col">
                                          <span>MOQ: <span className="text-foreground">{a.contractDetails.specificLogistics?.moqT || 0} {t("conversion.projects.table.towers")}</span></span>
                                          <span>Cut-off: <span className="text-foreground">{a.contractDetails.orderCutOffDate || '-'}</span></span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <Accordion type="single" collapsible className="w-full mt-2 pt-1 border-t border-border/30">
                                    <AccordionItem value="tech-details" className="border-b-0">
                                      <AccordionTrigger className="text-[10px] py-1.5 hover:no-underline text-foreground/70">Master Contract Details</AccordionTrigger>
                                      <AccordionContent className="pb-1">
                                        <div className="grid grid-cols-2 gap-x-2 gap-y-3 pt-1 text-[10px] text-muted-foreground bg-black/5 dark:bg-white/5 p-2 rounded">
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Validity</span>
                                            <span className="flex flex-col mt-0.5">
                                              <span>From: {a.contractDetails.validFrom ? new Date(a.contractDetails.validFrom).toLocaleDateString('en-GB') : '-'}</span>
                                              <span>To: {a.contractDetails.validUntil ? new Date(a.contractDetails.validUntil).toLocaleDateString('en-GB') : '-'}</span>
                                            </span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Global Incoterm</span>
                                            <span>{a.contractDetails.globalIncoterm || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Contract Capacity</span>
                                            <span>{a.contractDetails.targetVolumeT?.toLocaleString() || '-'} {t("conversion.projects.table.towers")}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Payment</span>
                                            <span className="truncate" title={a.contractDetails.paymentTerms || '-'}>{a.contractDetails.paymentTerms || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Available (Global)</span>
                                            <span>{((a.contractDetails.targetVolumeT || 0) - (a.contractDetails.consumedVolumeT || 0)).toLocaleString()} {t("conversion.projects.table.towers")}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Base Currency</span>
                                            <span>{a.contractDetails.primaryCurrency || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Production Time</span>
                                            <span>{a.contractDetails.productionTimeWeeks || 0} weeks</span>
                                          </div>
                                          <div className="col-span-2 pt-1 mt-1 border-t border-border/30">
                                            <span className="font-semibold text-foreground/80 mb-1 block">Additional Conditions</span>
                                            <p className="whitespace-pre-wrap">{a.contractDetails.additionalConditions || 'None'}</p>
                                          </div>
                                        </div>
                                      </AccordionContent>
                                    </AccordionItem>
                                  </Accordion>
                                </>
                              )}
                            </div>
                          </div>
                          );
                        })
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">{t("conversion.projects.detail.emptyFlanges")}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Internals Module Panel */}
                  <Card className="border-amber-500/20 shadow-sm">
                    <CardHeader className="pb-3 border-b bg-amber-500/5">
                      <CardTitle className="text-sm font-semibold text-amber-600 dark:text-amber-400 flex items-center justify-between">
                        Internals
                        <SupplyStatusBadge status={selectedProject.internalsStatus} />
                      </CardTitle>
                      <p className="text-xs text-muted-foreground mt-1">{t("conversion.projects.detail.req")} {selectedProject.internalsRequiredSets?.toLocaleString()} towers</p>
                    </CardHeader>
                    <CardContent className="pt-4 space-y-3">
                      {selectedProject.internalsAssignments?.length > 0 ? (
                        selectedProject.internalsAssignments.map((a: any, i: number) => {
                          const surcharges = a.contractDetails?.surcharges?.reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0) || 0;
                          const freight = Number(a.contractDetails?.specificLogistics?.freightCost) || 0;
                          
                          // Calculate base price from BOM components
                          const towerBOM = selectedProject.towerBOM || [];
                          let calculatedBasePrice = 0;
                          const componentBreakdown: { name: string, qty: number, unit: string, unitPrice: number, total: number, currency: string }[] = [];

                          if (towerBOM.length > 0 && a.contractDetails?.currencies) {
                            towerBOM.forEach((bomItem: any) => {
                              // Find matching price in contract
                              const priceMatch = a.contractDetails.currencies.find((c: any) => c.componentName === bomItem.name);
                              const unitPrice = priceMatch ? Number(priceMatch.basePrice) : 0;
                              const currency = priceMatch ? priceMatch.currency : (a.contractDetails.primaryCurrency || 'EUR');
                              const total = unitPrice * bomItem.qty;
                              calculatedBasePrice += total;
                              
                              componentBreakdown.push({
                                name: bomItem.name,
                                qty: bomItem.qty,
                                unit: bomItem.unit || 'ud',
                                unitPrice,
                                total,
                                currency
                              });
                            });
                          } else {
                            // Fallback to old behavior if no BOM or components
                            calculatedBasePrice = Number(a.contractDetails?.currencies?.[0]?.basePrice) || 0;
                          }

                          const unitCost = calculatedBasePrice + surcharges + freight;
                          const totalCost = unitCost * (a.assignedQty || 0);

                          return (
                          <div key={i} className="flex flex-col gap-1 p-3 rounded-md bg-muted/50 border">
                            <div className="flex justify-between items-start">
                              <div className="flex flex-col">
                                <span className="text-sm font-bold flex items-center gap-1.5 break-all">
                                  {a.contractDetails?.contractName || a.contractId}
                                </span>
                                <span className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                                  <Building2 className="w-3 h-3" />
                                  {a.contractDetails?.supplierName || a.supplierName}
                                  {a.contractDetails?.supplierCountry && (
                                    <span>({a.contractDetails.supplierCountry})</span>
                                  )}
                                </span>
                              </div>
                              <span className="text-xs text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-900/50 px-2 py-0.5 rounded-full mt-0.5">
                                {a.assignedQty?.toLocaleString()} towers
                              </span>
                            </div>

                            <div className="flex flex-col gap-2 mt-2">
                              {a.contractDetails && (
                                <>
                                  {/* COST BREAKDOWN (MOST PROMINENT) */}
                                  <div className="mt-1 mb-2 bg-amber-500/10 dark:bg-amber-500/10 border border-amber-500/20 rounded-md p-3 flex flex-col gap-1.5">
                                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider border-b border-amber-500/20 pb-1">Estimated Assigned Cost</span>
                                    
                                    <div className="flex flex-col gap-1 mt-1 text-xs text-foreground/80">
                                      <span className="font-semibold text-[10px] uppercase text-amber-700/80 dark:text-amber-400/80 mb-0.5">Tower BOM (Components):</span>
                                      
                                      {componentBreakdown.length > 0 ? (
                                        <div className="flex flex-col gap-1 mb-2 mt-2">
                                          <div className="grid grid-cols-[1fr_3fr_1fr_0.5fr] gap-2 items-start px-2 pb-1 border-b border-amber-500/20 text-[9px] font-bold text-amber-700/80 dark:text-amber-400/80 uppercase tracking-wider">
                                            <span>Qty</span>
                                            <span>Component</span>
                                            <span className="text-right">Price</span>
                                            <span className="text-right">Cur</span>
                                          </div>
                                          {componentBreakdown.map((comp, idx) => (
                                            <div key={idx} className="grid grid-cols-[1fr_3fr_1fr_0.5fr] gap-2 items-start px-2 py-1 text-[10px] hover:bg-amber-500/5 rounded transition-colors">
                                              <span className="font-mono text-muted-foreground whitespace-nowrap">{comp.qty} {comp.unit}</span>
                                              <span className="font-medium text-foreground/80 break-words leading-tight">{comp.name}</span>
                                              <span className="font-mono text-muted-foreground text-right">{comp.total?.toLocaleString() ?? 0}</span>
                                              <span className="font-mono text-muted-foreground text-right">{comp.currency}</span>
                                            </div>
                                          ))}
                                          <div className="flex justify-between items-center pl-2 pt-2 mt-1 border-t border-amber-500/20">
                                            <span className="font-semibold text-[10px] text-amber-700/90 dark:text-amber-400/90 uppercase tracking-wider">Components Subtotal:</span>
                                            <span className="font-mono font-medium">{calculatedBasePrice.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex justify-between items-center pl-2">
                                          <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-amber-500/50"></span>Base Price:</span>
                                          <span className="font-mono">{calculatedBasePrice.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                        </div>
                                      )}

                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-amber-500/50"></span>Total Surcharges:</span>
                                        <span className="font-mono">{surcharges.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                      </div>
                                      <div className="flex justify-between items-center pl-2">
                                        <span className="flex items-center gap-1.5"><span className="w-1 h-1 rounded-full bg-amber-500/50"></span>Freight:</span>
                                        <span className="font-mono">{freight.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                      </div>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-amber-500/20">
                                      <span className="text-xs font-semibold text-foreground/90">= Total Unit Cost:</span>
                                      <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400">{unitCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'} / set</span>
                                    </div>
                                    <div className="flex justify-between items-center mt-1 pt-1.5 border-t border-amber-500/20">
                                      <span className="text-sm font-bold text-amber-700 dark:text-amber-400">Batch Total ({a.assignedQty?.toLocaleString()} towers)</span>
                                      <span className="text-sm font-mono font-bold text-amber-700 dark:text-amber-400">{totalCost.toLocaleString()} {a.contractDetails.primaryCurrency || 'EUR'}</span>
                                    </div>
                                  </div>

                                  {/* PROJECT COSTS AND LOGISTICS (TOP LEVEL) */}
                                  <div className="flex flex-col gap-3 pt-1">
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 flex items-center justify-between border-b border-border/30 pb-0.5">
                                        <span>Prices & Surcharges</span>
                                        <span>{a.contractDetails.primaryCurrency}</span>
                                      </span>
                                      <div className="flex flex-col gap-1 text-muted-foreground">
                                        {a.contractDetails.currencies?.length > 0 ? a.contractDetails.currencies.map((p: any, idx: number) => (
                                          <div key={idx} className="flex justify-between">
                                            <span>{p.type || 'Base Price'}</span>
                                            <span className="font-mono text-foreground">{p.basePrice || 0} {p.currency} / set</span>
                                          </div>
                                        )) : <span>No registered prices</span>}
                                        {a.contractDetails.surcharges?.length > 0 && a.contractDetails.surcharges.map((s: any, idx: number) => (
                                          <div key={`s-${idx}`} className="flex justify-between text-[9px]">
                                            <span>Surcharge: {s.type || s.description}</span>
                                            <span className="font-mono">{s.isIndexed ? `Index: ${s.indexSource}` : `${s.amount} ${s.currency}`}</span>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                    
                                    <div className="text-[10px] flex flex-col gap-1.5">
                                      <span className="font-semibold text-foreground/80 border-b border-border/30 pb-0.5">Logistics for this Project</span>
                                      <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                                        <div className="flex flex-col">
                                          <span>Freight: <span className="text-foreground">{a.contractDetails.specificLogistics?.freightCost ? `€ ${a.contractDetails.specificLogistics.freightCost}` : 'Included / N/A'}</span></span>
                                          <span>Transit: <span className="text-foreground">{a.contractDetails.specificLogistics?.transitTimeWeeks || 0} wks</span></span>
                                        </div>
                                        <div className="flex flex-col">
                                          <span>MOQ: <span className="text-foreground">{a.contractDetails.specificLogistics?.moqT || 0} {t("conversion.projects.table.towers")}</span></span>
                                          <span>Cut-off: <span className="text-foreground">{a.contractDetails.orderCutOffDate || '-'}</span></span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                  
                                  <Accordion type="single" collapsible className="w-full mt-2 pt-1 border-t border-border/30">
                                    <AccordionItem value="tech-details" className="border-b-0">
                                      <AccordionTrigger className="text-[10px] py-1.5 hover:no-underline text-foreground/70">Master Contract Details</AccordionTrigger>
                                      <AccordionContent className="pb-1">
                                        <div className="grid grid-cols-2 gap-x-2 gap-y-3 pt-1 text-[10px] text-muted-foreground bg-black/5 dark:bg-white/5 p-2 rounded">
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Validity</span>
                                            <span className="flex flex-col mt-0.5">
                                              <span>From: {a.contractDetails.validFrom ? new Date(a.contractDetails.validFrom).toLocaleDateString('en-GB') : '-'}</span>
                                              <span>To: {a.contractDetails.validUntil ? new Date(a.contractDetails.validUntil).toLocaleDateString('en-GB') : '-'}</span>
                                            </span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Global Incoterm</span>
                                            <span>{a.contractDetails.globalIncoterm || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Contract Capacity</span>
                                            <span>{a.contractDetails.targetVolumeT?.toLocaleString() || '-'} {t("conversion.projects.table.towers")}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Payment</span>
                                            <span className="truncate" title={a.contractDetails.paymentTerms || '-'}>{a.contractDetails.paymentTerms || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Available (Global)</span>
                                            <span>{((a.contractDetails.targetVolumeT || 0) - (a.contractDetails.consumedVolumeT || 0)).toLocaleString()} {t("conversion.projects.table.towers")}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Base Currency</span>
                                            <span>{a.contractDetails.primaryCurrency || '-'}</span>
                                          </div>
                                          <div className="flex flex-col">
                                            <span className="font-semibold text-foreground/80">Production Time</span>
                                            <span>{a.contractDetails.productionTimeWeeks || 0} weeks</span>
                                          </div>
                                          <div className="col-span-2 pt-1 mt-1 border-t border-border/30">
                                            <span className="font-semibold text-foreground/80 mb-1 block">Additional Conditions</span>
                                            <p className="whitespace-pre-wrap">{a.contractDetails.additionalConditions || 'None'}</p>
                                          </div>
                                        </div>
                                      </AccordionContent>
                                    </AccordionItem>
                                  </Accordion>
                                </>
                              )}
                            </div>
                          </div>
                          );
                        })
                      ) : (
                        <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 bg-muted/20 rounded-md border border-dashed">
                          <CircleOff className="w-6 h-6" />
                          <span className="text-xs">{t("conversion.projects.detail.emptyInternals")}</span>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Tower Log Cost Panel */}
                  {(() => {
                    const awardedRfqsForDetail = (rfqs || []).filter(
                      (r: any) => r.project === selectedProject.projectName && r.status === "Adjudicado"
                    );
                    const detailLog = resolveProjectTowerLogCost({
                      projectName: selectedProject.projectName,
                      projectCode: selectedProject.sapId || selectedProject.projectCode || selectedProject.psp,
                      psp: selectedProject.psp,
                      sapId: selectedProject.sapId,
                      qtyTowers: Number(selectedProject.qtyTowers) || 1,
                      awardedRfqs: awardedRfqsForDetail,
                      evaluations: logisticsRequests as TowerLogisticsRequestSummary[],
                    });
                    const portalHref = `/portal/logistics?project=${encodeURIComponent(selectedProject.projectName)}`;

                    return (
                      <Card className="border-t-4 border-t-[#0D3A6B]">
                        <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                          <div>
                            <CardTitle className="text-base flex items-center gap-2">
                              <Truck className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400" />
                              <span>Tower Log Cost</span>
                              {detailLog.state === "assigned" ? (
                                <Badge variant="outline" className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                  Assigned ({detailLog.supplierLabel})
                                </Badge>
                              ) : detailLog.state === "multi_quoted" || detailLog.state === "single_quote" ? (
                                <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                  Quoted ({detailLog.quotedOriginCount}/{detailLog.totalOriginCount} origins)
                                </Badge>
                              ) : detailLog.state === "pending" ? (
                                <Badge variant="outline" className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
                                  Pending
                                </Badge>
                              ) : (
                                <Badge variant="outline" className="text-muted-foreground border-dashed text-[10px]">
                                  Not requested
                                </Badge>
                              )}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground mt-1">
                              Heavy transport logistics costs quoted by Nordex Logistics per factory origin.
                              {formatTowerLogDateDmy(detailLog.lastUpdatedAt)
                                ? ` Last updated ${formatTowerLogDateDmy(detailLog.lastUpdatedAt)}.`
                                : ""}
                            </p>
                            {detailLog.isScopeChanged && detailLog.updateStatusReason && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-300 font-medium mt-1">
                                ⚠ {detailLog.updateStatusReason}
                              </p>
                            )}
                          </div>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-xs gap-1.5"
                            onClick={() => window.open(portalHref, "_blank", "noopener,noreferrer")}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Logistics Portal
                          </Button>
                        </CardHeader>
                        <CardContent>
                          {detailLog.items.length === 0 ? (
                            <div className="flex flex-col items-center justify-center p-5 text-muted-foreground gap-1.5 bg-muted/20 rounded-md border border-dashed">
                              <Truck className="w-5 h-5 opacity-60" />
                              <span className="text-xs">No TOWER LOG evaluation requested yet for this project.</span>
                            </div>
                          ) : (
                            <div className="overflow-x-auto rounded-md border">
                              <table className="w-full text-xs text-left border-collapse">
                                <thead>
                                  <tr className="bg-muted/50 border-b text-muted-foreground text-[11px]">
                                    <th className="py-2 px-3 font-semibold">Origin Factory</th>
                                    <th className="py-2 px-3 font-semibold">Route (POL → POD)</th>
                                    <th className="py-2 px-3 font-semibold">Mode</th>
                                    <th className="py-2 px-3 font-semibold text-right">Cost / Tower (EUR)</th>
                                    <th className="py-2 px-3 font-semibold text-right">Project Total (EUR)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y">
                                  {detailLog.items.map((item) => {
                                    const perTwEur = convertLogisticsAmountToEur(
                                      item.pricePerTower,
                                      detailLog.currency,
                                      detailLog.exchangeRateToEur
                                    );
                                    const totalEur = convertLogisticsAmountToEur(
                                      item.projectTotal,
                                      detailLog.currency,
                                      detailLog.exchangeRateToEur
                                    );
                                    return (
                                      <tr key={item.id} className="hover:bg-muted/20">
                                        <td className="py-2 px-3 font-semibold text-foreground">{item.supplierName}</td>
                                        <td className="py-2 px-3 text-muted-foreground">
                                          {item.pol || item.pod ? `${item.pol || "—"} → ${item.pod || "—"}` : "—"}
                                        </td>
                                        <td className="py-2 px-3 text-muted-foreground">{item.transportMode || "Single"}</td>
                                        <td className="py-2 px-3 text-right font-mono font-semibold text-foreground">
                                          {perTwEur > 0 ? `€${Math.round(perTwEur).toLocaleString()}` : "Pending"}
                                        </td>
                                        <td className="py-2 px-3 text-right font-mono text-muted-foreground">
                                          {totalEur > 0 ? `€${Math.round(totalEur).toLocaleString()}` : "—"}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })()}

                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
        <WeeklyEscalationDialog
          open={isWeeklyEscalationOpen}
          onOpenChange={setIsWeeklyEscalationOpen}
          triggeredByName={currentUser?.name || currentUser?.email || "Conversion User"}
        />
      </div>
    </PageShell>
  );
}
