import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, Clock, EyeOff, Layers, ShieldAlert, Truck } from "lucide-react";

export interface LeadTimeAllowedManufacturer {
  manufacturerId?: string | null;
  manufacturerName?: string | null;
  name?: string | null;
  transitTimeWeeks?: number | string | null;
  transitTime?: number | string | null;
  routes?: Array<{
    weeks?: number | string | null;
    transitTimeWeeks?: number | string | null;
  }> | null;
}

export interface LeadTimeContractRecord {
  id: string;
  contractName?: string | null;
  supplierName?: string | null;
  productionTimeWeeks?: number | string | null;
  orderCutOffDate?: number | string | null;
  allowedManufacturers?: LeadTimeAllowedManufacturer[] | null;
}

export interface LeadTimeInternalsPricelist {
  id: string;
  supplierName: string;
  category: string;
  year: number;
  isAwarded: boolean;
  productionTimeWeeks?: number | null;
}

export interface LeadTimeInternalsLogistics {
  id: string;
  supplierName: string;
  destinationName: string;
  destinationCountry?: string | null;
  deliveryDestinationType?: string | null;
  transitTimeWeeks?: number | null;
  status?: string | null;
}

export interface LeadTimeAllocationRef {
  id?: string;
  supplierName?: string | null;
  contractId?: string | null;
  packageCategory?: string | null;
}

export interface Tier2LeadTimePanelProps {
  manufacturerId?: string | null;
  manufacturerName: string;
  manufacturerCountry?: string | null;
  firstExwDate?: string | null;
  isTcsTower?: boolean;
  steelAllocations: LeadTimeAllocationRef[];
  steelFallbackContractId?: string;
  steelFallbackSupplier?: string;
  flangesAllocations: LeadTimeAllocationRef[];
  flangesFallbackContractId?: string;
  flangesFallbackSupplier?: string;
  doorFramesAllocations: LeadTimeAllocationRef[];
  internalsAllocations: LeadTimeAllocationRef[];
  internalsFallbackContractId?: string;
  internalsFallbackSupplier?: string;
  steelContracts: LeadTimeContractRecord[];
  flangesContracts: LeadTimeContractRecord[];
  doorFramesContracts: LeadTimeContractRecord[];
  internalsContracts: LeadTimeContractRecord[];
  internalsPricelists: LeadTimeInternalsPricelist[];
  internalsLogistics: LeadTimeInternalsLogistics[];
}

interface CommodityLeadTimeRow {
  key: "steel" | "flanges" | "doorframes" | "internals";
  label: string;
  supplierLabel: string;
  contractLabel: string;
  productionWeeks: number | null;
  transitWeeks: number | null;
  totalWeeks: number | null;
  recommendedBufferWeeks: number;
  notApplicableReason?: string;
  sourceNote?: string;
}

