import { useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  History,
  Eye,
  ArrowDownRight,
  ArrowUpRight,
  Minus,
  FileText,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Layers,
} from "lucide-react";
import {
  computeQuotationVersionDelta,
  filterSubmittedQuotationsOverview,
  type RfqQuotationVersionRecord,
} from "@/lib/rfq-quote-versions";
import { formatIsoDateDmy } from "@/lib/quote-validity";
import { RfqScheduleComparison } from "@/components/conversion/rfq-schedule-comparison";

function formatEur(value: number): string {
  return `€ ${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatEurDelta(delta: number): string {
  const abs = Math.abs(delta).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (delta > 0.005) return `+€ ${abs}`;
  if (delta < -0.005) return `-€ ${abs}`;
  return "€ 0.00";
}

function formatSubmittedTimestamp(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatusBadge({ status }: { status: string }) {
  if (status === "Adjudicado") {
    return (
      <Badge className="bg-emerald-600 text-white text-[10px] px-1.5 py-0 h-5">
        Awarded
      </Badge>
    );
  }
  if (status === "Cotizado") {
    return (
      <Badge
        variant="outline"
        className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px] px-1.5 py-0 h-5"
      >
        Quoted
      </Badge>
    );
  }
  if (status === "En Re-negociación") {
    return (
      <Badge
        variant="outline"
        className="bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30 text-[10px] px-1.5 py-0 h-5"
      >
        Revised Round
      </Badge>
    );
  }
  if (status === "En Revisión") {
    return (
      <Badge
        variant="outline"
        className="bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-500/30 text-[10px] px-1.5 py-0 h-5"
      >
        Under Review
      </Badge>
    );
  }
  if (status === "Rechazado") {
    return (
      <Badge
        variant="outline"
        className="bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30 text-[10px] px-1.5 py-0 h-5"
      >
        Rejected
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5">
      {status}
    </Badge>
  );
}

export function SubmittedQuotationsOverviewTable({
  versions,
  loading,
  searchQuery,
  onInspectVersion,
}: {
  versions: RfqQuotationVersionRecord[];
  loading: boolean;
  searchQuery: string;
  onInspectVersion: (rfqId: string, versionNumber: number) => void;
}) {
  const [latestOnly, setLatestOnly] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filtered = useMemo(
    () =>
      filterSubmittedQuotationsOverview(versions, {
        latestOnly,
        searchQuery,
        rfqStatusFilter: statusFilter,
      }),
    [versions, latestOnly, searchQuery, statusFilter]
  );

  const stats = useMemo(() => {
    const uniqueRfqs = new Set<string>();
    const multiVersionRfqs = new Set<string>();
    for (const v of versions) {
      uniqueRfqs.add(v.rfqId);
      if (v.totalVersionsForRfq > 1) {
        multiVersionRfqs.add(v.rfqId);
      }
    }
    return {
      totalVersions: versions.length,
      uniqueRfqs: uniqueRfqs.size,
      multiVersionRfqs: multiVersionRfqs.size,
    };
  }, [versions]);

  return (
    <Card className="flex-1 min-h-0 flex flex-col bg-card/60 border border-border/80 shadow-sm rounded-lg overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-border/70 bg-muted/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0D3A6B] dark:text-blue-300">
            <History className="h-3.5 w-3.5" />
            <span>Submitted Quotations Overview</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Badge variant="outline" className="font-mono text-[10px] h-5 px-1.5">
              {stats.uniqueRfqs} RFQs Quoted
            </Badge>
            <Badge variant="outline" className="font-mono text-[10px] h-5 px-1.5">
              {stats.totalVersions} Saved Versions
            </Badge>
            {stats.multiVersionRfqs > 0 && (
              <Badge
                variant="outline"
                className="font-mono text-[10px] h-5 px-1.5 bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30"
              >
                {stats.multiVersionRfqs} Multi-Version
              </Badge>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-7 text-xs rounded-md border border-border bg-background/80 text-foreground px-2 focus:ring-1 focus:ring-primary cursor-pointer"
          >
            <option value="all">Status: All Submitted</option>
            <option value="Cotizado">Quoted</option>
            <option value="En Re-negociación">Revised Round</option>
            <option value="Adjudicado">Awarded</option>
            <option value="En Revisión">Under Review</option>
          </select>

          <div className="flex items-center rounded-md border border-border/80 bg-background/80 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLatestOnly(true)}
              className={`h-6 px-2.5 rounded text-[11px] font-medium transition-all ${
                latestOnly
                  ? "bg-[#0D3A6B] text-white shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Latest Only
            </button>
            <button
              type="button"
              onClick={() => setLatestOnly(false)}
              className={`h-6 px-2.5 rounded text-[11px] font-medium transition-all ${
                !latestOnly
                  ? "bg-[#0D3A6B] text-white shadow-xs font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All Versions ({stats.totalVersions})
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {loading ? (
          <div className="p-10 text-center text-xs text-muted-foreground">
            Loading submitted quotations...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <div className="text-sm font-semibold text-foreground">
              No submitted quotations recorded yet
            </div>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              Only officially submitted supplier quotations appear here. Dispatched RFQs without a
              supplier submission and portal drafts never generate quotation versions.
            </p>
          </div>
        ) : (
          <Table className="relative w-full border-collapse">
            <TableHeader className="sticky top-0 z-10 bg-background/95 backdrop-blur-md border-b border-border shadow-xs">
              <TableRow className="h-8 border-none hover:bg-transparent">
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 pl-3">
                  RFQ / Version
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                  Project &amp; Tower Model
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                  Supplier
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1">
                  Submitted
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-center">
                  Validity
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right">
                  Conversion / TW
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right">
                  Additional / TW
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right">
                  Landed / TW
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-center">
                  Status
                </TableHead>
                <TableHead className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider py-1 text-right pr-3">
                  Review
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => (
                <TableRow
                  key={row.id}
                  className={`border-b border-border/50 text-xs ${
                    row.isLatest ? "bg-background/60" : "bg-muted/20 text-muted-foreground"
                  }`}
                >
                  <TableCell className="py-2 pl-3 align-middle">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono font-semibold text-foreground">{row.rfqId}</span>
                      <Badge
                        variant="outline"
                        className={`font-mono text-[10px] h-4 px-1.5 ${
                          row.isLatest
                            ? "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 font-semibold"
                            : "bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/30"
                        }`}
                      >
                        v{row.versionNumber}
                        {row.isLatest ? " · Latest" : " · Prior"}
                      </Badge>
                    </div>
                    {row.supplierErpRef && (
                      <div className="text-[10px] font-mono text-muted-foreground mt-0.5">
                        Ref: {row.supplierErpRef}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2 align-middle">
                    <div className="font-semibold text-foreground">{row.project}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      {row.model} · {row.qty} WTG
                    </div>
                  </TableCell>
                  <TableCell className="py-2 align-middle">
                    <div className="font-medium text-foreground">{row.manufacturer}</div>
                    {row.offeredIncoterm && (
                      <div className="text-[10px] font-mono text-muted-foreground">
                        Incoterm: {row.offeredIncoterm}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2 align-middle font-mono text-[11px]">
                    <div>{formatSubmittedTimestamp(row.submittedAt)}</div>
                    {row.totalVersionsForRfq > 1 && (
                      <div className="text-[10px] text-muted-foreground">
                        {row.totalVersionsForRfq} versions stored
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="py-2 align-middle text-center font-mono text-[11px]">
                    {row.quoteValidityDays ? (
                      <div>
                        <span className="font-semibold text-foreground">
                          {row.quoteValidityDays}d
                        </span>
                        {row.quoteValidUntil && (
                          <div className="text-[10px] text-muted-foreground">
                            {formatIsoDateDmy(row.quoteValidUntil)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="py-2 align-middle text-right font-mono font-medium text-foreground">
                    {formatEur(row.conversionTotal)}
                  </TableCell>
                  <TableCell className="py-2 align-middle text-right font-mono text-muted-foreground">
                    {row.additionalCostsTotal > 0 ? formatEur(row.additionalCostsTotal) : "—"}
                  </TableCell>
                  <TableCell className="py-2 align-middle text-right font-mono font-bold text-[#0D3A6B] dark:text-blue-300">
                    {formatEur(row.totalLandedCost)}
                  </TableCell>
                  <TableCell className="py-2 align-middle text-center">
                    <StatusBadge status={row.rfqStatus} />
                  </TableCell>
                  <TableCell className="py-2 pr-3 align-middle text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onInspectVersion(row.rfqId, row.versionNumber)}
                      className="h-7 px-2.5 text-[11px] gap-1 border-[#0D3A6B]/30 text-[#0D3A6B] dark:text-blue-300 hover:bg-[#0D3A6B]/10"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Inspect</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </Card>
  );
}

export function RfqQuotationVersionsInspector({
  versions,
  loading,
  selectedVersionNumber,
  onSelectVersionNumber,
}: {
  versions: RfqQuotationVersionRecord[];
  loading: boolean;
  selectedVersionNumber: number | null;
  onSelectVersionNumber: (versionNumber: number) => void;
}) {
  const ordered = useMemo(
    () => [...versions].sort((a, b) => b.versionNumber - a.versionNumber),
    [versions]
  );

  const activeVersion = useMemo(() => {
    if (ordered.length === 0) return null;
    if (selectedVersionNumber !== null) {
      const hit = ordered.find((v) => v.versionNumber === selectedVersionNumber);
      if (hit) return hit;
    }
    return ordered[0];
  }, [ordered, selectedVersionNumber]);

  const previousVersion = useMemo(() => {
    if (!activeVersion) return null;
    return ordered.find((v) => v.versionNumber < activeVersion.versionNumber) ?? null;
  }, [ordered, activeVersion]);

  const delta = useMemo(
    () => (activeVersion ? computeQuotationVersionDelta(activeVersion, previousVersion) : null),
    [activeVersion, previousVersion]
  );

  if (loading) {
    return (
      <div className="py-10 text-center text-xs text-muted-foreground">
        Loading quotation version history...
      </div>
    );
  }

  if (ordered.length === 0 || !activeVersion) {
    return (
      <div className="p-6 rounded-xl border border-dashed border-border bg-muted/20 text-center space-y-1.5">
        <Layers className="h-5 w-5 text-muted-foreground mx-auto" />
        <div className="text-xs font-semibold text-foreground">
          No submitted quotation versions yet
        </div>
        <p className="text-[11px] text-muted-foreground max-w-md mx-auto">
          Versions are recorded strictly when the tower manufacturer submits an official quotation.
          RFQ dispatches and portal drafts do not create version records.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Version selector bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-border bg-muted/20">
        <div className="flex items-center gap-1.5 flex-wrap">
          {ordered.map((v) => {
            const isActive = v.versionNumber === activeVersion.versionNumber;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelectVersionNumber(v.versionNumber)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all border flex items-center gap-1.5 ${
                  isActive
                    ? "bg-[#0D3A6B] text-white border-[#0D3A6B] font-semibold shadow-xs"
                    : "bg-background text-foreground border-border hover:bg-muted/60"
                }`}
              >
                <span>v{v.versionNumber}</span>
                {v.isLatest && (
                  <span
                    className={`text-[9px] px-1 rounded ${
                      isActive ? "bg-white/20 text-white" : "bg-emerald-500/15 text-emerald-700"
                    }`}
                  >
                    Latest
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="text-[11px] font-mono text-muted-foreground flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          <span>Submitted: {formatSubmittedTimestamp(activeVersion.submittedAt)}</span>
        </div>
      </div>

      {/* Immutable retention banner for prior versions */}
      {!activeVersion.isLatest && (
        <div className="p-2.5 px-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs flex items-center gap-2">
          <History className="h-4 w-4 shrink-0" />
          <span>
            Viewing retained historical version <strong>v{activeVersion.versionNumber}</strong>{" "}
            (read-only archive preserved for verification).
          </span>
        </div>
      )}

      {/* Delta vs previous version */}
      {delta && (
        <div className="p-3.5 rounded-xl border border-[#0D3A6B]/25 bg-[#0D3A6B]/5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0D3A6B] dark:text-blue-300">
              Changes vs v{delta.previousVersionNumber}
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">
              {delta.changedConversionLines.length} conversion line(s) updated
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-background border border-border/70">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                Conversion Delta / TW
              </span>
              <span
                className={`font-mono font-bold flex items-center gap-1 mt-0.5 ${
                  delta.conversionDelta < -0.01
                    ? "text-emerald-600 dark:text-emerald-400"
                    : delta.conversionDelta > 0.01
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-muted-foreground"
                }`}
              >
                {delta.conversionDelta < -0.01 ? (
                  <ArrowDownRight className="h-3.5 w-3.5" />
                ) : delta.conversionDelta > 0.01 ? (
                  <ArrowUpRight className="h-3.5 w-3.5" />
                ) : (
                  <Minus className="h-3.5 w-3.5" />
                )}
                {formatEurDelta(delta.conversionDelta)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-background border border-border/70">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                Additional Costs Delta / TW
              </span>
              <span className="font-mono font-bold text-foreground mt-0.5 block">
                {formatEurDelta(delta.additionalCostsDelta)}
              </span>
            </div>

            <div className="p-2.5 rounded-lg bg-background border border-border/70">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
                Total Landed Delta / TW
              </span>
              <span
                className={`font-mono font-bold mt-0.5 block ${
                  delta.landedDelta < -0.01
                    ? "text-emerald-600 dark:text-emerald-400"
                    : delta.landedDelta > 0.01
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-muted-foreground"
                }`}
              >
                {formatEurDelta(delta.landedDelta)}
              </span>
            </div>
          </div>

          {delta.changedConversionLines.length > 0 && (
            <div className="border border-border/70 rounded-lg overflow-hidden bg-background">
              <table className="w-full text-[11px]">
                <thead className="bg-muted/40 border-b border-border/60">
                  <tr>
                    <th className="text-left py-1.5 px-2.5 font-semibold text-muted-foreground">
                      Modified Operation
                    </th>
                    <th className="text-right py-1.5 px-2.5 font-semibold text-muted-foreground">
                      v{delta.previousVersionNumber}
                    </th>
                    <th className="text-right py-1.5 px-2.5 font-semibold text-muted-foreground">
                      v{activeVersion.versionNumber}
                    </th>
                    <th className="text-right py-1.5 px-2.5 font-semibold text-muted-foreground">
                      Delta
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {delta.changedConversionLines.map((line) => (
                    <tr key={line.name}>
                      <td className="py-1.5 px-2.5 font-medium text-foreground">{line.name}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono text-muted-foreground">
                        {formatEur(line.previousCost)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono font-semibold text-foreground">
                        {formatEur(line.currentCost)}
                      </td>
                      <td
                        className={`py-1.5 px-2.5 text-right font-mono font-semibold ${
                          line.delta < 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {formatEurDelta(line.delta)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Executive Summary Cards for selected version */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
            Conversion / TW
          </span>
          <span className="font-mono font-bold text-foreground mt-0.5 block">
            {formatEur(activeVersion.conversionTotal)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
            Direct Buy + Fee
          </span>
          <span className="font-mono font-bold text-foreground mt-0.5 block">
            {formatEur(activeVersion.directBuyTotal + activeVersion.handlingFeeAmount)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg border border-border bg-muted/20">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">
            Additional / TW
          </span>
          <span className="font-mono font-bold text-foreground mt-0.5 block">
            {formatEur(activeVersion.additionalCostsTotal)}
          </span>
        </div>
        <div className="p-2.5 rounded-lg border border-[#0D3A6B]/30 bg-[#0D3A6B]/5">
          <span className="text-[10px] uppercase tracking-wider text-[#0D3A6B] dark:text-blue-300 font-semibold block">
            Total Landed / TW
          </span>
          <span className="font-mono font-bold text-[#0D3A6B] dark:text-blue-300 mt-0.5 block">
            {formatEur(activeVersion.totalLandedCost)}
          </span>
        </div>
      </div>

      {/* Commercial metadata */}
      <div className="p-3 rounded-xl border border-border bg-background grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">Incoterm</span>
          <span className="font-mono font-semibold text-foreground">
            {activeVersion.offeredIncoterm || "—"}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">Validity</span>
          <span className="font-mono font-semibold text-foreground">
            {activeVersion.quoteValidityDays
              ? `${activeVersion.quoteValidityDays} days${
                  activeVersion.quoteValidUntil
                    ? ` (until ${formatIsoDateDmy(activeVersion.quoteValidUntil)})`
                    : ""
                }`
              : "—"}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">
            Conversion FX
          </span>
          <span className="font-mono font-semibold text-foreground">
            {activeVersion.conversionCurrency || "EUR"} →{" "}
            {activeVersion.conversionTargetCurrency || "EUR"} (
            {activeVersion.conversionExchangeRate ?? 1})
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">
            Supplier ERP Ref
          </span>
          <span className="font-mono font-semibold text-foreground">
            {activeVersion.supplierErpRef || "—"}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">Drawing Baseline</span>
          <span className="font-mono text-foreground break-all">
            {activeVersion.snapshot.drawingSummary || "—"}
          </span>
        </div>
        <div>
          <span className="text-[10px] uppercase text-muted-foreground block">Submitted By</span>
          <span className="text-foreground truncate block">
            {activeVersion.submittedBy || "Supplier (External)"}
          </span>
        </div>
      </div>

      {/* Conversion line items snapshot */}
      <div className="border border-border rounded-xl overflow-hidden">
        <div className="px-3 py-2 bg-muted/40 border-b border-border flex items-center justify-between text-xs font-semibold text-foreground">
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-300" />
            Conversion Operations Snapshot (v{activeVersion.versionNumber})
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {activeVersion.snapshot.conversionItems.length} lines
          </span>
        </div>
        <div className="max-h-60 overflow-y-auto">
          <table className="w-full text-[11px]">
            <thead className="bg-muted/20 border-b border-border/60 sticky top-0">
              <tr>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">
                  Operation
                </th>
                <th className="text-right py-1.5 px-3 font-semibold text-muted-foreground">
                  Cost / TW (EUR)
                </th>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">
                  Comments
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {activeVersion.snapshot.conversionItems.map((item, idx) => (
                <tr key={`${item.name}-${idx}`}>
                  <td className="py-1.5 px-3 font-medium text-foreground">
                    {item.name}
                    {item.isDynamicOther && (
                      <Badge variant="outline" className="ml-1.5 text-[9px] h-4 px-1">
                        Other
                      </Badge>
                    )}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono font-semibold text-foreground">
                    {formatEur(item.cost)}
                  </td>
                  <td className="py-1.5 px-3 text-muted-foreground">{item.comments || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Additional / Optional Costs */}
      {activeVersion.snapshot.additionalCosts.length > 0 && (
        <div className="border border-border rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-muted/40 border-b border-border text-xs font-semibold text-foreground">
            Additional / Optional Costs (v{activeVersion.versionNumber})
          </div>
          <table className="w-full text-[11px]">
            <thead className="bg-muted/20 border-b border-border/60">
              <tr>
                <th className="text-left py-1.5 px-3 w-10 font-semibold text-muted-foreground">#</th>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">
                  Description
                </th>
                <th className="text-right py-1.5 px-3 font-semibold text-muted-foreground">
                  Cost / TW
                </th>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {activeVersion.snapshot.additionalCosts.map((c) => (
                <tr key={c.id}>
                  <td className="py-1.5 px-3 font-mono text-muted-foreground">{c.itemNumber}</td>
                  <td className="py-1.5 px-3 font-medium text-foreground">
                    <span className="inline-flex items-center gap-1.5 flex-wrap">
                      <span>{c.description}</span>
                      <Badge
                        variant="outline"
                        className={`text-[9px] h-4 px-1.5 font-mono ${
                          c.category === "logistics"
                            ? "bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300 border-[#0D3A6B]/30 font-semibold"
                            : "text-muted-foreground"
                        }`}
                      >
                        {c.category === "logistics" ? "Logistics" : "Optional"}
                      </Badge>
                    </span>
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono font-semibold text-foreground">
                    {formatEur(c.costPerTower)}
                  </td>
                  <td className="py-1.5 px-3 text-muted-foreground">{c.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Internals TM Price Deviations */}
      {activeVersion.snapshot.internalsDeviations.length > 0 && (
        <div className="border border-amber-500/30 rounded-xl overflow-hidden">
          <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-500/20 text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>
              Tower Manufacturer Price Deviations on Internals (
              {activeVersion.snapshot.internalsDeviations.length})
            </span>
          </div>
          <table className="w-full text-[11px]">
            <thead className="bg-muted/20 border-b border-border/60">
              <tr>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">
                  Component
                </th>
                <th className="text-right py-1.5 px-3 font-semibold text-muted-foreground">
                  Nordex
                </th>
                <th className="text-right py-1.5 px-3 font-semibold text-muted-foreground">
                  TM Price
                </th>
                <th className="text-left py-1.5 px-3 font-semibold text-muted-foreground">
                  Justification
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {activeVersion.snapshot.internalsDeviations.map((dev, idx) => (
                <tr key={`${dev.component}-${idx}`}>
                  <td className="py-1.5 px-3 font-medium text-foreground">
                    {dev.component}
                    <span className="text-muted-foreground font-normal ml-1">({dev.supplier})</span>
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono text-muted-foreground">
                    {formatEur(dev.nordexPriceEur)}
                  </td>
                  <td className="py-1.5 px-3 text-right font-mono font-semibold text-amber-700 dark:text-amber-300">
                    {formatEur(dev.tmPriceEur)}
                  </td>
                  <td className="py-1.5 px-3 text-muted-foreground">{dev.justification || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Proposed Schedule snapshot */}
      {activeVersion.snapshot.proposedSchedule && (
        <RfqScheduleComparison
          proposal={activeVersion.snapshot.proposedSchedule}
          manufacturerName={activeVersion.manufacturer}
        />
      )}

      {activeVersion.isLatest && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>Active latest version (v{activeVersion.versionNumber}) on this RFQ.</span>
        </div>
      )}
    </div>
  );
}
