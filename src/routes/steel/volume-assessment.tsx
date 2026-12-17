import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import {
  Layers,
  Upload,
  Download,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Factory,
  Search,
  Plus,
  Pencil,
  Trash2,
  Ship,
  FileSpreadsheet,
  Eye,
  Link2,
  RefreshCw,
} from "lucide-react";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  getSteelVolumeAssessment,
  importSteelVolumeSnapshot,
  upsertSteelVolumeCra,
  deleteSteelVolumeCra,
  syncSteelCraConsumption,
  syncSteelCraLedgerFromContracts,
  type SteelVolumeAssessmentResponse,
  type EnrichedSteelVolumeCra,
  type ImportSteelVolumeSnapshotInput,
} from "@/functions/steel-volume-assessment";
import {
  MONTHS_EU_SHIPMENT,
  MONTHS_EXW,
  MONTHS_KR_SHIPMENT,
  STEEL_VA_REGIONS,
  computeSteelVolumeAssessment,
  type VolumeAssessmentMode,
} from "@/lib/steel-volume-engine";
import { useRole } from "@/lib/role";
import { toast } from "sonner";

export const Route = createFileRoute("/steel/volume-assessment")({
  loader: async () => {
    return await getSteelVolumeAssessment({ data: {} });
  },
  component: SteelVolumeAssessmentPage,
});

const CRA_REGIONS = ["CN", "KR(TUR)", "KR(EU)", "EU", "US", "TUR_YEKA"] as const;
type CraRegionValue = (typeof CRA_REGIONS)[number];

function fmtMt(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Math.round(v).toLocaleString("en-US");
}

function fmtWtg(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return Number.isInteger(v) ? v.toLocaleString("en-US") : v.toFixed(1);
}

function fmtPct(v: number | null | undefined, signed = false): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const pct = (v * 100).toFixed(1);
  return signed && v > 0 ? `+${pct}%` : `${pct}%`;
}

function fmtCellDate(val: unknown): string | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && val > 20000 && val < 70000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    }
  }
  const s = String(val).trim();
  return s || null;
}

interface CraFormState {
  id?: string;
  craRegion: CraRegionValue;
  contractName: string;
  linkedSteelContractId: string;
  volumeForYearMt: string;
  spotAllocationMt: string;
  consumedBeforeMt: string;
  consumedCurrentMonthMt: string;
  lastShipmentDate: string;
  projectExwCoveredDate: string;
  notes: string;
}

