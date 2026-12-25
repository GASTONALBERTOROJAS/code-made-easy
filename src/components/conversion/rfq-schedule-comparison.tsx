import { CalendarClock, CheckCircle2, ArrowRight, Flag, Layers } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  getIsoWeekFromIsoDate,
  hasScheduleDeviation,
  type SupplierScheduleProposal,
} from "@/lib/schedule-proposal";

const MIN_VISIBLE_WEEKS = 20;
const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function RfqScheduleComparison({
  proposal,
  manufacturerName,
}: {
  proposal: SupplierScheduleProposal | null | undefined;
  manufacturerName?: string;
}) {
  if (!proposal) return null;

  const isModified = hasScheduleDeviation(proposal);
  const deltaLabel =
    proposal.deltaWeeks === 0
      ? "Same 1st EXW"
      : proposal.deltaWeeks > 0
        ? `+${proposal.deltaWeeks} wk${proposal.deltaWeeks === 1 ? "" : "s"} later`
        : `${proposal.deltaWeeks} wk${proposal.deltaWeeks === -1 ? "" : "s"} earlier`;

  const initMap = new Map<string, number>();
  for (const w of proposal.initialWeeklySchedule || []) {
    const key = w.date.slice(0, 10);
    initMap.set(key, (initMap.get(key) || 0) + Math.round(Number(w.sections) || 0));
  }

  const propMap = new Map<string, number>();
  for (const w of proposal.proposedWeeklySchedule || []) {
    const key = w.date.slice(0, 10);
    propMap.set(key, (propMap.get(key) || 0) + Math.round(Number(w.sections) || 0));
  }

  const allRawDates = Array.from(new Set([...initMap.keys(), ...propMap.keys()])).sort((a, b) =>
    a.localeCompare(b),
  );

  // Build contiguous weekly timeline with at least 20 visible weeks
  const weeks: Array<{
    dateStr: string;
    date: Date;
    cw: number;
    proposedSections: number;
    revisedSections: number;
    isProposedExw: boolean;
    isRevisedExw: boolean;
    revisedCumulative: number;
  }> = [];

  if (allRawDates.length > 0) {
    const minMs = new Date(`${allRawDates[0]}T00:00:00Z`).getTime();
    const maxMs = new Date(`${allRawDates[allRawDates.length - 1]}T00:00:00Z`).getTime();
    const initExwIso = proposal.initialFirstExwDate?.slice(0, 10) || null;
    const revExwIso = proposal.proposedFirstExwDate?.slice(0, 10) || null;
    const initExwMs = initExwIso ? new Date(`${initExwIso}T00:00:00Z`).getTime() : null;
    const revExwMs = revExwIso ? new Date(`${revExwIso}T00:00:00Z`).getTime() : null;

    let curMs = minMs;
    let revisedCum = 0;
    while ((curMs <= maxMs + 86400000 || weeks.length < MIN_VISIBLE_WEEKS) && weeks.length < 104) {
      const d = new Date(curMs);
      const iso = d.toISOString().slice(0, 10);
      const proposedSections = initMap.get(iso) || 0;
      const revisedSections = propMap.get(iso) || 0;
      revisedCum += revisedSections;

      weeks.push({
        dateStr: iso,
        date: d,
        cw: getIsoWeekFromIsoDate(iso),
        proposedSections,
        revisedSections,
        isProposedExw: Boolean(
          initExwMs !== null &&
            (iso === initExwIso || (curMs <= initExwMs && initExwMs < curMs + MS_PER_WEEK)),
        ),
        isRevisedExw: Boolean(
          revExwMs !== null &&
            (iso === revExwIso || (curMs <= revExwMs && revExwMs < curMs + MS_PER_WEEK)),
        ),
        revisedCumulative: revisedCum,
      });
      curMs += MS_PER_WEEK;
    }
  }

  const months: Array<{ label: string; span: number }> = [];
  for (const w of weeks) {
    const label = w.date.toLocaleDateString("en-GB", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    });
    const last = months[months.length - 1];
    if (last && last.label === label) {
      last.span += 1;
    } else {
      months.push({ label, span: 1 });
    }
  }

  const totalProposed = Math.max(
    1,
    Math.round(
      proposal.totalRequiredSections ||
        Array.from(initMap.values()).reduce((s, v) => s + v, 0),
    ),
  );
  const totalRevised = Math.round(
    proposal.proposedTotalSections ||
      Array.from(propMap.values()).reduce((s, v) => s + v, 0),
  );

  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        isModified
          ? "border-amber-500/40 bg-amber-500/5"
          : "border-emerald-500/35 bg-emerald-500/5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isModified ? (
            <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Production Schedule: Proposed (Nordex) vs. Revised ({manufacturerName || "Tower Manufacturer"})
            </h4>
            <p className="text-[11px] text-muted-foreground">
              {isModified
                ? "Direct comparison: Nordex proposed schedule above, supplier revised schedule below."
                : "Tower manufacturer confirmed Nordex's proposed production schedule."}
            </p>
          </div>
        </div>
        <Badge
          variant="outline"
          className={`text-[10.5px] font-mono font-semibold ${
            isModified
              ? "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          }`}
        >
          {isModified ? `Revised Schedule (${deltaLabel})` : "Schedule Confirmed"}
        </Badge>
      </div>

      {/* 1st EXW Side-by-Side Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center rounded-lg border border-border bg-card p-3 text-xs">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
            <Flag className="w-3 h-3 text-[#0D3A6B] dark:text-blue-400" /> Proposed 1st EXW (Nordex)
          </div>
          <div className="font-mono font-bold text-sm text-foreground mt-0.5">
            {formatShortDate(proposal.initialFirstExwDate)}
          </div>
        </div>

        <div className="flex items-center justify-center">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold ${
              proposal.deltaWeeks === 0
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : proposal.deltaWeeks > 0
                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  : "bg-blue-500/15 text-blue-700 dark:text-blue-300"
            }`}
          >
            <ArrowRight className="w-3 h-3" />
            {deltaLabel}
          </span>
        </div>

        <div className="sm:text-right">
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
            Revised 1st EXW ({manufacturerName || "Supplier"})
          </div>
          <div
            className={`font-mono font-bold text-sm mt-0.5 ${
              isModified ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {formatShortDate(proposal.proposedFirstExwDate)}
          </div>
        </div>
      </div>

      {/* Stacked Compact CW Gantt Comparison: Proposed (Top) vs. Revised (Bottom) */}
      {weeks.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <div className="w-full">
            {/* Timeline Header */}
            <div className="flex border-b border-border bg-muted/40">
              <div className="w-52 shrink-0 px-2.5 py-2 bg-muted/60 sticky left-0 z-10 border-r border-border flex flex-col justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
                  Schedule Comparison
                </span>
                <span className="text-[9.5px] text-muted-foreground">
                  Proposed vs. Revised (sec/CW)
                </span>
              </div>

              <div className="flex-1 flex flex-col">
                <div
                  className="grid border-b border-border/60"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(42px, 1fr))` }}
                >
                  {months.map((m, mIdx) => (
                    <div
                      key={mIdx}
                      style={{ gridColumn: `span ${m.span} / span ${m.span}` }}
                      className="py-1 px-1 text-center text-[10px] font-bold text-foreground bg-muted/30 border-r border-border/40 truncate"
                    >
                      {m.label}
                    </div>
                  ))}
                </div>
                <div
                  className="grid"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(42px, 1fr))` }}
                >
                  {weeks.map((w, wIdx) => {
                    const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                    const shortDate = w.date.toLocaleDateString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      timeZone: "UTC",
                    });
                    return (
                      <div
                        key={wIdx}
                        title={`Calendar Week ${w.cw} (${formatShortDate(w.dateStr)})`}
                        className={`py-1 px-0.5 text-center border-r border-border/40 flex flex-col items-center justify-center ${
                          w.isRevisedExw && isModified
                            ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold"
                            : w.isProposedExw
                              ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold"
                              : w.proposedSections > 0 || w.revisedSections > 0
                                ? "bg-primary/5 text-foreground font-semibold"
                                : "bg-muted/10 text-muted-foreground/60"
                        }`}
                      >
                        <span className="font-mono text-[10px] font-bold leading-none whitespace-nowrap">
                          {cwLabel}
                        </span>
                        <span className="font-mono text-[8.5px] text-muted-foreground mt-0.5 leading-none whitespace-nowrap">
                          {shortDate}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* ROW 1 (TOP): Proposed Schedule (Nordex) */}
            <div className="flex items-stretch border-b border-border/50 bg-blue-50/20 dark:bg-blue-950/15">
              <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 border-r border-border bg-slate-50/95 dark:bg-slate-900/90 flex flex-col justify-center gap-0.5 border-l-4 border-l-[#0D3A6B] dark:border-l-blue-500">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-[#0D3A6B] dark:text-blue-300 truncate">
                    Proposed (Nordex)
                  </span>
                  <span className="text-[9.5px] font-mono text-muted-foreground shrink-0">
                    {totalProposed}s
                  </span>
                </div>
                <span className="text-[9px] text-muted-foreground font-mono">
                  1st EXW: {formatShortDate(proposal.initialFirstExwDate)}
                </span>
              </div>

              <div className="flex-1">
                <div
                  className="grid h-full items-center py-1.5 px-0.5"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(42px, 1fr))` }}
                >
                  {weeks.map((w, idx) => (
                    <div key={idx} className="px-0.5 flex items-center justify-center">
                      {w.proposedSections > 0 ? (
                        <div
                          title={`Proposed (Nordex) • CW${String(w.cw).padStart(2, "0")}: ${w.proposedSections} sections`}
                          className="w-full h-7 rounded-md bg-[#0D3A6B]/90 dark:bg-blue-700/90 text-white border border-blue-400/50 shadow-2xs flex items-center justify-center px-1"
                        >
                          <span className="font-mono text-[11px] font-bold leading-none">
                            {w.proposedSections}
                          </span>
                        </div>
                      ) : (
                        <div className="w-full h-7 rounded-md border border-dashed border-border/35 bg-muted/10" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ROW 2 (BOTTOM): Revised Schedule (Supplier) */}
            <div className="flex items-stretch border-b border-border/50 bg-amber-500/[0.03]">
              <div
                className={`w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 border-r border-border bg-card flex flex-col justify-center gap-0.5 border-l-4 ${
                  isModified ? "border-l-amber-500" : "border-l-emerald-600"
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] font-bold truncate ${
                      isModified
                        ? "text-amber-800 dark:text-amber-300"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    Revised ({manufacturerName || "Supplier"})
                  </span>
                  <span className="text-[9.5px] font-mono text-muted-foreground shrink-0">
                    {totalRevised}s
                  </span>
                </div>
                <span className="text-[9px] text-muted-foreground font-mono">
                  1st EXW: {formatShortDate(proposal.proposedFirstExwDate)}
                </span>
              </div>

              <div className="flex-1">
                <div
                  className="grid h-full items-center py-1.5 px-0.5"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(42px, 1fr))` }}
                >
                  {weeks.map((w, idx) => {
                    const diff = w.revisedSections - w.proposedSections;
                    const isChanged = diff !== 0;
                    const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                    return (
                      <div key={idx} className="px-0.5 flex items-center justify-center">
                        {w.revisedSections > 0 ? (
                          <div
                            title={`Revised • ${cwLabel}: ${w.revisedSections} sections (Proposed: ${w.proposedSections}, Diff: ${diff > 0 ? `+${diff}` : diff})`}
                            className={`w-full h-7 rounded-md text-white border shadow-2xs flex items-center justify-center px-1 ${
                              isChanged
                                ? "bg-amber-500 border-amber-600"
                                : "bg-emerald-600/90 border-emerald-500/60"
                            }`}
                          >
                            <span className="font-mono text-[11px] font-bold leading-none">
                              {w.revisedSections}
                            </span>
                          </div>
                        ) : (
                          <div
                            title={
                              isChanged
                                ? `Removed ${w.proposedSections} sections from ${cwLabel}`
                                : `${cwLabel}: 0 sections`
                            }
                            className={`w-full h-7 rounded-md border ${
                              isChanged
                                ? "border-amber-400/60 bg-amber-50/40 dark:bg-amber-950/20"
                                : "border-dashed border-border/35 bg-muted/10"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer: Revised Cumulative Progress (%) */}
            <div className="flex items-stretch bg-muted/20">
              <div className="w-52 shrink-0 px-2.5 py-1.5 sticky left-0 z-10 bg-muted/30 border-r border-border flex items-center justify-between gap-1">
                <span className="text-[10.5px] font-bold text-foreground truncate">
                  Revised Cum. (%)
                </span>
                <span className="text-[9.5px] font-mono text-muted-foreground shrink-0">
                  {totalRevised}s
                </span>
              </div>
              <div className="flex-1">
                <div
                  className="grid h-full items-center py-1.5 px-0.5"
                  style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(42px, 1fr))` }}
                >
                  {weeks.map((w, idx) => {
                    const pct = Math.min(100, Math.round((w.revisedCumulative / totalProposed) * 100));
                    return (
                      <div key={idx} className="px-0.5 flex flex-col items-center gap-0.5">
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isModified ? "bg-amber-500" : "bg-emerald-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono font-bold text-foreground">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {proposal.reason && (
        <div className="rounded-lg border border-border/60 bg-background/80 px-3 py-2 text-xs">
          <span className="font-semibold text-foreground">Supplier remarks: </span>
          <span className="italic text-muted-foreground">&ldquo;{proposal.reason}&rdquo;</span>
        </div>
      )}
    </div>
  );
}
