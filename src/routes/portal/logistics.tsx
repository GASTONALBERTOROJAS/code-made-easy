import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  Truck, 
  Upload, 
  Download, 
  Plus, 
  Trash2, 
  Save, 
  CheckCircle2, 
  Clock, 
  Building2, 
  Coins, 
  Search, 
  FileSpreadsheet,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Check
} from "lucide-react";
import { 
  getLogisticsProjects, 
  getLogisticsEvaluationByProject, 
  saveLogisticsEvaluation,
  calculateLogisticsItemTotals,
  type LogisticsEvaluationData, 
  type LogisticsItemData 
} from "@/functions/logistics";
import * as XLSX from "xlsx";
import { toast } from "sonner";

export const Route = createFileRoute("/portal/logistics")({
  validateSearch: (search: Record<string, unknown>) => ({
    project: (search.project as string) || "",
  }),
  loaderDeps: ({ search }) => ({ project: search.project }),
  loader: async ({ deps }) => {
    const { projectList, evaluations } = await getLogisticsProjects();
    const defaultProject = deps.project || projectList[0]?.projectCode || "SNG_Alosbi";
    const initialEval = await getLogisticsEvaluationByProject({
      data: { projectCode: defaultProject, projectName: defaultProject },
    });
    return {
      projectList,
      evaluations,
      currentProject: defaultProject,
      initialEvaluation: initialEval.evaluation,
    };
  },
  component: PortalLogisticsPage,
});

function parseExcelNumber(raw: any): number {
  if (typeof raw === "number") return isNaN(raw) ? 0 : Math.max(0, raw);
  if (!raw) return 0;
  let cleaned = String(raw).replace(/[€$¥£"'\u00A0\s]/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned === "—" || cleaned.toLowerCase() === "n/a") {
    return 0;
  }
  if (cleaned.includes(",") && cleaned.includes(".")) {
    if (cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")) {
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  } else if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = cleaned.replace(",", ".");
    } else {
      cleaned = cleaned.replace(/,/g, "");
    }
  }
  const num = parseFloat(cleaned);
  return isNaN(num) ? 0 : Math.max(0, num);
}

const COST_FIELDS: (keyof LogisticsItemData)[] = [
  "preRun",
  "portOpsOrigin",
  "mainRun",
  "co2Tax",
  "bunkerHedging",
  "demurrage",
  "extrasCogh",
  "vesselDischarge",
  "finalRun",
];

