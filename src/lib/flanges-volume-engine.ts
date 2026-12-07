export const FLANGES_VA_REGIONS = [
  "APAC without CN",
  "CAN",
  "CN",
  "DE/DK/PL",
  "ES/PT",
  "ITA/GRC",
  "TUR",
  "USA",
] as const;

export type FlangesVaRegion = (typeof FLANGES_VA_REGIONS)[number];

export const MONTHS_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export type FlangesVolumeMode = "all" | "not_awarded";

export interface FlangesVolumeLineInput {
  id: string;
  projectKey: string | null;
  countryShort: string | null;
  projectName: string;
  towerModel: string | null;
  factory: string | null;
  msRegion: string | null;
  steelRegion: string;
  orderedOrAwarded: string | null;
  isAwarded: boolean;
  wtgsMonthly: number[];
  totalWtgs: number;
  isTcs: boolean;
  mtfFlangesCount: number | null;
  mtfFlangesGrossKg: number | null;
}

export interface SetMatrixRegionRow {
  region: string;
  monthlySets: number[]; // exact sets per month for active mode
  fyMonthlySets: number[];
  fySets: number; // Full Year total sets
  awardedSets: number; // Awarded sets (Ordered or Awarded != 0)
  openSets: number; // Not Awarded / Open sets
  activeSets: number; // fySets when mode='all', openSets when mode='not_awarded'
  excludedTcsSets: number; // Only populated for Door Frames (0 for Flanges)
  mtfFlangeWeightMt: number; // Informational gross flange weight (MT) where MTF exists
  lineCount: number;
}

export interface SetVolumeSummary {
  rows: SetMatrixRegionRow[];
  monthlyTotals: number[];
  fyTotalSets: number;
  awardedTotalSets: number;
  openTotalSets: number;
  activeTotalSets: number;
  awardedSharePct: number;
  openSharePct: number;
  excludedTcsTotalSets: number;
  mtfFlangeWeightTotalMt: number;
  activeLineCount: number;
}

export interface FlangesAndDoorFrameComputed {
  mode: FlangesVolumeMode;
  flanges: SetVolumeSummary;
  doorFrames: SetVolumeSummary;
  totalTsSets: number;
  totalTcsSets: number;
}

/**
 * Returns true if the tower model is a TCS (Tower Concrete-Steel hybrid).
 * TCS towers require Flanges (1 set/tower) but do NOT require Steel Door Frames.
 */
export function isTcsTowerModel(towerModel: string | null | undefined): boolean {
  const norm = (towerModel || "").trim().toUpperCase();
  return norm.startsWith("TCS");
}

/**
 * Normalizes a Master Schedule region string to one of the 8 official
 * Flanges / Door Frame Volume Assessment regions.
 */
export function normalizeFlangesMsRegion(
  msRegion: string | null | undefined,
  steelRegion?: string | null
): FlangesVaRegion {
  const raw = (msRegion || "").trim().toUpperCase();
  if (raw === "APAC WITHOUT CN") return "APAC without CN";
  if (raw === "CAN" || raw === "CANADA") return "CAN";
  if (raw === "CN" || raw === "CHN" || raw === "CHINA") return "CN";
  if (raw === "DE/DK/PL") return "DE/DK/PL";
  if (raw === "ES/PT") return "ES/PT";
  if (raw === "ITA/GRC") return "ITA/GRC";
  if (raw === "TUR" || raw === "TR" || raw === "TURKEY") return "TUR";
  if (raw === "USA" || raw === "US") return "USA";

  const st = (steelRegion || "").trim().toUpperCase();
  if (st === "DE" || st === "DK" || st === "PL") return "DE/DK/PL";
  if (st === "ES/PT-UK" || st === "ES/PT") return "ES/PT";
  if (st.startsWith("TUR")) return "TUR";
  if (st === "APAC WITHOUT CN") return "APAC without CN";
  if (st === "CN") return "CN";
  if (st === "ITA/GRC") return "ITA/GRC";
  if (st === "USA") return "USA";
  if (st === "CAN") return "CAN";

  return "DE/DK/PL";
}

function empty12(): number[] {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
}

function round2(v: number): number {
  return Number(v.toFixed(2));
}

