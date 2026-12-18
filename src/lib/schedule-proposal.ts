export interface ScheduleProposalWeekEntry {
  date: string; // YYYY-MM-DD
  cw: number;
  sections: number;
}

export interface ScheduleProposalLineEntry {
  id: string;
  towerModel: string;
  targetSections: number;
  weeklySchedule: ScheduleProposalWeekEntry[];
}

export interface SupplierScheduleProposal {
  status: "confirmed" | "proposed";
  initialFirstExwDate: string | null;
  proposedFirstExwDate: string | null;
  deltaWeeks: number;
  totalRequiredSections: number;
  proposedTotalSections: number;
  reason: string;
  initialWeeklySchedule: ScheduleProposalWeekEntry[];
  proposedWeeklySchedule: ScheduleProposalWeekEntry[];
  proposedLines?: ScheduleProposalLineEntry[];
  updatedAt?: string;
}

export function getIsoWeekFromIsoDate(isoDate: string): number {
  const clean = isoDate.slice(0, 10);
  const date = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return 1;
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

export function shiftIsoDateByWeeks(isoDate: string, weeksDelta: number): string {
  const clean = isoDate.slice(0, 10);
  const date = new Date(`${clean}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return clean;
  date.setUTCDate(date.getUTCDate() + Math.round(weeksDelta) * 7);
  return date.toISOString().slice(0, 10);
}

export function computeWeekDelta(
  initialIso: string | null | undefined,
  proposedIso: string | null | undefined,
): number {
  if (!initialIso || !proposedIso) return 0;
  const a = new Date(`${initialIso.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${proposedIso.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / (7 * 24 * 60 * 60 * 1000));
}

export function normalizeWeeklyEntries(
  entries: ScheduleProposalWeekEntry[],
): ScheduleProposalWeekEntry[] {
  return [...entries]
    .filter((e) => Boolean(e.date && e.date.trim().length >= 10) && Number(e.sections) > 0)
    .map((e) => {
      const date = e.date.slice(0, 10);
      return {
        date,
        cw: getIsoWeekFromIsoDate(date),
        sections: Math.max(0, Math.round(Number(e.sections) || 0)),
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function shiftScheduleEntriesByWeeks(
  entries: ScheduleProposalWeekEntry[],
  weeksDelta: number,
): ScheduleProposalWeekEntry[] {
  return normalizeWeeklyEntries(
    entries.map((e) => {
      const nextDate = shiftIsoDateByWeeks(e.date, weeksDelta);
      return {
        date: nextDate,
        cw: getIsoWeekFromIsoDate(nextDate),
        sections: e.sections,
      };
    }),
  );
}

export function buildScheduleProposalFromEdits(params: {
  status: "confirmed" | "proposed";
  initialWeeklySchedule: ScheduleProposalWeekEntry[];
  initialFirstExwDate: string | null;
  totalRequiredSections: number;
  proposedWeeklySchedule: ScheduleProposalWeekEntry[];
  proposedLines?: ScheduleProposalLineEntry[];
  reason: string;
}): SupplierScheduleProposal {
  const initNorm = normalizeWeeklyEntries(params.initialWeeklySchedule);
  const propNorm =
    params.status === "confirmed"
      ? initNorm
      : normalizeWeeklyEntries(params.proposedWeeklySchedule);

  const initialFirst = params.initialFirstExwDate
    ? params.initialFirstExwDate.slice(0, 10)
    : initNorm[0]?.date ?? null;
  const proposedFirst =
    params.status === "confirmed" ? initialFirst : propNorm[0]?.date ?? null;
  const proposedTotal = propNorm.reduce((sum, w) => sum + w.sections, 0);

  return {
    status: params.status,
    initialFirstExwDate: initialFirst,
    proposedFirstExwDate: proposedFirst,
    deltaWeeks: computeWeekDelta(initialFirst, proposedFirst),
    totalRequiredSections: Math.round(params.totalRequiredSections),
    proposedTotalSections: proposedTotal,
    reason: params.reason.trim(),
    initialWeeklySchedule: initNorm,
    proposedWeeklySchedule: propNorm,
    proposedLines: params.proposedLines,
    updatedAt: new Date().toISOString(),
  };
}

export function validateScheduleProposal(
  proposal: SupplierScheduleProposal,
): { valid: boolean; error?: string } {
  if (proposal.status === "confirmed") {
    return { valid: true };
  }
  if (proposal.proposedWeeklySchedule.length === 0) {
    return { valid: false, error: "Add at least one production week in your proposed schedule." };
  }
  if (
    proposal.totalRequiredSections > 0 &&
    proposal.proposedTotalSections !== proposal.totalRequiredSections
  ) {
    return {
      valid: false,
      error: `Proposed sections (${proposal.proposedTotalSections}) must match total required sections (${proposal.totalRequiredSections}).`,
    };
  }
  return { valid: true };
}

export function hasScheduleDeviation(
  proposal: SupplierScheduleProposal | null | undefined,
): boolean {
  if (!proposal || proposal.status !== "proposed") return false;
  if (proposal.deltaWeeks !== 0) return true;
  if (proposal.initialWeeklySchedule.length !== proposal.proposedWeeklySchedule.length) {
    return true;
  }
  for (let i = 0; i < proposal.initialWeeklySchedule.length; i++) {
    const a = proposal.initialWeeklySchedule[i];
    const b = proposal.proposedWeeklySchedule[i];
    if (!a || !b || a.date !== b.date || a.sections !== b.sections) {
      return true;
    }
  }
  return false;
}