function normalizeName(v?: string | null): string {
  return (v || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function matchesManufacturer(
  candidate: LeadTimeAllowedManufacturer,
  tmId?: string | null,
  tmName?: string | null
): boolean {
  const normTmId = normalizeName(tmId);
  const normTmName = normalizeName(tmName);
  const candId = normalizeName(candidate.manufacturerId);
  const candName = normalizeName(candidate.manufacturerName || candidate.name);

  if (normTmId && candId && normTmId === candId) return true;
  if (normTmName && candName && (normTmName === candName || normTmName.includes(candName) || candName.includes(normTmName))) {
    return true;
  }
  if (normTmName && candId && (normTmName.includes(candId) || candId.includes(normTmName))) {
    return true;
  }
  return false;
}

function extractTransitWeeks(
  contract: LeadTimeContractRecord | undefined,
  tmId?: string | null,
  tmName?: string | null
): number | null {
  if (!contract?.allowedManufacturers || contract.allowedManufacturers.length === 0) return null;
  const matched = contract.allowedManufacturers.find((m) => matchesManufacturer(m, tmId, tmName));
  if (!matched) return null;

  const direct = matched.transitTimeWeeks ?? matched.transitTime;
  if (direct !== null && direct !== undefined && String(direct).trim() !== "") {
    const parsed = Number(direct);
    if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
  }

  if (Array.isArray(matched.routes) && matched.routes.length > 0) {
    const routeWeeks = matched.routes
      .map((r) => Number(r.transitTimeWeeks ?? r.weeks))
      .filter((n) => !Number.isNaN(n) && n >= 0);
    if (routeWeeks.length > 0) return Math.max(...routeWeeks);
  }

  return null;
}

function parsePositiveNumber(v?: number | string | null): number | null {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  if (Number.isNaN(n) || n < 0) return null;
  return n;
}

function addWeeksToIso(isoDate: string, weeks: number): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return "";
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCDate(dt.getUTCDate() + Math.round(weeks * 7));
  return dt.toISOString().slice(0, 10);
}

function getIsoWeekLabel(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return "";
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `CW${String(weekNo).padStart(2, "0")}/${String(d.getUTCFullYear()).slice(-2)}`;
}

function diffWeeks(laterIso: string, earlierIso: string): number | null {
  const p1 = laterIso.split("-").map(Number);
  const p2 = earlierIso.split("-").map(Number);
  if (p1.length !== 3 || p2.length !== 3) return null;
  const t1 = Date.UTC(p1[0], p1[1] - 1, p1[2]);
  const t2 = Date.UTC(p2[0], p2[1] - 1, p2[2]);
  return Math.round(((t1 - t2) / (7 * 86400000)) * 10) / 10;
}

function resolveContractRow(
  key: "steel" | "flanges" | "doorframes",
  label: string,
  recommendedBufferWeeks: number,
  allocations: LeadTimeAllocationRef[],
  fallbackContractId: string | undefined,
  fallbackSupplier: string | undefined,
  contracts: LeadTimeContractRecord[],
  tmId: string | null | undefined,
  tmName: string
): CommodityLeadTimeRow {
  const refs: LeadTimeAllocationRef[] =
    allocations.length > 0
      ? allocations
      : fallbackContractId || fallbackSupplier
      ? [{ contractId: fallbackContractId, supplierName: fallbackSupplier }]
      : [];

  if (refs.length === 0) {
    return {
      key,
      label,
      supplierLabel: "Unassigned",
      contractLabel: "—",
      productionWeeks: null,
      transitWeeks: null,
      totalWeeks: null,
      recommendedBufferWeeks,
      sourceNote: "No contract selected",
    };
  }

  let governingProd: number | null = null;
  let governingTransit: number | null = null;
  let governingTotal: number | null = null;
  let governingSupplier = refs[0].supplierName || "—";
  let governingContract = refs[0].contractId || "SPOT";

  for (const ref of refs) {
    const matched = contracts.find(
      (c) =>
        (ref.contractId && c.id === ref.contractId) ||
        (ref.contractId && c.contractName && c.contractName === ref.contractId) ||
        (!ref.contractId && ref.supplierName && normalizeName(c.supplierName) === normalizeName(ref.supplierName))
    );

    const prodW = parsePositiveNumber(matched?.productionTimeWeeks);
    const transitW = extractTransitWeeks(matched, tmId, tmName);
    const totalW =
      prodW !== null || transitW !== null ? (prodW ?? 0) + (transitW ?? 0) : null;

    if (governingTotal === null || (totalW !== null && totalW > governingTotal)) {
      governingProd = prodW;
      governingTransit = transitW;
      governingTotal = totalW;
      governingSupplier = matched?.supplierName || ref.supplierName || "—";
      governingContract = matched?.contractName || matched?.id || ref.contractId || "SPOT";
    }
  }

  return {
    key,
    label,
    supplierLabel: refs.length > 1 ? `${governingSupplier} (+${refs.length - 1})` : governingSupplier,
    contractLabel: governingContract,
    productionWeeks: governingProd,
    transitWeeks: governingTransit,
    totalWeeks: governingTotal,
    recommendedBufferWeeks,
    sourceNote: refs.length > 1 ? "Showing governing (longest) lead time" : undefined,
  };
}

export function Tier2LeadTimePanel({
  manufacturerId,
  manufacturerName,
  manufacturerCountry,
  firstExwDate,
  isTcsTower,
  steelAllocations,
  steelFallbackContractId,
  steelFallbackSupplier,
  flangesAllocations,
  flangesFallbackContractId,
  flangesFallbackSupplier,
  doorFramesAllocations,
  internalsAllocations,
  internalsFallbackContractId,
  internalsFallbackSupplier,
  steelContracts,
  flangesContracts,
  doorFramesContracts,
  internalsContracts,
  internalsPricelists,
  internalsLogistics,
}: Tier2LeadTimePanelProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [poReferenceDate, setPoReferenceDate] = useState<string>(todayIso);

  const rows = useMemo<CommodityLeadTimeRow[]>(() => {
    const steelRow = resolveContractRow(
      "steel",
      "Steel Plates",
      6,
      steelAllocations,
      steelFallbackContractId,
      steelFallbackSupplier,
      steelContracts,
      manufacturerId,
      manufacturerName
    );

    const flangesRow = resolveContractRow(
      "flanges",
      "Flanges",
      4,
      flangesAllocations,
      flangesFallbackContractId,
      flangesFallbackSupplier,
      flangesContracts,
      manufacturerId,
      manufacturerName
    );

    const doorFramesRow: CommodityLeadTimeRow = isTcsTower
      ? {
          key: "doorframes",
          label: "Door Frames",
          supplierLabel: "N/A",
          contractLabel: "—",
          productionWeeks: null,
          transitWeeks: null,
          totalWeeks: null,
          recommendedBufferWeeks: 4,
          notApplicableReason: "Not required for TCS concrete hybrid towers",
        }
      : resolveContractRow(
          "doorframes",
          "Door Frames",
          4,
          doorFramesAllocations,
          undefined,
          undefined,
          doorFramesContracts,
          manufacturerId,
          manufacturerName
        );

    // Resolve Internals from Price Lists (productionTimeWeeks) + Logistics Contracts (transitTimeWeeks)
    // with fallback to Internals Contracts if configured there.
    const internalRefs: LeadTimeAllocationRef[] =
      internalsAllocations.length > 0
        ? internalsAllocations
        : internalsFallbackContractId || internalsFallbackSupplier
        ? [{ contractId: internalsFallbackContractId, supplierName: internalsFallbackSupplier }]
        : [];

    let intProd: number | null = null;
    let intTransit: number | null = null;
    let intTotal: number | null = null;
    let intSupplier = internalRefs[0]?.supplierName || "—";
    let intContract = internalRefs[0]?.packageCategory || internalRefs[0]?.contractId || "Price Lists";

    const normTm = normalizeName(manufacturerName);
    const normTmCountry = normalizeName(manufacturerCountry);

    for (const ref of internalRefs) {
      const normSup = normalizeName(ref.supplierName);
      const normCat = normalizeName(ref.packageCategory);

      // 1. Check matching Price List for buyer-defined productionTimeWeeks
      const matchingPls = internalsPricelists.filter((pl) => {
        const supMatch = !normSup || normalizeName(pl.supplierName).includes(normSup) || normSup.includes(normalizeName(pl.supplierName));
        const catMatch = !normCat || normalizeName(pl.category).includes(normCat) || normCat.includes(normalizeName(pl.category));
        return supMatch && catMatch;
      });
      const plWithLeadTime =
        matchingPls.find((pl) => pl.isAwarded && pl.productionTimeWeeks !== null && pl.productionTimeWeeks !== undefined) ||
        matchingPls.find((pl) => pl.productionTimeWeeks !== null && pl.productionTimeWeeks !== undefined);

      // 2. Fallback to Internals Contract productionTimeWeeks
      const matchingContract = internalsContracts.find(
        (c) =>
          (ref.contractId && c.id === ref.contractId) ||
          (normSup && normalizeName(c.supplierName) === normSup)
      );

      const prodW =
        plWithLeadTime?.productionTimeWeeks !== null && plWithLeadTime?.productionTimeWeeks !== undefined
          ? Number(plWithLeadTime.productionTimeWeeks)
          : parsePositiveNumber(matchingContract?.productionTimeWeeks);

      // 3. Resolve Transit Time from Internals Logistics Contracts matching supplier + TM/destination
      const activeLogistics = internalsLogistics.filter((l) => (l.status || "active") !== "expired");
      const matchingLog =
        activeLogistics.find((l) => {
          const supOk = !normSup || normalizeName(l.supplierName).includes(normSup) || normSup.includes(normalizeName(l.supplierName));
          const destOk = normTm && (normalizeName(l.destinationName).includes(normTm) || normTm.includes(normalizeName(l.destinationName)));
          return supOk && destOk;
        }) ||
        activeLogistics.find((l) => {
          const supOk = !normSup || normalizeName(l.supplierName).includes(normSup) || normSup.includes(normalizeName(l.supplierName));
          const countryOk = normTmCountry && normalizeName(l.destinationCountry) === normTmCountry;
          return supOk && countryOk;
        }) ||
        activeLogistics.find((l) => {
          const supOk = !normSup || normalizeName(l.supplierName).includes(normSup) || normSup.includes(normalizeName(l.supplierName));
          return supOk && l.transitTimeWeeks !== null && l.transitTimeWeeks !== undefined;
        });

      const transitW =
        matchingLog?.transitTimeWeeks !== null && matchingLog?.transitTimeWeeks !== undefined
          ? Number(matchingLog.transitTimeWeeks)
          : extractTransitWeeks(matchingContract, manufacturerId, manufacturerName);

      const totalW =
        prodW !== null || transitW !== null ? (prodW ?? 0) + (transitW ?? 0) : null;

      if (intTotal === null || (totalW !== null && totalW > intTotal)) {
        intProd = prodW;
        intTransit = transitW;
        intTotal = totalW;
        intSupplier = ref.supplierName || plWithLeadTime?.supplierName || matchingContract?.supplierName || "—";
        intContract = ref.packageCategory || plWithLeadTime?.category || matchingContract?.contractName || "Price List";
      }
    }

    // If no explicit internals allocations yet, check if any awarded/active pricelists have lead times
    if (internalRefs.length === 0) {
      const configuredPls = internalsPricelists.filter(
        (pl) => pl.productionTimeWeeks !== null && pl.productionTimeWeeks !== undefined
      );
      if (configuredPls.length > 0) {
        const longestPl = configuredPls.reduce((a, b) =>
          (b.productionTimeWeeks ?? 0) > (a.productionTimeWeeks ?? 0) ? b : a
        );
        intProd = longestPl.productionTimeWeeks ?? null;
        intSupplier = longestPl.supplierName;
        intContract = longestPl.category;
        const matchingLog = internalsLogistics.find(
          (l) =>
            normalizeName(l.supplierName).includes(normalizeName(longestPl.supplierName)) &&
            l.transitTimeWeeks !== null &&
            l.transitTimeWeeks !== undefined
        );
        intTransit = matchingLog?.transitTimeWeeks ?? null;
        intTotal = (intProd ?? 0) + (intTransit ?? 0);
      }
    }

    const internalsRow: CommodityLeadTimeRow = {
      key: "internals",
      label: "Internals",
      supplierLabel:
        internalRefs.length > 1 ? `${intSupplier} (+${internalRefs.length - 1})` : intSupplier,
      contractLabel: intContract,
      productionWeeks: intProd,
      transitWeeks: intTransit,
      totalWeeks: intTotal,
      recommendedBufferWeeks: 3,
      sourceNote:
        intProd === null
          ? "Set Production Time in Internals → Price Lists"
          : internalRefs.length > 1
          ? "Showing governing (longest) lead time"
          : undefined,
    };

    return [steelRow, flangesRow, doorFramesRow, internalsRow];
  }, [
    manufacturerId,
    manufacturerName,
    manufacturerCountry,
    isTcsTower,
    steelAllocations,
    steelFallbackContractId,
    steelFallbackSupplier,
    flangesAllocations,
    flangesFallbackContractId,
    flangesFallbackSupplier,
    doorFramesAllocations,
    internalsAllocations,
    internalsFallbackContractId,
    internalsFallbackSupplier,
    steelContracts,
    flangesContracts,
    doorFramesContracts,
    internalsContracts,
    internalsPricelists,
    internalsLogistics,
  ]);

  const criticalRow = useMemo(() => {
    const valid = rows.filter((r) => !r.notApplicableReason && r.totalWeeks !== null);
    if (valid.length === 0) return null;
    return valid.reduce((max, r) => ((r.totalWeeks ?? 0) > (max.totalWeeks ?? 0) ? r : max));
  }, [rows]);

  const criticalEta =
    criticalRow && criticalRow.totalWeeks !== null
      ? addWeeksToIso(poReferenceDate, criticalRow.totalWeeks)
      : null;
  const criticalMargin =
    criticalEta && firstExwDate ? diffWeeks(firstExwDate, criticalEta) : null;

  return (
    <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/[0.04] p-4 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-500/20 pb-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <Clock className="h-4 w-4 text-indigo-500 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-foreground">
            Tier-2 Material Lead Time & Readiness — {manufacturerName}
          </span>
          <Badge
            variant="outline"
            className="text-[10px] gap-1 bg-slate-900/5 dark:bg-slate-100/10 text-muted-foreground border-border font-medium"
          >
            <EyeOff className="h-2.5 w-2.5" />
            Internal Only (Not shown in Supplier Portal)
          </Badge>
        </div>

        <div className="flex items-center gap-3 text-[11px] flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-medium">Ref. PO Date:</span>
            <input
              type="date"
              value={poReferenceDate}
              onChange={(e) => setPoReferenceDate(e.target.value || todayIso)}
              className="h-6 rounded border border-border bg-background px-1.5 text-[11px] font-mono text-foreground"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-medium">1st EXW (Capa):</span>
            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
              {firstExwDate ? `${firstExwDate} (${getIsoWeekLabel(firstExwDate)})` : "Not scheduled"}
            </span>
          </div>
        </div>
      </div>

      {/* Critical Path Summary Banner */}
      {criticalRow && criticalEta && (
        <div
          className={`rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border ${
            criticalMargin === null
              ? "bg-muted/40 border-border text-foreground"
              : criticalMargin < 0
              ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
              : criticalMargin < criticalRow.recommendedBufferWeeks
              ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
              : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          <div className="flex items-center gap-2">
            {criticalMargin !== null && criticalMargin < 0 ? (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            ) : criticalMargin !== null && criticalMargin < criticalRow.recommendedBufferWeeks ? (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span>
              <strong>Critical Path:</strong> {criticalRow.label} ({criticalRow.supplierLabel}) —{" "}
              <strong>{criticalRow.totalWeeks} wks</strong> total → Est. arrival at TM{" "}
              <strong className="font-mono">
                {criticalEta} ({getIsoWeekLabel(criticalEta)})
              </strong>
            </span>
          </div>
          {criticalMargin !== null && (
            <span className="font-mono font-bold text-[11px]">
              {criticalMargin < 0
                ? `${Math.abs(criticalMargin)} wks LATE vs 1st EXW`
                : `${criticalMargin} wks before 1st EXW`}
            </span>
          )}
        </div>
      )}

      {/* Commodity Breakdown Table */}
      <div className="overflow-x-auto rounded-lg border border-border/70 bg-background">
        <table className="w-full text-xs">
          <thead className="bg-muted/40 border-b border-border/70 text-[10.5px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="text-left py-2 px-3 font-semibold">Tier-2 Commodity</th>
              <th className="text-left py-2 px-3 font-semibold">Supplier / Contract</th>
              <th className="text-right py-2 px-3 font-semibold">Production</th>
              <th className="text-right py-2 px-3 font-semibold">Transit to TM</th>
              <th className="text-right py-2 px-3 font-semibold">Total Lead Time</th>
              <th className="text-right py-2 px-3 font-semibold">Est. Arrival at TM</th>
              <th className="text-right py-2 px-3 font-semibold">vs. 1st EXW</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {rows.map((row) => {
              const eta =
                !row.notApplicableReason && row.totalWeeks !== null
                  ? addWeeksToIso(poReferenceDate, row.totalWeeks)
                  : null;
              const marginWks = eta && firstExwDate ? diffWeeks(firstExwDate, eta) : null;

              return (
                <tr key={row.key} className="hover:bg-muted/20">
                  <td className="py-2 px-3 font-semibold text-foreground whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>{row.label}</span>
                    </div>
                  </td>
                  <td className="py-2 px-3">
                    {row.notApplicableReason ? (
                      <span className="text-[11px] text-muted-foreground italic">
                        {row.notApplicableReason}
                      </span>
                    ) : (
                      <div>
                        <div className="font-medium text-foreground">{row.supplierLabel}</div>
                        <div className="text-[10px] text-muted-foreground font-mono truncate max-w-[220px]">
                          {row.contractLabel}
                          {row.sourceNote ? ` · ${row.sourceNote}` : ""}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {row.notApplicableReason ? (
                      <span className="text-muted-foreground">—</span>
                    ) : row.productionWeeks !== null ? (
                      <span className="font-semibold text-foreground">{row.productionWeeks} wks</span>
                    ) : (
                      <span className="text-[10.5px] text-amber-600 dark:text-amber-400">Not set</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-mono">
                    {row.notApplicableReason ? (
                      <span className="text-muted-foreground">—</span>
                    ) : row.transitWeeks !== null ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <Truck className="h-3 w-3 text-muted-foreground" />
                        {row.transitWeeks} wks
                      </span>
                    ) : (
                      <span className="text-[10.5px] text-amber-600 dark:text-amber-400">Not set</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {row.notApplicableReason ? (
                      <span className="text-muted-foreground">—</span>
                    ) : row.totalWeeks !== null ? (
                      <span className="text-indigo-600 dark:text-indigo-400">{row.totalWeeks} wks</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                    {eta ? (
                      <div>
                        <span className="font-semibold text-foreground">{eta}</span>
                        <span className="text-[10px] text-muted-foreground ml-1.5">
                          {getIsoWeekLabel(eta)}
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right whitespace-nowrap">
                    {row.notApplicableReason ? (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        N/A
                      </Badge>
                    ) : marginWks === null ? (
                      <span className="text-[10.5px] text-muted-foreground">—</span>
                    ) : marginWks < 0 ? (
                      <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px] font-mono">
                        {Math.abs(marginWks)} wks late
                      </Badge>
                    ) : marginWks < row.recommendedBufferWeeks ? (
                      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-mono">
                        Tight ({marginWks} wks)
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                        +{marginWks} wks margin
                      </Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