function buildSummary(
  lines: FlangesVolumeLineInput[],
  mode: FlangesVolumeMode,
  excludeTcs: boolean
): SetVolumeSummary {
  const fyMonthlyMap = new Map<string, number[]>();
  const openMonthlyMap = new Map<string, number[]>();
  const awardedMap = new Map<string, number>();
  const openMap = new Map<string, number>();
  const exclTcsMap = new Map<string, number>();
  const mtfMtMap = new Map<string, number>();
  const countMap = new Map<string, number>();

  for (const r of FLANGES_VA_REGIONS) {
    fyMonthlyMap.set(r, empty12());
    openMonthlyMap.set(r, empty12());
    awardedMap.set(r, 0);
    openMap.set(r, 0);
    exclTcsMap.set(r, 0);
    mtfMtMap.set(r, 0);
    countMap.set(r, 0);
  }

  for (const ln of lines) {
    const reg = normalizeFlangesMsRegion(ln.msRegion, ln.steelRegion);
    const wtgs = Array.isArray(ln.wtgsMonthly) ? ln.wtgsMonthly : empty12();
    const totalWtg = wtgs.reduce((s, v) => s + (Number(v) || 0), 0);

    if (excludeTcs && ln.isTcs) {
      if (mode === "all" || !ln.isAwarded) {
        exclTcsMap.set(reg, (exclTcsMap.get(reg) ?? 0) + totalWtg);
      }
      continue;
    }

    const fyM = fyMonthlyMap.get(reg)!;
    const opM = openMonthlyMap.get(reg)!;

    for (let m = 0; m < 12; m++) {
      const w = Number(wtgs[m]) || 0;
      fyM[m] += w;
      if (!ln.isAwarded) opM[m] += w;
    }

    if (ln.isAwarded) {
      awardedMap.set(reg, (awardedMap.get(reg) ?? 0) + totalWtg);
    } else {
      openMap.set(reg, (openMap.get(reg) ?? 0) + totalWtg);
    }

    if (mode === "all" || !ln.isAwarded) {
      countMap.set(reg, (countMap.get(reg) ?? 0) + 1);
      if (ln.mtfFlangesGrossKg && ln.mtfFlangesGrossKg > 0) {
        mtfMtMap.set(reg, (mtfMtMap.get(reg) ?? 0) + (totalWtg * ln.mtfFlangesGrossKg) / 1000);
      }
    }
  }

  const rows: SetMatrixRegionRow[] = FLANGES_VA_REGIONS.map((region) => {
    const fyMonthlySets = (fyMonthlyMap.get(region) ?? empty12()).map(round2);
    const openMonthlySets = (openMonthlyMap.get(region) ?? empty12()).map(round2);
    const monthlySets = mode === "all" ? fyMonthlySets : openMonthlySets;
    const fySets = round2(fyMonthlySets.reduce((s, v) => s + v, 0));
    const awardedSets = round2(awardedMap.get(region) ?? 0);
    const openSets = round2(openMap.get(region) ?? 0);
    const activeSets = mode === "all" ? fySets : openSets;

    return {
      region,
      monthlySets,
      fyMonthlySets,
      fySets,
      awardedSets,
      openSets,
      activeSets,
      excludedTcsSets: round2(exclTcsMap.get(region) ?? 0),
      mtfFlangeWeightMt: round2(mtfMtMap.get(region) ?? 0),
      lineCount: countMap.get(region) ?? 0,
    };
  });

  const monthlyTotals = empty12();
  for (const row of rows) {
    for (let m = 0; m < 12; m++) {
      monthlyTotals[m] = round2(monthlyTotals[m] + row.monthlySets[m]);
    }
  }

  const fyTotalSets = round2(rows.reduce((s, r) => s + r.fySets, 0));
  const awardedTotalSets = round2(rows.reduce((s, r) => s + r.awardedSets, 0));
  const openTotalSets = round2(rows.reduce((s, r) => s + r.openSets, 0));
  const activeTotalSets = mode === "all" ? fyTotalSets : openTotalSets;
  const excludedTcsTotalSets = round2(rows.reduce((s, r) => s + r.excludedTcsSets, 0));
  const mtfFlangeWeightTotalMt = round2(rows.reduce((s, r) => s + r.mtfFlangeWeightMt, 0));
  const activeLineCount = rows.reduce((s, r) => s + r.lineCount, 0);

  return {
    rows,
    monthlyTotals,
    fyTotalSets,
    awardedTotalSets,
    openTotalSets,
    activeTotalSets,
    awardedSharePct: fyTotalSets > 0 ? awardedTotalSets / fyTotalSets : 0,
    openSharePct: fyTotalSets > 0 ? openTotalSets / fyTotalSets : 0,
    excludedTcsTotalSets,
    mtfFlangeWeightTotalMt,
    activeLineCount,
  };
}

/**
 * Pure deterministic calculation engine for Flanges (1 set/tower, all towers)
 * and Door Frames (1 set/tower, steel TS towers only — TCS concrete hybrids excluded).
 * Reconciles 100% with "Volume assessment -Flanges" (1,880 sets) and
 * "Volume assessment - Door frame" (1,328 sets).
 */
export function computeFlangesAndDoorFrameAssessment(
  lines: FlangesVolumeLineInput[],
  mode: FlangesVolumeMode
): FlangesAndDoorFrameComputed {
  const flanges = buildSummary(lines, mode, false);
  const doorFrames = buildSummary(lines, mode, true);

  let totalTsSets = 0;
  let totalTcsSets = 0;
  for (const ln of lines) {
    const w = Number(ln.totalWtgs) || 0;
    if (ln.isTcs) totalTcsSets += w;
    else totalTsSets += w;
  }

  return {
    mode,
    flanges,
    doorFrames,
    totalTsSets: round2(totalTsSets),
    totalTcsSets: round2(totalTcsSets),
  };
}