function PortalLogisticsPage() {
  const { projectList, currentProject, initialEvaluation } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const [selectedProjectCode, setSelectedProjectCode] = useState<string>(search.project || currentProject);
  const [evaluation, setEvaluation] = useState<LogisticsEvaluationData>(initialEvaluation);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync when search.project changes
  useEffect(() => {
    if (search.project && search.project !== selectedProjectCode) {
      setSelectedProjectCode(search.project);
      loadProjectEvaluation(search.project);
    }
  }, [search.project]);

  const loadProjectEvaluation = async (code: string) => {
    setIsLoadingProject(true);
    try {
      const res = await getLogisticsEvaluationByProject({
        data: { projectCode: code, projectName: code },
      });
      if (res?.evaluation) {
        setEvaluation(res.evaluation);
      }
    } catch (err: any) {
      toast.error("Error al cargar la evaluación logística del proyecto: " + err.message);
    } finally {
      setIsLoadingProject(false);
    }
  };

  const handleSelectProject = (code: string) => {
    setSelectedProjectCode(code);
    navigate({ search: { project: code } });
    loadProjectEvaluation(code);
  };

  // Recalculate totals for items
  const itemsWithTotals = useMemo(() => {
    const size = Number(evaluation.projectSize) || 1;
    return evaluation.items.map((it) => {
      const { pricePerTower, projectTotal } = calculateLogisticsItemTotals(it, size);
      return { ...it, pricePerTower, projectTotal };
    });
  }, [evaluation.items, evaluation.projectSize]);

  // Update specific field in a row
  const updateItemField = (idx: number, field: keyof LogisticsItemData, value: any) => {
    setEvaluation((prev) => {
      const updated = [...prev.items];
      updated[idx] = { ...updated[idx], [field]: value };
      return { ...prev, items: updated };
    });
  };

  // Add new supplier row
  const handleAddSupplier = () => {
    setEvaluation((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `item-${Date.now()}`,
          supplierName: `Nuevo Proveedor ${prev.items.length + 1}`,
          pol: "",
          transportMode: "Single",
          comment: "",
          preRun: 0,
          portOpsOrigin: 0,
          mainRun: 0,
          co2Tax: 0,
          bunkerHedging: 0,
          demurrage: 0,
          extrasCogh: 0,
          vesselDischarge: 0,
          finalRun: 0,
          pod: "",
          sortOrder: prev.items.length,
        },
      ],
    }));
  };

  // Delete row
  const handleDeleteSupplier = (idx: number) => {
    setEvaluation((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  // Save evaluation
  const handleSave = async (status: string = "Completado") => {
    setIsSaving(true);
    try {
      await saveLogisticsEvaluation({
        data: {
          ...evaluation,
          status,
          items: itemsWithTotals,
        },
      });
      setEvaluation((prev) => ({ ...prev, status }));
      toast.success(
        status === "Completado"
          ? "Cotización logística guardada y confirmada con éxito. Ya disponible en el ERP (Awarding)."
          : "Borrador guardado correctamente."
      );
    } catch (err: any) {
      toast.error("Error al guardar la cotización: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  // A. Upload Excel file (.xlsx) and parse
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = evt.target?.result;
        const wb = XLSX.read(data, { type: "binary" });
        const firstSheetName = wb.SheetNames[0];
        const ws = wb.Sheets[firstSheetName];

        if (!ws) {
          toast.error("No se encontró ninguna hoja válida en el archivo Excel.");
          return;
        }

        // Parse header metadata from typical cell locations
        const rawProjName = ws["C2"]?.v || ws["C2"]?.w || evaluation.projectName;
        const rawProjCode = ws["C3"]?.v || ws["C3"]?.w || evaluation.projectCode;
        const rawProjSize = ws["C4"]?.v || ws["C4"]?.w || evaluation.projectSize;
        const rawTowerType = ws["G2"]?.v || ws["G2"]?.w || evaluation.towerType;
        const rawQtySections = ws["G3"]?.v || ws["G3"]?.w || evaluation.qtySections;
        const rawTowerSize = ws["G4"]?.v || ws["G4"]?.w || evaluation.towerSize;
        const rawQuarter = ws["N2"]?.v || ws["N2"]?.w || evaluation.quarter;

        // Parse data rows
        const aoa: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        const parsedItems: LogisticsItemData[] = [];

        // Rows starting from row index 6 (7 in Excel) onwards
        for (let r = 6; r < aoa.length; r++) {
          const row = aoa[r];
          if (!row || row.length === 0) continue;

          const supplier = String(row[0] || "").trim();
          if (!supplier && !row[4] && !row[6] && !row[12]) continue;
          if (supplier.toLowerCase().includes("supplier") || supplier.toLowerCase().includes("pre-run")) continue;

          parsedItems.push({
            id: `excel-row-${r}`,
            supplierName: supplier || `Supplier Row ${r - 5}`,
            pol: String(row[1] || "").trim(),
            transportMode: String(row[2] || "Single").trim(),
            comment: String(row[3] || "").trim(),
            preRun: parseExcelNumber(row[4]),
            portOpsOrigin: parseExcelNumber(row[5]),
            mainRun: parseExcelNumber(row[6]),
            co2Tax: parseExcelNumber(row[7]),
            bunkerHedging: parseExcelNumber(row[8]),
            demurrage: parseExcelNumber(row[9]),
            extrasCogh: parseExcelNumber(row[10]),
            vesselDischarge: parseExcelNumber(row[11]),
            finalRun: parseExcelNumber(row[12]),
            pod: String(row[13] || "").trim(),
            sortOrder: parsedItems.length,
          });
        }

        if (parsedItems.length === 0) {
          toast.error("No se detectaron filas de proveedores en el Excel cargado.");
          return;
        }

        setEvaluation((prev) => ({
          ...prev,
          projectName: String(rawProjName),
          projectCode: String(rawProjCode),
          projectSize: Number(rawProjSize) || prev.projectSize,
          towerType: String(rawTowerType),
          qtySections: Number(rawQtySections) || prev.qtySections,
          towerSize: String(rawTowerSize),
          quarter: String(rawQuarter),
          items: parsedItems,
        }));

        toast.success(`¡Plantilla Excel leída con éxito! (${parsedItems.length} proveedores importados)`);
      } catch (err: any) {
        console.error("Error reading Excel:", err);
        toast.error("Error al procesar el archivo Excel: " + err.message);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    };
    reader.readAsBinaryString(file);
  };

  // Download exact Excel template pre-filled
  const handleDownloadTemplate = () => {
    try {
      const wb = XLSX.utils.book_new();

      const aoa: any[][] = [
        ["Tower supplier evaluation form"],
        ["Project Name", "", evaluation.projectName, "", "", "Tower_type", evaluation.towerType, "", "", "Select Currency", evaluation.currency, "Start of log operations (Quarter)", "", evaluation.quarter],
        ["Project Code", "", evaluation.projectCode, "", "", "Qty sections", evaluation.qtySections, "", "", "Exchange rate to 1 EUR", evaluation.exchangeRateToEur],
        ["Project Size", "", evaluation.projectSize, "", "", "Tower size", evaluation.towerSize, "", "", "Tower category", evaluation.towerCategory],
        ["Supplier", "POL", "Single / Stacked", "Comment", "Pre-Run", "Port Operations Origin", "Main Run", "CO2 Tax", "Bunker hedging", "Demurrage", "Extras CoGH", "Vessel Discharge", "Final Run", "POD", "Price per Tower", "Project Total"],
        ["", "", "", "", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "[EUR]", "", "[EUR]", "[EUR]"],
      ];

      itemsWithTotals.forEach((it) => {
        aoa.push([
          it.supplierName,
          it.pol,
          it.transportMode,
          it.comment,
          it.preRun || 0,
          it.portOpsOrigin || 0,
          it.mainRun || 0,
          it.co2Tax || 0,
          it.bunkerHedging || 0,
          it.demurrage || 0,
          it.extrasCogh || 0,
          it.vesselDischarge || 0,
          it.finalRun || 0,
          it.pod,
          it.pricePerTower || 0,
          it.projectTotal || 0,
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
      XLSX.writeFile(wb, `logistics_template_${evaluation.projectCode || "export"}.xlsx`);
      toast.success("Plantilla Excel generada y descargada.");
    } catch (err: any) {
      toast.error("Error al generar Excel: " + err.message);
    }
  };

  // B. Handle direct copy-paste from Excel across table cells
  const handleTablePaste = (e: React.ClipboardEvent, startRowIdx: number, startField: keyof LogisticsItemData) => {
    const pasteText = e.clipboardData.getData("text");
    if (!pasteText) return;

    const lines = pasteText.split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length === 0) return;

    if (lines.length > 1 || pasteText.includes("\t")) {
      e.preventDefault();

      const orderedFields: (keyof LogisticsItemData)[] = [
        "supplierName",
        "pol",
        "transportMode",
        "comment",
        "preRun",
        "portOpsOrigin",
        "mainRun",
        "co2Tax",
        "bunkerHedging",
        "demurrage",
        "extrasCogh",
        "vesselDischarge",
        "finalRun",
        "pod",
      ];

      const startColIdx = orderedFields.indexOf(startField);
      const effectiveColIdx = startColIdx >= 0 ? startColIdx : 0;

      setEvaluation((prev) => {
        const updated = [...prev.items];

        for (let r = 0; r < lines.length; r++) {
          const targetRow = startRowIdx + r;
          const cells = lines[r].split("\t");

          if (!updated[targetRow]) {
            updated[targetRow] = {
              id: `item-${Date.now()}-${r}`,
              supplierName: `Supplier ${targetRow + 1}`,
              pol: "",
              transportMode: "Single",
              comment: "",
              preRun: 0,
              portOpsOrigin: 0,
              mainRun: 0,
              co2Tax: 0,
              bunkerHedging: 0,
              demurrage: 0,
              extrasCogh: 0,
              vesselDischarge: 0,
              finalRun: 0,
              pod: "",
              sortOrder: targetRow,
            };
          }

          for (let c = 0; c < cells.length; c++) {
            const fieldIndex = effectiveColIdx + c;
            if (fieldIndex < orderedFields.length) {
              const fieldName = orderedFields[fieldIndex];
              const cellVal = cells[c].trim();

              if (COST_FIELDS.includes(fieldName)) {
                updated[targetRow] = {
                  ...updated[targetRow],
                  [fieldName]: parseExcelNumber(cellVal),
                };
              } else {
                updated[targetRow] = {
                  ...updated[targetRow],
                  [fieldName]: cellVal,
                };
              }
            }
          }
        }

        return { ...prev, items: updated };
      });

      toast.success(`Datos pegados desde Excel: ${lines.length} fila(s) procesadas.`);
    }
  };

  // Filtered projects list
  const filteredProjects = useMemo(() => {
    return projectList.filter((p) => {
      const match =
        p.projectName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.projectCode.toLowerCase().includes(searchTerm.toLowerCase());
      return match;
    });
  }, [projectList, searchTerm]);

  // Summary Metrics
  const summaryMetrics = useMemo(() => {
    const validPrices = itemsWithTotals
      .map((it) => it.pricePerTower || 0)
      .filter((p) => p > 0);

    const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : 0;
    const avgPrice = validPrices.length > 0 ? validPrices.reduce((a, b) => a + b, 0) / validPrices.length : 0;
    const bestSupplier = itemsWithTotals.find((it) => it.pricePerTower === minPrice && minPrice > 0);

    return { minPrice, avgPrice, bestSupplier };
  }, [itemsWithTotals]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      {/* Top Banner: Standalone Portal Header in Corporate Nordex Blue */}
      <header className="bg-[#0D3A6B] text-white py-4 px-6 shadow-md border-b border-[#0A2E55] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 flex items-center justify-center border border-white/20 shadow-inner">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight !text-white text-white">Nordex Logistics Portal</h1>
                <Badge className="bg-white/15 text-white border-white/30 text-[10px] py-0 px-2 font-normal">
                  External Evaluator
                </Badge>
              </div>
              <p className="text-xs text-white/75">Project Transportation & Freight Cost Evaluation</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {evaluation.status === "Completado" ? (
              <Badge className="bg-emerald-500/20 text-emerald-200 border-emerald-400/40 text-xs py-1 px-3 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Evaluación Confirmada
              </Badge>
            ) : (
              <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/40 text-xs py-1 px-3 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Pendiente de Cotización
              </Badge>
            )}

            <Button
              onClick={() => handleSave("Completado")}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs h-9 px-4 gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? "Guardando..." : "Guardar & Confirmar"}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Project Selector & Information Card */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400 block mb-1">
                Proyecto Activo
              </span>
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {evaluation.projectName || selectedProjectCode}
                </h2>
                <Badge variant="outline" className="font-mono text-xs">
                  {evaluation.projectCode}
                </Badge>
              </div>
            </div>

            {/* Project Switcher Dropdown */}
            {projectList.length > 1 && (
              <div className="flex items-center gap-2">
                <label className="text-xs text-muted-foreground whitespace-nowrap">Cambiar Proyecto:</label>
                <select
                  value={selectedProjectCode}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className="text-xs border rounded-lg px-3 py-1.5 bg-background text-foreground border-border focus:ring-2 focus:ring-primary/20"
                >
                  {projectList.map((p) => (
                    <option key={p.projectCode} value={p.projectCode}>
                      {p.projectName} ({p.projectSize} WTG)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Project Parameters Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 pt-4 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-muted-foreground block text-[11px]">Volumen Proyecto:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {evaluation.projectSize} WTG
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-muted-foreground block text-[11px]">Tipo de Torre:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm truncate block" title={evaluation.towerType}>
                {evaluation.towerType || "TS125-04"}
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-muted-foreground block text-[11px]">Secciones / Tramo:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {evaluation.qtySections} secciones
              </span>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-muted-foreground block text-[11px]">Quarter de Operaciones:</span>
              <select
                value={evaluation.quarter}
                onChange={(e) => setEvaluation((prev) => ({ ...prev, quarter: e.target.value }))}
                className="mt-0.5 text-xs font-bold bg-transparent border-0 border-b border-primary/40 text-primary p-0 focus:ring-0"
              >
                <option value="Q1-2026">Q1-2026</option>
                <option value="Q2-2026">Q2-2026</option>
                <option value="Q3-2026">Q3-2026</option>
                <option value="Q4-2026">Q4-2026</option>
                <option value="Q1-2027">Q1-2027</option>
                <option value="Q2-2027">Q2-2027</option>
              </select>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
              <span className="text-muted-foreground block text-[11px]">Moneda Base:</span>
              <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                EUR (€)
              </span>
            </div>
          </div>
        </div>

        {/* Action Toolbar: Upload Excel, Direct Paste Tip, Template Download */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Hidden file input for Excel Upload */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".xlsx, .xls"
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white text-xs h-8 px-3 gap-1.5 shadow-2xs"
            >
              <Upload className="w-3.5 h-3.5" />
              Subir Excel (.xlsx)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="text-xs h-8 px-3 gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              Descargar Template Oficial
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleAddSupplier}
              className="text-xs h-8 px-3 gap-1.5 border-slate-300 dark:border-slate-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir Fila Proveedor
            </Button>
          </div>

          {/* Quick instructions pill */}
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground bg-slate-50 dark:bg-slate-800/60 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>
              <strong>Tip:</strong> Puedes copiar rangos de celdas desde tu Excel y pulsar <strong>Ctrl+V</strong> sobre cualquier celda para pegar datos masivamente.
            </span>
          </div>
        </div>

        {/* Comparative Summary Metrics Cards */}
        {summaryMetrics.minPrice > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Mejor Flete (Lowest Landed)
                </span>
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  € {summaryMetrics.minPrice.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ torre</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 truncate">
                  Proveedor: <strong className="text-foreground">{summaryMetrics.bestSupplier?.supplierName}</strong>
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Media de Mercado Evaluada
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  € {Math.round(summaryMetrics.avgPrice).toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ torre</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Basado en {itemsWithTotals.filter((it) => it.pricePerTower && it.pricePerTower > 0).length} opciones cotizadas
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Coste Total Proyecto (Mejor Opción)
                </span>
                <div className="text-2xl font-bold text-primary mt-1">
                  € {((summaryMetrics.minPrice * evaluation.projectSize) / 1000).toFixed(0)}k
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Para {evaluation.projectSize} aerogeneradores completos
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Main Logistics Table */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400" />
              <h3 className="font-bold text-xs uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
                Matriz de Costes de Transporte y Operaciones Portuarias
              </h3>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {evaluation.items.length} fabricantes / rutas configuradas
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1350px]">
              <thead className="bg-[#0D3A6B] text-white">
                <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <th className="py-2.5 px-3 text-left w-36 border-r border-white/20">Supplier</th>
                  <th className="py-2.5 px-2 text-left w-24 border-r border-white/20">POL</th>
                  <th className="py-2.5 px-2 text-center w-24 border-r border-white/20">Mode</th>
                  <th className="py-2.5 px-2 text-left w-32 border-r border-white/20">Comment</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Pre-Run</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Port Ops</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Main Run</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">CO2 Tax</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">Bunker</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">Demurrage</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">Extras</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Discharge</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Final Run</th>
                  <th className="py-2.5 px-2 text-left w-24 border-r border-white/20">POD</th>
                  <th className="py-2.5 px-2 text-right w-28 bg-[#09274A] border-r border-white/30 font-bold">
                    Price / Tower
                  </th>
                  <th className="py-2.5 px-2 text-right w-28 bg-[#09274A] border-r border-white/30 font-bold">
                    Project Total
                  </th>
                  <th className="py-2.5 px-2 text-center w-10"></th>
                </tr>
                <tr className="bg-[#0A2E55] text-white/80 text-[9.5px] border-b border-[#061D36]">
                  <th colSpan={4} className="py-1 px-3 text-left">Conceptos y Rutas</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th className="py-1 px-2 text-right">[EUR]</th>
                  <th></th>
                  <th className="py-1 px-2 text-right bg-[#071F3B]">[EUR]</th>
                  <th className="py-1 px-2 text-right bg-[#071F3B]">[EUR]</th>
                  <th></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {itemsWithTotals.map((item, idx) => {
                  const isLowest = summaryMetrics.minPrice > 0 && item.pricePerTower === summaryMetrics.minPrice;

                  return (
                    <tr
                      key={item.id || idx}
                      className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                        isLowest ? "bg-emerald-500/5 font-medium" : ""
                      }`}
                    >
                      {/* Supplier */}
                      <td className="p-1 px-2">
                        <Input
                          value={item.supplierName}
                          onChange={(e) => updateItemField(idx, "supplierName", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "supplierName")}
                          className="h-7 text-xs font-semibold bg-transparent"
                          placeholder="Nombre Proveedor"
                        />
                      </td>

                      {/* POL */}
                      <td className="p-1 px-1.5">
                        <Input
                          value={item.pol}
                          onChange={(e) => updateItemField(idx, "pol", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pol")}
                          className="h-7 text-xs bg-transparent"
                          placeholder="POL"
                        />
                      </td>

                      {/* Mode */}
                      <td className="p-1 px-1 text-center">
                        <select
                          value={item.transportMode || "Single"}
                          onChange={(e) => updateItemField(idx, "transportMode", e.target.value)}
                          className="h-7 text-[11px] border rounded bg-transparent px-1"
                        >
                          <option value="Single">Single</option>
                          <option value="Stacked">Stacked</option>
                          <option value="Road">Road</option>
                          <option value="Vessel">Vessel</option>
                        </select>
                      </td>

                      {/* Comment */}
                      <td className="p-1 px-1.5">
                        <Input
                          value={item.comment}
                          onChange={(e) => updateItemField(idx, "comment", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "comment")}
                          className="h-7 text-[11px] bg-transparent text-muted-foreground"
                          placeholder="Comentarios"
                        />
                      </td>

                      {/* 9 Cost Fields */}
                      {COST_FIELDS.map((field) => (
                        <td key={field} className="p-1 px-1">
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={item[field] === 0 ? "" : item[field]}
                            onChange={(e) => updateItemField(idx, field, parseFloat(e.target.value) || 0)}
                            onPaste={(e) => handleTablePaste(e, idx, field)}
                            className="h-7 text-xs text-right font-mono bg-transparent"
                            placeholder="0"
                          />
                        </td>
                      ))}

                      {/* POD */}
                      <td className="p-1 px-1.5">
                        <Input
                          value={item.pod}
                          onChange={(e) => updateItemField(idx, "pod", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pod")}
                          className="h-7 text-xs bg-transparent"
                          placeholder="POD"
                        />
                      </td>

                      {/* Price per Tower (Calculated) */}
                      <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/40">
                        {item.pricePerTower && item.pricePerTower > 0 ? (
                          <span className={isLowest ? "text-emerald-600 dark:text-emerald-400" : ""}>
                            € {item.pricePerTower.toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-normal">€ 0</span>
                        )}
                      </td>

                      {/* Project Total (Calculated) */}
                      <td className="p-2 text-right font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/40">
                        {item.projectTotal && item.projectTotal > 0 ? (
                          <span>€ {(item.projectTotal / 1000).toFixed(0)}k</span>
                        ) : (
                          <span className="text-muted-foreground font-normal">€ 0</span>
                        )}
                      </td>

                      {/* Delete Action */}
                      <td className="p-1 text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteSupplier(idx)}
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Save Bar */}
        <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Los datos guardados quedarán consolidados al instante en el ERP para el comité de Awarding.</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSave("Borrador")}
              disabled={isSaving}
              className="text-xs h-9"
            >
              Guardar Borrador
            </Button>
            <Button
              size="sm"
              onClick={() => handleSave("Completado")}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs h-9 px-5 gap-1.5"
            >
              <Save className="w-4 h-4" />
              {isSaving ? "Guardando..." : "Confirmar & Finalizar Cotización"}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
