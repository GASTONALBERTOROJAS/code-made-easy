import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { PageShell } from "@/components/page-shell";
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
  Sparkles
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

export const Route = createFileRoute("/logistics")({
  validateSearch: (search: Record<string, unknown>) => ({
    project: (search.project as string) || "",
  }),
  loaderDeps: ({ search }) => ({ project: search.project }),
  loader: async ({ deps }) => {
    const { projectList, evaluations } = await getLogisticsProjects();
    const defaultProject = deps.project || projectList[0]?.projectCode || "Aldenhoven Pattern 2";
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
  component: LogisticsPage,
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
  return isNaN(num) ? null as any : Math.max(0, num);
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

function LogisticsPage() {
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
          ? "Cotización logística guardada y confirmada con éxito. Ya disponible en Awarding."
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
    <PageShell
      title="Logistics & Transport Evaluation"
      subtitle="Evaluación y cotización de costes logísticos por fabricante de torre (Pre-run, Flete marítimo, Despacho portuario, Transporte final a parque)"
      actions={
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept=".xlsx,.xls"
            className="hidden"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 text-xs font-semibold border-slate-300 dark:border-slate-700 text-[#0D3A6B] dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 shadow-2xs"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Subir Excel (.xlsx)
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleDownloadTemplate}
            className="h-8 text-xs font-semibold border-slate-300 dark:border-slate-700 text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 shadow-2xs"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Descargar Plantilla
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isSaving}
            onClick={() => handleSave("Completado")}
            className="h-8 text-xs font-semibold bg-[#0D3A6B] hover:bg-[#0A2E55] text-white shadow-xs"
          >
            <Save className="w-3.5 h-3.5 mr-1.5" />
            {isSaving ? "Guardando..." : "Guardar & Confirmar"}
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Project Selector Bar */}
        <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#0D3A6B]/10 flex items-center justify-center text-[#0D3A6B] dark:text-blue-400">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-foreground">Seleccionar Proyecto para Evaluación Logística</h3>
                  <Badge
                    variant="outline"
                    className={`text-[10px] uppercase font-bold tracking-wider ${
                      evaluation.status === "Completado"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30"
                    }`}
                  >
                    {evaluation.status === "Completado" ? "Cotizado / Listo para Awarding" : "Pendiente de Cotizar"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Los costes aquí introducidos se consolidan automáticamente en el módulo de <b>AWARDING</b> para el análisis y decisión de adjudicación.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Buscar proyecto..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 text-xs bg-background"
                />
              </div>

              <select
                value={selectedProjectCode}
                onChange={(e) => handleSelectProject(e.target.value)}
                className="h-8 px-2.5 text-xs font-semibold bg-background border border-slate-300 dark:border-slate-700 rounded shadow-2xs focus:border-[#0D3A6B] cursor-pointer max-w-xs truncate"
              >
                {filteredProjects.map((p) => (
                  <option key={p.projectCode} value={p.projectCode}>
                    {p.projectName} ({p.projectSize} WTG) - {p.status}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Project Technical Metadata Cards (Excel Rows 2-4) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs">
            <div className="text-[10.5px] uppercase font-bold text-muted-foreground">Proyecto</div>
            <div className="text-xs font-bold text-foreground truncate mt-1" title={evaluation.projectName}>
              {evaluation.projectName}
            </div>
            <div className="text-[10.5px] font-mono text-muted-foreground">{evaluation.projectCode}</div>
          </div>

          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs">
            <div className="text-[10.5px] uppercase font-bold text-muted-foreground">Volumen (WTG)</div>
            <div className="text-sm font-bold text-[#0D3A6B] dark:text-blue-400 font-mono mt-1">
              {evaluation.projectSize} WTG
            </div>
            <div className="text-[10.5px] text-muted-foreground">{evaluation.towerSize || "Standard"}</div>
          </div>

          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs">
            <div className="text-[10.5px] uppercase font-bold text-muted-foreground">Modelo Torre</div>
            <div className="text-xs font-bold text-foreground truncate mt-1">{evaluation.towerType}</div>
            <div className="text-[10.5px] text-muted-foreground">{evaluation.qtySections} Tramos / Secciones</div>
          </div>

          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs">
            <div className="text-[10.5px] uppercase font-bold text-muted-foreground">Trimestre Logístico</div>
            <div className="text-xs font-bold text-foreground mt-1">{evaluation.quarter}</div>
            <div className="text-[10.5px] text-muted-foreground">Start of log ops</div>
          </div>

          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs">
            <div className="text-[10.5px] uppercase font-bold text-muted-foreground">Moneda Base</div>
            <div className="text-xs font-bold text-foreground mt-1">{evaluation.currency}</div>
            <div className="text-[10.5px] text-muted-foreground">FX: 1.000</div>
          </div>

          <div className="p-3 bg-card rounded-lg border border-border/70 shadow-2xs bg-blue-50/20 dark:bg-blue-950/20 border-blue-500/20">
            <div className="text-[10.5px] uppercase font-bold text-primary">Mejor Oferta Logística</div>
            <div className="text-sm font-bold text-primary font-mono mt-1">
              {summaryMetrics.minPrice > 0
                ? `€ ${summaryMetrics.minPrice.toLocaleString()}`
                : "Pendiente"}
            </div>
            <div className="text-[10.5px] text-muted-foreground truncate" title={summaryMetrics.bestSupplier?.supplierName}>
              {summaryMetrics.bestSupplier?.supplierName || "—"}
            </div>
          </div>
        </div>

        {/* Instructions & Help Banner */}
        <div className="flex items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-800 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
            <div>
              <span className="font-semibold text-foreground">Opciones de carga rápida:</span>{" "}
              Puedes pulsar <b>"Subir Excel"</b> para importar el template completo (.xlsx) o bien seleccionar y copiar directamente celdas o columnas en Excel y hacer <b>Ctrl + V</b> en cualquier celda para rellenar en cascada.
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleAddSupplier}
            className="h-7 text-xs font-semibold text-[#0D3A6B] dark:text-blue-400 hover:bg-[#0D3A6B]/10 shrink-0"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Añadir Fabricante
          </Button>
        </div>

        {/* Corporate Excel Table with Nordex Blue Header */}
        <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-3.5 bg-[#0D3A6B] rounded-full inline-block" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
                Desglose de Costes Logísticos por Fabricante de Torre
              </h4>
            </div>
            <span className="text-[11px] text-muted-foreground font-mono">
              Valores en EUR / torre • Tamaño del proyecto: {evaluation.projectSize} WTGs
            </span>
          </div>

          <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
            <table className="w-full text-left text-xs border-collapse min-w-[1500px]">
              <thead className="bg-[#0D3A6B] text-white">
                <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-10">#</th>
                  <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20 w-36">Supplier</th>
                  <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-24">POL</th>
                  <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-24">Mode</th>
                  <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20 w-32">Comment</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-24">Pre-Run (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-24">Port Origin (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-24">Main Run (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-20">CO2 Tax (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-20">Bunker (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-20">Demurrage (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-20">Extras (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-24">Discharge (€)</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20 w-24">Final Run (€)</th>
                  <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-24">POD</th>
                  <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20 w-32 bg-[#092B4F]">
                    Price / Tower (€)
                  </th>
                  <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20 w-32 bg-[#092B4F]">
                    Project Total (€)
                  </th>
                  <th className="py-3 px-1 !text-white w-8" />
                </tr>
              </thead>
              <tbody>
                {itemsWithTotals.map((item, idx) => {
                  const isLowest = summaryMetrics.minPrice > 0 && item.pricePerTower === summaryMetrics.minPrice;
                  return (
                    <tr
                      key={item.id || idx}
                      className={`hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors ${
                        isLowest ? "bg-emerald-50/20 dark:bg-emerald-950/20" : ""
                      }`}
                    >
                      {/* # */}
                      <td className="text-center font-mono text-xs text-muted-foreground py-2 px-1 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                        {idx + 1}
                      </td>

                      {/* Supplier Name */}
                      <td className="py-1.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40">
                        <Input
                          type="text"
                          value={item.supplierName}
                          onChange={(e) => updateItemField(idx, "supplierName", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "supplierName")}
                          className="h-7 text-xs font-semibold bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                        />
                      </td>

                      {/* POL */}
                      <td className="py-1.5 px-1 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <Input
                          type="text"
                          placeholder="Port Loading"
                          value={item.pol}
                          onChange={(e) => updateItemField(idx, "pol", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pol")}
                          className="h-7 text-xs text-center font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                        />
                      </td>

                      {/* Single / Stacked */}
                      <td className="py-1.5 px-1 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <select
                          value={item.transportMode}
                          onChange={(e) => updateItemField(idx, "transportMode", e.target.value)}
                          className="h-7 text-xs w-full text-center bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                        >
                          <option value="Single">Single</option>
                          <option value="Stacked">Stacked</option>
                        </select>
                      </td>

                      {/* Comment */}
                      <td className="py-1.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <Input
                          type="text"
                          placeholder="Notas..."
                          value={item.comment}
                          onChange={(e) => updateItemField(idx, "comment", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "comment")}
                          className="h-7 text-xs bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                        />
                      </td>

                      {/* 9 Cost Fields */}
                      {COST_FIELDS.map((fKey) => (
                        <td
                          key={fKey}
                          className="py-1.5 px-1 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={item[fKey] === 0 ? "" : (item[fKey] as number)}
                            placeholder="0"
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              updateItemField(idx, fKey, isNaN(val) ? 0 : Math.max(0, val));
                            }}
                            onPaste={(e) => handleTablePaste(e, idx, fKey)}
                            className="h-7 text-xs text-right font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                          />
                        </td>
                      ))}

                      {/* POD */}
                      <td className="py-1.5 px-1 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <Input
                          type="text"
                          placeholder="Port Discharge"
                          value={item.pod}
                          onChange={(e) => updateItemField(idx, "pod", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pod")}
                          className="h-7 text-xs text-center font-mono bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700"
                        />
                      </td>

                      {/* Price per Tower */}
                      <td
                        className={`py-2 px-3 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 ${
                          isLowest
                            ? "bg-emerald-100/60 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-100/70 dark:bg-slate-900/60 text-[#0D3A6B] dark:text-blue-400"
                        }`}
                      >
                        € {(item.pricePerTower || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </td>

                      {/* Project Total */}
                      <td className="py-2 px-3 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20 text-foreground">
                        € {(item.projectTotal || 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                      </td>

                      {/* Delete */}
                      <td className="py-1.5 px-1 text-center border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteSupplier(idx)}
                          className="h-6 w-6 text-muted-foreground hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold bg-slate-100/80 dark:bg-slate-900/80">
                <tr>
                  <td colSpan={5} className="py-2.5 px-3 text-center uppercase tracking-wider text-xs border-r border-slate-300 dark:border-slate-700">
                    RESUMEN LOGÍSTICA ({itemsWithTotals.length} Proveedores Evaluados)
                  </td>
                  <td colSpan={10} className="py-2.5 px-3 text-right text-xs text-muted-foreground border-r border-slate-300 dark:border-slate-700">
                    Media Global por Torre:{" "}
                    <span className="font-mono font-bold text-foreground">
                      € {Math.round(summaryMetrics.avgPrice).toLocaleString()} / tower
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-xs text-[#0D3A6B] dark:text-blue-400 border-r border-slate-300 dark:border-slate-700">
                    Min: € {Math.round(summaryMetrics.minPrice).toLocaleString()}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-xs text-foreground border-r border-slate-300 dark:border-slate-700">
                    Min Total: € {Math.round(summaryMetrics.minPrice * (evaluation.projectSize || 1)).toLocaleString()}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
