import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flag,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { PortalPlanningSchedule } from "@/functions/conversion-rfqs";
import {
  buildScheduleProposalFromEdits,
  computeWeekDelta,
  getIsoWeekFromIsoDate,
  shiftIsoDateByWeeks,
  shiftScheduleEntriesByWeeks,
  validateScheduleProposal,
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
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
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
  const [showPerWeekEditor, setShowPerWeekEditor] = useState(false);
  const [paceInput, setPaceInput] = useState("");
  const ganttData = useMemo(() => {
    const weekly = schedule?.weeklySchedule || [];
    if (weekly.length === 0) return null;

    const sorted = [...weekly].sort(
      (a, b) => new Date(`${a.date.slice(0, 10)}T00:00:00Z`).getTime() - new Date(`${b.date.slice(0, 10)}T00:00:00Z`).getTime()
    );
    if (sorted.length === 0) return null;

    const minTime = new Date(`${sorted[0].date.slice(0, 10)}T00:00:00Z`).getTime();
    const maxTime = new Date(`${sorted[sorted.length - 1].date.slice(0, 10)}T00:00:00Z`).getTime();

    const entryMap = new Map<string, (typeof sorted)[0]>();
    for (const e of sorted) {
      entryMap.set(e.date.slice(0, 10), e);
    }

    const firstExwMs = schedule?.firstExwDate
      ? new Date(`${schedule.firstExwDate.slice(0, 10)}T00:00:00Z`).getTime()
      : null;

    const weeks: Array<{
      dateStr: string;
      date: Date;
      cw: number;
      sections: number;
      isActive: boolean;
      isExw: boolean;
      cumulativeSections: number;
    }> = [];

    let curMs = minTime;
    let cumulative = 0;

    while (curMs <= maxTime + 86400000) {
      const curDate = new Date(curMs);
      const isoDate = curDate.toISOString().slice(0, 10);
      const match = entryMap.get(isoDate);
      const sections = match?.sections || 0;
      cumulative += sections;
      const cw = match?.cw || getIsoWeekNumber(curDate);
      const isExw = Boolean(
        firstExwMs !== null &&
          (isoDate === schedule?.firstExwDate?.slice(0, 10) ||
            (curMs <= firstExwMs && firstExwMs < curMs + 7 * 86400000))
      );

      weeks.push({
        dateStr: isoDate,
        date: curDate,
        cw,
        sections,
        isActive: sections > 0,
        isExw,
        cumulativeSections: cumulative,
      });

      curMs += 7 * 24 * 60 * 60 * 1000;
      if (weeks.length > 104) break;
    }

    const months: Array<{ label: string; span: number }> = [];
    for (const w of weeks) {
      const mLabel = w.date.toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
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
      sorted.reduce((sum, w) => sum + (w.sections || 0), 0) ||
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
              weeklySchedule: sorted,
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
          line.firstExwDate.slice(0, 10) === schedule.firstExwDate.slice(0, 10)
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
  }, [schedule, towerModel, manufacturerName, towerCount]);

  if (!ganttData) {
    return (
      <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#0D3A6B]/10 text-[#0D3A6B] dark:text-blue-400 flex items-center justify-center shrink-0">
            <Calendar className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
              Manufacturing Schedule & Calendar Weeks (CW)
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

  return (
    <div className="bg-card rounded-xl border border-border/70 p-4 shadow-xs space-y-3">
      {/* Compact single-line header */}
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
              1st EXW: {formatDateNice(schedule.firstExwDate)}
            </span>
          )}
          <span className="text-[11px] font-mono font-medium bg-muted/60 text-muted-foreground px-2.5 py-0.5 rounded-md border border-border/60">
            {Math.round(ganttData.totalPlannedSections)} sections
          </span>
          {editable && onProposalChange && (() => {
            const initialEntries: ScheduleProposalWeekEntry[] = (schedule?.weeklySchedule || [])
              .filter((w) => Number(w.sections) > 0)
              .map((w) => ({
                date: w.date.slice(0, 10),
                cw: w.cw || getIsoWeekFromIsoDate(w.date),
                sections: Math.round(Number(w.sections) || 0),
              }));
            const totalReq = Math.round(ganttData.totalPlannedSections);
            const isProposing = proposal?.status === "proposed";

            return (
              <div className="inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onProposalChange(
                      buildScheduleProposalFromEdits({
                        status: "confirmed",
                        initialWeeklySchedule: initialEntries,
                        initialFirstExwDate: schedule?.firstExwDate ?? null,
                        totalRequiredSections: totalReq,
                        proposedWeeklySchedule: initialEntries,
                        reason: "",
                      }),
                    )
                  }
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
                    onProposalChange(
                      buildScheduleProposalFromEdits({
                        status: "proposed",
                        initialWeeklySchedule: initialEntries,
                        initialFirstExwDate: schedule?.firstExwDate ?? null,
                        totalRequiredSections: totalReq,
                        proposedWeeklySchedule:
                          proposal?.proposedWeeklySchedule?.length
                            ? proposal.proposedWeeklySchedule
                            : initialEntries,
                        reason: proposal?.reason || "",
                      }),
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
            );
          })()}
        </div>
      </div>

      {/* Scrollable Weekly CW Gantt Board (Matches RFQ 4. Capacity Planning) */}
      <div className="overflow-x-auto border border-border rounded-xl bg-card">
        <div className="min-w-[680px]">
          {/* Header Row: Fabrication Lines + Months & Calendar Weeks */}
          <div className="flex border-b border-border bg-muted/40">
            <div className="w-72 shrink-0 p-3 bg-muted/60 sticky left-0 z-10 border-r border-border flex flex-col justify-between">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#0D3A6B] dark:text-blue-400" />
                Fabrication Lines & Models
              </span>
              <span className="text-[10px] text-muted-foreground">
                Tower Spec • Scope • Sections
              </span>
            </div>

            <div className="flex-1 flex flex-col">
              {/* Months Row */}
              <div
                className="grid border-b border-border/60"
                style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(135px, 1fr))` }}
              >
                {ganttData.months.map((m, mIdx) => (
                  <div
                    key={mIdx}
                    style={{ gridColumn: `span ${m.span} / span ${m.span}` }}
                    className="py-1.5 px-2 text-center text-xs font-bold text-foreground bg-muted/30 border-r border-border/40 truncate"
                  >
                    {m.label}
                  </div>
                ))}
              </div>

              {/* Calendar Weeks Sub-Header Row */}
              <div
                className="grid"
                style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(135px, 1fr))` }}
              >
                {ganttData.weeks.map((w, wIdx) => (
                  <div
                    key={wIdx}
                    className={`py-1.5 px-2 text-center border-r border-border/40 flex flex-col justify-center items-center ${
                      w.isExw
                        ? "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold"
                        : w.isActive
                        ? "bg-primary/5 text-foreground font-semibold"
                        : "bg-muted/10 text-muted-foreground/60"
                    }`}
                  >
                    <span className="font-mono text-[10.5px] block font-bold leading-none whitespace-nowrap">
                      Calendar Week {w.cw}
                    </span>
                    <span className="text-[9.5px] text-muted-foreground font-mono mt-1 block leading-none whitespace-nowrap">
                      {w.date.toLocaleDateString("en-GB", { day: "2-digit", month: "long", timeZone: "UTC" })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tower Model Swimlanes */}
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
                  className={`w-72 shrink-0 p-3 sticky left-0 z-10 border-r border-border flex flex-col justify-center gap-0.5 ${
                    isSelectedRow
                      ? "bg-blue-50/90 dark:bg-blue-950/60 border-l-4 border-l-[#0D3A6B] dark:border-l-blue-400"
                      : "bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Layers className={`h-3.5 w-3.5 shrink-0 ${isSelectedRow ? "text-[#0D3A6B] dark:text-blue-400" : "text-blue-500"}`} />
                      <span className="text-xs font-bold text-foreground truncate" title={row.towerModel}>
                        {row.towerModel}
                      </span>
                    </div>
                    {row.isFirstExw && (
                      <Badge className="shrink-0 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30 text-[9px] h-5 px-1.5 font-bold">
                        <Flag className="h-2.5 w-2.5 mr-0.5" /> 1st EXW
                      </Badge>
                    )}
                  </div>
                  <span className="text-[10px] text-muted-foreground block font-mono leading-snug">
                    {Number(Number(row.totalWtg || 0).toFixed(2))} {Number(row.totalWtg) === 1 ? "Tower" : "Towers"} • {Number(Number(row.sectionsPerTower || 0).toFixed(2))} Sections per tower
                  </span>
                  <span className="text-[10px] text-muted-foreground/90 font-semibold block font-mono leading-snug">
                    Total {Math.round(row.totalSections)} Sections
                  </span>
                </div>

                {/* Calendar Week Bars */}
                <div className="flex-1">
                  <div
                    className="grid h-full items-center py-2.5 px-1.5 relative"
                    style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(135px, 1fr))` }}
                  >
                    {ganttData.weeks.map((w, colIdx) => {
                      const output = row.weeklyOutputs.get(colIdx);
                      return (
                        <div key={colIdx} className="px-1 h-full flex items-center justify-center">
                          {output ? (
                            <div
                              className={`w-full h-8 rounded-lg text-white border shadow-xs flex items-center justify-center gap-1.5 px-2 ${
                                isSelectedRow
                                  ? "bg-gradient-to-r from-[#0D3A6B] to-[#1D4ED8] border-blue-300 ring-1 ring-[#0D3A6B]/40"
                                  : "bg-gradient-to-r from-[#1D4ED8] to-[#4F46E5] border-blue-400/60"
                              }`}
                              title={`${row.towerModel} • Calendar Week ${w.cw}: ${output.sections} sections`}
                            >
                              <span className="bg-white/20 px-1.5 py-0.5 rounded font-mono text-xs font-bold leading-none">
                                {output.sections}
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold whitespace-nowrap">
                                sections
                              </span>
                            </div>
                          ) : (
                            <div className="w-full h-8 rounded-lg border border-dashed border-border/50 bg-muted/10" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
              );
            })}

            {/* Cumulative Progress Footer Row */}
            <div className="flex items-stretch bg-muted/20">
              <div className="w-72 shrink-0 px-3 py-2.5 sticky left-0 z-10 bg-muted/30 border-r border-border flex items-center justify-between">
                <span className="text-[11px] font-bold text-foreground">
                  Cumulative Progress (%)
                </span>
                <span className="text-[10.5px] font-mono text-muted-foreground">
                  Total {Math.round(ganttData.totalPlannedSections)} Sections
                </span>
              </div>

              <div className="flex-1">
                <div
                  className="grid h-full items-center px-1.5 py-2"
                  style={{ gridTemplateColumns: `repeat(${ganttData.weeks.length}, minmax(135px, 1fr))` }}
                >
                  {ganttData.weeks.map((w, idx) => {
                    const pct = Math.min(
                      100,
                      Math.round((w.cumulativeSections / ganttData.totalPlannedSections) * 100)
                    );
                    return (
                      <div key={idx} className="px-1.5 flex flex-col items-center gap-1">
                        <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-[#0D3A6B] dark:bg-blue-500 rounded-full transition-all"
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
      </div>

      {/* Tower Manufacturer Alternative Schedule Proposal Editor (Simple & Compact) */}
      {proposal?.status === "proposed" && (() => {
        const initialEntries: ScheduleProposalWeekEntry[] = (schedule?.weeklySchedule || [])
          .filter((w) => Number(w.sections) > 0)
          .map((w) => ({
            date: w.date.slice(0, 10),
            cw: w.cw || getIsoWeekFromIsoDate(w.date),
            sections: Math.round(Number(w.sections) || 0),
          }));
        const totalReq = Math.round(ganttData.totalPlannedSections);
        const rows = proposal.proposedWeeklySchedule || [];
        const validation = validateScheduleProposal(proposal);
        const currentStartDate =
          proposal.proposedFirstExwDate ||
          rows[0]?.date ||
          schedule?.firstExwDate?.slice(0, 10) ||
          "";

        const emit = (nextRows: ScheduleProposalWeekEntry[], nextReason = proposal.reason) => {
          if (!onProposalChange) return;
          onProposalChange(
            buildScheduleProposalFromEdits({
              status: "proposed",
              initialWeeklySchedule: initialEntries,
              initialFirstExwDate: schedule?.firstExwDate ?? null,
              totalRequiredSections: totalReq,
              proposedWeeklySchedule: nextRows,
              reason: nextReason,
            }),
          );
        };

        const applyUniformPace = () => {
          const perWeek = Math.max(1, parseInt(paceInput, 10) || 0);
          if (!perWeek || !currentStartDate || totalReq <= 0) return;
          const built: ScheduleProposalWeekEntry[] = [];
          let remaining = totalReq;
          let weekOffset = 0;
          while (remaining > 0 && weekOffset < 104) {
            const sec = Math.min(perWeek, remaining);
            const dt = shiftIsoDateByWeeks(currentStartDate, weekOffset);
            built.push({ date: dt, cw: getIsoWeekFromIsoDate(dt), sections: sec });
            remaining -= sec;
            weekOffset += 1;
          }
          emit(built);
        };

        return (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3.5 space-y-3">
            {/* Compact Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="text-xs font-bold text-foreground">
                  Alternative Schedule Proposal
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant="outline"
                  className={`text-[10.5px] font-mono ${
                    proposal.deltaWeeks === 0
                      ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                      : proposal.deltaWeeks > 0
                        ? "border-amber-500/50 text-amber-700 dark:text-amber-300"
                        : "border-blue-500/50 text-blue-700 dark:text-blue-300"
                  }`}
                >
                  1st EXW: {formatDateNice(proposal.proposedFirstExwDate)}{" "}
                  {proposal.deltaWeeks !== 0
                    ? `(${proposal.deltaWeeks > 0 ? `+${proposal.deltaWeeks}` : proposal.deltaWeeks} wks)`
                    : "(Same start)"}
                </Badge>
                <Badge
                  variant="outline"
                  className={`text-[10.5px] font-mono ${
                    validation.valid
                      ? "border-emerald-500/40 text-emerald-700 dark:text-emerald-400"
                      : "border-destructive/50 text-destructive"
                  }`}
                >
                  {proposal.proposedTotalSections} / {totalReq} sections · {rows.length} wks
                </Badge>
              </div>
            </div>

            {/* Simple 2-Step Controls: 1st EXW Date + Optional Weekly Pace */}
            {editable && onProposalChange && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 rounded-lg border border-border bg-card p-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-foreground block">
                    1. Proposed 1st EXW Date
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Input
                      type="date"
                      value={currentStartDate}
                      onChange={(e) => {
                        const newStart = e.target.value;
                        if (!newStart || rows.length === 0) return;
                        const delta = computeWeekDelta(rows[0].date, newStart);
                        if (delta !== 0) {
                          emit(shiftScheduleEntriesByWeeks(rows, delta));
                        } else {
                          const next = rows.map((r, i) =>
                            i === 0 ? { ...r, date: newStart, cw: getIsoWeekFromIsoDate(newStart) } : r,
                          );
                          emit(next);
                        }
                      }}
                      className="h-8 w-38 font-mono text-xs"
                    />
                    {[-2, -1, 1, 2, 4].map((delta) => (
                      <Button
                        key={delta}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 px-2 text-[11px] font-mono"
                        onClick={() => emit(shiftScheduleEntriesByWeeks(rows, delta))}
                      >
                        {delta > 0 ? `+${delta}w` : `${delta}w`}
                      </Button>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2 text-[11px] gap-1 text-muted-foreground"
                      onClick={() => {
                        setPaceInput("");
                        emit(initialEntries, proposal.reason);
                      }}
                      title="Reset to Nordex initial schedule"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-foreground block">
                    2. Output Pace (optional — auto-distributes {totalReq} sections)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={1}
                      max={totalReq}
                      value={paceInput}
                      onChange={(e) => setPaceInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          applyUniformPace();
                        }
                      }}
                      placeholder="e.g. 12 sections / week"
                      className="h-8 w-44 font-mono text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 text-[11px]"
                      disabled={!paceInput || parseInt(paceInput, 10) <= 0}
                      onClick={applyUniformPace}
                    >
                      Apply Pace
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Compact Horizontal Preview Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {rows.map((row, idx) => (
                <span
                  key={`${row.date}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/30 bg-card px-2 py-1 text-[11px] font-mono"
                  title={formatDateNice(row.date)}
                >
                  <span className="font-bold text-amber-700 dark:text-amber-300">CW {row.cw}</span>
                  <span className="text-muted-foreground">({row.date.slice(5)})</span>
                  <span className="font-semibold text-foreground">{row.sections}s</span>
                </span>
              ))}
              {editable && onProposalChange && (
                <button
                  type="button"
                  onClick={() => setShowPerWeekEditor((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline px-2 py-1 cursor-pointer"
                >
                  {showPerWeekEditor ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  {showPerWeekEditor ? "Hide week-by-week editor" : "Fine-tune individual weeks"}
                </button>
              )}
            </div>

            {!validation.valid && validation.error && (
              <div className="text-[11px] text-destructive flex items-center gap-1.5 font-medium">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {validation.error}
              </div>
            )}

            {/* Optional Expandable Week-by-Week Editor */}
            {showPerWeekEditor && editable && onProposalChange && (
              <div className="rounded-lg border border-border bg-card overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-muted/50 text-[10.5px] uppercase text-muted-foreground border-b border-border">
                      <th className="px-3 py-1.5 text-left">Week Date (EXW)</th>
                      <th className="px-3 py-1.5 text-left">CW</th>
                      <th className="px-3 py-1.5 text-right">Sections</th>
                      <th className="px-3 py-1.5 text-right w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {rows.map((row, idx) => (
                      <tr key={`${row.date}-${idx}`}>
                        <td className="px-3 py-1">
                          <Input
                            type="date"
                            value={row.date}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (!val) return;
                              const next = rows.map((r, i) =>
                                i === idx ? { ...r, date: val, cw: getIsoWeekFromIsoDate(val) } : r,
                              );
                              emit(next);
                            }}
                            className="h-7 w-36 font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-1 font-mono text-muted-foreground">CW {row.cw}</td>
                        <td className="px-3 py-1 text-right">
                          <Input
                            type="number"
                            min={1}
                            value={row.sections}
                            onChange={(e) => {
                              const sec = Math.max(1, parseInt(e.target.value, 10) || 1);
                              const next = rows.map((r, i) =>
                                i === idx ? { ...r, sections: sec } : r,
                              );
                              emit(next);
                            }}
                            className="h-7 w-20 ml-auto text-right font-mono text-xs"
                          />
                        </td>
                        <td className="px-3 py-1 text-right">
                          {rows.length > 1 && (
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive"
                              onClick={() => emit(rows.filter((_, i) => i !== idx))}
                              title="Remove week"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="px-3 py-2 border-t border-border/60 bg-muted/20">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] gap-1"
                    onClick={() => {
                      const lastDate = rows[rows.length - 1]?.date || currentStartDate || new Date().toISOString().slice(0, 10);
                      const nextDate = shiftIsoDateByWeeks(lastDate, 1);
                      emit([
                        ...rows,
                        { date: nextDate, cw: getIsoWeekFromIsoDate(nextDate), sections: 1 },
                      ]);
                    }}
                  >
                    <Plus className="w-3 h-3" />
                    Add Week
                  </Button>
                </div>
              </div>
            )}

            {/* Remarks */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label className="text-[11px] font-semibold text-foreground shrink-0">
                Remarks:
              </label>
              {editable && onProposalChange ? (
                <Input
                  type="text"
                  value={proposal.reason}
                  onChange={(e) => emit(rows, e.target.value)}
                  placeholder="Optional reason for date change (e.g. workshop line booked until CW49)..."
                  className="h-8 text-xs bg-background flex-1"
                />
              ) : (
                <span className="text-xs italic text-muted-foreground">
                  {proposal.reason || "No remarks provided."}
                </span>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