function SteelVolumeAssessmentPage() {
  const initialData = Route.useLoaderData();
  const { currentUser } = useRole();

  const [payload, setPayload] = useState<SteelVolumeAssessmentResponse>(initialData);
  const [mode, setMode] = useState<VolumeAssessmentMode>("all");
  const [unit, setUnit] = useState<"mt" | "wtg">("mt");
  const [weightMode, setWeightMode] = useState<"mtf" | "ms_excel">("mtf");
  const [missingMtfModalOpen, setMissingMtfModalOpen] = useState(false);
  const [loadingSnap, setLoadingSnap] = useState(false);

  // Drill-down modal for region inspection
  const [drillRegion, setDrillRegion] = useState<string | null>(null);

  // MS Lines table filters
  const [lineSearch, setLineSearch] = useState("");
  const [lineRegionFilter, setLineRegionFilter] = useState<string>("ALL");
  const [lineAwardFilter, setLineAwardFilter] = useState<"ALL" | "AWARDED" | "NOT_AWARDED">("ALL");

  // CRA Modal state
  const [craModalOpen, setCraModalOpen] = useState(false);
  const [savingCra, setSavingCra] = useState(false);
  const [syncingCras, setSyncingCras] = useState(false);
  const [syncingLedgerFromContracts, setSyncingLedgerFromContracts] = useState(false);
  const [craForm, setCraForm] = useState<CraFormState>({
    craRegion: "CN",
    contractName: "",
    linkedSteelContractId: "",
    volumeForYearMt: "0",
    spotAllocationMt: "0",
    consumedBeforeMt: "0",
    consumedCurrentMonthMt: "0",
    lastShipmentDate: "",
    projectExwCoveredDate: "",
    notes: "",
  });

  // Upload MS Excel modal state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importYear, setImportYear] = useState("2027");
  const [importVersion, setImportVersion] = useState("MS 12");
  const [importFileName, setImportFileName] = useState("");
  const [parsedImportLines, setParsedImportLines] = useState<ImportSteelVolumeSnapshotInput["lines"]>([]);
  const [importing, setImporting] = useState(false);

  // Apply live MTF steel plate weight (+5% scrap, excluding flanges) or MS Excel baseline
  const effectiveLines = useMemo(() => {
    if (weightMode === "ms_excel") return payload.lines;
    return payload.lines.map((l) => {
      if (l.mtfWeightWithScrapMt === null || l.mtfWeightWithScrapMt <= 0) {
        return l;
      }
      const mtfWt = l.mtfWeightWithScrapMt;
      const mtMonthly = (Array.isArray(l.wtgsMonthly) ? l.wtgsMonthly : []).map((w) =>
        Number(((Number(w) || 0) * mtfWt).toFixed(4))
      );
      const totalMt = Number(mtMonthly.reduce((s, v) => s + v, 0).toFixed(4));
      return {
        ...l,
        towerWeightMt: mtfWt,
        mtMonthly,
        totalMt,
      };
    });
  }, [payload.lines, weightMode]);

  const computed = useMemo(
    () =>
      computeSteelVolumeAssessment(
        effectiveLines,
        payload.cras,
        payload.activeSnapshot?.previousRegionTotals ?? null,
        mode
      ),
    [effectiveLines, payload.cras, payload.activeSnapshot, mode]
  );

  const handleSelectSnapshot = async (snapshotId: string) => {
    setLoadingSnap(true);
    try {
      const fresh = await getSteelVolumeAssessment({ data: { snapshotId } });
      setPayload(fresh);
    } catch (err: unknown) {
      toast.error("Failed to load snapshot: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setLoadingSnap(false);
    }
  };

  const drillLines = useMemo(() => {
    if (!drillRegion) return [];
    return effectiveLines.filter(
      (l) => l.steelRegion === drillRegion && (mode === "all" || !l.isAwarded)
    );
  }, [drillRegion, effectiveLines, mode]);

  const filteredLines = useMemo(() => {
    const q = lineSearch.trim().toLowerCase();
    return effectiveLines.filter((l) => {
      if (lineRegionFilter !== "ALL" && l.steelRegion !== lineRegionFilter) return false;
      if (lineAwardFilter === "AWARDED" && !l.isAwarded) return false;
      if (lineAwardFilter === "NOT_AWARDED" && l.isAwarded) return false;
      if (q) {
        const hay = [
          l.projectKey,
          l.projectName,
          l.countryShort,
          l.towerModel,
          l.factory,
          l.steelRegion,
          l.orderedOrAwarded,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [effectiveLines, lineSearch, lineRegionFilter, lineAwardFilter]);

  const monthlyChartData = useMemo(
    () =>
      MONTHS_EXW.map((m, idx) => ({
        month: m,
        euShip: MONTHS_EU_SHIPMENT[idx],
        krShip: MONTHS_KR_SHIPMENT[idx],
        demandMt: computed.monthlyTotalsMt[idx],
        wtgs: Number(computed.monthlyTotalsWtgs[idx].toFixed(1)),
      })),
    [computed.monthlyTotalsMt, computed.monthlyTotalsWtgs]
  );

  const corridorChartData = useMemo(
    () =>
      computed.corridors.map((c) => ({
        name: c.corridorLabel.length > 22 ? `${c.corridorLabel.slice(0, 20)}…` : c.corridorLabel,
        fullName: `${c.corridorLabel} (${c.millsLabel})`,
        Demand: Math.round(c.demandMt),
        CRA: Math.round(c.craAvailableMt ?? 0),
      })),
    [computed.corridors]
  );

  const openAddCra = () => {
    setCraForm({
      craRegion: "CN",
      contractName: "",
      linkedSteelContractId: "",
      volumeForYearMt: "0",
      spotAllocationMt: "0",
      consumedBeforeMt: "0",
      consumedCurrentMonthMt: "0",
      lastShipmentDate: "",
      projectExwCoveredDate: "",
      notes: "",
    });
    setCraModalOpen(true);
  };

  const openEditCra = (c: EnrichedSteelVolumeCra) => {
    const safeRegion = CRA_REGIONS.includes(c.craRegion as CraRegionValue)
      ? (c.craRegion as CraRegionValue)
      : "CN";
    setCraForm({
      id: c.id,
      craRegion: safeRegion,
      contractName: c.contractName,
      linkedSteelContractId: c.linkedSteelContractId || "",
      volumeForYearMt: String(c.volumeForYearMt ?? 0),
      spotAllocationMt: String(c.spotAllocationMt ?? 0),
      consumedBeforeMt: String(c.consumedBeforeMt ?? 0),
      consumedCurrentMonthMt: String(c.consumedCurrentMonthMt ?? 0),
      lastShipmentDate: c.lastShipmentDate || "",
      projectExwCoveredDate: c.projectExwCoveredDate || "",
      notes: c.notes || "",
    });
    setCraModalOpen(true);
  };

  const handleSaveCra = async () => {
    if (!payload.activeSnapshot) return;
    if (craForm.contractName.trim().length < 2) {
      toast.warning("Please enter a contract name.");
      return;
    }
    setSavingCra(true);
    try {
      await upsertSteelVolumeCra({
        data: {
          id: craForm.id,
          snapshotId: payload.activeSnapshot.id,
          craRegion: craForm.craRegion,
          contractName: craForm.contractName.trim(),
          linkedSteelContractId: craForm.linkedSteelContractId || null,
          volumeForYearMt: Math.max(0, parseFloat(craForm.volumeForYearMt) || 0),
          spotAllocationMt: Math.max(0, parseFloat(craForm.spotAllocationMt) || 0),
          consumedBeforeMt: Math.max(0, parseFloat(craForm.consumedBeforeMt) || 0),
          consumedCurrentMonthMt: Math.max(0, parseFloat(craForm.consumedCurrentMonthMt) || 0),
          lastShipmentDate: craForm.lastShipmentDate.trim() || null,
          projectExwCoveredDate: craForm.projectExwCoveredDate.trim() || null,
          notes: craForm.notes.trim() || null,
        },
      });
      const fresh = await getSteelVolumeAssessment({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      setPayload(fresh);
      setCraModalOpen(false);
      toast.success(craForm.id ? "CRA updated." : "CRA added.");
    } catch (err: unknown) {
      toast.error("Failed to save CRA: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSavingCra(false);
    }
  };

  const handleSyncLedgerFromContracts = async () => {
    if (!payload.activeSnapshot) return;
    setSyncingLedgerFromContracts(true);
    try {
      const res = await syncSteelCraLedgerFromContracts({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      const fresh = await getSteelVolumeAssessment({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      setPayload(fresh);
      toast.success(
        `CRA Ledger aligned with ${res.syncedCount} Steel contract(s)${
          res.removedLegacyCount > 0 ? ` (${res.removedLegacyCount} legacy row(s) replaced)` : ""
        }.`,
      );
    } catch (err: unknown) {
      toast.error(
        "Failed to sync CRA Ledger from Steel Contracts: " +
          (err instanceof Error ? err.message : String(err)),
      );
    } finally {
      setSyncingLedgerFromContracts(false);
    }
  };

  const handleSyncCraConsumption = async () => {
    if (!payload.activeSnapshot) return;
    setSyncingCras(true);
    try {
      const res = await syncSteelCraConsumption({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      const fresh = await getSteelVolumeAssessment({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      setPayload(fresh);
      toast.success(
        res.updatedCount > 0
          ? `Synced automated consumption for ${res.updatedCount} linked CRA contract(s).`
          : "No linked contracts with assigned projects found yet. Link CRAs to active Steel contracts to automate tracking."
      );
    } catch (err: unknown) {
      toast.error("Failed to sync consumption: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setSyncingCras(false);
    }
  };

  const handleDeleteCra = async (cra: EnrichedSteelVolumeCra) => {
    if (!payload.activeSnapshot) return;
    if (!window.confirm(`Delete CRA "${cra.contractName}" from this snapshot?`)) return;
    try {
      await deleteSteelVolumeCra({ data: { id: cra.id } });
      const fresh = await getSteelVolumeAssessment({
        data: { snapshotId: payload.activeSnapshot.id },
      });
      setPayload(fresh);
      toast.success(`Removed "${cra.contractName}".`);
    } catch (err: unknown) {
      toast.error("Failed to delete CRA: " + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handlePickExcelFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: false });
      const msSheetName =
        wb.SheetNames.find((n) => n.trim().toUpperCase() === "MS") ||
        wb.SheetNames.find((n) => n.toLowerCase().includes("master")) ||
        wb.SheetNames[0];
      const ws = wb.Sheets[msSheetName];
      const range = XLSX.utils.decode_range(ws["!ref"] || "A1:A1");

      const readCell = (r1: number, c1: number): unknown => {
        const c = ws[XLSX.utils.encode_cell({ r: r1 - 1, c: c1 - 1 })];
        return c ? c.v : null;
      };

      // Locate header row containing "Project Name" and "Jan." / "Jan"
      let headerRow = 5;
      for (let r = 1; r <= Math.min(15, range.e.r + 1); r++) {
        let foundProj = false;
        for (let c = 1; c <= Math.min(20, range.e.c + 1); c++) {
          const v = String(readCell(r, c) || "").trim().toLowerCase();
          if (v === "project name" || v === "project_name") {
            foundProj = true;
            break;
          }
        }
        if (foundProj) {
          headerRow = r;
          break;
        }
      }

      const headers: Record<string, number> = {};
      const monthWtgCols: number[] = [];
      const monthMtCols: number[] = [];
      const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

      for (let c = 1; c <= range.e.c + 1; c++) {
        const raw = String(readCell(headerRow, c) || "").trim();
        const low = raw.toLowerCase().replace(/\.$/, "");
        if (!headers[low]) headers[low] = c;
        const mIdx = monthNames.findIndex((mn) => low === mn || low === `${mn}2`);
        if (mIdx >= 0) {
          if (monthWtgCols.length < 12) monthWtgCols.push(c);
          else if (monthMtCols.length < 12) monthMtCols.push(c);
        }
      }

      if (monthWtgCols.length < 12) {
        toast.error("Could not detect 12 monthly columns (Jan–Dec) in the selected workbook.");
        return;
      }

      const colKey = headers["project key"] || 1;
      const colCountry = headers["country short"] || headers["country"] || 2;
      const colProj = headers["project name"] || 3;
      const colWtgTot = headers["wtg total"] || 4;
      const colPlat = headers["platform"] || 5;
      const colTower = headers["tower"] || 6;
      const colOi = headers["order intake date"] || 7;
      const colItem = headers["item"] || 8;
      const colMile = headers["milestone"] || 9;
      const colFac = headers["factory"] || 10;
      const colWeight = headers["tower weight"] || 11;
      const colReg = headers["region"] || 12;
      const colAward = headers["ordered or awarded"] || 13;

      const detectedMsLabel = String(readCell(2, 1) || "").trim();
      if (detectedMsLabel && detectedMsLabel.toUpperCase().startsWith("MS")) {
        setImportVersion(detectedMsLabel);
      }

      const parsed: ImportSteelVolumeSnapshotInput["lines"] = [];
      for (let r = headerRow + 1; r <= range.e.r + 1; r++) {
        const proj = readCell(r, colProj);
        if (!proj) continue;
        const wtgsMonthly = monthWtgCols.map((c) => Number(readCell(r, c)) || 0);
        const mtMonthly =
          monthMtCols.length === 12
            ? monthMtCols.map((c) => Number(readCell(r, c)) || 0)
            : undefined;
        const sumW = wtgsMonthly.reduce((a, b) => a + b, 0);
        const sumM = mtMonthly ? mtMonthly.reduce((a, b) => a + b, 0) : 0;
        if (sumW === 0 && sumM === 0) continue;

        parsed.push({
          rowIndex: r,
          projectKey: String(readCell(r, colKey) || "").trim() || null,
          countryShort: String(readCell(r, colCountry) || "").trim() || null,
          projectName: String(proj).trim(),
          wtgTotal: Number(readCell(r, colWtgTot)) || sumW,
          platform: String(readCell(r, colPlat) || "").trim() || null,
          towerModel: String(readCell(r, colTower) || "").trim() || null,
          orderIntakeDate: fmtCellDate(readCell(r, colOi)),
          item: String(readCell(r, colItem) || "Steel Tower").trim(),
          milestone: String(readCell(r, colMile) || "Exworks").trim(),
          factory: String(readCell(r, colFac) || "").trim() || null,
          towerWeightMt: Number(readCell(r, colWeight)) || 0,
          msRegion: String(readCell(r, colReg) || "").trim() || null,
          orderedOrAwarded: String(readCell(r, colAward) ?? "0").trim(),
          wtgsMonthly,
          mtMonthly,
        });
      }

      if (parsed.length === 0) {
        toast.warning("No active monthly rows found in the selected Excel sheet.");
        return;
      }

      setImportFileName(file.name);
      setParsedImportLines(parsed);
      setImportModalOpen(true);
    } catch (err: unknown) {
      toast.error("Failed to read Excel file: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleConfirmImport = async () => {
    if (parsedImportLines.length === 0) return;
    setImporting(true);
    try {
      const res = await importSteelVolumeSnapshot({
        data: {
          planYear: parseInt(importYear, 10) || 2027,
          msVersion: importVersion.trim() || "MS New",
          sourceFile: importFileName || "Master_Schedule.xlsx",
          uploadedBy: currentUser?.name || "VEGA Steel User",
          copyCrasFromSnapshotId: payload.activeSnapshot?.id,
          lines: parsedImportLines,
        },
      });
      const fresh = await getSteelVolumeAssessment({ data: { snapshotId: res.snapshotId } });
      setPayload(fresh);
      setImportModalOpen(false);
      setParsedImportLines([]);
      toast.success(
        `Imported ${res.importedLines} Master Schedule lines (${fmtMt(res.totalMt)} MT) into snapshot ${res.snapshotId}.`
      );
    } catch (err: unknown) {
      toast.error("Import failed: " + (err instanceof Error ? err.message : String(err)));
    } finally {
      setImporting(false);
    }
  };

  const handleExportExcel = () => {
    const snapLabel = payload.activeSnapshot?.msVersion || "MS";
    const planYear = payload.activeSnapshot?.planYear || 2027;
    const prevLabel = payload.activeSnapshot?.previousMsVersion || "Prev MS";
    const wb = XLSX.utils.book_new();

    // Sheet 1: Regional Monthly Matrix
    const unitLabel = unit === "mt" ? "MT" : "WTG";
    const regionalRows: Array<Array<string | number>> = [
      [
        "Tower EXW Region",
        ...MONTHS_EXW.map((m) => `${m} (${unitLabel})`),
        `${snapLabel} (${unitLabel})`,
        unit === "mt"
          ? mode === "all"
            ? `${prevLabel} (MT)`
            : "FY Total (MT)"
          : mode === "all"
            ? "Awarded (WTG)"
            : "FY Total (WTG)",
        unit === "mt"
          ? mode === "all"
            ? "Change (%)"
            : "Open (%)"
          : mode === "all"
            ? "Open (WTG)"
            : "Open (%)",
      ],
      ["Steel EU Shipment (-2m)", ...MONTHS_EU_SHIPMENT, "", "", ""],
      ["Steel KR Shipment (-4m)", ...MONTHS_KR_SHIPMENT, "", "", ""],
      ...computed.regions.map((r) => {
        const openPctMt = r.fyTotalMt > 0 ? r.totalMt / r.fyTotalMt : 0;
        const openPctWtg = r.fyTotalWtgs > 0 ? r.totalWtgs / r.fyTotalWtgs : 0;
        return [
          r.region,
          ...(unit === "mt" ? r.monthlyMt : r.monthlyWtgs),
          unit === "mt" ? r.totalMt : r.totalWtgs,
          unit === "mt"
            ? mode === "all"
              ? (r.previousTotalMt ?? "")
              : r.fyTotalMt
            : mode === "all"
              ? r.awardedWtgs
              : r.fyTotalWtgs,
          unit === "mt"
            ? mode === "all"
              ? r.changePct !== null
                ? Number((r.changePct * 100).toFixed(1))
                : ""
              : Number((openPctMt * 100).toFixed(1))
            : mode === "all"
              ? r.notAwardedWtgs
              : Number((openPctWtg * 100).toFixed(1)),
        ];
      }),
      [
        `TOTAL (${unitLabel})`,
        ...(unit === "mt" ? computed.monthlyTotalsMt : computed.monthlyTotalsWtgs),
        unit === "mt" ? computed.grandTotalMt : computed.grandTotalWtgs,
        unit === "mt"
          ? mode === "all"
            ? (computed.previousGrandTotalMt ?? "")
            : computed.fyGrandTotalMt
          : mode === "all"
            ? computed.awardedGrandTotalWtgs
            : computed.fyGrandTotalWtgs,
        unit === "mt"
          ? mode === "all"
            ? computed.grandChangePct !== null
              ? Number((computed.grandChangePct * 100).toFixed(1))
              : ""
            : Number((notAwardedSharePct * 100).toFixed(1))
          : mode === "all"
            ? computed.notAwardedGrandTotalWtgs
            : Number(
                (
                  (computed.fyGrandTotalWtgs > 0
                    ? computed.notAwardedGrandTotalWtgs / computed.fyGrandTotalWtgs
                    : 0) * 100
                ).toFixed(1)
              ),
      ],
    ];
    const wsRegional = XLSX.utils.aoa_to_sheet(regionalRows);
    XLSX.utils.book_append_sheet(wb, wsRegional, "Regional Monthly Matrix");

    // Sheet 2: Mill Corridors & CRA Balance
    const corridorRows: Array<Array<string | number>> = [
      [
        "Mill Corridor",
        "Mills / Regions",
        ...MONTHS_EXW.map((m) => `${m} (MT)`),
        "Demand (MT)",
        mode === "all" ? "CRA Volume (MT)" : "CRA Rest (MT)",
        "Open Gap (MT)",
        "CRA Coverage (%)",
        "Notes",
      ],
      ...computed.corridors.map((c) => [
        c.corridorLabel,
        c.millsLabel,
        ...c.monthlyMt.map((v) => Math.round(v)),
        Math.round(c.demandMt),
        c.craAvailableMt !== null ? Math.round(c.craAvailableMt) : "",
        c.openGapMt !== null ? Math.round(c.openGapMt) : "",
        c.craCoveragePct !== null ? Number((c.craCoveragePct * 100).toFixed(1)) : "",
        c.notes,
      ]),
      [
        "TOTAL CORRIDORS",
        "",
        ...MONTHS_EXW.map((_, idx) =>
          Math.round(computed.corridors.reduce((s, c) => s + (c.monthlyMt[idx] || 0), 0))
        ),
        Math.round(computed.corridorTotals.demandMt),
        Math.round(computed.corridorTotals.craAvailableMt),
        Math.round(computed.corridorTotals.openGapMt),
        computed.corridorTotals.craCoveragePct !== null
          ? Number((computed.corridorTotals.craCoveragePct * 100).toFixed(1))
          : "",
        "",
      ],
    ];
    const wsCorridors = XLSX.utils.aoa_to_sheet(corridorRows);
    XLSX.utils.book_append_sheet(wb, wsCorridors, "Mill Corridors & CRA");

    // Sheet 3: CRA Contracts Ledger
    const craRows: Array<Array<string | number>> = [
      [
        "CRA Region",
        "Contract Name",
        "Linked VEGA Contract",
        "Contract Volume (MT)",
        "Separate SPOT Alloc (MT)",
        "Consumed Before (MT)",
        "Current Month (MT)",
        "Total Consumed (MT)",
        "Auto-Tracked Awarded (MT)",
        "To Be Consumed / Rest (MT)",
        "Last Shipment Date",
        "Project EXW Covered",
        "Notes",
      ],
      ...payload.cras.map((c) => {
        const linked = payload.steelContracts.find((sc) => sc.id === c.linkedSteelContractId);
        return [
          c.craRegion,
          c.contractName,
          linked?.contractName || "",
          Math.round(c.volumeForYearMt),
          Math.round(c.spotAllocationMt || 0),
          Math.round(c.consumedBeforeMt),
          Math.round(c.consumedCurrentMonthMt),
          Math.round(c.totalConsumedMt),
          Math.round(c.autoTrackedContractMt || 0),
          Math.round(c.remainingMt),
          c.lastShipmentDate || "",
          c.projectExwCoveredDate || "",
          c.notes || "",
        ];
      }),
      [
        "TOTAL",
        "",
        "",
        Math.round(payload.cras.reduce((s, c) => s + (c.volumeForYearMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.spotAllocationMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.consumedBeforeMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.consumedCurrentMonthMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.totalConsumedMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.autoTrackedContractMt || 0), 0)),
        Math.round(payload.cras.reduce((s, c) => s + (c.remainingMt || 0), 0)),
        "",
        "",
        "",
      ],
    ];
    const wsCras = XLSX.utils.aoa_to_sheet(craRows);
    XLSX.utils.book_append_sheet(wb, wsCras, "CRA Contracts Ledger");

    XLSX.writeFile(wb, `VEGA_Steel_Volume_Assessment_${planYear}_${mode}.xlsx`);
    toast.success("Exported 3-sheet Steel Volume Assessment workbook (.xlsx).");
  };

  const notAwardedSharePct =
    computed.fyGrandTotalMt > 0 ? computed.notAwardedGrandTotalMt / computed.fyGrandTotalMt : 0;
  const notAwardedWtgSharePct =
    computed.fyGrandTotalWtgs > 0
      ? computed.notAwardedGrandTotalWtgs / computed.fyGrandTotalWtgs
      : 0;

  return (
    <PageShell
      title="Steel Volume Assessment"
      subtitle={`Master Schedule monthly steel demand vs. CRA contract coverage (${payload.activeSnapshot?.msVersion || "No snapshot"} · Plan Year ${payload.activeSnapshot?.planYear || 2027})`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xlsm,.xls,.xlsb"
            onChange={handlePickExcelFile}
            className="hidden"
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 text-xs gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            Import MS Excel
          </Button>
          <Button size="sm" variant="outline" onClick={handleExportExcel} className="h-9 text-xs gap-1.5">
            <Download className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* TOP FILTER / SCOPE BAR */}
        <Card className="p-3.5 border border-border/80 rounded-xl bg-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs">
              <FileSpreadsheet className="w-4 h-4 text-primary" />
              <span className="font-semibold text-muted-foreground">Snapshot:</span>
              <select
                value={payload.activeSnapshot?.id || ""}
                onChange={(e) => void handleSelectSnapshot(e.target.value)}
                disabled={loadingSnap || payload.snapshots.length === 0}
                className="h-8 rounded-md border border-input bg-background px-2.5 text-xs font-semibold"
              >
                {payload.snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.planYear} · {s.msVersion} ({fmtMt(s.totalMt)} MT)
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setMode("all")}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "all"
                    ? "bg-[#0D3A6B] text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Full Year (All)
              </button>
              <button
                type="button"
                onClick={() => setMode("not_awarded")}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  mode === "not_awarded"
                    ? "bg-[#0D3A6B] text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Not Awarded Only
              </button>
            </div>

            <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border/60">
              <button
                type="button"
                onClick={() => setUnit("mt")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  unit === "mt"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Metric Tons (MT)
              </button>
              <button
                type="button"
                onClick={() => setUnit("wtg")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  unit === "wtg"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Towers (WTG)
              </button>
            </div>

            <div
              className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg border border-border/60"
              title="MTF mode computes steel demand from MTF Drawings (plates only + 5% scrap, excluding flanges), falling back to MS Excel weight when a tower is not yet in MTF."
            >
              <button
                type="button"
                onClick={() => setWeightMode("mtf")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  weightMode === "mtf"
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                MTF Plates +5% Scrap
              </button>
              <button
                type="button"
                onClick={() => setWeightMode("ms_excel")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  weightMode === "ms_excel"
                    ? "bg-background text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                MS Excel Baseline
              </button>
            </div>
          </div>

          {payload.activeSnapshot?.sourceFile && (
            <span className="text-[11px] text-muted-foreground font-mono">
              Source: {payload.activeSnapshot.sourceFile} · {payload.lines.length} active MS lines
            </span>
          )}
        </Card>

        {/* MTF DATA COVERAGE BANNER */}
        {weightMode === "mtf" && payload.mtfCoverage.totalLines > 0 && (
          <Card className="px-4 py-2.5 border border-amber-500/35 bg-amber-500/5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>MTF Plate Weight (+5% scrap, excl. flanges):</strong>{" "}
                <strong>
                  {payload.mtfCoverage.mtfMatchedLines}/{payload.mtfCoverage.totalLines}
                </strong>{" "}
                MS lines ({fmtWtg(payload.mtfCoverage.mtfMatchedWtgs)}/{fmtWtg(payload.mtfCoverage.totalWtgs)} WTGs)
                calculated live from MTF Drawings.{" "}
                {payload.mtfCoverage.fallbackLines > 0 && (
                  <>
                    <strong>{payload.mtfCoverage.missingTowerModels.length} tower models</strong> (
                    {payload.mtfCoverage.fallbackLines} lines) are missing in MTF Catalog and temporarily use MS Excel
                    fallback weight.
                  </>
                )}
              </span>
            </div>
            {payload.mtfCoverage.missingTowerModels.length > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setMissingMtfModalOpen(true)}
                className="h-7 text-[11px] border-amber-500/40 hover:bg-amber-500/15"
              >
                View {payload.mtfCoverage.missingTowerModels.length} Missing MTF Towers
              </Button>
            )}
          </Card>
        )}

        {/* EXECUTIVE KPI RIBBON */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {mode === "all" ? "Total Steel Demand" : "Not Awarded Demand"}
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-foreground">
                {fmtMt(computed.grandTotalMt)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">MT</span>
            </div>
            <div className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
              {mode === "all" && computed.grandChangePct !== null ? (
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold ${
                    computed.grandChangePct > 0 ? "text-amber-600" : "text-emerald-600"
                  }`}
                >
                  {computed.grandChangePct > 0 ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  {fmtPct(computed.grandChangePct, true)} vs {payload.activeSnapshot?.previousMsVersion || "prev"}
                </span>
              ) : (
                <span>{fmtPct(notAwardedSharePct)} of FY total ({fmtMt(computed.fyGrandTotalMt)} MT)</span>
              )}
            </div>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Towers in Scope
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-foreground">
                {fmtWtg(computed.grandTotalWtgs)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">WTG</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Avg {computed.grandTotalWtgs > 0 ? Math.round(computed.grandTotalMt / computed.grandTotalWtgs) : 0} MT / tower
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Awarded vs Open (FY)
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400">
                {fmtPct(1 - notAwardedSharePct)}
              </span>
              <span className="text-xs text-muted-foreground">awarded</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground font-mono">
              {fmtMt(computed.awardedGrandTotalMt)} awarded · {fmtMt(computed.notAwardedGrandTotalMt)} open
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              {mode === "all" ? "Total CRA Volume" : "Remaining CRA Rest"}
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {fmtMt(computed.corridorTotals.craAvailableMt)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">MT</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Coverage:{" "}
              <strong className="text-foreground">
                {fmtPct(computed.corridorTotals.craCoveragePct)}
              </strong>{" "}
              across {payload.cras.length} CRAs
            </p>
          </Card>

          <Card className="p-4 border border-border/80 rounded-xl bg-card">
            <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
              Net Corridor Gap
            </p>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span
                className={`text-2xl font-bold font-mono ${
                  computed.corridorTotals.openGapMt > 0
                    ? "text-danger"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {computed.corridorTotals.openGapMt > 0 ? "+" : ""}
                {fmtMt(computed.corridorTotals.openGapMt)}
              </span>
              <span className="text-xs text-muted-foreground font-semibold">MT</span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {computed.corridorTotals.openGapMt > 0
                ? "Net deficit (SPOT / new CRA needed)"
                : "Net CRA buffer available"}
            </p>
          </Card>
        </div>

        {/* MAIN TABS */}
        <Tabs defaultValue="regional" className="w-full">
          <TabsList className="bg-muted/50 p-1 rounded-lg">
            <TabsTrigger value="regional" className="text-xs gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Regional Monthly Matrix (13)
            </TabsTrigger>
            <TabsTrigger value="corridors" className="text-xs gap-1.5">
              <Factory className="w-3.5 h-3.5" /> Mill Corridors &amp; CRA Balance (10)
            </TabsTrigger>
            <TabsTrigger value="cras" className="text-xs gap-1.5">
              <Ship className="w-3.5 h-3.5" /> CRA Contracts Ledger ({payload.cras.length})
            </TabsTrigger>
            <TabsTrigger value="lines" className="text-xs gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5" /> Master Schedule Lines ({payload.lines.length})
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: REGIONAL MONTHLY MATRIX */}
          <TabsContent value="regional" className="mt-4 space-y-5">
            <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
              <div className="px-4 py-3 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Regional Monthly Steel Demand — {mode === "all" ? "Full Year (All Projects)" : "Not Awarded Only"}
                  </h3>
                  <p className="text-[11.5px] text-muted-foreground">
                    Aligned by Tower EXW month with Steel EU Shipment (-2m) and KR Shipment (-4m) lead times. Click any region row to inspect the underlying MS projects.
                  </p>
                </div>
                <Badge variant="outline" className="text-[11px] font-mono">
                  {unit === "mt" ? "Metric Tons (MT)" : "Towers (WTG)"}
                </Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0D3A6B] text-white text-[10.5px] uppercase tracking-wider">
                      <th className="px-3 py-2 text-left sticky left-0 bg-[#0D3A6B] z-10 min-w-[155px]">
                        Tower EXW Region
                      </th>
                      {MONTHS_EXW.map((m) => (
                        <th key={m} className="px-2 py-2 text-right font-mono min-w-[66px]">
                          {m}
                        </th>
                      ))}
                      <th className="px-3 py-2 text-right font-mono min-w-[92px] bg-[#092B50]">
                        {payload.activeSnapshot?.msVersion || "Total"}
                      </th>
                      <th
                        className="px-3 py-2 text-right font-mono min-w-[96px] bg-[#092B50]"
                        title={
                          unit === "wtg" && mode === "all"
                            ? "MS10 baseline is stored in MT only; showing Awarded WTGs in Tower mode"
                            : undefined
                        }
                      >
                        {unit === "mt"
                          ? mode === "all"
                            ? payload.activeSnapshot?.previousMsVersion || "Prev MS"
                            : "FY Total"
                          : mode === "all"
                            ? "Awarded"
                            : "FY Total"}
                      </th>
                      <th className="px-3 py-2 text-right font-mono min-w-[82px] bg-[#092B50]">
                        {unit === "mt"
                          ? mode === "all"
                            ? "Change"
                            : "Open %"
                          : mode === "all"
                            ? "Open"
                            : "Open %"}
                      </th>
                    </tr>
                    <tr className="bg-blue-50/70 dark:bg-blue-950/30 text-[10px] text-blue-900 dark:text-blue-200 border-b border-border/60">
                      <th className="px-3 py-1 text-left font-semibold sticky left-0 bg-blue-50/90 dark:bg-blue-950/50">
                        Steel EU Shipment (-2m)
                      </th>
                      {MONTHS_EU_SHIPMENT.map((m, i) => (
                        <th key={`eu-${i}`} className="px-2 py-1 text-right font-mono font-medium">
                          {m}
                        </th>
                      ))}
                      <th colSpan={3} />
                    </tr>
                    <tr className="bg-amber-50/60 dark:bg-amber-950/25 text-[10px] text-amber-900 dark:text-amber-200 border-b border-border">
                      <th className="px-3 py-1 text-left font-semibold sticky left-0 bg-amber-50/90 dark:bg-amber-950/45">
                        Steel KR Shipment (-4m)
                      </th>
                      {MONTHS_KR_SHIPMENT.map((m, i) => (
                        <th key={`kr-${i}`} className="px-2 py-1 text-right font-mono font-medium">
                          {m}
                        </th>
                      ))}
                      <th colSpan={3} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {computed.regions.map((row) => {
                      const vals = unit === "mt" ? row.monthlyMt : row.monthlyWtgs;
                      const tot = unit === "mt" ? row.totalMt : row.totalWtgs;
                      const openPct =
                        unit === "mt"
                          ? row.fyTotalMt > 0
                            ? row.totalMt / row.fyTotalMt
                            : 0
                          : row.fyTotalWtgs > 0
                            ? row.totalWtgs / row.fyTotalWtgs
                            : 0;
                      return (
                        <tr
                          key={row.region}
                          onClick={() => setDrillRegion(row.region)}
                          className="hover:bg-muted/40 transition-colors cursor-pointer"
                          title="Click to view underlying Master Schedule projects"
                        >
                          <td className="px-3 py-2 font-semibold text-foreground sticky left-0 bg-card flex items-center justify-between gap-2">
                            <span>{row.region}</span>
                            <Eye className="w-3 h-3 text-muted-foreground opacity-60 shrink-0" />
                          </td>
                          {vals.map((v, idx) => (
                            <td
                              key={idx}
                              className={`px-2 py-2 text-right font-mono tabular-nums ${
                                v === 0 ? "text-muted-foreground/40" : "text-foreground"
                              }`}
                            >
                              {v === 0 ? "—" : unit === "mt" ? fmtMt(v) : fmtWtg(v)}
                            </td>
                          ))}
                          <td className="px-3 py-2 text-right font-mono font-bold text-primary bg-muted/20">
                            {unit === "mt" ? fmtMt(tot) : fmtWtg(tot)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-muted-foreground bg-muted/10">
                            {unit === "mt"
                              ? mode === "all"
                                ? fmtMt(row.previousTotalMt)
                                : fmtMt(row.fyTotalMt)
                              : mode === "all"
                                ? fmtWtg(row.awardedWtgs)
                                : fmtWtg(row.fyTotalWtgs)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold bg-muted/10">
                            {unit === "mt" ? (
                              mode === "all" ? (
                                <span
                                  className={
                                    row.changePct === null
                                      ? "text-muted-foreground"
                                      : row.changePct > 0.05
                                        ? "text-amber-600"
                                        : row.changePct < -0.05
                                          ? "text-emerald-600"
                                          : "text-muted-foreground"
                                  }
                                >
                                  {fmtPct(row.changePct, true)}
                                </span>
                              ) : (
                                <span className="text-foreground">{fmtPct(openPct)}</span>
                              )
                            ) : mode === "all" ? (
                              <span className="text-amber-700 dark:text-amber-400">
                                {fmtWtg(row.notAwardedWtgs)}
                              </span>
                            ) : (
                              <span className="text-foreground">{fmtPct(openPct)}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/60 font-bold border-t-2 border-border">
                      <td className="px-3 py-2.5 text-left uppercase tracking-wider sticky left-0 bg-muted/80">
                        TOTAL ({unit.toUpperCase()})
                      </td>
                      {(unit === "mt" ? computed.monthlyTotalsMt : computed.monthlyTotalsWtgs).map(
                        (v, idx) => (
                          <td key={idx} className="px-2 py-2.5 text-right font-mono tabular-nums">
                            {unit === "mt" ? fmtMt(v) : fmtWtg(v)}
                          </td>
                        )
                      )}
                      <td className="px-3 py-2.5 text-right font-mono text-primary bg-primary/10">
                        {unit === "mt" ? fmtMt(computed.grandTotalMt) : fmtWtg(computed.grandTotalWtgs)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                        {unit === "mt"
                          ? mode === "all"
                            ? fmtMt(computed.previousGrandTotalMt)
                            : fmtMt(computed.fyGrandTotalMt)
                          : mode === "all"
                            ? fmtWtg(computed.awardedGrandTotalWtgs)
                            : fmtWtg(computed.fyGrandTotalWtgs)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {unit === "mt"
                          ? mode === "all"
                            ? fmtPct(computed.grandChangePct, true)
                            : fmtPct(notAwardedSharePct)
                          : mode === "all"
                            ? fmtWtg(computed.notAwardedGrandTotalWtgs)
                            : fmtPct(notAwardedWtgSharePct)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>

            {/* MONTHLY DEMAND PROFILE CHART */}
            <Card className="p-4 border border-border/80 rounded-xl bg-card">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Monthly Steel Demand Profile ({payload.activeSnapshot?.planYear || 2027})
                  </h3>
                  <p className="text-[11.5px] text-muted-foreground">
                    Real aggregated monthly tonnage from PostgreSQL Master Schedule snapshot ({payload.activeSnapshot?.msVersion})
                  </p>
                </div>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={monthlyChartData} margin={{ top: 10, right: 16, left: 4, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(val: unknown) => [`${fmtMt(Number(val))} MT`, "Steel Demand"]}
                      labelFormatter={(lbl, items) => {
                        const row = items?.[0]?.payload as { euShip?: string; krShip?: string } | undefined;
                        return `Tower EXW: ${lbl} · EU Ship: ${row?.euShip || "—"} · KR Ship: ${row?.krShip || "—"}`;
                      }}
                    />
                    <Bar
                      dataKey="demandMt"
                      name="Steel Demand (MT)"
                      fill="#0D3A6B"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </TabsContent>

          {/* TAB 2: MILL CORRIDORS & CRA BALANCE */}
          <TabsContent value="corridors" className="mt-4 space-y-5">
            <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
              <div className="px-4 py-3 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Steel Mill Corridor Allocation vs. CRA Balance ({mode === "all" ? "Full Year" : "Not Awarded vs. CRA Rest"})
                  </h3>
                  <p className="text-[11.5px] text-muted-foreground">
                    Applies Nordex regional mill split rules (CN/KR/Erdemir YEKA 70%/Arcelor/ILG/Huta/Nucor). Positive Open Gap = additional volume needed (SPOT / new CRA).
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0D3A6B] text-white text-[10.5px] uppercase tracking-wider">
                      <th className="px-3 py-2 text-left min-w-[200px]">Tower Manuf. Corridor</th>
                      <th className="px-3 py-2 text-left min-w-[180px]">Assigned Steel Mills</th>
                      <th className="px-3 py-2 text-right font-mono">Demand (MT)</th>
                      <th className="px-3 py-2 text-right font-mono">
                        {mode === "all" ? "CRA Volume (MT)" : "CRA Rest (MT)"}
                      </th>
                      <th className="px-3 py-2 text-right font-mono">Open Gap (MT)</th>
                      <th className="px-3 py-2 text-right font-mono">CRA %</th>
                      <th className="px-3 py-2 text-left">Allocation Rule / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {computed.corridors.map((c) => {
                      const isDeficit = c.openGapMt !== null && c.openGapMt > 0;
                      const isSurplus = c.openGapMt !== null && c.openGapMt <= 0;
                      return (
                        <tr key={c.id} className="hover:bg-muted/30 transition-colors">
                          <td className="px-3 py-2.5 font-semibold text-foreground">
                            {c.corridorLabel}
                          </td>
                          <td className="px-3 py-2.5 text-muted-foreground">{c.millsLabel}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-foreground">
                            {fmtMt(c.demandMt)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-blue-700 dark:text-blue-400">
                            {c.craAvailableMt !== null ? fmtMt(c.craAvailableMt) : "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold">
                            {c.openGapMt === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : isDeficit ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-danger/10 text-danger">
                                <AlertTriangle className="w-3 h-3" />+{fmtMt(c.openGapMt)}
                              </span>
                            ) : isSurplus ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                {fmtMt(c.openGapMt)}
                              </span>
                            ) : (
                              "0"
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold">
                            {fmtPct(c.craCoveragePct)}
                          </td>
                          <td className="px-3 py-2.5 text-[11px] text-muted-foreground">
                            {c.notes}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-muted/60 font-bold border-t-2 border-border">
                      <td colSpan={2} className="px-3 py-2.5 uppercase tracking-wider">
                        TOTAL CORRIDORS
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {fmtMt(computed.corridorTotals.demandMt)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-blue-700 dark:text-blue-400">
                        {fmtMt(computed.corridorTotals.craAvailableMt)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono ${
                          computed.corridorTotals.openGapMt > 0 ? "text-danger" : "text-emerald-600"
                        }`}
                      >
                        {computed.corridorTotals.openGapMt > 0 ? "+" : ""}
                        {fmtMt(computed.corridorTotals.openGapMt)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {fmtPct(computed.corridorTotals.craCoveragePct)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>

            <Card className="p-4 border border-border/80 rounded-xl bg-card">
              <h3 className="text-sm font-bold text-foreground mb-3">
                Demand vs. CRA Coverage by Mill Corridor (MT)
              </h3>
              <div className="h-[290px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={corridorChartData} margin={{ top: 10, right: 16, left: 4, bottom: 32 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-18} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip
                      formatter={(val: unknown, name: string) => [`${fmtMt(Number(val))} MT`, name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Demand" fill="#0D3A6B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="CRA" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </TabsContent>

          {/* TAB 3: CRA CONTRACTS LEDGER */}
          <TabsContent value="cras" className="mt-4">
            <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
              <div className="px-4 py-3 border-b border-border/70 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Steel CRA Contracts &amp; Consumption Ledger ({payload.activeSnapshot?.planYear || 2027})
                  </h3>
                  <p className="text-[11.5px] text-muted-foreground">
                    Contract CRA capacity tracked separately from supplier SPOT allocations; link contracts to auto-sync awarded project consumption.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={syncingLedgerFromContracts}
                    onClick={() => void handleSyncLedgerFromContracts()}
                    className="h-8 text-xs gap-1.5"
                    title="Align CRA Contracts Ledger rows with all uploaded Steel Contracts (Total, Consumed, Remaining, SPOT)"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingLedgerFromContracts ? "animate-spin" : ""}`} />
                    {syncingLedgerFromContracts ? "Syncing Contracts..." : "Sync from Steel Contracts"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={syncingCras}
                    onClick={() => void handleSyncCraConsumption()}
                    className="h-8 text-xs gap-1.5"
                    title="Pull assigned awarded project tonnage (excluding SPOT allocations) for all linked Steel contracts"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingCras ? "animate-spin" : ""}`} />
                    {syncingCras ? "Syncing..." : "Sync from Awarded Projects"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={openAddCra}
                    className="h-8 text-xs gap-1.5 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add CRA Entry
                  </Button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                      <th className="px-3 py-2 text-left">CRA Region</th>
                      <th className="px-3 py-2 text-left">Contract</th>
                      <th className="px-3 py-2 text-right">Total Contract Vol (MT)</th>
                      <th className="px-3 py-2 text-right">Consumed Vol (MT)</th>
                      <th className="px-3 py-2 text-right">Remaining Vol (MT)</th>
                      <th className="px-3 py-2 text-right">SPOT Vol (MT)</th>
                      <th className="px-3 py-2 text-left">Valid Until / Last Ship.</th>
                      <th className="px-3 py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {payload.cras.map((c) => {
                      const linked = payload.steelContracts.find(
                        (sc) => sc.id === c.linkedSteelContractId
                      );
                      return (
                        <tr key={c.id} className="hover:bg-muted/25">
                          <td className="px-3 py-2">
                            <Badge variant="outline" className="text-[10px] font-bold">
                              {c.craRegion}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 font-semibold text-foreground">
                            <div>{c.contractName}</div>
                            {linked && (
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 font-normal">
                                <Link2 className="w-2.5 h-2.5" />
                                {linked.supplierName}
                                {c.autoTrackedContractMt > 0 && (
                                  <span className="ml-1 font-mono text-blue-700 dark:text-blue-400">
                                    (Auto: {fmtMt(c.autoTrackedContractMt)} MT)
                                  </span>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">
                            {fmtMt(c.volumeForYearMt)}
                          </td>
                          <td
                            className="px-3 py-2 text-right font-mono"
                            title={`Before: ${fmtMt(c.consumedBeforeMt)} MT + Current/Auto: ${fmtMt(c.consumedCurrentMonthMt)} MT`}
                          >
                            {fmtMt(c.totalConsumedMt)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-primary">
                            {fmtMt(c.remainingMt)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-amber-700 dark:text-amber-400">
                            {c.spotAllocationMt > 0 ? fmtMt(c.spotAllocationMt) : "—"}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                            {c.lastShipmentDate || "—"}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7"
                                onClick={() => openEditCra(c)}
                                title="Edit CRA"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                onClick={() => void handleDeleteCra(c)}
                                title="Delete CRA"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {payload.cras.length > 0 && (
                    <tfoot>
                      <tr className="bg-muted/50 border-t border-border font-bold text-foreground">
                        <td className="px-3 py-2.5" colSpan={2}>
                          TOTAL ({payload.cras.length} Contracts)
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {fmtMt(payload.cras.reduce((s, c) => s + (Number(c.volumeForYearMt) || 0), 0))}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {fmtMt(payload.cras.reduce((s, c) => s + (Number(c.totalConsumedMt) || 0), 0))}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-primary">
                          {fmtMt(payload.cras.reduce((s, c) => s + (Number(c.remainingMt) || 0), 0))}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-amber-700 dark:text-amber-400">
                          {fmtMt(payload.cras.reduce((s, c) => s + (Number(c.spotAllocationMt) || 0), 0))}
                        </td>
                        <td colSpan={2} />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Card>
          </TabsContent>

          {/* TAB 4: UNDERLYING MASTER SCHEDULE LINES */}
          <TabsContent value="lines" className="mt-4 space-y-3">
            <Card className="p-3 border border-border/80 rounded-xl bg-card flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  value={lineSearch}
                  onChange={(e) => setLineSearch(e.target.value)}
                  placeholder="Search project, key, tower model, factory..."
                  className="pl-9 h-9 text-xs bg-background"
                />
              </div>
              <select
                value={lineRegionFilter}
                onChange={(e) => setLineRegionFilter(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="ALL">All 13 Regions</option>
                {STEEL_VA_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={lineAwardFilter}
                onChange={(e) =>
                  setLineAwardFilter(e.target.value as "ALL" | "AWARDED" | "NOT_AWARDED")
                }
                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs"
              >
                <option value="ALL">All Statuses</option>
                <option value="AWARDED">Awarded / Ordered</option>
                <option value="NOT_AWARDED">Not Awarded (Open)</option>
              </select>
              <Badge variant="outline" className="text-xs font-mono">
                {filteredLines.length} lines ·{" "}
                {fmtMt(filteredLines.reduce((s, l) => s + l.totalMt, 0))} MT
              </Badge>
            </Card>

            <Card className="border border-border/80 rounded-xl overflow-hidden bg-card">
              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-muted/95 backdrop-blur z-10 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                    <tr>
                      <th className="px-3 py-2 text-left">Key</th>
                      <th className="px-3 py-2 text-left">Project</th>
                      <th className="px-2 py-2 text-center">Ctry</th>
                      <th className="px-3 py-2 text-left">Tower</th>
                      <th className="px-3 py-2 text-left">Factory</th>
                      <th className="px-3 py-2 text-left">Steel Region</th>
                      <th className="px-2 py-2 text-center">Awarded</th>
                      <th className="px-2 py-2 text-center">Weight Source</th>
                      <th className="px-2 py-2 text-right">Weight (MT)</th>
                      <th className="px-2 py-2 text-right">WTGs</th>
                      <th className="px-3 py-2 text-right">Total (MT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {filteredLines.map((l) => (
                      <tr key={l.id} className="hover:bg-muted/25">
                        <td className="px-3 py-1.5 font-mono text-[11px] text-muted-foreground">
                          {l.projectKey || "—"}
                        </td>
                        <td className="px-3 py-1.5 font-medium text-foreground max-w-[240px] truncate" title={l.projectName}>
                          {l.projectName}
                        </td>
                        <td className="px-2 py-1.5 text-center font-mono">{l.countryShort || "—"}</td>
                        <td className="px-3 py-1.5 font-mono text-[11px]">{l.towerModel || "—"}</td>
                        <td className="px-3 py-1.5 text-[11px]">{l.factory || "—"}</td>
                        <td className="px-3 py-1.5">
                          <Badge variant="outline" className="text-[10px]">
                            {l.steelRegion}
                          </Badge>
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {l.isAwarded ? (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]" variant="outline">
                              {l.orderedOrAwarded}
                            </Badge>
                          ) : (
                            <Badge className="bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30 text-[10px]" variant="outline">
                              Not Awarded
                            </Badge>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          {weightMode === "mtf" && l.weightSource === "mtf" ? (
                            <Badge
                              variant="outline"
                              className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]"
                              title={`MTF ${l.mtfTowerCode}: ${l.mtfPlatesNetMt?.toFixed(2)} MT net plates × 1.05 (+5% scrap, excl. flanges)`}
                            >
                              MTF +5%
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]"
                              title={
                                weightMode === "ms_excel"
                                  ? "Viewing MS Excel baseline weight"
                                  : "Tower model not yet in MTF Catalog — using MS Excel weight as fallback"
                              }
                            >
                              {weightMode === "ms_excel" ? "MS Excel" : "MS Fallback"}
                            </Badge>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-right font-mono">{l.towerWeightMt.toFixed(1)}</td>
                        <td className="px-2 py-1.5 text-right font-mono">{fmtWtg(l.totalWtgs)}</td>
                        <td className="px-3 py-1.5 text-right font-mono font-bold text-primary">
                          {fmtMt(l.totalMt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* DRILL-DOWN MODAL FOR REGION PROJECTS */}
      <Dialog open={drillRegion !== null} onOpenChange={(o) => !o && setDrillRegion(null)}>
        <DialogContent className="max-w-5xl max-h-[85vh] overflow-y-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              Region Drill-Down: {drillRegion} ({mode === "all" ? "Full Year" : "Not Awarded Only"})
            </DialogTitle>
            <DialogDescription className="text-xs">
              {drillLines.length} Master Schedule lines ·{" "}
              {fmtWtg(drillLines.reduce((s, l) => s + l.totalWtgs, 0))} WTGs ·{" "}
              {fmtMt(drillLines.reduce((s, l) => s + l.totalMt, 0))} MT
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-2 text-left">Project</th>
                  <th className="px-2 py-2 text-center">Ctry</th>
                  <th className="px-2 py-2 text-left">Tower</th>
                  <th className="px-2 py-2 text-left">Factory</th>
                  <th className="px-2 py-2 text-center">Awarded</th>
                  <th className="px-2 py-2 text-center">Source</th>
                  <th className="px-2 py-2 text-right">Wt (MT)</th>
                  <th className="px-2 py-2 text-right">WTGs</th>
                  <th className="px-2.5 py-2 text-right">Total (MT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {drillLines.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="px-2.5 py-1.5 font-medium">{l.projectName}</td>
                    <td className="px-2 py-1.5 text-center font-mono">{l.countryShort || "—"}</td>
                    <td className="px-2 py-1.5 font-mono">{l.towerModel || "—"}</td>
                    <td className="px-2 py-1.5">{l.factory || "—"}</td>
                    <td className="px-2 py-1.5 text-center font-mono text-[11px]">
                      {l.isAwarded ? l.orderedOrAwarded : "Not Awarded"}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      {weightMode === "mtf" && l.weightSource === "mtf" ? (
                        <Badge
                          variant="outline"
                          className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]"
                        >
                          MTF +5%
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]"
                        >
                          {weightMode === "ms_excel" ? "MS Excel" : "MS Fallback"}
                        </Badge>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono">{l.towerWeightMt.toFixed(1)}</td>
                    <td className="px-2 py-1.5 text-right font-mono">{fmtWtg(l.totalWtgs)}</td>
                    <td className="px-2.5 py-1.5 text-right font-mono font-bold text-primary">
                      {fmtMt(l.totalMt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* MISSING MTF TOWERS MODAL */}
      <Dialog open={missingMtfModalOpen} onOpenChange={setMissingMtfModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Tower Models Missing in MTF Catalog ({payload.mtfCoverage.missingTowerModels.length})
            </DialogTitle>
            <DialogDescription className="text-xs">
              These tower models appear in {payload.activeSnapshot?.msVersion || "the active Master Schedule"} but do
              not yet have MTF plate drawings loaded in VEGA&apos;s Tower Catalog. Until their MTF documents are
              uploaded, Volume Assessment falls back to the MS Excel weight so demand is not understated.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-muted/60 text-[10.5px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Tower Model</th>
                  <th className="px-3 py-2 text-right">MS Lines</th>
                  <th className="px-3 py-2 text-right">Total WTGs</th>
                  <th className="px-3 py-2 text-right">MS Fallback (MT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {payload.mtfCoverage.missingTowerModels.map((m) => (
                  <tr key={m.towerModel} className="hover:bg-muted/20">
                    <td className="px-3 py-1.5 font-mono font-semibold">{m.towerModel}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{m.lineCount}</td>
                    <td className="px-3 py-1.5 text-right font-mono">{fmtWtg(m.totalWtgs)}</td>
                    <td className="px-3 py-1.5 text-right font-mono text-amber-700 dark:text-amber-300">
                      {fmtMt(m.msFallbackMt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* ADD / EDIT CRA MODAL */}
      <Dialog open={craModalOpen} onOpenChange={setCraModalOpen}>
        <DialogContent className="max-w-lg bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">
              {craForm.id ? "Edit Steel CRA Contract" : "Add Steel CRA Contract"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Updates the live CRA balance for {payload.activeSnapshot?.msVersion || "this snapshot"}.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold block">CRA Region</label>
              <select
                value={craForm.craRegion}
                onChange={(e) =>
                  setCraForm((prev) => ({ ...prev, craRegion: e.target.value as CraRegionValue }))
                }
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {CRA_REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Contract Name *</label>
              <Input
                value={craForm.contractName}
                onChange={(e) => setCraForm((p) => ({ ...p, contractName: e.target.value }))}
                placeholder="e.g. POSCO_NX2027 EU"
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="font-semibold block">Link to VEGA Steel Contract (optional)</label>
              <select
                value={craForm.linkedSteelContractId}
                onChange={(e) =>
                  setCraForm((p) => ({ ...p, linkedSteelContractId: e.target.value }))
                }
                className="w-full h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="">— Not linked —</option>
                {payload.steelContracts.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.contractName} ({sc.supplierName} · {fmtMt(sc.targetVolumeT)} MT)
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Contract CRA Volume (MT)</label>
              <Input
                type="number"
                min={0}
                value={craForm.volumeForYearMt}
                onChange={(e) => setCraForm((p) => ({ ...p, volumeForYearMt: e.target.value }))}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Separate SPOT Allocation (MT)</label>
              <Input
                type="number"
                min={0}
                value={craForm.spotAllocationMt}
                onChange={(e) => setCraForm((p) => ({ ...p, spotAllocationMt: e.target.value }))}
                className="h-8 text-xs font-mono"
                title="Tracked separately so SPOT volumes do not affect CRA contract consumption"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Consumed Before (MT)</label>
              <Input
                type="number"
                min={0}
                value={craForm.consumedBeforeMt}
                onChange={(e) => setCraForm((p) => ({ ...p, consumedBeforeMt: e.target.value }))}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Current Month Consumed (MT)</label>
              <Input
                type="number"
                min={0}
                value={craForm.consumedCurrentMonthMt}
                onChange={(e) =>
                  setCraForm((p) => ({ ...p, consumedCurrentMonthMt: e.target.value }))
                }
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Last Shipment Date</label>
              <Input
                value={craForm.lastShipmentDate}
                onChange={(e) => setCraForm((p) => ({ ...p, lastShipmentDate: e.target.value }))}
                placeholder="YYYY-MM-DD"
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Project EXW Covered</label>
              <Input
                value={craForm.projectExwCoveredDate}
                onChange={(e) =>
                  setCraForm((p) => ({ ...p, projectExwCoveredDate: e.target.value }))
                }
                placeholder="YYYY-MM-DD"
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">Notes</label>
              <Input
                value={craForm.notes}
                onChange={(e) => setCraForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Optional note"
                className="h-8 text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCraModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={savingCra}
              onClick={() => void handleSaveCra()}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
            >
              {savingCra ? "Saving..." : "Save CRA"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* IMPORT NEW MS SNAPSHOT MODAL */}
      <Dialog open={importModalOpen} onOpenChange={setImportModalOpen}>
        <DialogContent className="max-w-md bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Import Master Schedule Snapshot</DialogTitle>
            <DialogDescription className="text-xs">
              Parsed <strong>{parsedImportLines.length}</strong> active lines from{" "}
              <span className="font-mono">{importFileName}</span>. Missing tower weights are auto-resolved from VEGA Tower Catalog.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-semibold block">Plan Year</label>
              <Input
                type="number"
                value={importYear}
                onChange={(e) => setImportYear(e.target.value)}
                className="h-8 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold block">MS Version Label</label>
              <Input
                value={importVersion}
                onChange={(e) => setImportVersion(e.target.value)}
                placeholder="e.g. MS 12"
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setImportModalOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={importing}
              onClick={() => void handleConfirmImport()}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
            >
              {importing ? "Importing..." : "Save Snapshot to PostgreSQL"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
