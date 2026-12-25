import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  Layers,
  Plus,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PortalPlanningSchedule } from "@/functions/conversion-rfqs";
import {
  buildScheduleProposalFromEdits,
  computeWeekDelta,
  getIsoWeekFromIsoDate,
  normalizeWeeklyEntries,
  shiftScheduleEntriesByWeeks,
  validateScheduleProposal,
  type ScheduleProposalLineEntry,
  type ScheduleProposalWeekEntry,
  type SupplierScheduleProposal,
} from "@/lib/schedule-proposal";

interface PlanningTimelineChartProps {
  schedule: PortalPlanningSchedule | null | undefined;
  projectName?: string | null;
  manufacturerName?: string | null;
  towerCount?: number;
  towerModel?: string | null;
  activeTowerModel?: string | null;
  onSelectTowerModel?: (modelKeyOrName: string) => void;
  editable?: boolean;
  proposal?: SupplierScheduleProposal | null;
  onProposalChange?: (next: SupplierScheduleProposal) => void;
}

function getIsoWeekNumber(date: Date): number {
  const target = new Date(date.valueOf());
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setUTCMonth(0, 1);
  if (target.getUTCDay() !== 4) {
    target.setUTCMonth(0, 1 + ((4 - target.getUTCDay() + 7) % 7));
  }
  return 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
}

