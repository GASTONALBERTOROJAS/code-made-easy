/**
 * Project urgency classification derived directly from Nordex Capa Planning
 * (`Steel Demand` sheet):
 *   - Cell W5 = 263 days lead time before 1st ExWorks (`OI necessary = 1st EXW - 263 days`)
 *   - Col X (`Time untill 1. exworks`) = `OI necessary - Today` (in calendar days)
 *   - Excel IconSet traffic-light thresholds:
 *       * Green  (on_track):  daysToOi >= 30
 *       * Yellow (due_soon):  0 <= daysToOi < 30
 *       * Red    (critical):  daysToOi < 0
 *       * Ordered (ordered):  project already awarded / ordered in Capa Planning
 *       * No Date (no_date):  no 1st EXW date scheduled (fail-closed)
 */

export const CAPA_OI_LEAD_TIME_DAYS = 263;
export const URGENCY_GREEN_THRESHOLD_DAYS = 30;

export type ProjectUrgencyLevel =
  | "critical"
  | "due_soon"
  | "on_track"
  | "no_date"
  | "ordered";

export interface ProjectUrgencyMetrics {
  level: ProjectUrgencyLevel;
  firstExwDate: string | null;
  oiNecessaryDate: string | null;
  daysToOi: number | null;
  daysToFirstExw: number | null;
  weeksToFirstExw: number | null;
  sortRank: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoUtcMidnight(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const ms = Date.UTC(year, month, day);
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function formatUtcIsoDate(utcMs: number): string {
  return new Date(utcMs).toISOString().slice(0, 10);
}

function toUtcMidnight(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function computeProjectUrgency(params: {
  firstExwDate?: string | null;
  isAwarded?: boolean;
  capaStatus?: string | null;
  referenceDate?: Date;
}): ProjectUrgencyMetrics {
  const { firstExwDate = null, isAwarded = false, capaStatus = null, referenceDate = new Date() } = params;
  const isOrdered = Boolean(isAwarded || capaStatus === "awarded");
  const exwUtcMs = parseIsoUtcMidnight(firstExwDate);

  if (exwUtcMs === null) {
    return {
      level: isOrdered ? "ordered" : "no_date",
      firstExwDate: null,
      oiNecessaryDate: null,
      daysToOi: null,
      daysToFirstExw: null,
      weeksToFirstExw: null,
      sortRank: isOrdered ? 4 : 3,
    };
  }

  const todayUtcMs = toUtcMidnight(referenceDate);
  const oiUtcMs = exwUtcMs - CAPA_OI_LEAD_TIME_DAYS * MS_PER_DAY;
  const daysToOi = Math.round((oiUtcMs - todayUtcMs) / MS_PER_DAY);
  const daysToFirstExw = Math.round((exwUtcMs - todayUtcMs) / MS_PER_DAY);
  const weeksToFirstExw = Math.round(daysToFirstExw / 7);

  if (isOrdered) {
    return {
      level: "ordered",
      firstExwDate: formatUtcIsoDate(exwUtcMs),
      oiNecessaryDate: formatUtcIsoDate(oiUtcMs),
      daysToOi,
      daysToFirstExw,
      weeksToFirstExw,
      sortRank: 4,
    };
  }

  let level: ProjectUrgencyLevel;
  let sortRank: number;
  if (daysToOi < 0) {
    level = "critical";
    sortRank = 0;
  } else if (daysToOi < URGENCY_GREEN_THRESHOLD_DAYS) {
    level = "due_soon";
    sortRank = 1;
  } else {
    level = "on_track";
    sortRank = 2;
  }

  return {
    level,
    firstExwDate: formatUtcIsoDate(exwUtcMs),
    oiNecessaryDate: formatUtcIsoDate(oiUtcMs),
    daysToOi,
    daysToFirstExw,
    weeksToFirstExw,
    sortRank,
  };
}

export type ProjectSortMode =
  | "urgency_desc"
  | "urgency_asc"
  | "exw_asc"
  | "name_asc";

export interface SortableUrgencyProject {
  projectName?: string | null;
  urgency: ProjectUrgencyMetrics;
}

export function compareProjectsForConversionList(
  a: SortableUrgencyProject,
  b: SortableUrgencyProject,
  mode: ProjectSortMode
): number {
  const nameA = (a.projectName || "").trim();
  const nameB = (b.projectName || "").trim();

  if (mode === "name_asc") {
    return nameA.localeCompare(nameB);
  }

  if (mode === "exw_asc") {
    const da = a.urgency.daysToFirstExw;
    const db = b.urgency.daysToFirstExw;
    if (da === null && db === null) return nameA.localeCompare(nameB);
    if (da === null) return 1;
    if (db === null) return -1;
    if (da !== db) return da - db;
    return nameA.localeCompare(nameB);
  }

  // Urgency sorting always keeps active scheduled projects before no_date and ordered
  const rankA = a.urgency.sortRank;
  const rankB = b.urgency.sortRank;

  if (mode === "urgency_desc") {
    if (rankA !== rankB) return rankA - rankB;
    const oiA = a.urgency.daysToOi;
    const oiB = b.urgency.daysToOi;
    if (oiA !== null && oiB !== null && oiA !== oiB) return oiA - oiB;
    return nameA.localeCompare(nameB);
  }

  // urgency_asc: least urgent active (on_track highest daysToOi -> due_soon -> critical), then no_date, then ordered
  const isActiveA = rankA <= 2;
  const isActiveB = rankB <= 2;
  if (isActiveA !== isActiveB) return isActiveA ? -1 : 1;
  if (isActiveA && isActiveB) {
    const oiA = a.urgency.daysToOi ?? 0;
    const oiB = b.urgency.daysToOi ?? 0;
    if (oiA !== oiB) return oiB - oiA;
    return nameA.localeCompare(nameB);
  }
  if (rankA !== rankB) return rankA - rankB;
  return nameA.localeCompare(nameB);
}
