import { useMemo, useState, lazy, Suspense, useRef, ChangeEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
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
  Edit2,
  Search,
  Ship,
  Tag,
  Truck,
  Warehouse,
  Wrench,
  AlertTriangle,
  Clock,
  TrendingDown,
  History,
  BookOpen,
  FileText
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
import { getTowersCatalog, addTowerToCatalog, updateTowerInCatalog, importBOM, getBomHistory, getComponentCatalog, addComponentToCatalog, deleteComponentFromCatalog, updateComponentInCatalog } from "@/functions/internals-catalog";

// Lazy load ProjectMap to avoid SSR Leaflet window errors
const ProjectMap = lazy(() =>
  import("@/components/project-map").then((m) => ({ default: m.ProjectMap }))
);

export const Route = createFileRoute("/internals/")({
  validateSearch: (search: Record<string, unknown>) => {
    return {
      tab: (search.tab as string) || "overview",
    };
  },
  loader: async () => {
    const towers = await getTowersCatalog();
    const catalog = await getComponentCatalog();
    const { projects: demandProjects, contracts } = await import("@/functions/internals-contracts").then(m => m.getInternalsDemandProjects());
    const rules = await import("@/functions/internals-contracts").then(m => m.getInternalsAllocationRules());
    const suppliers = await import("@/functions/internals-suppliers").then(m => m.getInternalsSuppliers());
    return { towers, catalog: catalog.catalog || [], demandProjects, contracts, rules, suppliers };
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

import { type Tower, INTERNALS_CATEGORIES } from "@/lib/types";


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
  hint?: React.ReactNode;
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
          {hint && (
            <div className="mt-2">
              {typeof hint === 'string' ? <p className="text-[11.5px] text-muted-foreground">{hint}</p> : hint}
            </div>
          )}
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
  const router = useRouter();
  const { tab } = Route.useSearch();
  const { towers, catalog: catalogRes, demandProjects, contracts, rules = [], suppliers = [] } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const { t, lang } = useI18n();
  const fmtCur = (v: number, c = "EUR") =>
    new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", { style: "currency", currency: c, maximumFractionDigits: 0 }).format(v);

  const [drilldownType, setDrilldownType] = useState<"total" | "critical" | "assigned" | "pending" | "suppliers" | null>(null);
  const [chartYear, setChartYear] = useState<string>("All");

  const [isImporting, setIsImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importDiff, setImportDiff] = useState<{
    inserts: any[];
    updates: any[];
    deletes: string[];
    unchanged: number;
    historyLog: any[];
  } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<any[]>([]);
  
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [catalogList, setCatalogList] = useState<any[]>(catalogRes);
  const [newCatName, setNewCatName] = useState("");
  const [newCatCategory, setNewCatCategory] = useState("General");
  const [newCatUnit, setNewCatUnit] = useState("Set");
  const [newCatDestination, setNewCatDestination] = useState("Fábrica");
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatData, setEditingCatData] = useState({ name: "", category: "", defaultUnit: "", destination: "Fábrica" });
  const categories = Array.from(INTERNALS_CATEGORIES);
  const standardUnits = ["Set", "Unit", "Piece", "Kg", "Meter", "Liter", "Kit"];

  const handleAddCatalog = async () => {
    if (!newCatName.trim()) return;
    const res = await addComponentToCatalog({ data: { name: newCatName.trim(), category: newCatCategory, defaultUnit: newCatUnit, destination: newCatDestination } });
    if (res.success) {
      const refreshed = await getComponentCatalog();
      setCatalogList(refreshed.catalog || []);
      setNewCatName("");
      router.invalidate();
    } else {
      alert("Error adding component: " + res.error);
    }
  };

  const handleDeleteCatalog = async (id: string) => {
    const res = await deleteComponentFromCatalog({ data: { id } });
    if (res.success) {
      const refreshed = await getComponentCatalog();
      setCatalogList(refreshed.catalog || []);
      router.invalidate();
    }
  };

  const handleUpdateCatalog = async () => {
    if (!editingCatId || !editingCatData.name.trim()) return;
    const res = await updateComponentInCatalog({ data: { id: editingCatId, name: editingCatData.name.trim(), category: editingCatData.category, defaultUnit: editingCatData.defaultUnit, destination: editingCatData.destination } });
    if (res.success) {
      const refreshed = await getComponentCatalog();
      setCatalogList(refreshed.catalog || []);
      setEditingCatId(null);
      router.invalidate();
    } else {
      alert("Error updating component: " + res.error);
    }
  };

  const fetchHistory = async () => {
    const res = await getBomHistory();
    if (res.success) {
      setHistoryData(res.history);
      setHistoryOpen(true);
    }
  };

  const handleExport = async () => {
    const XLSX = await import("xlsx");
    const rows = [];
    for (const tower of towers) {
      if (tower.components.length === 0) {
         rows.push({ ID: "", Tower: tower.model, Component: "", Category: "", Qty: "", Unit: "" });
      } else {
         for (const comp of tower.components) {
            rows.push({
               ID: comp.id,
               Tower: tower.model,
               Component: comp.name,
               Category: comp.category,
               Qty: comp.qty,
               Unit: comp.unit
            });
         }
      }
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Matches");
    XLSX.writeFile(wb, "Tower_Internals_BOM.xlsx");
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    const XLSX = await import("xlsx");
    
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = evt.target?.result;
        const wb = XLSX.read(data, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(ws);
        
        // Current DB lookup
        const currentComps = new Map<string, any>();
        const currentTowers = new Map<string, string>(); // model lower -> id
        towers.forEach(t => {
           if (t.id) currentTowers.set(t.model.toLowerCase(), t.id);
           t.components.forEach(c => {
              if (c.id) currentComps.set(c.id, c);
           });
        });

        const inserts: any[] = [];
        const updates: any[] = [];
        const historyLog: any[] = [];
        let unchanged = 0;
        
        const fileIds = new Set<string>();
        const fileTowers = new Set<string>();

        for (const row of json as any[]) {
           const model = row.Tower;
           if (!model) continue;
           const modelLower = model.toLowerCase();
           const towerId = currentTowers.get(modelLower);
           
           if (!towerId) continue; // Ignore towers not in DB
           fileTowers.add(modelLower);

           if (!row.Component) continue; // Empty row

           const id = row.ID;
           if (id && currentComps.has(id)) {
              fileIds.add(id);
              const curr = currentComps.get(id);
              const isChanged = curr.name !== row.Component || curr.category !== row.Category || Number(curr.qty) !== Number(row.Qty) || curr.unit !== row.Unit;
              if (isChanged) {
                 updates.push({ id, name: row.Component, category: row.Category, qty: Number(row.Qty) || 0, unit: row.Unit || "" });
                 let changes = [];
                 if (curr.qty !== row.Qty) changes.push(`Qty: ${curr.qty} -> ${row.Qty}`);
                 if (curr.category !== row.Category) changes.push(`Cat: ${curr.category} -> ${row.Category}`);
                 historyLog.push({ action: "UPDATE", towerName: model, componentName: curr.name, details: changes.join(", ") });
              } else {
                 unchanged++;
              }
           } else {
              inserts.push({ towerId, name: row.Component, category: row.Category || "General", qty: Number(row.Qty) || 1, unit: row.Unit || "Set" });
              historyLog.push({ action: "INSERT", towerName: model, componentName: row.Component, details: "" });
           }
        }

        const deletes: string[] = [];
        towers.forEach(t => {
           if (fileTowers.has(t.model.toLowerCase())) {
              t.components.forEach(c => {
                 if (c.id && !fileIds.has(c.id)) {
                    deletes.push(c.id);
                    historyLog.push({ action: "DELETE", towerName: t.model, componentName: c.name, details: "" });
                 }
              });
           }
        });

        setImportDiff({ inserts, updates, deletes, unchanged, historyLog });
      } catch (err) {
        alert("Error parsing file format");
      }
      setIsImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    };
    reader.readAsBinaryString(file);
  };

  const confirmImport = async () => {
    if (!importDiff) return;
    setIsImporting(true);
    const res = await importBOM({ data: { inserts: importDiff.inserts, updates: importDiff.updates, deletes: importDiff.deletes, historyLog: importDiff.historyLog } });
    if (res.success) {
      setImportDiff(null);
      router.invalidate();
    } else {
      alert("Import failed: " + res.error);
    }
    setIsImporting(false);
  };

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
        (tab === "towers" || tab === "overview") && (
          <>
            <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] hover:bg-muted" onClick={() => setCatalogOpen(true)}>
              <BookOpen className="h-4 w-4" strokeWidth={1.75} /> {t("internals.actions.catalog")}
            </Button>
            <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] hover:bg-muted" onClick={fetchHistory}>
              <History className="h-4 w-4" strokeWidth={1.75} /> {t("internals.actions.history")}
            </Button>
            {tab === "towers" && (
              <>
                <Button variant="outline" className="h-9 gap-1.5 border-border text-[13px] hover:bg-muted" onClick={handleExport} disabled={isImporting}>
                  <Download className="h-4 w-4" strokeWidth={1.75} /> {t("common.export")}
                </Button>
                <input type="file" ref={fileRef} className="hidden" accept=".xlsx,.xls" onChange={handleImport} />
                <Button className="h-9 gap-1.5 bg-primary hover:bg-primary-dark text-[13px]" onClick={() => fileRef.current?.click()} disabled={isImporting}>
                  <PackageCheck className="h-4 w-4" strokeWidth={1.75} /> {isImporting ? t("internals.actions.importing") : t("internals.actions.import")}
                </Button>
              </>
            )}
          </>
        )
      }
    >
      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent className="sm:max-w-[750px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              Catálogo Maestro de Componentes
            </DialogTitle>
            <DialogDescription>Gestiona los componentes predefinidos que estarán disponibles al configurar el BOM de cada torre.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 items-center bg-muted/30 p-3 rounded-lg border border-border mt-2">
             <Input placeholder="Nombre del componente..." value={newCatName} onChange={e => setNewCatName(e.target.value)} className="h-8 text-[12px] flex-1" />
             <select value={newCatCategory} onChange={e => setNewCatCategory(e.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-[12px] w-[140px]">
                {categories.map(c => <option key={c} value={c}>{c}</option>)}
             </select>
             <select value={newCatUnit} onChange={e => setNewCatUnit(e.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-[12px] w-24">
                {standardUnits.map(u => <option key={u} value={u}>{u}</option>)}
             </select>
             <select value={newCatDestination} onChange={e => setNewCatDestination(e.target.value)} className="h-8 rounded-md border border-input bg-background px-2 text-[12px] w-[110px]">
                <option value="Fábrica">{t("internals.towers.destination.factory")}</option>
                <option value="Parque">{t("internals.towers.destination.site")}</option>
             </select>
             <Button size="sm" className="h-8 text-[12px]" onClick={handleAddCatalog}>Añadir</Button>
          </div>
          <div className="mt-4 border rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-2 font-semibold">Nombre</th>
                  <th className="px-4 py-2 font-semibold">Categoría</th>
                  <th className="px-4 py-2 font-semibold text-center">Und. Defecto</th>
                  <th className="px-4 py-2 font-semibold text-center">{t("internals.towers.destination")}</th>
                  <th className="px-4 py-2 font-semibold w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {catalogList.map((c) => (
                  <tr key={c.id} className="hover:bg-muted/30">
                    {editingCatId === c.id ? (
                      <>
                        <td className="px-4 py-2">
                          <Input value={editingCatData.name} onChange={e => setEditingCatData(prev => ({ ...prev, name: e.target.value }))} className="h-8 text-[12px] w-full" />
                        </td>
                        <td className="px-4 py-2">
                          <select value={editingCatData.category} onChange={e => setEditingCatData(prev => ({ ...prev, category: e.target.value }))} className="h-8 rounded-md border border-input bg-background px-2 text-[12px] w-full">
                            {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          <select value={editingCatData.defaultUnit} onChange={e => setEditingCatData(prev => ({ ...prev, defaultUnit: e.target.value }))} className="h-8 rounded-md border border-input bg-background px-2 text-[12px] w-full">
                            {standardUnits.map(u => <option key={u} value={u}>{u}</option>)}
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          <select 
                            value={editingCatData.name.trim().toUpperCase() === "ANCHOR CAGE" ? "Parque" : editingCatData.destination} 
                            disabled={editingCatData.name.trim().toUpperCase() === "ANCHOR CAGE"}
                            onChange={e => setEditingCatData(prev => ({ ...prev, destination: e.target.value }))} 
                            className={`h-8 rounded-md border border-input bg-background px-2 text-[12px] w-full ${editingCatData.name.trim().toUpperCase() === "ANCHOR CAGE" ? "cursor-not-allowed bg-muted/50 font-semibold" : ""}`}
                          >
                            <option value="Fábrica">{t("internals.towers.destination.factory")}</option>
                            <option value="Parque">{t("internals.towers.destination.site")}</option>
                          </select>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-success hover:bg-success/10 hover:text-success" onClick={handleUpdateCatalog}>
                              <PackageCheck className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:bg-muted" onClick={() => setEditingCatId(null)}>
                              <Plus className="h-4 w-4 rotate-45" />
                            </Button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-4 py-2 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{c.name}</span>
                            {c.name.trim().toUpperCase() === "ANCHOR CAGE" && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-primary/10 text-primary border border-primary/20">
                                {t("internals.towers.mandatory")}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">{c.category}</td>
                        <td className="px-4 py-2 text-center text-muted-foreground font-mono">{c.defaultUnit}</td>
                        <td className="px-4 py-2 text-center">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${c.destination === 'Parque' ? 'bg-primary-tint text-primary' : 'bg-muted text-muted-foreground'}`}>
                            {c.destination === 'Parque' ? t("internals.towers.destination.site") : t("internals.towers.destination.factory")}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity" style={{ opacity: 1 }}>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={() => { setEditingCatId(c.id); setEditingCatData({ name: c.name, category: c.category, defaultUnit: c.defaultUnit, destination: c.destination || "Fábrica" }); }}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            {c.name.trim().toUpperCase() !== "ANCHOR CAGE" && (
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-danger" onClick={() => handleDeleteCatalog(c.id)}>
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
                {catalogList.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">Catálogo vacío. Añade componentes arriba.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-[750px] max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Historial de Modificaciones (BOM)
            </DialogTitle>
            <DialogDescription>Registro de auditoría de todas las inserciones, modificaciones y eliminaciones.</DialogDescription>
          </DialogHeader>
          <div className="mt-2 border rounded-lg overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <tr>
                  <th className="px-4 py-2 font-semibold">Fecha</th>
                  <th className="px-4 py-2 font-semibold">Acción</th>
                  <th className="px-4 py-2 font-semibold">Torre</th>
                  <th className="px-4 py-2 font-semibold">Componente</th>
                  <th className="px-4 py-2 font-semibold">Detalles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {historyData.map((h, i) => (
                  <tr key={i} className="hover:bg-muted/30">
                    <td className="px-4 py-2 text-muted-foreground whitespace-nowrap">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2 font-mono">
                      <span className={`px-2 py-0.5 rounded text-[10px] ${h.action === "INSERT" ? "bg-success/20 text-success" : h.action === "DELETE" ? "bg-danger/20 text-danger" : "bg-warning/20 text-warning"}`}>
                        {h.action}
                      </span>
                    </td>
                    <td className="px-4 py-2">{h.towerName}</td>
                    <td className="px-4 py-2 font-medium">{h.componentName}</td>
                    <td className="px-4 py-2 text-muted-foreground">{h.details || "-"}</td>
                  </tr>
                ))}
                {historyData.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">No hay registros en el historial.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>
      <Tabs value={tab} className="w-full">
        <TabsContent value="overview" className="mt-0">
          {(() => {
            // 1. Suppliers Data
            const totalSuppliers = suppliers.length;
            const uniqueSupplierCountries = new Set(suppliers.flatMap((s: any) => s.contacts.map((c: any) => c.country))).size;

            // 2. Towers & BOM Data
            const totalTowers = towers.length;
            const totalComponents = catalogRes.length;
            const towersWithoutBom = towers.filter((t: any) => !t.components || t.components.length === 0).length;

            // 3. Contracts Data
            const activeContractsCount = contracts.filter((c: any) => c.status === "active").length;
            const activeContractSuppliersCount = new Set(contracts.filter((c: any) => c.status === "active").map((c: any) => c.supplierId)).size;
            
            // 4. Demand & Allocation Data
            const totalDemandProjects = demandProjects.length;
            const projectsWithoutSupplier = demandProjects.filter((p: any) => !p.contractAssignments || p.contractAssignments.length === 0).length;
            const projectsSecured = totalDemandProjects - projectsWithoutSupplier;
            
            // 5. Rules Data
            const totalRules = rules.length;

            // 6. Components Destination Breakdown
            const componentsToFactory = catalogRes.filter((c: any) => c.destination === 'Fábrica').length;
            const componentsToSite = catalogRes.filter((c: any) => c.destination === 'Parque').length;

            // Chart Data: Sourcing Risk
            let singleSourced = 0;
            let multiSourced = 0;
            let noSource = 0;

            demandProjects.forEach((p: any) => {
              const hasSup1 = p.supplier1Name && p.supplier1Name !== "-" && !p.supplier1Name.startsWith("Sin Asignar");
              const hasSup2 = p.supplier2Name && p.supplier2Name !== "-" && !p.supplier2Name.startsWith("Sin Asignar");
              
              if (hasSup1 && hasSup2) {
                multiSourced++;
              } else if (hasSup1 || hasSup2) {
                singleSourced++;
              } else {
                noSource++;
              }
            });

            const sourcingRiskData = [
              { name: 'Múltiples Proveedores', value: multiSourced, color: 'var(--color-success)' },
              { name: 'Single Sourced (1 Prov.)', value: singleSourced, color: 'var(--color-warning)' },
              { name: 'Sin Proveedor', value: noSource, color: 'var(--color-danger)' }
            ];

            // Chart Data: Demand by Month (Order Intake)
            const demandByMonthMap = new Map<string, { month: string, secured: number, atRisk: number }>();
            
            // Extract available years for filter
            const availableYears = Array.from(new Set(demandProjects
              .map((p: any) => p.exworksSchedule?.[0]?.month?.slice(0, 4))
              .filter(Boolean)
            )).sort();

            const filteredDemandProjects = chartYear === "All" 
              ? demandProjects 
              : demandProjects.filter((p: any) => p.exworksSchedule?.[0]?.month?.startsWith(chartYear));

            filteredDemandProjects.forEach((p: any) => {
              const monthRaw = p.exworksSchedule?.[0]?.month || '2026-06';
              if (monthRaw) {
                const month = monthRaw.slice(0, 7); // YYYY-MM
                if (!demandByMonthMap.has(month)) {
                  demandByMonthMap.set(month, { month, secured: 0, atRisk: 0 });
                }
                const isSecured = p.contractAssignments && p.contractAssignments.length > 0;
                const entry = demandByMonthMap.get(month)!;
                if (isSecured) entry.secured++;
                else entry.atRisk++;
              }
            });
            const demandByMonthData = Array.from(demandByMonthMap.values()).sort((a, b) => a.month.localeCompare(b.month));

            // Chart Data: Spend by Contract (Top 5)
            const spendByContractData = contracts
              .filter((c: any) => c.status === "active")
              .map((c: any) => {
                // Sum the base prices of ALL components included in this contract
                const bundleBasePrice = c.currencies ? c.currencies.reduce((sum: number, curr: any) => sum + (Number(curr.basePrice) || 0), 0) : 0;
                
                let avgFreight = 0;
                if (c.allowedManufacturers && c.allowedManufacturers.length > 0) {
                  const freights = c.allowedManufacturers.map((m: any) => Number(m.freightCost) || 0).filter((f: number) => f > 0);
                  if (freights.length > 0) {
                    avgFreight = freights.reduce((a: number, b: number) => a + b, 0) / freights.length;
                  }
                }

                // Material spend is the total bundled components price * sets
                const materialSpend = (c.targetVolumeSets || 0) * bundleBasePrice;
                const freightSpend = (c.targetVolumeSets || 0) * avgFreight;

                return {
                  name: c.contractName || c.id.slice(0, 8),
                  material: materialSpend,
                  freight: freightSpend,
                  spend: materialSpend + freightSpend,
                  currency: c.currencies?.[0]?.currency || 'EUR'
                };
              })
              .filter((c: any) => c.spend > 0)
              .sort((a: any, b: any) => b.spend - a.spend)
              .slice(0, 5);

            return (
              <>
                {/* 1. KPIs Estratégicos */}
                <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
                  <Kpi
                    label={t("internals.dashboard.projects")}
                    value={totalDemandProjects}
                    hint={
                      <div className="flex flex-col gap-1.5 w-full mt-1.5">
                        <div className="flex justify-between text-[10.5px] font-medium px-0.5">
                          <span className="text-success">{projectsSecured} {t("internals.dashboard.projects.covered")}</span>
                          <span className="text-danger">{projectsWithoutSupplier} {t("internals.dashboard.projects.unassigned")}</span>
                        </div>
                        <div className="h-1.5 w-full bg-danger/20 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-success transition-all duration-1000 ease-out" 
                            style={{ width: `${(projectsSecured / (totalDemandProjects || 1)) * 100}%` }}
                          />
                        </div>
                      </div>
                    }
                    icon={Building2}
                    accent={projectsWithoutSupplier > 0 ? "var(--color-danger)" : "var(--color-success)"}
                  />
                  <Kpi
                    label={t("internals.dashboard.towers")}
                    value={totalTowers}
                    hint={towersWithoutBom > 0 ? t("internals.dashboard.towers.unconfigured").replace("{{count}}", towersWithoutBom.toString()) : t("internals.dashboard.towers.allConfigured")}
                    icon={Layers3}
                    accent={towersWithoutBom > 0 ? "var(--color-warning)" : "var(--color-success)"}
                  />
                  <Kpi
                    label={t("internals.dashboard.components")}
                    value={totalComponents}
                    hint={
                      <div className="flex flex-col gap-1.5 w-full mt-1.5">
                        <div className="flex justify-between text-[10.5px] font-medium px-0.5">
                          <span className="text-primary">{componentsToFactory} {t("internals.dashboard.components.factory")}</span>
                          <span className="text-info">{componentsToSite} {t("internals.dashboard.components.site")}</span>
                        </div>
                        <div className="h-1.5 w-full bg-info/20 rounded-full overflow-hidden flex">
                          <div 
                            className="h-full bg-primary transition-all duration-1000 ease-out" 
                            style={{ width: `${(componentsToFactory / (totalComponents || 1)) * 100}%` }}
                          />
                        </div>
                      </div>
                    }
                    icon={Boxes}
                    accent="var(--color-primary)"
                  />
                  <Kpi
                    label={t("internals.dashboard.suppliers")}
                    value={totalSuppliers}
                    hint={t("internals.dashboard.suppliers.countries").replace("{{count}}", uniqueSupplierCountries.toString())}
                    icon={Globe2}
                    accent="var(--color-primary)"
                  />
                  <Kpi
                    label={t("internals.dashboard.contracts")}
                    value={activeContractsCount}
                    hint={t("internals.dashboard.contracts.suppliers").replace("{{count}}", activeContractSuppliersCount.toString())}
                    icon={FileText}
                    accent="var(--color-info)"
                  />
                  <Kpi
                    label={t("internals.dashboard.rules")}
                    value={totalRules}
                    hint={t("internals.dashboard.rules.operating")}
                    icon={Wrench}
                    accent="var(--color-chart-5)"
                  />
                </div>

                {/* 2. Gráficos Estratégicos */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
                  <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
                    <div className="mb-4 flex justify-between items-start">
                      <div>
                        <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
                          <TrendingDown className="h-4 w-4 text-muted-foreground" />
                          {t("internals.dashboard.chart.demand")}
                        </h3>
                        <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.dashboard.chart.demand.sub")}</p>
                      </div>
                      <select 
                        value={chartYear} 
                        onChange={(e) => setChartYear(e.target.value)}
                        className="text-[12px] border border-border bg-background rounded-md px-2 py-1 outline-none focus:ring-1 focus:ring-ring text-foreground"
                      >
                        <option value="All">{t("internals.dashboard.chart.demand.allYears")}</option>
                        {availableYears.map(y => (
                          <option key={y as string} value={y as string}>{y}</option>
                        ))}
                      </select>
                    </div>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        {(() => {
                          const formatMonth = (tickItem: string) => {
                            if (chartYear === "All") return tickItem;
                            const monthNum = tickItem.split('-')[1];
                            const months: Record<string, string> = {
                              '01': 'Ene', '02': 'Feb', '03': 'Mar', '04': 'Abr',
                              '05': 'May', '06': 'Jun', '07': 'Jul', '08': 'Ago',
                              '09': 'Sep', '10': 'Oct', '11': 'Nov', '12': 'Dic'
                            };
                            return months[monthNum] || tickItem;
                          };
                          
                          return (
                            <BarChart data={demandByMonthData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                              <XAxis dataKey="month" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={formatMonth} />
                              <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
                              <Tooltip cursor={{ fill: "var(--color-muted)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} labelFormatter={formatMonth} />
                          <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                          <Bar dataKey="secured" name="Cubiertos (Con Proveedor)" stackId="a" fill="var(--color-success)" radius={[0, 0, 0, 0]} />
                          <Bar dataKey="atRisk" name="En Riesgo (Sin Proveedor)" stackId="a" fill="var(--color-danger)" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          );
                        })()}
                      </ResponsiveContainer>
                    </div>
                  </Card>
                  
                  <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
                    <div className="mb-4">
                      <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                        {t("internals.dashboard.chart.sourcing")}
                      </h3>
                      <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.dashboard.chart.sourcing.sub")}</p>
                    </div>
                    <div className="h-[300px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
                          <Tooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} />
                          <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} verticalAlign="bottom" height={36}/>
                          <Pie
                            data={sourcingRiskData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={100}
                            innerRadius={60}
                            stroke="var(--color-card)"
                            strokeWidth={2}
                          >
                            {sourcingRiskData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>

                  <Card className="p-5 border-border rounded-xl shadow-[var(--shadow-sm)]">
                    <div className="mb-4 flex justify-between items-start">
                      <div>
                        <h3 className="text-[15px] font-medium text-foreground flex items-center gap-2">
                          <Tag className="h-4 w-4 text-muted-foreground" />
                          {t("internals.dashboard.chart.capex")}
                        </h3>
                        <p className="text-[12px] text-muted-foreground mt-0.5">{t("internals.dashboard.chart.capex.sub")}</p>
                      </div>
                    </div>
                    <div className="h-[300px]">
                      {spendByContractData.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={spendByContractData} layout="vertical" margin={{ top: 10, right: 30, left: 20, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={true} vertical={false} />
                            <XAxis type="number" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(val) => `€${(val / 1000000).toFixed(1)}M`} />
                            <YAxis dataKey="name" type="category" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} width={100} />
                            <Tooltip cursor={{ fill: "var(--color-muted)" }} contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }} formatter={(value: number, name: string, props: any) => [`${new Intl.NumberFormat('es-ES', { style: 'currency', currency: props.payload.currency, maximumFractionDigits: 0 }).format(value)}`, name]} />
                            <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                            <Bar dataKey="material" name="Costo Material" stackId="a" fill="var(--color-primary)" barSize={24} />
                            <Bar dataKey="freight" name="Flete y Logística" stackId="a" fill="var(--color-warning)" radius={[0, 4, 4, 0]} barSize={24} />
                          </BarChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-muted-foreground">
                          <FileText className="h-12 w-12 mb-3 opacity-20" />
                          <p className="text-[13px]">No hay contratos activos con precio asignado.</p>
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              </>
            );
          })()}
        </TabsContent>

        <TabsContent value="suppliers" className="mt-0">
          <SuppliersPanel />
        </TabsContent>

        <TabsContent value="towers" className="mt-0">
          <TowersPanel catalog={catalogList} />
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
                          {(s.components as string[]).map((c: string, i: number) => (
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

      {importDiff && (
        <Dialog open={true} onOpenChange={(v) => !v && setImportDiff(null)}>
          <DialogContent className="sm:max-w-[450px]">
            <DialogHeader>
              <DialogTitle>Confirm Import Changes</DialogTitle>
              <DialogDescription>
                Please review the modifications that will be applied to the database.
              </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-[13px] font-medium text-foreground">New Components (Inserts)</span>
                <Badge variant="secondary" className="bg-success-bg text-success">{importDiff.inserts.length}</Badge>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-[13px] font-medium text-foreground">Modified Components (Updates)</span>
                <Badge variant="secondary" className="bg-warning-bg text-warning">{importDiff.updates.length}</Badge>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-border">
                <span className="text-[13px] font-medium text-foreground">Removed Components (Deletes)</span>
                <Badge variant="secondary" className="bg-danger-bg text-danger">{importDiff.deletes.length}</Badge>
              </div>
              <div className="flex justify-between items-center py-2">
                <span className="text-[13px] font-medium text-muted-foreground">Unchanged (Ignored)</span>
                <span className="text-[13px] font-mono text-muted-foreground">{importDiff.unchanged}</span>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setImportDiff(null)} disabled={isImporting}>Cancel</Button>
              <Button className="bg-primary hover:bg-primary-dark" onClick={confirmImport} disabled={isImporting}>
                {isImporting ? "Saving..." : "Confirm & Save"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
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
// Tower form dialog (Edit Components)
// ============================================================
function TowerFormDialog({
  open,
  setOpen,
  onSave,
  tower,
  catalog
}: {
  open: boolean;
  setOpen: (o: boolean) => void;
  onSave: (data: any) => Promise<void>;
  tower: Tower;
  catalog: any[];
}) {
  const { t, lang } = useI18n();
  const [model, setModel] = useState(tower?.model || "");
  const [platform, setPlatform] = useState(tower?.platform || "");
  const [height, setHeight] = useState(tower?.height || "");
  const [components, setComponents] = useState<{ name: string; category: string; qty: number; unit: string }[]>(() => {
    const raw = (tower?.components as any) || [];
    if (!raw.some((c: any) => c.name.trim().toUpperCase() === "ANCHOR CAGE")) {
      return [{ name: "ANCHOR CAGE", category: "General", qty: 1, unit: "Set" }, ...raw];
    }
    return raw;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const addComponentRow = () => {
    setComponents([...components, { name: "", category: "General", qty: 1, unit: "Set" }]);
  };
  const removeComponentRow = (index: number) => {
    if (components[index]?.name?.trim().toUpperCase() === "ANCHOR CAGE") return;
    const newC = [...components];
    newC.splice(index, 1);
    setComponents(newC);
  };
  const updateComponent = (index: number, field: string, value: any) => {
    const newC = [...components];
    (newC[index] as any)[field] = value;
    if (field === "name") {
       const catEntry = catalog.find(x => x.name === value);
       if (catEntry) {
          (newC[index] as any)["category"] = catEntry.category;
          (newC[index] as any)["unit"] = catEntry.defaultUnit;
       }
    }
    setComponents(newC);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tower.model) return;
    setIsSubmitting(true);
    let compsToSave = components.filter((c) => c.name.trim() !== "");
    if (!compsToSave.some((c) => c.name.trim().toUpperCase() === "ANCHOR CAGE")) {
      compsToSave.unshift({
        name: "ANCHOR CAGE",
        category: "General",
        qty: 1,
        unit: "Set",
      });
    }
    await onSave({
      model: tower.model,
      platform: tower.platform,
      height: tower.height,
      components: compsToSave,
    });
    setIsSubmitting(false);
  };

  const categories = Array.from(INTERNALS_CATEGORIES);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-[700px] max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Components</DialogTitle>
          <DialogDescription>
            Modify the internal components BOM for <strong>{tower.model}</strong>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSave} className="flex flex-col gap-4 overflow-hidden mt-2">
          <div className="grid grid-cols-[2fr_1fr] gap-3 flex-shrink-0 opacity-70 pointer-events-none">
            <div className="grid gap-1.5">
              <Label className="text-[12px]">Model</Label>
              <Input required value={model} readOnly className="h-9 text-[13px] bg-muted/50" />
            </div>
            <div className="grid gap-1.5">
              <Label className="text-[12px]">Platform</Label>
              <Input value={platform} readOnly className="h-9 text-[13px] bg-muted/50" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="flex items-center justify-between mb-2">
              <Label className="text-[12px] font-semibold">Components BOM</Label>
              <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]" onClick={addComponentRow}>
                <Plus className="h-3 w-3 mr-1" /> Add Component
              </Button>
            </div>
            <div className="space-y-2">
              {components.map((c, i) => {
                const isAnchorCage = c.name.trim().toUpperCase() === "ANCHOR CAGE";
                return (
                  <div key={i} className={`flex items-center gap-2 ${isAnchorCage ? "bg-primary/[0.04] p-1.5 rounded-md border border-primary/20" : ""}`}>
                    <select
                      value={c.name}
                      disabled={isAnchorCage}
                      onChange={(e) => updateComponent(i, "name", e.target.value)}
                      className={`flex-1 h-8 rounded-md border border-input bg-background px-2 text-[12px] ${isAnchorCage ? "font-semibold bg-muted/40 cursor-not-allowed text-foreground" : ""}`}
                      required
                    >
                      <option value="" disabled>Select component...</option>
                      {catalog.map(cat => (
                        <option key={cat.id} value={cat.name}>{cat.name}</option>
                      ))}
                    </select>
                    <select
                      value={c.category}
                      onChange={(e) => updateComponent(i, "category", e.target.value)}
                      className="h-8 rounded-md border border-input bg-transparent px-2 text-[12px] w-[140px]"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={c.qty}
                      onChange={(e) => updateComponent(i, "qty", Number(e.target.value))}
                      className="w-20 h-8 text-[12px]"
                    />
                    <Input
                      placeholder="Unit"
                      value={c.unit}
                      onChange={(e) => updateComponent(i, "unit", e.target.value)}
                      className="w-16 h-8 text-[12px]"
                    />
                    {isAnchorCage ? (
                      <span className="inline-flex items-center justify-center px-2 h-8 rounded-md text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 shrink-0 select-none">
                        {t("internals.towers.mandatory")}
                      </span>
                    ) : (
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-danger" onClick={() => removeComponentRow(i)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                );
              })}
              {components.length === 0 && (
                <div className="text-[12px] text-muted-foreground text-center py-4 border rounded-md border-dashed">No components added.</div>
              )}
            </div>
          </div>
          <DialogFooter className="flex-shrink-0 pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isSubmitting} className="bg-primary">
              {isSubmitting ? "Saving..." : "Save Tower"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================
// Towers panel
// ============================================================
function TowersPanel({ catalog }: { catalog: any[] }) {
  const router = useRouter();
  const { towers } = Route.useLoaderData();
  const { t, lang } = useI18n();
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(towers[0]?.id || null);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const sorted = [...towers].sort((a, b) => {
      const aEmpty = a.components.length === 0;
      const bEmpty = b.components.length === 0;
      if (aEmpty && !bEmpty) return -1;
      if (!aEmpty && bEmpty) return 1;
      return 0;
    });

    if (!s) return sorted;
    return sorted.filter(
      (tw) =>
        tw.model.toLowerCase().includes(s) ||
        tw.platform.toLowerCase().includes(s) ||
        tw.height.toLowerCase().includes(s),
    );
  }, [q, towers]);
  const selected = towers.find((tw) => tw.id === selectedId) || towers[0];

  const [editDialogOpen, setEditDialogOpen] = useState(false);

  const handleEditSave = async (data: any) => {
    if (!selected) return;
    const res = await updateTowerInCatalog({ data: { id: selected.id, data } });
    if (res.success) {
      setEditDialogOpen(false);
      router.invalidate();
    } else {
      alert("Error updating: " + res.error);
    }
  };

  if (!towers.length) {
    return <div className="p-8 text-center text-muted-foreground">No towers found in catalog.</div>;
  }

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
                  onClick={() => { if (tw.id) setSelectedId(tw.id) }}
                  className={`w-full text-left px-4 py-3 border-b border-border transition-colors ${
                    active ? "bg-primary-tint" : "hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`font-mono text-[13px] ${active ? "text-primary font-semibold" : "text-foreground"}`}>{tw.model}</span>
                    {tw.components.length === 0 && (
                      <AlertTriangle className="h-4 w-4 text-warning flex-shrink-0 ml-2" strokeWidth={2} />
                    )}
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
            {selected.components.length === 0 ? (
              <p className="text-[12px] text-warning flex items-center gap-1.5 mt-1 font-medium">
                <AlertTriangle className="h-3.5 w-3.5" strokeWidth={2} />
                {t("internals.towers.pendingBom")}
              </p>
            ) : (
              <p className="text-[12px] text-muted-foreground mt-0.5">{selected.components.length} {t("internals.towers.components").toLowerCase()}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="bg-info-bg text-info font-normal text-[11px] mr-2">
              {selected.components.reduce((a, c) => a + c.qty, 0)} {t("internals.towers.units")}
            </Badge>
            <Button variant="ghost" size="sm" className="h-7 text-[11.5px] px-2 text-muted-foreground hover:text-foreground" onClick={() => setEditDialogOpen(true)}>
              <Edit2 className="h-3 w-3 mr-1.5" /> {t("internals.towers.manageBom")}
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="bg-muted/40">
              <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-5 py-2.5 font-semibold">Component</th>
                <th className="px-3 py-2.5 font-semibold">{t("internals.towers.category")}</th>
                <th className="px-3 py-2.5 font-semibold">{t("internals.towers.destination")}</th>
                <th className="px-5 py-2.5 font-semibold text-right">{t("internals.towers.qty")}</th>
              </tr>
            </thead>
            <tbody>
              {selected.components.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-12 text-center border-t border-border">
                    <div className="inline-flex flex-col items-center justify-center text-muted-foreground">
                      <AlertTriangle className="h-8 w-8 mb-3 text-warning/80" strokeWidth={1.5} />
                      <p className="text-[14px] font-medium text-foreground">{t("internals.towers.emptyTitle")}</p>
                      <p className="text-[13px] mt-1 max-w-[320px]">{t("internals.towers.emptyDesc")}</p>
                      <Button variant="outline" size="sm" className="mt-5 text-[12px] h-8" onClick={() => setEditDialogOpen(true)}>
                        {t("internals.towers.addManual")}
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                selected.components.map((c, i) => {
                  const isAnchorCage = c.name.trim().toUpperCase() === "ANCHOR CAGE";
                  const catEntry = catalog.find(cat => cat.name?.trim().toUpperCase() === c.name?.trim().toUpperCase());
                  const destination = isAnchorCage ? "Parque" : (catEntry?.destination || "Fábrica");
                  return (
                    <tr key={i} className={`border-t border-border hover:bg-muted/30 ${isAnchorCage ? "bg-primary/[0.02]" : ""}`}>
                      <td className="px-5 py-3 text-foreground">
                        <div className="flex items-center gap-2">
                          <span className={isAnchorCage ? "font-semibold" : ""}>{c.name}</span>
                          {isAnchorCage && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-primary/10 text-primary border border-primary/20">
                              {t("internals.towers.mandatory")}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-muted-foreground">{c.category}</td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${destination === 'Parque' ? 'bg-primary-tint text-primary font-semibold border border-primary/20' : 'bg-muted text-muted-foreground'}`}>
                          {destination === "Parque" ? `📍 ${t("internals.towers.destination.site")}` : t("internals.towers.destination.factory")}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-foreground">
                        {c.qty} <span className="text-[11px] text-muted-foreground ml-1">{c.unit}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {editDialogOpen && selected && (
        <TowerFormDialog open={editDialogOpen} setOpen={setEditDialogOpen} onSave={handleEditSave} tower={selected as any} catalog={catalog} />
      )}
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
  const { towers } = Route.useLoaderData();
  const { t, lang } = useI18n();
  const fmtCur = (v: number) =>
    new Intl.NumberFormat(lang === "es" ? "es-ES" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(v);

  // Derive initial price-list items from the project's tower BOM.
  const towerCode = project.towerModel.match(/T\d{3}/)?.[0] ?? towers[0]?.id;
  const tower = towers.find((tw) => tw.id === towerCode) ?? towers[0];

  // Deterministic mock unit prices per category — for presentation purposes.
  const priceByCategory: Record<string, number> = {
    "LV-Cables": 6200,
    "MV-Cables": 8400,
    "Tower Bolts": 38,
    "Cable Clamps": 1500,
    Busbars: 4500,
    "Ladders & Lifts": 28400,
    "Internal Platforms": 5200,
    "Electrical & Lighting": 1450,
    HVAC: 3200,
    General: 2100,
    Lifting: 28400,
    "Access & Safety": 4800,
    Electrical: 6200,
    Lighting: 1450,
    Bolting: 38,
  };
  const supplierForCategory: Record<string, string> = {
    "LV-Cables": "Lynxeo",
    "MV-Cables": "Prysmian",
    "Tower Bolts": "Nord-Lock Group",
    "Cable Clamps": "Niedax Group",
    Busbars: "Schneider Electric",
    "Ladders & Lifts": "Hailo Wind Systems",
    "Internal Platforms": "TurkSteel Internals",
    "Electrical & Lighting": "R. Stahl",
    HVAC: "Niedax Group",
    General: "TurkSteel Internals",
    Lifting: "Avanti Wind Systems",
    "Access & Safety": "Hailo Wind Systems",
    Electrical: "Schneider Electric",
    Lighting: "R. Stahl",
    Bolting: "Nord-Lock Group",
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

  const initialItems: PriceItem[] = tower ? tower.components.map((c, i) => ({
    id: `BOM-${i + 1}`,
    name: c.name,
    category: c.category,
    supplier: supplierForCategory[c.category] ?? "—",
    qty: c.qty * project.towersCount,
    unitPrice: priceByCategory[c.category] ?? 1000,
    // First mock decision: lifts & electrical big units go direct to park.
    directToPark: c.category === "Lifting" || c.name.includes("transformer"),
    extra: false,
  })) : [];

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

  const categories = Array.from(INTERNALS_CATEGORIES);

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