function formatDateNice(iso: string | null | undefined): string {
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

export function PlanningTimelineChart({
  schedule,
  projectName,
  manufacturerName,
  towerCount = 1,
  towerModel,
  activeTowerModel,
  onSelectTowerModel,
  editable = false,
  proposal = null,
  onProposalChange,
}: PlanningTimelineChartProps) {
  const [extraTrailingWeeks, setExtraTrailingWeeks] = useState(0);
  const isProposing = proposal?.status === "proposed";

  const initialEntries = useMemo<ScheduleProposalWeekEntry[]>(() => {
    return (schedule?.weeklySchedule || [])
      .filter((w) => Number(w.sections) > 0)
      .map((w) => ({
        date: w.date.slice(0, 10),
        cw: w.cw || getIsoWeekFromIsoDate(w.date),
        sections: Math.round(Number(w.sections) || 0),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [schedule]);

  const ganttData = useMemo(() => {
    const weekly = schedule?.weeklySchedule || [];
    if (weekly.length === 0) return null;

    const sortedInitial = [...weekly].sort(
      (a, b) =>
        new Date(`${a.date.slice(0, 10)}T00:00:00Z`).getTime() -
        new Date(`${b.date.slice(0, 10)}T00:00:00Z`).getTime(),
    );
    if (sortedInitial.length === 0) return null;

    const proposedList = isProposing ? proposal?.proposedWeeklySchedule || [] : [];
    const allDatesMs: number[] = sortedInitial.map((w) =>
      new Date(`${w.date.slice(0, 10)}T00:00:00Z`).getTime(),
    );
    for (const pw of proposedList) {
      const ms = new Date(`${pw.date.slice(0, 10)}T00:00:00Z`).getTime();
      if (!Number.isNaN(ms)) allDatesMs.push(ms);
    }

    const minTime = Math.min(...allDatesMs);
    const baseMaxTime = Math.max(...allDatesMs);
    const trailingBufferWeeks = isProposing && editable ? Math.max(2, extraTrailingWeeks) : 0;
    const maxTime = baseMaxTime + trailingBufferWeeks * 7 * 24 * 60 * 60 * 1000;

    const initialMap = new Map<string, number>();
    for (const e of sortedInitial) {
      const key = e.date.slice(0, 10);
      initialMap.set(key, (initialMap.get(key) || 0) + Math.round(Number(e.sections) || 0));
    }

    const proposedMap = new Map<string, number>();
    for (const p of proposedList) {
      const key = p.date.slice(0, 10);
      proposedMap.set(key, (proposedMap.get(key) || 0) + Math.round(Number(p.sections) || 0));
    }

    const activeFirstExwIso = isProposing
      ? proposal?.proposedFirstExwDate || schedule?.firstExwDate || null
      : schedule?.firstExwDate || null;
    const firstExwMs = activeFirstExwIso
      ? new Date(`${activeFirstExwIso.slice(0, 10)}T00:00:00Z`).getTime()
      : null;

    const weeks: Array<{
      dateStr: string;
      date: Date;
      cw: number;
      initialSections: number;
      activeSections: number;
      isActive: boolean;
      isExw: boolean;
      cumulativeSections: number;
    }> = [];

    let curMs = minTime;
    let cumulative = 0;
    const MIN_VISIBLE_WEEKS = 20;

    while (curMs <= maxTime + 86400000 || weeks.length < MIN_VISIBLE_WEEKS) {
      const curDate = new Date(curMs);
      const isoDate = curDate.toISOString().slice(0, 10);
      const initSec = initialMap.get(isoDate) || 0;
      const activeSec = isProposing ? proposedMap.get(isoDate) || 0 : initSec;
      cumulative += activeSec;
      const cw = getIsoWeekNumber(curDate);
      const isExw = Boolean(
        firstExwMs !== null &&
          (isoDate === activeFirstExwIso?.slice(0, 10) ||
            (curMs <= firstExwMs && firstExwMs < curMs + 7 * 86400000)),
      );

      weeks.push({
        dateStr: isoDate,
        date: curDate,
        cw,
        initialSections: initSec,
        activeSections: activeSec,
        isActive: activeSec > 0,
        isExw,
        cumulativeSections: cumulative,
      });

      curMs += 7 * 24 * 60 * 60 * 1000;
      if (weeks.length >= 104) break;
    }

    const months: Array<{ label: string; span: number }> = [];
    for (const w of weeks) {
      const mLabel = w.date.toLocaleDateString("en-GB", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      });
      const last = months[months.length - 1];
      if (last && last.label === mLabel) {
        last.span += 1;
      } else {
        months.push({ label: mLabel, span: 1 });
      }
    }

    const totalPlannedSections =
      Number(schedule?.totalSections) ||
      sortedInitial.reduce((sum, w) => sum + (Number(w.sections) || 0), 0) ||
      1;

    const rawLines =
      schedule?.lines && schedule.lines.length > 0
        ? schedule.lines
        : [
            {
              id: "rfq-line-0",
              towerModel: towerModel || "Tower",
              supplierName: manufacturerName || "",
              pspElement: schedule?.pspElement || null,
              firstExwDate: schedule?.firstExwDate || null,
              totalWtg: Number(schedule?.totalWtg) || towerCount,
              sectionsPerTower: Number(schedule?.sectionsPerTower) || 0,
              totalSections: totalPlannedSections,
              weeklySchedule: sortedInitial,
            },
          ];

    const towerRows = rawLines.map((line) => {
      const outputs = new Map<number, { sections: number }>();
      const lineMap = new Map<string, number>();
      for (const w of line.weeklySchedule || []) {
        const dKey = w.date.slice(0, 10);
        lineMap.set(dKey, (lineMap.get(dKey) || 0) + (Number(w.sections) || 0));
      }

      weeks.forEach((w, colIdx) => {
        const sec = lineMap.get(w.dateStr) || 0;
        if (sec > 0) {
          outputs.set(colIdx, { sections: sec });
        }
      });

      const lineSum = Array.from(outputs.values()).reduce((s, o) => s + o.sections, 0);
      const isFirstExw = Boolean(
        line.firstExwDate &&
          schedule?.firstExwDate &&
          line.firstExwDate.slice(0, 10) === schedule.firstExwDate.slice(0, 10),
      );

      return {
        id: line.id,
        towerModel: line.towerModel,
        totalWtg: line.totalWtg,
        sectionsPerTower: line.sectionsPerTower,
        totalSections: lineSum || line.totalSections,
        targetSections: line.totalSections || lineSum,
        isFirstExw,
        weeklyOutputs: outputs,
      };
    });

    return { weeks, months, towerRows, totalPlannedSections };
  }, [schedule, towerModel, manufacturerName, towerCount, isProposing, proposal, editable, extraTrailingWeeks]);

  if (!ganttData) {
    return (
      <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-400 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Manufacturing Schedule &amp; Calendar Weeks (CW)
            </h3>
            <p className="text-[11px] text-muted-foreground">
              No Calendar Week production slots assigned in Capacity Planning for {projectName || "this RFQ"} yet.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-mono font-semibold text-[#0D3A6B] dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1 rounded border border-[#0D3A6B]/20">
          {towerCount} {towerCount === 1 ? "WTG" : "WTGs"}
        </span>
      </div>
    );
  }

  const totalReq = Math.round(ganttData.totalPlannedSections);

  const initialLineEntries: ScheduleProposalLineEntry[] = ganttData.towerRows.map((row) => {
    const entries: ScheduleProposalWeekEntry[] = [];
    ganttData.weeks.forEach((w, colIdx) => {
      const out = row.weeklyOutputs.get(colIdx);
      if (out && out.sections > 0) {
        entries.push({ date: w.dateStr, cw: w.cw, sections: Math.round(out.sections) });
      }
    });
    return {
      id: row.id,
      towerModel: row.towerModel,
      targetSections: Math.round(row.targetSections),
      weeklySchedule: normalizeWeeklyEntries(entries),
    };
  });

  const currentProposedLines: ScheduleProposalLineEntry[] =
    proposal?.proposedLines && proposal.proposedLines.length > 0
      ? proposal.proposedLines
      : initialLineEntries;

  const currentProposedRows = proposal?.proposedWeeklySchedule || initialEntries;
  const validation = proposal ? validateScheduleProposal(proposal) : { valid: true };
  const currentStartDate =
    proposal?.proposedFirstExwDate ||
    currentProposedRows[0]?.date ||
    schedule?.firstExwDate?.slice(0, 10) ||
    "";

  const aggregateLinesToWeekly = (
    lines: ScheduleProposalLineEntry[],
  ): ScheduleProposalWeekEntry[] => {
    const sumMap = new Map<string, number>();
    for (const ln of lines) {
      for (const w of ln.weeklySchedule) {
        const key = w.date.slice(0, 10);
        sumMap.set(key, (sumMap.get(key) || 0) + Math.round(Number(w.sections) || 0));
      }
    }
    return normalizeWeeklyEntries(
      Array.from(sumMap.entries()).map(([date, sections]) => ({
        date,
        cw: getIsoWeekFromIsoDate(date),
        sections,
      })),
    );
  };

  const emitProposal = (
    status: "confirmed" | "proposed",
    nextLines: ScheduleProposalLineEntry[],
    nextReason = proposal?.reason || "",
  ) => {
    if (!onProposalChange) return;
    const aggregated = aggregateLinesToWeekly(nextLines);
    onProposalChange(
      buildScheduleProposalFromEdits({
        status,
        initialWeeklySchedule: initialEntries,
        initialFirstExwDate: schedule?.firstExwDate ?? null,
        totalRequiredSections: totalReq,
        proposedWeeklySchedule: aggregated,
        proposedLines: status === "proposed" ? nextLines : undefined,
        reason: nextReason,
      }),
    );
  };

  const shiftAllLinesByWeeks = (deltaWeeks: number) => {
    const shifted = currentProposedLines.map((ln) => ({
      ...ln,
      weeklySchedule: shiftScheduleEntriesByWeeks(ln.weeklySchedule, deltaWeeks),
    }));
    emitProposal("proposed", shifted);
  };

  const handleDirectLineWeekSectionsChange = (
    lineId: string,
    dateStr: string,
    rawVal: string,
  ) => {
    const parsed = Math.max(0, parseInt(rawVal, 10) || 0);
    const nextLines = currentProposedLines.map((ln) => {
      if (ln.id !== lineId) return ln;
      const map = new Map<string, ScheduleProposalWeekEntry>();
      for (const r of ln.weeklySchedule) {
        map.set(r.date.slice(0, 10), { ...r, date: r.date.slice(0, 10) });
      }
      if (parsed > 0) {
        map.set(dateStr, {
          date: dateStr,
          cw: getIsoWeekFromIsoDate(dateStr),
          sections: parsed,
        });
      } else {
        map.delete(dateStr);
      }
      return { ...ln, weeklySchedule: normalizeWeeklyEntries(Array.from(map.values())) };
    });
    emitProposal("proposed", nextLines);
  };

  return (
    <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs space-y-3">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            Manufacturing Schedule (CW)
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {schedule?.firstExwDate && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 px-2.5 py-0.5 rounded-md border border-indigo-200 dark:border-indigo-800/60">
              <Flag className="w-3 h-3" />
              {isProposing && proposal?.proposedFirstExwDate
                ? `1st EXW: ${formatDateNice(proposal.proposedFirstExwDate)}${
                    proposal.deltaWeeks !== 0
                      ? ` (${proposal.deltaWeeks > 0 ? `+${proposal.deltaWeeks}` : proposal.deltaWeeks}w)`
                      : ""
                  }`
                : `1st EXW: ${formatDateNice(schedule.firstExwDate)}`}
            </span>
          )}
          <span
            className={`text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-md border ${
              isProposing && !validation.valid
                ? "bg-destructive/10 text-destructive border-destructive/40 font-bold"
                : "bg-muted/60 text-muted-foreground border-border/60"
            }`}
          >
            {isProposing
              ? `${proposal?.proposedTotalSections ?? 0} / ${totalReq} sections`
              : `${totalReq} sections`}
          </span>

          {editable && onProposalChange && (
            <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setExtraTrailingWeeks(0);
                  emitProposal("confirmed", initialLineEntries, "");
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  !isProposing
                    ? "bg-emerald-600 text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                Confirm Nordex Dates
              </button>
              <button
                type="button"
                onClick={() =>
                  emitProposal(
                    "proposed",
                    proposal?.proposedLines?.length ? proposal.proposedLines : initialLineEntries,
                    proposal?.reason || "",
                  )
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  isProposing
                    ? "bg-amber-600 text-white shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <CalendarClock className="w-3 h-3" />
                Propose Alternative Dates
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Inline Compact Gantt Edit Toolbar (only when proposing alternative dates) */}
      {isProposing && editable && onProposalChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/5 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 mr-1">
              Shift schedule:
            </span>
            <Input
              type="date"
              value={currentStartDate}
              onChange={(e) => {
                const newStart = e.target.value;
                if (!newStart || currentProposedRows.length === 0) return;
                const delta = computeWeekDelta(currentProposedRows[0].date, newStart);
                if (delta !== 0) {
                  shiftAllLinesByWeeks(delta);
                }
              }}
              className="h-7 w-36 font-mono text-[11px] bg-background"
              title="Change 1st EXW start date (shifts all weeks)"
            />
            {[-2, -1, 1, 2, 4].map((delta) => (
              <Button
                key={delta}
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2 text-[11px] font-mono bg-background"
                onClick={() => shiftAllLinesByWeeks(delta)}
              >
                {delta > 0 ? `+${delta}w` : `${delta}w`}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[11px] gap-1 bg-background"
              onClick={() => setExtraTrailingWeeks((w) => w + 2)}
              title="Add 2 more week columns to the right of the Gantt"
            >
              <Plus className="w-3 h-3" />
              +2 Weeks
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[11px] gap-1 text-muted-foreground"
              onClick={() => {
                setExtraTrailingWeeks(0);
                emitProposal("proposed", initialLineEntries, proposal?.reason || "");
              }}
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </Button>
          </div>
          <span className="text-[11px] text-muted-foreground">
            Edit sections directly inside any week below
          </span>
        </div>
      )}

      {/* Single Unified Weekly CW Gantt Board (Compact >=20 Weeks) */}
      <div className="overflow-x-auto border border-border rounded-xl bg-card">
        <div className="w-full">
          {/* Header Row: Fabrication Lines + Months & Calendar Weeks */}
          <div className="flex border-b border-border bg-muted/40">
            <div className="w-52 shrink-0 px-2.5 py-2 bg-muted/60 sticky left-0 z-10 border-r border-border flex flex-col justify-between">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400 shrink-0" />
                Fabrication Lines
              </span>
              <span className="text-[9.5px] text-muted-foreground">
                Model • Sections / CW
              </span>
            </div>

            <div className="flex-1 flex flex-col">
              {/* Months Row */}
              <div
                className="grid border-b border-border/60"
                style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
              >
                {ganttData.months.map((m, mIdx) => (
                  <div
                    key={mIdx}
                    style={{ gridColumn: `span ${m.span} / span ${m.span}` }}
                    className="py-1 px-1 text-center text-[10.5px] font-bold text-foreground bg-muted/30 border-r border-border/40 truncate"
                  >
                    {m.label}
                  </div>
                ))}
              </div>

              {/* Calendar Weeks Sub-Header Row */}
              <div
                className="grid"
                style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
              >
                {ganttData.weeks.map((w, wIdx) => {
                  const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                  const shortDate = w.date.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", timeZone: "UTC" });
                  const fullDate = w.date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });
                  return (
                    <div
                      key={wIdx}
                      title={`Calendar Week ${w.cw} (${fullDate})`}
                      className={`py-1 px-0.5 text-center border-r border-border/40 flex flex-col justify-center items-center ${
                        w.isExw
                          ? isProposing
                            ? "bg-amber-500/20 text-amber-800 dark:text-amber-300 font-bold"
                            : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold"
                          : w.isActive
                            ? "bg-primary/5 text-foreground font-semibold"
                            : "bg-muted/10 text-muted-foreground/60"
                      }`}
                    >
                      <span className="font-mono text-[10px] block font-bold leading-none whitespace-nowrap">
                        {cwLabel}
                      </span>
                      <span className="text-[8.5px] text-muted-foreground font-mono mt-0.5 block leading-none whitespace-nowrap">
                        {shortDate}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tower Model Swimlanes (Read-Only when confirmed, Stacked Proposed-above-Revised Gantt when proposing) */}
          {isProposing ? (
            <div className="divide-y divide-border">
              {ganttData.towerRows.map((row) => {
                const propLine =
                  currentProposedLines.find((l) => l.id === row.id) ||
                  currentProposedLines.find((l) => l.towerModel === row.towerModel);
                const propLineMap = new Map<string, number>();
                for (const pw of propLine?.weeklySchedule || []) {
                  const key = pw.date.slice(0, 10);
                  propLineMap.set(key, (propLineMap.get(key) || 0) + Math.round(Number(pw.sections) || 0));
                }
                const propLineTotal = Array.from(propLineMap.values()).reduce((s, v) => s + v, 0);
                const targetLineTotal = Math.round(row.targetSections);
                const lineMatchesTarget = propLineTotal === targetLineTotal;

                return (
                  <div key={row.id} className="divide-y divide-border/40">
                    {/* ROW 1 (TOP): Nordex Proposed Schedule (Read-Only Baseline) */}
                    <div className="flex items-stretch bg-blue-50/25 dark:bg-blue-950/15">
                      <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 border-r border-border bg-slate-50/95 dark:bg-slate-900/90 flex flex-col justify-center gap-0.5 border-l-4 border-l-[#0D3A6B] dark:border-l-blue-500">
                        <div className="flex items-start justify-between gap-1 min-w-0">
                          <div className="flex items-start gap-1 min-w-0">
                            <Layers className="h-3 w-3 shrink-0 mt-0.5 text-[#0D3A6B] dark:text-blue-400" />
                            <span className="text-[11px] font-bold text-foreground whitespace-normal break-words leading-snug" title={row.towerModel}>
                              {row.towerModel}
                            </span>
                          </div>
                          <Badge
                            variant="outline"
                            className="shrink-0 text-[8.5px] h-4 px-1 font-mono font-bold border-[#0D3A6B]/30 bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-300"
                          >
                            Proposed
                          </Badge>
                        </div>
                        <span className="text-[9.5px] text-muted-foreground block font-mono leading-snug truncate">
                          Nordex Baseline • {targetLineTotal}s
                        </span>
                      </div>

                      <div className="flex-1">
                        <div
                          className="grid h-full items-center py-1.5 px-0.5"
                          style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                        >
                          {ganttData.weeks.map((w, colIdx) => {
                            const initSec = Math.round(row.weeklyOutputs.get(colIdx)?.sections || 0);
                            const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                            return (
                              <div key={colIdx} className="px-0.5 flex items-center justify-center">
                                {initSec > 0 ? (
                                  <div
                                    title={`Proposed (Nordex) • ${row.towerModel} • ${cwLabel}: ${initSec} sections`}
                                    className="w-full h-7 rounded-md bg-[#0D3A6B]/90 dark:bg-blue-700/90 text-white border border-blue-400/50 shadow-2xs flex items-center justify-center px-1"
                                  >
                                    <span className="font-mono text-[11px] font-bold leading-none">
                                      {initSec}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="w-full h-7 rounded-md border border-dashed border-border/35 bg-muted/10" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* ROW 2 (BOTTOM): Supplier Revised Schedule (Direct Editable Comparison) */}
                    <div className="flex items-stretch bg-amber-500/[0.03]">
                      <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 border-r border-border bg-card flex flex-col justify-center gap-0.5 border-l-4 border-l-amber-500">
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span className="text-[10.5px] font-bold text-amber-800 dark:text-amber-300 truncate">
                            Revised ({manufacturerName || "Supplier"})
                          </span>
                          <Badge
                            variant="outline"
                            className={`shrink-0 text-[8.5px] h-4 px-1 font-mono font-bold ${
                              lineMatchesTarget
                                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                : "border-destructive/50 bg-destructive/10 text-destructive"
                            }`}
                          >
                            {propLineTotal}/{targetLineTotal}s
                          </Badge>
                        </div>
                        <span className="text-[9.5px] text-muted-foreground block font-mono leading-snug truncate">
                          {Number(Number(row.totalWtg || 0).toFixed(2))} WTG • {Number(Number(row.sectionsPerTower || 0).toFixed(2))} s/tw
                        </span>
                      </div>

                      <div className="flex-1">
                        <div
                          className="grid h-full items-center py-1.5 px-0.5"
                          style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                        >
                          {ganttData.weeks.map((w, colIdx) => {
                            const initSec = Math.round(row.weeklyOutputs.get(colIdx)?.sections || 0);
                            const propSec = propLineMap.get(w.dateStr) || 0;
                            const isChanged = propSec !== initSec;
                            const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;

                            return (
                              <div key={colIdx} className="px-0.5 flex flex-col items-center justify-center gap-0.5">
                                {editable && onProposalChange ? (
                                  <div
                                    title={`Revised • ${row.towerModel} • ${cwLabel}: ${propSec} sections (Proposed: ${initSec})`}
                                    className={`w-full h-8 rounded-md border flex items-center justify-center px-0.5 transition-colors ${
                                      propSec > 0
                                        ? isChanged
                                          ? "bg-amber-500 text-white border-amber-600 shadow-xs"
                                          : "bg-gradient-to-r from-[#1D4ED8] to-[#4F46E5] text-white border-blue-400/60 shadow-xs"
                                        : isChanged
                                          ? "border-amber-400/70 bg-amber-50/40 dark:bg-amber-950/20 text-muted-foreground"
                                          : "border-dashed border-border bg-muted/15 text-muted-foreground"
                                    }`}
                                  >
                                    <input
                                      type="number"
                                      min={0}
                                      value={propSec === 0 ? "" : propSec}
                                      placeholder="0"
                                      onChange={(e) =>
                                        handleDirectLineWeekSectionsChange(row.id, w.dateStr, e.target.value)
                                      }
                                      className={`w-full max-w-[34px] h-6 text-center font-mono text-[11px] font-bold rounded outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${
                                        propSec > 0
                                          ? "bg-white/20 text-white placeholder:text-white/60 focus:bg-white/30"
                                          : "bg-transparent text-foreground placeholder:text-muted-foreground/50 focus:bg-background"
                                      }`}
                                    />
                                  </div>
                                ) : propSec > 0 ? (
                                  <div
                                    title={`Revised • ${row.towerModel} • ${cwLabel}: ${propSec} sections (Proposed: ${initSec})`}
                                    className={`w-full h-7 rounded-md text-white border shadow-xs flex items-center justify-center px-1 ${
                                      isChanged
                                        ? "bg-amber-500 border-amber-600"
                                        : "bg-gradient-to-r from-[#1D4ED8] to-[#4F46E5] border-blue-400/60"
                                    }`}
                                  >
                                    <span className="font-mono text-[11px] font-bold leading-none">
                                      {propSec}
                                    </span>
                                  </div>
                                ) : (
                                  <div
                                    className={`w-full h-7 rounded-md border ${
                                      isChanged
                                        ? "border-amber-400/60 bg-amber-50/30 dark:bg-amber-950/15"
                                        : "border-dashed border-border/50 bg-muted/10"
                                    }`}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {ganttData.towerRows.map((row) => {
                const isMultiModelGantt = ganttData.towerRows.length > 1;
                const isSelectedRow =
                  isMultiModelGantt &&
                  Boolean(activeTowerModel) &&
                  (row.towerModel.trim().toUpperCase() === activeTowerModel?.trim().toUpperCase() ||
                    row.towerModel.trim().toUpperCase().includes(activeTowerModel?.trim().toUpperCase() || "") ||
                    (activeTowerModel?.trim().toUpperCase() || "").includes(row.towerModel.trim().toUpperCase()));

                return (
                  <div
                    key={row.id}
                    onClick={
                      isMultiModelGantt && onSelectTowerModel
                        ? () => onSelectTowerModel(row.towerModel)
                        : undefined
                    }
                    className={`flex items-stretch transition-colors ${
                      isSelectedRow
                        ? "bg-blue-50/60 dark:bg-blue-950/35"
                        : "hover:bg-muted/15"
                    } ${isMultiModelGantt && onSelectTowerModel ? "cursor-pointer" : ""}`}
                  >
                    {/* Sticky Left Info */}
                    <div
                      className={`w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 border-r border-border flex flex-col justify-center gap-0.5 ${
                        isSelectedRow
                          ? "bg-blue-50/90 dark:bg-blue-950/60 border-l-4 border-l-[#0D3A6B] dark:border-l-blue-400"
                          : "bg-card"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1 min-w-0">
                        <div className="flex items-start gap-1 min-w-0">
                          <Layers className={`h-3 w-3 shrink-0 mt-0.5 ${isSelectedRow ? "text-[#0D3A6B] dark:text-blue-400" : "text-blue-500"}`} />
                          <span className="text-[11px] font-bold text-foreground whitespace-normal break-words leading-snug" title={row.towerModel}>
                            {row.towerModel}
                          </span>
                        </div>
                        {row.isFirstExw && (
                          <Badge className="shrink-0 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 text-[8.5px] h-4 px-1 font-bold">
                            EXW
                          </Badge>
                        )}
                      </div>
                      <span className="text-[9.5px] text-muted-foreground block font-mono leading-snug truncate">
                        {Number(Number(row.totalWtg || 0).toFixed(2))} WTG • {Math.round(row.totalSections)} sec
                      </span>
                    </div>

                    {/* Calendar Week Bars */}
                    <div className="flex-1">
                      <div
                        className="grid h-full items-center py-1.5 px-0.5 relative"
                        style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
                      >
                        {ganttData.weeks.map((w, colIdx) => {
                          const output = row.weeklyOutputs.get(colIdx);
                          const cwLabel = `CW${String(w.cw).padStart(2, "0")}`;
                          return (
                            <div key={colIdx} className="px-0.5 h-full flex items-center justify-center">
                              {output ? (
                                <div
                                  className={`w-full h-7 rounded-md text-white border shadow-xs flex items-center justify-center px-1 ${
                                    isSelectedRow
                                      ? "bg-gradient-to-r from-[#0D3A6B] to-[#1D4ED8] border-blue-300 ring-1 ring-[#0D3A6B]/40"
                                      : "bg-gradient-to-r from-[#1D4ED8] to-[#4F46E5] border-blue-400/60"
                                  }`}
                                  title={`${row.towerModel} • ${cwLabel}: ${output.sections} sections`}
                                >
                                  <span className="font-mono text-[11px] font-bold leading-none">
                                    {output.sections}
                                  </span>
                                </div>
                              ) : (
                                <div className="w-full h-7 rounded-md border border-dashed border-border/40 bg-muted/10" />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Cumulative Progress Footer Row (Updates live!) */}
          <div className="flex items-stretch bg-muted/20 border-t border-border/60">
            <div className="w-52 shrink-0 px-2.5 py-2 sticky left-0 z-10 bg-muted/30 border-r border-border flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-foreground truncate">
                Cumulative (%)
              </span>
              <span className="text-[9.5px] font-mono text-muted-foreground shrink-0">
                {totalReq} sec
              </span>
            </div>

            <div className="flex-1">
              <div
                className="grid h-full items-center px-0.5 py-1.5"
                style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(42px, 1fr))` }}
              >
                {ganttData.weeks.map((w, idx) => {
                  const pct = Math.min(
                    100,
                    Math.round((w.cumulativeSections / ganttData.totalPlannedSections) * 100),
                  );
                  return (
                    <div key={idx} className="px-0.5 flex flex-col items-center gap-1">
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isProposing ? "bg-amber-500" : "bg-[#0D3A6B] dark:bg-blue-500"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] font-bold text-foreground">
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

      {/* Single-line Remarks + Validation Warning (only when proposing) */}
      {isProposing && (
        <div className="space-y-1.5">
          {!validation.valid && validation.error && (
            <div className="text-[11px] text-destructive flex items-center gap-1.5 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {validation.error}
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-[11px] font-semibold text-foreground shrink-0">
              Schedule Remarks:
            </label>
            {editable && onProposalChange ? (
              <Input
                type="text"
                value={proposal?.reason || ""}
                onChange={(e) => emitProposal("proposed", currentProposedLines, e.target.value)}
                placeholder="Optional note for Nordex Conversion (e.g. earliest available workshop slot CW49)..."
                className="h-8 text-xs bg-background flex-1"
              />
            ) : (
              <span className="text-xs italic text-muted-foreground">
                {proposal?.reason || "No remarks provided."}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
