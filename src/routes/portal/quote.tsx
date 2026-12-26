import { createFileRoute } from "@tanstack/react-router";
import {
  getRfqByToken,
  requestRfqValidityExtension,
  saveDraftByToken,
  submitQuoteByToken,
  type PortalContractMatrixEntry,
  type PortalInternalsPricelistMatch,
  type PortalPlanningSchedule,
  type PortalSavedModelQuote,
  type PortalTowerModelSpec,
  type SubmitQuoteReceiptResult,
} from "@/functions/conversion-rfqs";
import {
  evaluateInternalsLogisticsEditability,
  findUnjustifiedInternalsDeviations,
  formatCleanInternalsSupplierName,
} from "@/lib/conversion-internals-view";
import {
  computeQuoteValidUntil,
  formatIsoDateDmy,
  MAX_QUOTE_VALIDITY_DAYS,
  MIN_QUOTE_VALIDITY_DAYS,
  parseQuoteValidityDays,
} from "@/lib/quote-validity";
import {
  computePaintingSystemPricing,
  isC4C5PaintingSystem,
  isPaintingSystemAdditionalCostLocked,
  normalizeTcoPaintingSystem,
} from "@/lib/tco-painting-system";
import {
  formatDeviationScopeLabel,
  isPortalInternalsComponentEditable,
  isPortalSectionEditable,
  type CostDeviationRecord,
} from "@/lib/cost-deviations";
import {
  MAX_ADDITIONAL_COST_LINES,
  normalizeAdditionalCostCategory,
  sanitizeAdditionalCosts,
  summarizeAdditionalCosts,
  type AdditionalCostCategory,
  type AdditionalCostItem,
} from "@/lib/additional-costs";
import {
  antiDumpingPercentToFraction,
  buildPortalSteelMatrixDefaults,
  computeDefaultGrossSteel,
  normalizeAntiDumpingToPercent,
  sanitizeRfqGrossSteel,
  type SavedSteelAllocationLike,
} from "@/lib/rfq-steel-tonnage";
import { useState, useEffect, useMemo, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PlanningTimelineChart } from "@/components/portal/planning-timeline-chart";
import {
  validateScheduleProposal,
  type SupplierScheduleProposal,
} from "@/lib/schedule-proposal";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { BASE_CONVERSION_ITEMS, CONVERSION_CATEGORIES } from "@/lib/constants";

const CONVERSION_CURRENCIES = ["EUR", "USD", "CNY", "RMB", "GBP", "BRL", "INR", "TRY"] as const;
const CONVERSION_CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  CNY: "¥",
  RMB: "¥",
  GBP: "£",
  BRL: "R$",
  INR: "₹",
  TRY: "₺",
};
const DEFAULT_CONVERSION_FX: Record<string, number> = {
  EUR: 1.0,
  USD: 1.08,
  CNY: 7.62,
  RMB: 7.62,
  GBP: 0.86,
  BRL: 6.25,
  INR: 91.5,
  TRY: 37.8,
};

