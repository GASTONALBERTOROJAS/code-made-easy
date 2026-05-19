import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/page-shell";
import { useState, useEffect } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { 
  CheckCircle2, XCircle, FileText, Factory, Wrench, ClipboardList, Clock, 
  Filter, BarChart3, TrendingUp, Globe, Activity, Award, ArrowUpRight, 
  Plus, AlertTriangle, Send, Mail
} from "lucide-react";

// Types
interface Manufacturer {
  id: string;
  name: string;
  country: string;
  region: string;
  email: string;
  active: boolean;
}

interface Capability {
  manufacturerId: string;
  totalSections: number;
  assignedSections: number;
  supportedModels: string[];
}

interface Rfq {
  id: string;
  project: string;
  manufacturer: string;
  status: string; // 'Cotizado', 'Pendiente', 'Rechazado', 'En Re-negociación'
  capable: boolean | null;
  date: string;
  rejectionReason?: string; // 'capacity', 'costs', 'leadTime'
  model?: string;
  qty?: number;
  steel?: number;
  flanges?: number;
  steelProvider?: string;
  steelContract?: string;
  logisticsCostLadder?: number;
  logisticsCostPlatform?: number;
  logisticsCostLift?: number;
}

interface Project {
  name: string;
  model: string;
  qty: number;
  steel: number;
  flanges: number;
  steelProvider: string;
  steelContract: string;
  logisticsCostLadder: number;
  logisticsCostPlatform: number;
  logisticsCostLift: number;
  complete: boolean;
}

// Initial Data Mock
const initialManufacturers: Manufacturer[] = [
  { id: "1", name: "Torres del Norte SA", country: "España", region: "Europa", email: "contacto@torresnorte.com", active: true },
  { id: "2", name: "SteelStructures LLC", country: "USA", region: "América", email: "info@steelstructures.com", active: true },
  { id: "3", name: "SinoTower Corp", country: "China", region: "Asia", email: "sales@sinotower.cn", active: false },
  { id: "4", name: "Eurometal Towers", country: "Alemania", region: "Europa", email: "support@eurometal.de", active: true },
];

const initialCapabilities: Capability[] = [
  { manufacturerId: "1", totalSections: 150, assignedSections: 90, supportedModels: ["SG-145 120m", "V150 110m"] },
  { manufacturerId: "2", totalSections: 100, assignedSections: 40, supportedModels: ["V150 110m", "GE-137 90m"] },
  { manufacturerId: "3", totalSections: 200, assignedSections: 0, supportedModels: ["SG-145 120m"] },
  { manufacturerId: "4", totalSections: 120, assignedSections: 96, supportedModels: ["V150 110m"] },
];

const initialRfqs: Rfq[] = [
  { 
    id: "RFQ-2024-001", 
    project: "Parque Eólico Vientos del Sur", 
    manufacturer: "Torres del Norte SA", 
    status: "Cotizado", 
    capable: true, 
    date: "2026-05-10",
    model: "SG-145 120m",
    qty: 15,
    steel: 1200,
    flanges: 45,
    steelProvider: "ArcelorMittal",
    steelContract: "CTR-2024-899-AM",
    logisticsCostLadder: 2500,
    logisticsCostPlatform: 3400,
    logisticsCostLift: 5200
  },
  { 
    id: "RFQ-2024-002", 
    project: "Ampliación Norte", 
    manufacturer: "SteelStructures LLC", 
    status: "Pendiente", 
    capable: null, 
    date: "2026-05-15",
    model: "V150 110m",
    qty: 8,
    steel: 750,
    flanges: 24,
    steelProvider: "",
    steelContract: "",
    logisticsCostLadder: 0,
    logisticsCostPlatform: 0,
    logisticsCostLift: 0
  },
  { 
    id: "RFQ-2024-003", 
    project: "Parque Eólico Vientos del Sur", 
    manufacturer: "Eurometal Towers", 
    status: "Rechazado", 
    capable: false, 
    date: "2026-05-12",
    rejectionReason: "capacity",
    model: "SG-145 120m",
    qty: 15,
    steel: 1200,
    flanges: 45,
    steelProvider: "ArcelorMittal",
    steelContract: "CTR-2024-899-AM",
    logisticsCostLadder: 2500,
    logisticsCostPlatform: 3400,
    logisticsCostLift: 5200
  },
  { 
    id: "RFQ-2024-004", 
    project: "Renovación Costa Este", 
    manufacturer: "Torres del Norte SA", 
    status: "En Re-negociación", 
    capable: true, 
    date: "2026-05-14",
    model: "GE-137 90m",
    qty: 12,
    steel: 900,
    flanges: 36,
    steelProvider: "ThyssenKrupp",
    steelContract: "CTR-2024-502-TK",
    logisticsCostLadder: 2100,
    logisticsCostPlatform: 2800,
    logisticsCostLift: 4600
  },
  { 
    id: "RFQ-2024-005", 
    project: "Renovación Costa Este", 
    manufacturer: "SteelStructures LLC", 
    status: "Rechazado", 
    capable: false, 
    date: "2026-05-08",
    rejectionReason: "costs",
    model: "GE-137 90m",
    qty: 12,
    steel: 900,
    flanges: 36,
    steelProvider: "Baosteel",
    steelContract: "CTR-2024-108-BS",
    logisticsCostLadder: 2200,
    logisticsCostPlatform: 3000,
    logisticsCostLift: 4800
  },
];

const projectsDB: Project[] = [
  {
    name: "Parque Eólico Vientos del Sur",
    model: "SG-145 120m",
    qty: 15,
    steel: 1200,
    flanges: 45,
    steelProvider: "ArcelorMittal",
    steelContract: "CTR-2024-899-AM",
    logisticsCostLadder: 2500,
    logisticsCostPlatform: 3400,
    logisticsCostLift: 5200,
    complete: true
  },
  {
    name: "Ampliación Norte",
    model: "V150 110m",
    qty: 8,
    steel: 750,
    flanges: 24,
    steelProvider: "",
    steelContract: "",
    logisticsCostLadder: 0,
    logisticsCostPlatform: 0,
    logisticsCostLift: 0,
    complete: false
  },
  {
    name: "Renovación Costa Este",
    model: "GE-137 90m",
    qty: 12,
    steel: 900,
    flanges: 36,
    steelProvider: "ThyssenKrupp",
    steelContract: "CTR-2024-502-TK",
    logisticsCostLadder: 2100,
    logisticsCostPlatform: 2800,
    logisticsCostLift: 4600,
    complete: true
  }
];

const steelProvidersDB = ["ArcelorMittal", "NLMK", "ThyssenKrupp", "Baosteel"];

const steelContractsDB = [
  { id: "CTR-2024-899-AM", provider: "ArcelorMittal", active: true },
  { id: "CTR-2023-112-NK", provider: "NLMK", active: false }, // inactive
  { id: "CTR-2024-502-TK", provider: "ThyssenKrupp", active: true },
  { id: "CTR-2024-108-BS", provider: "Baosteel", active: true },
];

export const Route = createFileRoute("/conversion")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "dashboard",
    };
  },
  component: ConversionPage,
});

