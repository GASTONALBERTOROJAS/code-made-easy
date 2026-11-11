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
  ExternalLink,
  ShieldCheck,
  Check,
  Calendar,
  Layers,
  Box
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
  return isNaN(num) || num <= 0 ? 0 : num;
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

const NUMERIC_FIELDS: (keyof LogisticsItemData)[] = [
  ...COST_FIELDS,
  "pricePerTower",
  "projectTotal",
];

function getCurrencySymbol(curr?: string): string {
  switch ((curr || "").toUpperCase()) {
    case "USD":
      return "$";
    case "CNY":
    case "RMB":
      return "¥";
    case "GBP":
      return "£";
    case "EUR":
    default:
      return "€";
  }
}

function PortalLogisticsPage() {
  const { projectList, currentProject, initialEvaluation } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  const [selectedProjectCode, setSelectedProjectCode] = useState<string>(search.project || currentProject);
  const [evaluation, setEvaluation] = useState<LogisticsEvaluationData>(initialEvaluation);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isLoadingProject, setIsLoadingProject] = useState<boolean>(false);

  const currSymbol = getCurrencySymbol(evaluation.currency);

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
      toast.error("Error loading project logistics evaluation: " + err.message);
    } finally {
      setIsLoadingProject(false);
    }
  };

  // Prevent negative sign keypress
  const preventNegativeKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "-" || e.key === "Minus") {
      e.preventDefault();
    }
  };

  // Update specific field in a row
  const updateItemField = (idx: number, field: keyof LogisticsItemData, value: any) => {
    setEvaluation((prev) => {
      const updated = [...prev.items];
      updated[idx] = { ...updated[idx], [field]: value };
      return { ...prev, items: updated };
    });
  };

  // Handle number input changes: strip any negative sign and update state
  const handleNumberChange = (idx: number, field: keyof LogisticsItemData, rawValue: string) => {
    if (rawValue === "") {
      updateItemField(idx, field, 0);
      return;
    }
    const sanitized = rawValue.replace(/-/g, "");
    const num = parseFloat(sanitized);
    updateItemField(idx, field, isNaN(num) ? 0 : num);
  };

  // Handle number blur: ensure values are strictly greater than zero (> 0)
  const handleNumberBlur = (idx: number, field: keyof LogisticsItemData, rawValue: string) => {
    if (rawValue === "") return;
    const num = parseFloat(rawValue);
    if (isNaN(num) || num <= 0) {
      updateItemField(idx, field, 0);
      toast.error("Values must be greater than zero (> 0). Negative numbers and zero (0) are not allowed.");
    }
  };

  // Items with totals: respect user manual values for pricePerTower and projectTotal
  const itemsWithTotals = useMemo(() => {
    return evaluation.items.map((it) => ({
      ...it,
      pricePerTower: it.pricePerTower && it.pricePerTower > 0 ? it.pricePerTower : 0,
      projectTotal: it.projectTotal && it.projectTotal > 0 ? it.projectTotal : 0,
    }));
  }, [evaluation.items]);

  // Save evaluation
  const handleSave = async (status: string = "Completado") => {
    // Validate exchange rate
    if (!evaluation.exchangeRateToEur || evaluation.exchangeRateToEur <= 0) {
      toast.error("Exchange rate must be greater than zero (> 0).");
      return;
    }

    // Validate that no item has negative values
    for (const item of evaluation.items) {
      for (const field of NUMERIC_FIELDS) {
        const val = item[field];
        if (val !== undefined && val !== null && typeof val === "number" && val < 0) {
          toast.error(`Field ${String(field)} for ${item.supplierName} cannot be negative.`);
          return;
        }
      }

      if (status === "Completado") {
        if (!item.pricePerTower || item.pricePerTower <= 0) {
          toast.error(`Please enter a valid Price per tower (> 0) for ${item.supplierName}.`);
          return;
        }
        if (!item.projectTotal || item.projectTotal <= 0) {
          toast.error(`Please enter a valid Project Total (> 0) for ${item.supplierName}.`);
          return;
        }
      }
    }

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
          ? "Logistics evaluation successfully confirmed and saved. It is now consolidated in Awarding."
          : "Draft saved successfully."
      );
    } catch (err: any) {
      toast.error("Error saving quotation: " + err.message);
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
          toast.error("No valid worksheet found in the Excel file.");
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
        const rawCurrency = ws["K2"]?.v || ws["K2"]?.w;
        const rawExchangeRate = ws["K3"]?.v || ws["K3"]?.w;

        // Parse data rows
        const aoa: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
        
        // Map data rows to the project's assigned tower manufacturers (cannot modify manufacturer names)
        const updatedItems = evaluation.items.map((existingItem, idx) => {
          const matchingRow = aoa.slice(5).find((r) => {
            const sName = String(r[0] || "").trim().toLowerCase();
            return sName && (sName === existingItem.supplierName.toLowerCase() || existingItem.supplierName.toLowerCase().includes(sName));
          }) || (aoa[5 + idx] ? aoa[5 + idx] : null);

          if (!matchingRow) return existingItem;

          return {
            ...existingItem,
            pol: String(matchingRow[1] || existingItem.pol || "").trim(),
            transportMode: String(matchingRow[2] || existingItem.transportMode || "Single").trim(),
            comment: String(matchingRow[3] || existingItem.comment || "").trim(),
            preRun: parseExcelNumber(matchingRow[4]) || existingItem.preRun,
            portOpsOrigin: parseExcelNumber(matchingRow[5]) || existingItem.portOpsOrigin,
            mainRun: parseExcelNumber(matchingRow[6]) || existingItem.mainRun,
            co2Tax: parseExcelNumber(matchingRow[7]) || existingItem.co2Tax,
            bunkerHedging: parseExcelNumber(matchingRow[8]) || existingItem.bunkerHedging,
            demurrage: parseExcelNumber(matchingRow[9]) || existingItem.demurrage,
            extrasCogh: parseExcelNumber(matchingRow[10]) || existingItem.extrasCogh,
            vesselDischarge: parseExcelNumber(matchingRow[11]) || existingItem.vesselDischarge,
            finalRun: parseExcelNumber(matchingRow[12]) || existingItem.finalRun,
            pod: String(matchingRow[13] || existingItem.pod || "").trim(),
            pricePerTower: parseExcelNumber(matchingRow[14]) || existingItem.pricePerTower,
            projectTotal: parseExcelNumber(matchingRow[15]) || existingItem.projectTotal,
          };
        });

        setEvaluation((prev) => ({
          ...prev,
          projectName: String(rawProjName),
          projectCode: String(rawProjCode),
          projectSize: Number(rawProjSize) || prev.projectSize,
          towerType: String(rawTowerType),
          qtySections: Number(rawQtySections) || prev.qtySections,
          towerSize: String(rawTowerSize),
          quarter: String(rawQuarter),
          currency: rawCurrency ? String(rawCurrency).toUpperCase() : prev.currency,
          exchangeRateToEur: rawExchangeRate !== undefined && rawExchangeRate !== null ? parseExcelNumber(rawExchangeRate) : prev.exchangeRateToEur,
          items: updatedItems,
        }));

        toast.success(`Excel template imported successfully! (${updatedItems.length} tower manufacturers updated)`);
      } catch (err: any) {
        console.error("Error reading Excel:", err);
        toast.error("Error processing Excel file: " + err.message);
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
        ["Tower Manufacturer", "Port of Loading", "Single / Stacked", "Comment", "Pre-Run", "Port Operations Origin", "Main Run", "CO2 Tax", "Bunker hedging", "Demurrage", "Extras CoGH", "Vessel Discharge", "Final Run", "Port of Downloading", "Price per tower", "Project Total"],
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
      toast.success("Excel template generated and downloaded.");
    } catch (err: any) {
      toast.error("Error generating Excel: " + err.message);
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
        "pricePerTower",
        "projectTotal",
      ];

      const startColIdx = orderedFields.indexOf(startField);
      const effectiveColIdx = startColIdx >= 0 ? startColIdx : 0;

      setEvaluation((prev) => {
        const updated = [...prev.items];

        for (let r = 0; r < lines.length; r++) {
          const targetRow = startRowIdx + r;
          if (!updated[targetRow]) break;
          const cells = lines[r].split("\t");

          for (let c = 0; c < cells.length; c++) {
            const fieldIndex = effectiveColIdx + c;
            if (fieldIndex < orderedFields.length) {
              const fieldName = orderedFields[fieldIndex];
              const cellVal = cells[c].trim();

              if (NUMERIC_FIELDS.includes(fieldName)) {
                const parsed = parseExcelNumber(cellVal);
                updated[targetRow] = {
                  ...updated[targetRow],
                  [fieldName]: parsed > 0 ? parsed : 0,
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

      toast.success(`Data pasted from Excel: ${lines.length} row(s) processed.`);
    }
  };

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
                Evaluation Confirmed
              </Badge>
            ) : (
              <Badge className="bg-amber-500/20 text-amber-200 border-amber-400/40 text-xs py-1 px-3 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                Quotation Pending
              </Badge>
            )}

            <Button
              onClick={() => handleSave("Completado")}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs h-9 px-4 gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              {isSaving ? "Saving..." : "Save & Confirm"}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Project Selector & Information Card */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400 block mb-1">
                Active Project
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
          </div>

          {/* 7 Project Specification Fields (Read-Only) */}
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block mb-2">
              Project Specifications
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              {/* Tower Manufacturer */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Tower Manufacturer:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate block" title={evaluation.towerManufacturer || evaluation.items[0]?.supplierName}>
                  {evaluation.towerManufacturer || evaluation.items[0]?.supplierName || "—"}
                </span>
              </div>

              {/* Project Name */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Project Name:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate block" title={evaluation.projectName}>
                  {evaluation.projectName || "—"}
                </span>
              </div>

              {/* Project PSP */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Project PSP:</span>
                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 text-xs">
                  {evaluation.projectCode || "—"}
                </span>
              </div>

              {/* Project Qty */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Project Qty:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                  {evaluation.projectSize} Units
                </span>
              </div>

              {/* Windfarm Country */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Windfarm Country:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate block" title={evaluation.country}>
                  {evaluation.country || "—"}
                </span>
              </div>

              {/* Tower Model */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">Tower Model:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate block" title={evaluation.towerType}>
                  {evaluation.towerType || "—"}
                </span>
              </div>

              {/* First EXW date */}
              <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between">
                <span className="text-[11px] font-medium text-muted-foreground mb-1 block">First EXW date:</span>
                <span className="font-bold text-slate-500 dark:text-slate-400 text-xs">
                  —
                </span>
              </div>
            </div>
          </div>

          {/* 3 Operational Parameters (Editable by Logistics User) */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300 block mb-2">
              Quotation Configuration
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              {/* Operations Quarter (Editable) */}
              <div className="p-3.5 rounded-xl bg-blue-50/30 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/60 shadow-2xs hover:border-blue-400 dark:hover:border-blue-700 transition-all focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-950 dark:text-blue-300 mb-1.5">
                  <span className="text-[11px] font-semibold tracking-wide">Operations Quarter:</span>
                  <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 opacity-80" />
                </div>
                <Input
                  type="text"
                  value={evaluation.quarter || ""}
                  onChange={(e) => setEvaluation((prev) => ({ ...prev, quarter: e.target.value }))}
                  className="h-7 text-xs font-bold bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/80 text-blue-950 dark:text-blue-100 px-2 rounded-md focus-visible:ring-1 focus-visible:ring-blue-500 shadow-2xs w-full"
                  placeholder="e.g. Q1-2026"
                />
              </div>

              {/* Currency (Editable) */}
              <div className="p-3.5 rounded-xl bg-blue-50/30 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/60 shadow-2xs hover:border-blue-400 dark:hover:border-blue-700 transition-all focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-950 dark:text-blue-300 mb-1.5">
                  <span className="text-[11px] font-semibold tracking-wide">Currency:</span>
                  <Coins className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 opacity-80" />
                </div>
                <select
                  value={evaluation.currency || "EUR"}
                  onChange={(e) => setEvaluation((prev) => ({ ...prev, currency: e.target.value }))}
                  className="h-7 text-xs font-bold bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/80 text-blue-950 dark:text-blue-100 px-2 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs cursor-pointer w-full"
                >
                  <option value="EUR">EUR</option>
                  <option value="USD">USD</option>
                  <option value="CNY">CNY</option>
                  <option value="RMB">RMB</option>
                  <option value="GBP">GBP</option>
                </select>
              </div>

              {/* Exchange Rate to 1 EUR (Editable) */}
              <div className="p-3.5 rounded-xl bg-blue-50/30 dark:bg-blue-950/20 border border-blue-200/80 dark:border-blue-900/60 shadow-2xs hover:border-blue-400 dark:hover:border-blue-700 transition-all focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 flex flex-col justify-between">
                <div className="flex items-center justify-between text-blue-950 dark:text-blue-300 mb-1.5">
                  <span className="text-[11px] font-semibold tracking-wide truncate">Exchange Rate to 1 EUR:</span>
                  <span className="text-[10px] font-mono font-bold text-blue-600 dark:text-blue-400">1€ =</span>
                </div>
                <Input
                  type="number"
                  step="any"
                  min="0.0001"
                  value={evaluation.exchangeRateToEur ?? 1.0}
                  onKeyDown={preventNegativeKey}
                  onChange={(e) => {
                    const sanitized = e.target.value.replace(/-/g, "");
                    const val = parseFloat(sanitized);
                    setEvaluation((prev) => ({
                      ...prev,
                      exchangeRateToEur: isNaN(val) ? 0 : val,
                    }));
                  }}
                  onBlur={(e) => {
                    const val = parseFloat(e.target.value);
                    if (isNaN(val) || val <= 0) {
                      setEvaluation((prev) => ({ ...prev, exchangeRateToEur: 1.0 }));
                      toast.error("Exchange rate must be greater than zero (> 0). Reset to 1.0.");
                    }
                  }}
                  className="h-7 text-xs font-bold font-mono bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/80 text-blue-950 dark:text-blue-100 px-2 rounded-md focus-visible:ring-1 focus-visible:ring-blue-500 shadow-2xs w-full"
                  placeholder="1.0000"
                />
              </div>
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
              Upload Excel (.xlsx)
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleDownloadTemplate}
              className="text-xs h-8 px-3 gap-1.5 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
              Download Official Template
            </Button>
          </div>
        </div>

        {/* Comparative Summary Metrics Cards */}
        {summaryMetrics.minPrice > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Lowest Landed Freight
                </span>
                <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {currSymbol} {summaryMetrics.minPrice.toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ tower</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 truncate">
                  Supplier: <strong className="text-foreground">{summaryMetrics.bestSupplier?.supplierName}</strong>
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Evaluated Market Average
                </span>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                  {currSymbol} {Math.round(summaryMetrics.avgPrice).toLocaleString()} <span className="text-xs font-normal text-muted-foreground">/ tower</span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Based on {itemsWithTotals.filter((it) => it.pricePerTower && it.pricePerTower > 0).length} quoted options
                </p>
              </CardContent>
            </Card>

            <Card className="border-border/60 shadow-2xs bg-card">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block">
                  Total Project Freight (Best Option)
                </span>
                <div className="text-2xl font-bold text-primary mt-1">
                  {currSymbol} {((summaryMetrics.minPrice * evaluation.projectSize) / 1000).toFixed(0)}k
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  For {evaluation.projectSize} Units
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
                Transportation & Port Operations Cost Matrix
              </h3>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[1550px]">
              <thead className="bg-[#0D3A6B] text-white">
                <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                  <th className="sticky left-0 z-20 bg-[#0A2E55] py-2.5 px-3 text-left w-48 border-r-2 border-[#061D36] shadow-[2px_0_6px_rgba(0,0,0,0.2)]">
                    Tower Manufacturer
                  </th>
                  <th className="py-2.5 px-2 text-left w-32 border-r border-white/20">Port of Loading</th>
                  <th className="py-2.5 px-2 text-center w-24 border-r border-white/20">Mode</th>
                  <th className="py-2.5 px-2 text-left w-32 border-r border-white/20">Comment</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Pre-Run</th>
                  <th className="py-2.5 px-2 text-right w-36 border-r border-white/20">Port Operations Origin</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Main Run</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">CO2 Tax</th>
                  <th className="py-2.5 px-2 text-right w-28 border-r border-white/20">Bunker hedging</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Demurrage</th>
                  <th className="py-2.5 px-2 text-right w-18 border-r border-white/20">Extras</th>
                  <th className="py-2.5 px-2 text-right w-28 border-r border-white/20">Vessel Discharge</th>
                  <th className="py-2.5 px-2 text-right w-20 border-r border-white/20">Final Run</th>
                  <th className="py-2.5 px-2 text-left w-36 border-r border-white/20">Port of Downloading</th>
                  <th className="py-2.5 px-2 text-right w-28 bg-[#09274A] border-r border-white/30 font-bold">
                    Price per tower
                  </th>
                  <th className="py-2.5 px-2 text-right w-28 bg-[#09274A] font-bold">
                    Project Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {itemsWithTotals.map((item, idx) => {
                  const isLowest = summaryMetrics.minPrice > 0 && item.pricePerTower === summaryMetrics.minPrice;

                  return (
                    <tr
                      key={item.id || idx}
                      className={`group hover:bg-blue-50/40 dark:hover:bg-slate-800/40 transition-colors ${
                        isLowest ? "bg-emerald-500/5 font-medium" : ""
                      }`}
                    >
                      {/* Supplier (Sticky Left Column) */}
                      <td
                        className={`sticky left-0 z-10 p-2 px-3 border-r-2 border-slate-200 dark:border-slate-700 shadow-[2px_0_6px_rgba(0,0,0,0.06)] transition-colors ${
                          isLowest
                            ? "bg-emerald-50/95 dark:bg-emerald-950/80"
                            : "bg-white dark:bg-slate-900 group-hover:bg-slate-50 dark:group-hover:bg-slate-800"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span className="font-bold text-slate-900 dark:text-slate-100 text-xs whitespace-nowrap">
                            {item.supplierName}
                          </span>
                        </div>
                      </td>

                      {/* POL */}
                      <td className="p-1 px-1.5">
                        <Input
                          value={item.pol}
                          onChange={(e) => updateItemField(idx, "pol", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pol")}
                          className="h-7 text-xs bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors"
                          placeholder="POL"
                        />
                      </td>

                      {/* Mode */}
                      <td className="p-1 px-1 text-center">
                        <select
                          value={item.transportMode || "Single"}
                          onChange={(e) => updateItemField(idx, "transportMode", e.target.value)}
                          className="h-7 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 px-1 hover:border-slate-300 focus:border-primary transition-colors cursor-pointer"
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
                          className="h-7 text-[11px] bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors text-muted-foreground"
                          placeholder="Comments"
                        />
                      </td>

                      {/* 9 Cost Fields */}
                      {COST_FIELDS.map((field) => (
                        <td key={field} className="p-1 px-1">
                          <Input
                            type="number"
                            min="0.01"
                            step="any"
                            value={item[field] === 0 || item[field] === undefined ? "" : item[field]}
                            onKeyDown={preventNegativeKey}
                            onChange={(e) => handleNumberChange(idx, field, e.target.value)}
                            onBlur={(e) => handleNumberBlur(idx, field, e.target.value)}
                            onPaste={(e) => handleTablePaste(e, idx, field)}
                            className="h-7 text-xs text-right font-mono bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors"
                            placeholder="0.00"
                          />
                        </td>
                      ))}

                      {/* POD */}
                      <td className="p-1 px-1.5">
                        <Input
                          value={item.pod}
                          onChange={(e) => updateItemField(idx, "pod", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pod")}
                          className="h-7 text-xs bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors"
                          placeholder="POD"
                        />
                      </td>

                      {/* Price per Tower (Manual Input) */}
                      <td className="p-1 px-1 bg-slate-50/80 dark:bg-slate-800/60">
                        <Input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.pricePerTower === 0 || item.pricePerTower === undefined ? "" : item.pricePerTower}
                          onKeyDown={preventNegativeKey}
                          onChange={(e) => handleNumberChange(idx, "pricePerTower", e.target.value)}
                          onBlur={(e) => handleNumberBlur(idx, "pricePerTower", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "pricePerTower")}
                          className={`h-7 text-xs text-right font-mono font-bold bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors ${
                            isLowest ? "text-emerald-600 dark:text-emerald-400 font-extrabold" : "text-slate-900 dark:text-slate-100"
                          }`}
                          placeholder="0.00"
                        />
                      </td>

                      {/* Project Total (Manual Input) */}
                      <td className="p-1 px-1 bg-slate-50/80 dark:bg-slate-800/60">
                        <Input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.projectTotal === 0 || item.projectTotal === undefined ? "" : item.projectTotal}
                          onKeyDown={preventNegativeKey}
                          onChange={(e) => handleNumberChange(idx, "projectTotal", e.target.value)}
                          onBlur={(e) => handleNumberBlur(idx, "projectTotal", e.target.value)}
                          onPaste={(e) => handleTablePaste(e, idx, "projectTotal")}
                          className="h-7 text-xs text-right font-mono font-bold text-primary bg-transparent border border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-primary focus:bg-white dark:focus:bg-slate-900 rounded px-1.5 transition-colors"
                          placeholder="0.00"
                        />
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
            <span>Saved data is instantly consolidated in the ERP for executive Awarding review.</span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSave("Borrador")}
              disabled={isSaving}
              className="text-xs h-9"
            >
              Save Draft
            </Button>
            <Button
              size="sm"
              onClick={() => handleSave("Completado")}
              disabled={isSaving}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs h-9 px-5 gap-1.5"
            >
              <Save className="w-4 h-4" />
              {isSaving ? "Saving..." : "Confirm & Finalize Quotation"}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
