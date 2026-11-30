import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Leaf,
  Upload,
  Plus,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  Trash2,
  ShieldCheck,
  CalendarClock,
  Coins,
  Scale,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createManualCbamImport,
  deleteCbamCertificatePurchase,
  deleteCbamImport,
  getCbamControlDashboard,
  importCbamExcelMatrix,
  recordCbamCertificatePurchase,
  upsertCbamEtsPrice,
  type CbamControlDashboardData,
  type ImportCbamExcelBatchInput,
} from "@/functions/cbam";
import { toast } from "sonner";

type SubTab = "projects" | "declarations" | "certificates";

function fmtEur(v: number | null | undefined, decimals = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `€ ${v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function fmtNum(v: number | null | undefined, decimals = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function parseNordexCbamWorkbook(
  workbook: XLSX.WorkBook
): {
  detectedYear: number;
  detectedManufacturer: string;
  rows: ImportCbamExcelBatchInput["rows"];
  projectColumnsCount: number;
} {
  const sheetName = workbook.SheetNames.find((n) => n.toLowerCase().includes("nordex")) || workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new Error("Workbook does not contain a readable worksheet.");

  const matrix = XLSX.utils.sheet_to_json<Array<string | number | null>>(sheet, {
    header: 1,
    raw: true,
    defval: null,
  });

  // Locate header row containing "Import month" / "Reference no."
  let headerRowIdx = -1;
  let monthColIdx = -1;
  let refColIdx = -1;
  let supplierColIdx = -1;
  let hsFullColIdx = -1;
  let hsCalcColIdx = -1;
  let countryColIdx = -1;

  for (let r = 0; r < Math.min(matrix.length, 30); r++) {
    const row = matrix[r] || [];
    for (let c = 0; c < Math.min(row.length, 15); c++) {
      const val = String(row[c] ?? "").trim().toLowerCase();
      if (val === "import month") monthColIdx = c;
      if (val === "reference no." || val === "reference no" || val === "mrn") refColIdx = c;
      if (val === "supplier") supplierColIdx = c;
      if (val === "hs code") hsFullColIdx = c;
      if (val.includes("hs code") && val.includes("calc")) hsCalcColIdx = c;
      if (val === "country code" || val === "country") countryColIdx = c;
    }
    if (monthColIdx >= 0 && refColIdx >= 0) {
      headerRowIdx = r;
      break;
    }
  }

  if (headerRowIdx < 0) {
    throw new Error(
      'Could not detect header row ("Import month" and "Reference no."). Please upload a Nordex CBAM customs matrix Excel.'
    );
  }

  // Locate project metadata rows above headerRowIdx ("Name of project", "<Mfr> Project", "Orderno.")
  let projectNameRowIdx = -1;
  let mfrProjectRowIdx = -1;
  const orderRowIndices: number[] = [];
  let detectedManufacturer = "WELCON";

  for (let r = 0; r < headerRowIdx; r++) {
    const label = String((matrix[r] || [])[monthColIdx] ?? "").trim().toLowerCase();
    if (label.includes("name of project")) {
      projectNameRowIdx = r;
    } else if (label.includes("project") && !label.includes("name")) {
      mfrProjectRowIdx = r;
      const rawLabel = String((matrix[r] || [])[monthColIdx] ?? "").trim();
      const firstWord = rawLabel.split(/\s+/)[0];
      if (firstWord && firstWord.length >= 2) detectedManufacturer = firstWord.toUpperCase();
    } else if (label.includes("orderno") || label.includes("order no") || label === "po") {
      orderRowIndices.push(r);
    }
  }

  if (projectNameRowIdx < 0) {
    throw new Error('Could not find "Name of project" row in the uploaded Excel file.');
  }

  const projectNameRow = matrix[projectNameRowIdx] || [];
  const mfrProjectRow = mfrProjectRowIdx >= 0 ? matrix[mfrProjectRowIdx] || [] : [];

  // Identify project columns & tCO2 / EUR summary columns
  const firstProjectCol = Math.max(countryColIdx, hsCalcColIdx, supplierColIdx, refColIdx) + 1;
  let tco2ColIdx = -1;
  let eurColIdx = -1;
  const projectCols: Array<{
    colIdx: number;
    projectName: string;
    manufacturerProjectCode: string | null;
    poNumbers: string | null;
  }> = [];

  for (let c = firstProjectCol; c < projectNameRow.length; c++) {
    const rawName = String(projectNameRow[c] ?? "").trim();
    if (!rawName) continue;
    const lower = rawName.toLowerCase();
    if (lower === "t co2" || lower === "tco2" || lower === "co2") {
      tco2ColIdx = c;
      continue;
    }
    if (lower === "eur" || lower === "euro" || lower === "cost eur") {
      eurColIdx = c;
      continue;
    }

    const pos: string[] = [];
    for (const orIdx of orderRowIndices) {
      const poVal = String((matrix[orIdx] || [])[c] ?? "").trim();
      if (poVal && !poVal.toLowerCase().includes("not recieved") && !poVal.toLowerCase().includes("not received")) {
        pos.push(poVal);
      }
    }

    const mfrCode = String(mfrProjectRow[c] ?? "").trim() || null;
    projectCols.push({
      colIdx: c,
      projectName: rawName,
      manufacturerProjectCode: mfrCode,
      poNumbers: pos.length > 0 ? pos.join(", ") : null,
    });
  }

  // Detect year from Total rows or filename/MRNs
  let detectedYear = 2026;
  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const cellB = String((matrix[r] || [])[monthColIdx] ?? "");
    const ym = cellB.match(/\b(202[6-9]|203[0-4])\b/);
    if (ym) {
      detectedYear = parseInt(ym[1], 10);
      break;
    }
  }

  const parsedRows: ImportCbamExcelBatchInput["rows"] = [];

  for (let r = headerRowIdx + 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const monthVal = String(row[monthColIdx] ?? "").trim();
    const refVal = String(row[refColIdx] ?? "").trim();
    if (!monthVal || !refVal) continue;
    const monthLower = monthVal.toLowerCase();
    if (monthLower.startsWith("total") || monthLower.startsWith("accumulated")) continue;

    const supplierVal = String(row[supplierColIdx] ?? "Unknown Supplier").trim();
    const hsFullVal = String(row[hsFullColIdx] ?? "").trim();
    const hsCalcVal = String(row[hsCalcColIdx] ?? hsFullVal.slice(0, 4)).trim();
    const countryVal = String(row[countryColIdx] ?? "CN").trim().toUpperCase();

    const allocations: ImportCbamExcelBatchInput["rows"][number]["allocations"] = [];
    for (const pc of projectCols) {
      const rawKg = row[pc.colIdx];
      const kg = typeof rawKg === "number" ? rawKg : parseFloat(String(rawKg ?? "").replace(",", "."));
      if (Number.isFinite(kg) && kg > 0) {
        allocations.push({
          projectName: pc.projectName,
          manufacturerProjectCode: pc.manufacturerProjectCode,
          poNumbers: pc.poNumbers,
          massKg: kg,
        });
      }
    }

    if (allocations.length === 0) continue;

    const rawTco2 = tco2ColIdx >= 0 ? row[tco2ColIdx] : null;
    const rawEur = eurColIdx >= 0 ? row[eurColIdx] : null;
    const reportedTco2 = typeof rawTco2 === "number" && rawTco2 > 0 ? rawTco2 : null;
    const reportedCostEur = typeof rawEur === "number" && rawEur > 0 ? rawEur : null;

    parsedRows.push({
      referenceNo: refVal,
      importMonth: monthVal,
      materialSupplier: supplierVal,
      hsCodeFull: hsFullVal || hsCalcVal,
      hsCodeCalc: hsCalcVal || hsFullVal.slice(0, 4),
      countryCode: countryVal,
      reportedTco2,
      reportedCostEur,
      allocations,
    });
  }

  if (parsedRows.length === 0) {
    throw new Error("No customs import declaration rows with positive kg allocations were found in this workbook.");
  }

  return {
    detectedYear,
    detectedManufacturer,
    rows: parsedRows,
    projectColumnsCount: projectCols.length,
  };
}

export function CbamControlPanel() {
  const [data, setData] = useState<CbamControlDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>("projects");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [mfrFilter, setMfrFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [expandedMrnIds, setExpandedMrnIds] = useState<Set<string>>(new Set());

  // Excel upload modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadPreview, setUploadPreview] = useState<{
    fileName: string;
    towerManufacturer: string;
    importYear: number;
    replaceExisting: boolean;
    rows: ImportCbamExcelBatchInput["rows"];
    projectColumnsCount: number;
  } | null>(null);
  const [isImportingExcel, setIsImportingExcel] = useState(false);

  // Manual MRN modal state
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    referenceNo: "",
    towerManufacturer: "WELCON",
    importDate: "2027-02-15",
    materialSupplier: "WUXI PAIKE NEW MATERIALS TECHNOLOGY",
    hsCodeCalc: "7308",
    hsCodeFull: "7308909890",
    countryCode: "CN",
    totalMassKg: 45000,
    specificEeOverride: "",
    foreignCarbonPriceEur: 0,
    etsPriceEurOverride: "",
    projectName: "",
    manufacturerProjectCode: "",
    poNumbers: "",
    documentNote: "",
  });
  const [isSavingManual, setIsSavingManual] = useState(false);

  // Certificate Purchase modal state (50% Mandatory Purchase)
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);
  const [certForm, setCertForm] = useState({
    purchaseDate: new Date().toISOString().split("T")[0],
    year: 2027,
    quarter: "2027-Q1",
    towerManufacturer: "All / Nordex Consolidated",
    certificatesTco2: 5000,
    unitPriceEur: 85.0,
    referenceNo: "",
    notes: "",
  });
  const [isSavingCert, setIsSavingCert] = useState(false);

  // Weekly / Quarterly EU ETS Price form state
  const [etsForm, setEtsForm] = useState({
    periodKey: "2027-W06",
    year: 2027,
    periodType: "weekly" as "quarterly" | "weekly" | "forecast",
    priceEurPerTco2: 86.5,
    sourceNote: "EU Commission Weekly Closing Average",
  });
  const [isSavingEts, setIsSavingEts] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getCbamControlDashboard();
      setData(res);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to load CBAM Control data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const manufacturers = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    data.imports.forEach((i) => set.add(i.towerManufacturer));
    data.projectRollups.forEach((p) => {
      if (p.towerManufacturer) set.add(p.towerManufacturer);
    });
    return Array.from(set).sort();
  }, [data]);

  const years = useMemo(() => {
    if (!data) return [2026, 2027];
    const set = new Set<number>([2026, 2027]);
    data.imports.forEach((i) => set.add(i.importYear));
    return Array.from(set).sort();
  }, [data]);

  const filteredImports = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.imports.filter((imp) => {
      if (yearFilter !== "all" && String(imp.importYear) !== yearFilter) return false;
      if (mfrFilter !== "all" && imp.towerManufacturer !== mfrFilter) return false;
      if (!q) return true;
      return (
        imp.referenceNo.toLowerCase().includes(q) ||
        imp.materialSupplier.toLowerCase().includes(q) ||
        imp.hsCodeFull.toLowerCase().includes(q) ||
        imp.countryCode.toLowerCase().includes(q) ||
        imp.importQuarter.toLowerCase().includes(q) ||
        imp.allocations.some((a) => a.projectName.toLowerCase().includes(q))
      );
    });
  }, [data, yearFilter, mfrFilter, search]);

  const filteredProjects = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.projectRollups.filter((p) => {
      if (mfrFilter !== "all" && p.towerManufacturer !== mfrFilter) return false;
      if (yearFilter !== "all") {
        const matchesQuarterYear = p.quarters.some((qt) => qt.startsWith(yearFilter));
        const matchesForecastYear = p.forecastYear !== null && String(p.forecastYear) === yearFilter;
        if (!matchesQuarterYear && !matchesForecastYear) return false;
      }
      if (!q) return true;
      return (
        p.projectName.toLowerCase().includes(q) ||
        (p.manufacturerProjectCode || "").toLowerCase().includes(q) ||
        (p.poNumbers || "").toLowerCase().includes(q) ||
        p.towerManufacturer.toLowerCase().includes(q)
      );
    });
  }, [data, yearFilter, mfrFilter, search]);

  const filteredQuarterly = useMemo(() => {
    if (!data) return [];
    return data.quarterlySummary.filter((q) => yearFilter === "all" || String(q.year) === yearFilter);
  }, [data, yearFilter]);

  const activeTotals = useMemo(() => {
    const mtmPrice = data?.markToMarketPriceEur ?? 85;
    const totalMassTonnes = Number((filteredImports.reduce((s, i) => s + i.totalMassKg, 0) / 1000).toFixed(2));
    const totalTco2 = Number(filteredImports.reduce((s, i) => s + i.totalTco2, 0).toFixed(2));
    const totalActualEur = Number(filteredImports.reduce((s, i) => s + i.totalCostEur, 0).toFixed(2));
    const mandatory50Tco2 = Number((totalTco2 * 0.5).toFixed(2));

    const relevantPurchases = (data?.certificatePurchases || []).filter(
      (p) =>
        (yearFilter === "all" || String(p.year) === yearFilter) &&
        (mfrFilter === "all" || p.towerManufacturer === mfrFilter || p.towerManufacturer.startsWith("All"))
    );
    const purchasedTco2 = Number(relevantPurchases.reduce((s, p) => s + p.certificatesTco2, 0).toFixed(2));
    const purchasedCostEur = Number(relevantPurchases.reduce((s, p) => s + p.totalCostEur, 0).toFixed(2));
    const shortfall50Tco2 = Number(Math.max(0, mandatory50Tco2 - purchasedTco2).toFixed(2));
    const shortfall50EstEur = Number((shortfall50Tco2 * mtmPrice).toFixed(2));
    const reserve50Tco2 = Number((totalTco2 * 0.5).toFixed(2));
    const reserve50MtMEur = Number((reserve50Tco2 * mtmPrice).toFixed(2));
    const coveragePct = mandatory50Tco2 > 0 ? Math.min(100, Math.round((purchasedTco2 / mandatory50Tco2) * 100)) : 0;

    const totalForecastEur = Number(filteredProjects.reduce((s, p) => s + (p.forecastEur ?? 0), 0).toFixed(2));
    const matched = filteredProjects.filter((p) => p.forecastEur !== null && p.actualEur > 0);
    const matchedForecastEur = Number(matched.reduce((s, p) => s + (p.forecastEur ?? 0), 0).toFixed(2));
    const matchedActualEur = Number(matched.reduce((s, p) => s + p.actualEur, 0).toFixed(2));

    return {
      importCount: filteredImports.length,
      projectCount: filteredProjects.length,
      totalMassTonnes,
      totalTco2,
      totalActualEur,
      mandatory50Tco2,
      purchasedTco2,
      purchasedCostEur,
      shortfall50Tco2,
      shortfall50EstEur,
      reserve50Tco2,
      reserve50MtMEur,
      coveragePct,
      totalForecastEur,
      matchedForecastEur,
      matchedActualEur,
      mtmPrice,
    };
  }, [data, filteredImports, filteredProjects, yearFilter, mfrFilter]);

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const parsed = parseNordexCbamWorkbook(wb);
      setUploadPreview({
        fileName: file.name,
        towerManufacturer: parsed.detectedManufacturer,
        importYear: parsed.detectedYear,
        replaceExisting: true,
        rows: parsed.rows,
        projectColumnsCount: parsed.projectColumnsCount,
      });
      setIsUploadModalOpen(true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not parse Excel file.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmExcelImport = async () => {
    if (!uploadPreview) return;
    setIsImportingExcel(true);
    try {
      const res = await importCbamExcelMatrix({
        data: {
          towerManufacturer: uploadPreview.towerManufacturer,
          importYear: uploadPreview.importYear,
          sourceBatch: `Excel: ${uploadPreview.fileName}`,
          replaceExistingManufacturerYear: uploadPreview.replaceExisting,
          rows: uploadPreview.rows,
        },
      });
      toast.success(
        `Imported ${res.importedCount} MRN declarations (${res.allocationCount} project allocations · ${fmtNum(res.totalTco2)} tCO₂ · ${fmtEur(res.totalEur)})`
      );
      setIsUploadModalOpen(false);
      setUploadPreview(null);
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Excel import failed.");
    } finally {
      setIsImportingExcel(false);
    }
  };

  const handleSaveManualImport = async () => {
    setIsSavingManual(true);
    try {
      const res = await createManualCbamImport({
        data: {
          referenceNo: manualForm.referenceNo,
          towerManufacturer: manualForm.towerManufacturer,
          importDate: manualForm.importDate,
          materialSupplier: manualForm.materialSupplier,
          hsCodeCalc: manualForm.hsCodeCalc,
          hsCodeFull: manualForm.hsCodeFull || manualForm.hsCodeCalc,
          countryCode: manualForm.countryCode,
          totalMassKg: Number(manualForm.totalMassKg),
          specificEeOverride: manualForm.specificEeOverride ? Number(manualForm.specificEeOverride) : null,
          foreignCarbonPriceEur: Number(manualForm.foreignCarbonPriceEur || 0),
          etsPriceEurOverride: manualForm.etsPriceEurOverride ? Number(manualForm.etsPriceEurOverride) : null,
          projectName: manualForm.projectName,
          manufacturerProjectCode: manualForm.manufacturerProjectCode || undefined,
          poNumbers: manualForm.poNumbers || undefined,
          documentNote: manualForm.documentNote || undefined,
        },
      });
      toast.success(`Recorded MRN ${manualForm.referenceNo}: ${fmtNum(res.totalTco2)} tCO₂ · ${fmtEur(res.totalCostEur)}`);
      setIsManualModalOpen(false);
      setManualForm((f) => ({ ...f, referenceNo: "", projectName: "", poNumbers: "", documentNote: "" }));
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not record customs import.");
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleDeleteImport = async (id: string, refNo: string) => {
    try {
      await deleteCbamImport({ data: { id } });
      toast.success(`Deleted declaration ${refNo}`);
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not delete declaration.");
    }
  };

  const handleSaveCertPurchase = async () => {
    setIsSavingCert(true);
    try {
      await recordCbamCertificatePurchase({
        data: {
          purchaseDate: certForm.purchaseDate,
          year: Number(certForm.year),
          quarter: certForm.quarter,
          towerManufacturer: certForm.towerManufacturer,
          certificatesTco2: Number(certForm.certificatesTco2),
          unitPriceEur: Number(certForm.unitPriceEur),
          referenceNo: certForm.referenceNo || undefined,
          notes: certForm.notes || undefined,
        },
      });
      toast.success(`Recorded purchase of ${fmtNum(certForm.certificatesTco2)} CBAM certificates`);
      setIsCertModalOpen(false);
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not record certificate purchase.");
    } finally {
      setIsSavingCert(false);
    }
  };

  const handleDeleteCertPurchase = async (id: string) => {
    try {
      await deleteCbamCertificatePurchase({ data: { id } });
      toast.success("Certificate purchase removed");
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not remove purchase.");
    }
  };

  const handleSaveEtsPrice = async () => {
    setIsSavingEts(true);
    try {
      await upsertCbamEtsPrice({
        data: {
          periodKey: etsForm.periodKey,
          year: Number(etsForm.year),
          periodType: etsForm.periodType,
          priceEurPerTco2: Number(etsForm.priceEurPerTco2),
          sourceNote: etsForm.sourceNote || undefined,
        },
      });
      toast.success(`Saved EU ETS price ${etsForm.periodKey}: € ${etsForm.priceEurPerTco2.toFixed(2)}/tCO₂`);
      await loadDashboard();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save EU ETS price.");
    } finally {
      setIsSavingEts(false);
    }
  };

  const toggleExpandMrn = (id: string) => {
    setExpandedMrnIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      {/* Hidden Excel File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsb"
        onChange={(e) => void handleExcelFileChange(e)}
        className="hidden"
      />

      {/* EU Regulation & 2026 vs 2027+ Deadlines Banner */}
      <div className="rounded-xl border border-teal-500/30 bg-teal-500/[0.05] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-900 dark:text-teal-200">
              <Leaf className="w-4 h-4 text-teal-600" />
              CBAM Oversight &amp; Certificate Control (2026 Quarterly · 2027+ Weekly 50% / 50%)
            </span>
            <Badge variant="outline" className="text-[10px] bg-background border-teal-500/30 text-teal-800 dark:text-teal-200 font-mono">
              Mark-to-Market ETS: {fmtEur(activeTotals.mtmPrice, 2)}/tCO₂ ({data?.markToMarketPeriodKey || "2027-FORECAST"})
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            <strong>2026:</strong> 97.5% Free Allocation · Quarterly EU ETS averages.{" "}
            <strong>2027+:</strong> 95.0% Free Allocation · Weekly fluctuating EU ETS ·{" "}
            <strong>50% Mandatory Quarterly Certificate Purchase</strong> + <strong>50% Mark-to-Market Reserve</strong>.
            {" "}Key EU deadlines: <strong className="text-foreground">Feb 1, 2027</strong> (certificate sales open) ·{" "}
            <strong className="text-foreground">Sep 30, 2027</strong> (1st annual surrender for 2026 imports).
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 text-xs font-semibold border-teal-600/40 text-teal-800 dark:text-teal-200 hover:bg-teal-500/10"
          >
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Upload Manufacturer Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setIsManualModalOpen(true)}
            className="h-8 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Add MRN Import
          </Button>
          <Button
            size="sm"
            onClick={() => setIsCertModalOpen(true)}
            className="h-8 text-xs font-semibold bg-[#0D3A6B] hover:bg-[#0a2f57] text-white"
          >
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
            Record Certificate Purchase (50%)
          </Button>
        </div>
      </div>

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Chargeable Emissions</span>
              <Scale className="w-3.5 h-3.5 text-teal-600" />
            </div>
            <div className="text-xl font-bold font-mono mt-1.5 text-foreground">
              {fmtNum(activeTotals.totalTco2, 1)} <span className="text-xs font-normal text-muted-foreground">tCO₂</span>
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {fmtNum(activeTotals.totalMassTonnes, 1)} t imported · {activeTotals.importCount} MRNs
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Actual CBAM Liability</span>
              <Coins className="w-3.5 h-3.5 text-[#0D3A6B]" />
            </div>
            <div className="text-xl font-bold font-mono mt-1.5 text-[#0D3A6B] dark:text-blue-300">
              {fmtEur(activeTotals.totalActualEur)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              Across {activeTotals.projectCount} tracked projects
            </div>
          </CardContent>
        </Card>

        <Card className="border-violet-500/25">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
              <span>50% Mandatory Purchase</span>
              <ShieldCheck className="w-3.5 h-3.5 text-violet-600" />
            </div>
            <div className="text-xl font-bold font-mono mt-1.5 text-foreground">
              {fmtNum(activeTotals.mandatory50Tco2, 1)} <span className="text-xs font-normal text-muted-foreground">cert.</span>
            </div>
            <div className="mt-1.5 space-y-1">
              <Progress value={activeTotals.coveragePct} className="h-1.5" />
              <div className="flex items-center justify-between text-[10.5px] font-mono">
                <span className="text-emerald-700 dark:text-emerald-400">
                  Bought: {fmtNum(activeTotals.purchasedTco2, 0)}
                </span>
                <span className={activeTotals.shortfall50Tco2 > 0 ? "text-rose-600 font-semibold" : "text-emerald-600"}>
                  Shortfall: {fmtEur(activeTotals.shortfall50EstEur)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-amber-500/25">
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
              <span>50% Financial Reserve</span>
              <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
            </div>
            <div className="text-xl font-bold font-mono mt-1.5 text-foreground">
              {fmtEur(activeTotals.reserve50MtMEur)}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {fmtNum(activeTotals.reserve50Tco2, 1)} tCO₂ × {fmtEur(activeTotals.mtmPrice, 2)} (MtM)
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Awarding Forecast</span>
              <CalendarClock className="w-3.5 h-3.5 text-emerald-600" />
            </div>
            <div className="text-xl font-bold font-mono mt-1.5 text-foreground">
              {activeTotals.totalForecastEur > 0 ? fmtEur(activeTotals.totalForecastEur) : "—"}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {activeTotals.matchedForecastEur > 0 ? (
                <span>
                  Matched Actual: <strong className="font-mono">{fmtEur(activeTotals.matchedActualEur)}</strong>
                </span>
              ) : (
                "Frozen upon Awarding VP submit"
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Sub-navigation + Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-border bg-muted/40 p-1 gap-1">
          <button
            type="button"
            onClick={() => setSubTab("projects")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === "projects"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Projects · Forecast vs Actual ({filteredProjects.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("declarations")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === "declarations"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Customs MRN Ledger ({filteredImports.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("certificates")}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              subTab === "certificates"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Certificates (50% / 50%) &amp; EU ETS Prices
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project, MRN, supplier, PO..."
              className="h-8 pl-8 w-[230px] text-xs"
            />
          </div>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium"
          >
            <option value="all">All Years</option>
            {years.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
          <select
            value={mfrFilter}
            onChange={(e) => setMfrFilter(e.target.value)}
            className="h-8 rounded-md border border-border bg-background px-2.5 text-xs font-medium"
          >
            <option value="all">All Manufacturers</option>
            {manufacturers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <Button variant="ghost" size="sm" className="h-8 px-2" onClick={() => void loadDashboard()} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Empty State Prompt when no customs imports uploaded yet */}
      {!loading && data && data.imports.length === 0 && subTab !== "certificates" && (
        <Card className="border-dashed border-2 border-teal-500/35 bg-teal-500/[0.02]">
          <CardContent className="p-8 text-center space-y-3">
            <div className="mx-auto h-12 w-12 rounded-xl bg-teal-500/10 text-teal-700 flex items-center justify-center">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-foreground">
                No Customs CBAM Declarations Uploaded Yet
              </h3>
              <p className="text-xs text-muted-foreground max-w-lg mx-auto">
                Upload a Tower Manufacturer CBAM report (such as <strong>CBAM Nordex 2026 Q3 accumulated.xlsx</strong>) to automatically import all MRN declarations, project allocations (kg), tCO₂ liabilities, and 50% / 50% certificate reserves — or add an MRN manually.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Upload Manufacturer Excel (.xlsx)
              </Button>
              <Button size="sm" variant="outline" onClick={() => setIsManualModalOpen(true)} className="text-xs">
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Add Single MRN Manually
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 1: PROJECTS (FORECAST VS ACTUAL + MASS BALANCE) */}
      {subTab === "projects" && (filteredProjects.length > 0 || (data && data.imports.length > 0)) && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">
              Project CBAM Control — Awarding Forecast vs Actual Customs Imports
            </CardTitle>
            <CardDescription className="text-xs">
              Reconciles imported material mass (Steel 7208, Flanges 7308, Internals) and actual CBAM liability per project against the frozen CBAM Forecast from Awarding.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-[11px]">
                    <TableHead>Project / Manufacturer Code / POs</TableHead>
                    <TableHead>Manufacturer</TableHead>
                    <TableHead className="text-right">Steel 7208 (t)</TableHead>
                    <TableHead className="text-right">Flange 7308 (t)</TableHead>
                    <TableHead className="text-right">Other (t)</TableHead>
                    <TableHead className="text-right">Awarding Forecast</TableHead>
                    <TableHead className="text-right">Actual Customs CBAM</TableHead>
                    <TableHead className="text-right">Variance (Actual vs Forecast)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {filteredProjects.map((p, idx) => {
                    const isOver = (p.varianceEur ?? 0) > 0;
                    return (
                      <TableRow key={`${p.projectName}-${idx}`}>
                        <TableCell>
                          <div className="font-semibold text-foreground">{p.projectName}</div>
                          <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] text-muted-foreground mt-0.5">
                            {p.manufacturerProjectCode && (
                              <Badge variant="outline" className="text-[9.5px] px-1 py-0 font-mono">
                                {p.manufacturerProjectCode}
                              </Badge>
                            )}
                            {p.quarters.map((qt) => (
                              <Badge key={qt} variant="secondary" className="text-[9.5px] px-1 py-0 font-mono">
                                {qt}
                              </Badge>
                            ))}
                            {p.poNumbers && (
                              <span className="font-mono truncate max-w-[200px]" title={p.poNumbers}>
                                PO: {p.poNumbers}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-[10px]">
                            {p.towerManufacturer}
                          </Badge>
                          <div className="text-[10px] text-muted-foreground mt-0.5">
                            {p.importCount} MRN{p.importCount === 1 ? "" : "s"}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.actualSteelTonnes > 0 ? fmtNum(p.actualSteelTonnes, 1) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.actualFlangeTonnes > 0 ? fmtNum(p.actualFlangeTonnes, 1) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.actualOtherTonnes > 0 ? fmtNum(p.actualOtherTonnes, 1) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.forecastEur !== null ? (
                            <div>
                              <div className="font-semibold text-foreground">{fmtEur(p.forecastEur)}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {fmtNum(p.forecastTco2, 1)} tCO₂ ({p.forecastYear || 2026})
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Not frozen</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.actualEur > 0 ? (
                            <div>
                              <div className="font-bold text-[#0D3A6B] dark:text-blue-300">{fmtEur(p.actualEur)}</div>
                              <div className="text-[10px] text-teal-700 dark:text-teal-300">
                                {fmtNum(p.actualTco2, 1)} tCO₂
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Awaiting MRN</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {p.varianceEur !== null && p.variancePct !== null ? (
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                                isOver
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-400"
                                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              }`}
                            >
                              {p.varianceEur > 0 ? "+" : "-"}
                              {fmtEur(Math.abs(p.varianceEur))} ({p.variancePct > 0 ? "+" : ""}
                              {p.variancePct.toFixed(1)}%)
                            </span>
                          ) : (
                            <span className="text-[11px] text-muted-foreground">—</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 2: CUSTOMS MRN DECLARATIONS LEDGER */}
      {subTab === "declarations" && filteredImports.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-bold">
              Customs Import Declarations Ledger (MRN Level)
            </CardTitle>
            <CardDescription className="text-xs">
              Click any row to inspect the exact kg / % project split across Nordex projects and PO numbers.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 text-[11px]">
                    <TableHead className="w-8" />
                    <TableHead>Quarter / Month</TableHead>
                    <TableHead>MRN / Reference</TableHead>
                    <TableHead>Material Supplier</TableHead>
                    <TableHead>HS Code · Origin</TableHead>
                    <TableHead className="text-right">Mass (t)</TableHead>
                    <TableHead className="text-right">Net tCO₂/t</TableHead>
                    <TableHead className="text-right">ETS (€/tCO₂)</TableHead>
                    <TableHead className="text-right">Total tCO₂</TableHead>
                    <TableHead className="text-right">CBAM Cost (€)</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody className="text-xs">
                  {filteredImports.map((imp) => {
                    const isOpen = expandedMrnIds.has(imp.id);
                    return (
                      <Fragment key={imp.id}>
                        <TableRow
                          className="cursor-pointer hover:bg-muted/30"
                          onClick={() => toggleExpandMrn(imp.id)}
                        >
                          <TableCell className="pr-0">
                            {isOpen ? (
                              <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {imp.importQuarter}
                            </Badge>
                            <div className="text-[10.5px] text-muted-foreground mt-0.5">
                              {imp.importDate || imp.importMonth}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-mono font-semibold text-foreground">{imp.referenceNo}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {imp.towerManufacturer} · {imp.allocations.length} proj.
                            </div>
                          </TableCell>
                          <TableCell className="max-w-[210px] truncate" title={imp.materialSupplier}>
                            {imp.materialSupplier}
                          </TableCell>
                          <TableCell>
                            <div className="font-mono font-semibold">{imp.hsCodeCalc}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {imp.hsCodeFull} · <strong>{imp.countryCode}</strong>
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {fmtNum(imp.totalMassKg / 1000, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono text-muted-foreground">
                            {imp.netFactorTco2PerTonne.toFixed(5)}
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {fmtEur(imp.etsPriceEur, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold text-teal-700 dark:text-teal-300">
                            {fmtNum(imp.totalTco2, 2)}
                          </TableCell>
                          <TableCell className="text-right font-mono font-bold text-foreground">
                            {fmtEur(imp.totalCostEur, 2)}
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              onClick={() => void handleDeleteImport(imp.id, imp.referenceNo)}
                              title="Delete declaration"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow className="bg-muted/20">
                            <TableCell colSpan={11} className="p-3 pl-10">
                              <div className="text-[11px] font-semibold text-muted-foreground mb-2">
                                Project Mass &amp; CBAM Split ({imp.allocations.length} project{imp.allocations.length === 1 ? "" : "s"}) · Factor {(imp.cbamFactor * 100).toFixed(1)}% · Source: {imp.sourceBatch || "Manual"}
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                {imp.allocations.map((a) => (
                                  <div
                                    key={a.id}
                                    className="rounded-lg border border-border bg-card p-2.5 text-[11px] flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-semibold text-foreground truncate">{a.projectName}</div>
                                      <div className="text-[10px] text-muted-foreground font-mono truncate">
                                        {a.manufacturerProjectCode ? `${a.manufacturerProjectCode} · ` : ""}
                                        {fmtNum(a.allocatedMassKg, 0)} kg ({a.allocatedSharePct.toFixed(1)}%)
                                      </div>
                                    </div>
                                    <div className="text-right font-mono shrink-0">
                                      <div className="font-bold text-foreground">{fmtEur(a.allocatedCostEur, 2)}</div>
                                      <div className="text-[10px] text-teal-700 dark:text-teal-300">
                                        {fmtNum(a.allocatedTco2, 2)} tCO₂
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* SUB-TAB 3: CERTIFICATES (50% PURCHASE / 50% RESERVE) & EU ETS PRICES */}
      {subTab === "certificates" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left 7 cols: Quarterly 50% / 50% Breakdown + Purchases Ledger */}
          <div className="xl:col-span-7 space-y-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">
                  Quarterly CBAM Liability — 50% Mandatory Purchase vs 50% Reserve
                </CardTitle>
                <CardDescription className="text-xs">
                  Tracks quarterly emissions obligation, certificates already purchased (50% rule), shortfall cash-out, and live 50% financial reserve revalued at {fmtEur(activeTotals.mtmPrice, 2)}/tCO₂.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 text-[11px]">
                        <TableHead>Quarter</TableHead>
                        <TableHead className="text-right">Total tCO₂</TableHead>
                        <TableHead className="text-right">Liability (€)</TableHead>
                        <TableHead className="text-right">50% Oblig. (tCO₂)</TableHead>
                        <TableHead className="text-right">Purchased (tCO₂)</TableHead>
                        <TableHead className="text-right">Shortfall (€)</TableHead>
                        <TableHead className="text-right">50% Reserve (MtM €)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs font-mono">
                      {filteredQuarterly.map((q) => (
                        <TableRow key={q.quarter}>
                          <TableCell className="font-sans font-bold">
                            {q.quarter}
                            <div className="text-[10px] font-normal text-muted-foreground">
                              {q.importCount} MRNs · avg {fmtEur(q.avgEtsPriceEur, 2)}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-semibold">{fmtNum(q.totalTco2, 1)}</TableCell>
                          <TableCell className="text-right font-bold">{fmtEur(q.actualLiabilityEur)}</TableCell>
                          <TableCell className="text-right text-violet-700 dark:text-violet-300 font-semibold">
                            {fmtNum(q.mandatory50Tco2, 1)}
                          </TableCell>
                          <TableCell className="text-right text-emerald-700 dark:text-emerald-400">
                            {fmtNum(q.purchasedTco2, 1)}
                          </TableCell>
                          <TableCell className="text-right">
                            {q.shortfall50Tco2 > 0 ? (
                              <span className="text-rose-600 font-semibold inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                {fmtEur(q.shortfall50EstEur)}
                              </span>
                            ) : (
                              <span className="text-emerald-600 inline-flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Covered
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-amber-800 dark:text-amber-300">
                            {fmtEur(q.reserve50MtMEur)}
                          </TableCell>
                        </TableRow>
                      ))}
                      {filteredQuarterly.length === 0 && (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center py-6 font-sans text-muted-foreground">
                            No quarterly data yet. Upload an Excel or add an MRN import.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-bold">Purchased CBAM Certificates Ledger</CardTitle>
                  <CardDescription className="text-xs">
                    Log actual EU CBAM certificate purchases (available from Feb 1, 2027) to track compliance against the 50% threshold.
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setIsCertModalOpen(true)}>
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Add Purchase
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 text-[11px]">
                        <TableHead>Date / Quarter</TableHead>
                        <TableHead>Reference</TableHead>
                        <TableHead className="text-right">Certificates (tCO₂)</TableHead>
                        <TableHead className="text-right">Unit Price (€)</TableHead>
                        <TableHead className="text-right">Total Cash Out (€)</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs font-mono">
                      {(data?.certificatePurchases || []).map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="font-sans">
                            <div className="font-semibold">{p.purchaseDate}</div>
                            <div className="text-[10px] text-muted-foreground">{p.quarter} · {p.towerManufacturer}</div>
                          </TableCell>
                          <TableCell className="font-sans">
                            <div>{p.referenceNo || "—"}</div>
                            {p.notes && <div className="text-[10px] text-muted-foreground">{p.notes}</div>}
                          </TableCell>
                          <TableCell className="text-right font-semibold text-emerald-700 dark:text-emerald-400">
                            {fmtNum(p.certificatesTco2, 1)}
                          </TableCell>
                          <TableCell className="text-right">{fmtEur(p.unitPriceEur, 2)}</TableCell>
                          <TableCell className="text-right font-bold">{fmtEur(p.totalCostEur, 2)}</TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                              onClick={() => void handleDeleteCertPurchase(p.id)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                      {(data?.certificatePurchases || []).length === 0 && (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-6 font-sans text-muted-foreground">
                            No CBAM certificate purchases recorded yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right 5 cols: EU ETS Price Manager (2026 Quarterly & 2027+ Weekly Fluctuating) */}
          <div className="xl:col-span-5 space-y-5">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-bold">EU ETS Certificate Price Schedule</CardTitle>
                <CardDescription className="text-xs">
                  Add or update weekly 2027+ EU ETS closing prices. The latest weekly price automatically revalues the 50% Mark-to-Market Reserve.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5 text-xs">
                  <div className="font-semibold text-[11px] uppercase tracking-wider text-muted-foreground">
                    Add / Update Weekly or Quarterly EU ETS Price
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10.5px] font-medium text-muted-foreground">Period Key</label>
                      <Input
                        value={etsForm.periodKey}
                        onChange={(e) => setEtsForm((f) => ({ ...f, periodKey: e.target.value }))}
                        placeholder="e.g. 2027-W06 or 2026-Q4"
                        className="h-8 text-xs font-mono mt-0.5 bg-background"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-medium text-muted-foreground">Type</label>
                      <select
                        value={etsForm.periodType}
                        onChange={(e) =>
                          setEtsForm((f) => ({
                            ...f,
                            periodType: e.target.value as "quarterly" | "weekly" | "forecast",
                          }))
                        }
                        className="w-full h-8 rounded-md border border-border bg-background px-2 text-xs mt-0.5"
                      >
                        <option value="weekly">Weekly (2027+)</option>
                        <option value="quarterly">Quarterly (2026)</option>
                        <option value="forecast">Annual Forecast</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10.5px] font-medium text-muted-foreground">Year</label>
                      <Input
                        type="number"
                        value={etsForm.year}
                        onChange={(e) => setEtsForm((f) => ({ ...f, year: parseInt(e.target.value || "2027", 10) }))}
                        className="h-8 text-xs font-mono mt-0.5 bg-background"
                      />
                    </div>
                    <div>
                      <label className="text-[10.5px] font-medium text-muted-foreground">Price (€/tCO₂)</label>
                      <Input
                        type="number"
                        step="0.01"
                        value={etsForm.priceEurPerTco2}
                        onChange={(e) =>
                          setEtsForm((f) => ({ ...f, priceEurPerTco2: parseFloat(e.target.value || "0") }))
                        }
                        className="h-8 text-xs font-mono font-bold mt-0.5 bg-background"
                      />
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={isSavingEts || !etsForm.periodKey.trim()}
                    onClick={() => void handleSaveEtsPrice()}
                    className="w-full h-8 text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    {isSavingEts ? "Saving..." : "Save EU ETS Price & Revalue 50% Reserve"}
                  </Button>
                </div>

                <div className="border border-border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 text-[11px]">
                        <TableHead>Period</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">CBAM Factor</TableHead>
                        <TableHead className="text-right">ETS (€/tCO₂)</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody className="text-xs font-mono">
                      {(data?.etsPrices || []).map((ep) => (
                        <TableRow key={ep.periodKey}>
                          <TableCell className="font-semibold">
                            {ep.periodKey}
                            {ep.periodKey === data?.markToMarketPeriodKey && (
                              <Badge className="ml-1.5 bg-teal-600 text-white text-[9px] px-1 py-0">MtM</Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-sans text-[11px] capitalize text-muted-foreground">
                            {ep.periodType}
                          </TableCell>
                          <TableCell className="text-right">{(ep.cbamFactor * 100).toFixed(1)}%</TableCell>
                          <TableCell className="text-right font-bold">{fmtEur(ep.priceEurPerTco2, 2)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* MODAL 1: EXCEL UPLOAD PREVIEW & CONFIRM */}
      <Dialog open={isUploadModalOpen} onOpenChange={setIsUploadModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-teal-600" />
              Import Manufacturer CBAM Excel
            </DialogTitle>
            <DialogDescription className="text-xs">
              Verified structure from <strong>{uploadPreview?.fileName}</strong>. Confirm manufacturer and year to persist into VEGA CBAM Control.
            </DialogDescription>
          </DialogHeader>
          {uploadPreview && (
            <div className="space-y-3 py-2 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <div className="text-[10px] uppercase text-muted-foreground font-semibold">MRN Rows</div>
                  <div className="text-lg font-bold font-mono">{uploadPreview.rows.length}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <div className="text-[10px] uppercase text-muted-foreground font-semibold">Projects Detected</div>
                  <div className="text-lg font-bold font-mono">{uploadPreview.projectColumnsCount}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/30 p-2.5">
                  <div className="text-[10px] uppercase text-muted-foreground font-semibold">Reported Cost</div>
                  <div className="text-base font-bold font-mono text-teal-700 dark:text-teal-300">
                    {fmtEur(uploadPreview.rows.reduce((s, r) => s + (r.reportedCostEur ?? 0), 0))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold">Tower Manufacturer</label>
                  <Input
                    value={uploadPreview.towerManufacturer}
                    onChange={(e) =>
                      setUploadPreview((p) => (p ? { ...p, towerManufacturer: e.target.value } : p))
                    }
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold">Reporting Year</label>
                  <Input
                    type="number"
                    value={uploadPreview.importYear}
                    onChange={(e) =>
                      setUploadPreview((p) =>
                        p ? { ...p, importYear: parseInt(e.target.value || "2026", 10) } : p
                      )
                    }
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={uploadPreview.replaceExisting}
                  onChange={(e) =>
                    setUploadPreview((p) => (p ? { ...p, replaceExisting: e.target.checked } : p))
                  }
                />
                <span>
                  Replace existing {uploadPreview.towerManufacturer} ({uploadPreview.importYear}) declarations to avoid duplicates on accumulated re-uploads
                </span>
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setIsUploadModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isImportingExcel || !uploadPreview}
              onClick={() => void handleConfirmExcelImport()}
              className="bg-teal-700 hover:bg-teal-800 text-white"
            >
              {isImportingExcel ? "Importing..." : "Confirm & Import to Database"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: MANUAL CUSTOMS MRN IMPORT */}
      <Dialog open={isManualModalOpen} onOpenChange={setIsManualModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Record Customs Import Declaration (MRN)</DialogTitle>
            <DialogDescription className="text-xs">
              Calculates chargeable tCO₂ and CBAM liability using the official EU Commission formula for the import year (97.5% in 2026 · 95% in 2027).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">MRN / Reference No. *</label>
                <Input
                  value={manualForm.referenceNo}
                  onChange={(e) => setManualForm((f) => ({ ...f, referenceNo: e.target.value }))}
                  placeholder="e.g. 27DKTTTAIVZA0ZMHR3"
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Import Date *</label>
                <Input
                  type="date"
                  value={manualForm.importDate}
                  onChange={(e) => setManualForm((f) => ({ ...f, importDate: e.target.value }))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Tower Manufacturer *</label>
                <Input
                  value={manualForm.towerManufacturer}
                  onChange={(e) => setManualForm((f) => ({ ...f, towerManufacturer: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Nordex Project Name *</label>
                <Input
                  value={manualForm.projectName}
                  onChange={(e) => setManualForm((f) => ({ ...f, projectName: e.target.value }))}
                  placeholder="e.g. Dobberzin Prototype 2"
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Material Supplier *</label>
                <Input
                  value={manualForm.materialSupplier}
                  onChange={(e) => setManualForm((f) => ({ ...f, materialSupplier: e.target.value }))}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">HS Code &amp; Origin Country *</label>
                <div className="flex gap-1.5">
                  <select
                    value={manualForm.hsCodeCalc}
                    onChange={(e) => setManualForm((f) => ({ ...f, hsCodeCalc: e.target.value, hsCodeFull: e.target.value }))}
                    className="flex-1 h-8 rounded-md border border-border bg-background px-2 text-xs font-mono"
                  >
                    <option value="7208">7208 (Steel Plates)</option>
                    <option value="7308">7308 (Flanges)</option>
                    <option value="73082000">73082000 (Tower)</option>
                    <option value="73269098">73269098 (Steel Int.)</option>
                    <option value="76169990">76169990 (Alu Int.)</option>
                  </select>
                  <Input
                    value={manualForm.countryCode}
                    onChange={(e) => setManualForm((f) => ({ ...f, countryCode: e.target.value.toUpperCase() }))}
                    placeholder="CN"
                    className="w-16 h-8 text-xs font-mono text-center"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Imported Mass (kg) *</label>
                <Input
                  type="number"
                  value={manualForm.totalMassKg}
                  onChange={(e) => setManualForm((f) => ({ ...f, totalMassKg: parseFloat(e.target.value || "0") }))}
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Verified EE (tCO₂/t) — optional</label>
                <Input
                  type="number"
                  step="0.001"
                  value={manualForm.specificEeOverride}
                  onChange={(e) => setManualForm((f) => ({ ...f, specificEeOverride: e.target.value }))}
                  placeholder="Auto from master table"
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Foreign Carbon Price (€/tCO₂)</label>
                <Input
                  type="number"
                  step="0.1"
                  value={manualForm.foreignCarbonPriceEur}
                  onChange={(e) =>
                    setManualForm((f) => ({ ...f, foreignCarbonPriceEur: parseFloat(e.target.value || "0") }))
                  }
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Weekly ETS Price (€) — optional</label>
                <Input
                  type="number"
                  step="0.01"
                  value={manualForm.etsPriceEurOverride}
                  onChange={(e) => setManualForm((f) => ({ ...f, etsPriceEurOverride: e.target.value }))}
                  placeholder="Auto from ETS schedule"
                  className="h-8 text-xs font-mono"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setIsManualModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSavingManual || !manualForm.referenceNo.trim() || !manualForm.projectName.trim()}
              onClick={() => void handleSaveManualImport()}
              className="bg-[#0D3A6B] hover:bg-[#0a2f57] text-white"
            >
              {isSavingManual ? "Saving..." : "Calculate & Save MRN"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL 3: RECORD CBAM CERTIFICATE PURCHASE (50% RULE) */}
      <Dialog open={isCertModalOpen} onOpenChange={setIsCertModalOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-violet-600" />
              Record CBAM Certificate Purchase (50% Rule)
            </DialogTitle>
            <DialogDescription className="text-xs">
              Log certificates acquired on the EU CBAM platform to offset the 50% quarterly mandatory purchase obligation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold">Purchase Date *</label>
                <Input
                  type="date"
                  value={certForm.purchaseDate}
                  onChange={(e) => setCertForm((f) => ({ ...f, purchaseDate: e.target.value }))}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Target Quarter *</label>
                <Input
                  value={certForm.quarter}
                  onChange={(e) => {
                    const q = e.target.value;
                    const ym = q.match(/^(\d{4})/);
                    setCertForm((f) => ({
                      ...f,
                      quarter: q,
                      year: ym ? parseInt(ym[1], 10) : f.year,
                    }));
                  }}
                  placeholder="2026-Q1 or 2027-Q1"
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Certificates (tCO₂) *</label>
                <Input
                  type="number"
                  step="1"
                  value={certForm.certificatesTco2}
                  onChange={(e) =>
                    setCertForm((f) => ({ ...f, certificatesTco2: parseFloat(e.target.value || "0") }))
                  }
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold">Purchase Price (€/tCO₂) *</label>
                <Input
                  type="number"
                  step="0.01"
                  value={certForm.unitPriceEur}
                  onChange={(e) =>
                    setCertForm((f) => ({ ...f, unitPriceEur: parseFloat(e.target.value || "0") }))
                  }
                  className="h-8 text-xs font-mono font-bold"
                />
              </div>
            </div>
            <div className="rounded-lg bg-muted/40 border border-border p-2.5 flex items-center justify-between">
              <span className="text-muted-foreground font-medium">Total Cash Out:</span>
              <span className="font-mono font-bold text-sm text-foreground">
                {fmtEur(certForm.certificatesTco2 * certForm.unitPriceEur, 2)}
              </span>
            </div>
            <div className="space-y-1">
              <label className="font-semibold">EU Platform Reference / Notes</label>
              <Input
                value={certForm.referenceNo}
                onChange={(e) => setCertForm((f) => ({ ...f, referenceNo: e.target.value }))}
                placeholder="Optional registry transaction ID"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setIsCertModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={isSavingCert || certForm.certificatesTco2 <= 0 || certForm.unitPriceEur <= 0}
              onClick={() => void handleSaveCertPurchase()}
              className="bg-[#0D3A6B] hover:bg-[#0a2f57] text-white"
            >
              {isSavingCert ? "Recording..." : "Save Certificate Purchase"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