function parseExcelNumber(raw: string): number | null {
  if (!raw) return null;
  let cleaned = raw.replace(/[€$¥£"'\u00A0]/g, "").trim();
  if (!cleaned) return null;

  if (cleaned === "-" || cleaned === "—" || cleaned.toLowerCase() === "n/a" || cleaned.toLowerCase() === "na") {
    return 0;
  }

  cleaned = cleaned.replace(/\s+/g, "");

  if (cleaned.startsWith("(") && cleaned.endsWith(")")) {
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
  return isNaN(num) ? null : Math.max(0, num);
}

function extractNumberFromRow(rowStr: string): number | null {
  const cells = rowStr.split("\t");
  for (let i = cells.length - 1; i >= 0; i--) {
    const val = parseExcelNumber(cells[i]);
    if (val !== null) return val;
  }
  return null;
}
import {
  Lock,
  Unlock,
  Send,
  CheckCircle2,
  Factory,
  Coins,
  Layers,
  ArrowRight,
  Truck,
  FileText,
  ShieldCheck,
  Compass,
  BadgeCheck,
  PaintBucket,
  AlertTriangle,
  Info,
  Wrench,
  Sparkles,
  ChevronDown,
  ChevronRight,
  CircleDot,
  DoorClosed,
  Boxes,
  Package,
  RotateCcw,
  Building2,
  Scale,
  Calendar,
  Plus,
  Trash2,
  Download,
  Mail,
  ExternalLink,
  Save,
  LogOut,
  Clock,
} from "lucide-react";

interface PortalQuoteData {
  rfq: any;
  tcoData?: any;
  bomItems: any[];
  conversionItems: any[];
  steelContractsDB?: any[];
  contractNameMap?: Record<string, string>;
  deletedContractKeys?: string[];
  manufacturerEmails?: string[];
  planningSchedule?: PortalPlanningSchedule | null;
  internalsPricelistResolved?: Record<string, PortalInternalsPricelistMatch>;
  towerModels?: PortalTowerModelSpec[];
  activeDeviation?: CostDeviationRecord | null;
  unlockedEditScopes?: string[] | null;
}

export type EditableNum = number | "";

export interface MatrixRowData {
  id: string;
  isSpot?: boolean;
  component: string;
  contract: string;
  baselinePrice: EditableNum;
  currency: string;
  surcharges: EditableNum;
  contractIncoterm: string;
  portOfEntry: string;
  exchangeRate: EditableNum;
  logisticCost: EditableNum;
  deliveryIncoterm: string;
  handlingFeePct: EditableNum;
  antiDumpingPct: EditableNum;
  tariffPct: EditableNum;
  quantity: EditableNum;
}

function toEditableNum(val: unknown): EditableNum {
  if (val === "" || val === null || val === undefined) return "";
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : "";
}

function toNullableNum(val: EditableNum): number | null {
  if (val === "" || val === null || val === undefined) return null;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : null;
}

function hydrateMatrixFromSaved(
  saved: unknown,
  fallbackRows: MatrixRowData[]
): MatrixRowData[] {
  if (!Array.isArray(saved) || saved.length === 0) return fallbackRows;
  const hasPortalRows = saved.some(
    (entry: unknown) =>
      typeof entry === "object" &&
      entry !== null &&
      ((entry as Record<string, unknown>).source === "portal_matrix" ||
        (entry as Record<string, unknown>).isSpot === true)
  );
  if (!hasPortalRows) return fallbackRows;

  return saved.map((raw, index): MatrixRowData => {
    const r = (raw ?? {}) as Record<string, unknown>;
    const isSpot = Boolean(r.isSpot) || String(r.contract ?? r.contractId ?? "").toUpperCase() === "SPOT";
    return {
      id: typeof r.id === "string" && r.id ? r.id : `saved-row-${index + 1}`,
      isSpot,
      component: typeof r.component === "string" ? r.component : (typeof r.supplierName === "string" ? r.supplierName : ""),
      contract: isSpot ? "SPOT" : String(r.contract ?? r.contractId ?? ""),
      baselinePrice: toEditableNum(r.baselinePrice),
      currency: typeof r.currency === "string" && r.currency ? r.currency : "EUR",
      surcharges: toEditableNum(r.surcharges),
      contractIncoterm: typeof r.contractIncoterm === "string" ? r.contractIncoterm : "",
      portOfEntry: typeof r.portOfEntry === "string" ? r.portOfEntry : "",
      exchangeRate: toEditableNum(r.exchangeRate),
      logisticCost: toEditableNum(r.logisticCost),
      deliveryIncoterm: typeof r.deliveryIncoterm === "string" ? r.deliveryIncoterm : (typeof r.incoterm === "string" ? r.incoterm : ""),
      handlingFeePct: toEditableNum(r.handlingFeePct),
      antiDumpingPct:
        r.antiDumpingPct !== undefined && r.antiDumpingPct !== null && String(r.antiDumpingPct).trim() !== ""
          ? toEditableNum(r.antiDumpingPct)
          : r.antiDumping !== undefined && r.antiDumping !== null && String(r.antiDumping).trim() !== ""
            ? normalizeAntiDumpingToPercent(null, r.antiDumping as number | string)
            : "",
      tariffPct: toEditableNum(r.tariffPct),
      quantity: toEditableNum(r.quantity ?? r.allocatedQty),
    };
  });
}

function serializeMatrixForDb(rows: MatrixRowData[]): PortalContractMatrixEntry[] {
  return rows.map((row) => ({
    id: row.id,
    source: "portal_matrix",
    isSpot: Boolean(row.isSpot),
    component: row.component,
    contract: row.isSpot ? "SPOT" : row.contract,
    supplierName: row.component,
    contractId: row.isSpot ? "SPOT" : row.contract,
    baselinePrice: toNullableNum(row.baselinePrice),
    currency: row.currency,
    surcharges: toNullableNum(row.surcharges),
    contractIncoterm: row.contractIncoterm,
    portOfEntry: row.portOfEntry,
    exchangeRate: toNullableNum(row.exchangeRate),
    logisticCost: toNullableNum(row.logisticCost),
    deliveryIncoterm: row.deliveryIncoterm,
    incoterm: row.deliveryIncoterm || row.contractIncoterm,
    handlingFeePct: toNullableNum(row.handlingFeePct),
    handlingFeeRate: row.handlingFeePct !== "" ? Number(row.handlingFeePct) / 100 : 0,
    antiDumpingPct: toNullableNum(row.antiDumpingPct),
    antiDumping: antiDumpingPercentToFraction(row.antiDumpingPct),
    tariffPct: toNullableNum(row.tariffPct),
    quantity: toNullableNum(row.quantity),
    allocatedQty: row.quantity !== "" ? Number(row.quantity) : 0,
  }));
}

export interface InternalSubComponent {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  comments: string;
}

export interface InternalsMatrixRowData {
  id: string;
  component: string;
  subSpecs?: Array<{ label: string; value: string }>;
  contract: string;
  baselinePrice: number;
  towerManufacturerPrice?: EditableNum;
  currency: string;
  contractIncoterm: string;
  exchangeRate: number;
  logisticCost: number;
  deliveryIncoterm: string;
  hasNordexLogisticsAgreement?: boolean;
  nordexLogisticsIncoterm?: string | null;
  nordexLogisticsCostEur?: number;
  handlingFeePct: number;
  antiDumpingPct: number;
  tariffPct: number;
  quantity: number;
  comments?: string;
  notRequired?: boolean;
  subComponents?: InternalSubComponent[];
}

function isTcsHybridModelName(modelName: string | null | undefined): boolean {
  const m = (modelName || "").toUpperCase();
  return /\bTCS\d/.test(m) || m.includes("HYBRID") || m.includes("CONCRETE");
}

function calculateInternalsRowTotal(row: InternalsMatrixRowData): {
  baseEur: number;
  nordexBaseEur: number;
  hasPriceDeviation: boolean;
  priceDeviationEur: number;
  dutiesEur: number;
  logisticEur: number;
  handlingEur: number;
  subComponentsTotalEur: number;
  totalEachEur: number;
  totalRowLandedEur: number;
} {
  if (row.notRequired) {
    return {
      baseEur: 0,
      nordexBaseEur: 0,
      hasPriceDeviation: false,
      priceDeviationEur: 0,
      dutiesEur: 0,
      logisticEur: 0,
      handlingEur: 0,
      subComponentsTotalEur: 0,
      totalEachEur: 0,
      totalRowLandedEur: 0,
    };
  }
  const fx = row.exchangeRate > 0 ? row.exchangeRate : 1.0;
  const nordexRaw = Number(row.baselinePrice) || 0;
  const nordexBaseEur = row.currency === "USD" ? nordexRaw / fx : nordexRaw;
  const rawTm = row.towerManufacturerPrice;
  const hasTmInput =
    rawTm !== undefined && rawTm !== null && String(rawTm).trim() !== "" && Number.isFinite(Number(rawTm));
  const effectiveRaw = hasTmInput ? Math.max(0, Number(rawTm)) : nordexRaw;
  const baseEur = row.currency === "USD" ? effectiveRaw / fx : effectiveRaw;
  const hasPriceDeviation = hasTmInput && Math.abs(baseEur - nordexBaseEur) >= 0.01;
  const priceDeviationEur = hasPriceDeviation ? Math.round((baseEur - nordexBaseEur) * 100) / 100 : 0;
  const dutiesEur = baseEur * (((Number(row.antiDumpingPct) || 0) + (Number(row.tariffPct) || 0)) / 100);
  const logisticEur = Number(row.logisticCost) || 0;
  const handlingEur = (baseEur + logisticEur) * ((Number(row.handlingFeePct) || 0) / 100);
  const subComponentsTotalEur = (row.subComponents || []).reduce(
    (sum, sc) => sum + (Number(sc.totalPrice) || (Number(sc.quantity) || 0) * (Number(sc.unitPrice) || 0)),
    0
  );
  const totalEachEur = baseEur + dutiesEur + logisticEur + handlingEur + subComponentsTotalEur;
  const totalRowLandedEur = totalEachEur * (Number(row.quantity) || 0);

  return {
    baseEur,
    nordexBaseEur,
    hasPriceDeviation,
    priceDeviationEur,
    dutiesEur,
    logisticEur,
    handlingEur,
    subComponentsTotalEur,
    totalEachEur,
    totalRowLandedEur,
  };
}

function calculateMatrixRowTotal(row: MatrixRowData, zeroLogisticOnDap = false): {
  baseEur: number;
  dutiesEur: number;
  logisticEur: number;
  handlingEur: number;
  totalEachEur: number;
  totalRowLandedEur: number;
} {
  const parsedFx = Number(row.exchangeRate);
  const fx = parsedFx > 0 ? parsedFx : 1.0;
  const priceWithSurcharge = (Number(row.baselinePrice) || 0) + (Number(row.surcharges) || 0);
  const baseEur = row.currency === "USD" ? priceWithSurcharge / fx : priceWithSurcharge;
  const dutiesEur = baseEur * (((Number(row.antiDumpingPct) || 0) + (Number(row.tariffPct) || 0)) / 100);
  const isDap =
    zeroLogisticOnDap &&
    ((row.contractIncoterm || "").toUpperCase() === "DAP" || (row.deliveryIncoterm || "").toUpperCase() === "DAP");
  const logisticEur = isDap ? 0 : (Number(row.logisticCost) || 0);
  const handlingEur = (baseEur + logisticEur) * ((Number(row.handlingFeePct) || 0) / 100);
  const totalEachEur = baseEur * (1 + ((Number(row.antiDumpingPct) || 0) + (Number(row.tariffPct) || 0)) / 100) + logisticEur + handlingEur;
  const totalRowLandedEur = totalEachEur * (Number(row.quantity) || 0);

  return {
    baseEur,
    dutiesEur,
    logisticEur,
    handlingEur,
    totalEachEur,
    totalRowLandedEur,
  };
}

interface SurchargeBreakdownItem {
  label: string;
  amount: number;
  currency: string;
}

interface CommodityProcurementMatrixProps {
  title: string;
  unitLabel: string;
  logisticUnitLabel: string;
  targetQuantity?: number;
  totalTowers?: number;
  allowCpt?: boolean;
  editableExchangeRate?: boolean;
  zeroLogisticOnDap?: boolean;
  hideQuantityColumn?: boolean;
  surchargeBreakdownByContract?: Record<string, SurchargeBreakdownItem[]>;
  rows: MatrixRowData[];
  onUpdateRow: (id: string, field: keyof MatrixRowData, value: string | number) => void;
  onAddRow?: () => void;
  onDeleteRow?: (id: string) => void;
}

function CommodityProcurementMatrix({
  title,
  unitLabel,
  logisticUnitLabel,
  targetQuantity,
  totalTowers = 1,
  allowCpt = false,
  editableExchangeRate = false,
  zeroLogisticOnDap = false,
  hideQuantityColumn = false,
  surchargeBreakdownByContract,
  rows,
  onUpdateRow,
  onAddRow,
  onDeleteRow,
}: CommodityProcurementMatrixProps) {
  const [expandedSurchargeRows, setExpandedSurchargeRows] = useState<Record<string, boolean>>({});
  const toggleSurchargeRow = (id: string) => {
    setExpandedSurchargeRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const dynamicTotalColumnTitle = useMemo(() => {
    const incoterms = Array.from(
      new Set(
        rows
          .map((r) => (r.deliveryIncoterm || r.contractIncoterm || "").trim().toUpperCase())
          .filter(Boolean)
      )
    );
    if (incoterms.length === 1) return `Total ${incoterms[0]}`;
    if (incoterms.length > 1) return `Total (${incoterms.join(" / ")})`;
    return "Total DAP";
  }, [rows]);

  const totals = useMemo(() => {
    let totalQty = 0;
    let totalLanded = 0;
    const calculatedRows = rows.map((r) => {
      const calc = calculateMatrixRowTotal(r, zeroLogisticOnDap);
      totalQty += Number(r.quantity) || 0;
      totalLanded += calc.totalRowLandedEur;
      return { ...r, calc };
    });
    const weightedDap = totalQty > 0 ? totalLanded / totalQty : 0;
    return { calculatedRows, totalQty, totalLanded, weightedDap };
  }, [rows, zeroLogisticOnDap]);

  return (
    <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs space-y-4">
      {/* Title Header & Action */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1.5 h-3.5 bg-[#0D3A6B] rounded-full inline-block" />
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
            {title}
          </h4>
        </div>
        {onAddRow && (
          <div className="mb-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onAddRow}
              className="h-8 px-3 text-xs font-semibold text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10 border-[#0D3A6B]/40 shadow-2xs flex items-center gap-1.5 rounded-md"
            >
              <Plus className="w-3.5 h-3.5 text-[#0D3A6B] dark:text-blue-400" />
              Add SPOT Contract
            </Button>
          </div>
        )}
      </div>

      {/* Corporate Table with Nordex Blue Header & Excel Grid Lines enclosed in dedicated window frame */}
      <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
        <table className="w-full text-left text-xs border-collapse min-w-[1240px]">
          <thead className="bg-[#0D3A6B] text-white">
            {/* Column Headers */}
            <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
              {/* Nordex 7 columns */}
              <th className="py-3 px-3 text-center whitespace-nowrap !text-white border-r border-white/20">Component</th>
              <th className="py-3 px-2.5 whitespace-nowrap !text-white border-r border-white/20">Contract</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">Baseline Price</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">Surcharges</th>
              <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20">Incoterms</th>
              <th className="py-3 px-2.5 whitespace-nowrap !text-white border-r border-white/20">Port of Entry</th>
              <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r-2 border-white/40">Exchange Rate</th>

              {/* Manufacturer 6 columns */}
              <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">
                Logistic {logisticUnitLabel}
              </th>
              <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20">
                Incoterms
              </th>
              <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                Handling Fee %
              </th>
              <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                Anti Dumping %
              </th>
              <th
                className={`py-3 px-2 text-right whitespace-nowrap !text-white ${
                  hideQuantityColumn ? "border-r-2 border-white/40" : "border-r border-white/20"
                }`}
              >
                Tariff %
              </th>
              {!hideQuantityColumn && (
                <th className="py-3 px-2.5 text-center whitespace-nowrap !text-white border-r-2 border-white/40">
                  Quantity {unitLabel}
                </th>
              )}

              {/* Results 2 columns */}
              <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                Total Each
              </th>
              <th className="py-3 px-3 pr-4 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                {dynamicTotalColumnTitle}
              </th>
              {onDeleteRow && <th className="w-8 py-3 px-1 !text-white" />}
            </tr>
          </thead>
          <tbody>
            {totals.calculatedRows.length === 0 && (
              <tr>
                <td
                  colSpan={(hideQuantityColumn ? 14 : 15) + (onDeleteRow ? 1 : 0)}
                  className="py-6 px-4 text-center text-xs text-muted-foreground bg-slate-50/40 dark:bg-slate-900/30 border-b border-slate-300 dark:border-slate-700"
                >
                  No active Nordex contract assigned. Use <strong className="text-foreground">+ Add SPOT Contract</strong> above if applicable.
                </td>
              </tr>
            )}
            {totals.calculatedRows.map((row, idx) => {
              const isSpotRow = Boolean(row.isSpot);
              const handleNumericChange = (field: keyof MatrixRowData, rawVal: string) => {
                if (rawVal.trim() === "") {
                  onUpdateRow(row.id, field, "");
                  return;
                }
                const parsed = parseFloat(rawVal);
                onUpdateRow(row.id, field, Number.isFinite(parsed) ? Math.max(0, parsed) : "");
              };
              const basePriceNum = Number(row.baselinePrice) || 0;
              const surchargesNum = Number(row.surcharges) || 0;
              const fxNum = Number(row.exchangeRate) || 1;
              const isSurchargeExpanded = Boolean(expandedSurchargeRows[row.id]);
              const matchedSurcharges =
                surchargeBreakdownByContract?.[row.contract?.trim()] ||
                surchargeBreakdownByContract?.[row.contract?.trim().toLowerCase()] ||
                [];
              const breakdownItems: SurchargeBreakdownItem[] =
                matchedSurcharges.length > 0
                  ? matchedSurcharges
                  : surchargesNum > 0
                    ? [{ label: "Contract Surcharge (Alloy / Grade / Energy)", amount: surchargesNum, currency: row.currency || "EUR" }]
                    : [];
              const breakdownSum =
                breakdownItems.length > 0
                  ? breakdownItems.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
                  : surchargesNum;
              const curSym = row.currency === "USD" ? "$" : "€";
              return (
                <Fragment key={row.id}>
                  <tr className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors">
                    {/* 1. Component */}
                    <td
                      className={`py-2 px-2.5 text-center font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                      title={row.component || undefined}
                    >
                      {isSpotRow ? (
                        <Input
                          type="text"
                          placeholder=""
                          value={row.component}
                          onChange={(e) => onUpdateRow(row.id, "component", e.target.value)}
                          className="h-8 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] w-32 rounded shadow-2xs"
                        />
                      ) : (
                        row.component
                      )}
                    </td>

                    {/* 2. Contract */}
                    <td className="py-2.5 px-2.5 font-mono text-[11px] font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 text-center">
                      {isSpotRow ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          SPOT
                        </span>
                      ) : (
                        row.contract
                      )}
                    </td>

                    {/* 3. Baseline Price */}
                    <td
                      className={`py-2 px-2 text-right font-mono font-medium tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                    >
                      {isSpotRow ? (
                        <div className="flex items-center justify-end gap-1">
                          <select
                            value={row.currency}
                            onChange={(e) => onUpdateRow(row.id, "currency", e.target.value)}
                            className="h-8 text-[11px] font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-1 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] cursor-pointer"
                            title="Currency"
                          >
                            <option value="EUR">€</option>
                            <option value="USD">$</option>
                          </select>
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            value={row.baselinePrice}
                            onKeyDown={(e) => {
                              if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                            }}
                            onChange={(e) => handleNumericChange("baselinePrice", e.target.value)}
                            className="h-8 px-2 text-xs font-mono font-semibold text-right w-24 bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                          />
                        </div>
                      ) : row.currency === "USD" ? (
                        `$ ${basePriceNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      ) : (
                        `${basePriceNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
                      )}
                    </td>

                    {/* 4. Surcharges (Expandable breakdown on click) */}
                    <td
                      className={`py-2 px-2 text-right font-mono text-muted-foreground tabular-nums whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                    >
                      {isSpotRow ? (
                        <Input
                          type="number"
                          step="0.01"
                          min={0}
                          value={row.surcharges}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("surcharges", e.target.value)}
                          className="h-8 px-2 text-xs font-mono font-semibold text-right w-20 bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleSurchargeRow(row.id)}
                          className="inline-flex items-center justify-end gap-1 w-full text-right text-xs font-mono font-semibold text-[#0D3A6B] dark:text-blue-400 hover:underline cursor-pointer"
                          title="Click to expand surcharge breakdown"
                        >
                          {isSurchargeExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            {row.currency === "USD"
                              ? `$ ${surchargesNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                              : `${surchargesNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`}
                          </span>
                        </button>
                      )}
                    </td>

                    {/* 5. Incoterms (Contract Details — CPT enabled exclusively for Steel Mills) */}
                    <td
                      className={`py-2 px-2 text-center font-mono font-semibold text-muted-foreground text-[11px] whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${isSpotRow || allowCpt ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                    >
                      {isSpotRow || allowCpt ? (
                        <select
                          value={row.contractIncoterm}
                          onChange={(e) => onUpdateRow(row.id, "contractIncoterm", e.target.value)}
                          className="h-8 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-2 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] shadow-2xs cursor-pointer"
                        >
                          <option value=""></option>
                          <option value="CIF">CIF</option>
                          {allowCpt && <option value="CPT">CPT</option>}
                          <option value="FOB">FOB</option>
                          <option value="CFR">CFR</option>
                          <option value="FCA">FCA</option>
                          <option value="CIP">CIP</option>
                          <option value="DAP">DAP</option>
                          <option value="DDP">DDP</option>
                          <option value="EXW">EXW</option>
                        </select>
                      ) : (
                        row.contractIncoterm
                      )}
                    </td>

                    {/* 6. Port of Entry */}
                    <td
                      className={`py-2 px-2 text-foreground text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                      title={row.portOfEntry || undefined}
                    >
                      {isSpotRow ? (
                        <Input
                          type="text"
                          placeholder=""
                          value={row.portOfEntry}
                          onChange={(e) => onUpdateRow(row.id, "portOfEntry", e.target.value)}
                          className="h-8 px-2 text-xs bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] w-28 rounded shadow-2xs"
                        />
                      ) : (
                        row.portOfEntry
                      )}
                    </td>

                    {/* 7. Exchange Rate (Editable for SPOT, Steel Plates, and Flanges) */}
                    <td
                      className={`py-2 px-2 text-right font-mono text-muted-foreground tabular-nums whitespace-nowrap border-r-2 border-b border-slate-400 dark:border-slate-600 ${isSpotRow || editableExchangeRate ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                        }`}
                    >
                      {isSpotRow || editableExchangeRate ? (
                        <Input
                          type="number"
                          step="0.0001"
                          min={0}
                          value={row.exchangeRate}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("exchangeRate", e.target.value)}
                          className="h-8 px-2 text-xs md:text-xs font-mono font-semibold text-right w-20 bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                        />
                      ) : (
                        fxNum.toFixed(3)
                      )}
                    </td>

                    {/* 8. Logistic €/TN or €/Set (Editable unless DAP on Flanges) */}
                    {(() => {
                      const isDapLocked =
                        zeroLogisticOnDap &&
                        ((row.contractIncoterm || "").toUpperCase() === "DAP" ||
                          (row.deliveryIncoterm || "").toUpperCase() === "DAP");
                      return (
                        <td
                          className={`py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 ${isDapLocked ? "bg-slate-50/70 dark:bg-slate-900/50" : "bg-white dark:bg-slate-950"
                            }`}
                          title={isDapLocked ? "Incoterm DAP: Logistic cost is 0 €/Set" : undefined}
                        >
                          <div className="relative flex items-center justify-end">
                            <span className="absolute left-2 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">€</span>
                            <Input
                              type="number"
                              step="0.01"
                              min={0}
                              disabled={isDapLocked}
                              readOnly={isDapLocked}
                              value={isDapLocked ? 0 : (row.logisticCost !== undefined && row.logisticCost !== null ? row.logisticCost : "")}
                              onKeyDown={(e) => {
                                if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                              }}
                              onChange={(e) => {
                                if (isDapLocked) return;
                                handleNumericChange("logisticCost", e.target.value);
                              }}
                              className={`h-8 pl-5 pr-2 text-xs font-mono font-semibold text-right w-24 rounded shadow-2xs ${isDapLocked
                                  ? "bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-80"
                                  : "bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                                }`}
                            />
                          </div>
                        </td>
                      );
                    })()}

                    {/* 9. Incoterms (Editable Select — CPT strictly for Steel Mills) */}
                    <td className="py-2 px-2 text-center border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <select
                        value={row.deliveryIncoterm}
                        onChange={(e) => onUpdateRow(row.id, "deliveryIncoterm", e.target.value)}
                        className="h-8 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-2 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] shadow-2xs cursor-pointer"
                      >
                        {(isSpotRow || row.deliveryIncoterm === "") && <option value=""></option>}
                        <option value="DAP">DAP</option>
                        {allowCpt && <option value="CPT">CPT</option>}
                        <option value="CIP">CIP</option>
                        <option value="FCA">FCA</option>
                        <option value="CIF">CIF</option>
                        <option value="DDP">DDP</option>
                        <option value="EXW">EXW</option>
                      </select>
                    </td>

                    {/* 10. Handling Fee % (Editable) */}
                    <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <div className="relative flex items-center justify-end">
                        <Input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={row.handlingFeePct !== undefined && row.handlingFeePct !== null ? row.handlingFeePct : ""}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("handlingFeePct", e.target.value)}
                          className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                        />
                        <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                      </div>
                    </td>

                    {/* 11. Anti Dumping % (Editable) */}
                    <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                      <div className="relative flex items-center justify-end">
                        <Input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={row.antiDumpingPct !== undefined && row.antiDumpingPct !== null ? row.antiDumpingPct : ""}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("antiDumpingPct", e.target.value)}
                          className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                        />
                        <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                      </div>
                    </td>

                    {/* 12. Tariff % (Editable) */}
                    <td
                      className={`py-2 px-2 border-b bg-white dark:bg-slate-950 ${
                        hideQuantityColumn
                          ? "border-r-2 border-slate-400 dark:border-slate-600"
                          : "border-r border-slate-300 dark:border-slate-700"
                      }`}
                    >
                      <div className="relative flex items-center justify-end">
                        <Input
                          type="number"
                          step="0.1"
                          min={0}
                          max={100}
                          value={row.tariffPct !== undefined && row.tariffPct !== null ? row.tariffPct : ""}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("tariffPct", e.target.value)}
                          className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                        />
                        <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                      </div>
                    </td>

                    {/* 13. Quantity (Editable — shown for Steel Tn, hidden for fixed 1-set/1-unit sections) */}
                    {!hideQuantityColumn && (
                      <td className="py-2 px-2 text-center border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950">
                        <Input
                          type="number"
                          step={unitLabel === "Tn" ? "1" : "0.1"}
                          min={0}
                          value={row.quantity !== undefined && row.quantity !== null ? row.quantity : ""}
                          onKeyDown={(e) => {
                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                          }}
                          onChange={(e) => handleNumericChange("quantity", e.target.value)}
                          className="h-8 px-2 text-xs font-mono font-bold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-center w-20 mx-auto rounded shadow-2xs"
                        />
                      </td>
                    )}

                    {/* 14. Total Each */}
                    <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40">
                      € {row.calc.totalEachEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    {/* 15. Total DAP */}
                    <td className="py-2.5 px-3 pr-4 text-right font-mono font-bold tabular-nums text-primary whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20">
                      {idx === 0 ? (
                        <span className="bg-[#0D3A6B] text-white px-2.5 py-1 rounded text-xs font-bold inline-block shadow-2xs tracking-tight">
                          € {totals.weightedDap.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground font-normal">—</span>
                      )}
                    </td>

                    {/* Delete row action */}
                    {onDeleteRow && (
                      <td className="py-2.5 px-1 text-center border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40">
                        {(isSpotRow || rows.length > 1) && (
                          <button
                            type="button"
                            onClick={() => onDeleteRow(row.id)}
                            className="text-muted-foreground hover:text-destructive p-1 rounded transition-colors"
                            title={isSpotRow ? "Remove SPOT contract" : "Remove contract split"}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                  {isSurchargeExpanded && !isSpotRow && (
                    <tr className="bg-blue-50/35 dark:bg-slate-900/70">
                      <td
                        colSpan={(hideQuantityColumn ? 14 : 15) + (onDeleteRow ? 1 : 0)}
                        className="py-3 px-4 border-b border-slate-300 dark:border-slate-700"
                      >
                        <div className="max-w-xl rounded-lg border border-[#0D3A6B]/20 bg-card p-3 shadow-2xs space-y-2">
                          <div className="flex items-center justify-between border-b border-border/60 pb-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
                              Surcharges Breakdown — {row.contract || row.component}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleSurchargeRow(row.id)}
                              className="text-[10.5px] text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              Collapse
                            </button>
                          </div>
                          {breakdownItems.length === 0 ? (
                            <div className="text-xs text-muted-foreground py-1">
                              No individual surcharges applied to this contract (0.00 {curSym}).
                            </div>
                          ) : (
                            <div className="space-y-1">
                              {breakdownItems.map((item, sIdx) => {
                                const sym = item.currency === "USD" ? "$" : "€";
                                return (
                                  <div
                                    key={sIdx}
                                    className="flex items-center justify-between text-xs py-1 border-b border-border/40 last:border-b-0"
                                  >
                                    <span className="text-foreground/90 font-medium">{item.label}</span>
                                    <span className="font-mono font-semibold tabular-nums text-foreground">
                                      {sym === "$"
                                        ? `$ ${item.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                        : `${item.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`}
                                    </span>
                                  </div>
                                );
                              })}
                              <div className="flex items-center justify-between text-xs font-bold pt-1.5 mt-1 border-t border-border text-[#0D3A6B] dark:text-blue-400">
                                <span>Total Surcharges</span>
                                <span className="font-mono tabular-nums">
                                  {curSym === "$"
                                    ? `$ ${breakdownSum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                    : `${breakdownSum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold">
            <tr className="hover:bg-blue-50/10 dark:hover:bg-slate-900/40 transition-colors">
              {/* Column 1: Component */}
              <td className="py-2.5 px-3 text-center font-bold text-foreground uppercase tracking-wider text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60">
                TOTAL
              </td>

              {/* Columns 2-6: Contract Specifications */}
              <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
              <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
              <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
              <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />

              {/* Column 7: Exchange Rate (Section delimiter) */}
              <td className="py-2.5 px-2.5 border-r-2 border-b border-slate-400 dark:border-slate-600 bg-slate-50/60 dark:bg-slate-900/40" />

              {/* Columns 8-12: Logistics, Duties & Customs */}
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <td
                className={`py-2.5 px-2 border-b bg-white dark:bg-slate-950 ${
                  hideQuantityColumn
                    ? "border-r-2 border-slate-400 dark:border-slate-600"
                    : "border-r border-slate-300 dark:border-slate-700"
                }`}
              />

              {/* Column 13: Quantity Total (per 1 Tower — Steel Tn only) */}
              {!hideQuantityColumn && (
                <td className="py-2.5 px-2 text-center font-mono font-bold text-xs tabular-nums border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 text-foreground">
                  <div>{totals.totalQty.toLocaleString()} {unitLabel}</div>
                  <div className="text-[9.5px] font-normal text-muted-foreground">/ 1 tower</div>
                </td>
              )}

              {/* Column 14: Total / 1 Tower */}
              <td className="py-2.5 px-3 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-foreground whitespace-nowrap">
                <div>€ {totals.totalLanded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                <div className="text-[9.5px] font-normal text-muted-foreground">/ 1 tower</div>
              </td>

              {/* Column 15: Auto-Scaled Project Total */}
              <td className="py-2.5 px-3 pr-4 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20 text-[#0D3A6B] dark:text-blue-400 whitespace-nowrap">
                <div>€ {(totals.totalLanded * totalTowers).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                <div className="text-[9.5px] font-normal text-muted-foreground">× {totalTowers} WTG</div>
              </td>

              {/* Delete column spacer */}
              {onDeleteRow && (
                <td className="py-2.5 px-1 border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40" />
              )}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

export const Route = createFileRoute("/portal/quote")({
  validateSearch: (search: Record<string, unknown>) => {
    return { token: (search.token as string) || "" };
  },
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    try {
      if (!deps.token) throw new Error("No token provided");
      const res = (await getRfqByToken({ data: { token: deps.token } })) as PortalQuoteData;
      return { data: res, error: null };
    } catch (e: any) {
      return { data: null as PortalQuoteData | null, error: e.message as string };
    }
  },
  component: PortalQuotePage,
});

function PortalQuotePage() {
  const loaderData = Route.useLoaderData();
  const data = loaderData?.data as PortalQuoteData | null;
  const error = loaderData?.error as string | null;
  const search = Route.useSearch();
  const { lang, t } = useI18n();

  // Enforce official conversion processes
  const standardConversionItems = useMemo(() => {
    const rawItems = data?.conversionItems || [];
    const itemMap = new Map<string, any>();
    rawItems.forEach((it: any) => {
      itemMap.set((it.name || "").trim().toLowerCase(), it);
    });
    return BASE_CONVERSION_ITEMS.map((name, idx) => {
      const match = itemMap.get(name.trim().toLowerCase());
      return {
        id: match?.id || `ci-${idx}`,
        name,
        cost: match ? Number(match.cost) || 0 : 0,
        sortOrder: idx,
      };
    });
  }, [data?.conversionItems]);

  const [conversionCurrency, setConversionCurrency] = useState<string>(() => data?.rfq?.conversionCurrency || "EUR");
  const [conversionTargetCurrency, setConversionTargetCurrency] = useState<string>(() => data?.rfq?.conversionTargetCurrency || "EUR");
  const [conversionFxRate, setConversionFxRate] = useState<number>(() => {
    if (data?.rfq) {
      const cur = data.rfq.conversionCurrency || "EUR";
      const targetCur = data.rfq.conversionTargetCurrency || "EUR";
      if (cur === targetCur) return 1.0;
      return Number(data.rfq.conversionExchangeRate) || DEFAULT_CONVERSION_FX[cur] || 1.0;
    }
    return 1.0;
  });

  const [costs, setCosts] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    const rawItems = data?.conversionItems || [];
    const itemMap = new Map<string, any>();
    rawItems.forEach((it: any) => itemMap.set((it.name || "").trim().toLowerCase(), it));
    const initCur = data?.rfq?.conversionCurrency || "EUR";
    const initFx = Number(data?.rfq?.conversionExchangeRate) || DEFAULT_CONVERSION_FX[initCur] || 1.0;
    const effectiveFx = initCur === "EUR" ? 1.0 : (initFx > 0 ? initFx : 1.0);

    BASE_CONVERSION_ITEMS.forEach((name, idx) => {
      const match = itemMap.get(name.trim().toLowerCase());
      const id = match?.id || `ci-${idx}`;
      if (name.toUpperCase() === "OTHERS") {
        initial[id] = match && match.cost !== null && match.cost !== undefined ? Number(match.cost) : 0;
      } else {
        const rawCostEur = match ? Number(match.cost) || 0 : 0;
        initial[id] = initCur === "EUR" ? rawCostEur : Number((rawCostEur * effectiveFx).toFixed(2));
      }
    });
    return initial;
  });

  const [conversionComments, setConversionComments] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    const rawItems = data?.conversionItems || [];
    const itemMap = new Map<string, any>();
    rawItems.forEach((it: any) => itemMap.set((it.name || "").trim().toLowerCase(), it));

    BASE_CONVERSION_ITEMS.forEach((name, idx) => {
      const match = itemMap.get(name.trim().toLowerCase());
      const id = match?.id || `ci-${idx}`;
      initial[id] = match?.comments || "";
    });
    return initial;
  });

  const handleConversionCurrencyChange = (newCur: string) => {
    const oldCur = conversionCurrency;
    if (newCur === oldCur) return;

    setIsDirty(true);
    setConversionCurrency(newCur);
    if (newCur === conversionTargetCurrency) {
      setConversionFxRate(1.0);
    } else if (conversionFxRate === 1.0 || oldCur === conversionTargetCurrency) {
      setConversionFxRate(DEFAULT_CONVERSION_FX[newCur] || 1.0);
    }
  };

  const handleConversionTargetCurrencyChange = (newTargetCur: string) => {
    if (newTargetCur === conversionTargetCurrency) return;

    setIsDirty(true);
    setConversionTargetCurrency(newTargetCur);
    if (newTargetCur === conversionCurrency) {
      setConversionFxRate(1.0);
    }
  };

  const handlePasteOnConversionItem = (e: React.ClipboardEvent<HTMLInputElement>, startIdx: number) => {
    const pasteData = e.clipboardData.getData("text");
    if (!pasteData) return;

    const lines = pasteData.split(/\r\n|\r|\n/).map((l) => l.trim()).filter((l) => l.length > 0);
    if (lines.length === 0) return;

    if (lines.length > 1 || pasteData.includes("\t")) {
      e.preventDefault();
      const parsedValues: number[] = [];
      for (const line of lines) {
        const val = extractNumberFromRow(line);
        if (val !== null) {
          parsedValues.push(val);
        }
      }
      if (parsedValues.length === 0) return;

      setIsDirty(true);
      const lockedPaintingSubRow = isPaintingSystemAdditionalCostLocked(
        data?.tcoData?.paintingSystemNormalized ??
          normalizeTcoPaintingSystem({
            tcoFile: data?.tcoData?.tcoFile,
            towerBasicsCorrosion: data?.tcoData?.towerBasics?.corrosionProtection,
            towerBasicsComments: data?.tcoData?.towerBasics?.comments,
            specsPaintingSystem: data?.tcoData?.specs?.paintingSystem ?? data?.rfq?.paintingSystem ?? null,
            allowSpecsFallback: true,
          })
      );
      setCosts((prev) => {
        const next = { ...prev };
        for (let i = 0; i < parsedValues.length; i++) {
          const targetIdx = startIdx + i;
          if (targetIdx < standardConversionItems.length) {
            const targetItem = standardConversionItems[targetIdx];
            if (
              lockedPaintingSubRow &&
              String(targetItem.name || "").trim().toLowerCase() === "material - painting system"
            ) {
              next[targetItem.id] = 0;
              continue;
            }
            next[targetItem.id] = parsedValues[i];
          }
        }
        return next;
      });
    } else {
      const singleVal = parseExcelNumber(lines[0]);
      if (singleVal !== null) {
        e.preventDefault();
        const targetItem = standardConversionItems[startIdx];
        const lockedPaintingSubRow = isPaintingSystemAdditionalCostLocked(
          data?.tcoData?.paintingSystemNormalized ??
            normalizeTcoPaintingSystem({
              tcoFile: data?.tcoData?.tcoFile,
              towerBasicsCorrosion: data?.tcoData?.towerBasics?.corrosionProtection,
              towerBasicsComments: data?.tcoData?.towerBasics?.comments,
              specsPaintingSystem: data?.tcoData?.specs?.paintingSystem ?? data?.rfq?.paintingSystem ?? null,
              allowSpecsFallback: true,
            })
        );
        if (
          targetItem &&
          !(
            lockedPaintingSubRow &&
            String(targetItem.name || "").trim().toLowerCase() === "material - painting system"
          )
        ) {
          setIsDirty(true);
          setCosts((prev) => ({ ...prev, [targetItem.id]: singleVal }));
        }
      }
    }
  };
  const [grossSteel, setGrossSteel] = useState<number>(() => {
    if (data?.rfq) {
      return sanitizeRfqGrossSteel(data.rfq.steelTonnage, data.rfq.grossSteelTonnage);
    }
    return 0;
  });
  const [grossInput, setGrossInput] = useState<string>(() => {
    if (data?.rfq) {
      return String(sanitizeRfqGrossSteel(data.rfq.steelTonnage, data.rfq.grossSteelTonnage));
    }
    return "0";
  });
  const [scrapInput, setScrapInput] = useState<string>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = sanitizeRfqGrossSteel(net, data.rfq.grossSteelTonnage);
      if (net > 0 && initialGross >= net) {
        return (((initialGross - net) / net) * 100).toFixed(1);
      }
    }
    return "3.0";
  });
  const [flangeCurrency, setFlangeCurrency] = useState<string>(() => data?.rfq?.flangeCurrency || "EUR");
  const [flangeFxRate, setFlangeFxRate] = useState<number>(() => {
    if (data?.rfq) {
      const cur = data.rfq.flangeCurrency || "EUR";
      return Number(data.rfq.flangeExchangeRate) || (cur === "USD" ? 1.08 : cur === "RMB" ? 7.82 : 1.0);
    }
    return 1.0;
  });
  const [offeredIncoterm, setOfferedIncoterm] = useState<string>(() => data?.rfq?.offeredIncoterm || "EXW");
  const [hasDiscount, setHasDiscount] = useState<boolean>(() => Boolean(data?.rfq?.hasDiscount));
  const [discountTerms, setDiscountTerms] = useState<string>(() => data?.rfq?.discountTerms || "");
  const [steelTariff, setSteelTariff] = useState<string>(() => data?.rfq?.steelTariff || "0.0%");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submittedCopyEmail, setSubmittedCopyEmail] = useState<string>(
    () => data?.rfq?.submittedCopyEmail || ""
  );
  const [quoteValidityDaysInput, setQuoteValidityDaysInput] = useState<string>(() =>
    data?.rfq?.quoteValidityDays !== undefined && data?.rfq?.quoteValidityDays !== null
      ? String(data.rfq.quoteValidityDays)
      : ""
  );
  const [quoteValidityError, setQuoteValidityError] = useState<boolean>(false);
  const [additionalCosts, setAdditionalCosts] = useState<AdditionalCostItem[]>(() =>
    sanitizeAdditionalCosts(
      (data?.rfq?.additionalCosts as AdditionalCostItem[] | null | undefined) ?? [],
      { keepEmpty: true }
    )
  );

  const addAdditionalCostLine = (category: AdditionalCostCategory = "other") => {
    if (additionalCosts.length >= MAX_ADDITIONAL_COST_LINES) {
      toast.info(`Maximum ${MAX_ADDITIONAL_COST_LINES} additional cost lines allowed.`);
      return;
    }
    setIsDirty(true);
    setExpandedContracts((prev) => ({ ...prev, additional: true }));
    setAdditionalCosts((prev) => {
      if (prev.length >= MAX_ADDITIONAL_COST_LINES) return prev;
      return [
        ...prev,
        {
          id: `add-cost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          itemNumber: prev.length + 1,
          category,
          description: "",
          costPerTower: 0,
          notes: "",
        },
      ];
    });
  };

  const updateAdditionalCostLine = (
    id: string,
    field: "category" | "description" | "costPerTower" | "notes",
    value: string | number
  ) => {
    setIsDirty(true);
    setAdditionalCosts((prev) =>
      prev.map((row, idx) =>
        row.id === id
          ? {
              ...row,
              itemNumber: idx + 1,
              [field]:
                field === "costPerTower"
                  ? Math.max(0, Number(value) || 0)
                  : field === "category"
                    ? normalizeAdditionalCostCategory(String(value))
                    : String(value),
            }
          : { ...row, itemNumber: idx + 1 }
      )
    );
  };

  const deleteAdditionalCostLine = (id: string) => {
    setIsDirty(true);
    setAdditionalCosts((prev) =>
      prev
        .filter((row) => row.id !== id)
        .map((row, idx) => ({ ...row, itemNumber: idx + 1 }))
    );
  };
  const [supplierErpRef, setSupplierErpRef] = useState<string>(
    () => data?.rfq?.supplierErpRef || ""
  );
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isSavingDraft, setIsSavingDraft] = useState<boolean>(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState<boolean>(false);
  const [extensionDays, setExtensionDays] = useState<string>("7");
  const [extensionReason, setExtensionReason] = useState<string>("");
  const [isRequestingExtension, setIsRequestingExtension] = useState<boolean>(false);
  const [proposedSchedule, setProposedSchedule] = useState<SupplierScheduleProposal | null>(
    () => (data?.rfq?.proposedSchedule as SupplierScheduleProposal | null) ?? null,
  );
  const [extensionRequestedLocal, setExtensionRequestedLocal] = useState<boolean>(
    () => data?.rfq?.extensionRequestStatus === "pending"
  );
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    () => data?.rfq?.draftSavedAt || null
  );
  const [exitDialogOpen, setExitDialogOpen] = useState<boolean>(false);
  const [submitReceipt, setSubmitReceipt] = useState<SubmitQuoteReceiptResult | null>(null);

  const initialTotalWtg = Math.max(1, Number(data?.rfq?.qty) || 1);
  const initialSanitizedGrossTotal = sanitizeRfqGrossSteel(
    data?.rfq?.steelTonnage,
    data?.rfq?.grossSteelTonnage
  );
  const initialSteelPerTower =
    initialSanitizedGrossTotal > 0
      ? Math.round(initialSanitizedGrossTotal / initialTotalWtg)
      : 0;

  // Direct Procurement Matrix Rows — Single-Tower Entry (1 WTG) auto-scaled by totalWTG
  const [steelMatrix, setSteelMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(
      data?.rfq?.steelContracts,
      buildPortalSteelMatrixDefaults({
        perTowerGrossMt: initialSteelPerTower,
        rfqTotalQty: initialTotalWtg,
        steelContracts: (data?.rfq?.steelContracts as SavedSteelAllocationLike[] | null) ?? null,
        steelProvider: data?.rfq?.steelProvider,
        steelContract: data?.rfq?.steelContract,
        steelPortOfEntry: data?.rfq?.steelPortOfEntry,
        steelIncoterm: data?.rfq?.steelIncoterm,
        steelExchangeRate: data?.rfq?.steelExchangeRate,
        steelLogisticCost: data?.rfq?.steelLogisticCost,
        steelHandlingFeeRate: data?.rfq?.steelHandlingFeeRate,
        steelAntiDumping: data?.rfq?.steelAntiDumping,
        steelTariff: data?.rfq?.steelTariff,
      })
    )
  );

  const [flangesMatrix, setFlangesMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(data?.rfq?.flangesContracts, [
      {
        id: "flange-1",
        component: "Flanges Set",
        contract: data?.rfq?.flangesContract || "WuxiPaike_2027(EUR)",
        baselinePrice: 5000,
        currency: "EUR",
        surcharges: 0,
        contractIncoterm: "DAP",
        portOfEntry: "Workshop",
        exchangeRate: 1,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
      },
    ])
  );

  const [doorFramesMatrix, setDoorFramesMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(
      data?.rfq?.doorFramesContracts,
      data?.rfq?.doorFramesContract
        ? [
          {
            id: "door-1",
            component: "Door Frame",
            contract: data.rfq.doorFramesContract,
            baselinePrice: 3000,
            currency: "EUR",
            surcharges: 0,
            contractIncoterm: "DAP",
            portOfEntry: "Workshop",
            exchangeRate: 1,
            logisticCost: 0,
            deliveryIncoterm: "DAP",
            handlingFeePct: 3,
            antiDumpingPct: 0,
            tariffPct: 0,
            quantity: 1,
          },
        ]
        : []
    )
  );

  const buildDefaultInternalsRows = (
    resolvedMap?: Record<string, PortalInternalsPricelistMatch>,
    savedRows?: unknown,
    _modelName?: string | null
  ): InternalsMatrixRowData[] => {
    const pick = (key: string, fallbackContract: string, fallbackPrice: number, fallbackIncoterm: string) => {
      const m = resolvedMap?.[key];
      return {
        contract: m?.contractLabel || fallbackContract,
        baselinePrice: m ? m.baselinePrice : fallbackPrice,
        currency: m?.currency || "EUR",
        contractIncoterm: m?.incoterm || fallbackIncoterm,
        hasNordexLogisticsAgreement: Boolean(m?.hasNordexLogisticsAgreement),
        nordexLogisticsIncoterm: m?.nordexLogisticsIncoterm ?? null,
        nordexLogisticsCostEur: Number(m?.logisticsCostEur) || 0,
      };
    };

    const baseRows: InternalsMatrixRowData[] = [
      {
        id: "int-mech",
        component: "Interior mechanical internals",
        ...pick("int-mech", "Eiffage-NX2026", 3000, "FCA"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-small",
        component: "Small parts",
        ...pick("int-small", "Resolux", 0, "FCA"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-supply-cable",
        component: "Supply cable (LV)",
        ...pick("int-supply-cable", "Far East / Lynxeo / Prysmian", 0, "FCA"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-net-cable",
        component: "Network cable",
        ...pick("int-net-cable", "Lapp", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-lighting",
        component: "Tower Lighting",
        ...pick("int-lighting", "Weidmüller", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-clamps",
        component: "Powercable clamps (ID Technik)",
        ...pick("int-clamps", "ID Technik", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-lift",
        component: "Service lift",
        subSpecs: [
          { label: "signal & sound", value: "no" },
          { label: "emergency pull cord", value: "no" },
          { label: "call function control panel", value: "no" },
        ],
        ...pick("int-lift", "Hailo", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-ladder",
        component: "Ladder",
        subSpecs: [
          { label: "Fall arrest", value: "Avanti" },
          { label: "Resting platform", value: "Hailo" },
        ],
        ...pick("int-ladder", "3S", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-door",
        component: "Tower door",
        subSpecs: [
          { label: "Spec", value: "A1 - RC2, panic handle, single lock" },
        ],
        ...pick("int-door", "Standard NDX", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-aviation",
        component: "Tower Aviation Light (TAVL)",
        ...pick("int-aviation", "Quantec / Saprem", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-tarpaulins",
        component: "Tarpaulins",
        ...pick("int-tarpaulins", "Hans Aa / MPASIA", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-logistic-tarpaulins",
        component: "Logistic Tarpaulins",
        ...pick("int-tarpaulins", "Hans Aa / MPASIA", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
      {
        id: "int-fire",
        component: "Fire Detection System",
        ...pick("int-fire", "Lapp", 0, "DAP"),
        exchangeRate: 1.0,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 0,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1,
        comments: "",
      },
    ];

    const applyLogisticsPolicy = (row: InternalsMatrixRowData): InternalsMatrixRowData => {
      const rule = evaluateInternalsLogisticsEditability({
        contractIncoterm: row.contractIncoterm,
        hasNordexLogisticsAgreement: row.hasNordexLogisticsAgreement,
        nordexLogisticsIncoterm: row.nordexLogisticsIncoterm,
        nordexLogisticsCostEur: row.nordexLogisticsCostEur,
      });
      if (!rule.canTmEditLogistics && rule.lockedValueEur !== null) {
        return {
          ...row,
          logisticCost: rule.lockedValueEur,
        };
      }
      // Editable (EXW/FCA/FOB/CIF without DAP/DDP/DPU agreement): keep TM value or prefill partial CIF port rate
      const nextLog =
        row.logisticCost > 0
          ? row.logisticCost
          : rule.nordexLogisticsCostEur > 0
            ? rule.nordexLogisticsCostEur
            : 0;
      return {
        ...row,
        logisticCost: nextLog,
      };
    };

    const hydratedBaseRows = baseRows.map(applyLogisticsPolicy);

    if (Array.isArray(savedRows) && savedRows.length > 0) {
      const hasMatrixShape = savedRows.some(
        (r: unknown) => typeof r === "object" && r !== null && "component" in (r as Record<string, unknown>)
      );
      if (hasMatrixShape) {
        return hydratedBaseRows.map((defRow) => {
          const savedMatch = (savedRows as Array<Record<string, unknown>>).find(
            (sr) =>
              String(sr.component || "").trim().toLowerCase() === defRow.component.trim().toLowerCase()
          );
          if (!savedMatch) return defRow;
          const savedHasAgreement =
            typeof savedMatch.hasNordexLogisticsAgreement === "boolean"
              ? savedMatch.hasNordexLogisticsAgreement
              : defRow.hasNordexLogisticsAgreement;
          const savedLogIncoterm =
            typeof savedMatch.nordexLogisticsIncoterm === "string"
              ? savedMatch.nordexLogisticsIncoterm
              : defRow.nordexLogisticsIncoterm;
          const savedLogCostRef =
            savedMatch.nordexLogisticsCostEur !== undefined &&
            savedMatch.nordexLogisticsCostEur !== null
              ? Number(savedMatch.nordexLogisticsCostEur) || 0
              : defRow.nordexLogisticsCostEur;

          return applyLogisticsPolicy({
            ...defRow,
            contract: typeof savedMatch.contract === "string" && savedMatch.contract ? savedMatch.contract : defRow.contract,
            baselinePrice: Number(savedMatch.baselinePrice) > 0 ? Number(savedMatch.baselinePrice) : defRow.baselinePrice,
            towerManufacturerPrice:
              savedMatch.towerManufacturerPrice !== undefined &&
              savedMatch.towerManufacturerPrice !== null &&
              String(savedMatch.towerManufacturerPrice).trim() !== ""
                ? Number(savedMatch.towerManufacturerPrice)
                : "",
            currency: typeof savedMatch.currency === "string" && savedMatch.currency ? savedMatch.currency : defRow.currency,
            contractIncoterm: typeof savedMatch.contractIncoterm === "string" && savedMatch.contractIncoterm ? savedMatch.contractIncoterm : defRow.contractIncoterm,
            exchangeRate: Number(savedMatch.exchangeRate) > 0 ? Number(savedMatch.exchangeRate) : defRow.exchangeRate,
            logisticCost: Number(savedMatch.logisticCost) || 0,
            deliveryIncoterm: typeof savedMatch.deliveryIncoterm === "string" && savedMatch.deliveryIncoterm ? savedMatch.deliveryIncoterm : defRow.deliveryIncoterm,
            hasNordexLogisticsAgreement: savedHasAgreement,
            nordexLogisticsIncoterm: savedLogIncoterm,
            nordexLogisticsCostEur: savedLogCostRef,
            handlingFeePct: Number(savedMatch.handlingFeePct) || 0,
            antiDumpingPct: Number(savedMatch.antiDumpingPct) || 0,
            tariffPct: Number(savedMatch.tariffPct) || 0,
            quantity: 1,
            comments: typeof savedMatch.comments === "string" ? savedMatch.comments : "",
            subComponents: [],
          });
        });
      }
    }

    return hydratedBaseRows;
  };

  const [internalsMatrix, setInternalsMatrix] = useState<InternalsMatrixRowData[]>(() =>
    buildDefaultInternalsRows(
      data?.internalsPricelistResolved,
      data?.rfq?.internalsContracts,
      data?.towerModels?.[0]?.modelName || data?.rfq?.model
    )
  );

  interface OtherConversionLine {
    id: string;
    description: string;
    cost: number;
    comments: string;
  }

  const extractInitialOtherLines = (
    rawConvItems: any[],
    cur: string,
    effectiveFx: number
  ): OtherConversionLine[] => {
    const dynamicSaved = (rawConvItems || []).filter(
      (it: any) =>
        typeof it?.id === "string" &&
        (it.id.includes("-other-") || (typeof it.name === "string" && it.name.toUpperCase().startsWith("OTHERS:")))
    );
    if (dynamicSaved.length > 0) {
      return dynamicSaved.map((it: any, idx: number) => {
        const rawCostEur = Number(it.cost) || 0;
        const localCost = cur === "EUR" ? rawCostEur : Number((rawCostEur * effectiveFx).toFixed(2));
        const cleanDesc = String(it.name || "")
          .replace(/^OTHERS:\s*/i, "")
          .trim();
        return {
          id: typeof it.id === "string" && it.id.includes("other-") ? it.id.slice(it.id.indexOf("other-")) : `other-init-${idx}`,
          description: cleanDesc || `Other item ${idx + 1}`,
          cost: localCost,
          comments: String(it.comments || ""),
        };
      });
    }
    const baseOther = (rawConvItems || []).find(
      (it: any) => String(it?.name || "").trim().toUpperCase() === "OTHERS"
    );
    const baseCostEur = baseOther ? Number(baseOther.cost) || 0 : 0;
    const baseLocal = cur === "EUR" ? baseCostEur : Number((baseCostEur * effectiveFx).toFixed(2));
    return [
      {
        id: "other-1",
        description: "",
        cost: baseLocal,
        comments: String(baseOther?.comments || ""),
      },
    ];
  };

  const MAX_OTHER_CONVERSION_LINES = 2;

  const [otherConversionLines, setOtherConversionLines] = useState<OtherConversionLine[]>(() => {
    const cur = data?.rfq?.conversionCurrency || "EUR";
    const fx = Number(data?.rfq?.conversionExchangeRate) || DEFAULT_CONVERSION_FX[cur] || 1.0;
    const effectiveFx = cur === "EUR" ? 1.0 : fx > 0 ? fx : 1.0;
    return extractInitialOtherLines(data?.conversionItems || [], cur, effectiveFx);
  });

  const addOtherConversionLine = () => {
    if (otherConversionLines.length >= MAX_OTHER_CONVERSION_LINES) {
      toast.info(`Maximum ${MAX_OTHER_CONVERSION_LINES} additional lines allowed under Others.`);
      return;
    }
    setIsDirty(true);
    setExpandedConversionCategories((prev) => ({ ...prev, Others: true }));
    setOtherConversionLines((prev) => {
      if (prev.length >= MAX_OTHER_CONVERSION_LINES) return prev;
      return [
        ...prev,
        {
          id: `other-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          description: "",
          cost: 0,
          comments: "",
        },
      ];
    });
  };

  const updateOtherConversionLine = (
    id: string,
    field: keyof OtherConversionLine,
    val: string | number
  ) => {
    setIsDirty(true);
    setOtherConversionLines((prev) =>
      prev.map((line) =>
        line.id === id ? { ...line, [field]: typeof val === "number" ? Math.max(0, val) : val } : line
      )
    );
  };

  const deleteOtherConversionLine = (id: string) => {
    setIsDirty(true);
    setOtherConversionLines((prev) => prev.filter((line) => line.id !== id));
  };

  interface ModelFormState {
    steelMatrix: MatrixRowData[];
    flangesMatrix: MatrixRowData[];
    doorFramesMatrix: MatrixRowData[];
    internalsMatrix: InternalsMatrixRowData[];
    costs: Record<string, number>;
    conversionComments: Record<string, string>;
    otherConversionLines: OtherConversionLine[];
    grossSteel: number;
    grossInput: string;
    scrapInput: string;
    conversionCurrency: string;
    conversionTargetCurrency: string;
    conversionFxRate: number;
  }

  const portalTowerModels: PortalTowerModelSpec[] = useMemo(() => {
    if (Array.isArray(data?.towerModels) && data.towerModels.length > 0) {
      return data.towerModels;
    }
    const fallbackName = data?.rfq?.model || "Tower";
    const fallbackQty = Math.max(1, Number(data?.rfq?.qty) || 1);
    const fallbackNet = Number(data?.rfq?.steelTonnage) || 0;
    return [
      {
        key: fallbackName.toUpperCase(),
        modelName: fallbackName,
        shortLabel: fallbackName,
        qty: fallbackQty,
        sectionsPerTower: null,
        firstExwDate: null,
        netSteelPerTower: fallbackNet > 0 ? Math.round(fallbackNet / fallbackQty) : 0,
        internalsPricelistResolved: data?.internalsPricelistResolved || {},
      },
    ];
  }, [data]);

  const isMultiModel = portalTowerModels.length > 1;
  const [activeModelKey, setActiveModelKey] = useState<string>(
    () => data?.towerModels?.[0]?.key || (data?.rfq?.model || "TOWER").toUpperCase()
  );
  const [unlockedTmPriceIds, setUnlockedTmPriceIds] = useState<Record<string, boolean>>({});
  const [tmPriceUnlockModal, setTmPriceUnlockModal] = useState<{
    rowId: string;
    component: string;
    supplier: string;
    nordexPrice: number;
    justification: string;
  } | null>(null);

  const openTmPriceUnlockModal = (
    rowId: string,
    component: string,
    supplier: string,
    nordexPrice: number,
    existingComments?: string
  ) => {
    setTmPriceUnlockModal({
      rowId,
      component,
      supplier,
      nordexPrice,
      justification: (existingComments || "").trim(),
    });
  };

  const confirmTmPriceUnlock = () => {
    if (!tmPriceUnlockModal) return;
    const reason = tmPriceUnlockModal.justification.trim();
    if (reason.length < 5) {
      toast.error("Please provide a brief justification (at least 5 characters) before unlocking the price.");
      return;
    }
    const targetRowId = tmPriceUnlockModal.rowId;
    const unlockKey = `${activeModelKey}:${targetRowId}`;
    updateInternalsRow(targetRowId, "comments", reason);
    setUnlockedTmPriceIds((prev) => ({ ...prev, [unlockKey]: true }));
    setTmPriceUnlockModal(null);
    requestAnimationFrame(() => {
      const el = document.getElementById(`tm-price-input-${targetRowId}`);
      if (el instanceof HTMLInputElement) {
        el.focus();
        el.select();
      }
    });
  };

  const relockAndRevertTmPrice = (rowId: string) => {
    const unlockKey = `${activeModelKey}:${rowId}`;
    updateInternalsRow(rowId, "towerManufacturerPrice", "");
    setUnlockedTmPriceIds((prev) => {
      const next = { ...prev };
      delete next[unlockKey];
      return next;
    });
  };

  const [modelQuotesStore, setModelQuotesStore] = useState<Record<string, ModelFormState>>({});

  const buildDefaultSteelForModel = (modelSpec: PortalTowerModelSpec): MatrixRowData[] => {
    const perTowerGross = computeDefaultGrossSteel(modelSpec.netSteelPerTower);
    return buildPortalSteelMatrixDefaults({
      perTowerGrossMt: perTowerGross,
      rfqTotalQty: Math.max(1, modelSpec.qty || 1),
      steelContracts: (data?.rfq?.steelContracts as SavedSteelAllocationLike[] | null) ?? null,
      steelProvider: data?.rfq?.steelProvider,
      steelContract: data?.rfq?.steelContract,
      steelPortOfEntry: data?.rfq?.steelPortOfEntry,
      steelIncoterm: data?.rfq?.steelIncoterm,
      steelExchangeRate: data?.rfq?.steelExchangeRate,
      steelLogisticCost: data?.rfq?.steelLogisticCost,
      steelHandlingFeeRate: data?.rfq?.steelHandlingFeeRate,
      steelAntiDumping: data?.rfq?.steelAntiDumping,
      steelTariff: data?.rfq?.steelTariff,
    });
  };

  const buildDefaultFlangesForModel = (): MatrixRowData[] => [
    {
      id: "flange-1",
      component: "Flanges Set",
      contract: data?.rfq?.flangesContract || "WuxiPaike_2027(EUR)",
      baselinePrice: 5000,
      currency: "EUR",
      surcharges: 0,
      contractIncoterm: "DAP",
      portOfEntry: "Workshop",
      exchangeRate: 1,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 3,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 1,
    },
  ];

  const buildDefaultDoorFramesForModel = (): MatrixRowData[] =>
    data?.rfq?.doorFramesContract
      ? [
        {
          id: "door-1",
          component: "Door Frame",
          contract: data.rfq.doorFramesContract,
          baselinePrice: 3000,
          currency: "EUR",
          surcharges: 0,
          contractIncoterm: "DAP",
          portOfEntry: "Workshop",
          exchangeRate: 1,
          logisticCost: 0,
          deliveryIncoterm: "DAP",
          handlingFeePct: 3,
          antiDumpingPct: 0,
          tariffPct: 0,
          quantity: 1,
        },
      ]
      : [];

  const buildDefaultFormStateForModel = (
    modelSpec: PortalTowerModelSpec,
    saved?: PortalSavedModelQuote | null
  ): ModelFormState => {
    const modelNetTotal = Math.round(modelSpec.netSteelPerTower * modelSpec.qty);
    const defaultGrossTotal =
      saved?.grossSteelPerTower && saved.grossSteelPerTower > 0
        ? sanitizeRfqGrossSteel(modelNetTotal, Math.round(saved.grossSteelPerTower * modelSpec.qty))
        : computeDefaultGrossSteel(modelNetTotal);
    const defaultScrap =
      modelNetTotal > 0 && defaultGrossTotal >= modelNetTotal
        ? (((defaultGrossTotal - modelNetTotal) / modelNetTotal) * 100).toFixed(1)
        : (saved?.scrapPct || "3.0");

    const emptyCosts: Record<string, number> = {};
    const emptyComments: Record<string, string> = {};
    standardConversionItems.forEach((it) => {
      emptyCosts[it.id] = saved?.costs?.[it.id] ?? 0;
      emptyComments[it.id] = saved?.conversionComments?.[it.id] ?? "";
    });

    return {
      steelMatrix: hydrateMatrixFromSaved(saved?.steelContracts, buildDefaultSteelForModel(modelSpec)),
      flangesMatrix: hydrateMatrixFromSaved(saved?.flangesContracts, buildDefaultFlangesForModel()),
      doorFramesMatrix: hydrateMatrixFromSaved(saved?.doorFramesContracts, buildDefaultDoorFramesForModel()),
      internalsMatrix: buildDefaultInternalsRows(
        modelSpec.internalsPricelistResolved,
        saved?.internalsContracts,
        modelSpec.modelName
      ),
      costs: emptyCosts,
      conversionComments: emptyComments,
      otherConversionLines:
        Array.isArray(saved?.otherConversionLines) && saved.otherConversionLines.length > 0
          ? saved.otherConversionLines.map((ol, idx) => ({
            id: ol.id || `other-${modelSpec.key}-${idx}`,
            description: ol.description || "",
            cost: Number(ol.cost) || 0,
            comments: ol.comments || "",
          }))
          : [{ id: `other-${modelSpec.key}-1`, description: "", cost: 0, comments: "" }],
      grossSteel: defaultGrossTotal,
      grossInput: String(defaultGrossTotal),
      scrapInput: defaultScrap,
      conversionCurrency: saved?.conversionCurrency || conversionCurrency || "EUR",
      conversionTargetCurrency: saved?.conversionTargetCurrency || conversionTargetCurrency || "EUR",
      conversionFxRate: saved?.conversionExchangeRate || conversionFxRate || 1.0,
    };
  };

  const applyFormStateToEditor = (state: ModelFormState) => {
    setSteelMatrix(state.steelMatrix);
    setFlangesMatrix(state.flangesMatrix);
    setDoorFramesMatrix(state.doorFramesMatrix);
    setInternalsMatrix(state.internalsMatrix);
    setCosts(state.costs);
    setConversionComments(state.conversionComments);
    setOtherConversionLines(
      Array.isArray(state.otherConversionLines)
        ? state.otherConversionLines
        : [{ id: "other-1", description: "", cost: 0, comments: "" }]
    );
    setGrossSteel(state.grossSteel);
    setGrossInput(state.grossInput);
    setScrapInput(state.scrapInput);
    setConversionCurrency(state.conversionCurrency);
    setConversionTargetCurrency(state.conversionTargetCurrency);
    setConversionFxRate(state.conversionFxRate);
  };

  const captureCurrentFormState = (): ModelFormState => ({
    steelMatrix,
    flangesMatrix,
    doorFramesMatrix,
    internalsMatrix,
    costs,
    conversionComments,
    otherConversionLines,
    grossSteel,
    grossInput,
    scrapInput,
    conversionCurrency,
    conversionTargetCurrency,
    conversionFxRate,
  });

  const handleSwitchModel = (targetKeyOrName: string) => {
    const matched = portalTowerModels.find(
      (m) =>
        m.key === targetKeyOrName ||
        m.modelName.trim().toUpperCase() === targetKeyOrName.trim().toUpperCase() ||
        m.shortLabel.trim().toUpperCase() === targetKeyOrName.trim().toUpperCase()
    );
    if (!matched || matched.key === activeModelKey) return;

    const currentSnapshot = captureCurrentFormState();
    const nextStore: Record<string, ModelFormState> = {
      ...modelQuotesStore,
      [activeModelKey]: currentSnapshot,
    };
    const nextState =
      nextStore[matched.key] ||
      buildDefaultFormStateForModel(matched, data?.rfq?.modelQuotes?.[matched.key]);

    nextStore[matched.key] = nextState;
    setModelQuotesStore(nextStore);
    setActiveModelKey(matched.key);
    applyFormStateToEditor(nextState);
  };

  const updateInternalsRow = (id: string, field: keyof InternalsMatrixRowData, val: string | number) => {
    setIsDirty(true);
    setInternalsMatrix((prev) =>
      prev.map((r) => (r.id === id ? { ...r, [field]: typeof val === "number" ? Math.max(0, val) : val } : r))
    );
  };

  const updateMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<MatrixRowData[]>>,
    id: string,
    field: keyof MatrixRowData,
    value: string | number
  ) => {
    setIsDirty(true);
    setter((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: typeof value === "number" ? Math.max(0, value) : value } : row))
    );
  };

  const addMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<MatrixRowData[]>>,
    defaultCurrency: string = "EUR",
    defaultQuantity: EditableNum = ""
  ) => {
    setIsDirty(true);
    setter((prev) => [
      ...prev,
      {
        id: `spot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        isSpot: true,
        component: "",
        contract: "SPOT",
        baselinePrice: "",
        currency: defaultCurrency,
        surcharges: "",
        contractIncoterm: "",
        portOfEntry: "",
        exchangeRate: "",
        logisticCost: "",
        deliveryIncoterm: "",
        handlingFeePct: "",
        antiDumpingPct: "",
        tariffPct: "",
        quantity: defaultQuantity,
      },
    ]);
  };

  const deleteMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<MatrixRowData[]>>,
    id: string
  ) => {
    setIsDirty(true);
    setter((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const [expandedContracts, setExpandedContracts] = useState<Record<string, boolean>>({
    steel: false,
    flanges: false,
    doorframes: false,
    internals: false,
    conversion: false,
    tco: false,
    additional: false,
  });

  const toggleContractExpanded = (section: string) => {
    setExpandedContracts((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const expandAll = () =>
    setExpandedContracts({
      steel: true,
      flanges: true,
      doorframes: true,
      internals: true,
      conversion: true,
      tco: true,
      additional: true,
    });

  const collapseAll = () =>
    setExpandedContracts({
      steel: false,
      flanges: false,
      doorframes: false,
      internals: false,
      conversion: false,
      tco: false,
      additional: false,
    });

  const expandedCount = Object.values(expandedContracts).filter(Boolean).length;

  const [expandedConversionCategories, setExpandedConversionCategories] = useState<Record<string, boolean>>({});

  const toggleConversionCategory = (category: string) => {
    setExpandedConversionCategories((prev) => ({
      ...prev,
      [category]: !prev[category],
    }));
  };

  const expandAllConversionCategories = () => {
    const all: Record<string, boolean> = {};
    CONVERSION_CATEGORIES.forEach((cat) => {
      all[cat.category] = true;
    });
    all["Others"] = true;
    setExpandedConversionCategories(all);
  };

  const collapseAllConversionCategories = () => {
    setExpandedConversionCategories({});
  };

  const draftStorageKey = search.token ? `vega_rfq_draft_${search.token}` : null;

  useEffect(() => {
    if (data?.conversionItems) {
      const initial: Record<string, number> = {};
      const itemMap = new Map<string, any>();
      data.conversionItems.forEach((it: any) => itemMap.set((it.name || "").trim().toLowerCase(), it));
      const cur = data.rfq?.conversionCurrency || "EUR";
      const fx = Number(data.rfq?.conversionExchangeRate) || DEFAULT_CONVERSION_FX[cur] || 1.0;
      const effectiveFx = cur === "EUR" ? 1.0 : (fx > 0 ? fx : 1.0);

      const initialComments: Record<string, string> = {};
      BASE_CONVERSION_ITEMS.forEach((name, idx) => {
        const match = itemMap.get(name.trim().toLowerCase());
        const id = match?.id || `ci-${idx}`;
        if (name.toUpperCase() === "OTHERS") {
          initial[id] = match && match.cost !== null && match.cost !== undefined ? Number(match.cost) : 0;
        } else {
          const rawCostEur = match ? Number(match.cost) || 0 : 0;
          initial[id] = cur === "EUR" ? rawCostEur : Number((rawCostEur * effectiveFx).toFixed(2));
        }
        initialComments[id] = match?.comments || "";
      });
      setCosts(initial);
      setConversionComments(initialComments);
      setOtherConversionLines(extractInitialOtherLines(data.conversionItems, cur, effectiveFx));
    }
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      setGrossSteel(initialGross);
      setGrossInput(String(initialGross));
      if (net > 0 && initialGross > 0) {
        setScrapInput((((initialGross - net) / net) * 100).toFixed(1));
      } else {
        setScrapInput("3.0");
      }
      const cur = data.rfq.flangeCurrency || "EUR";
      setFlangeCurrency(cur);
      const fx = Number(data.rfq.flangeExchangeRate) || (cur === "USD" ? 1.08 : cur === "RMB" ? 7.82 : 1.0);
      setFlangeFxRate(fx);
      const convCur = data.rfq.conversionCurrency || "EUR";
      setConversionCurrency(convCur);
      const convTargetCur = data.rfq.conversionTargetCurrency || "EUR";
      setConversionTargetCurrency(convTargetCur);
      const convFx = Number(data.rfq.conversionExchangeRate) || (convCur === convTargetCur ? 1.0 : (DEFAULT_CONVERSION_FX[convCur] || 1.0));
      setConversionFxRate(convFx);
      setOfferedIncoterm(data.rfq.offeredIncoterm || "EXW");
      setHasDiscount(Boolean(data.rfq.hasDiscount));
      setDiscountTerms(data.rfq.discountTerms || "");
      setSteelTariff(data.rfq.steelTariff || "0.0%");
      setSupplierErpRef(data.rfq.supplierErpRef || "");
      setDraftSavedAt(data.rfq.draftSavedAt ? String(data.rfq.draftSavedAt) : null);
      setInternalsMatrix(buildDefaultInternalsRows(data.internalsPricelistResolved, data.rfq.internalsContracts));

      const models = Array.isArray(data.towerModels) && data.towerModels.length > 0 ? data.towerModels : [];
      const firstKey = models[0]?.key || (data.rfq.model || "TOWER").toUpperCase();
      setActiveModelKey(firstKey);

      const savedDbModels = data.rfq.modelQuotes || null;
      if (models.length > 1 && savedDbModels) {
        const hydratedStore: Record<string, ModelFormState> = {};
        for (const m of models) {
          hydratedStore[m.key] = buildDefaultFormStateForModel(m, savedDbModels[m.key]);
        }
        setModelQuotesStore(hydratedStore);
        if (hydratedStore[firstKey]) {
          applyFormStateToEditor(hydratedStore[firstKey]);
        }
      }

      // Check localStorage backup draft in case browser closed before DB sync
      let restoredLocalDraft = false;
      if (draftStorageKey && typeof window !== "undefined") {
        try {
          const rawLocal = window.localStorage.getItem(draftStorageKey);
          if (rawLocal) {
            const parsed = JSON.parse(rawLocal) as {
              savedAt?: string;
              supplierErpRef?: string;
              steelMatrix?: MatrixRowData[];
              flangesMatrix?: MatrixRowData[];
              doorFramesMatrix?: MatrixRowData[];
              internalsMatrix?: InternalsMatrixRowData[];
              costs?: Record<string, number>;
              conversionComments?: Record<string, string>;
              otherConversionLines?: OtherConversionLine[];
              offeredIncoterm?: string;
              activeModelKey?: string;
              modelQuotesStore?: Record<string, ModelFormState>;
            };
            const dbTime = data.rfq.draftSavedAt ? new Date(String(data.rfq.draftSavedAt)).getTime() : 0;
            const localTime = parsed.savedAt ? new Date(parsed.savedAt).getTime() : 0;
            const normalizeLocalMatrix = (rows?: MatrixRowData[]): MatrixRowData[] | undefined => {
              if (!Array.isArray(rows)) return undefined;
              const nameMap = data.contractNameMap || {};
              const deletedSet = new Set((data.deletedContractKeys || []).map((k) => k.trim().toLowerCase()));
              return rows
                .filter((r) => r.isSpot || !deletedSet.has((r.contract || "").trim().toLowerCase()))
                .map((r) => ({
                  ...r,
                  contract: nameMap[r.contract?.trim()] || r.contract,
                }));
            };
            if (localTime > dbTime) {
              if (typeof parsed.supplierErpRef === "string") setSupplierErpRef(parsed.supplierErpRef);
              const normSteel = normalizeLocalMatrix(parsed.steelMatrix);
              const normFlanges = normalizeLocalMatrix(parsed.flangesMatrix);
              const normDoors = normalizeLocalMatrix(parsed.doorFramesMatrix);
              if (normSteel) setSteelMatrix(normSteel);
              if (normFlanges) setFlangesMatrix(normFlanges);
              if (normDoors) setDoorFramesMatrix(normDoors);
              if (Array.isArray(parsed.internalsMatrix) && parsed.internalsMatrix.length > 0) {
                setInternalsMatrix(
                  parsed.internalsMatrix
                    .filter(
                      (r) => !/anchor\s*cage/i.test(String(r?.component || "")) && r?.id !== "int-anchor-cage"
                    )
                    .map((r) => ({ ...r, subComponents: [] }))
                );
              }
              if (parsed.costs && typeof parsed.costs === "object") setCosts(parsed.costs);
              if (parsed.conversionComments && typeof parsed.conversionComments === "object") setConversionComments(parsed.conversionComments);
              if (Array.isArray(parsed.otherConversionLines)) setOtherConversionLines(parsed.otherConversionLines);
              if (typeof parsed.offeredIncoterm === "string") setOfferedIncoterm(parsed.offeredIncoterm);
              if (parsed.modelQuotesStore && typeof parsed.modelQuotesStore === "object") {
                const cleanedStore: Record<string, ModelFormState> = {};
                for (const [mk, ms] of Object.entries(parsed.modelQuotesStore)) {
                  cleanedStore[mk] = {
                    ...ms,
                    steelMatrix: normalizeLocalMatrix(ms.steelMatrix) || ms.steelMatrix,
                    flangesMatrix: normalizeLocalMatrix(ms.flangesMatrix) || ms.flangesMatrix,
                    doorFramesMatrix: normalizeLocalMatrix(ms.doorFramesMatrix) || ms.doorFramesMatrix,
                    internalsMatrix: Array.isArray(ms.internalsMatrix)
                      ? ms.internalsMatrix
                        .filter(
                          (r) => !/anchor\s*cage/i.test(String(r?.component || "")) && r?.id !== "int-anchor-cage"
                        )
                        .map((r) => ({ ...r, subComponents: [] }))
                      : ms.internalsMatrix,
                  };
                }
                setModelQuotesStore(cleanedStore);
              }
              if (typeof parsed.activeModelKey === "string" && parsed.activeModelKey) {
                setActiveModelKey(parsed.activeModelKey);
              }
              if (parsed.savedAt) setDraftSavedAt(parsed.savedAt);
              restoredLocalDraft = true;
            }
          }
        } catch {
          // Ignore malformed local draft
        }
      }
      setIsDirty(restoredLocalDraft);
    }
  }, [data, draftStorageKey]);

  // Warn user via native browser dialog if closing tab / reloading with unsaved changes
  useEffect(() => {
    if (!isDirty || success) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "You have unsaved changes in your quotation. Save draft before leaving?";
      return e.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, success]);

  const handleSubmitExtensionRequest = async () => {
    if (!search.token) return;
    const days = Math.max(1, Math.min(30, parseInt(extensionDays, 10) || 7));
    if (extensionReason.trim().length < 3) {
      toast.warning("Please enter a brief reason for requesting a validity extension.");
      return;
    }
    setIsRequestingExtension(true);
    try {
      await requestRfqValidityExtension({
        data: {
          token: search.token,
          requestedDays: days,
          reason: extensionReason.trim(),
        },
      });
      setExtensionRequestedLocal(true);
      setExtensionModalOpen(false);
      setExtensionReason("");
      toast.success(
        `Extension request (+${days} days) sent to Nordex GSM. Only Nordex GSMs can approve and extend the validity date.`
      );
    } catch (err: unknown) {
      toast.error(
        "Could not submit extension request: " + (err instanceof Error ? err.message : String(err))
      );
    } finally {
      setIsRequestingExtension(false);
    }
  };

  if (error) {
    const isExpiredError = error.toLowerCase().includes("expired") && !error.toLowerCase().includes("24h");
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full border-danger/30 shadow-lg">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto w-12 h-12 bg-danger/10 rounded-full flex items-center justify-center mb-4">
              {isExpiredError ? (
                <Clock className="w-6 h-6 text-amber-600" />
              ) : (
                <Lock className="w-6 h-6 text-danger" />
              )}
            </div>
            <CardTitle className="text-xl">
              {isExpiredError ? "RFQ Link Validity Expired" : "Access Denied"}
            </CardTitle>
            <CardDescription className="text-base mt-2">{error}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-center text-sm text-muted-foreground">
            <p>
              {isExpiredError
                ? "The 14-day quotation validity window for this RFQ link has expired. You can request a validity extension below; a Nordex GSM will review and extend the deadline."
                : "The quotation link accessed is invalid, has expired, or the quotation was already submitted and the 24-hour editing grace period has closed. Please contact Nordex Global Supply Chain."}
            </p>
            {isExpiredError && search.token && (
              extensionRequestedLocal ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                  Extension request submitted to Nordex GSM. You will receive an email once the validity date is extended.
                </div>
              ) : (
                <div className="text-left space-y-2.5 pt-2 border-t border-border">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Additional Days Needed
                    </label>
                    <Input
                      type="number"
                      min={1}
                      max={30}
                      value={extensionDays}
                      onChange={(e) => setExtensionDays(e.target.value)}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-foreground block">
                      Reason for Extension Request *
                    </label>
                    <Textarea
                      rows={3}
                      value={extensionReason}
                      onChange={(e) => setExtensionReason(e.target.value)}
                      placeholder="E.g. Pending mill surcharge confirmation / internal engineering review..."
                      className="text-xs"
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleSubmitExtensionRequest}
                    disabled={isRequestingExtension}
                    className="w-full bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
                  >
                    <Clock className="w-3.5 h-3.5 mr-1.5" />
                    {isRequestingExtension ? "Sending Request..." : "Request Validity Extension"}
                  </Button>
                </div>
              )
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (success) {
    const handleDownloadReceiptPdf = () => {
      if (!submitReceipt?.pdfBase64) return;
      const byteCharacters = atob(submitReceipt.pdfBase64);
      const byteNumbers = new Array<number>(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const blob = new Blob([new Uint8Array(byteNumbers)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = submitReceipt.pdfFilename || "Nordex_Quotation_Copy.pdf";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-lg w-full border-success/30 shadow-lg">
          <CardHeader className="text-center pb-3">
            <div className="mx-auto w-12 h-12 bg-success/10 rounded-full flex items-center justify-center mb-4">
              <CheckCircle2 className="w-6 h-6 text-success" />
            </div>
            <CardTitle className="text-xl">Quotation Successfully Submitted</CardTitle>
            <CardDescription className="text-sm mt-2">
              Nordex has received your quotation. You may revisit this link to make adjustments during the next 24 hours.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            {submitReceipt?.receiptEmailSent && submitReceipt.receiptRecipients.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2.5">
                <Mail className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">PDF copy sent via email</p>
                  <p className="mt-0.5 text-[11px] opacity-90 break-all">
                    Sent to: {submitReceipt.receiptRecipients.join(", ")}
                  </p>
                </div>
              </div>
            )}

            {submitReceipt && !submitReceipt.receiptEmailSent && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">PDF copy ready for direct download</p>
                  <p className="mt-0.5 text-[11px] opacity-90">
                    {submitReceipt.receiptRecipients.length === 0
                      ? "No recipient email was configured on your supplier profile."
                      : "Email delivery was unavailable, but your quotation was saved and your official PDF copy is ready below."}
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {submitReceipt?.pdfBase64 && (
                <Button
                  type="button"
                  onClick={handleDownloadReceiptPdf}
                  className="flex-1 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download PDF Copy
                </Button>
              )}
              {submitReceipt?.receiptPreviewUrl && (
                <Button
                  type="button"
                  variant="outline"
                  asChild
                  className="flex-1 border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300"
                >
                  <a href={submitReceipt.receiptPreviewUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="w-4 h-4 mr-2" />
                    Preview Sent Email
                  </a>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  const { rfq, bomItems, conversionItems, tcoData, steelContractsDB } = data;
  const activeDeviation = data.activeDeviation ?? null;
  const unlockedEditScopes =
    Array.isArray(data.unlockedEditScopes) && data.unlockedEditScopes.length > 0
      ? data.unlockedEditScopes
      : null;
  const isScopedDeviationMode = Boolean(unlockedEditScopes && unlockedEditScopes.length > 0);
  const canEditSteel = isPortalSectionEditable(unlockedEditScopes, "steel");
  const canEditFlanges = isPortalSectionEditable(unlockedEditScopes, "flanges");
  const canEditDoorFrames = isPortalSectionEditable(unlockedEditScopes, "door_frames");
  const canEditInternals = isPortalSectionEditable(unlockedEditScopes, "internals");
  const canEditConversion = isPortalSectionEditable(unlockedEditScopes, "conversion");
  const canEditAdditionalLogistics = isPortalSectionEditable(
    unlockedEditScopes,
    "additional_logistics"
  );
  const tcoSpecs = tcoData?.specs;
  const normalizedPaintingSystem =
    tcoData?.paintingSystemNormalized ??
    normalizeTcoPaintingSystem({
      tcoFile: tcoData?.tcoFile,
      towerBasicsCorrosion: tcoData?.towerBasics?.corrosionProtection,
      towerBasicsComments: tcoData?.towerBasics?.comments,
      specsPaintingSystem: tcoSpecs?.paintingSystem ?? rfq?.paintingSystem ?? null,
      allowSpecsFallback: true,
    });
  const tcoPaintingSystemSpec = normalizedPaintingSystem.label;
  const isPaintingSystemUpgradeLocked = isPaintingSystemAdditionalCostLocked(normalizedPaintingSystem);
  const isC4C5PaintingFormula = isC4C5PaintingSystem(normalizedPaintingSystem);
  const tcoPaintingSystemComment =
    normalizedPaintingSystem.comment &&
    (normalizedPaintingSystem.code === "OTHER" ||
      normalizedPaintingSystem.code === "C3_C4_VH_SPECIAL" ||
      normalizedPaintingSystem.code === "C4_C5_VH_SPECIAL")
      ? normalizedPaintingSystem.comment
      : null;

  const getEffectiveConversionLocalCost = (
    item: { id: string; name: string },
    costMap: Record<string, number> = costs
  ): number => {
    if (
      isPaintingSystemUpgradeLocked &&
      String(item.name || "").trim().toLowerCase() === "material - painting system"
    ) {
      return 0;
    }
    return Math.max(0, Number(costMap[item.id]) || 0);
  };

  const tcoRows = useMemo(() => {
    const specs = tcoData?.specs;
    const modelStr = `${rfq?.model || ""} ${specs?.turbineModel || ""} ${specs?.climateVariant || ""}`.toUpperCase();
    const isCcv = modelStr.includes("CCV") || (specs?.climateVariant || "").toUpperCase().includes("COLD");
    const climateStr = isCcv ? "CCV (Cold Climate Variant)" : "NCV (Normal Climate Variant)";

    // 1. Tower Door Variant & Security Lock (Painting System moved under 5. Conversion -> Material - Painting Area)
    const doorLockStr = specs?.doorLock || "Tower door variant C1 - RC2, horizontal panic bar, single lock";

    // 3. Open Door Detection Interlock
    const rawDoorDetect = (specs?.openDoorDetection || "").trim();
    const openDoorStr = rawDoorDetect && !rawDoorDetect.toLowerCase().startsWith("not selected")
      ? rawDoorDetect
      : "Not selected in TCO / Standard microswitch wired to bottom cabinet SCADA";

    // 4. Service Lift Supplier & Directives
    const liftStr = specs?.elevator || "Lift supplier Hailo";

    // 5. Ladder Fall Arrest Rail System
    const fallArrestStr = specs?.fallArrest || "Miller Vi-Go";

    // 6. Tower & Nacelle Aviation Warning Lights
    const rawAviation = (specs?.aviationLights || "").trim();
    const aviationLightsStr = rawAviation && !rawAviation.toLowerCase().startsWith("no aviation")
      ? (rawAviation.length > 140 ? `${rawAviation.substring(0, 140)}...` : rawAviation)
      : "CL-810 (Tower warning lights, 3x around circumference) & CL-864 (Nacelle)";

    // 7. Tower Aviation warning lights installation heights reference
    const aviationHeightsStr = "Aviation warning lights tower – available standard installation height(s) Ref .: E0004677289 (Germany), 2021169EN (RoW)";

    // 8. Conditional Fire Detection & Fire Alarm Systems from TCO activeOptions
    const activeOptions: any[] = Array.isArray(tcoData?.activeOptions) ? tcoData.activeOptions : [];
    const fireOptions = activeOptions.filter((opt: any) => {
      if (opt?.status !== "YES") return false;
      const nameLower = (opt?.name || "").toLowerCase();
      return nameLower.includes("fire detection") || nameLower.includes("fire alarm");
    });

    const dynamicFireRows = fireOptions.map((opt: any, idx: number) => {
      const cleanName = String(opt.name || "").split("Ref .:")[0].split("Base system")[0].trim();
      const specParts = [
        cleanName,
        opt.refDocument ? `(${opt.refDocument})` : "",
        opt.comments ? `— ${opt.comments}` : "",
      ].filter(Boolean);
      const isAlarm = cleanName.toLowerCase().includes("alarm");
      const isNacelleOnly = cleanName.toLowerCase().includes("nacelle") && !cleanName.toLowerCase().includes("tower");

      return {
        id: `tco-fire-${opt.id || idx}`,
        category: "Fire Safety & Protection",
        parameter: isAlarm
          ? "Fire Detection / Alarm System"
          : isNacelleOnly
            ? "Fire Detection System (Nacelle)"
            : "Fire Detection System",
        specification: specParts.join(" "),
        impact: "Fire Detection / Alarm Cabling & Mounting Provisions",
      };
    });

    return [
      {
        id: "tco-door-lock",
        category: "Tower Access & Security",
        parameter: "Tower Door Variant & Security Lock",
        specification: doorLockStr,
        impact: "Door Frame Shell Integration & Lock",
      },
      {
        id: "tco-door-detect",
        category: "Tower Access & Security",
        parameter: "Open Door Detection Interlock",
        specification: openDoorStr,
        impact: "Electrical SCADA Routing & Sensor",
      },
      {
        id: "tco-lift",
        category: "Internal Lift System",
        parameter: "Service Lift Supplier & Directives",
        specification: liftStr,
        impact: "Internals Mechanical & Electrical Mounting",
      },
      {
        id: "tco-fall-arrest",
        category: "Safety & Fall Protection",
        parameter: "Ladder Fall Arrest Rail System",
        specification: fallArrestStr,
        impact: "Tower Internals Ladder Scope",
      },
      {
        id: "tco-aviation-lights",
        category: "Aviation & Obstacle Lights",
        parameter: "Tower & Nacelle Aviation Warning Lights",
        specification: aviationLightsStr,
        impact: "Aviation Electrical Harness & Brackets",
      },
      {
        id: "tco-aviation-heights",
        category: "Aviation Warning Heights",
        parameter: "Standard Installation Height(s) Reference",
        specification: aviationHeightsStr,
        impact: "Shell Bore Holes & Cable Clamping Levels",
      },
      {
        id: "tco-climate",
        category: "Climate & Operational Range",
        parameter: "Climate Variant Specification (CCV / NCV)",
        specification: climateStr,
        impact: "Steel Sub-grade & Low-Temp Consumables",
      },
      ...dynamicFireRows,
    ];
  }, [tcoData, rfq]);
  const activeModelSpec =
    portalTowerModels.find((m) => m.key === activeModelKey) || portalTowerModels[0];
  const totalWTG = isMultiModel
    ? portalTowerModels.reduce((sum, m) => sum + m.qty, 0)
    : Number(rfq?.qty) || 1;
  const activeModelQty = isMultiModel ? activeModelSpec.qty : totalWTG;
  const netSteel = isMultiModel
    ? Math.round(activeModelSpec.netSteelPerTower * activeModelSpec.qty)
    : activeModelSpec.netSteelPerTower > 0
      ? Math.round(activeModelSpec.netSteelPerTower * activeModelQty)
      : Number(rfq?.steelTonnage) || 0;
  const isMtfSteelMissing = netSteel <= 0;
  const defaultGross = computeDefaultGrossSteel(netSteel);
  const effectiveGross =
    netSteel > 0
      ? (grossSteel >= netSteel ? grossSteel : defaultGross)
      : Math.max(0, grossSteel);
  const displayDiff = Math.max(0, effectiveGross - netSteel);
  const displayScrap = netSteel > 0 && parseFloat(scrapInput) >= 0 ? parseFloat(scrapInput).toFixed(1) : "3.0";
  const isGrossBelowMin = netSteel > 0 && grossInput.trim() !== "" && !isNaN(Number(grossInput)) && Number(grossInput) < netSteel;

  const handleGrossInputChange = (raw: string) => {
    setIsDirty(true);
    setGrossInput(raw);
    const val = Number(raw);
    if (raw.trim() !== "" && !isNaN(val) && val >= 0) {
      if (netSteel > 0 && val >= netSteel) {
        setGrossSteel(val);
        const calc = (((val - netSteel) / netSteel) * 100).toFixed(1);
        setScrapInput(calc);
      } else if (netSteel === 0) {
        setGrossSteel(val);
        setScrapInput("3.0");
      }
    }
  };

  const handleGrossInputBlur = () => {
    const val = Number(grossInput);
    if (netSteel === 0) {
      const safe = !grossInput.trim() || isNaN(val) || val < 0 ? 0 : Math.round(val);
      setGrossSteel(safe);
      setGrossInput(String(safe));
      setScrapInput("3.0");
      return;
    }
    if (!grossInput.trim() || isNaN(val) || val < netSteel) {
      const clamped = netSteel > 0 ? netSteel : defaultGross;
      setGrossSteel(clamped);
      setGrossInput(String(clamped));
      setScrapInput(clamped === netSteel ? "0.0" : "3.0");
    } else {
      const rounded = Math.round(val);
      setGrossSteel(rounded);
      setGrossInput(String(rounded));
      if (netSteel > 0) {
        setScrapInput((((rounded - netSteel) / netSteel) * 100).toFixed(1));
      }
    }
  };

  const handleScrapInputChange = (raw: string) => {
    setIsDirty(true);
    setScrapInput(raw);
    const num = parseFloat(raw);
    if (raw.trim() !== "" && !isNaN(num) && num >= 0 && netSteel > 0) {
      const calculatedGross = Math.round(netSteel * (1 + num / 100));
      setGrossSteel(calculatedGross);
      setGrossInput(String(calculatedGross));
    }
  };

  const handleScrapInputBlur = () => {
    const num = parseFloat(scrapInput);
    if (!scrapInput.trim() || isNaN(num) || num < 0) {
      setScrapInput("3.0");
      if (netSteel > 0) {
        setGrossSteel(defaultGross);
        setGrossInput(String(defaultGross));
      }
    } else {
      const rounded = Number(num.toFixed(1));
      setScrapInput(rounded.toFixed(1));
      if (netSteel > 0) {
        const calculatedGross = Math.round(netSteel * (1 + rounded / 100));
        setGrossSteel(calculatedGross);
        setGrossInput(String(calculatedGross));
      }
    }
  };

  const resetToSuggestedScrap = () => {
    setIsDirty(true);
    setScrapInput("3.0");
    if (netSteel > 0) {
      setGrossSteel(defaultGross);
      setGrossInput(String(defaultGross));
    }
  };

  const effectiveConversionFx = conversionCurrency === conversionTargetCurrency ? 1.0 : (conversionFxRate > 0 ? conversionFxRate : 1.0);
  const conversionSymbol = CONVERSION_CURRENCY_SYMBOLS[conversionCurrency] || conversionCurrency;
  const targetSymbol = CONVERSION_CURRENCY_SYMBOLS[conversionTargetCurrency] || conversionTargetCurrency;

  const nonOtherStandardItems = standardConversionItems.filter(
    (item) => String(item.name || "").trim().toUpperCase() !== "OTHERS"
  );

  const othersLocalTotal = otherConversionLines.reduce(
    (sum, line) => sum + (Number(line.cost) || 0),
    0
  );

  const totalLocalPerTower =
    nonOtherStandardItems.reduce((sum, item) => sum + getEffectiveConversionLocalCost(item, costs), 0) +
    othersLocalTotal;
  const totalLocalProjectCost = totalLocalPerTower * totalWTG;

  const costPerTower =
    nonOtherStandardItems.reduce(
      (sum, item) => sum + getEffectiveConversionLocalCost(item, costs) / effectiveConversionFx,
      0
    ) +
    othersLocalTotal / effectiveConversionFx;
  const totalProjectCost = costPerTower * totalWTG;

  const paintingAreaItem = nonOtherStandardItems.find(
    (item) => String(item.name || "").trim().toLowerCase() === "material - painting area"
  );
  const paintingSystemItem = nonOtherStandardItems.find(
    (item) => String(item.name || "").trim().toLowerCase() === "material - painting system"
  );
  const paintingPricingSummaryEur = computePaintingSystemPricing({
    normalizedPainting: normalizedPaintingSystem,
    basePaintingAreaCost: paintingAreaItem
      ? getEffectiveConversionLocalCost(paintingAreaItem, costs) / effectiveConversionFx
      : 0,
    paintingSystemAdditionalCost: paintingSystemItem
      ? getEffectiveConversionLocalCost(paintingSystemItem, costs) / effectiveConversionFx
      : 0,
  });

  const computeFormStateTotals = (state: ModelFormState) => {
    const steelSum = state.steelMatrix.reduce((s, r) => s + calculateMatrixRowTotal(r).totalRowLandedEur, 0);
    const flangeSum = state.flangesMatrix.reduce((s, r) => s + calculateMatrixRowTotal(r, true).totalRowLandedEur, 0);
    const doorSum = state.doorFramesMatrix.reduce((s, r) => s + calculateMatrixRowTotal(r).totalRowLandedEur, 0);
    const internalsSum = state.internalsMatrix.reduce((s, r) => s + calculateInternalsRowTotal(r).totalRowLandedEur, 0);
    const directPerTowerEur = steelSum + flangeSum + doorSum + internalsSum;
    const fx =
      state.conversionCurrency === state.conversionTargetCurrency
        ? 1.0
        : state.conversionFxRate > 0
          ? state.conversionFxRate
          : 1.0;
    const stateOthersSum = (state.otherConversionLines || []).reduce(
      (sum, l) => sum + (Number(l.cost) || 0),
      0
    );
    const convPerTower =
      nonOtherStandardItems.reduce(
        (sum, item) => sum + getEffectiveConversionLocalCost(item, state.costs) / fx,
        0
      ) +
      stateOthersSum / fx;
    return {
      directPerTowerEur,
      conversionPerTower: convPerTower,
      totalPerTowerEur:
        state.conversionTargetCurrency === "EUR" ? directPerTowerEur + convPerTower : directPerTowerEur,
      conversionTargetCurrency: state.conversionTargetCurrency,
    };
  };

  const buildSerializedModelQuotes = (): Record<string, PortalSavedModelQuote> => {
    const currentSnap = captureCurrentFormState();
    const mergedStore: Record<string, ModelFormState> = {
      ...modelQuotesStore,
      [activeModelSpec.key]: currentSnap,
    };

    const result: Record<string, PortalSavedModelQuote> = {};
    for (const m of portalTowerModels) {
      const state =
        mergedStore[m.key] || buildDefaultFormStateForModel(m, data?.rfq?.modelQuotes?.[m.key]);
      const tots = computeFormStateTotals(state);
      result[m.key] = {
        modelKey: m.key,
        modelName: m.modelName,
        qty: m.qty,
        grossSteelPerTower: m.qty > 0 ? Math.round(state.grossSteel / m.qty) : state.grossSteel,
        scrapPct: state.scrapInput,
        conversionCurrency: state.conversionCurrency,
        conversionTargetCurrency: state.conversionTargetCurrency,
        conversionExchangeRate: state.conversionFxRate,
        steelContracts: serializeMatrixForDb(state.steelMatrix),
        flangesContracts: serializeMatrixForDb(state.flangesMatrix),
        doorFramesContracts: serializeMatrixForDb(state.doorFramesMatrix),
        internalsContracts: state.internalsMatrix.map((row) => ({
          component: row.component,
          subSpecs: row.subSpecs,
          contract: row.contract,
          baselinePrice: row.baselinePrice,
          towerManufacturerPrice: toNullableNum(row.towerManufacturerPrice ?? ""),
          currency: row.currency,
          contractIncoterm: row.contractIncoterm,
          exchangeRate: row.exchangeRate,
          logisticCost: row.logisticCost,
          deliveryIncoterm: row.deliveryIncoterm,
          handlingFeePct: row.handlingFeePct,
          antiDumpingPct: row.antiDumpingPct,
          tariffPct: row.tariffPct,
          quantity: row.quantity,
          comments: row.comments || "",
          subComponents: (row.subComponents || []).map((sc) => ({
            id: sc.id,
            name: sc.name,
            quantity: sc.quantity,
            unitPrice: sc.unitPrice,
            totalPrice: sc.totalPrice,
            comments: sc.comments || "",
          })),
        })),
        costs: state.costs,
        conversionComments: state.conversionComments,
        otherConversionLines: (state.otherConversionLines || []).map((ol) => ({
          id: ol.id,
          description: ol.description,
          cost: ol.cost,
          comments: ol.comments || "",
        })),
        directProcurementPerTowerEur: tots.directPerTowerEur,
        conversionPerTowerEur: tots.conversionPerTower,
        totalPerTowerEur: tots.totalPerTowerEur,
        totalModelEur: tots.totalPerTowerEur * m.qty,
      };
    }
    return result;
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!search.token) return false;
    setIsSavingDraft(true);
    try {
      const standardUpdates = standardConversionItems.map((item) => {
        const isBaseOther = String(item.name || "").trim().toUpperCase() === "OTHERS";
        const localVal = isBaseOther ? 0 : getEffectiveConversionLocalCost(item, costs);
        return {
          id: item.id,
          name: item.name,
          cost: localVal / effectiveConversionFx,
          comments: isBaseOther ? "" : conversionComments[item.id] || "",
          isDynamicOther: false,
        };
      });
      const dynamicOtherUpdates = otherConversionLines.map((ol, idx) => ({
        id: ol.id,
        name: ol.description.trim() || `Other Item ${idx + 1}`,
        cost: (Number(ol.cost) || 0) / effectiveConversionFx,
        comments: ol.comments || "",
        isDynamicOther: true,
      }));
      const updates = [...standardUpdates, ...dynamicOtherUpdates];

      const serializedModelQuotes = buildSerializedModelQuotes();
      const updatedStore: Record<string, ModelFormState> = {
        ...modelQuotesStore,
        [activeModelSpec.key]: captureCurrentFormState(),
      };
      setModelQuotesStore(updatedStore);

      const res = await saveDraftByToken({
        data: {
          token: search.token as string,
          supplierErpRef: supplierErpRef.trim() || null,
          grossSteelTonnage: effectiveGross,
          offeredIncoterm,
          hasDiscount,
          discountTerms,
          conversionCurrency,
          conversionTargetCurrency,
          conversionExchangeRate: effectiveConversionFx,
          submittedCopyEmail: submittedCopyEmail.trim() || undefined,
          quoteValidityDays: parseQuoteValidityDays(quoteValidityDaysInput),
          additionalCosts: sanitizeAdditionalCosts(additionalCosts, { keepEmpty: true }),
          proposedSchedule,
          steelContracts: serializeMatrixForDb(steelMatrix),
          flangesContracts: serializeMatrixForDb(flangesMatrix),
          doorFramesContracts: serializeMatrixForDb(doorFramesMatrix),
          internalsContracts: internalsMatrix.map((row) => ({
            component: row.component,
            subSpecs: row.subSpecs,
            contract: row.contract,
            baselinePrice: row.baselinePrice,
            towerManufacturerPrice: toNullableNum(row.towerManufacturerPrice ?? ""),
            currency: row.currency,
            contractIncoterm: row.contractIncoterm,
            exchangeRate: row.exchangeRate,
            logisticCost: row.logisticCost,
            deliveryIncoterm: row.deliveryIncoterm,
            hasNordexLogisticsAgreement: Boolean(row.hasNordexLogisticsAgreement),
            nordexLogisticsIncoterm: row.nordexLogisticsIncoterm ?? null,
            nordexLogisticsCostEur: Number(row.nordexLogisticsCostEur) || 0,
            handlingFeePct: row.handlingFeePct,
            antiDumpingPct: row.antiDumpingPct,
            tariffPct: row.tariffPct,
            quantity: row.quantity,
            comments: row.comments || "",
            subComponents: (row.subComponents || []).map((sc) => ({
              id: sc.id,
              name: sc.name,
              quantity: sc.quantity,
              unitPrice: sc.unitPrice,
              totalPrice: sc.totalPrice,
              comments: sc.comments || "",
            })),
          })),
          modelQuotes: serializedModelQuotes,
          conversionItems: updates,
        },
      });

      const savedIso = res?.draftSavedAt || new Date().toISOString();
      setDraftSavedAt(savedIso);
      setIsDirty(false);

      if (draftStorageKey && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(
            draftStorageKey,
            JSON.stringify({
              savedAt: savedIso,
              supplierErpRef,
              steelMatrix,
              flangesMatrix,
              doorFramesMatrix,
              internalsMatrix,
              costs,
              conversionComments,
              otherConversionLines,
              offeredIncoterm,
              activeModelKey: activeModelSpec.key,
              modelQuotesStore: updatedStore,
            })
          );
        } catch {
          // Ignore storage quota errors
        }
      }

      toast.success("Draft saved successfully", {
        description: isMultiModel
          ? `Progress saved for all ${portalTowerModels.length} tower models.`
          : "Your quotation progress is safely stored. You can return anytime via this link.",
      });
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not save draft";
      toast.error("Failed to save draft", { description: msg });
      return false;
    } finally {
      setIsSavingDraft(false);
    }
  };

  const navigateAwayFromPortal = () => {
    if (typeof window === "undefined") return;
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = "/";
    }
  };

  const handleRequestExit = () => {
    if (isDirty) {
      setExitDialogOpen(true);
    } else {
      navigateAwayFromPortal();
    }
  };

  const handleLeaveWithoutSaving = () => {
    setIsDirty(false);
    setExitDialogOpen(false);
    navigateAwayFromPortal();
  };

  const handleSaveAndLeave = async () => {
    const saved = await handleSaveDraft();
    if (saved) {
      setExitDialogOpen(false);
      navigateAwayFromPortal();
    }
  };

  const handleSubmit = async () => {
    if (!search.token) return;
    const parsedValidityDays = parseQuoteValidityDays(quoteValidityDaysInput);
    if (parsedValidityDays === null) {
      setQuoteValidityError(true);
      toast.error(
        `Please enter the quotation validity period (${MIN_QUOTE_VALIDITY_DAYS}–${MAX_QUOTE_VALIDITY_DAYS} days) before submitting.`
      );
      const validityEl = document.getElementById("quote-validity-days-input");
      if (validityEl instanceof HTMLInputElement) {
        validityEl.scrollIntoView({ behavior: "smooth", block: "center" });
        validityEl.focus();
      }
      return;
    }
    setQuoteValidityError(false);

    const hasNegative = Object.values(costs).some((c) => (Number(c) || 0) < 0);
    if (hasNegative) {
      alert("Manufacturing process costs cannot be negative.");
      return;
    }
    setIsSubmitting(true);
    try {
      const standardUpdates = standardConversionItems
        .filter((item) => String(item.name || "").trim().toUpperCase() !== "OTHERS")
        .map((item) => {
          const matchedCat = CONVERSION_CATEGORIES.find((cat) =>
            cat.items.some((ci) => ci.toLowerCase() === String(item.name || "").toLowerCase())
          );
          const localVal = getEffectiveConversionLocalCost(item, costs);
          return {
            id: item.id,
            name: item.name,
            category: matchedCat?.category || "Conversion",
            localCost: localVal,
            cost: localVal / effectiveConversionFx,
            comments: conversionComments[item.id] || "",
            isDynamicOther: false,
          };
        });
      const baseOtherItem = standardConversionItems.find(
        (item) => String(item.name || "").trim().toUpperCase() === "OTHERS"
      );
      const dynamicOtherUpdates = otherConversionLines.map((ol, idx) => {
        const localVal = Number(ol.cost) || 0;
        return {
          id: ol.id,
          name: ol.description.trim() || `OTHERS — Line ${idx + 1}`,
          category: "Others",
          localCost: localVal,
          cost: localVal / effectiveConversionFx,
          comments: ol.comments || "",
          isDynamicOther: true,
        };
      });
      const updates = [
        ...standardUpdates,
        ...(baseOtherItem && dynamicOtherUpdates.length === 0
          ? [
            {
              id: baseOtherItem.id,
              name: baseOtherItem.name,
              category: "Others",
              localCost: 0,
              cost: 0,
              comments: "",
              isDynamicOther: false,
            },
          ]
          : []),
        ...dynamicOtherUpdates,
      ];

      // All direct procurement matrices are entered at Single-Tower (1 WTG) level and auto-scaled by model qty
      const serializedModelQuotes = buildSerializedModelQuotes();
      const directProcurementPerTowerEur =
        steelMatrixSummary.totalLanded +
        flangesMatrixSummary.totalLanded +
        doorFramesMatrixSummary.totalLanded +
        internalsMatrixSummary.totalLanded;
      const grandProjectEur = isMultiModel
        ? Object.values(serializedModelQuotes).reduce((sum, mq) => sum + (Number(mq.totalModelEur) || 0), 0)
        : (directProcurementPerTowerEur + costPerTower) * totalWTG;
      const grandPerTowerEur = totalWTG > 0 ? grandProjectEur / totalWTG : directProcurementPerTowerEur + costPerTower;

      if (proposedSchedule?.status === "proposed") {
        const schedCheck = validateScheduleProposal(proposedSchedule);
        if (!schedCheck.valid) {
          toast.error("Please fix your proposed production schedule", {
            description: schedCheck.error,
          });
          setIsSubmitting(false);
          return;
        }
      }

      const unjustifiedInternals = findUnjustifiedInternalsDeviations(internalsMatrix);
      if (unjustifiedInternals.length > 0) {
        setExpandedContracts((prev) => ({ ...prev, internals: true }));
        toast.error("Price deviation justification required in 4. Tower Internals", {
          description: `Please briefly explain the Tower Manufacturer Price deviation in Comments for: ${unjustifiedInternals.join(", ")}.`,
        });
        setIsSubmitting(false);
        return;
      }

      const receipt = await submitQuoteByToken({
        data: {
          token: search.token as string,
          supplierErpRef: supplierErpRef.trim() || null,
          netSteelTonnage: netSteel,
          scrapPct: parseFloat(displayScrap || "3") || 3,
          grossSteelTonnage: effectiveGross,
          sapProjectCode: tcoData?.sapCode || null,
          milestone: "M1 - Quotation",
          towerVariant: rfq?.variantLabel || tcoSpecs?.towerVariant || null,
          drawingNoIec: activeModelSpec.drawingNoIec ?? null,
          drawingNoDibt: activeModelSpec.drawingNoDibt ?? null,
          drawingRevision: activeModelSpec.drawingRevision ?? null,
          flangeCurrency: flangesMatrix[0]?.currency || flangeCurrency,
          flangeExchangeRate:
            Number(flangesMatrix[0]?.exchangeRate) > 0
              ? Number(flangesMatrix[0]?.exchangeRate)
              : flangeFxRate,
          offeredIncoterm,
          hasDiscount,
          discountTerms,
          steelTariff:
            steelMatrix[0]?.tariffPct !== undefined && steelMatrix[0]?.tariffPct !== ""
              ? `${steelMatrix[0].tariffPct}%`
              : steelTariff,
          conversionCurrency,
          conversionTargetCurrency,
          conversionExchangeRate: effectiveConversionFx,
          submittedCopyEmail: submittedCopyEmail.trim() || undefined,
          quoteValidityDays: parsedValidityDays,
          additionalCosts: sanitizeAdditionalCosts(additionalCosts),
          proposedSchedule,
          steelContracts: serializeMatrixForDb(steelMatrix),
          flangesContracts: serializeMatrixForDb(flangesMatrix),
          doorFramesContracts: serializeMatrixForDb(doorFramesMatrix),
          doorFrameDirectives: {
            securityDoorLock: tcoSpecs?.doorLock || "Heavy-Duty Security 3-Point Lock",
            openDoorDetection: tcoSpecs?.openDoorDetection || "Microswitch wired to bottom cabinet SCADA",
            corrosionProtection: normalizedPaintingSystem.displayLabel,
          },
          internalsContracts: internalsMatrix.map((row) => ({
            component: row.component,
            subSpecs: row.subSpecs,
            contract: row.contract,
            baselinePrice: row.baselinePrice,
            towerManufacturerPrice: toNullableNum(row.towerManufacturerPrice ?? ""),
            currency: row.currency,
            contractIncoterm: row.contractIncoterm,
            exchangeRate: row.exchangeRate,
            logisticCost: row.logisticCost,
            deliveryIncoterm: row.deliveryIncoterm,
            hasNordexLogisticsAgreement: Boolean(row.hasNordexLogisticsAgreement),
            nordexLogisticsIncoterm: row.nordexLogisticsIncoterm ?? null,
            nordexLogisticsCostEur: Number(row.nordexLogisticsCostEur) || 0,
            handlingFeePct: row.handlingFeePct,
            antiDumpingPct: row.antiDumpingPct,
            tariffPct: row.tariffPct,
            quantity: row.quantity,
            comments: row.comments || "",
            subComponents: (row.subComponents || []).map((sc) => ({
              id: sc.id,
              name: sc.name,
              quantity: sc.quantity,
              unitPrice: sc.unitPrice,
              totalPrice: sc.totalPrice,
              comments: sc.comments || "",
            })),
          })),
          modelQuotes: serializedModelQuotes,
          tcoRows: tcoRows.map((tr) => ({
            category: tr.category,
            parameter: tr.parameter,
            specification: tr.specification,
            impact: tr.impact,
          })),
          consolidatedTotals: consolidatedCurrencyTotals,
          conversionTotalLocalPerTower: totalLocalPerTower,
          conversionTotalPerTower: costPerTower,
          conversionTotalProject: totalProjectCost,
          grandTotalPerTowerEur: grandPerTowerEur,
          grandTotalProjectEur: grandProjectEur,
          conversionItems: updates,
        },
      });
      setIsDirty(false);
      if (draftStorageKey && typeof window !== "undefined") {
        try {
          window.localStorage.removeItem(draftStorageKey);
        } catch {
          // Ignore
        }
      }
      setSubmitReceipt(receipt);
      setSuccess(true);
    } catch (e: any) {
      alert("Error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const directBuyTotal = (bomItems || []).reduce((sum: number, item: any) => sum + (Number(item.totalPrice) || 0), 0);
  const handlingFeeRate = Number(rfq?.handlingFeeRate) || 0.02;
  const handlingFeeTotal = directBuyTotal * handlingFeeRate;
  const towerCostPerTower = directBuyTotal + handlingFeeTotal + costPerTower;
  const transportCost = Number(rfq?.towerTransportCost) || 0;
  const totalLandedCostPerTower = towerCostPerTower + transportCost;

  const steelAllocations: Array<any> = Array.isArray(rfq?.steelContracts) && rfq.steelContracts.length > 0
    ? rfq.steelContracts
    : [
      {
        id: "primary-steel",
        supplierName: rfq?.steelProvider || "Ilsenburger",
        contractId: rfq?.steelContract || "65568ed5-c758-47a1-bd1a-e513e638aba7",
        allocatedQty: netSteel,
        portOfEntry: rfq?.steelPortOfEntry || "Rotterdam / Bilbao Port",
        logisticCost: Number(rfq?.steelLogisticCost ?? 200),
        incoterm: rfq?.steelIncoterm || "CIP",
        handlingFeeRate: Number(rfq?.steelHandlingFeeRate ?? 0.02),
        antiDumping: Number(rfq?.steelAntiDumping ?? 0),
      },
    ];
  const primarySteelContractDetails = (steelContractsDB || []).find(
    (c: any) => c.id === steelAllocations[0]?.contractId || c.contractName === steelAllocations[0]?.contractId || (steelAllocations[0]?.supplierName && c.supplierName === steelAllocations[0]?.supplierName)
  ) || (steelContractsDB?.[0]);
  const primaryBaseRate = Number(primarySteelContractDetails?.currencies?.find((p: any) => !p.type || p.type === "Base Price")?.basePrice ?? primarySteelContractDetails?.currencies?.[0]?.basePrice ?? 900);

  const steelSurchargeBreakdownMap = useMemo<Record<string, SurchargeBreakdownItem[]>>(() => {
    const map: Record<string, SurchargeBreakdownItem[]> = {};
    for (const sc of steelContractsDB || []) {
      const items: SurchargeBreakdownItem[] = [];
      if (Array.isArray(sc.surcharges)) {
        for (const s of sc.surcharges) {
          const amt = Number(s.amount) || 0;
          if (amt <= 0) continue;
          const label = (s.description || s.type || "Surcharge").trim();
          items.push({ label, amount: amt, currency: s.currency || "EUR" });
        }
      }
      if (items.length > 0) {
        if (sc.contractName) {
          map[String(sc.contractName).trim()] = items;
          map[String(sc.contractName).trim().toLowerCase()] = items;
        }
        if (sc.id) {
          map[String(sc.id).trim()] = items;
          map[String(sc.id).trim().toLowerCase()] = items;
        }
      }
    }
    return map;
  }, [steelContractsDB]);

  const steelMatrixSummary = useMemo(() => {
    let totalQty = 0;
    let totalLanded = 0;
    steelMatrix.forEach((r) => {
      const calc = calculateMatrixRowTotal(r);
      totalQty += Number(r.quantity) || 0;
      totalLanded += calc.totalRowLandedEur;
    });
    return {
      totalQty,
      totalLanded,
      weightedDap: totalQty > 0 ? totalLanded / totalQty : 0,
    };
  }, [steelMatrix]);
  const steelEstimatedCost = Math.round(steelMatrixSummary.totalLanded > 0 ? steelMatrixSummary.totalLanded : effectiveGross * primaryBaseRate);

  const flangesAllocations: Array<any> = Array.isArray(rfq?.flangesContracts) && rfq.flangesContracts.length > 0
    ? rfq.flangesContracts
    : [
      {
        id: "primary-flanges",
        supplierName: rfq?.flangesProvider || "Wuxi Paike New Materials Technology Co., Ltd",
        contractId: rfq?.flangesContract || "dcea65a7-f702-4c66-a16d-5b2c10c641bc",
        allocatedQty: totalWTG,
      },
    ];

  const flangesMatrixSummary = useMemo(() => {
    let totalQty = 0;
    let totalLanded = 0;
    flangesMatrix.forEach((r) => {
      const calc = calculateMatrixRowTotal(r, true);
      totalQty += Number(r.quantity) || 0;
      totalLanded += calc.totalRowLandedEur;
    });
    return {
      totalQty,
      totalLanded,
      weightedDap: totalQty > 0 ? totalLanded / totalQty : 0,
    };
  }, [flangesMatrix]);
  const flangesEstimatedCost = Math.round(flangesMatrixSummary.totalLanded > 0 ? flangesMatrixSummary.totalLanded : totalWTG * 51000);

  const doorFramesAllocations: Array<any> = Array.isArray(rfq?.doorFramesContracts) && rfq.doorFramesContracts.length > 0
    ? rfq.doorFramesContracts
    : [
      {
        id: "primary-doorframes",
        supplierName: rfq?.doorFramesProvider || "Mock Door Frames Supplier",
        contractId: rfq?.doorFramesContract || "8cc7d608-c067-4915-92a9-be4b01b90125",
        allocatedQty: totalWTG,
      },
    ];

  const doorFramesMatrixSummary = useMemo(() => {
    let totalQty = 0;
    let totalLanded = 0;
    doorFramesMatrix.forEach((r) => {
      const calc = calculateMatrixRowTotal(r);
      totalQty += Number(r.quantity) || 0;
      totalLanded += calc.totalRowLandedEur;
    });
    return {
      totalQty,
      totalLanded,
      weightedDap: totalQty > 0 ? totalLanded / totalQty : 0,
    };
  }, [doorFramesMatrix]);
  const doorFramesEstimatedCost = Math.round(doorFramesMatrixSummary.totalLanded > 0 ? doorFramesMatrixSummary.totalLanded : totalWTG * 4);

  const internalsMatrixSummary = useMemo(() => {
    let totalQty = 0;
    let totalLanded = 0;
    const calculatedRows = internalsMatrix.map((r) => {
      const calc = calculateInternalsRowTotal(r);
      totalQty += Number(r.quantity) || 0;
      totalLanded += calc.totalRowLandedEur;
      return { ...r, calc };
    });
    return { calculatedRows, totalQty, totalLanded };
  }, [internalsMatrix]);

  const multiModelBreakdown = useMemo(() => {
    const activeDirectEur =
      steelMatrixSummary.totalLanded +
      flangesMatrixSummary.totalLanded +
      doorFramesMatrixSummary.totalLanded +
      internalsMatrixSummary.totalLanded;

    return portalTowerModels.map((m) => {
      if (m.key === activeModelSpec.key) {
        const perTower =
          conversionTargetCurrency === "EUR" ? activeDirectEur + costPerTower : activeDirectEur;
        return {
          key: m.key,
          modelName: m.modelName,
          shortLabel: m.shortLabel,
          qty: m.qty,
          drawingNoIec: m.drawingNoIec ?? null,
          drawingNoDibt: m.drawingNoDibt ?? null,
          drawingRevision: m.drawingRevision ?? null,
          directPerTowerEur: activeDirectEur,
          conversionPerTower: costPerTower,
          conversionCurrency: conversionTargetCurrency,
          totalPerTowerEur: perTower,
          totalModelEur: perTower * m.qty,
          isConfigured: costPerTower > 0 || activeDirectEur > 0,
        };
      }
      const stored =
        modelQuotesStore[m.key] ||
        buildDefaultFormStateForModel(m, data?.rfq?.modelQuotes?.[m.key]);
      const tots = computeFormStateTotals(stored);
      return {
        key: m.key,
        modelName: m.modelName,
        shortLabel: m.shortLabel,
        qty: m.qty,
        drawingNoIec: m.drawingNoIec ?? null,
        drawingNoDibt: m.drawingNoDibt ?? null,
        drawingRevision: m.drawingRevision ?? null,
        directPerTowerEur: tots.directPerTowerEur,
        conversionPerTower: tots.conversionPerTower,
        conversionCurrency: tots.conversionTargetCurrency,
        totalPerTowerEur: tots.totalPerTowerEur,
        totalModelEur: tots.totalPerTowerEur * m.qty,
        isConfigured: tots.conversionPerTower > 0 || Boolean(modelQuotesStore[m.key]) || Boolean(data?.rfq?.modelQuotes?.[m.key]),
      };
    });
  }, [
    portalTowerModels,
    activeModelSpec.key,
    steelMatrixSummary.totalLanded,
    flangesMatrixSummary.totalLanded,
    doorFramesMatrixSummary.totalLanded,
    internalsMatrixSummary.totalLanded,
    costPerTower,
    conversionTargetCurrency,
    modelQuotesStore,
    data?.rfq?.modelQuotes,
  ]);

  const additionalCostsSummary = useMemo(
    () => summarizeAdditionalCosts(additionalCosts, totalWTG),
    [additionalCosts, totalWTG]
  );

  const consolidatedCurrencyTotals = useMemo(() => {
    const additionalLogisticsPerTowerEur = additionalCostsSummary.logisticsPerTower;
    const additionalLogisticsProjectEur = additionalCostsSummary.logisticsPerProject;

    if (isMultiModel && conversionTargetCurrency === "EUR") {
      const grandTotalProject =
        multiModelBreakdown.reduce((s, row) => s + row.totalModelEur, 0) +
        additionalLogisticsProjectEur;
      const grandTotalPerTower = totalWTG > 0 ? grandTotalProject / totalWTG : 0;
      return [
        {
          currency: "EUR",
          symbol: "€",
          totalPerTower: grandTotalPerTower,
          totalProject: grandTotalProject,
        },
      ];
    }

    // All direct procurement matrices are single-tower (1 WTG) and auto-scaled by totalWTG
    const directProcurementPerTowerEur =
      steelMatrixSummary.totalLanded +
      flangesMatrixSummary.totalLanded +
      doorFramesMatrixSummary.totalLanded +
      internalsMatrixSummary.totalLanded;
    const directProcurementProjectEur = directProcurementPerTowerEur * activeModelQty;

    if (conversionTargetCurrency === "EUR") {
      const grandTotalPerTower =
        directProcurementPerTowerEur + costPerTower + additionalLogisticsPerTowerEur;
      const grandTotalProject = grandTotalPerTower * activeModelQty;
      return [
        {
          currency: "EUR",
          symbol: "€",
          totalPerTower: grandTotalPerTower,
          totalProject: grandTotalProject,
        },
      ];
    }

    return [
      {
        currency: "EUR",
        symbol: "€",
        totalPerTower: directProcurementPerTowerEur + additionalLogisticsPerTowerEur,
        totalProject: directProcurementProjectEur + additionalLogisticsPerTowerEur * activeModelQty,
      },
      {
        currency: conversionTargetCurrency,
        symbol: targetSymbol,
        totalPerTower: costPerTower,
        totalProject: costPerTower * activeModelQty,
      },
    ];
  }, [
    isMultiModel,
    multiModelBreakdown,
    steelMatrixSummary.totalLanded,
    flangesMatrixSummary.totalLanded,
    doorFramesMatrixSummary.totalLanded,
    internalsMatrixSummary.totalLanded,
    conversionTargetCurrency,
    targetSymbol,
    costPerTower,
    totalWTG,
    activeModelQty,
  ]);

  const internalsAllocations: Array<any> = Array.isArray(rfq?.internalsContracts) && rfq.internalsContracts.length > 0
    ? rfq.internalsContracts
    : [
      {
        id: "primary-internals",
        supplierName: rfq?.internalsProvider || "Lynxeo",
        contractId: rfq?.internalsContract || "CTR-2027-LYNXEO-01",
        allocatedQty: totalWTG,
      },
    ];

  const internalsMfrComponents = useMemo(() => {
    const fromBom = (bomItems || []).filter(
      (b: any) =>
        b.type === "internals" ||
        b.type === "extra" ||
        (!["steel", "flanges", "door_frame"].includes(b.type) && b.name)
    );
    if (fromBom.length > 0) return fromBom;

    return [
      { id: "int-1", name: "Internal Lift (Elevator)", qty: totalWTG, unit: "unit", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-2", name: "Service Platforms", qty: totalWTG * 3, unit: "platforms", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-3", name: "Aluminum Ladders & Fall Arrest Rail", qty: totalWTG * 5, unit: "sections", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-4", name: "Electrical Cables & Busbars (LV / Control)", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-5", name: "Aviation Lights & Flange Glands", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
      { id: "int-6", name: "Grounding & Lightning Protection Down-conductors", qty: totalWTG, unit: "sets", destination: "Tower Manufacturer", unitPrice: 0 },
    ];
  }, [bomItems, totalWTG]);

  const formattedDraftTime = draftSavedAt
    ? new Date(draftSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="min-h-screen bg-muted/20 pb-20">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-4 px-6 shadow-md">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold !text-white text-white tracking-tight">Nordex Partner Portal</h1>
            {isDirty ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-amber-400/20 text-amber-100 border border-amber-300/40 rounded-full px-2.5 py-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
                Unsaved changes
              </span>
            ) : formattedDraftTime ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium bg-emerald-400/20 text-emerald-100 border border-emerald-300/35 rounded-full px-2.5 py-0.5">
                <CheckCircle2 className="w-3 h-3 text-emerald-200" />
                Draft saved {formattedDraftTime}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {rfq.tokenExpiresAt && (
              <span
                title="RFQ portal link expiration date (extensions require Nordex GSM approval)"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium bg-white/10 text-white/90 border border-white/20 rounded-md px-2.5 py-1.5"
              >
                <Clock className="w-3.5 h-3.5 text-blue-200" />
                Valid until {String(rfq.tokenExpiresAt).slice(0, 10)}
              </span>
            )}
            {extensionRequestedLocal ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold bg-amber-400/20 text-amber-100 border border-amber-300/40 rounded-md px-2.5 py-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-200" />
                Extension Requested (Pending GSM)
              </span>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setExtensionModalOpen(true)}
                className="h-9 bg-white/10 hover:bg-white/20 text-white border-white/25 text-xs font-semibold"
              >
                <Clock className="w-3.5 h-3.5 mr-1.5" />
                Request Extension
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSaveDraft}
              disabled={isSavingDraft || isSubmitting}
              className="h-9 bg-white/10 hover:bg-white/20 text-white border-white/25 text-xs font-semibold"
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              {isSavingDraft ? "Saving..." : "Save Draft"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleRequestExit}
              className="h-9 text-white/85 hover:text-white hover:bg-white/15 text-xs font-semibold"
              title="Leave portal"
            >
              <LogOut className="w-3.5 h-3.5 mr-1.5" />
              Exit
            </Button>
            <div className="bg-white/10 border border-white/20 rounded-lg px-3.5 py-1.5 text-right backdrop-blur-xs">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-white/75 block">
                Manufacturing Partner
              </span>
              <span className="font-bold text-white text-sm tracking-tight block">
                {rfq.manufacturerName}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-5xl mx-auto mt-6 px-4 space-y-6">
        {isTcsHybridModelName(activeModelSpec.modelName || rfq.model) && (
          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 flex items-start gap-3 text-xs text-blue-950 dark:text-blue-200">
            <Info className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0D3A6B] dark:text-blue-300">
                TCS Hybrid Concrete/Steel Tower — Steel Section Scope Only
              </p>
              <p className="mt-0.5 opacity-90">
                This RFQ covers exclusively the <strong>steel upper tower section</strong> of the hybrid tower using the standard Nordex RFQ layout. Components that do not apply to TCS steel scope are marked <strong>&ldquo;Not required&rdquo;</strong> and excluded from totals.
              </p>
            </div>
          </div>
        )}
        {/* Project Information - 5 Executive KPI Blocks (including Supplier ERP Reference next to Offer ID) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* 1. Offer ID */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Offer ID
            </span>
            <div className="mt-1.5">
              <span className="font-mono font-bold text-sm text-primary block break-words" title={rfq.id}>
                {rfq.id}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                Official RFQ Tender
              </span>
            </div>
          </div>

          {/* 2. Supplier ERP Reference (Editable by Tower Manufacturer) */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-[#0D3A6B]/30 dark:border-blue-500/30 p-3.5 shadow-xs flex flex-col justify-between">
            <label
              htmlFor="supplier-erp-ref-input"
              className="text-[10.5px] uppercase font-semibold text-[#0D3A6B] dark:text-blue-400 tracking-wider block"
            >
              Supplier ERP Ref.
            </label>
            <div className="mt-1.5">
              <Input
                id="supplier-erp-ref-input"
                type="text"
                value={supplierErpRef}
                onChange={(e) => {
                  setIsDirty(true);
                  setSupplierErpRef(e.target.value);
                }}
                placeholder="ERP Ref."
                className="h-7.5 px-2 text-xs font-mono font-semibold bg-background border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B]"
              />
              <span className="text-[9.5px] text-muted-foreground block mt-0.5">
                Optional internal ID
              </span>
            </div>
          </div>

          {/* 3. Project ID / SAP */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Project ID / SAP
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-sm text-foreground block break-words leading-snug" title={rfq.project}>
                {rfq.project}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground block mt-0.5 break-words">
                SAP: {tcoData?.projectKey || `PRJ-${(rfq.project || "NDX").replace(/\s+/g, "").substring(0, 5).toUpperCase()}-01`}
              </span>
            </div>
          </div>

          {/* 4. Tower Type (Full untruncated tower name) */}
          <div className="sm:col-span-2 lg:col-span-4 bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Tower Type
            </span>
            <div className="mt-1.5">
              <span
                className="font-bold text-xs text-foreground block whitespace-normal break-words leading-snug"
                title={isMultiModel ? portalTowerModels.map((m) => `${m.modelName} (${m.qty})`).join(" • ") : rfq.model}
              >
                {isMultiModel
                  ? portalTowerModels.map((m) => `${m.modelName} (${m.qty})`).join(" • ")
                  : rfq.model}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-1 whitespace-normal break-words leading-snug">
                {isMultiModel
                  ? `${portalTowerModels.length} Tower Models`
                  : activeModelSpec.drawingNoIec || activeModelSpec.drawingNoDibt
                    ? `Drw: ${activeModelSpec.drawingNoIec || activeModelSpec.drawingNoDibt}${activeModelSpec.drawingRevision ? ` (${activeModelSpec.drawingRevision})` : ""}`
                    : tcoSpecs?.towerVariant
                      ? `Variant ${tcoSpecs.towerVariant}`
                      : "Drw: TBD / Pending"}
              </span>
            </div>
          </div>

          {/* 6. Tower Quantity */}
          <div className="lg:col-span-2 bg-card rounded-xl border border-primary/25 bg-primary/5 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-primary tracking-wider block">
              Tower Quantity
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-base text-primary font-mono block">
                {totalWTG} {totalWTG === 1 ? "Tower" : "Towers"}
              </span>
              <span className="text-[10px] text-primary/80 font-medium block mt-0.5">
                {isMultiModel
                  ? `Across ${portalTowerModels.length} models`
                  : `Auto-scaled ×${totalWTG} WTG`}
              </span>
            </div>
          </div>
        </div>

        {/* Official Engineering Drawing Reference Strip (Synced from VEGA Tower Catalog / Teamcenter) */}
        {(() => {
          const hasIec = Boolean(activeModelSpec.drawingNoIec);
          const hasDibt = Boolean(activeModelSpec.drawingNoDibt);
          const hasAnyDrawing = hasIec || hasDibt;
          return (
            <div
              className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs ${hasAnyDrawing
                  ? "bg-card border-border/80"
                  : "bg-amber-50/70 dark:bg-amber-950/20 border-amber-500/35"
                }`}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <FileText className={`w-3.5 h-3.5 ${hasAnyDrawing ? "text-[#0D3A6B] dark:text-blue-400" : "text-amber-600"}`} />
                  <span>Main Drawing Ref.{isMultiModel ? ` (${activeModelSpec.shortLabel})` : ""}:</span>
                </div>

                {hasAnyDrawing ? (
                  <>
                    {hasIec && (
                      <span className="inline-flex items-center gap-1.5 bg-muted/60 border border-border rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                        <span className="text-[9.5px] font-sans uppercase text-muted-foreground font-bold">IEC</span>
                        {activeModelSpec.drawingNoIec}
                      </span>
                    )}
                    {hasDibt && (
                      <span className="inline-flex items-center gap-1.5 bg-muted/60 border border-border rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                        <span className="text-[9.5px] font-sans uppercase text-muted-foreground font-bold">DIBt</span>
                        {activeModelSpec.drawingNoDibt}
                      </span>
                    )}
                    {activeModelSpec.drawingRevision && (
                      <span className="text-[11px] text-muted-foreground font-mono">
                        Rev. <strong className="text-foreground">{activeModelSpec.drawingRevision}</strong>
                      </span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-800 dark:text-amber-300 font-medium text-[11.5px]">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    TBD / Pending final drawing release in Teamcenter
                  </span>
                )}
              </div>

              {activeModelSpec.towerStatusLabel && (
                <Badge
                  variant="outline"
                  className="text-[10.5px] font-semibold bg-primary/5 text-primary border-primary/25"
                >
                  {activeModelSpec.towerStatusLabel}
                </Badge>
              )}
            </div>
          );
        })()}

        {/* Project Planning Timeline & Weekly Schedule (CW) */}
        <PlanningTimelineChart
          schedule={data.planningSchedule}
          projectName={rfq.project}
          manufacturerName={rfq.manufacturerName}
          towerCount={totalWTG}
          towerModel={rfq.model}
          activeTowerModel={isMultiModel ? activeModelSpec.modelName : null}
          onSelectTowerModel={isMultiModel ? handleSwitchModel : undefined}
          editable={rfq.status !== "Cotizado" && rfq.status !== "Adjudicado"}
          proposal={proposedSchedule}
          onProposalChange={(next) => {
            setIsDirty(true);
            setProposedSchedule(next);
          }}
        />

        {/* Scoped Cost Deviation Mode Banner (when Conversion / VP unlocked specific components only) */}
        {isScopedDeviationMode && unlockedEditScopes && (
          <div className="rounded-xl border-2 border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/30 p-4 space-y-2 text-xs shadow-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 uppercase tracking-wider">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>
                  {activeDeviation?.isPostAward
                    ? "Post-Award Scoped Cost Deviation (VP Authorized)"
                    : "Scoped Cost Deviation Mode"}
                </span>
              </div>
              {activeDeviation && (
                <Badge variant="outline" className="font-mono text-[10px] border-amber-500/40 bg-background">
                  {activeDeviation.id}
                </Badge>
              )}
            </div>
            <p className="text-amber-900/90 dark:text-amber-200/90">
              Only the component(s) listed below are unlocked for revision. All other sections remain locked in read-only mode to preserve the previously agreed quotation baseline.
            </p>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase text-amber-800 dark:text-amber-300">
                Authorized to Edit:
              </span>
              {unlockedEditScopes.map((scope) => (
                <Badge
                  key={scope}
                  className="bg-[#0D3A6B] text-white text-[10.5px] font-mono h-5 px-2"
                >
                  {formatDeviationScopeLabel(scope)}
                </Badge>
              ))}
            </div>
            {activeDeviation?.conversionJustification && (
              <div className="text-[11px] text-amber-900/80 dark:text-amber-200/80 italic">
                Nordex Note: &ldquo;{activeDeviation.conversionJustification}&rdquo;
              </div>
            )}
          </div>
        )}

        {/* General Single-Tower Quotation Notice */}
        <div className="flex items-center gap-2.5 rounded-lg border border-[#0D3A6B]/20 bg-blue-50/50 dark:bg-blue-950/25 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200">
          <Info className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
          <span>
            <strong className="text-foreground">Single-Tower Quotation:</strong> Enter pricing and quantities for{" "}
            <strong className="text-foreground">1 single tower</strong> across all sections below. VEGA automatically calculates the total for the{" "}
            <strong className="text-foreground">
              {totalWTG} requested {totalWTG === 1 ? "tower" : "towers"}
            </strong>{" "}
            in the summary at the bottom.
          </span>
        </div>

        {/* Compact Inline Model Tabs (Only when project has >1 tower model) */}
        {isMultiModel && (
          <div className="flex flex-wrap items-center gap-2">
            {multiModelBreakdown.map((m) => {
              const isActive = m.key === activeModelSpec.key;
              const tabDrw = m.drawingNoIec || m.drawingNoDibt;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => handleSwitchModel(m.key)}
                  className={`px-3.5 py-1.5 rounded-lg border text-xs font-bold text-left whitespace-normal break-words transition-all cursor-pointer flex items-center gap-2 ${isActive
                      ? "bg-[#0D3A6B] text-white border-[#0D3A6B] shadow-xs"
                      : "bg-card hover:bg-muted/50 text-foreground border-border/80"
                    }`}
                  title={m.modelName}
                >
                  <span>{m.modelName}</span>
                  <span
                    className={`font-mono text-[10px] font-medium px-1.5 py-0.5 rounded ${isActive
                        ? "bg-white/15 text-blue-100"
                        : tabDrw
                          ? "bg-muted text-muted-foreground"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                  >
                    {tabDrw || "TBD"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* 5 CONTRACT & CONVERSION SECTIONS (FULL-WIDTH ACCORDION) */}
        <div className="space-y-3">
          {/* Quick Expand / Collapse Controls */}
          <div className="flex items-center justify-between text-xs text-muted-foreground px-1 pb-1">
            <span>Direct buy & conversion contracts ({expandedCount}/6 expanded)</span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={expandAll}
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Expand all
              </Button>
              <span className="text-muted-foreground/30">•</span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={collapseAll}
                className="h-6 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Collapse all
              </Button>
            </div>
          </div>

          {/* 1. STEEL PLATES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("steel")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.steel ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" /> 1. STEEL PLATES CONTRACT
                </span>
                {isScopedDeviationMode && !canEditSteel && (
                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.steel && (
              <div className={`p-4 pt-4 space-y-6 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditSteel ? "pointer-events-none opacity-60 select-none" : ""}`}>
                {/* 1. Scrap & Material Flow Visualizer */}
                <div className="bg-card rounded-xl border border-border/70 p-3 shadow-xs">
                  <div className="flex flex-col sm:flex-row items-center justify-start gap-3 sm:gap-4 flex-wrap">
                    {/* Left: Net Weight */}
                    <div className="bg-muted/30 rounded-lg py-2 px-3.5 border border-border/50 min-w-[210px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Net Steel Weight ({activeModelQty > 1 ? `${activeModelQty} WTG Total` : "1 Tower"})
                        </span>
                        <span className="text-[9.5px] text-muted-foreground/80">Nordex MTF</span>
                      </div>
                      <div className="font-mono font-bold text-base text-foreground mt-0.5">
                        {netSteel.toLocaleString(undefined, { maximumFractionDigits: 1 })}{" "}
                        <span className="text-xs font-sans font-normal text-muted-foreground">t Net</span>
                      </div>
                      {isMtfSteelMissing ? (
                        <div className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>MTF Steel Weight Missing</span>
                        </div>
                      ) : activeModelQty > 1 && netSteel > 0 ? (
                        <div className="text-[10.5px] text-muted-foreground font-mono mt-0.5">
                          Per tower: {(netSteel / activeModelQty).toLocaleString(undefined, { maximumFractionDigits: 1 })} t Net
                        </div>
                      ) : null}
                    </div>

                    {/* Middle: Scrap Flow Connector */}
                    <div className="flex items-center justify-center shrink-0">
                      {isGrossBelowMin ? (
                        <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 px-3 py-1 rounded-full text-xs font-mono font-semibold whitespace-nowrap">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                          <span>Min: {netSteel.toLocaleString()} t (Gross &ge; Net)</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 bg-primary/10 border border-primary/25 text-primary px-3 py-1 rounded-full text-xs font-mono font-bold whitespace-nowrap">
                          <ArrowRight className="w-3.5 h-3.5" />
                          <span>
                            +{displayScrap}% Scrap (+{displayDiff.toLocaleString()} t)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Right: Gross Weight (Editable by Tower Manufacturer) */}
                    <div className="bg-primary/5 rounded-lg py-2 px-3.5 border border-primary/25 min-w-[260px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                          Gross Steel Required ({activeModelQty > 1 ? `${activeModelQty} WTG Total` : "1 Tower"})
                        </span>
                        <span className="text-[9.5px] text-primary/80">Tower manufacturer</span>
                      </div>

                      <div className="mt-1 flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={netSteel}
                            value={grossInput}
                            onChange={(e) => handleGrossInputChange(e.target.value)}
                            onBlur={handleGrossInputBlur}
                            onKeyDown={(e) => {
                              if (e.key === "-" || e.key === "e") e.preventDefault();
                            }}
                            className={`h-7.5 w-24 font-mono font-bold text-sm bg-background px-2 transition-colors ${isGrossBelowMin
                                ? "text-amber-600 border-amber-500 focus:border-amber-600 focus:ring-1 focus:ring-amber-500"
                                : "text-primary border-primary/40 focus:border-primary"
                              }`}
                          />
                          <span className="font-mono font-bold text-xs text-primary">t Gross</span>
                        </div>
                        {Math.abs(parseFloat(displayScrap || "0") - 3.0) >= 0.05 && (
                          <button
                            type="button"
                            onClick={resetToSuggestedScrap}
                            className="text-[10px] text-primary hover:underline font-mono ml-auto"
                            title="Reset to 3.0% suggested default"
                          >
                            Reset (3%)
                          </button>
                        )}
                      </div>
                      {activeModelQty > 1 && effectiveGross > 0 && (
                        <div className="text-[10.5px] text-primary/80 font-mono mt-1">
                          Per tower: {(effectiveGross / activeModelQty).toLocaleString(undefined, { maximumFractionDigits: 1 })} t Gross
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 2. Direct Procurement Matrix (Fix Nordex / Fix Supplier) — CPT & Editable FX for Steel Mills */}
                <CommodityProcurementMatrix
                  title={isMultiModel ? `Contract Details — ${activeModelSpec.shortLabel}` : "Contract Details"}
                  unitLabel="Tn"
                  logisticUnitLabel="€/TN"
                  targetQuantity={activeModelQty > 0 ? Math.round(effectiveGross / activeModelQty) : effectiveGross}
                  totalTowers={activeModelQty}
                  allowCpt
                  editableExchangeRate
                  surchargeBreakdownByContract={steelSurchargeBreakdownMap}
                  rows={steelMatrix}
                  onUpdateRow={(id, field, val) => updateMatrixRow(setSteelMatrix, id, field, val)}
                  onAddRow={() => addMatrixRow(setSteelMatrix, "USD")}
                  onDeleteRow={(id) => deleteMatrixRow(setSteelMatrix, id)}
                />
              </div>
            )}
          </div>

          {/* 2. FLANGES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("flanges")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.flanges ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <CircleDot className="h-4 w-4 text-primary" /> 2. FLANGES CONTRACT
                </span>
                {isScopedDeviationMode && !canEditFlanges && (
                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.flanges && (
              <div className={`p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditFlanges ? "pointer-events-none opacity-60 select-none" : ""}`}>
                <CommodityProcurementMatrix
                  title={isMultiModel ? `Contract Details — ${activeModelSpec.shortLabel}` : "Contract Details"}
                  unitLabel="Sets"
                  logisticUnitLabel="€/Set"
                  targetQuantity={1}
                  totalTowers={activeModelQty}
                  zeroLogisticOnDap
                  editableExchangeRate
                  hideQuantityColumn
                  rows={flangesMatrix}
                  onUpdateRow={(id, field, val) => {
                    if (
                      (field === "deliveryIncoterm" || field === "contractIncoterm") &&
                      String(val).toUpperCase() === "DAP"
                    ) {
                      setIsDirty(true);
                      setFlangesMatrix((prev) =>
                        prev.map((row) =>
                          row.id === id ? { ...row, [field]: String(val), logisticCost: 0 } : row
                        )
                      );
                      return;
                    }
                    if (field === "exchangeRate") {
                      const parsed = Number(val);
                      if (Number.isFinite(parsed) && parsed > 0) {
                        setFlangeFxRate(parsed);
                      }
                    }
                    updateMatrixRow(setFlangesMatrix, id, field, val);
                  }}
                  onAddRow={() => addMatrixRow(setFlangesMatrix, "EUR", 1)}
                  onDeleteRow={(id) => deleteMatrixRow(setFlangesMatrix, id)}
                />
              </div>
            )}
          </div>

          {/* 3. DOOR FRAMES CONTRACT */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("doorframes")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.doorframes ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <DoorClosed className="h-4 w-4 text-primary" /> 3. DOOR FRAMES CONTRACT
                </span>
                {isScopedDeviationMode && !canEditDoorFrames && (
                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.doorframes && (
              <div className={`p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditDoorFrames ? "pointer-events-none opacity-60 select-none" : ""}`}>
                <CommodityProcurementMatrix
                  title={isMultiModel ? `Contract Details — ${activeModelSpec.shortLabel}` : "Contract Details"}
                  unitLabel="Units"
                  logisticUnitLabel="€/Unit"
                  targetQuantity={1}
                  totalTowers={activeModelQty}
                  hideQuantityColumn
                  rows={doorFramesMatrix}
                  onUpdateRow={(id, field, val) => updateMatrixRow(setDoorFramesMatrix, id, field, val)}
                  onAddRow={() => addMatrixRow(setDoorFramesMatrix, "EUR", 1)}
                  onDeleteRow={(id) => deleteMatrixRow(setDoorFramesMatrix, id)}
                />
              </div>
            )}
          </div>

          {/* 4. TOWER INTERNALS */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("internals")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.internals ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Boxes className="h-4 w-4 text-primary" /> 4. TOWER INTERNALS
                </span>
                {isScopedDeviationMode && !canEditInternals && (
                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.internals && (
              <div className={`p-4 pt-4 space-y-5 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditInternals ? "pointer-events-none opacity-60 select-none" : ""}`}>
                <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs space-y-4">
                  {/* Title Header with Nordex Blue Accent */}
                  <div className="flex items-center gap-2 mb-4">
                    <span className="w-1.5 h-3.5 bg-[#0D3A6B] rounded-full inline-block" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
                      Tower Internals Scope & Procurement Matrix
                    </h4>
                  </div>

                  {/* Corporate Table with Nordex Blue Header & Excel Grid Lines enclosed in dedicated window frame */}
                  <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
                    <table className="w-full text-left text-xs border-collapse min-w-[1580px]">
                      <thead className="bg-[#0D3A6B] text-white">
                        {/* Column Headers */}
                        <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                          {/* Nordex Price List columns + Tower Manufacturer Price override */}
                          <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20">Component</th>
                          <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20">Supplier</th>
                          <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">Price</th>
                          <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20 bg-[#135091]">
                            Tower Manufacturer Price
                          </th>
                          <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r-2 border-white/40">Incoterms</th>

                          {/* Manufacturer 7 columns (Fix Supplier) */}
                          <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">
                            Exchange Rate
                          </th>
                          <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">
                            Logistic
                          </th>
                          <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20">
                            Incoterms
                          </th>
                          <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                            Handling Fee %
                          </th>
                          <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                            Anti Dumping %
                          </th>
                          <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r-2 border-white/40">
                            Tariff %
                          </th>

                          {/* Results 2 columns */}
                          <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                            Total Each
                          </th>
                          <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                            Total / Tower
                          </th>

                          {/* Supplier Comments */}
                          <th className="py-3 px-3 pr-4 text-left font-bold !text-white whitespace-nowrap min-w-[200px]">
                            Comments
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {internalsMatrixSummary.calculatedRows.map((row) => {
                          const cleanSupplier = formatCleanInternalsSupplierName(row.contract);
                          const hasJustificationText = Boolean((row.comments || "").trim());
                          const hasSavedTmOverride =
                            row.towerManufacturerPrice !== undefined &&
                            row.towerManufacturerPrice !== null &&
                            row.towerManufacturerPrice !== "";
                          const unlockKey = `${activeModelKey}:${row.id}`;
                          const isTmPriceUnlocked =
                            hasJustificationText &&
                            (Boolean(unlockedTmPriceIds[unlockKey]) || hasSavedTmOverride);
                          const needsDeviationJustification =
                            row.calc.hasPriceDeviation && !hasJustificationText;
                          const isInternalsRowScopeLocked =
                            isScopedDeviationMode &&
                            !isPortalInternalsComponentEditable(unlockedEditScopes, row.component);
                          if (row.notRequired) {
                            return (
                              <tr key={row.id} className="bg-slate-100/80 dark:bg-slate-900/70 opacity-85">
                                <td className="py-2.5 px-3 font-semibold text-muted-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700">
                                  <div className="flex items-center gap-2">
                                    <span>{row.component}</span>
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] font-bold uppercase border-slate-400/60 bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                                    >
                                      Not required
                                    </Badge>
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-xs text-muted-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700">
                                  —
                                </td>
                                <td
                                  colSpan={11}
                                  className="py-2.5 px-3 text-xs italic text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700"
                                >
                                  Not required for TCS hybrid tower (RFQ covers steel upper section only)
                                </td>
                                <td className="py-2.5 px-3 text-xs text-muted-foreground border-b border-slate-300 dark:border-slate-700">
                                  {row.comments || "Not required"}
                                </td>
                              </tr>
                            );
                          }
                          return (
                            <Fragment key={row.id}>
                              <tr
                                className={`hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors ${
                                  isInternalsRowScopeLocked ? "pointer-events-none opacity-55 select-none" : ""
                                }`}
                              >
                                {/* 1. Component with subSpecs */}
                                <td className="py-2.5 px-3 font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                                  <div className="font-semibold text-foreground flex items-center justify-between gap-2">
                                    <span>{row.component}</span>
                                    {isScopedDeviationMode && (
                                      isInternalsRowScopeLocked ? (
                                        <Badge variant="outline" className="text-[9px] py-0 px-1 h-4 font-mono text-muted-foreground gap-0.5">
                                          <Lock className="w-2.5 h-2.5" /> Locked
                                        </Badge>
                                      ) : (
                                        <Badge className="text-[9px] py-0 px-1.5 h-4 font-mono bg-[#0D3A6B] text-white">
                                          Authorized
                                        </Badge>
                                      )
                                    )}
                                  </div>
                                  {row.subSpecs && row.subSpecs.length > 0 && (
                                    <div className="mt-1 space-y-0.5 pl-2 border-l-2 border-[#0D3A6B]/30">
                                      {row.subSpecs.map((spec, sIdx) => (
                                        <div key={sIdx} className="text-[10px] text-muted-foreground flex items-center gap-1.5 font-normal">
                                          <span className="text-slate-500 font-mono">• {spec.label}:</span>
                                          <span className="font-semibold text-foreground/80">{spec.value}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>

                                {/* 2. Supplier (Clean name from Internals Price List) */}
                                <td className="py-2.5 px-3 font-semibold text-[11.5px] text-[#0D3A6B] dark:text-blue-400 whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                                  {cleanSupplier}
                                </td>

                                {/* 3. Nordex Baseline Price */}
                                <td className="py-2.5 px-2.5 text-right font-mono font-medium tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                                  {row.baselinePrice > 0 ? `€ ${row.baselinePrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                                </td>

                                {/* 4. Tower Manufacturer Price (Locked by default; requires justification to unlock per component) */}
                                <td
                                  className={`py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 align-top ${
                                    isTmPriceUnlocked
                                      ? "bg-white dark:bg-slate-950"
                                      : "bg-slate-50/70 dark:bg-slate-900/50"
                                  }`}
                                >
                                  <div className="flex items-center justify-end gap-1.5">
                                    <div
                                      className={`relative flex items-center justify-end ${
                                        !isTmPriceUnlocked ? "cursor-pointer" : ""
                                      }`}
                                      onClick={() => {
                                        if (!isTmPriceUnlocked) {
                                          openTmPriceUnlockModal(
                                            row.id,
                                            row.component,
                                            cleanSupplier,
                                            row.baselinePrice,
                                            row.comments
                                          );
                                        }
                                      }}
                                      title={
                                        isTmPriceUnlocked
                                          ? "Unlocked — enter your total component price"
                                          : "Locked by default — click to add justification and unlock"
                                      }
                                    >
                                      <span className="absolute left-2 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">€</span>
                                      <Input
                                        id={`tm-price-input-${row.id}`}
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        disabled={!isTmPriceUnlocked}
                                        readOnly={!isTmPriceUnlocked}
                                        placeholder="—"
                                        value={row.towerManufacturerPrice ?? ""}
                                        onKeyDown={(e) => {
                                          if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                        }}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          updateInternalsRow(
                                            row.id,
                                            "towerManufacturerPrice",
                                            val === "" ? "" : Math.max(0, parseFloat(val) || 0)
                                          );
                                        }}
                                        className={`h-8 pl-5 pr-2 text-xs font-mono font-semibold text-right w-24 rounded shadow-2xs ${
                                          !isTmPriceUnlocked
                                            ? "bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 cursor-pointer opacity-80 pointer-events-none"
                                            : row.calc.hasPriceDeviation
                                              ? "bg-white dark:bg-slate-900 text-foreground border-amber-500 ring-1 ring-amber-500/40 focus:border-amber-600"
                                              : "bg-white dark:bg-slate-900 text-foreground border-[#0D3A6B] ring-1 ring-[#0D3A6B]/30 focus:border-[#0D3A6B]"
                                        }`}
                                      />
                                    </div>
                                    {!isTmPriceUnlocked ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          openTmPriceUnlockModal(
                                            row.id,
                                            row.component,
                                            cleanSupplier,
                                            row.baselinePrice,
                                            row.comments
                                          )
                                        }
                                        title="Unlock Tower Manufacturer Price (justification required)"
                                        className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#0D3A6B] hover:text-[#0D3A6B] hover:bg-blue-50/50 dark:hover:bg-blue-950/30 transition-colors cursor-pointer"
                                      >
                                        <Lock className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => relockAndRevertTmPrice(row.id)}
                                        title="Revert to Nordex price and re-lock"
                                        className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                                      >
                                        <Unlock className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  {row.calc.hasPriceDeviation && (
                                    <div
                                      className={`mt-1 text-right font-mono text-[10px] font-bold ${
                                        row.calc.priceDeviationEur > 0
                                          ? "text-amber-700 dark:text-amber-400"
                                          : "text-emerald-700 dark:text-emerald-400"
                                      }`}
                                    >
                                      {row.calc.priceDeviationEur > 0 ? "+" : ""}
                                      €{row.calc.priceDeviationEur.toLocaleString("en-US", {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2,
                                      })}
                                    </div>
                                  )}
                                </td>

                                {/* 4. Incoterms */}
                                <td className="py-2.5 px-2 text-center font-mono font-semibold text-muted-foreground text-[11px] whitespace-nowrap border-r-2 border-b border-slate-400 dark:border-slate-600 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                                  {row.contractIncoterm}
                                </td>

                                {/* 5. Exchange Rate (Editable) */}
                                <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
                                  <Input
                                    type="number"
                                    step="0.001"
                                    min={0}
                                    value={row.exchangeRate}
                                    onKeyDown={(e) => {
                                      if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                    }}
                                    onChange={(e) => updateInternalsRow(row.id, "exchangeRate", Math.max(0, parseFloat(e.target.value) || 0))}
                                    className="h-8 px-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-20 rounded shadow-2xs"
                                  />
                                </td>

                                {/* 6. Logistic Cost (Locked if DAP/DDP/DPU delivered to TM; Editable if Incoterm does not cover delivery to TM plant) */}
                                {(() => {
                                  const logisticsRule = evaluateInternalsLogisticsEditability({
                                    contractIncoterm: row.contractIncoterm,
                                    hasNordexLogisticsAgreement: row.hasNordexLogisticsAgreement,
                                    nordexLogisticsIncoterm: row.nordexLogisticsIncoterm,
                                    nordexLogisticsCostEur: row.nordexLogisticsCostEur,
                                  });
                                  const isLogisticsLocked = !logisticsRule.canTmEditLogistics;
                                  const displayLogisticVal = isLogisticsLocked
                                    ? (logisticsRule.lockedValueEur ?? 0)
                                    : (row.logisticCost !== undefined && row.logisticCost !== null ? row.logisticCost : 0);

                                  return (
                                    <td
                                      className={`py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 align-top ${
                                        isLogisticsLocked
                                          ? "bg-slate-50/70 dark:bg-slate-900/50"
                                          : "bg-white dark:bg-slate-950"
                                      }`}
                                      title={logisticsRule.helperTooltip}
                                    >
                                      <div className="relative flex items-center justify-end">
                                        <span className="absolute left-2 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">€</span>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          min={0}
                                          disabled={isLogisticsLocked}
                                          readOnly={isLogisticsLocked}
                                          value={displayLogisticVal}
                                          onKeyDown={(e) => {
                                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                          }}
                                          onChange={(e) => {
                                            if (isLogisticsLocked) return;
                                            const raw = e.target.value;
                                            updateInternalsRow(
                                              row.id,
                                              "logisticCost",
                                              raw === "" ? 0 : Math.max(0, parseFloat(raw) || 0)
                                            );
                                          }}
                                          className={`h-8 pl-5 pr-2 text-xs md:text-xs font-mono font-semibold text-right w-24 rounded shadow-2xs ${
                                            isLogisticsLocked
                                              ? "bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-80"
                                              : "bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                                          }`}
                                        />
                                      </div>
                                      <div
                                        className={`mt-1 text-right text-[9.5px] font-medium whitespace-nowrap ${
                                          isLogisticsLocked
                                            ? "text-muted-foreground"
                                            : logisticsRule.mode === "partial_logistics_port_only"
                                              ? "text-amber-700 dark:text-amber-400"
                                              : "text-[#0D3A6B] dark:text-blue-400"
                                        }`}
                                      >
                                        {logisticsRule.badgeLabel}
                                      </div>
                                    </td>
                                  );
                                })()}

                                {/* 7. Delivery Incoterms (Editable Select) */}
                                <td className="py-2 px-2 text-center border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
                                  <select
                                    value={row.deliveryIncoterm}
                                    onChange={(e) => updateInternalsRow(row.id, "deliveryIncoterm", e.target.value)}
                                    className="h-8 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-2 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] shadow-2xs cursor-pointer"
                                  >
                                    <option value="DAP">DAP</option>
                                    <option value="CIP">CIP</option>
                                    <option value="FCA">FCA</option>
                                    <option value="CIF">CIF</option>
                                    <option value="DDP">DDP</option>
                                    <option value="EXW">EXW</option>
                                  </select>
                                </td>

                                {/* 8. Handling Fee % (Editable) */}
                                <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
                                  <div className="relative flex items-center justify-end">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      min={0}
                                      max={100}
                                      value={row.handlingFeePct !== undefined && row.handlingFeePct !== null ? row.handlingFeePct : ""}
                                      onKeyDown={(e) => {
                                        if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                      }}
                                      onChange={(e) => updateInternalsRow(row.id, "handlingFeePct", Math.max(0, parseFloat(e.target.value) || 0))}
                                      className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                                    />
                                    <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                                  </div>
                                </td>

                                {/* 9. Anti Dumping % (Editable) */}
                                <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
                                  <div className="relative flex items-center justify-end">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      min={0}
                                      max={100}
                                      value={row.antiDumpingPct !== undefined && row.antiDumpingPct !== null ? row.antiDumpingPct : ""}
                                      onKeyDown={(e) => {
                                        if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                      }}
                                      onChange={(e) => updateInternalsRow(row.id, "antiDumpingPct", Math.max(0, parseFloat(e.target.value) || 0))}
                                      className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                                    />
                                    <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                                  </div>
                                </td>

                                {/* 10. Tariff % (Editable) */}
                                <td className="py-2 px-2 border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 align-top">
                                  <div className="relative flex items-center justify-end">
                                    <Input
                                      type="number"
                                      step="0.1"
                                      min={0}
                                      max={100}
                                      value={row.tariffPct !== undefined && row.tariffPct !== null ? row.tariffPct : ""}
                                      onKeyDown={(e) => {
                                        if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                      }}
                                      onChange={(e) => updateInternalsRow(row.id, "tariffPct", Math.max(0, parseFloat(e.target.value) || 0))}
                                      className="h-8 pr-5 pl-1.5 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right w-16 rounded shadow-2xs"
                                    />
                                    <span className="absolute right-1.5 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">%</span>
                                  </div>
                                </td>

                                {/* 11. Total Each */}
                                <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 align-top">
                                  € {row.calc.totalEachEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>

                                {/* 13. Total Landed (per Tower) */}
                                <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-primary whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20 align-top">
                                  € {row.calc.totalRowLandedEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>

                                {/* 15. Comments (Required when TM Price deviates from Nordex Price) */}
                                <td className="py-2 px-2.5 pr-3 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
                                  <Input
                                    type="text"
                                    value={row.comments || ""}
                                    onChange={(e) => updateInternalsRow(row.id, "comments", e.target.value)}
                                    placeholder={
                                      row.calc.hasPriceDeviation
                                        ? "Required: explain price deviation..."
                                        : "Notes / clarifications..."
                                    }
                                    className={`h-8 px-2 text-xs bg-white dark:bg-slate-900 text-foreground min-w-[200px] rounded shadow-2xs ${
                                      needsDeviationJustification
                                        ? "border-amber-500 ring-1 ring-amber-500/40 placeholder:text-amber-700/80 dark:placeholder:text-amber-400/80"
                                        : "border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                                    }`}
                                  />
                                  {needsDeviationJustification && (
                                    <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 mt-1">
                                      Justification required for price difference
                                    </p>
                                  )}
                                </td>
                              </tr>
                            </Fragment>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold">
                        {/* Row 1: Per Tower Total */}
                        <tr className="hover:bg-blue-50/10 dark:hover:bg-slate-900/40 transition-colors">
                          <td colSpan={2} className="py-2.5 px-3 text-center font-bold text-foreground uppercase tracking-wider text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60">
                            TOTAL / 1 TOWER
                          </td>
                          <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
                          <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
                          <td className="py-2.5 px-2 border-r-2 border-b border-slate-400 dark:border-slate-600 bg-slate-50/60 dark:bg-slate-900/40" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-3 text-center font-mono font-normal text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-muted-foreground">
                            —
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-white whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20">
                            <span className="bg-[#0D3A6B] text-white px-2.5 py-1 rounded text-xs font-bold inline-block shadow-2xs tracking-tight">
                              € {internalsMatrixSummary.totalLanded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-[10.5px] font-normal text-muted-foreground">
                            Per 1 WTG
                          </td>
                        </tr>
                        {/* Row 2: Auto-Scaled Model / Project Total */}
                        {activeModelQty > 1 && (
                          <tr className="bg-blue-50/40 dark:bg-blue-950/30">
                            <td colSpan={11} className="py-2 px-3 text-right text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-300 border-r-2 border-slate-400 dark:border-slate-600">
                              Auto-Scaled {isMultiModel ? `${activeModelSpec.shortLabel} ` : "Project "}Total ({activeModelQty} Towers)
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-xs text-muted-foreground border-r border-slate-300 dark:border-slate-700">
                              × {activeModelQty}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap border-r border-slate-300 dark:border-slate-700 text-[#0D3A6B] dark:text-blue-300">
                              € {(internalsMatrixSummary.totalLanded * activeModelQty).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-2 px-3 text-[10.5px] font-normal text-muted-foreground">
                              {isMultiModel ? `${activeModelSpec.shortLabel} extrapolated` : "Project extrapolated"}
                            </td>
                          </tr>
                        )}
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 5. CONVERSION */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("conversion")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.conversion ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <Factory className="h-4 w-4 text-primary" /> 5. CONVERSION
                </span>
                {isScopedDeviationMode && !canEditConversion && (
                  <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                    <Lock className="w-2.5 h-2.5" /> Locked
                  </Badge>
                )}
              </div>
            </div>

            {expandedContracts.conversion && (
              <div className={`p-4 pt-3 space-y-6 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditConversion ? "pointer-events-none opacity-60 select-none" : ""}`}>
                {/* Pre-fill CRA or SPOT Match Banner */}
                {rfq.prefillMatchTier && (
                  <Card className={`shadow-xs overflow-hidden ${rfq.prefillMatchTier === "cra"
                      ? "border-purple-500/40 bg-purple-500/5 dark:bg-purple-950/20"
                      : "border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20"
                    }`}>
                    <CardContent className="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg mt-0.5 ${rfq.prefillMatchTier === "cra"
                              ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20"
                              : "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-400 border border-[#0D3A6B]/20"
                            }`}>
                            {rfq.prefillMatchTier === "cra" ? (
                              <FileText className="w-5 h-5" />
                            ) : (
                              <FileText className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-bold text-foreground">
                                {rfq.prefillMatchTier === "cra"
                                  ? `CRA Framework Agreement Baseline`
                                  : "Reference Project Baseline"}
                              </h3>
                              <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold uppercase tracking-wider ${rfq.prefillMatchTier === "cra"
                                  ? "bg-purple-500/20 text-purple-700 dark:text-purple-300"
                                  : "bg-slate-100 dark:bg-slate-800 text-[#0D3A6B] dark:text-blue-400 border border-slate-200 dark:border-slate-700"
                                }`}>
                                {rfq.prefillMatchTier === "cra"
                                  ? (rfq.conversionContract || "Active CRA")
                                  : `Ref: ${rfq.prefillSourceProject ?? "Previous Quote"}${rfq.prefillSourceDate ? ` (${rfq.prefillSourceDate})` : ""}`}
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground mt-1 max-w-xl leading-relaxed">
                              {rfq.prefillMatchTier === "cra"
                                ? `Unit rates pre-populated from your active Contract Reference Agreement. Incoterm: FCA (Workshop Gate).`
                                : `Manufacturing rates pre-filled from your previous quotation for project "${rfq.prefillSourceProject ?? 'previous tender'}". You can edit individual operations below or submit directly.`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center sm:self-center shrink-0">
                          <Button
                            type="button"
                            onClick={handleSubmit}
                            disabled={isSubmitting}
                            className={`shadow-xs text-xs font-semibold h-9 px-4 flex items-center gap-2 ${rfq.prefillMatchTier === "cra"
                                ? "bg-purple-600 hover:bg-purple-700 text-white"
                                : "bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
                              }`}
                          >
                            {isSubmitting ? (
                              "Submitting..."
                            ) : (
                              <>
                                <BadgeCheck className="w-4 h-4" />
                                <span>
                                  Confirm Baseline ({targetSymbol}{costPerTower.toLocaleString(undefined, { maximumFractionDigits: 0 })}/wtg)
                                </span>
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* 12 Conversion Processes Table */}
                <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs space-y-4">
                  {/* Quotation Currency & Exchange Rate Selector Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-800 shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-[#0D3A6B]/10 flex items-center justify-center text-[#0D3A6B] dark:text-blue-400">
                        <Coins className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-foreground">Quotation Currency & Exchange Rate</div>
                        <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                          <span>Define your quotation currency pair and firm exchange rate (1 {conversionTargetCurrency} = X {conversionCurrency}).</span>
                          <span className="text-[#0D3A6B] dark:text-blue-400 font-semibold">• Copy & paste directly from Excel into any field to auto-fill downwards.</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <label className="text-xs font-semibold text-muted-foreground whitespace-nowrap">From:</label>
                        <select
                          value={conversionCurrency}
                          onChange={(e) => handleConversionCurrencyChange(e.target.value)}
                          className="h-8 px-2 text-xs font-bold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded shadow-2xs focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] cursor-pointer"
                        >
                          {CONVERSION_CURRENCIES.map((cur) => (
                            <option key={cur} value={cur}>
                              {cur} ({CONVERSION_CURRENCY_SYMBOLS[cur]})
                            </option>
                          ))}
                        </select>
                      </div>

                      <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />

                      <div className="flex items-center gap-1.5">
                        <label className="text-xs font-semibold text-muted-foreground whitespace-nowrap">To:</label>
                        <select
                          value={conversionTargetCurrency}
                          onChange={(e) => handleConversionTargetCurrencyChange(e.target.value)}
                          className="h-8 px-2 text-xs font-bold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded shadow-2xs focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] cursor-pointer"
                        >
                          {CONVERSION_CURRENCIES.map((cur) => (
                            <option key={cur} value={cur}>
                              {cur} ({CONVERSION_CURRENCY_SYMBOLS[cur]})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5 ml-1">
                        <label className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          Rate (1 {conversionTargetCurrency} =):
                        </label>
                        <div className="relative flex items-center">
                          <Input
                            type="number"
                            step="any"
                            min="0.0001"
                            disabled={conversionCurrency === conversionTargetCurrency}
                            value={conversionCurrency === conversionTargetCurrency ? "1.000" : (conversionFxRate === 0 ? "" : conversionFxRate)}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              setIsDirty(true);
                              setConversionFxRate(isNaN(val) ? 1.0 : Math.max(0.0001, val));
                            }}
                            className="h-8 w-24 pr-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-muted-foreground text-right rounded shadow-2xs"
                          />
                          <span className="ml-1.5 text-xs font-semibold text-muted-foreground">{conversionCurrency}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Category expand/collapse quick links */}
                  <div className="flex justify-between items-center text-xs text-muted-foreground px-1 mb-2">
                    <span className="text-[11px] font-medium text-muted-foreground">Click any category header below to expand / collapse operations.</span>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={expandAllConversionCategories}
                        className="hover:text-primary transition-colors cursor-pointer font-medium hover:underline text-[#0D3A6B] dark:text-blue-400"
                      >
                        Expand all categories
                      </button>
                      <span className="text-border">•</span>
                      <button
                        type="button"
                        onClick={collapseAllConversionCategories}
                        className="hover:text-primary transition-colors cursor-pointer font-medium hover:underline text-[#0D3A6B] dark:text-blue-400"
                      >
                        Collapse all categories
                      </button>
                    </div>
                  </div>

                  {/* Corporate Table with Nordex Blue Header & Excel Grid Lines enclosed in dedicated window frame */}
                  <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#0D3A6B] text-white">
                        <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                          <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-10">#</th>
                          <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20">Manufacturing Process / Operation</th>
                          <th className="py-3 px-3 text-right whitespace-nowrap !text-white border-r border-white/20 w-36">
                            Offered ({conversionSymbol}/tw)
                          </th>
                          <th className="py-3 px-2 text-center whitespace-nowrap !text-white border-r border-white/20 w-28">
                            FX (1 {conversionTargetCurrency} =)
                          </th>
                          <th className="py-3 px-3 text-right whitespace-nowrap !text-white border-r border-white/20 w-32">
                            Cost ({targetSymbol}/tw)
                          </th>
                          <th className="py-3 px-3 pr-3 text-left whitespace-nowrap !text-white w-52">
                            Comments
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ...CONVERSION_CATEGORIES,
                          {
                            category: "Others",
                            description: "Additional custom supplier items",
                            items: [] as readonly string[],
                          },
                        ].map((cat, catIdx) => {
                          const isOthersCategory = cat.category.toLowerCase() === "others";
                          const isCatExpanded = Boolean(expandedConversionCategories[cat.category]);
                          const categoryItems = isOthersCategory
                            ? []
                            : nonOtherStandardItems.filter((it) =>
                              (cat.items as readonly string[]).includes(it.name)
                            );
                          const categoryLocalTotal = isOthersCategory
                            ? othersLocalTotal
                            : categoryItems.reduce(
                              (sum, it) => sum + getEffectiveConversionLocalCost(it, costs),
                              0
                            );
                          const categoryEurTotal = categoryLocalTotal / effectiveConversionFx;

                          return (
                            <Fragment key={cat.category}>
                              {/* Category Header Row (Collapsible) */}
                              <tr
                                onClick={() => toggleConversionCategory(cat.category)}
                                className="bg-slate-100/90 dark:bg-slate-800/80 border-b border-t border-slate-300 dark:border-slate-700 cursor-pointer select-none hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                              >
                                <td colSpan={2} className="py-2.5 px-4 border-r border-slate-300 dark:border-slate-700">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      {isCatExpanded ? (
                                        <ChevronDown className="h-4 w-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                                      )}
                                      <span className="font-bold text-xs text-[#0D3A6B] dark:text-blue-400 tracking-wide uppercase">
                                        {catIdx + 1}. {cat.category}
                                      </span>
                                      <span className="text-[11px] text-muted-foreground font-normal">
                                        ({isOthersCategory
                                          ? `${otherConversionLines.length}/${MAX_OTHER_CONVERSION_LINES} ${otherConversionLines.length >= MAX_OTHER_CONVERSION_LINES ? "max" : "lines"}`
                                          : cat.description})
                                      </span>
                                    </div>
                                    {isOthersCategory && otherConversionLines.length < MAX_OTHER_CONVERSION_LINES && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        title="Add additional line (max 2)"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          addOtherConversionLine();
                                        }}
                                        className="h-6.5 px-2 text-[10.5px] font-semibold border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10"
                                      >
                                        <Plus className="w-3 h-3 mr-1" />
                                        Add Line
                                      </Button>
                                    )}
                                  </div>
                                </td>
                                <td className="text-right py-2.5 px-4 font-mono text-xs font-bold text-[#0D3A6B] dark:text-blue-400 border-r border-slate-300 dark:border-slate-700">
                                  {conversionSymbol} {categoryLocalTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="text-center py-2.5 px-3 font-mono text-[11px] text-muted-foreground border-r border-slate-300 dark:border-slate-700">
                                  1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                                </td>
                                <td className="text-right py-2.5 px-4 font-mono text-xs font-bold text-[#0D3A6B] dark:text-blue-400 border-r border-slate-300 dark:border-slate-700">
                                  {targetSymbol} {categoryEurTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="py-2.5 px-3 text-[10.5px] text-muted-foreground font-normal">
                                  {isOthersCategory
                                    ? "Manufacturing only (max 2) — enter logistics in Section 7"
                                    : ""}
                                </td>
                              </tr>

                              {/* Standard Operation Rows (with Comments column on every line) */}
                              {isCatExpanded && !isOthersCategory && categoryItems.map((item) => {
                                const globalIdx = standardConversionItems.findIndex((x) => x.name === item.name) + 1;
                                const paintingSysIdx = standardConversionItems.findIndex(
                                  (x) => x.name.trim().toLowerCase() === "material - painting system"
                                ) + 1;
                                const isPaintingAreaRow =
                                  item.name.trim().toLowerCase() === "material - painting area";
                                const isPaintingSystemSubRow =
                                  item.name.trim().toLowerCase() === "material - painting system";
                                const isRowLocked = isPaintingSystemSubRow && isPaintingSystemUpgradeLocked;
                                const displayRowNumber = isPaintingSystemSubRow
                                  ? `${Math.max(1, globalIdx - 1)}.1`
                                  : paintingSysIdx > 0 && globalIdx > paintingSysIdx
                                    ? String(globalIdx - 1)
                                    : String(globalIdx);
                                const itemLocalCost = getEffectiveConversionLocalCost(item, costs);
                                const itemEurCost = itemLocalCost / effectiveConversionFx;
                                return (
                                  <tr
                                    key={item.id}
                                    className={`hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors ${
                                      isPaintingSystemSubRow ? "bg-blue-50/20 dark:bg-blue-950/15" : ""
                                    }`}
                                  >
                                    <td
                                      className={`text-center font-mono text-xs py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 ${
                                        isPaintingSystemSubRow
                                          ? "text-[#0D3A6B] dark:text-blue-400 font-semibold bg-blue-50/35 dark:bg-blue-950/25"
                                          : "text-muted-foreground bg-slate-50/70 dark:bg-slate-900/50"
                                      }`}
                                    >
                                      {displayRowNumber}
                                    </td>
                                    <td
                                      className={`font-medium text-xs pr-3 py-2 text-foreground border-r border-b border-slate-300 dark:border-slate-700 align-middle ${
                                        isPaintingSystemSubRow
                                          ? "pl-6 bg-blue-50/25 dark:bg-blue-950/20"
                                          : "pl-3 bg-slate-50/70 dark:bg-slate-900/50"
                                      }`}
                                    >
                                      {isPaintingSystemSubRow ? (
                                        <div className="pl-2 border-l-2 border-[#0D3A6B]/40 space-y-1">
                                          <div className="flex items-center gap-1.5 flex-wrap">
                                            <span className="text-muted-foreground font-mono text-[11px]">
                                              {isC4C5PaintingFormula
                                                ? "↳ C4/C5 Additional Cost (TCO):"
                                                : "↳ Painting System (TCO):"}
                                            </span>
                                            <span
                                              className={`font-semibold ${
                                                normalizedPaintingSystem.code === "NOT_SPECIFIED"
                                                  ? "text-muted-foreground italic"
                                                  : "text-[#0D3A6B] dark:text-blue-400"
                                              }`}
                                            >
                                              {tcoPaintingSystemSpec}
                                            </span>
                                          </div>
                                          {isRowLocked && (
                                            <div className="text-[10.5px] text-muted-foreground font-normal">
                                              Included in base C3/C4 painting — no C4/C5 upgrade cost required
                                            </div>
                                          )}
                                          {isC4C5PaintingFormula && (
                                            <div className="inline-flex items-center gap-1.5 flex-wrap px-2 py-0.5 rounded bg-[#0D3A6B]/10 dark:bg-blue-950/60 border border-[#0D3A6B]/25 text-[10.5px] font-mono text-[#0D3A6B] dark:text-blue-300">
                                              <span className="font-bold">C4/C5 =</span>
                                              <span>
                                                C3/C4 ({targetSymbol}{" "}
                                                {paintingPricingSummaryEur.baseC3C4Cost.toLocaleString(undefined, {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}
                                                )
                                              </span>
                                              <span>+</span>
                                              <span>
                                                Additional ({targetSymbol}{" "}
                                                {paintingPricingSummaryEur.additionalCost.toLocaleString(undefined, {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}
                                                )
                                              </span>
                                              <span>=</span>
                                              <span className="font-bold">
                                                {targetSymbol}{" "}
                                                {paintingPricingSummaryEur.totalPaintingCost.toLocaleString(undefined, {
                                                  minimumFractionDigits: 2,
                                                  maximumFractionDigits: 2,
                                                })}{" "}
                                                / TW
                                              </span>
                                            </div>
                                          )}
                                          {tcoPaintingSystemComment && (
                                            <div className="text-[10.5px] text-amber-700 dark:text-amber-300 font-normal">
                                              TCO Note: {tcoPaintingSystemComment}
                                            </div>
                                          )}
                                        </div>
                                      ) : (
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="font-semibold">{item.name}</span>
                                          {isPaintingAreaRow && isC4C5PaintingFormula && (
                                            <Badge
                                              variant="outline"
                                              className="text-[10px] font-mono py-0 px-1.5 h-4 border-[#0D3A6B]/30 text-[#0D3A6B] dark:text-blue-300 bg-[#0D3A6B]/5"
                                            >
                                              Base C3 / C4
                                            </Badge>
                                          )}
                                          {isPaintingAreaRow && isPaintingSystemUpgradeLocked && (
                                            <Badge
                                              variant="outline"
                                              className="text-[10px] font-mono py-0 px-1.5 h-4 border-slate-400/40 text-muted-foreground"
                                            >
                                              C3 / C4 (H) Standard
                                            </Badge>
                                          )}
                                        </div>
                                      )}
                                    </td>
                                    <td className="py-1.5 px-3 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <div className="relative flex items-center justify-end">
                                        <span className="absolute left-2.5 text-xs text-muted-foreground font-mono select-none pointer-events-none">
                                          {conversionSymbol}
                                        </span>
                                        <Input
                                          type="number"
                                          min="0"
                                          step="any"
                                          disabled={isRowLocked}
                                          readOnly={isRowLocked}
                                          title={
                                            isRowLocked
                                              ? "Locked at 0.00 — C3 / C4 (H) Standard is included in base Material - Painting Area"
                                              : isPaintingSystemSubRow && isC4C5PaintingFormula
                                                ? "Enter additional upgrade cost over C3/C4 base painting"
                                                : undefined
                                          }
                                          className={`h-8 pl-6 pr-2 text-xs font-mono font-semibold text-right rounded shadow-2xs ${
                                            isRowLocked
                                              ? "bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-80"
                                              : "bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                                          }`}
                                          value={
                                            isRowLocked
                                              ? "0.00"
                                              : costs[item.id] === undefined || costs[item.id] === 0
                                                ? ""
                                                : costs[item.id]
                                          }
                                          onKeyDown={(e) => {
                                            if (e.key === "-" || e.key === "e" || e.key === "E") {
                                              e.preventDefault();
                                            }
                                          }}
                                          onPaste={(e) => handlePasteOnConversionItem(e, globalIdx - 1)}
                                          onChange={(e) => {
                                            if (isRowLocked) return;
                                            const val = parseFloat(e.target.value);
                                            setIsDirty(true);
                                            setCosts(prev => ({ ...prev, [item.id]: isNaN(val) ? 0 : Math.max(0, val) }));
                                          }}
                                          placeholder="0.00"
                                        />
                                      </div>
                                    </td>
                                    <td className="text-center py-2 px-3 font-mono text-xs text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                                      1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                                    </td>
                                    <td className="text-right py-2 px-4 font-mono font-semibold text-xs text-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                      {targetSymbol} {itemEurCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="py-1.5 px-2.5 pr-3 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <Input
                                        type="text"
                                        placeholder="Assumptions, exclusions, notes..."
                                        value={conversionComments[item.id] || ""}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setIsDirty(true);
                                          setConversionComments((prev) => ({ ...prev, [item.id]: val }));
                                        }}
                                        className="h-8 px-2 text-xs bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                                      />
                                    </td>
                                  </tr>
                                );
                              })}

                              {/* Dynamic Multiple "Others" Lines */}
                              {isCatExpanded && isOthersCategory && (
                                <>
                                  {otherConversionLines.length === 0 && (
                                    <tr>
                                      <td
                                        colSpan={6}
                                        className="py-4 px-4 text-center text-xs text-muted-foreground border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/30"
                                      >
                                        No additional "Others" lines yet. Click <strong className="text-foreground">+ Add Line</strong> to add an entry.
                                      </td>
                                    </tr>
                                  )}
                                  {otherConversionLines.map((otherLine, oIdx) => {
                                    const otherLocal = Number(otherLine.cost) || 0;
                                    const otherConverted = otherLocal / effectiveConversionFx;
                                    return (
                                      <tr
                                        key={otherLine.id}
                                        className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors"
                                      >
                                        <td className="text-center font-mono text-xs text-muted-foreground py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                          O{oIdx + 1}
                                        </td>
                                        <td className="py-1.5 px-3 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                          <Input
                                            type="text"
                                            value={otherLine.description}
                                            onChange={(e) =>
                                              updateOtherConversionLine(otherLine.id, "description", e.target.value)
                                            }
                                            placeholder={`Other item #${oIdx + 1} description...`}
                                            className="h-8 px-2 text-xs font-medium bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                                          />
                                        </td>
                                        <td className="py-1.5 px-3 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                          <div className="relative flex items-center justify-end">
                                            <span className="absolute left-2.5 text-xs text-muted-foreground font-mono select-none pointer-events-none">
                                              {conversionSymbol}
                                            </span>
                                            <Input
                                              type="number"
                                              min="0"
                                              step="any"
                                              value={otherLine.cost === 0 ? "" : otherLine.cost}
                                              onKeyDown={(e) => {
                                                if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                              }}
                                              onChange={(e) => {
                                                const val = parseFloat(e.target.value);
                                                updateOtherConversionLine(
                                                  otherLine.id,
                                                  "cost",
                                                  isNaN(val) ? 0 : Math.max(0, val)
                                                );
                                              }}
                                              placeholder="0.00"
                                              className="h-8 pl-6 pr-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right rounded shadow-2xs"
                                            />
                                          </div>
                                        </td>
                                        <td className="text-center py-2 px-3 font-mono text-xs text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                                          1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                                        </td>
                                        <td className="text-right py-2 px-4 font-mono font-semibold text-xs text-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                          {targetSymbol} {otherConverted.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </td>
                                        <td className="py-1.5 px-2.5 pr-3 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                          <div className="flex items-center gap-1.5">
                                            <Input
                                              type="text"
                                              value={otherLine.comments || ""}
                                              onChange={(e) =>
                                                updateOtherConversionLine(otherLine.id, "comments", e.target.value)
                                              }
                                              placeholder="Comments / details..."
                                              className="h-8 px-2 text-xs bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs flex-1"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => deleteOtherConversionLine(otherLine.id)}
                                              className="p-1.5 text-muted-foreground hover:text-destructive rounded transition-colors cursor-pointer shrink-0"
                                              title="Remove line"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        </td>
                                      </tr>
                                    );
                                  })}
                                  {otherConversionLines.length < MAX_OTHER_CONVERSION_LINES && (
                                    <tr className="bg-slate-50/60 dark:bg-slate-900/40">
                                      <td colSpan={6} className="py-2 px-3 border-b border-slate-300 dark:border-slate-700">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="outline"
                                          onClick={addOtherConversionLine}
                                          className="h-7 px-2.5 text-xs font-semibold border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10"
                                        >
                                          <Plus className="w-3.5 h-3.5 mr-1.5" />
                                          Add Line
                                        </Button>
                                      </td>
                                    </tr>
                                  )}
                                </>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold">
                        <tr className="hover:bg-blue-50/10 dark:hover:bg-slate-900/40 transition-colors">
                          <td colSpan={2} className="py-2.5 px-4 text-center font-bold text-foreground uppercase tracking-wider text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60">
                            TOTAL CONVERSION
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-foreground">
                            {conversionSymbol} {totalLocalPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono text-xs font-semibold text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                            1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[#0D3A6B] dark:text-blue-400">
                            {targetSymbol} {costPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                          </td>
                          <td className="py-2.5 px-3 border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 text-[10.5px] font-normal text-muted-foreground">
                            Per 1 WTG
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 6. TCO CONFIGURATION */}
          <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
            <div
              onClick={() => toggleContractExpanded("tco")}
              className="p-4 flex items-center justify-between cursor-pointer hover:bg-muted/20 select-none transition-colors"
            >
              <div className="flex items-center gap-2.5 flex-wrap">
                {expandedContracts.tco ? (
                  <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                )}
                <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" /> 6. TCO CONFIGURATION
                </span>
              </div>
            </div>

            {expandedContracts.tco && (
              <div className="p-4 pt-4 space-y-5 border-t border-border/40 bg-muted/5">
                {/* TCO Directives Table Window Card */}
                <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs">
                  {/* Corporate Table with Nordex Blue Header & Excel Grid Lines */}
                  <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-[#0D3A6B] text-white">
                        <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                          <th className="py-3 px-3 text-center whitespace-nowrap !text-white border-r border-white/20 w-12">#</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap !text-white border-r border-white/20 w-56">Scope / System</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap !text-white border-r border-white/20 w-64">TCO Parameter / Component</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap !text-white border-r border-white/20">Contractual Directive (TCO Baseline)</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap !text-white pr-4 w-60">Manufacturing / Sourcing Impact</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tcoRows.map((row, idx) => (
                          <tr
                            key={row.id}
                            className={`hover:bg-blue-50/20 dark:hover:bg-slate-800/40 transition-colors ${idx % 2 === 1 ? "bg-slate-50/40 dark:bg-slate-900/20" : "bg-white dark:bg-slate-950"
                              }`}
                          >
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-xs text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-xs text-foreground border-r border-b border-slate-300 dark:border-slate-700 whitespace-nowrap">
                              {row.category}
                            </td>
                            <td className="py-2.5 px-4 font-medium text-xs text-foreground border-r border-b border-slate-300 dark:border-slate-700">
                              {row.parameter}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0D3A6B] dark:text-blue-400 border-r border-b border-slate-300 dark:border-slate-700">
                              {row.specification}
                            </td>
                            <td className="py-2.5 px-4 text-xs text-muted-foreground border-b border-slate-300 dark:border-slate-700 pr-4">
                              {row.impact}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 7. ADDITIONAL / OPTIONAL COSTS */}
          {(() => {
            const addSummary = summarizeAdditionalCosts(additionalCosts, totalWTG);
            return (
              <div className="rounded-xl border border-border bg-card/60 w-full transition-colors overflow-hidden shadow-xs">
                <div
                  onClick={() => toggleContractExpanded("additional")}
                  className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-muted/20 select-none transition-colors flex-wrap"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {expandedContracts.additional ? (
                      <ChevronDown className="h-4 w-4 text-primary shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    )}
                    <span className="font-bold text-foreground text-xs uppercase tracking-wider flex items-center gap-2">
                      <Coins className="h-4 w-4 text-primary" /> 7. ADDITIONAL LOGISTICS &amp; OPTIONAL COSTS
                    </span>
                    {isScopedDeviationMode && !canEditAdditionalLogistics && (
                      <Badge variant="outline" className="text-[10px] font-mono bg-slate-500/10 text-muted-foreground border-slate-400/40 gap-1">
                        <Lock className="w-2.5 h-2.5" /> Locked
                      </Badge>
                    )}
                    <Badge variant="outline" className="text-[10px] font-mono bg-background">
                      {additionalCosts.length}/{MAX_ADDITIONAL_COST_LINES} items
                    </Badge>
                    {addSummary.logisticsCount > 0 && (
                      <Badge
                        variant="outline"
                        className="text-[10px] font-mono bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30"
                      >
                        Logistics: € {addSummary.logisticsPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/tw
                      </Badge>
                    )}
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    {addSummary.totalPerTower > 0 && (
                      <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-muted-foreground">
                          € {addSummary.totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/tw
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">|</span>
                        <span className="font-bold text-[#0D3A6B] dark:text-blue-400">
                          € {addSummary.totalPerProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ({totalWTG} WTG)
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {expandedContracts.additional && (
                  <div className={`p-4 pt-4 space-y-4 border-t border-border/40 bg-muted/5 ${isScopedDeviationMode && !canEditAdditionalLogistics ? "pointer-events-none opacity-60 select-none" : ""}`}>
                    <div className="bg-card rounded-xl border border-border/70 p-5 shadow-xs space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <p className="text-xs text-muted-foreground">
                          Enter additional <strong className="text-[#0D3A6B] dark:text-blue-300">Logistics</strong> costs (classified under Logistics &amp; included in Landed Cost — never under Conversion) or <strong className="text-foreground">Optional</strong> costs (separate optional scope). Up to{" "}
                          <strong className="text-foreground">{MAX_ADDITIONAL_COST_LINES} items</strong>, shown per tower and for the full project ({totalWTG} WTG).
                        </p>
                      </div>

                      <div className="border border-slate-300 dark:border-slate-700 rounded-lg overflow-x-auto bg-card shadow-xs ring-1 ring-slate-200/60 dark:ring-slate-800/60">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead className="bg-[#0D3A6B] text-white">
                            <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                              <th className="py-3 px-3 text-center whitespace-nowrap !text-white border-r border-white/20 w-12">
                                #
                              </th>
                              <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20 w-40">
                                Category
                              </th>
                              <th className="py-3 px-4 text-left whitespace-nowrap !text-white border-r border-white/20 min-w-[240px]">
                                Description
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap !text-white border-r border-white/20 w-44">
                                Cost / Tower (€)
                              </th>
                              <th className="py-3 px-4 text-right whitespace-nowrap !text-white border-r border-white/20 w-44">
                                Total / Project ({totalWTG} WTG)
                              </th>
                              <th className="py-3 px-3 text-left whitespace-nowrap !text-white min-w-[200px]">
                                Notes / Details
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {additionalCosts.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="py-6 px-4 text-center text-xs text-muted-foreground bg-slate-50/40 dark:bg-slate-900/30 border-b border-slate-300 dark:border-slate-700"
                                >
                                  No additional logistics or optional costs added. Use{" "}
                                  <strong className="text-[#0D3A6B] dark:text-blue-300">+ Add Logistics Cost</strong> (classified under Logistics) or{" "}
                                  <strong className="text-foreground">+ Add Optional Cost</strong> below (up to {MAX_ADDITIONAL_COST_LINES}).
                                </td>
                              </tr>
                            ) : (
                              additionalCosts.map((item, idx) => {
                                const perTower = Number(item.costPerTower) || 0;
                                const perProject = perTower * totalWTG;
                                const itemCategory = normalizeAdditionalCostCategory(item.category);
                                return (
                                  <tr
                                    key={item.id}
                                    className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors"
                                  >
                                    <td className="py-2 px-2 text-center font-mono font-bold text-xs text-[#0D3A6B] dark:text-blue-400 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                      {idx + 1}
                                    </td>
                                    <td className="py-1.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <select
                                        value={itemCategory}
                                        onChange={(e) =>
                                          updateAdditionalCostLine(item.id, "category", e.target.value)
                                        }
                                        className={`h-8 w-full px-2 text-xs font-semibold rounded border focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] cursor-pointer ${
                                          itemCategory === "logistics"
                                            ? "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/40"
                                            : "bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700"
                                        }`}
                                      >
                                        <option value="logistics">Logistics</option>
                                        <option value="other">Other / Optional</option>
                                      </select>
                                    </td>
                                    <td className="py-1.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <Input
                                        type="text"
                                        value={item.description}
                                        onChange={(e) =>
                                          updateAdditionalCostLine(item.id, "description", e.target.value)
                                        }
                                        placeholder={
                                          itemCategory === "logistics"
                                            ? `Logistics cost #${idx + 1} (e.g. Port handling, FAS/FOB transport, extra storage)...`
                                            : `Optional item #${idx + 1} description (e.g. Special coating, optional test)...`
                                        }
                                        className="h-8 px-2.5 text-xs md:text-xs bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
                                      />
                                    </td>
                                    <td className="py-1.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <div className="relative flex items-center">
                                        <span className="absolute left-2.5 text-xs text-muted-foreground font-mono select-none pointer-events-none">
                                          €
                                        </span>
                                        <Input
                                          type="number"
                                          min="0"
                                          step="any"
                                          value={item.costPerTower === 0 ? "" : item.costPerTower}
                                          onKeyDown={(e) => {
                                            if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                                          }}
                                          onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            updateAdditionalCostLine(
                                              item.id,
                                              "costPerTower",
                                              isNaN(val) ? 0 : Math.max(0, val)
                                            );
                                          }}
                                          placeholder="0.00"
                                          className="h-8 pl-6 pr-2 text-xs md:text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right rounded shadow-2xs"
                                        />
                                      </div>
                                    </td>
                                    <td className="py-2 px-4 text-right font-mono font-semibold text-xs text-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 whitespace-nowrap">
                                      € {perProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                    <td className="py-1.5 px-2.5 pr-3 border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                                      <div className="flex items-center gap-1.5">
                                        <Input
                                          type="text"
                                          value={item.notes || ""}
                                          onChange={(e) =>
                                            updateAdditionalCostLine(item.id, "notes", e.target.value)
                                          }
                                          placeholder="Notes / conditions (optional)..."
                                          className="h-8 px-2.5 text-xs md:text-xs bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs flex-1"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => deleteAdditionalCostLine(item.id)}
                                          className="p-1.5 text-muted-foreground hover:text-destructive rounded transition-colors cursor-pointer shrink-0"
                                          title="Remove additional cost"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                            {additionalCosts.length < MAX_ADDITIONAL_COST_LINES && (
                              <tr className="bg-slate-50/60 dark:bg-slate-900/40">
                                <td colSpan={6} className="py-2 px-3 border-b border-slate-300 dark:border-slate-700">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => addAdditionalCostLine("logistics")}
                                      className="h-7 px-2.5 text-xs font-semibold border-[#0D3A6B]/50 bg-[#0D3A6B]/5 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/15"
                                    >
                                      <Truck className="w-3.5 h-3.5 mr-1.5" />
                                      + Add Logistics Cost
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      onClick={() => addAdditionalCostLine("other")}
                                      className="h-7 px-2.5 text-xs font-semibold border-slate-400/50 text-foreground hover:bg-muted/60"
                                    >
                                      <Plus className="w-3.5 h-3.5 mr-1.5" />
                                      + Add Optional Cost
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            )}
                          </tbody>
                          <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold">
                            {addSummary.logisticsCount > 0 && (
                              <tr className="bg-[#0D3A6B]/5 dark:bg-blue-950/30 border-b border-slate-300 dark:border-slate-700">
                                <td
                                  colSpan={3}
                                  className="py-2 px-4 text-right font-bold text-[#0D3A6B] dark:text-blue-300 uppercase tracking-wider text-[11px] whitespace-nowrap border-r border-slate-300 dark:border-slate-700"
                                >
                                  Additional Logistics Subtotal ({addSummary.logisticsCount})
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-bold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 text-[#0D3A6B] dark:text-blue-300 whitespace-nowrap">
                                  € {addSummary.logisticsPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                                </td>
                                <td className="py-2 px-4 text-right font-mono font-bold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 text-[#0D3A6B] dark:text-blue-300 whitespace-nowrap">
                                  € {addSummary.logisticsPerProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="py-2 px-3 text-[11px] font-medium text-[#0D3A6B] dark:text-blue-300">
                                  Classified under Logistics (included in Landed Cost)
                                </td>
                              </tr>
                            )}
                            {addSummary.otherCount > 0 && (
                              <tr className="bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-300 dark:border-slate-700">
                                <td
                                  colSpan={3}
                                  className="py-2 px-4 text-right font-semibold text-muted-foreground uppercase tracking-wider text-[11px] whitespace-nowrap border-r border-slate-300 dark:border-slate-700"
                                >
                                  Other / Optional Costs Subtotal ({addSummary.otherCount})
                                </td>
                                <td className="py-2 px-3 text-right font-mono font-semibold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 text-foreground whitespace-nowrap">
                                  € {addSummary.otherPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                                </td>
                                <td className="py-2 px-4 text-right font-mono font-semibold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 text-foreground whitespace-nowrap">
                                  € {addSummary.otherPerProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="py-2 px-3 text-[11px] font-normal text-muted-foreground">
                                  Separate optional scope (not in Landed Cost)
                                </td>
                              </tr>
                            )}
                            <tr>
                              <td
                                colSpan={3}
                                className="py-2.5 px-4 text-center font-bold text-foreground uppercase tracking-wider text-xs whitespace-nowrap border-r border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60"
                              >
                                TOTAL SECTION 7 (LOGISTICS + OPTIONAL)
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-bold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[#0D3A6B] dark:text-blue-400 whitespace-nowrap">
                                € {addSummary.totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-bold text-xs tabular-nums border-r border-slate-300 dark:border-slate-700 bg-blue-50/30 dark:bg-blue-950/25 text-[#0D3A6B] dark:text-blue-400 whitespace-nowrap">
                                € {addSummary.totalPerProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-2.5 px-3 text-[11px] font-normal text-muted-foreground bg-slate-50/60 dark:bg-slate-900/40">
                                {totalWTG} WTG · Never included in Conversion
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Grand Total Summary Card - Per-Model Breakdown (Multi-Model) or Single-Model Totals */}
          {isMultiModel ? (
            <div className="bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-300 dark:border-slate-700 p-4 shadow-xs space-y-3 overflow-x-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-400">
                  Consolidated Multi-Model Project Summary
                </span>
                <span className="text-[11px] font-mono text-muted-foreground">
                  {portalTowerModels.length} Tower Models · {totalWTG} Total WTG
                </span>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700/80 text-[10.5px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2 px-3">Tower Model</th>
                    <th className="pb-2 px-3 text-center">Qty (WTG)</th>
                    <th className="pb-2 px-3 text-right">Direct Buy / Tower</th>
                    <th className="pb-2 px-3 text-right">Conversion / Tower</th>
                    <th className="pb-2 px-3 text-right">Total / Tower</th>
                    <th className="pb-2 px-3 text-right">Model Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {multiModelBreakdown.map((row) => {
                    const isActive = row.key === activeModelSpec.key;
                    return (
                      <tr
                        key={row.key}
                        onClick={() => handleSwitchModel(row.key)}
                        className={`cursor-pointer transition-colors ${isActive
                            ? "bg-blue-50/70 dark:bg-blue-950/35"
                            : "hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
                          }`}
                      >
                        <td className="py-2.5 px-3 font-bold text-foreground">
                          <span className="inline-flex items-center gap-1.5">
                            {row.shortLabel}
                            {isActive && (
                              <span className="text-[9.5px] uppercase font-semibold bg-[#0D3A6B] text-white px-1.5 py-0.5 rounded">
                                Active
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-foreground">
                          {row.qty} WTG
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                          € {row.directPerTowerEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-muted-foreground">
                          {CONVERSION_CURRENCY_SYMBOLS[row.conversionCurrency] || row.conversionCurrency}{" "}
                          {row.conversionPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0D3A6B] dark:text-blue-400">
                          € {row.totalPerTowerEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-[#0D3A6B] dark:text-blue-400">
                          € {row.totalModelEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t-2 border-slate-300 dark:border-slate-600">
                  <tr className="bg-white/70 dark:bg-slate-950/60">
                    <td className="py-3 px-3 font-bold uppercase tracking-wider text-foreground">
                      CONSOLIDATED PROJECT TOTAL
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-bold text-[#0D3A6B] dark:text-blue-400">
                      {totalWTG} WTG
                    </td>
                    <td colSpan={2} className="py-3 px-3 text-right text-[11px] text-muted-foreground">
                      Weighted Avg / Tower:
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-sm text-[#0D3A6B] dark:text-blue-400">
                      € {(consolidatedCurrencyTotals[0]?.totalPerTower || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-base text-[#0D3A6B] dark:text-blue-400">
                      € {(consolidatedCurrencyTotals[0]?.totalProject || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : consolidatedCurrencyTotals.length === 1 ? (
            <div className="bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-300 dark:border-slate-700 py-3 px-5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Cost Per Tower:
                </span>
                <div className="font-mono font-bold text-base text-[#0D3A6B] dark:text-blue-400">
                  {consolidatedCurrencyTotals[0].symbol} {consolidatedCurrencyTotals[0].totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  <span className="text-xs font-normal text-muted-foreground ml-1 font-sans">/ tower</span>
                </div>
              </div>

              <div className="hidden sm:block w-px h-5 bg-slate-300 dark:bg-slate-700" />

              <div className="flex items-center gap-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total Cost Per Project:
                </span>
                <div className="font-mono font-bold text-base text-[#0D3A6B] dark:text-blue-400">
                  {consolidatedCurrencyTotals[0].symbol} {consolidatedCurrencyTotals[0].totalProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50/80 dark:bg-slate-900/50 rounded-xl border border-slate-300 dark:border-slate-700 p-4 shadow-xs overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700/80 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    <th className="pb-2.5 px-3 font-semibold">Currency</th>
                    <th className="pb-2.5 px-3 font-semibold text-right">Total Cost Per Tower</th>
                    <th className="pb-2.5 px-3 font-semibold text-right">Total Cost Per Project</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {consolidatedCurrencyTotals.map((tot) => (
                    <tr key={tot.currency} className="text-sm">
                      <td className="py-2.5 px-3 font-bold text-slate-700 dark:text-slate-300">
                        {tot.currency} <span className="text-xs text-muted-foreground font-normal">({tot.symbol})</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-base text-[#0D3A6B] dark:text-blue-400">
                        {tot.symbol} {tot.totalPerTower.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        <span className="text-xs font-normal text-muted-foreground ml-1 font-sans">/ tower</span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-base text-[#0D3A6B] dark:text-blue-400">
                        {tot.symbol} {tot.totalProject.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Final Submit Quotation Card */}
          <div className="p-4 bg-card rounded-xl border border-border/70 space-y-4 shadow-xs mt-6">
            {/* Mandatory Offer Validity Period */}
            {(() => {
              const parsedDays = parseQuoteValidityDays(quoteValidityDaysInput);
              const previewValidUntil =
                parsedDays !== null ? formatIsoDateDmy(computeQuoteValidUntil(parsedDays)) : null;
              return (
                <div
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
                    quoteValidityError
                      ? "border-amber-400 bg-amber-50/60 dark:bg-amber-950/20 -mx-2 px-2 py-2 rounded-lg"
                      : "border-border/60"
                  }`}
                >
                  <div className="flex items-start gap-2 text-xs text-muted-foreground">
                    <Calendar className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-foreground">
                        Quotation Validity Period <span className="text-rose-600">*</span>:
                      </span>{" "}
                      Specify how many calendar days your firm offer remains valid from submission.
                      {previewValidUntil ? (
                        <span className="ml-1.5 inline-flex items-center px-2 py-0.5 rounded bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 font-semibold text-xs">
                          Valid until {previewValidUntil}
                        </span>
                      ) : quoteValidityError ? (
                        <span className="block text-xs font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                          Required: enter a whole number between {MIN_QUOTE_VALIDITY_DAYS} and {MAX_QUOTE_VALIDITY_DAYS} days before submitting.
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <div className="flex items-center gap-1">
                      {[30, 60, 90].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setQuoteValidityDaysInput(String(preset));
                            setQuoteValidityError(false);
                            setIsDirty(true);
                          }}
                          className={`h-8 px-2.5 rounded text-xs font-medium border transition-colors cursor-pointer ${
                            quoteValidityDaysInput === String(preset)
                              ? "bg-[#0D3A6B] text-white border-[#0D3A6B]"
                              : "bg-background text-muted-foreground border-border hover:border-[#0D3A6B]/50 hover:text-foreground"
                          }`}
                        >
                          {preset}d
                        </button>
                      ))}
                    </div>
                    <div className="relative flex items-center">
                      <Input
                        id="quote-validity-days-input"
                        type="number"
                        step="1"
                        min={MIN_QUOTE_VALIDITY_DAYS}
                        max={MAX_QUOTE_VALIDITY_DAYS}
                        required
                        value={quoteValidityDaysInput}
                        onKeyDown={(e) => {
                          if (e.key === "-" || e.key === "." || e.key === "," || e.key === "e" || e.key === "E") {
                            e.preventDefault();
                          }
                        }}
                        onChange={(e) => {
                          setQuoteValidityDaysInput(e.target.value);
                          setQuoteValidityError(false);
                          setIsDirty(true);
                        }}
                        placeholder="e.g. 30"
                        className={`h-8 pr-11 pl-2.5 text-xs md:text-xs font-medium w-36 bg-background text-right placeholder:font-normal ${
                          quoteValidityError
                            ? "border-amber-500 ring-1 ring-amber-500/40"
                            : "border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                        }`}
                      />
                      <span className="absolute right-2.5 text-xs text-muted-foreground select-none pointer-events-none">
                        days
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60">
              <div className="flex items-start gap-2 text-xs text-muted-foreground">
                <Mail className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-foreground">Automatic PDF Quotation Copy:</span>{" "}
                  Upon submission, an official PDF copy of your quotation will be emailed automatically
                  {data.manufacturerEmails && data.manufacturerEmails.length > 0 ? (
                    <span>
                      {" "}to <strong className="text-foreground">{data.manufacturerEmails.join(", ")}</strong>.
                    </span>
                  ) : (
                    <span> to your registered supplier contact(s).</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Input
                  type="email"
                  value={submittedCopyEmail}
                  onChange={(e) => setSubmittedCopyEmail(e.target.value)}
                  placeholder="Additional copy email (optional)"
                  className="h-8 text-xs md:text-xs w-full sm:w-64 bg-background"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="text-xs text-muted-foreground leading-relaxed">
                By submitting this quotation, you confirm that all direct procurement landed costs, conversion manufacturing operations and TCO requirements reflect your firm offer to Nordex Energy.
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto shrink-0">
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto border-[#0D3A6B]/40 text-[#0D3A6B] dark:text-blue-300 hover:bg-blue-50/50 dark:hover:bg-blue-950/40"
                  onClick={handleSaveDraft}
                  disabled={isSavingDraft || isSubmitting}
                >
                  <Save className="w-4 h-4 mr-2" />
                  {isSavingDraft ? "Saving Draft..." : "Save Draft"}
                </Button>
                <Button
                  size="lg"
                  className="w-full sm:w-auto shadow-md bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
                  onClick={handleSubmit}
                  disabled={isSubmitting || isSavingDraft}
                >
                  {isSubmitting ? "Submitting Quotation..." : (
                    <>
                      <Send className="w-4 h-4 mr-2" />
                      Submit Official Quotation
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Unsaved Changes Exit Confirmation Dialog */}
      <Dialog open={exitDialogOpen} onOpenChange={setExitDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
              Unsaved Quotation Changes
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              You have unsaved changes in your quotation for <strong className="text-foreground">{rfq.project}</strong>. Would you like to save your progress as a draft before leaving, or discard unsaved changes?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setExitDialogOpen(false)}
              disabled={isSavingDraft}
            >
              Stay on Page
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLeaveWithoutSaving}
              disabled={isSavingDraft}
              className="border-red-300 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              Leave Without Saving
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSaveAndLeave}
              disabled={isSavingDraft}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white"
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              {isSavingDraft ? "Saving..." : "Save Draft & Leave"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Validity Extension Dialog (Supplier submits request to Nordex GSM) */}
      <Dialog open={extensionModalOpen} onOpenChange={setExtensionModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Clock className="w-5 h-5 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
              Request RFQ Validity Extension
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              Submit an extension request to Nordex Global Supply Management for{" "}
              <strong className="text-foreground">{rfq.project}</strong> ({rfq.id}). Only Nordex GSMs can approve and update the link expiration date.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2 text-xs">
            {rfq.tokenExpiresAt && (
              <div className="rounded-md bg-muted/50 border border-border px-3 py-2 flex items-center justify-between">
                <span className="text-muted-foreground">Current Link Expiration:</span>
                <span className="font-mono font-bold text-foreground">
                  {String(rfq.tokenExpiresAt).slice(0, 10)}
                </span>
              </div>
            )}
            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                Additional Days Requested (1–30)
              </label>
              <Input
                type="number"
                min={1}
                max={30}
                value={extensionDays}
                onChange={(e) => setExtensionDays(e.target.value)}
                className="h-9 text-xs font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-foreground block">
                Reason / Justification *
              </label>
              <Textarea
                rows={3}
                value={extensionReason}
                onChange={(e) => setExtensionReason(e.target.value)}
                placeholder="E.g. Waiting for steel mill surcharge confirmation or engineering review..."
                className="text-xs"
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setExtensionModalOpen(false)}
              disabled={isRequestingExtension}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSubmitExtensionRequest}
              disabled={isRequestingExtension || extensionReason.trim().length < 3}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
            >
              <Clock className="w-3.5 h-3.5 mr-1.5" />
              {isRequestingExtension ? "Submitting..." : "Send Request to GSM"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unlock Tower Manufacturer Price Dialog (Mandatory justification before editing) */}
      <Dialog
        open={Boolean(tmPriceUnlockModal)}
        onOpenChange={(open) => {
          if (!open) setTmPriceUnlockModal(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Unlock className="w-5 h-5 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
              Unlock Tower Manufacturer Price
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              To maintain full price traceability, explain why the actual component price differs from the Nordex reference price before unlocking this field.
            </DialogDescription>
          </DialogHeader>
          {tmPriceUnlockModal && (
            <div className="space-y-3 py-2 text-xs">
              <div className="rounded-md bg-slate-50 dark:bg-slate-900 border border-border px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Component:</span>
                  <span className="font-semibold text-foreground">{tmPriceUnlockModal.component}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Supplier:</span>
                  <span className="font-semibold text-[#0D3A6B] dark:text-blue-400">
                    {tmPriceUnlockModal.supplier}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Nordex Reference Price:</span>
                  <span className="font-mono font-bold text-foreground">
                    {tmPriceUnlockModal.nordexPrice > 0
                      ? `€ ${tmPriceUnlockModal.nordexPrice.toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}`
                      : "—"}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-foreground block">
                  Justification for Price Deviation *
                </label>
                <Textarea
                  rows={3}
                  autoFocus
                  value={tmPriceUnlockModal.justification}
                  onChange={(e) =>
                    setTmPriceUnlockModal((prev) =>
                      prev ? { ...prev, justification: e.target.value } : null
                    )
                  }
                  placeholder="Explain the cost difference (e.g., updated supplier quote, local scope addition, revised component spec)..."
                  className="text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  This justification will be recorded in Comments and shown to Nordex Conversion upon submission.
                </p>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setTmPriceUnlockModal(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={confirmTmPriceUnlock}
              disabled={!tmPriceUnlockModal || tmPriceUnlockModal.justification.trim().length < 5}
              className="bg-[#0D3A6B] hover:bg-[#0A2E55] text-white font-semibold"
            >
              <Unlock className="w-3.5 h-3.5 mr-1.5" />
              Unlock & Edit Price
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
