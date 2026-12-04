import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/page-shell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Layers,
  Search,
  Download,
  FileText,
  FileSpreadsheet,
  Ruler,
  Scale,
  Wrench,
  CheckCircle2,
  FlaskConical,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Loader2,
  CircleDot,
  Info,
  Pencil,
  Save,
  X,
} from "lucide-react";
import {
  getTowerEngineeringCatalog,
  getTowerEngineeringDetail,
  updateTowerEngineeringMetadata,
  type TowerEngineeringDetail,
  type TowerEngineeringSummary,
} from "@/functions/tower-catalog";
import { toast } from "sonner";

export const Route = createFileRoute("/towers")({
  loader: async () => {
    return await getTowerEngineeringCatalog();
  },
  component: TowerEngineeringCatalogPage,
});

type SortKey =
  | "towerCode"
  | "statusLabel"
  | "sectionsCount"
  | "hubHeightM"
  | "maxOuterDiameterM"
  | "maxPlateThicknessMm"
  | "steelWeightNetT"
  | "flangesWeightKg"
  | "totalSurfaceM2";

function fmtNum(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtInt(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return Math.round(val).toLocaleString("en-US");
}

function getStatusBadgeClass(statusCode: string): string {
  switch (statusCode) {
    case "50":
    case "FINAL_PDF":
      return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30";
    case "40":
    case "PROC_FINAL":
      return "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30";
    case "25":
    case "PREDESIGN_FINAL":
      return "bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30";
    case "PROC":
      return "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30";
    case "DEV":
      return "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30";
    case "MLC_ONLY":
      return "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/30";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

function getSourceBadge(sourceType: string): { label: string; className: string } {
  switch (sourceType) {
    case "FINAL_PDF":
      return {
        label: "Final PDF",
        className: "bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
    case "PROCUREMENT_EXCEL":
      return {
        label: "For Procurement",
        className: "bg-blue-600/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
      };
    case "PROCUREMENT_EXCEL_ARCHIVED":
      return {
        label: "Proc. (Archived)",
        className: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    case "MLC_EXCEL":
      return {
        label: "MLC Excel",
        className: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-400/30",
      };
    default:
      return {
        label: "No File",
        className: "bg-muted text-muted-foreground border-border",
      };
  }
}

const OFFICIAL_TOWER_STATUSES: Array<{ code: string; label: string }> = [
  { code: "50", label: "Status 50: Serial production" },
  { code: "40", label: "Status 40: First wind farm 0-series" },
  { code: "25", label: "Status 25: Prototype" },
  { code: "FINAL_PDF", label: "Final Drawing (PDF)" },
  { code: "PROC_FINAL", label: "For Procurement (Final)" },
  { code: "PROC", label: "For Procurement" },
  { code: "PREDESIGN_FINAL", label: "Final Pre-design" },
  { code: "DEV", label: "Development / Concept" },
  { code: "MLC_ONLY", label: "MLC Only (Preliminary)" },
];

function TowerEngineeringCatalogPage() {
  const loaderData = Route.useLoaderData();
  const [towers, setTowers] = useState<TowerEngineeringSummary[]>(loaderData.towers);
  const { stats } = loaderData;

  const [search, setSearch] = useState("");
  const [familyFilter, setFamilyFilter] = useState<string>("ALL");
  const [normFilter, setNormFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("towerCode");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Detail modal state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TowerEngineeringDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [platesOnlyFilter, setPlatesOnlyFilter] = useState(true);

  // Quick-Edit Teamcenter Drawing / Status state
  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [editDrawingNo, setEditDrawingNo] = useState("");
  const [editRevision, setEditRevision] = useState("");
  const [editAnchorCageDrw, setEditAnchorCageDrw] = useState("");
  const [editStatusCode, setEditStatusCode] = useState("50");

  const uniqueStatuses = useMemo(
    () => Array.from(new Set(towers.map((t) => t.statusLabel))).sort(),
    [towers]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = towers.filter((t) => {
      if (familyFilter !== "ALL" && t.towerFamily !== familyFilter) return false;
      if (normFilter !== "ALL" && t.designNorm !== normFilter) return false;
      if (statusFilter !== "ALL" && t.statusLabel !== statusFilter) return false;
      if (sourceFilter !== "ALL" && t.sourceType !== sourceFilter) return false;
      if (q) {
        const hay = [
          t.towerCode,
          t.folderName,
          t.drawingNumber,
          t.drawingRevision,
          t.turbineModels,
          t.platform,
          t.steelGrades,
          t.statusLabel,
          t.sourceFile,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (typeof av === "string" || typeof bv === "string") {
        const sa = String(av ?? "").toLowerCase();
        const sb = String(bv ?? "").toLowerCase();
        return sortDir === "asc" ? sa.localeCompare(sb) : sb.localeCompare(sa);
      }
      const na = typeof av === "number" ? av : -1;
      const nb = typeof bv === "number" ? bv : -1;
      return sortDir === "asc" ? na - nb : nb - na;
    });

    return sorted;
  }, [towers, search, familyFilter, normFilter, statusFilter, sourceFilter, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "towerCode" || key === "statusLabel" ? "asc" : "desc");
    }
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="w-3 h-3 opacity-40" />;
    return sortDir === "asc" ? (
      <ArrowUp className="w-3 h-3 text-primary" />
    ) : (
      <ArrowDown className="w-3 h-3 text-primary" />
    );
  };

  const handleOpenDetail = async (row: TowerEngineeringSummary) => {
    setSelectedId(row.id);
    setDetail(null);
    setIsEditingMeta(false);
    setLoadingDetail(true);
    try {
      const res = await getTowerEngineeringDetail({ data: { id: row.id } });
      setDetail(res);
    } catch (err: unknown) {
      toast.error("Failed to load tower engineering details: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleStartEditMeta = () => {
    if (!detail) return;
    setEditDrawingNo(detail.tower.drawingNumber || "");
    setEditRevision(detail.tower.drawingRevision || "");
    setEditAnchorCageDrw(detail.tower.anchorCageDrawing || "");
    const matchingStatus = OFFICIAL_TOWER_STATUSES.find((s) => s.code === detail.tower.statusCode);
    setEditStatusCode(matchingStatus ? matchingStatus.code : "50");
    setIsEditingMeta(true);
  };

  const handleSaveMeta = async () => {
    if (!detail) return;
    const statusPreset =
      OFFICIAL_TOWER_STATUSES.find((s) => s.code === editStatusCode) || OFFICIAL_TOWER_STATUSES[0];
    setIsSavingMeta(true);
    try {
      const updated = await updateTowerEngineeringMetadata({
        data: {
          id: detail.tower.id,
          drawingNumber: editDrawingNo.trim() || null,
          drawingRevision: editRevision.trim() || null,
          anchorCageDrawing: editAnchorCageDrw.trim() || null,
          statusCode: statusPreset.code,
          statusLabel: statusPreset.label,
          maturityStage: statusPreset.label,
        },
      });
      setDetail((prev) => (prev ? { ...prev, tower: updated } : prev));
      setTowers((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setIsEditingMeta(false);
      toast.success(
        `Updated ${updated.towerCode} (${updated.designNorm}). Drawing reference is now synced with the Supplier Portal & Quotation PDF.`
      );
    } catch (err: unknown) {
      toast.error(
        "Failed to save drawing metadata: " + (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Tower Code",
      "Family",
      "Norm",
      "Status Code",
      "Status Label",
      "Source Type",
      "Drawing Number",
      "Revision",
      "Platform",
      "Turbines",
      "Sections",
      "Hub Height (m)",
      "Total Length (m)",
      "Max Outer Dia (m)",
      "Max Section Length (m)",
      "Max Section Weight (t)",
      "Max Plate Thickness (mm)",
      "Net Steel (t)",
      "Steel w/ Tol (t)",
      "Flanges Net (kg)",
      "Total Surface (m2)",
      "Steel Grades",
      "Source File",
    ];
    const escapeCell = (val: unknown): string => {
      const s = val === null || val === undefined ? "" : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = filtered.map((t) =>
      [
        t.towerCode,
        t.towerFamily,
        t.designNorm,
        t.statusCode,
        t.statusLabel,
        t.sourceType,
        t.drawingNumber,
        t.drawingRevision,
        t.platform,
        t.turbineModels,
        t.sectionsCount,
        t.hubHeightM,
        t.towerTotalLengthM,
        t.maxOuterDiameterM,
        t.maxSectionLengthM,
        t.maxSectionWeightT,
        t.maxPlateThicknessMm,
        t.steelWeightNetT,
        t.steelWeightWithTolT,
        t.flangesWeightKg,
        t.totalSurfaceM2,
        t.steelGrades,
        t.sourceFile,
      ]
        .map(escapeCell)
        .join(",")
    );
    const csv = [headers.map(escapeCell).join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `VEGA_Tower_Engineering_Catalog_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success(`Exported ${filtered.length} tower configurations to CSV.`);
  };

  const procurementReadyCount = useMemo(
    () =>
      towers.filter((t) =>
        ["50", "40", "25", "FINAL_PDF", "PROC_FINAL", "PROC", "PREDESIGN_FINAL"].includes(t.statusCode)
      ).length,
    [towers]
  );

  const devConceptCount = useMemo(
    () => towers.filter((t) => t.statusCode === "DEV").length,
    [towers]
  );

  return (
    <PageShell
      title="Tower Engineering Catalog"
      subtitle="Centralized MTF Tower Development repository — Final PDF drawings, For Procurement specifications, sections, flanges & plate geometry"
      actions={
        <Button size="sm" variant="outline" onClick={handleExportCsv} className="h-9 text-xs gap-1.5">
          <Download className="w-3.5 h-3.5" />
          Export CSV ({filtered.length})
        </Button>
      }
    >
      <div className="space-y-5">
        {/* KPI RIBBON */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground uppercase tracking-wider">
                  Total Tower Configs
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-foreground">{stats.totalRecords}</span>
                  <span className="text-xs text-muted-foreground">
                    ({stats.uniqueTowerCodes} unique folders)
                  </span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground uppercase tracking-wider">
                  Full Geometry & Sections
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {stats.withSectionsData}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    ({Math.round((stats.withSectionsData / Math.max(1, stats.totalRecords)) * 100)}% coverage)
                  </span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground uppercase tracking-wider">
                  Released / Procurement Ready
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {procurementReadyCount}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    PDF + For Procurement
                  </span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
            </div>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11.5px] font-medium text-muted-foreground uppercase tracking-wider">
                  Development / Concept
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-violet-600 dark:text-violet-400">
                    {devConceptCount}
                  </span>
                  <span className="text-xs text-muted-foreground">TS999 / XXX pre-design</span>
                </div>
              </div>
              <div className="h-10 w-10 rounded-xl bg-violet-500/10 text-violet-600 flex items-center justify-center">
                <FlaskConical className="w-5 h-5" />
              </div>
            </div>
          </Card>
        </div>

        {/* FILTER TOOLBAR */}
        <Card className="p-3.5 border border-border/80 rounded-xl bg-card">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search tower code, drawing no., turbine (N163, N175), steel grade..."
                className="pl-9 h-9 text-xs bg-background"
              />
            </div>

            <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-lg border border-border/50">
              {(["ALL", "TS", "TCS", "TC"] as const).map((fam) => (
                <button
                  key={fam}
                  type="button"
                  onClick={() => setFamilyFilter(fam)}
                  className={`px-2.5 py-1 rounded-md text-[11.5px] font-semibold transition-colors ${
                    familyFilter === fam
                      ? "bg-[#0D3A6B] text-white shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {fam === "ALL" ? "All Families" : fam}
                </button>
              ))}
            </div>

            <select
              value={normFilter}
              onChange={(e) => setNormFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="ALL">All Norms (IEC & DIBt)</option>
              <option value="IEC">IEC / International</option>
              <option value="DIBt">DIBt (DE / AT)</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs max-w-[210px]"
            >
              <option value="ALL">All Statuses</option>
              {uniqueStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
            >
              <option value="ALL">All Sources</option>
              <option value="FINAL_PDF">Final Drawing (PDF)</option>
              <option value="PROCUREMENT_EXCEL">For Procurement Excel</option>
              <option value="MLC_EXCEL">MLC Excel (Fallback)</option>
              <option value="NONE">No Engineering File</option>
            </select>

            <span className="text-xs text-muted-foreground ml-auto font-medium">
              Showing <strong className="text-foreground">{filtered.length}</strong> / {towers.length}
            </span>
          </div>
        </Card>

        {/* MASTER TABLE */}
        <Card className="p-0 border border-border/80 rounded-xl bg-card overflow-hidden">
          <div className="overflow-x-auto max-h-[calc(100vh-340px)] min-h-[380px]">
            <table className="w-full text-xs border-collapse min-w-[1160px]">
              <thead className="sticky top-0 z-20 bg-[#0D3A6B] text-white">
                <tr className="text-left text-[10.5px] uppercase tracking-wider select-none">
                  <th
                    className="px-4 py-3 font-bold cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("towerCode")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Tower Code</span>
                      {renderSortIcon("towerCode")}
                    </div>
                  </th>
                  <th className="px-2.5 py-3 font-semibold text-center whitespace-nowrap">Norm</th>
                  <th
                    className="px-3 py-3 font-semibold cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("statusLabel")}
                  >
                    <div className="flex items-center gap-1.5">
                      <span>Status / Maturity</span>
                      {renderSortIcon("statusLabel")}
                    </div>
                  </th>
                  <th className="px-3 py-3 font-semibold whitespace-nowrap">Source</th>
                  <th className="px-3 py-3 font-semibold whitespace-nowrap">Drawing No.</th>
                  <th
                    className="px-2.5 py-3 font-semibold text-center cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("sectionsCount")}
                  >
                    <div className="flex items-center justify-center gap-1">
                      <span>Sec.</span>
                      {renderSortIcon("sectionsCount")}
                    </div>
                  </th>
                  <th
                    className="px-2.5 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("hubHeightM")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Hub H (m)</span>
                      {renderSortIcon("hubHeightM")}
                    </div>
                  </th>
                  <th
                    className="px-2.5 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("maxOuterDiameterM")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Max Ø (m)</span>
                      {renderSortIcon("maxOuterDiameterM")}
                    </div>
                  </th>
                  <th
                    className="px-2.5 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("maxPlateThicknessMm")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Max t (mm)</span>
                      {renderSortIcon("maxPlateThicknessMm")}
                    </div>
                  </th>
                  <th
                    className="px-3 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("steelWeightNetT")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Net Steel (t)</span>
                      {renderSortIcon("steelWeightNetT")}
                    </div>
                  </th>
                  <th
                    className="px-3 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("flangesWeightKg")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Flanges (kg)</span>
                      {renderSortIcon("flangesWeightKg")}
                    </div>
                  </th>
                  <th
                    className="px-3 py-3 font-semibold text-right cursor-pointer whitespace-nowrap"
                    onClick={() => handleSort("totalSurfaceM2")}
                  >
                    <div className="inline-flex items-center gap-1">
                      <span>Surface (m²)</span>
                      {renderSortIcon("totalSurfaceM2")}
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((t) => {
                  const srcBadge = getSourceBadge(t.sourceType);
                  return (
                    <tr
                      key={t.id}
                      onClick={() => handleOpenDetail(t)}
                      className="hover:bg-primary/[0.04] cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-2.5">
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>{t.towerCode}</span>
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-muted text-muted-foreground">
                            {t.towerFamily}
                          </span>
                        </div>
                        {(t.turbineModels || t.platform) && (
                          <div className="text-[10.5px] text-muted-foreground truncate max-w-[200px]">
                            {[t.platform, t.turbineModels].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 text-center">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold ${
                            t.designNorm === "DIBt"
                              ? "border-amber-500/40 text-amber-700 dark:text-amber-300 bg-amber-500/10"
                              : "border-primary/30 text-primary bg-primary/5"
                          }`}
                        >
                          {t.designNorm}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline" className={`text-[10.5px] font-semibold ${getStatusBadgeClass(t.statusCode)}`}>
                          {t.statusLabel}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge variant="outline" className={`text-[10px] font-medium ${srcBadge.className}`}>
                          {srcBadge.label}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-foreground max-w-[180px] truncate" title={t.drawingNumber || ""}>
                        {t.drawingNumber || <span className="text-muted-foreground/60">—</span>}
                      </td>
                      <td className="px-2.5 py-2.5 text-center font-mono font-bold text-foreground">
                        {t.sectionsCount ? `${t.sectionsCount}x` : "—"}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono">{fmtNum(t.hubHeightM, 1)}</td>
                      <td className="px-2.5 py-2.5 text-right font-mono">{fmtNum(t.maxOuterDiameterM, 2)}</td>
                      <td className="px-2.5 py-2.5 text-right font-mono">{fmtNum(t.maxPlateThicknessMm, 1)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-primary">
                        {fmtNum(t.steelWeightNetT, 1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtInt(t.flangesWeightKg)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{fmtInt(t.totalSurfaceM2)}</td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-muted-foreground">
                      No towers match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* TOWER DETAIL MODAL */}
      <Dialog open={selectedId !== null} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-w-5xl max-h-[88vh] overflow-y-auto bg-card border-border">
          {loadingDetail || !detail ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-muted-foreground text-xs">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
              Loading full engineering data (sections, flanges, bolts & shell plates)...
            </div>
          ) : (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-lg font-bold text-foreground">
                      {detail.tower.towerCode}
                    </DialogTitle>
                    <Badge variant="outline" className="text-[10.5px] font-bold">
                      {detail.tower.designNorm}
                    </Badge>
                    <Badge variant="outline" className={`text-[10.5px] font-semibold ${getStatusBadgeClass(detail.tower.statusCode)}`}>
                      {detail.tower.statusLabel}
                    </Badge>
                    <Badge variant="outline" className={`text-[10.5px] ${getSourceBadge(detail.tower.sourceType).className}`}>
                      {getSourceBadge(detail.tower.sourceType).label}
                    </Badge>
                  </div>
                  {!isEditingMeta && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleStartEditMeta}
                      className="h-8 text-xs gap-1.5 border-[#0D3A6B]/30 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit Drawing / Status
                    </Button>
                  )}
                </div>
                <DialogDescription className="text-xs text-muted-foreground">
                  {[
                    detail.tower.platform,
                    detail.tower.turbineModels,
                    detail.tower.drawingNumber ? `Drawing: ${detail.tower.drawingNumber}` : null,
                    detail.tower.drawingRevision ? `Rev: ${detail.tower.drawingRevision}` : null,
                    detail.tower.documentDate ? `Doc Date: ${detail.tower.documentDate}` : null,
                  ]
                    .filter(Boolean)
                    .join("  ·  ")}
                </DialogDescription>
              </DialogHeader>

              {isEditingMeta && (
                <Card className="p-4 border border-[#0D3A6B]/30 bg-blue-50/40 dark:bg-blue-950/20 space-y-3 mt-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#0D3A6B] dark:text-blue-300">
                      Teamcenter Governance — Edit Official Drawing &amp; Status ({detail.tower.towerCode} · {detail.tower.designNorm})
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setIsEditingMeta(false)}
                      disabled={isSavingMeta}
                      className="h-7 px-2 text-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground block">
                        Drawing Number ({detail.tower.designNorm})
                      </label>
                      <Input
                        value={editDrawingNo}
                        onChange={(e) => setEditDrawingNo(e.target.value)}
                        placeholder="e.g. 01430-E0005740380"
                        className="h-8 text-xs font-mono bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground block">
                        Valid Revision
                      </label>
                      <Input
                        value={editRevision}
                        onChange={(e) => setEditRevision(e.target.value)}
                        placeholder="e.g. Rev 03 / A"
                        className="h-8 text-xs font-mono bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground block">
                        Anchor Cage Drawing
                      </label>
                      <Input
                        value={editAnchorCageDrw}
                        onChange={(e) => setEditAnchorCageDrw(e.target.value)}
                        placeholder="Optional (TS towers)"
                        className="h-8 text-xs font-mono bg-background"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-foreground block">
                        Design Status / Maturity
                      </label>
                      <select
                        value={editStatusCode}
                        onChange={(e) => setEditStatusCode(e.target.value)}
                        className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {OFFICIAL_TOWER_STATUSES.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-muted-foreground">
                      Changes immediately reflect in Supplier Portal RFQs and Quotation PDF receipts.
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setIsEditingMeta(false)}
                        disabled={isSavingMeta}
                        className="h-8 text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleSaveMeta}
                        disabled={isSavingMeta}
                        className="h-8 text-xs gap-1.5 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {isSavingMeta ? "Saving..." : "Save Changes"}
                      </Button>
                    </div>
                  </div>
                </Card>
              )}

              <Tabs defaultValue="overview" className="w-full mt-2">
                <TabsList className="bg-muted/40 p-1 rounded-lg">
                  <TabsTrigger value="overview" className="text-xs gap-1.5">
                    <Info className="w-3.5 h-3.5" /> Overview
                  </TabsTrigger>
                  <TabsTrigger value="sections" className="text-xs gap-1.5">
                    <Ruler className="w-3.5 h-3.5" /> Sections ({detail.sections.length})
                  </TabsTrigger>
                  <TabsTrigger value="flanges" className="text-xs gap-1.5">
                    <CircleDot className="w-3.5 h-3.5" /> Flanges & Bolts ({detail.flanges.length})
                  </TabsTrigger>
                  <TabsTrigger value="shells" className="text-xs gap-1.5">
                    <Scale className="w-3.5 h-3.5" /> Shell Plates ({detail.shells.length})
                  </TabsTrigger>
                </TabsList>

                {/* TAB 1: OVERVIEW */}
                <TabsContent value="overview" className="mt-4 space-y-4 text-xs">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <Card className="p-3.5 bg-muted/20 border-border/70 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" /> Identification & Governance
                      </h4>
                      <div className="flex justify-between"><span className="text-muted-foreground">Drawing No.:</span><span className="font-mono font-semibold">{detail.tower.drawingNumber || "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Revision:</span><span className="font-mono">{detail.tower.drawingRevision || "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Anchor Cage Drw:</span><span className="font-mono">{detail.tower.anchorCageDrawing || "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Notch Class:</span><span className="font-mono">{detail.tower.notchClass || "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Damper 2. EF:</span><span>{detail.tower.damper2Ef || "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">1st EF (Elast/Rig):</span><span className="font-mono">{fmtNum(detail.tower.eigenfrequencyElasticHz, 4)} / {fmtNum(detail.tower.eigenfrequencyRigidHz, 4)} Hz</span></div>
                    </Card>

                    <Card className="p-3.5 bg-muted/20 border-border/70 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Ruler className="w-3.5 h-3.5" /> Dimensions & Transport Envelope
                      </h4>
                      <div className="flex justify-between"><span className="text-muted-foreground">Sections:</span><span className="font-mono font-semibold">{detail.tower.sectionsCount ?? "—"}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Hub / Tip Height:</span><span className="font-mono">{fmtNum(detail.tower.hubHeightM, 1)} m / {fmtNum(detail.tower.tipHeightM, 1)} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Tower Length:</span><span className="font-mono">{fmtNum(detail.tower.towerTotalLengthM, 2)} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Outer Ø (Top / Max):</span><span className="font-mono">{fmtNum(detail.tower.topOuterDiameterM, 2)} m / {fmtNum(detail.tower.maxOuterDiameterM, 2)} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Max Section Length:</span><span className="font-mono">{fmtNum(detail.tower.maxSectionLengthM, 2)} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Plate Thickness (Min/Max):</span><span className="font-mono">{fmtNum(detail.tower.minPlateThicknessMm, 1)} – {fmtNum(detail.tower.maxPlateThicknessMm, 1)} mm</span></div>
                    </Card>

                    <Card className="p-3.5 bg-muted/20 border-border/70 space-y-1.5">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5" /> Mass, Surface & Welding
                      </h4>
                      <div className="flex justify-between"><span className="text-muted-foreground">Net Steel (w/o tol):</span><span className="font-mono font-bold text-primary">{fmtNum(detail.tower.steelWeightNetT, 2)} t</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Steel w/ Upper Tol:</span><span className="font-mono">{fmtNum(detail.tower.steelWeightWithTolT, 2)} t</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Total (incl. Int & Tol):</span><span className="font-mono font-semibold">{fmtNum(detail.tower.totalWeightWithIntTolT, 2)} t</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Flanges (Net / Gross):</span><span className="font-mono">{fmtInt(detail.tower.flangesWeightKg)} / {fmtInt(detail.tower.flangesWeightGrossKg)} kg</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Surface / Welding:</span><span className="font-mono">{fmtInt(detail.tower.totalSurfaceM2)} m² / {fmtInt(detail.tower.totalWeldingLengthM)} m</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">Max Section Weight:</span><span className="font-mono">{fmtNum(detail.tower.maxSectionWeightT, 1)} t</span></div>
                    </Card>
                  </div>

                  <Card className="p-3.5 bg-muted/15 border-border/70 space-y-1.5">
                    <div className="flex flex-wrap gap-x-6 gap-y-1">
                      <div>
                        <span className="text-muted-foreground font-medium">Steel Grades: </span>
                        <span className="font-mono font-semibold text-foreground">{detail.tower.steelGrades || "—"}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground font-medium">RNA Mass: </span>
                        <span className="font-mono text-foreground">{detail.tower.rnaMassKg ? `${fmtInt(detail.tower.rnaMassKg)} kg` : "—"}</span>
                      </div>
                    </div>
                    {detail.tower.loadsNote && (
                      <div className="text-[11px] text-muted-foreground">
                        <strong className="text-foreground">Loads Note:</strong> {detail.tower.loadsNote}
                      </div>
                    )}
                    <div className="text-[11px] text-muted-foreground break-all pt-1 border-t border-border/40">
                      <strong className="text-foreground">Source File:</strong> {detail.tower.folderName}\{detail.tower.sourceFile || "—"}
                      {detail.tower.companionFile && (
                        <> · <strong className="text-foreground">Companion Excel:</strong> {detail.tower.companionFile}</>
                      )}
                    </div>
                  </Card>
                </TabsContent>

                {/* TAB 2: SECTIONS */}
                <TabsContent value="sections" className="mt-4">
                  <div className="border border-border rounded-lg overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left">Section</th>
                          <th className="px-3 py-2 text-right">Length (m)</th>
                          <th className="px-3 py-2 text-right">Net Steel (t)</th>
                          <th className="px-3 py-2 text-right">w/ Tol (t)</th>
                          <th className="px-3 py-2 text-right">Painting (t)</th>
                          <th className="px-3 py-2 text-right">Internals (t)</th>
                          <th className="px-3 py-2 text-right">Total (t)</th>
                          <th className="px-3 py-2 text-right">Surface (m²)</th>
                          <th className="px-3 py-2 text-right">Max Ø (mm)</th>
                          <th className="px-3 py-2 text-right">Max t (mm)</th>
                          <th className="px-3 py-2 text-center">Plates</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {detail.sections.map((s) => (
                          <tr key={s.id} className="hover:bg-muted/20">
                            <td className="px-3 py-2 font-semibold">{s.sectionLabel}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.lengthM, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-primary">{fmtNum(s.weightNetT, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.weightWithTolT, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.paintingWeightT, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.internalsWeightT, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono font-bold">{fmtNum(s.totalWeightT, 2)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.surfaceM2, 1)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtInt(s.maxOuterDiameterMm)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtNum(s.maxThicknessMm, 1)}</td>
                            <td className="px-3 py-2 text-center font-mono">{s.platesCount ?? 0}</td>
                          </tr>
                        ))}
                        {detail.sections.length === 0 && (
                          <tr>
                            <td colSpan={11} className="py-8 text-center text-muted-foreground">
                              No section breakdown extracted for this tower.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </TabsContent>

                {/* TAB 3: FLANGES & BOLTS */}
                <TabsContent value="flanges" className="mt-4">
                  <div className="border border-border rounded-lg overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left">#</th>
                          <th className="px-3 py-2 text-left">Flange</th>
                          <th className="px-3 py-2 text-center">Bolts</th>
                          <th className="px-3 py-2 text-right">Bolt Circle (mm)</th>
                          <th className="px-3 py-2 text-right">H × W (mm)</th>
                          <th className="px-3 py-2 text-right">Outer Ø (mm)</th>
                          <th className="px-3 py-2 text-right">Gross (kg)</th>
                          <th className="px-3 py-2 text-right">Net (kg)</th>
                          <th className="px-3 py-2 text-left">Grade / Drawing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {detail.flanges.map((f) => (
                          <tr key={f.id} className="hover:bg-muted/20">
                            <td className="px-3 py-2 font-mono text-muted-foreground">{f.flangeIndex}</td>
                            <td className="px-3 py-2 font-semibold">{f.flangeName}</td>
                            <td className="px-3 py-2 text-center font-mono">
                              {f.boltCount || f.boltSize ? `${f.boltCount ?? "?"}x ${f.boltSize ?? ""}` : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtInt(f.boltCircleDiameterMm)}</td>
                            <td className="px-3 py-2 text-right font-mono">
                              {f.flangeHeightMm || f.flangeWidthMm
                                ? `${fmtInt(f.flangeHeightMm)} × ${fmtInt(f.flangeWidthMm)}`
                                : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">{fmtInt(f.outerDiameterMm)}</td>
                            <td className="px-3 py-2 text-right font-mono">{fmtInt(f.weightGrossKg)}</td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-primary">{fmtInt(f.weightNetKg)}</td>
                            <td className="px-3 py-2 font-mono text-[11px]">
                              {[f.steelGrade, f.drawingNumber].filter(Boolean).join(" · ") || "—"}
                            </td>
                          </tr>
                        ))}
                        {detail.flanges.length === 0 && (
                          <tr>
                            <td colSpan={9} className="py-8 text-center text-muted-foreground">
                              No flange data extracted for this tower.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </TabsContent>

                {/* TAB 4: SHELLS / PLATES */}
                <TabsContent value="shells" className="mt-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5" />
                      Ring-by-ring shell geometry from top to bottom
                    </span>
                    <label className="flex items-center gap-1.5 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={platesOnlyFilter}
                        onChange={(e) => setPlatesOnlyFilter(e.target.checked)}
                        className="rounded border-border"
                      />
                      <span>Show steel plates only (hide flanges & necks)</span>
                    </label>
                  </div>
                  <div className="border border-border rounded-lg overflow-x-auto max-h-[380px]">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-muted/90 backdrop-blur text-[10.5px] uppercase text-muted-foreground">
                        <tr>
                          <th className="px-2.5 py-2 text-center">Sec</th>
                          <th className="px-2.5 py-2 text-left">Ring</th>
                          <th className="px-2.5 py-2 text-center">Type</th>
                          <th className="px-2.5 py-2 text-right">hi (mm)</th>
                          <th className="px-2.5 py-2 text-right">t (mm)</th>
                          <th className="px-2.5 py-2 text-right">Da(OK)</th>
                          <th className="px-2.5 py-2 text-right">H(OK)</th>
                          <th className="px-2.5 py-2 text-left">Grade</th>
                          <th className="px-2.5 py-2 text-right">Surf (m²)</th>
                          <th className="px-2.5 py-2 text-right">Weight (kg)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {detail.shells
                          .filter((sh) => !platesOnlyFilter || sh.itemType === "plate")
                          .map((sh) => (
                            <tr key={sh.id} className="hover:bg-muted/20">
                              <td className="px-2.5 py-1.5 text-center font-mono text-muted-foreground">
                                S{sh.sectionNumber ?? "?"}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono font-semibold">{sh.itemLabel}</td>
                              <td className="px-2.5 py-1.5 text-center">
                                <Badge variant="outline" className="text-[9.5px] uppercase">
                                  {sh.itemType}
                                </Badge>
                              </td>
                              <td className="px-2.5 py-1.5 text-right font-mono">{fmtInt(sh.heightMm)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-semibold">{fmtNum(sh.thicknessMm, 1)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono">{fmtInt(sh.outerDiameterMm)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono">{fmtInt(sh.elevationTopMm)}</td>
                              <td className="px-2.5 py-1.5 font-mono text-[11px]">{sh.steelGrade || "—"}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono">{fmtNum(sh.surfaceM2, 1)}</td>
                              <td className="px-2.5 py-1.5 text-right font-mono font-medium">{fmtInt(sh.weightKg)}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
