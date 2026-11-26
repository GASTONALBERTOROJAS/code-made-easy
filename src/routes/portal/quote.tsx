import { createFileRoute } from "@tanstack/react-router";
import {
  getRfqByToken,
  submitQuoteByToken,
  type PortalContractMatrixEntry,
  type SubmitQuoteReceiptResult,
} from "@/functions/conversion-rfqs";
import { useState, useEffect, useMemo, Fragment } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
} from "lucide-react";

interface PortalQuoteData {
  rfq: any;
  tcoData?: any;
  bomItems: any[];
  conversionItems: any[];
  steelContractsDB?: any[];
  manufacturerEmails?: string[];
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
      antiDumpingPct: toEditableNum(r.antiDumpingPct ?? r.antiDumping),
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
    antiDumping: row.antiDumpingPct !== "" ? Number(row.antiDumpingPct) : 0,
    tariffPct: toNullableNum(row.tariffPct),
    quantity: toNullableNum(row.quantity),
    allocatedQty: row.quantity !== "" ? Number(row.quantity) : 0,
  }));
}

export interface InternalsMatrixRowData {
  id: string;
  component: string;
  subSpecs?: Array<{ label: string; value: string }>;
  contract: string;
  baselinePrice: number;
  currency: string;
  contractIncoterm: string;
  exchangeRate: number;
  logisticCost: number;
  deliveryIncoterm: string;
  handlingFeePct: number;
  antiDumpingPct: number;
  tariffPct: number;
  quantity: number;
}

