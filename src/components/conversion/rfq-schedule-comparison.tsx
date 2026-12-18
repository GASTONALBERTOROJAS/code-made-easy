import { CalendarClock, CheckCircle2, ArrowRight, Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  hasScheduleDeviation,
  type SupplierScheduleProposal,
} from "@/lib/schedule-proposal";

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

  // Union of all dates from initial and proposed schedules for clean week-by-week comparison
  const allDates = Array.from(
    new Set([
      ...proposal.initialWeeklySchedule.map((w) => w.date),
      ...proposal.proposedWeeklySchedule.map((w) => w.date),
    ]),
  ).sort((a, b) => a.localeCompare(b));

  const initMap = new Map(proposal.initialWeeklySchedule.map((w) => [w.date, w]));
  const propMap = new Map(proposal.proposedWeeklySchedule.map((w) => [w.date, w]));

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
              Production Schedule: Initial (Capa Planning) vs. {manufacturerName || "Tower Manufacturer"}
            </h4>
            <p className="text-[11px] text-muted-foreground">
              {isModified
                ? "Tower manufacturer proposed alternative production dates."
                : "Tower manufacturer confirmed Nordex's initial Capa Planning dates."}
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
          {isModified ? `Counter-Proposal (${deltaLabel})` : "Schedule Confirmed"}
        </Badge>
      </div>

      {/* 1st EXW Side-by-Side Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center rounded-lg border border-border bg-card p-3 text-xs">
        <div>
          <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold flex items-center gap-1">
            <Flag className="w-3 h-3" /> Initial 1st EXW (Nordex)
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
            Proposed 1st EXW (Supplier)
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

      {/* Week-by-Week Breakdown */}
      {allDates.length > 0 && (
        <div className="rounded-lg border border-border bg-card overflow-hidden">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-muted/50 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                <th className="px-3 py-1.5 text-left">Week Date (EXW)</th>
                <th className="px-3 py-1.5 text-left">CW</th>
                <th className="px-3 py-1.5 text-right">Nordex Initial</th>
                <th className="px-3 py-1.5 text-right">TM Proposed</th>
                <th className="px-3 py-1.5 text-right">Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {allDates.map((d) => {
                const init = initMap.get(d);
                const prop = propMap.get(d);
                const initSec = init?.sections ?? 0;
                const propSec = prop?.sections ?? 0;
                const diff = propSec - initSec;
                const cw = prop?.cw ?? init?.cw ?? "";
                return (
                  <tr
                    key={d}
                    className={diff !== 0 ? "bg-amber-500/5" : ""}
                  >
                    <td className="px-3 py-1.5 font-mono">{formatShortDate(d)}</td>
                    <td className="px-3 py-1.5 font-mono text-muted-foreground">CW {cw}</td>
                    <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">
                      {initSec > 0 ? `${initSec} sec` : "—"}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono font-semibold text-foreground">
                      {propSec > 0 ? `${propSec} sec` : "—"}
                    </td>
                    <td
                      className={`px-3 py-1.5 text-right font-mono font-semibold ${
                        diff === 0
                          ? "text-muted-foreground"
                          : diff > 0
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-blue-700 dark:text-blue-300"
                      }`}
                    >
                      {diff === 0 ? "0" : diff > 0 ? `+${diff}` : String(diff)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