function ConversionPage() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { lang, t } = useI18n();

  // State Management
  const [manufacturers, setManufacturers] = useState<Manufacturer[]>(initialManufacturers);
  const [capabilities, setCapabilities] = useState<Capability[]>(initialCapabilities);
  const [rfqs, setRfqs] = useState<Rfq[]>(initialRfqs);
  const [selectedRfq, setSelectedRfq] = useState<Rfq | null>(null);

  // Filters State for RFQ Table
  const [rfqFilter, setRfqFilter] = useState<"all" | "pending" | "answered">("all");
  const [filterId, setFilterId] = useState("");
  const [filterProject, setFilterProject] = useState("");
  const [filterManufacturer, setFilterManufacturer] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [filterCapable, setFilterCapable] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Dialog Sheets State
  const [isRegisteringSupplier, setIsRegisteringSupplier] = useState(false);
  const [isCreatingRfq, setIsCreatingRfq] = useState(false);
  const [isRegisteringCap, setIsRegisteringCap] = useState(false);
  const [triggeredAccelerations, setTriggeredAccelerations] = useState<string[]>([]);

  // Create RFQ form state
  const [newRfqProjectName, setNewRfqProjectName] = useState("");
  const [newRfqManufacturers, setNewRfqManufacturers] = useState<string[]>([]);
  const [newRfqProvider, setNewRfqProvider] = useState("");
  const [newRfqContract, setNewRfqContract] = useState("");
  const [newRfqModel, setNewRfqModel] = useState("");
  const [newRfqQty, setNewRfqQty] = useState(0);
  const [newRfqSteel, setNewRfqSteel] = useState(0);
  const [newRfqFlanges, setNewRfqFlanges] = useState(0);
  
  // Incomplete alert state
  const [incompleteProjectWarning, setIncompleteProjectWarning] = useState<string | null>(null);
  const [bypassWarning, setBypassWarning] = useState(false);
  const [reminderSent, setReminderSent] = useState(false);

  // Supplier form state
  const [newSupName, setNewSupName] = useState("");
  const [newSupRegion, setNewSupRegion] = useState("Europa");
  const [newSupCountry, setNewSupCountry] = useState("");
  const [newSupEmail, setNewSupEmail] = useState("");

  // Capabilities form state
  const [selectedCapManuId, setSelectedCapManuId] = useState("");
  const [newCapTotalSections, setNewCapTotalSections] = useState(100);
  const [newCapAssignedSections, setNewCapAssignedSections] = useState(0);
  const [newCapModels, setNewCapModels] = useState<string[]>([]);
  const [selectedModelToAdd, setSelectedModelToAdd] = useState("SG-145 120m");

  // Tab switcher from URL change
  const handleTabChange = (value: string) => {
    navigate({ search: { tab: value } });
  };

  // Pre-fill values if project is selected in Create RFQ
  useEffect(() => {
    if (!newRfqProjectName) {
      setIncompleteProjectWarning(null);
      setBypassWarning(false);
      setReminderSent(false);
      return;
    }

    const proj = projectsDB.find(p => p.name === newRfqProjectName);
    if (proj) {
      if (!proj.complete && !bypassWarning) {
        // Collect missing fields
        const missingFields = [];
        if (!proj.steelProvider) missingFields.push(t("conversion.detail.steelProvider"));
        if (!proj.steelContract) missingFields.push(t("conversion.detail.steelContract"));
        if (proj.logisticsCostPlatform === 0) missingFields.push(t("conversion.detail.logisticsCost"));

        setIncompleteProjectWarning(missingFields.join(", "));
      } else {
        setIncompleteProjectWarning(null);
        setNewRfqModel(proj.model);
        setNewRfqQty(proj.qty);
        setNewRfqSteel(proj.steel);
        setNewRfqFlanges(proj.flanges);
        setNewRfqProvider(proj.steelProvider);
        setNewRfqContract(proj.steelContract);
      }
    }
  }, [newRfqProjectName, bypassWarning, t]);

  // Compute metrics
  const totalRfqsCount = rfqs.length;
  const pendingRfqsCount = rfqs.filter(r => r.status === "Pendiente").length;
  const answeredRfqsCount = rfqs.filter(r => r.status !== "Pendiente").length;

  const totalRfqsPct = 100;
  const pendingPct = totalRfqsCount > 0 ? Math.round((pendingRfqsCount / totalRfqsCount) * 100) : 0;
  const answeredPct = totalRfqsCount > 0 ? Math.round((answeredRfqsCount / totalRfqsCount) * 100) : 0;

  // Breakdown of answered RFQs
  const acceptedCount = rfqs.filter(r => r.status === "Cotizado").length;
  const rejectedCount = rfqs.filter(r => r.status === "Rechazado").length;
  const renegCount = rfqs.filter(r => r.status === "En Re-negociación").length;

  const activeManufacturersCount = manufacturers.filter(m => m.active).length;
  const totalManufacturersCount = manufacturers.length;

  // Calculate Average Coverage
  const totalCoverage = capabilities.reduce((acc, cap) => acc + cap.supportedModels.length, 0);
  const avgCoverage = totalManufacturersCount > 0 ? Math.round((totalCoverage / totalManufacturersCount) * 10) / 10 : 0;

  // Rejection reasons computation
  const rejectByCapacity = rfqs.filter(r => r.rejectionReason === "capacity").length;
  const rejectByCosts = rfqs.filter(r => r.rejectionReason === "costs").length;
  const rejectByLead = rfqs.filter(r => r.rejectionReason === "leadTime").length;

  // Regions representation
  const regionCounts = manufacturers.reduce((acc: Record<string, number>, curr) => {
    acc[curr.region] = (acc[curr.region] || 0) + 1;
    return acc;
  }, {});

  // Handle supplier registration
  const handleRegisterSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSupName || !newSupCountry || !newSupEmail) return;

    const newId = String(manufacturers.length + 1);
    const newManufacturer: Manufacturer = {
      id: newId,
      name: newSupName,
      region: newSupRegion,
      country: newSupCountry,
      email: newSupEmail,
      active: true
    };

    setManufacturers([...manufacturers, newManufacturer]);
    
    // Auto-add empty technical capabilities for new manufacturers
    const newCap: Capability = {
      manufacturerId: newId,
      totalSections: 100,
      assignedSections: 0,
      supportedModels: []
    };
    setCapabilities([...capabilities, newCap]);

    // Reset Form & Close
    setNewSupName("");
    setNewSupRegion("Europa");
    setNewSupCountry("");
    setNewSupEmail("");
    setIsRegisteringSupplier(false);
  };

  // Handle Capability registration
  const handleRegisterCap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCapManuId) return;

    setCapabilities(capabilities.map(cap => {
      if (cap.manufacturerId === selectedCapManuId) {
        return {
          ...cap,
          totalSections: newCapTotalSections,
          assignedSections: newCapAssignedSections,
          supportedModels: newCapModels
        };
      }
      return cap;
    }));

    // Reset form
    setSelectedCapManuId("");
    setNewCapTotalSections(100);
    setNewCapAssignedSections(0);
    setNewCapModels([]);
    setIsRegisteringCap(false);
  };

  // Add model to editing capabilities
  const handleAddModel = () => {
    if (!selectedModelToAdd || newCapModels.includes(selectedModelToAdd)) return;
    setNewCapModels([...newCapModels, selectedModelToAdd]);
  };

  // Remove model from editing capabilities
  const handleRemoveModel = (model: string) => {
    setNewCapModels(newCapModels.filter(m => m !== model));
  };

  // Handle active switches
  const handleToggleActive = (id: string) => {
    setManufacturers(manufacturers.map(m => m.id === id ? { ...m, active: !m.active } : m));
  };

  // Handle RFQ creation submission
  const handleCreateRfq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRfqProjectName || newRfqManufacturers.length === 0) return;

    const newCreatedRfqs = newRfqManufacturers.map((manuName, index) => {
      const isProjectMatched = projectsDB.find(p => p.name === newRfqProjectName);
      
      const newId = `RFQ-2024-${String(rfqs.length + 1 + index).padStart(3, "0")}`;
      const newRfq: Rfq = {
        id: newId,
        project: newRfqProjectName,
        manufacturer: manuName,
        status: "Pendiente",
        capable: null,
        date: new Date().toISOString().split("T")[0],
        model: newRfqModel,
        qty: newRfqQty,
        steel: newRfqSteel,
        flanges: newRfqFlanges,
        steelProvider: newRfqProvider,
        steelContract: newRfqContract,
        logisticsCostLadder: isProjectMatched?.logisticsCostLadder || 2000,
        logisticsCostPlatform: isProjectMatched?.logisticsCostPlatform || 3000,
        logisticsCostLift: isProjectMatched?.logisticsCostLift || 5000,
      };
      return newRfq;
    });

    setRfqs([...newCreatedRfqs, ...rfqs]);

    // Reset form states
    setNewRfqProjectName("");
    setNewRfqManufacturers([]);
    setNewRfqProvider("");
    setNewRfqContract("");
    setNewRfqModel("");
    setNewRfqQty(0);
    setNewRfqSteel(0);
    setNewRfqFlanges(0);
    setBypassWarning(false);
    setIncompleteProjectWarning(null);
    setReminderSent(false);
    setIsCreatingRfq(false);
  };

  // Active steel contracts based on selected provider
  const filteredContracts = steelContractsDB.filter(
    c => c.active && (newRfqProvider ? c.provider === newRfqProvider : true)
  );

  // Filters calculation
  const filteredRfqs = rfqs.filter((rfq) => {
    // 1. Interactive KPI Filters
    if (rfqFilter === "pending" && rfq.status !== "Pendiente") return false;
    if (rfqFilter === "answered" && rfq.status === "Pendiente") return false;

    // 2. Column Level Filters
    if (filterId && !rfq.id.toLowerCase().includes(filterId.toLowerCase())) return false;
    if (filterProject && !rfq.project.toLowerCase().includes(filterProject.toLowerCase())) return false;
    if (filterManufacturer && !rfq.manufacturer.toLowerCase().includes(filterManufacturer.toLowerCase())) return false;
    if (filterDate && !rfq.date.includes(filterDate)) return false;

    if (filterCapable !== "all") {
      if (filterCapable === "yes" && rfq.capable !== true) return false;
      if (filterCapable === "no" && rfq.capable !== false) return false;
      if (filterCapable === "pending" && rfq.capable !== null) return false;
    }

    if (filterStatus !== "all" && rfq.status !== filterStatus) return false;

    return true;
  });

  // Load capability editing form
  const openCapEditSheet = (manuId: string) => {
    const cap = capabilities.find(c => c.manufacturerId === manuId);
    setSelectedCapManuId(manuId);
    if (cap) {
      setNewCapTotalSections(cap.totalSections);
      setNewCapAssignedSections(cap.assignedSections);
      setNewCapModels(cap.supportedModels);
    } else {
      setNewCapTotalSections(100);
      setNewCapAssignedSections(0);
      setNewCapModels([]);
    }
    setIsRegisteringCap(true);
  };

  return (
    <PageShell title={t("conversion.title")} subtitle={t("conversion.subtitle")}>
      <Tabs value={tab} onValueChange={handleTabChange} className="w-full">
        {/* TAB 1: DASHBOARD PANEL */}
        <TabsContent value="dashboard" className="space-y-6">
          {/* Localized labels for new widgets */}
          {(() => {
            const labels = {
              es: {
                timelineTitle: "Línea de Tiempo de Plazos Mínimos",
                timelineSub: "Plazo de fabricación crítico de 32 semanas (Regla de Oro NORDEX)",
                onTime: "En Tiempo",
                delayed: "Demorado / Crítico",
                remaining: "semanas restantes",
                actionAcc: "Aceleración Fast-Track",
                actionAccSent: "¡Aceleración Iniciada!",
                workloadTitle: "Cola de Trabajo Pendiente por Torrero",
                workloadSub: "Balanceo de carga y proyectos asignados en sourcing",
                pendingProjects: "Proyectos en espera",
                mapTitle: "Distribución Geográfica de Proyectos",
                mapSub: "Seguimiento satelital de parques eólicos activos",
                weeksLimit: "Límite 32 sem",
                kpiWeeks: "Plazos (Regla 32 Sem)",
                kpiWeeksSub: "Margen mínimo de fabricación",
                underLimit: "Bajo límite mínimo",
                okLimit: "Suficiente",
                projectCount: "Proyectos",
                triggeredToast: "¡Alerta de aceleración Fast-Track transmitida con éxito a compras y logística!"
              },
              en: {
                timelineTitle: "Minimum Lead Time Timeline",
                timelineSub: "32-week critical manufacturing lead time (NORDEX Golden Rule)",
                onTime: "On Time",
                delayed: "Delayed / Critical",
                remaining: "weeks remaining",
                actionAcc: "Fast-Track Acceleration",
                actionAccSent: "Acceleration Started!",
                workloadTitle: "Pending Workload per Manufacturer",
                workloadSub: "Load balancing and assigned projects in sourcing",
                pendingProjects: "Pending projects",
                mapTitle: "Geographical Project Distribution",
                mapSub: "Satellite tracking of active wind farms",
                weeksLimit: "32-week Limit",
                kpiWeeks: "Plazos (32-Week Rule)",
                kpiWeeksSub: "Minimum manufacturing weeks",
                underLimit: "Under minimum limit",
                okLimit: "Sufficient",
                projectCount: "Projects",
                triggeredToast: "Fast-Track acceleration alert successfully transmitted to procurement and logistics!"
              }
            }[lang === "es" || lang === "en" ? lang : "es"];

            // Projects with 32-week limit calculation
            const projectsTimeData = [
              { name: "Parque Eólico Vientos del Sur", weeks: 38, location: "Patagonia, AR", x: "32%", top: "78%", sections: 45, model: "SG-145 120m", steelProvider: "ArcelorMittal" },
              { name: "Ampliación Norte", weeks: 26, location: "España, EU", x: "49%", top: "43%", sections: 24, model: "V150 110m", steelProvider: "NLMK" },
              { name: "Renovación Costa Este", weeks: 15, location: "USA, NA", x: "28%", top: "38%", sections: 36, model: "GE-137 90m", steelProvider: "ThyssenKrupp" }
            ];

            const onTimeProjects = projectsTimeData.filter(p => p.weeks >= 32).length;
            const delayedProjects = projectsTimeData.filter(p => p.weeks < 32).length;

            const handleTriggerAcceleration = (projName: string) => {
              if (triggeredAccelerations.includes(projName)) return;
              setTriggeredAccelerations([...triggeredAccelerations, projName]);
            };

            return (
              <div className="space-y-6">
                {/* Notification toast if any fast track acceleration is active */}
                {triggeredAccelerations.length > 0 && (
                  <div className="p-3 bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 text-xs rounded-xl flex items-center justify-between animate-fadeIn">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>{labels.triggeredToast} ({triggeredAccelerations.join(", ")})</span>
                    </div>
                    <Button 
                      variant="ghost" 
                      onClick={() => setTriggeredAccelerations([])} 
                      className="h-6 px-2 text-[10px] text-emerald-400 hover:bg-emerald-500/10 rounded"
                    >
                      Cerrar
                    </Button>
                  </div>
                )}

                {/* KPI grid */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.totalRequested")}
                      </CardTitle>
                      <FileText className="h-4 w-4 text-primary" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-foreground">{totalRfqsCount}</div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        100% {t("conversion.pctOfTotal")}
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.dash.kpi.rfqRate")}
                      </CardTitle>
                      <Activity className="h-4 w-4 text-emerald-400" />
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="text-2xl font-bold text-foreground">{answeredPct}%</div>
                      <Progress value={answeredPct} className="h-1 bg-white/10" />
                      <p className="text-[11px] text-muted-foreground">
                        {answeredRfqsCount} / {totalRfqsCount} {t("conversion.answered").toLowerCase()}
                      </p>
                    </CardContent>
                  </Card>

                  {/* 32-Week Golden Rule KPI Semáforo */}
                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {labels.kpiWeeks}
                      </CardTitle>
                      <Clock className="h-4 w-4 text-yellow-500" />
                    </CardHeader>
                    <CardContent className="space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-bold text-red-400">{delayedProjects}</span>
                        <span className="text-xs text-muted-foreground">/ {projectsTimeData.length}</span>
                        <span className="text-[11px] ml-auto text-red-400 bg-red-400/10 px-2 py-0.5 rounded-full font-medium">
                          {labels.delayed.split(" / ")[0]}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {labels.kpiWeeksSub} (32 sem)
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="bg-white/5 border-white/10 hover:bg-white/10 transition duration-300">
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="text-[13px] font-medium text-muted-foreground">
                        {t("conversion.dash.kpi.activeManu")}
                      </CardTitle>
                      <Factory className="h-4 w-4 text-blue-400" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold text-foreground">
                        {activeManufacturersCount} <span className="text-sm font-normal text-muted-foreground">/ {totalManufacturersCount}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {t("conversion.dash.kpi.activeManuSub")}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Sourcing Timeline Monitor & Workload Queue grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Timeline 32-Week Sourcing Window */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <Clock className="h-4 w-4 text-primary" />
                        {labels.timelineTitle}
                      </CardTitle>
                      <CardDescription>{labels.timelineSub}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <div className="relative pt-4">
                        {/* 32-week cutline visual overlay */}
                        <div className="absolute top-0 bottom-0 left-[64%] border-l-2 border-dashed border-red-500/40 z-10 flex flex-col justify-start">
                          <span className="text-[9px] font-bold text-red-400 bg-zinc-950 px-1 py-0.5 rounded -translate-x-1/2 border border-red-500/20 -mt-2">
                            {labels.weeksLimit}
                          </span>
                        </div>

                        <div className="space-y-4">
                          {projectsTimeData.map(proj => {
                            const isDelayed = proj.weeks < 32;
                            // Calculate percentage: standard max is 50 weeks for rendering
                            const pctValue = Math.min((proj.weeks / 50) * 100, 100);

                            return (
                              <div key={proj.name} className="space-y-1.5 relative">
                                <div className="flex justify-between items-center text-xs">
                                  <span className="font-semibold text-foreground">{proj.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                                      isDelayed ? "bg-red-500/10 text-red-400" : "bg-emerald-500/10 text-emerald-400"
                                    }`}>
                                      {proj.weeks} {labels.remaining}
                                    </span>
                                  </div>
                                </div>
                                
                                <div className="flex items-center gap-3">
                                  <div className="flex-1 h-3.5 bg-white/5 border border-white/5 rounded-full overflow-hidden relative">
                                    <div 
                                      className={`h-full rounded-full transition-all duration-500 ${
                                        isDelayed 
                                          ? "bg-gradient-to-r from-red-600 to-red-400" 
                                          : "bg-gradient-to-r from-emerald-600 to-emerald-400"
                                      }`}
                                      style={{ width: `${pctValue}%` }}
                                    />
                                  </div>

                                  {isDelayed && (
                                    <Button
                                      size="sm"
                                      variant={triggeredAccelerations.includes(proj.name) ? "secondary" : "destructive"}
                                      onClick={() => handleTriggerAcceleration(proj.name)}
                                      disabled={triggeredAccelerations.includes(proj.name)}
                                      className="h-7 text-[10px] font-semibold px-3 rounded-md transition-all duration-200"
                                    >
                                      {triggeredAccelerations.includes(proj.name) ? (
                                        <span className="flex items-center gap-1">
                                          <CheckCircle2 className="h-3 w-3" />
                                          {labels.actionAccSent}
                                        </span>
                                      ) : (
                                        labels.actionAcc
                                      )}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Workload Balancer: Queue per supplier */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <BarChart3 className="h-4 w-4 text-blue-400" />
                        {labels.workloadTitle}
                      </CardTitle>
                      <CardDescription>{labels.workloadSub}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {manufacturers.filter(m => m.active).map(manu => {
                        const pendingCount = rfqs.filter(r => r.manufacturer === manu.name && r.status === "Pendiente").length;
                        const totalCountForManu = rfqs.filter(r => r.manufacturer === manu.name).length;
                        // Calculate bar percentage
                        const barPct = totalCountForManu > 0 ? (pendingCount / totalCountForManu) * 100 : 0;

                        return (
                          <div key={manu.id} className="space-y-2">
                            <div className="flex justify-between items-center text-xs">
                              <div className="flex flex-col">
                                <span className="font-semibold text-foreground">{manu.name}</span>
                                <span className="text-[10px] text-muted-foreground">{manu.country} ({manu.region})</span>
                              </div>
                              <div className="text-right">
                                <span className="font-bold text-foreground">{pendingCount}</span>
                                <span className="text-muted-foreground"> {labels.pendingProjects.toLowerCase()}</span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="h-2 bg-white/5 border border-white/5 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${
                                    pendingCount > 1 
                                      ? "bg-amber-500" 
                                      : pendingCount === 1 
                                      ? "bg-sky-500" 
                                      : "bg-emerald-500"
                                  }`}
                                  style={{ width: `${barPct || (pendingCount > 0 ? 30 : 0)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>
                </div>

                {/* Satellite Project Distribution Map & Actions grid */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Geographical map card */}
                  <Card className="lg:col-span-2 bg-white/5 border-white/10 overflow-hidden relative">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <Globe className="h-4 w-4 text-blue-400" />
                        {labels.mapTitle}
                      </CardTitle>
                      <CardDescription>{labels.mapSub}</CardDescription>
                    </CardHeader>
                    <CardContent className="p-0 h-[320px] relative bg-black/20">
                      {/* Stylized dark world map SVG */}
                      <svg viewBox="0 0 1000 500" className="w-full h-full opacity-35" preserveAspectRatio="none">
                        <defs>
                          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                            <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(255,255,255,0.03)" strokeWidth="1" />
                          </pattern>
                        </defs>
                        <rect width="100%" height="100%" fill="url(#grid)" />
                        
                        {/* Soft geometric continent shapes */}
                        {/* North America */}
                        <path d="M 80 120 C 120 70, 240 60, 310 110 C 350 170, 300 240, 220 220 C 130 200, 70 160, 80 120 Z" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.05)" strokeWidth="1.5" />
                        {/* South America */}
                        <path d="M 220 250 C 260 250, 320 290, 340 370 C 310 440, 230 460, 210 420 C 190 350, 190 280, 220 250 Z" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.05)" strokeWidth="1.5" />
                        {/* Europe / Northern Asia */}
                        <path d="M 420 120 C 510 60, 680 50, 780 120 C 820 200, 730 280, 620 260 C 500 240, 410 180, 420 120 Z" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.05)" strokeWidth="1.5" />
                        {/* Africa */}
                        <path d="M 440 240 C 520 200, 560 250, 570 330 C 530 390, 460 410, 440 360 C 420 300, 410 260, 440 240 Z" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.05)" strokeWidth="1.5" />
                        {/* Australia */}
                        <path d="M 740 340 C 780 320, 820 350, 810 390 C 780 420, 730 410, 740 340 Z" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.05)" strokeWidth="1.5" />
                        
                        {/* High-tech axis lines */}
                        <line x1="0" y1="250" x2="1000" y2="250" stroke="rgba(255,255,255,0.04)" strokeDasharray="6,6" />
                        <line x1="500" y1="0" x2="500" y2="500" stroke="rgba(255,255,255,0.04)" strokeDasharray="6,6" />
                      </svg>

                      {/* Absolute interactive markers */}
                      {projectsTimeData.map(proj => {
                        const isDelayed = proj.weeks < 32;

                        return (
                          <div 
                            key={proj.name} 
                            className="absolute group z-20" 
                            style={{ left: proj.x, top: proj.top, transform: "translate(-50%, -50%)" }}
                          >
                            {/* Pulsing ring marker */}
                            <span className="relative flex h-5 w-5 justify-center items-center">
                              <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                                isDelayed ? "bg-red-400" : "bg-emerald-400"
                              }`}></span>
                              <span className={`relative inline-flex rounded-full h-3.5 w-3.5 border border-zinc-950 shadow-lg ${
                                isDelayed ? "bg-red-500" : "bg-emerald-500"
                              }`}></span>
                            </span>

                            {/* Floating Glassmorphism Tooltip card on Hover */}
                            <div className="absolute bottom-7 left-1/2 -translate-x-1/2 hidden group-hover:block z-30 w-64 p-3.5 bg-zinc-950/95 backdrop-blur-md border border-white/15 rounded-xl shadow-2xl space-y-2 transition-all duration-300">
                              <div className="text-[12px] font-bold text-white flex items-center justify-between">
                                <span className="truncate pr-2">{proj.name}</span>
                                <Badge className={`text-[10px] font-bold h-5 border-none px-2 rounded-full ${
                                  isDelayed ? "bg-red-500/20 text-red-400" : "bg-emerald-500/20 text-emerald-400"
                                }`}>
                                  {proj.weeks} sem
                                </Badge>
                              </div>
                              
                              <div className="text-[10.5px] text-muted-foreground space-y-1 border-t border-white/5 pt-1.5">
                                <div className="flex justify-between">
                                  <span>📍 {proj.location}</span>
                                  <span className="font-semibold text-foreground">Sede</span>
                                </div>
                                <div className="flex justify-between">
                                  <span>📐 Modelo: {proj.model}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span>🏭 Capacidad: {proj.sections} tramos</span>
                                </div>
                                <div className="flex justify-between">
                                  <span>⛓ Proveedor Acero:</span>
                                  <span className="text-foreground font-medium">{proj.steelProvider}</span>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </CardContent>
                  </Card>

                  {/* Quick Actions (Dashboard sidebar widget) */}
                  <Card className="bg-white/5 border-white/10 flex flex-col justify-between">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground flex items-center gap-2">
                        <TrendingUp className="h-4 w-4 text-primary" />
                        {t("conversion.dash.actions.title")}
                      </CardTitle>
                      <CardDescription>Accesos directos rápidos de control</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 flex-1 flex flex-col justify-center">
                      <Button 
                        onClick={() => setIsCreatingRfq(true)}
                        className="w-full flex items-center justify-between h-11 bg-primary hover:bg-primary/90 text-white rounded-lg transition duration-200"
                      >
                        <span className="font-medium text-[13.5px]">{t("conversion.dash.actions.createRfq")}</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="outline"
                        onClick={() => setIsRegisteringSupplier(true)}
                        className="w-full flex items-center justify-between h-11 border-white/10 hover:bg-white/5 text-foreground rounded-lg transition duration-200"
                      >
                        <span className="font-medium text-[13.5px]">{t("conversion.dash.actions.registerSupplier")}</span>
                        <Plus className="h-4 w-4" />
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                {/* Secondary row: Rejection reasons & geographical headquarters */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Rejection reasons progress bars */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold text-foreground">{t("conversion.dash.kpi.rejectedBreakdown")}</CardTitle>
                      <CardDescription>
                        {t("conversion.rfqLog.sub")}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.capacity")}</span>
                          <span className="font-semibold text-foreground">{rejectByCapacity} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByCapacity / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.costs")}</span>
                          <span className="font-semibold text-foreground">{rejectByCosts} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByCosts / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[13px] text-muted-foreground">
                          <span>{t("conversion.reason.leadTime")}</span>
                          <span className="font-semibold text-foreground">{rejectByLead} RFQs</span>
                        </div>
                        <Progress value={rejectedCount > 0 ? (rejectByLead / rejectedCount) * 100 : 0} className="h-2 bg-white/10" />
                      </div>
                    </CardContent>
                  </Card>

                  {/* Regional geodistribution grid */}
                  <Card className="bg-white/5 border-white/10">
                    <CardHeader>
                      <CardTitle className="text-[15px] font-bold flex items-center gap-2 text-foreground">
                        <Globe className="h-5 w-5 text-blue-400" />
                        {t("conversion.dash.kpi.geoDist")}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                        {["Europa", "América", "Asia", "África", "Oceanía"].map((reg) => {
                          const count = regionCounts[reg] || 0;
                          return (
                            <div key={reg} className="p-3 rounded-xl bg-white/5 border border-white/5 text-center space-y-1">
                              <div className="text-[11px] text-muted-foreground">{reg}</div>
                              <div className="text-lg font-bold text-foreground">{count}</div>
                            </div>
                          );
                        })}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            );
          })()}
        </TabsContent>

        {/* TAB 2: RFQS MANAGER & LOG */}
        <TabsContent value="rfqs" className="space-y-6">
          {/* Top Interactive Metric Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card 
              onClick={() => setRfqFilter("all")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "all" ? "ring-2 ring-primary border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.totalRequested")}
                </CardTitle>
                <ClipboardList className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{totalRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {totalRfqsPct}% {t("conversion.pctOfTotal").toLowerCase()}
                </div>
              </CardContent>
            </Card>

            <Card 
              onClick={() => setRfqFilter("pending")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "pending" ? "ring-2 ring-yellow-500 border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.pending")}
                </CardTitle>
                <Clock className="h-4 w-4 text-yellow-500" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{pendingRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground mt-1">
                  {pendingPct}% {t("conversion.pctOfTotal").toLowerCase()}
                </div>
              </CardContent>
            </Card>

            <Card 
              onClick={() => setRfqFilter("answered")}
              className={`cursor-pointer transition duration-300 bg-white/5 border-white/10 hover:bg-white/10 ${
                rfqFilter === "answered" ? "ring-2 ring-emerald-500 border-transparent" : ""
              }`}
            >
              <CardHeader className="flex flex-row items-center justify-between pb-1">
                <CardTitle className="text-[13px] font-medium text-muted-foreground">
                  {t("conversion.answered")}
                </CardTitle>
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-2xl font-bold text-foreground">{answeredRfqsCount}</div>
                <div className="text-[11px] text-muted-foreground flex justify-between">
                  <span>{answeredPct}% {t("conversion.pctOfTotal").toLowerCase()}</span>
                  <div className="flex gap-2 text-[10px] font-medium">
                    <span className="text-emerald-400">{acceptedCount} Ac.</span>
                    <span className="text-red-400">{rejectedCount} Rej.</span>
                    <span className="text-blue-400">{renegCount} Ren.</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Main Log Card */}
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">{t("conversion.rfqLog")}</CardTitle>
                <CardDescription>{t("conversion.rfqLog.sub")}</CardDescription>
              </div>
              <Button 
                onClick={() => setIsCreatingRfq(true)}
                className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
              >
                <Plus className="h-4 w-4" />
                {t("conversion.create.btn")}
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/10 hover:bg-transparent">
                    {/* ID COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.id")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterId ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.id")}
                              value={filterId}
                              onChange={(e) => setFilterId(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterId && (
                              <Button onClick={() => setFilterId("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* PROJECT COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.project")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterProject ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.project")}
                              value={filterProject}
                              onChange={(e) => setFilterProject(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterProject && (
                              <Button onClick={() => setFilterProject("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* MANUFACTURER COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.manufacturer")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterManufacturer ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              placeholder={t("conversion.search.manufacturer")}
                              value={filterManufacturer}
                              onChange={(e) => setFilterManufacturer(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white placeholder-white/30 focus-visible:ring-primary"
                            />
                            {filterManufacturer && (
                              <Button onClick={() => setFilterManufacturer("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* DATE COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.date")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterDate ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-56 p-2 bg-zinc-900 border-white/10" align="start">
                            <Input 
                              type="date"
                              value={filterDate}
                              onChange={(e) => setFilterDate(e.target.value)}
                              className="h-8 text-xs border-white/10 text-white focus-visible:ring-primary"
                            />
                            {filterDate && (
                              <Button onClick={() => setFilterDate("")} size="sm" variant="link" className="mt-2 text-xs h-6 p-0 text-primary-tint">
                                Limpiar filtro
                              </Button>
                            )}
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* CAPABLE COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.capable")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterCapable !== "all" ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-2 bg-zinc-900 border-white/10" align="start">
                            <select 
                              value={filterCapable}
                              onChange={(e) => setFilterCapable(e.target.value)}
                              className="w-full h-8 text-xs bg-zinc-800 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="yes">{t("conversion.opt.yes")}</option>
                              <option value="no">{t("conversion.opt.no")}</option>
                              <option value="pending">{t("conversion.opt.pending")}</option>
                            </select>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>

                    {/* STATUS COLUMN */}
                    <TableHead>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-muted-foreground">{t("conversion.col.status")}</span>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button variant="ghost" size="icon" className={`h-6 w-6 rounded-md hover:bg-white/10 ${filterStatus !== "all" ? "text-primary bg-primary-tint" : "text-muted-foreground"}`}>
                              <Filter className="h-3 w-3" />
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-48 p-2 bg-zinc-900 border-white/10" align="start">
                            <select 
                              value={filterStatus}
                              onChange={(e) => setFilterStatus(e.target.value)}
                              className="w-full h-8 text-xs bg-zinc-800 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                            >
                              <option value="all">{t("conversion.opt.all")}</option>
                              <option value="Cotizado">Cotizado</option>
                              <option value="Pendiente">Pendiente</option>
                              <option value="Rechazado">Rechazado</option>
                              <option value="En Re-negociación">En Re-negociación</option>
                            </select>
                          </PopoverContent>
                        </Popover>
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRfqs.map((rfq) => {
                    // Compute days past since sent date
                    const days = Math.max(0, Math.floor((new Date().getTime() - new Date(rfq.date).getTime()) / (1000 * 3600 * 24)));
                    
                    return (
                      <TableRow 
                        key={rfq.id}
                        onClick={() => setSelectedRfq(rfq)}
                        className="cursor-pointer border-b border-white/5 hover:bg-white/5"
                      >
                        <TableCell className="font-medium text-foreground">{rfq.id}</TableCell>
                        <TableCell className="text-white/80">{rfq.project}</TableCell>
                        <TableCell className="text-white/80">{rfq.manufacturer}</TableCell>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-[13px] text-white/80">{rfq.date}</span>
                            <span className={`text-[10px] font-medium mt-0.5 ${rfq.status === "Pendiente" ? "text-yellow-500" : "text-muted-foreground"}`}>
                              {rfq.status === "Pendiente" 
                                ? `${t("conversion.days.waiting")} ${days} ${t("conversion.days")}`
                                : `${t("conversion.days.sent")} ${days} ${t("conversion.days")}`
                              }
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {rfq.capable === true && (
                            <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                              {t("conversion.detail.confirmed")}
                            </Badge>
                          )}
                          {rfq.capable === false && (
                            <Badge className="bg-red-500/10 text-red-400 border-red-500/20">
                              {t("conversion.detail.rejected")}
                            </Badge>
                          )}
                          {rfq.capable === null && (
                            <Badge className="bg-yellow-500/10 text-yellow-400 border-yellow-500/20">
                              {t("conversion.detail.tbc")}
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          {rfq.status === "Cotizado" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Cotizado
                            </span>
                          )}
                          {rfq.status === "Pendiente" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-yellow-500 font-medium">
                              <Clock className="h-3.5 w-3.5" /> Pendiente
                            </span>
                          )}
                          {rfq.status === "En Re-negociación" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-blue-400 font-medium">
                              <Activity className="h-3.5 w-3.5" /> En Re-negociación
                            </span>
                          )}
                          {rfq.status === "Rechazado" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-red-400 font-medium">
                              <XCircle className="h-3.5 w-3.5" /> 
                              Rechazado - {rfq.rejectionReason ? t(`conversion.reason.${rfq.rejectionReason}`) : ""}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: MANUFACTURERS LIST */}
        <TabsContent value="manufacturers" className="space-y-6">
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">{t("conversion.manu.title")}</CardTitle>
                <CardDescription>{t("conversion.manu.sub")}</CardDescription>
              </div>
              <Button 
                onClick={() => setIsRegisteringSupplier(true)}
                className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
              >
                <Plus className="h-4 w-4" />
                {t("conversion.manu.registerBtn")}
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/10 hover:bg-transparent">
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.col.id")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.manu.col.name")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.manu.col.region")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.manu.col.country")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.manu.col.email")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.manu.col.status")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground text-right">{t("conversion.manu.col.action")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {manufacturers.map((manu) => (
                    <TableRow key={manu.id} className="border-b border-white/5 hover:bg-white/5">
                      <TableCell className="font-medium text-foreground">{manu.id}</TableCell>
                      <TableCell className="text-white/80">{manu.name}</TableCell>
                      <TableCell className="text-white/80">{manu.region}</TableCell>
                      <TableCell className="text-white/80">{manu.country}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2 text-white/80">
                          <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                          <span>{manu.email}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        {manu.active ? (
                          <Badge className="bg-emerald-500/10 text-emerald-400 border-emerald-500/20">
                            {t("conversion.manu.active")}
                          </Badge>
                        ) : (
                          <Badge className="bg-zinc-500/10 text-zinc-400 border-zinc-500/20">
                            {t("conversion.manu.inactive")}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end items-center h-full">
                          <Switch 
                            checked={manu.active}
                            onCheckedChange={() => handleToggleActive(manu.id)}
                            className="data-[state=checked]:bg-primary"
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: TECHNICAL CAPABILITIES */}
        <TabsContent value="capabilities" className="space-y-6">
          <Card className="bg-white/5 border-white/10">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-[16px] text-foreground">{t("conversion.cap.title")}</CardTitle>
                <CardDescription>{t("conversion.cap.sub")}</CardDescription>
              </div>
              <Button 
                onClick={() => setIsRegisteringCap(true)}
                className="bg-primary hover:bg-primary/95 text-white flex items-center gap-2 h-9 px-4 rounded-lg font-medium text-[13px] transition duration-200"
              >
                <Plus className="h-4 w-4" />
                Registrar Limitaciones
              </Button>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow className="border-b border-white/10 hover:bg-transparent">
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.cap.col.manu")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">Capacidad Remanente (%)</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">Secciones (Asignadas / Totales)</TableHead>
                    <TableHead className="font-semibold text-muted-foreground">{t("conversion.cap.col.models")}</TableHead>
                    <TableHead className="font-semibold text-muted-foreground text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {capabilities.map((cap) => {
                    const manufacturer = manufacturers.find(m => m.id === cap.manufacturerId);
                    if (!manufacturer) return null;

                    const remanentCount = cap.totalSections - cap.assignedSections;
                    const remanentPct = cap.totalSections > 0 ? Math.max(0, Math.round((remanentCount / cap.totalSections) * 100)) : 0;

                    return (
                      <TableRow key={cap.manufacturerId} className="border-b border-white/5 hover:bg-white/5">
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{manufacturer.name}</span>
                            <span className="text-[10px] text-muted-foreground">{manufacturer.region} • {manufacturer.country}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3 w-48">
                            <Progress value={remanentPct} className="h-2 flex-1 bg-white/10" />
                            <span className="text-[12px] font-bold text-white/80">{remanentPct}%</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-white/80 font-medium">{cap.assignedSections}</span>
                          <span className="text-muted-foreground text-xs"> / {cap.totalSections} secciones</span>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {cap.supportedModels.length > 0 ? (
                              cap.supportedModels.map((model) => (
                                <Badge key={model} variant="outline" className="bg-white/5 border-white/10 text-white/80 text-[10px] py-0.5 px-2">
                                  {model}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-muted-foreground text-xs">{t("conversion.cap.noCap")}</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => openCapEditSheet(cap.manufacturerId)}
                            className="h-8 text-primary hover:bg-white/5 font-medium text-xs px-2.5 rounded-lg"
                          >
                            Modificar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* DIALOG SHEET 1: RFQ DETAIL */}
      <Sheet open={!!selectedRfq} onOpenChange={(open) => !open && setSelectedRfq(null)}>
        {selectedRfq && (
          <SheetContent className="sm:max-w-xl w-[90vw] overflow-y-auto bg-zinc-950 border-white/10 text-white">
            <SheetHeader className="mb-6 border-b border-white/10 pb-4">
              <SheetTitle className="text-white text-lg flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                {t("conversion.detail.title")}
              </SheetTitle>
              <SheetDescription className="text-white/60">
                {t("conversion.detail.sub")} - <strong>{selectedRfq.id}</strong>
              </SheetDescription>
            </SheetHeader>

            <div className="space-y-6">
              {/* Executive Info Box */}
              <div className="grid grid-cols-2 gap-4 p-4 rounded-xl bg-white/5 border border-white/5">
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.col.project")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.project}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.col.manufacturer")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.manufacturer}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.detail.sent")}</span>
                  <div className="text-sm font-semibold mt-0.5">{selectedRfq.date}</div>
                </div>
                <div>
                  <span className="text-[11px] text-muted-foreground uppercase tracking-wider">{t("conversion.detail.currentStatus")}</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {selectedRfq.status === "Cotizado" && <span className="text-emerald-400 font-semibold text-sm">Cotizado</span>}
                    {selectedRfq.status === "Pendiente" && <span className="text-yellow-500 font-semibold text-sm">Pendiente</span>}
                    {selectedRfq.status === "En Re-negociación" && <span className="text-blue-400 font-semibold text-sm">En Re-negociación</span>}
                    {selectedRfq.status === "Rechazado" && (
                      <span className="text-red-400 font-semibold text-sm">
                        Rechazado - {selectedRfq.rejectionReason ? t(`conversion.reason.${selectedRfq.rejectionReason}`) : ""}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Status Alert for Rejections */}
              {selectedRfq.status === "Rechazado" && (
                <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/20 flex gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-red-300">Motivo del Rechazo</div>
                    <p className="text-xs text-red-200/80">
                      El fabricante ha rechazado participar en esta cotización argumentando: <strong>{selectedRfq.rejectionReason ? t(`conversion.reason.${selectedRfq.rejectionReason}`) : ""}</strong>.
                    </p>
                  </div>
                </div>
              )}

              {/* Technical Spec Form */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-white/5 pb-2 text-foreground">
                  {t("conversion.detail.techData")}
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.towerModel")}</span>
                    <Input 
                      defaultValue={selectedRfq.model || "SG-145 120m"}
                      className="h-8 text-xs border-white/10 bg-white/5 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.reqQty")}</span>
                    <Input 
                      type="number"
                      defaultValue={selectedRfq.qty || 15}
                      className="h-8 text-xs border-white/10 bg-white/5 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.steelReq")}</span>
                    <Input 
                      type="number"
                      defaultValue={selectedRfq.steel || 1200}
                      className="h-8 text-xs border-white/10 bg-white/5 text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.flangesReq")}</span>
                    <Input 
                      type="number"
                      defaultValue={selectedRfq.flanges || 45}
                      className="h-8 text-xs border-white/10 bg-white/5 text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Supply Chain Details */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-white/5 pb-2 text-foreground">
                  {t("conversion.detail.supplyChain")}
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.steelProvider")}</span>
                    <select 
                      defaultValue={selectedRfq.steelProvider || "ArcelorMittal"}
                      className="w-full h-8 text-xs bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                    >
                      {steelProvidersDB.map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">{t("conversion.detail.steelContract")}</span>
                    <select 
                      defaultValue={selectedRfq.steelContract || "CTR-2024-899-AM"}
                      className="w-full h-8 text-xs bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
                    >
                      {/* Active contracts filtered by the selected provider */}
                      {steelContractsDB.filter(c => c.active && (selectedRfq.steelProvider ? c.provider === selectedRfq.steelProvider : true)).map(c => (
                        <option key={c.id} value={c.id}>{c.id}</option>
                      ))}
                      <option value="SPOT">SPOT</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Enriched BOM table with editable logistics cost */}
              <div className="space-y-4">
                <h3 className="text-sm font-semibold border-b border-white/5 pb-2 text-foreground">
                  Componentes Internos (BOM) & Costes Logísticos
                </h3>
                <div className="border border-white/10 rounded-xl overflow-hidden">
                  <Table>
                    <TableHeader className="bg-white/5">
                      <TableRow className="hover:bg-transparent border-b border-white/10">
                        <TableHead className="text-xs font-semibold text-muted-foreground">{t("conversion.detail.internalComp")}</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground">{t("conversion.detail.units")}</TableHead>
                        <TableHead className="text-xs font-semibold text-muted-foreground text-right">{t("conversion.detail.logisticsCost")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow className="hover:bg-transparent border-b border-white/5">
                        <TableCell className="text-xs">Elevador Interno (Lift)</TableCell>
                        <TableCell className="text-xs">1 Ud</TableCell>
                        <TableCell className="text-right">
                          <Input 
                            type="number"
                            defaultValue={selectedRfq.logisticsCostLift || 5200}
                            className="h-8 w-28 text-xs text-right border-white/10 bg-white/5 text-white ml-auto"
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow className="hover:bg-transparent border-b border-white/5">
                        <TableCell className="text-xs">Plataformas de Servicio</TableCell>
                        <TableCell className="text-xs">3 Ud</TableCell>
                        <TableCell className="text-right">
                          <Input 
                            type="number"
                            defaultValue={selectedRfq.logisticsCostPlatform || 3400}
                            className="h-8 w-28 text-xs text-right border-white/10 bg-white/5 text-white ml-auto"
                          />
                        </TableCell>
                      </TableRow>
                      <TableRow className="hover:bg-transparent">
                        <TableCell className="text-xs">Escaleras de Aluminio</TableCell>
                        <TableCell className="text-xs">5 Ud</TableCell>
                        <TableCell className="text-right">
                          <Input 
                            type="number"
                            defaultValue={selectedRfq.logisticsCostLadder || 2500}
                            className="h-8 w-28 text-xs text-right border-white/10 bg-white/5 text-white ml-auto"
                          />
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>
            </div>

            <SheetFooter className="mt-8 border-t border-white/10 pt-4 flex gap-2">
              <Button 
                variant="outline" 
                onClick={() => setSelectedRfq(null)}
                className="border-white/10 hover:bg-white/5 text-white text-xs h-9 px-4 rounded-lg"
              >
                {t("conversion.detail.close")}
              </Button>
              {selectedRfq.status === "Pendiente" && (
                <Button 
                  onClick={() => {
                    setRfqs(rfqs.map(r => r.id === selectedRfq.id ? { ...r, status: "Cotizado", capable: true } : r));
                    setSelectedRfq(null);
                  }}
                  className="bg-primary hover:bg-primary/90 text-white text-xs h-9 px-4 rounded-lg"
                >
                  {t("conversion.detail.register")}
                </Button>
              )}
            </SheetFooter>
          </SheetContent>
        )}
      </Sheet>

      {/* DIALOG SHEET 2: REGISTRATION FORM FOR SUPPLIERS */}
      <Sheet open={isRegisteringSupplier} onOpenChange={setIsRegisteringSupplier}>
        <SheetContent className="sm:max-w-md bg-zinc-950 border-white/10 text-white">
          <SheetHeader className="mb-6">
            <SheetTitle className="text-white">{t("conversion.manu.registerTitle")}</SheetTitle>
            <SheetDescription className="text-white/60">
              {t("conversion.manu.registerSub")}
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleRegisterSupplier} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.manu.col.name")}</label>
              <Input 
                required
                placeholder="Ej. Torres Mundiales Inc."
                value={newSupName}
                onChange={(e) => setNewSupName(e.target.value)}
                className="h-9 border-white/10 text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.manu.col.region")}</label>
              <select 
                value={newSupRegion}
                onChange={(e) => setNewSupRegion(e.target.value)}
                className="w-full h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
              >
                <option value="África">África</option>
                <option value="América">América</option>
                <option value="Asia">Asia</option>
                <option value="Europa">Europa</option>
                <option value="Oceanía">Oceanía</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.manu.col.country")}</label>
              <Input 
                required
                placeholder="Ej. México"
                value={newSupCountry}
                onChange={(e) => setNewSupCountry(e.target.value)}
                className="h-9 border-white/10 text-white"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.manu.col.email")}</label>
              <Input 
                type="email"
                required
                placeholder="Ej. contacto@torresmundiales.com"
                value={newSupEmail}
                onChange={(e) => setNewSupEmail(e.target.value)}
                className="h-9 border-white/10 text-white"
              />
            </div>
            <SheetFooter className="mt-8 pt-4 border-t border-white/10">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsRegisteringSupplier(false)}
                className="border-white/10 hover:bg-white/5 text-white"
              >
                Volver
              </Button>
              <Button 
                type="submit"
                className="bg-primary hover:bg-primary/90 text-white"
              >
                Guardar Proveedor
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* DIALOG SHEET 3: CREATE NEW RFQ */}
      <Sheet open={isCreatingRfq} onOpenChange={setIsCreatingRfq}>
        <SheetContent className="sm:max-w-xl w-[90vw] overflow-y-auto bg-zinc-950 border-white/10 text-white">
          <SheetHeader className="mb-6 border-b border-white/10 pb-4">
            <SheetTitle className="text-white">{t("conversion.create.title")}</SheetTitle>
            <SheetDescription className="text-white/60">
              Crea una solicitud de cotización (RFQ) y envíala a múltiples fabricantes activos.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreateRfq} className="space-y-6">
            {/* 1. PROJECT DROPDOWN SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.col.project")}</label>
              <select 
                required
                value={newRfqProjectName}
                onChange={(e) => setNewRfqProjectName(e.target.value)}
                className="w-full h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Proyecto --</option>
                {projectsDB.map(p => (
                  <option key={p.name} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>

            {/* Incomplete warning panel */}
            {incompleteProjectWarning && (
              <div className="p-4 rounded-xl bg-yellow-950/20 border border-yellow-500/20 space-y-3">
                <div className="flex gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-500 shrink-0" />
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-yellow-400">¡Atención! Este proyecto está incompleto</div>
                    <p className="text-xs text-yellow-200/80">
                      Falta definir la siguiente información técnica o de costes: <strong>{incompleteProjectWarning}</strong>. No es posible pre-cargarla.
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button 
                    type="button"
                    size="sm"
                    onClick={() => setReminderSent(true)}
                    disabled={reminderSent}
                    className={`text-xs h-8 px-3 rounded-lg flex items-center gap-1.5 ${
                      reminderSent 
                        ? "bg-zinc-800 border border-zinc-700 text-zinc-500" 
                        : "bg-yellow-600 hover:bg-yellow-500 text-white"
                    }`}
                  >
                    <Send className="h-3 w-3" />
                    {reminderSent ? "¡Recordatorio Enviado!" : "Enviar Recordatorio al Dept."}
                  </Button>
                  <Button 
                    type="button" 
                    size="sm" 
                    variant="ghost"
                    onClick={() => setBypassWarning(true)}
                    className="text-xs h-8 px-3 hover:bg-white/5 text-yellow-300 font-semibold"
                  >
                    {t("conversion.create.proceedBtn")}
                  </Button>
                </div>
              </div>
            )}

            {/* 2. MULTI-SELECT MANUFACTURERS (TORREROS) */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.col.manufacturer")}s (Solo activos)</label>
              <div className="p-3 bg-zinc-900/50 border border-white/10 rounded-xl space-y-2 max-h-36 overflow-y-auto">
                {manufacturers.filter(m => m.active).map(m => (
                  <label key={m.id} className="flex items-center gap-2 text-xs text-white/80 cursor-pointer hover:text-white">
                    <input 
                      type="checkbox"
                      checked={newRfqManufacturers.includes(m.name)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setNewRfqManufacturers([...newRfqManufacturers, m.name]);
                        } else {
                          setNewRfqManufacturers(newRfqManufacturers.filter(name => name !== m.name));
                        }
                      }}
                      className="rounded border-white/10 bg-zinc-800 text-primary focus:ring-primary"
                    />
                    <span>{m.name} <span className="text-[10px] text-muted-foreground">({m.region})</span></span>
                  </label>
                ))}
              </div>
            </div>

            {/* 3. STEEL PROVIDER SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.detail.steelProvider")}</label>
              <select 
                required
                value={newRfqProvider}
                onChange={(e) => {
                  setNewRfqProvider(e.target.value);
                  setNewRfqContract(""); // reset contract
                }}
                className="w-full h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Proveedor --</option>
                {steelProvidersDB.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            {/* 4. STEEL CONTRACT SELECT */}
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.detail.steelContract")} (Solo activos de este proveedor)</label>
              <select 
                required
                value={newRfqContract}
                onChange={(e) => setNewRfqContract(e.target.value)}
                className="w-full h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Contrato --</option>
                {filteredContracts.map(c => (
                  <option key={c.id} value={c.id}>{c.id}</option>
                ))}
                <option value="SPOT">SPOT</option>
              </select>
            </div>

            {/* 5. DYNAMIC PRE-LOADED/EDITABLE DETAILS */}
            <div className="space-y-4 border-t border-white/10 pt-4">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Especificaciones técnicas</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">{t("conversion.detail.towerModel")}</span>
                  <Input 
                    required
                    value={newRfqModel}
                    onChange={(e) => setNewRfqModel(e.target.value)}
                    className="h-9 border-white/10 text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">{t("conversion.detail.reqQty")}</span>
                  <Input 
                    type="number"
                    required
                    value={newRfqQty}
                    onChange={(e) => setNewRfqQty(Number(e.target.value))}
                    className="h-9 border-white/10 text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">{t("conversion.detail.steelReq")}</span>
                  <Input 
                    type="number"
                    required
                    value={newRfqSteel}
                    onChange={(e) => setNewRfqSteel(Number(e.target.value))}
                    className="h-9 border-white/10 text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs text-muted-foreground">{t("conversion.detail.flangesReq")}</span>
                  <Input 
                    type="number"
                    required
                    value={newRfqFlanges}
                    onChange={(e) => setNewRfqFlanges(Number(e.target.value))}
                    className="h-9 border-white/10 text-white"
                  />
                </div>
              </div>
            </div>

            <SheetFooter className="mt-8 pt-4 border-t border-white/10">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsCreatingRfq(false)}
                className="border-white/10 hover:bg-white/5 text-white"
              >
                Volver
              </Button>
              <Button 
                type="submit"
                className="bg-primary hover:bg-primary/90 text-white"
              >
                {t("conversion.create.submitBtn")}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      {/* DIALOG SHEET 4: REGISTRATION FORM FOR TECHNICAL CAPABILITIES */}
      <Sheet open={isRegisteringCap} onOpenChange={setIsRegisteringCap}>
        <SheetContent className="sm:max-w-md bg-zinc-950 border-white/10 text-white">
          <SheetHeader className="mb-6">
            <SheetTitle className="text-white">Registrar Limitaciones Técnicas</SheetTitle>
            <SheetDescription className="text-white/60">
              Configura los límites de capacidad en tramos y los modelos homologados para el fabricante.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleRegisterCap} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">{t("conversion.cap.col.manu")}</label>
              <select 
                required
                value={selectedCapManuId}
                onChange={(e) => {
                  setSelectedCapManuId(e.target.value);
                  const cap = capabilities.find(c => c.manufacturerId === e.target.value);
                  if (cap) {
                    setNewCapTotalSections(cap.totalSections);
                    setNewCapAssignedSections(cap.assignedSections);
                    setNewCapModels(cap.supportedModels);
                  }
                }}
                className="w-full h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary"
              >
                <option value="">-- Seleccionar Fabricante --</option>
                {manufacturers.map(m => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>
            
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Capacidad Total (Secciones de Torre)</label>
              <Input 
                type="number"
                required
                value={newCapTotalSections}
                onChange={(e) => setNewCapTotalSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Secciones Asignadas Actualmente</label>
              <Input 
                type="number"
                required
                value={newCapAssignedSections}
                onChange={(e) => setNewCapAssignedSections(Number(e.target.value))}
                className="h-9 border-white/10 text-white"
              />
            </div>

            <div className="space-y-3 border-t border-white/10 pt-4">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">Modelos de Torre Homologados</label>
              <div className="flex gap-2">
                <select
                  value={selectedModelToAdd}
                  onChange={(e) => setSelectedModelToAdd(e.target.value)}
                  className="flex-1 h-9 bg-zinc-900 rounded-md border border-white/10 text-white px-2 focus:ring-primary text-xs"
                >
                  <option value="SG-145 120m">SG-145 120m</option>
                  <option value="V150 110m">V150 110m</option>
                  <option value="GE-137 90m">GE-137 90m</option>
                  <option value="N163 125m">N163 125m</option>
                </select>
                <Button 
                  type="button"
                  onClick={handleAddModel}
                  className="bg-primary hover:bg-primary/90 text-white h-9 px-3 text-xs font-semibold rounded-lg"
                >
                  Añadir
                </Button>
              </div>

              {/* List of currently homolated models in form */}
              <div className="flex flex-wrap gap-1 mt-2">
                {newCapModels.map((model) => (
                  <Badge key={model} className="bg-primary/20 text-primary-tint border border-primary/20 flex items-center gap-1.5 text-[11px] py-1 px-2.5 rounded-lg">
                    {model}
                    <button 
                      type="button"
                      onClick={() => handleRemoveModel(model)}
                      className="text-red-400 hover:text-red-300 font-bold ml-1.5 focus:outline-none"
                    >
                      ×
                    </button>
                  </Badge>
                ))}
              </div>
            </div>

            <SheetFooter className="mt-8 pt-4 border-t border-white/10">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setIsRegisteringCap(false)}
                className="border-white/10 hover:bg-white/5 text-white"
              >
                Volver
              </Button>
              <Button 
                type="submit"
                className="bg-primary hover:bg-primary/90 text-white"
              >
                Guardar Limitaciones
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </PageShell>
  );
}