function calculateInternalsRowTotal(row: InternalsMatrixRowData): {
  baseEur: number;
  dutiesEur: number;
  logisticEur: number;
  handlingEur: number;
  totalEachEur: number;
  totalRowLandedEur: number;
} {
  const fx = row.exchangeRate > 0 ? row.exchangeRate : 1.0;
  const baseEur = row.currency === "USD" ? (Number(row.baselinePrice) || 0) / fx : (Number(row.baselinePrice) || 0);
  const dutiesEur = baseEur * (((Number(row.antiDumpingPct) || 0) + (Number(row.tariffPct) || 0)) / 100);
  const logisticEur = Number(row.logisticCost) || 0;
  const handlingEur = (baseEur + logisticEur) * ((Number(row.handlingFeePct) || 0) / 100);
  const totalEachEur = baseEur + dutiesEur + logisticEur + handlingEur;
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

interface CommodityProcurementMatrixProps {
  title: string;
  unitLabel: string;
  logisticUnitLabel: string;
  targetQuantity?: number;
  zeroLogisticOnDap?: boolean;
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
  zeroLogisticOnDap = false,
  rows,
  onUpdateRow,
  onAddRow,
  onDeleteRow,
}: CommodityProcurementMatrixProps) {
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
      {/* Title Header with Action directly below title with ample spacing */}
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
              <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                Tariff %
              </th>
              <th className="py-3 px-2.5 text-center whitespace-nowrap !text-white border-r-2 border-white/40">
                Quantity {unitLabel}
              </th>

              {/* Results 2 columns */}
              <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                Total Each
              </th>
              <th className="py-3 px-3 pr-4 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                Total DAP
              </th>
              {onDeleteRow && <th className="w-8 py-3 px-1 !text-white" />}
            </tr>
          </thead>
          <tbody>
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
              return (
              <tr key={row.id} className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors">
                {/* 1. Component */}
                <td
                  className={`py-2 px-2.5 text-center font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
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
                  className={`py-2 px-2 text-right font-mono font-medium tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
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

                {/* 4. Surcharges */}
                <td
                  className={`py-2 px-2 text-right font-mono text-muted-foreground tabular-nums whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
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
                  ) : row.currency === "USD" ? (
                    `$ ${surchargesNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                  ) : (
                    `${surchargesNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
                  )}
                </td>

                {/* 5. Incoterms */}
                <td
                  className={`py-2 px-2 text-center font-mono font-semibold text-muted-foreground text-[11px] whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                  }`}
                >
                  {isSpotRow ? (
                    <select
                      value={row.contractIncoterm}
                      onChange={(e) => onUpdateRow(row.id, "contractIncoterm", e.target.value)}
                      className="h-8 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-2 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] shadow-2xs cursor-pointer"
                    >
                      <option value=""></option>
                      <option value="CIF">CIF</option>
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
                  className={`py-2 px-2 text-foreground text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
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

                {/* 7. Exchange Rate */}
                <td
                  className={`py-2 px-2 text-right font-mono text-muted-foreground tabular-nums whitespace-nowrap border-r-2 border-b border-slate-400 dark:border-slate-600 ${
                    isSpotRow ? "bg-white dark:bg-slate-950" : "bg-slate-50/70 dark:bg-slate-900/50"
                  }`}
                >
                  {isSpotRow ? (
                    <Input
                      type="number"
                      step="0.001"
                      min={0}
                      value={row.exchangeRate}
                      onKeyDown={(e) => {
                        if (e.key === "-" || e.key === "e" || e.key === "E") e.preventDefault();
                      }}
                      onChange={(e) => handleNumericChange("exchangeRate", e.target.value)}
                      className="h-8 px-2 text-xs font-mono font-semibold text-right w-20 bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] rounded shadow-2xs"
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
                      className={`py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 ${
                        isDapLocked ? "bg-slate-50/70 dark:bg-slate-900/50" : "bg-white dark:bg-slate-950"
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
                          className={`h-8 pl-5 pr-2 text-xs font-mono font-semibold text-right w-24 rounded shadow-2xs ${
                            isDapLocked
                              ? "bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 cursor-not-allowed opacity-80"
                              : "bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B]"
                          }`}
                        />
                      </div>
                    </td>
                  );
                })()}

                {/* 9. Incoterms (Editable Select) */}
                <td className="py-2 px-2 text-center border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <select
                    value={row.deliveryIncoterm}
                    onChange={(e) => onUpdateRow(row.id, "deliveryIncoterm", e.target.value)}
                    className="h-8 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border border-slate-300 dark:border-slate-700 rounded px-2 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] shadow-2xs cursor-pointer"
                  >
                    {(isSpotRow || row.deliveryIncoterm === "") && <option value=""></option>}
                    <option value="DAP">DAP</option>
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
                <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">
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

                {/* 13. Quantity (Editable) */}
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
              <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />

              {/* Column 13: Quantity Total */}
              <td className="py-2.5 px-2 text-center font-mono font-bold text-xs tabular-nums border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 text-foreground">
                {totals.totalQty.toLocaleString()} {unitLabel}
              </td>

              {/* Column 14: Total Each */}
              <td className="py-2.5 px-3 text-center font-mono font-normal text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-muted-foreground">
                —
              </td>

              {/* Column 15: Total DAP */}
              <td className="py-2.5 px-3 pr-4 text-center font-mono font-normal text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-blue-50/10 dark:bg-blue-950/10 text-muted-foreground">
                —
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

    setConversionCurrency(newCur);
    if (newCur === conversionTargetCurrency) {
      setConversionFxRate(1.0);
    } else if (conversionFxRate === 1.0 || oldCur === conversionTargetCurrency) {
      setConversionFxRate(DEFAULT_CONVERSION_FX[newCur] || 1.0);
    }
  };

  const handleConversionTargetCurrencyChange = (newTargetCur: string) => {
    if (newTargetCur === conversionTargetCurrency) return;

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

      setCosts((prev) => {
        const next = { ...prev };
        for (let i = 0; i < parsedValues.length; i++) {
          const targetIdx = startIdx + i;
          if (targetIdx < standardConversionItems.length) {
            const targetItem = standardConversionItems[targetIdx];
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
        if (targetItem) {
          setCosts((prev) => ({ ...prev, [targetItem.id]: singleVal }));
        }
      }
    }
  };
  const [grossSteel, setGrossSteel] = useState<number>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      return Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
    }
    return 0;
  });
  const [grossInput, setGrossInput] = useState<string>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      return String(initialGross);
    }
    return "0";
  });
  const [scrapInput, setScrapInput] = useState<string>(() => {
    if (data?.rfq) {
      const net = Number(data.rfq.steelTonnage) || 0;
      const initialGross = Number(data.rfq.grossSteelTonnage) || Math.round(net * 1.03);
      if (net > 0 && initialGross > 0) {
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
  const [submitReceipt, setSubmitReceipt] = useState<SubmitQuoteReceiptResult | null>(null);

  // Direct Procurement Matrix Rows (Steel Plates, Flanges, Door Frames)
  const [steelMatrix, setSteelMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(data?.rfq?.steelContracts, [
      {
        id: "steel-1",
        component: "Steel Mill 1",
        contract: "POSCO-2027-1",
        baselinePrice: 870,
        currency: "USD",
        surcharges: 3,
        contractIncoterm: "CIF",
        portOfEntry: "Leixeos",
        exchangeRate: 1.128,
        logisticCost: 30,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 10,
        tariffPct: 0,
        quantity: 600,
      },
      {
        id: "steel-2",
        component: "Steel Mill 2",
        contract: "Arcelor-2027-1",
        baselinePrice: 920,
        currency: "EUR",
        surcharges: 3,
        contractIncoterm: "CIF",
        portOfEntry: "Arcelor",
        exchangeRate: 1,
        logisticCost: 50,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 20,
        tariffPct: 0,
        quantity: 400,
      },
    ])
  );

  const [flangesMatrix, setFlangesMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(data?.rfq?.flangesContracts, [
      {
        id: "flange-1",
        component: "Item 1",
        contract: "WuxiPaike_2027(USD)",
        baselinePrice: 5000,
        currency: "USD",
        surcharges: 3,
        contractIncoterm: "DAP",
        portOfEntry: "Leixeos",
        exchangeRate: 1.128,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 8.8,
      },
      {
        id: "flange-2",
        component: "Item 1",
        contract: "WuxiPaike_2027(EUR)",
        baselinePrice: 5000,
        currency: "EUR",
        surcharges: 3,
        contractIncoterm: "DAP",
        portOfEntry: "Arcelor",
        exchangeRate: 1,
        logisticCost: 0,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 0,
        tariffPct: 0,
        quantity: 1.2,
      },
    ])
  );

  const [doorFramesMatrix, setDoorFramesMatrix] = useState<MatrixRowData[]>(() =>
    hydrateMatrixFromSaved(data?.rfq?.doorFramesContracts, [
      {
        id: "door-1",
        component: "Item 1",
        contract: "A_2027",
        baselinePrice: 3000,
        currency: "USD",
        surcharges: 3,
        contractIncoterm: "DAP",
        portOfEntry: "Leixeos",
        exchangeRate: 1.128,
        logisticCost: 500,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 10,
        tariffPct: 0,
        quantity: 500,
      },
      {
        id: "door-2",
        component: "NX",
        contract: "NX_2027",
        baselinePrice: 3000,
        currency: "EUR",
        surcharges: 3,
        contractIncoterm: "DAP",
        portOfEntry: "Arcelor",
        exchangeRate: 1,
        logisticCost: 500,
        deliveryIncoterm: "DAP",
        handlingFeePct: 3,
        antiDumpingPct: 20,
        tariffPct: 0,
        quantity: 500,
      },
    ])
  );

  const [internalsMatrix, setInternalsMatrix] = useState<InternalsMatrixRowData[]>(() => [
    {
      id: "int-mech",
      component: "Interior mechanical internals",
      contract: "Eiffage-NX2026",
      baselinePrice: 3000,
      currency: "EUR",
      contractIncoterm: "FCA",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-small",
      component: "Small parts",
      contract: "Resolux",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-supply-cable",
      component: "Supply cable",
      contract: "none / Far East / Lynxeo / Prysmian",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-net-cable",
      component: "Network cable",
      contract: "LAPP",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-lighting",
      component: "Tower Lighting",
      contract: "Weidmüller-NX2026 (DAP)",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-clamps",
      component: "Powercable clamps (ID Technik)",
      contract: "ID Technik",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-lift",
      component: "Service lift",
      subSpecs: [
        { label: "signal & sound", value: "no" },
        { label: "emergency pull cord", value: "no" },
        { label: "call function control panel", value: "no" },
      ],
      contract: "Hailo",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-ladder",
      component: "Ladder",
      subSpecs: [
        { label: "Fall arrest", value: "Avanti" },
        { label: "Resting platform", value: "Hailo" },
      ],
      contract: "3S",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-door",
      component: "Tower door",
      subSpecs: [
        { label: "Spec", value: "A1 - RC2, panic handle, single lock" },
      ],
      contract: "Standard NDX",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-aviation",
      component: "Tower Aviation Light (TAVL)",
      contract: "Quantec / Saprem",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
    {
      id: "int-tarpaulins",
      component: "Tarpaulins",
      contract: "Hugo Dreves",
      baselinePrice: 0,
      currency: "EUR",
      contractIncoterm: "DAP",
      exchangeRate: 1.0,
      logisticCost: 0,
      deliveryIncoterm: "DAP",
      handlingFeePct: 0,
      antiDumpingPct: 0,
      tariffPct: 0,
      quantity: 10,
    },
  ]);

  const updateInternalsRow = (id: string, field: keyof InternalsMatrixRowData, val: string | number) => {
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
    setter((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: typeof value === "number" ? Math.max(0, value) : value } : row))
    );
  };

  const addMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<MatrixRowData[]>>,
    defaultCurrency: string = "EUR"
  ) => {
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
        quantity: "",
      },
    ]);
  };

  const deleteMatrixRow = (
    setter: React.Dispatch<React.SetStateAction<MatrixRowData[]>>,
    id: string
  ) => {
    setter((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const [expandedContracts, setExpandedContracts] = useState<Record<string, boolean>>({
    steel: false,
    flanges: false,
    doorframes: false,
    internals: false,
    conversion: false,
    tco: false,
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
    });

  const collapseAll = () =>
    setExpandedContracts({
      steel: false,
      flanges: false,
      doorframes: false,
      internals: false,
      conversion: false,
      tco: false,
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
    setExpandedConversionCategories(all);
  };

  const collapseAllConversionCategories = () => {
    setExpandedConversionCategories({});
  };
  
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
    }
  }, [data]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full border-danger/30 shadow-lg">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto w-12 h-12 bg-danger/10 rounded-full flex items-center justify-center mb-4">
              <Lock className="w-6 h-6 text-danger" />
            </div>
            <CardTitle className="text-xl">Access Denied</CardTitle>
            <CardDescription className="text-base mt-2">{error}</CardDescription>
          </CardHeader>
          <CardContent className="text-center text-sm text-muted-foreground">
            The quotation link accessed is invalid, has expired, or the quotation was already submitted and the 24-hour editing grace period has closed. Please contact Nordex Global Supply Chain.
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
  const tcoSpecs = tcoData?.specs;

  const tcoRows = useMemo(() => {
    const specs = tcoData?.specs;
    const modelStr = `${rfq?.model || ""} ${specs?.turbineModel || ""} ${specs?.climateVariant || ""}`.toUpperCase();
    const isCcv = modelStr.includes("CCV") || (specs?.climateVariant || "").toUpperCase().includes("COLD");
    const climateStr = isCcv ? "CCV (Cold Climate Variant)" : "NCV (Normal Climate Variant)";

    // 1. Surface Protection & Coating
    const paintingStr = specs?.paintingSystem || rfq?.paintingSystem || "C3 / C4 (h) - standard";

    // 2. Tower Door Variant & Security Lock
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
        id: "tco-paint",
        category: "Surface Protection & Coating",
        parameter: "Corrosion Protection / Painting System",
        specification: paintingStr,
        impact: "Tower Shell External & Internal Coating",
      },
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
  const netSteel = Number(rfq?.steelTonnage) || 0;
  const totalWTG = Number(rfq?.qty) || 1;
  const defaultGross = netSteel > 0 ? Math.round(netSteel * 1.03) : 0;
  const effectiveGross = grossSteel >= netSteel && grossSteel > 0 ? grossSteel : defaultGross;
  const displayDiff = Math.max(0, effectiveGross - netSteel);
  const displayScrap = netSteel > 0 && parseFloat(scrapInput) >= 0 ? parseFloat(scrapInput).toFixed(1) : "3.0";
  const isGrossBelowMin = grossInput.trim() !== "" && !isNaN(Number(grossInput)) && Number(grossInput) < netSteel;

  const handleGrossInputChange = (raw: string) => {
    setGrossInput(raw);
    const val = Number(raw);
    if (raw.trim() !== "" && !isNaN(val) && val >= netSteel && netSteel > 0) {
      setGrossSteel(val);
      const calc = (((val - netSteel) / netSteel) * 100).toFixed(1);
      setScrapInput(calc);
    }
  };

  const handleGrossInputBlur = () => {
    const val = Number(grossInput);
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
    setScrapInput("3.0");
    if (netSteel > 0) {
      setGrossSteel(defaultGross);
      setGrossInput(String(defaultGross));
    }
  };

  const effectiveConversionFx = conversionCurrency === conversionTargetCurrency ? 1.0 : (conversionFxRate > 0 ? conversionFxRate : 1.0);
  const conversionSymbol = CONVERSION_CURRENCY_SYMBOLS[conversionCurrency] || conversionCurrency;
  const targetSymbol = CONVERSION_CURRENCY_SYMBOLS[conversionTargetCurrency] || conversionTargetCurrency;

  const totalLocalPerTower = standardConversionItems.reduce(
    (sum, item) => sum + (Number(costs[item.id]) || 0),
    0
  );
  const totalLocalProjectCost = totalLocalPerTower * totalWTG;

  const costPerTower = standardConversionItems.reduce(
    (sum, item) => sum + (Number(costs[item.id]) || 0) / effectiveConversionFx,
    0
  );
  const totalProjectCost = costPerTower * totalWTG;

  const handleSubmit = async () => {
    if (!search.token) return;
    const hasNegative = Object.values(costs).some((c) => (Number(c) || 0) < 0);
    if (hasNegative) {
      alert("Manufacturing process costs cannot be negative.");
      return;
    }
    setIsSubmitting(true);
    try {
      const updates = standardConversionItems.map((item) => {
        const matchedCat = CONVERSION_CATEGORIES.find((cat) =>
          cat.items.some((ci) => ci.toLowerCase() === String(item.name || "").toLowerCase())
        );
        const localVal = Number(costs[item.id]) || 0;
        return {
          id: item.id,
          name: item.name,
          category: matchedCat?.category || "Conversion",
          localCost: localVal,
          cost: localVal / effectiveConversionFx,
          comments: conversionComments[item.id] || "",
        };
      });

      const directProcurementEur =
        steelMatrixSummary.totalLanded +
        flangesMatrixSummary.totalLanded +
        doorFramesMatrixSummary.totalLanded +
        internalsMatrixSummary.totalLanded;
      const grandProjectEur = directProcurementEur + totalProjectCost;
      const grandPerTowerEur = totalWTG > 0 ? grandProjectEur / totalWTG : grandProjectEur;

      const receipt = await submitQuoteByToken({
        data: {
          token: search.token as string,
          netSteelTonnage: netSteel,
          scrapPct: parseFloat(displayScrap || "3") || 3,
          grossSteelTonnage: effectiveGross,
          sapProjectCode: tcoData?.sapCode || null,
          milestone: "M1 - Quotation",
          towerVariant: rfq?.variantLabel || tcoSpecs?.towerVariant || null,
          flangeCurrency,
          flangeExchangeRate: flangeFxRate,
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
          steelContracts: serializeMatrixForDb(steelMatrix),
          flangesContracts: serializeMatrixForDb(flangesMatrix),
          doorFramesContracts: serializeMatrixForDb(doorFramesMatrix),
          doorFrameDirectives: {
            securityDoorLock: tcoSpecs?.doorLock || "Heavy-Duty Security 3-Point Lock",
            openDoorDetection: tcoSpecs?.openDoorDetection || "Microswitch wired to bottom cabinet SCADA",
            corrosionProtection: tcoSpecs?.paintingSystem || rfq?.paintingSystem || "ISO 12944 C5-M High Durability",
          },
          internalsContracts: internalsMatrix.map((row) => ({
            component: row.component,
            subSpecs: row.subSpecs,
            contract: row.contract,
            baselinePrice: row.baselinePrice,
            currency: row.currency,
            contractIncoterm: row.contractIncoterm,
            exchangeRate: row.exchangeRate,
            logisticCost: row.logisticCost,
            deliveryIncoterm: row.deliveryIncoterm,
            handlingFeePct: row.handlingFeePct,
            antiDumpingPct: row.antiDumpingPct,
            tariffPct: row.tariffPct,
            quantity: row.quantity,
          })),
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

  const consolidatedCurrencyTotals = useMemo(() => {
    const directProcurementEur =
      steelMatrixSummary.totalLanded +
      flangesMatrixSummary.totalLanded +
      doorFramesMatrixSummary.totalLanded +
      internalsMatrixSummary.totalLanded;

    if (conversionTargetCurrency === "EUR") {
      const grandTotalProject = directProcurementEur + totalProjectCost;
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

    const procurementPerTowerEur = totalWTG > 0 ? directProcurementEur / totalWTG : 0;
    return [
      {
        currency: "EUR",
        symbol: "€",
        totalPerTower: procurementPerTowerEur,
        totalProject: directProcurementEur,
      },
      {
        currency: conversionTargetCurrency,
        symbol: targetSymbol,
        totalPerTower: costPerTower,
        totalProject: totalProjectCost,
      },
    ];
  }, [
    steelMatrixSummary.totalLanded,
    flangesMatrixSummary.totalLanded,
    doorFramesMatrixSummary.totalLanded,
    internalsMatrixSummary.totalLanded,
    conversionTargetCurrency,
    targetSymbol,
    totalProjectCost,
    costPerTower,
    totalWTG,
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

  return (
    <div className="min-h-screen bg-muted/20 pb-20">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-5 px-6 shadow-md">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center">
            <h1 className="text-2xl font-bold !text-white text-white tracking-tight">Nordex Partner Portal</h1>
          </div>
          <div className="bg-white/10 border border-white/20 rounded-lg px-4 py-2 text-right backdrop-blur-xs">
            <span className="text-[10.5px] uppercase tracking-wider font-semibold text-white/75 block">
              Manufacturing Partner
            </span>
            <span className="font-bold text-white text-sm sm:text-base tracking-tight block mt-0.5">
              {rfq.manufacturerName}
            </span>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="max-w-5xl mx-auto mt-6 px-4 space-y-6">
        {/* Project Information - 5 Executive KPI Blocks */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* 1. Offer ID */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Offer ID
            </span>
            <div className="mt-1.5">
              <span className="font-mono font-bold text-sm text-primary block truncate" title={rfq.id}>
                {rfq.id}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                Official RFQ Tender
              </span>
            </div>
          </div>

          {/* 2. Project ID / SAP */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Project ID / SAP
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-sm text-foreground block truncate" title={rfq.project}>
                {rfq.project}
              </span>
              <span className="font-mono text-[10px] text-muted-foreground block mt-0.5 truncate">
                SAP: {tcoData?.projectKey || `PRJ-${(rfq.project || "NDX").replace(/\s+/g, "").substring(0, 5).toUpperCase()}-01`}
              </span>
            </div>
          </div>

          {/* 3. Milestone */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Milestone
            </span>
            <div className="mt-1.5">
              <span className="font-semibold text-sm text-foreground block truncate">
                M1 - Quotation
              </span>
              <span className="text-[10px] text-primary font-medium block mt-0.5">
                Target: Q2 2027
              </span>
            </div>
          </div>

          {/* 4. Tower Type */}
          <div className="bg-card rounded-xl border border-border/70 p-3.5 shadow-xs flex flex-col justify-between">
            <span className="text-[10.5px] uppercase font-semibold text-muted-foreground tracking-wider block">
              Tower Type
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-xs text-foreground block truncate" title={rfq.model}>
                {rfq.model}
              </span>
              <span className="text-[10px] text-muted-foreground block mt-0.5">
                {tcoSpecs?.towerVariant ? `Variant ${tcoSpecs.towerVariant}` : "Steel Tubular"}
              </span>
            </div>
          </div>

          {/* 5. Tower Quantity */}
          <div className="bg-card rounded-xl border border-primary/25 bg-primary/5 p-3.5 shadow-xs flex flex-col justify-between col-span-2 sm:col-span-1">
            <span className="text-[10.5px] uppercase font-semibold text-primary tracking-wider block">
              Tower Quantity
            </span>
            <div className="mt-1.5">
              <span className="font-bold text-base text-primary font-mono block">
                {totalWTG} {totalWTG === 1 ? "Tower" : "Towers"} (WTG)
              </span>
              <span className="text-[10px] text-primary/80 font-medium block mt-0.5">
                Complete Sets Scope
              </span>
            </div>
          </div>
        </div>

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
              </div>
            </div>

            {expandedContracts.steel && (
              <div className="p-4 pt-4 space-y-6 border-t border-border/40 bg-muted/5">
                {/* 1. Scrap & Material Flow Visualizer */}
                <div className="bg-card rounded-xl border border-border/70 p-3 shadow-xs">
                  <div className="flex flex-col sm:flex-row items-center justify-start gap-3 sm:gap-4 flex-wrap">
                    {/* Left: Net Weight */}
                    <div className="bg-muted/30 rounded-lg py-2 px-3.5 border border-border/50 min-w-[190px]">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Net Steel Weight
                        </span>
                        <span className="text-[9.5px] text-muted-foreground/80">Nordex</span>
                      </div>
                      <div className="font-mono font-bold text-base text-foreground mt-0.5">
                        {netSteel.toLocaleString()} <span className="text-xs font-sans font-normal text-muted-foreground">t Net</span>
                      </div>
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
                          Gross Steel Required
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
                            className={`h-7.5 w-24 font-mono font-bold text-sm bg-background px-2 transition-colors ${
                              isGrossBelowMin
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
                    </div>
                  </div>
                </div>

                {/* 2. Direct Procurement Matrix (Fix Nordex / Fix Supplier) */}
                <CommodityProcurementMatrix
                  title="Contract Details"
                  unitLabel="Tn"
                  logisticUnitLabel="€/TN"
                  targetQuantity={effectiveGross}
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
              </div>
            </div>

            {expandedContracts.flanges && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                <CommodityProcurementMatrix
                  title="Contract Details"
                  unitLabel="Sets"
                  logisticUnitLabel="€/Set"
                  targetQuantity={totalWTG}
                  zeroLogisticOnDap
                  rows={flangesMatrix}
                  onUpdateRow={(id, field, val) => {
                    if (
                      (field === "deliveryIncoterm" || field === "contractIncoterm") &&
                      String(val).toUpperCase() === "DAP"
                    ) {
                      setFlangesMatrix((prev) =>
                        prev.map((row) =>
                          row.id === id ? { ...row, [field]: String(val), logisticCost: 0 } : row
                        )
                      );
                      return;
                    }
                    updateMatrixRow(setFlangesMatrix, id, field, val);
                  }}
                  onAddRow={() => addMatrixRow(setFlangesMatrix, "EUR")}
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
              </div>
            </div>

            {expandedContracts.doorframes && (
              <div className="p-4 pt-3 space-y-4 border-t border-border/40 bg-muted/5">
                <CommodityProcurementMatrix
                  title="Contract Details"
                  unitLabel="Units"
                  logisticUnitLabel="€/Unit"
                  targetQuantity={totalWTG}
                  rows={doorFramesMatrix}
                  onUpdateRow={(id, field, val) => updateMatrixRow(setDoorFramesMatrix, id, field, val)}
                  onAddRow={() => addMatrixRow(setDoorFramesMatrix, "EUR")}
                  onDeleteRow={(id) => deleteMatrixRow(setDoorFramesMatrix, id)}
                />

                {/* Door Frame TCO Technical Specifications */}
                <div className="p-3.5 bg-muted/30 rounded-lg border border-border/70 space-y-2 text-xs">
                  <span className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px] block">
                    Technical Directives (TCO Specs)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Security Door Lock</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.doorLock || "Heavy-Duty Security 3-Point Lock"}</div>
                    </div>
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Open Door Detection</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.openDoorDetection || "Microswitch wired to bottom cabinet SCADA"}</div>
                    </div>
                    <div className="p-2.5 bg-background rounded-lg border border-border/60 space-y-1">
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase block">Corrosion Protection</span>
                      <div className="font-medium text-foreground text-[11px]">{tcoSpecs?.paintingSystem || rfq?.paintingSystem || "ISO 12944 C5-M High Durability"}</div>
                    </div>
                  </div>
                </div>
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
              </div>
            </div>

            {expandedContracts.internals && (
              <div className="p-4 pt-4 space-y-5 border-t border-border/40 bg-muted/5">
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
                    <table className="w-full text-left text-xs border-collapse min-w-[1240px]">
                      <thead className="bg-[#0D3A6B] text-white">
                        {/* Column Headers */}
                        <tr className="border-b border-[#0A2E55] text-[10.5px] font-bold uppercase tracking-wider text-white">
                          {/* Nordex 4 columns (Fix Nordex) */}
                          <th className="py-3 px-3 text-left whitespace-nowrap !text-white border-r border-white/20">Component</th>
                          <th className="py-3 px-2.5 whitespace-nowrap !text-white border-r border-white/20">Contract</th>
                          <th className="py-3 px-2.5 text-right whitespace-nowrap !text-white border-r border-white/20">Price</th>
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
                          <th className="py-3 px-2 text-right whitespace-nowrap !text-white border-r border-white/20">
                            Tariff %
                          </th>
                          <th className="py-3 px-2.5 text-center whitespace-nowrap !text-white border-r-2 border-white/40">
                            Quantity
                          </th>

                          {/* Results 2 columns */}
                          <th className="py-3 px-3 text-right font-bold !text-white whitespace-nowrap border-r border-white/20">
                            Total Each
                          </th>
                          <th className="py-3 px-3 pr-4 text-right font-bold !text-white whitespace-nowrap">
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {internalsMatrixSummary.calculatedRows.map((row) => (
                          <tr key={row.id} className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors">
                            {/* 1. Component with subSpecs */}
                            <td className="py-2.5 px-3 font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                              <div className="font-semibold text-foreground">{row.component}</div>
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

                            {/* 2. Contract */}
                            <td className="py-2.5 px-2.5 font-mono text-[11px] font-semibold text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                              {row.contract}
                            </td>

                            {/* 3. Baseline Price */}
                            <td className="py-2.5 px-2.5 text-right font-mono font-medium tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top">
                              {row.baselinePrice > 0 ? `€ ${row.baselinePrice.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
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

                            {/* 6. Logistic Cost (Locked for Tower Manufacturer) */}
                            <td
                              className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 align-top"
                              title="Logistic cost defined by Nordex Internals contracts (read-only)"
                            >
                              <div className="relative flex items-center justify-end">
                                <span className="absolute left-2 text-[11px] text-muted-foreground font-mono select-none pointer-events-none">€</span>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  disabled
                                  readOnly
                                  value={row.logisticCost !== undefined && row.logisticCost !== null ? row.logisticCost : 0}
                                  className="h-8 pl-5 pr-2 text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 text-right w-24 rounded shadow-2xs cursor-not-allowed opacity-80"
                                />
                              </div>
                            </td>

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
                            <td className="py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 align-top">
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

                            {/* 11. Quantity (Locked for Tower Manufacturer) */}
                            <td
                              className="py-2 px-2 text-center border-r-2 border-b border-slate-400 dark:border-slate-600 bg-slate-50/70 dark:bg-slate-900/50 align-top"
                              title="Quantity defined by Nordex project scope (read-only)"
                            >
                              <Input
                                type="number"
                                step="1"
                                min={0}
                                disabled
                                readOnly
                                value={row.quantity !== undefined && row.quantity !== null ? row.quantity : ""}
                                className="h-8 px-2 text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800/70 text-muted-foreground border-slate-300 dark:border-slate-700 text-center w-20 mx-auto rounded shadow-2xs cursor-not-allowed opacity-80"
                              />
                            </td>

                            {/* 12. Total Each */}
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-foreground whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 align-top">
                              € {row.calc.totalEachEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>

                            {/* 13. Total Landed */}
                            <td className="py-2.5 px-3 pr-4 text-right font-mono font-bold tabular-nums text-primary whitespace-nowrap border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20 align-top">
                              € {row.calc.totalRowLandedEur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t-2 border-slate-400 dark:border-slate-600 font-bold">
                        <tr className="hover:bg-blue-50/10 dark:hover:bg-slate-900/40 transition-colors">
                          {/* Column 1: Component */}
                          <td className="py-2.5 px-3 text-center font-bold text-foreground uppercase tracking-wider text-xs whitespace-nowrap border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60">
                            TOTAL
                          </td>

                          {/* Columns 2-4: Contract Specs */}
                          <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
                          <td className="py-2.5 px-2.5 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40" />
                          <td className="py-2.5 px-2 border-r-2 border-b border-slate-400 dark:border-slate-600 bg-slate-50/60 dark:bg-slate-900/40" />

                          {/* Columns 5-10: Logistics & Customs */}
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />
                          <td className="py-2.5 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950" />

                          {/* Column 11: Quantity Total */}
                          <td className="py-2.5 px-2 text-center font-mono font-bold text-xs tabular-nums border-r-2 border-b border-slate-400 dark:border-slate-600 bg-white dark:bg-slate-950 text-foreground">
                            {internalsMatrixSummary.totalQty.toLocaleString()} lots
                          </td>

                          {/* Column 12: Total Each */}
                          <td className="py-2.5 px-3 text-center font-mono font-normal text-xs tabular-nums border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-900/40 text-muted-foreground">
                            —
                          </td>

                          {/* Column 13: Total Landed */}
                          <td className="py-2.5 px-3 pr-4 text-right font-mono font-bold tabular-nums text-white whitespace-nowrap border-b border-slate-300 dark:border-slate-700 bg-blue-50/20 dark:bg-blue-950/20">
                            <span className="bg-[#0D3A6B] text-white px-2.5 py-1 rounded text-xs font-bold inline-block shadow-2xs tracking-tight">
                              € {internalsMatrixSummary.totalLanded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </td>
                        </tr>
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
              </div>
            </div>

            {expandedContracts.conversion && (
              <div className="p-4 pt-3 space-y-6 border-t border-border/40 bg-muted/5">
                {/* Pre-fill CRA or SPOT Match Banner */}
                {rfq.prefillMatchTier && (
                  <Card className={`shadow-xs overflow-hidden ${
                    rfq.prefillMatchTier === "cra"
                      ? "border-purple-500/40 bg-purple-500/5 dark:bg-purple-950/20"
                      : "border-blue-500/30 bg-blue-50/40 dark:bg-blue-950/20"
                  }`}>
                    <CardContent className="p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div className={`p-2 rounded-lg mt-0.5 ${
                            rfq.prefillMatchTier === "cra"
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
                              <span className={`text-[10px] font-mono px-2 py-0.5 rounded font-semibold uppercase tracking-wider ${
                                rfq.prefillMatchTier === "cra"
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
                            className={`shadow-xs text-xs font-semibold h-9 px-4 flex items-center gap-2 ${
                              rfq.prefillMatchTier === "cra"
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
                          <th className="py-3 px-3 text-center whitespace-nowrap !text-white border-r border-white/20 w-12">#</th>
                          <th className="py-3 px-4 text-left whitespace-nowrap !text-white border-r border-white/20">Manufacturing Process / Operation</th>
                          <th className="py-3 px-4 text-right whitespace-nowrap !text-white border-r border-white/20 w-48">
                            Offered Cost ({conversionSymbol}/tower)
                          </th>
                          <th className="py-3 px-3 text-center whitespace-nowrap !text-white border-r border-white/20 w-36">
                            Exchange Rate (1 {conversionTargetCurrency} =)
                          </th>
                          <th className="py-3 px-4 text-right whitespace-nowrap !text-white pr-4 w-44">
                            Cost per Tower ({targetSymbol}/tower)
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {CONVERSION_CATEGORIES.map((cat, catIdx) => {
                          const isCatExpanded = Boolean(expandedConversionCategories[cat.category]);
                          const categoryItems = standardConversionItems.filter((it) =>
                            (cat.items as readonly string[]).includes(it.name)
                          );
                          const categoryLocalTotal = categoryItems.reduce(
                            (sum, it) => sum + (Number(costs[it.id]) || 0),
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
                                      ({cat.description})
                                    </span>
                                  </div>
                                </td>
                                <td className="text-right py-2.5 px-4 font-mono text-xs font-bold text-[#0D3A6B] dark:text-blue-400 border-r border-slate-300 dark:border-slate-700">
                                  {conversionSymbol} {categoryLocalTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="text-center py-2.5 px-3 font-mono text-[11px] text-muted-foreground border-r border-slate-300 dark:border-slate-700">
                                  1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                                </td>
                                <td className="text-right py-2.5 px-4 font-mono text-xs font-bold text-[#0D3A6B] dark:text-blue-400 pr-4 border-slate-300 dark:border-slate-700">
                                  {targetSymbol} {categoryEurTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                              </tr>

                              {/* Operation Rows */}
                              {isCatExpanded && categoryItems.map((item) => {
                                const globalIdx = standardConversionItems.findIndex((x) => x.name === item.name) + 1;
                                const itemLocalCost = Number(costs[item.id]) || 0;
                                const itemEurCost = itemLocalCost / effectiveConversionFx;
                                return (
                                  <tr key={item.id} className="hover:bg-blue-50/20 dark:hover:bg-slate-900/60 transition-colors">
                                    <td className="text-center font-mono text-xs text-muted-foreground py-2 px-2 border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                      {globalIdx}
                                    </td>
                                    <td className="font-medium text-xs pl-3 pr-3 py-2 text-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                      <div className="flex flex-col gap-1">
                                        <span className="font-semibold">{item.name}</span>
                                        {(item.name === "Mark-up, Profit, Overheads" || item.name === "OTHERS") && (
                                          <input
                                            type="text"
                                            placeholder={item.name === "OTHERS" ? "Specify description & details..." : "Comments / details (free text)..."}
                                            value={conversionComments[item.id] || ""}
                                            onChange={(e) => {
                                              const val = e.target.value;
                                              setConversionComments((prev) => ({ ...prev, [item.id]: val }));
                                            }}
                                            className="h-5.5 w-full text-[10px] px-2 py-0.5 bg-slate-100/70 dark:bg-slate-900/50 text-foreground placeholder:text-muted-foreground/50 border border-slate-200/90 dark:border-slate-800 rounded focus:border-[#0D3A6B] focus:bg-white dark:focus:bg-slate-950 focus:outline-none transition-colors"
                                          />
                                        )}
                                      </div>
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
                                          className="h-8 pl-6 pr-2 text-xs font-mono font-semibold bg-white dark:bg-slate-900 text-foreground border-slate-300 dark:border-slate-700 focus:border-[#0D3A6B] focus:ring-1 focus:ring-[#0D3A6B] text-right rounded shadow-2xs"
                                          value={costs[item.id] === undefined ? (item.name === "OTHERS" ? "0" : "") : (costs[item.id] === 0 ? (item.name === "OTHERS" ? "0" : "") : costs[item.id])}
                                          onFocus={(e) => {
                                            if (item.name === "OTHERS" && costs[item.id] === 0) {
                                              e.target.select();
                                            }
                                          }}
                                          onKeyDown={(e) => {
                                            if (e.key === "-" || e.key === "e" || e.key === "E") {
                                              e.preventDefault();
                                            }
                                          }}
                                          onPaste={(e) => handlePasteOnConversionItem(e, globalIdx - 1)}
                                          onChange={(e) => {
                                            const val = parseFloat(e.target.value);
                                            setCosts(prev => ({ ...prev, [item.id]: isNaN(val) ? 0 : Math.max(0, val) }));
                                          }}
                                          placeholder="0.00"
                                        />
                                      </div>
                                    </td>
                                    <td className="text-center py-2 px-3 font-mono text-xs text-muted-foreground border-r border-b border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                                      1 {conversionTargetCurrency} = {conversionCurrency === conversionTargetCurrency ? "1.000" : effectiveConversionFx.toFixed(3)} {conversionCurrency}
                                    </td>
                                    <td className="text-right py-2 px-4 font-mono font-semibold text-xs text-foreground pr-4 border-b border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50">
                                      {targetSymbol} {itemEurCost.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>
                                  </tr>
                                );
                              })}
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
                          <td className="py-2.5 px-4 pr-4 text-right font-mono font-bold text-xs tabular-nums border-b border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[#0D3A6B] dark:text-blue-400">
                            {targetSymbol} {costPerTower.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / tower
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
                            className={`hover:bg-blue-50/20 dark:hover:bg-slate-800/40 transition-colors ${
                              idx % 2 === 1 ? "bg-slate-50/40 dark:bg-slate-900/20" : "bg-white dark:bg-slate-950"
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

          {/* Grand Total Summary Card - Consolidated Per Currency */}
          {consolidatedCurrencyTotals.length === 1 ? (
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
                  className="h-8 text-xs w-full sm:w-64 bg-background"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="text-xs text-muted-foreground leading-relaxed">
                By submitting this quotation, you confirm that all direct procurement landed costs, conversion manufacturing operations and TCO requirements reflect your firm offer to Nordex Energy.
              </div>
              <Button size="lg" className="w-full sm:w-auto shadow-md shrink-0 bg-[#0D3A6B] hover:bg-[#0A2E55] text-white" onClick={handleSubmit} disabled={isSubmitting}>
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
  );
}
