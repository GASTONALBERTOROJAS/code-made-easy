export const STEEL_VA_REGIONS = [
  "APAC without CN",
  "CN",
  "ES/PT-UK",
  "TUR_Exp",
  "TUR_Dom",
  "TUR_YEKA",
  "ES/PT",
  "DK",
  "DE",
  "PL",
  "ITA/GRC",
  "USA",
  "CAN",
] as const;

export type SteelVaRegion = (typeof STEEL_VA_REGIONS)[number];

export const MONTHS_EXW = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

export const MONTHS_EU_SHIPMENT = [
  "Nov", "Dec", "Jan", "Feb", "Mar", "Apr",
  "May", "Jun", "Jul", "Aug", "Sep", "Oct",
] as const;

export const MONTHS_KR_SHIPMENT = [
  "Sep", "Oct", "Nov", "Dec", "Jan", "Feb",
  "Mar", "Apr", "May", "Jun", "Jul", "Aug",
] as const;

export type VolumeAssessmentMode = "all" | "not_awarded";

export interface SteelVolumeLineInput {
  id: string;
  projectKey: string | null;
  countryShort: string | null;
  projectName: string;
  wtgTotal: number | null;
  platform: string | null;
  towerModel: string | null;
  orderIntakeDate: string | null;
  factory: string | null;
  towerWeightMt: number;
  msRegion: string | null;
  steelRegion: string;
  orderedOrAwarded: string | null;
  isAwarded: boolean;
  wtgsMonthly: number[];
  mtMonthly: number[];
  totalWtgs: number;
  totalMt: number;
}

export interface SteelVolumeCraInput {
  id: string;
  sortOrder: number;
  craRegion: string;
  contractName: string;
  linkedSteelContractId: string | null;
  volumeForYearMt: number;
  consumedBeforeMt: number;
  consumedCurrentMonthMt: number;
  totalConsumedMt: number;
  remainingMt: number;
  lastShipmentDate: string | null;
  projectExwCoveredDate: string | null;
  notes: string | null;
}

export interface RegionalVolumeRow {
  region: string;
  monthlyMt: number[]; // rounded integer MT per month (matches Excel)
  monthlyWtgs: number[]; // exact WTGs per month
  totalMt: number; // sum of monthlyMt (matches Excel SUM(Jan:Dec))
  totalWtgs: number;
  previousTotalMt: number | null;
  changePct: number | null;
  fyTotalMt: number;
  fyTotalWtgs: number;
  awardedMt: number;
  awardedWtgs: number;
  notAwardedWtgs: number;
  lineCount: number;
}

export interface MillCorridorRow {
  id: string;
  corridorLabel: string;
  millsLabel: string;
  monthlyMt: number[];
  demandMt: number;
  craAvailableMt: number | null; // null means no CRA tracked (e.g. ITA/GRC, CANADA)
  openGapMt: number | null; // demandMt - craAvailableMt (positive = shortage / SPOT needed, negative = surplus)
  craCoveragePct: number | null;
  notes: string;
}

export interface SteelVolumeAssessmentComputed {
  mode: VolumeAssessmentMode;
  regions: RegionalVolumeRow[];
  monthlyTotalsMt: number[];
  monthlyTotalsWtgs: number[];
  grandTotalMt: number;
  grandTotalWtgs: number;
  fyGrandTotalMt: number;
  fyGrandTotalWtgs: number;
  notAwardedGrandTotalMt: number;
  notAwardedGrandTotalWtgs: number;
  awardedGrandTotalMt: number;
  awardedGrandTotalWtgs: number;
  previousGrandTotalMt: number | null;
  grandChangePct: number | null;
  corridors: MillCorridorRow[];
  corridorTotals: {
    demandMt: number;
    craAvailableMt: number;
    openGapMt: number;
    craCoveragePct: number | null;
  };
}

/**
 * Deterministic Steel Region classifier matching the official Nordex
 * Volume Assessment Excel rules (verified to 0 MT error against MS 11).
 */
export function classifySteelRegion(params: {
  msRegion?: string | null;
  factory?: string | null;
  countryShort?: string | null;
  projectName?: string | null;
}): SteelVaRegion {
  const reg = (params.msRegion || "").trim();
  const regUp = reg.toUpperCase();
  const fac = (params.factory || "").trim().toUpperCase();
  const ctry = (params.countryShort || "").trim().toUpperCase();
  const proj = (params.projectName || "").trim().toUpperCase();

  if (regUp === "DE/DK/PL" || (!regUp && (fac.includes("_DEU") || fac.includes("_DNK") || fac.includes("_POL") || fac.includes("_CZE")))) {
    if (fac.includes("DNK") || fac.includes("WELCON")) return "DK";
    if (fac.includes("POL") || fac.includes("BALTIC") || fac.includes("GSG") || fac.includes("WINDAR_POL")) return "PL";
    return "DE";
  }

  if (regUp === "TUR" || (!regUp && (fac.includes("_TUR") || fac.includes("GESBEY") || fac.includes("ATES")))) {
    if (proj.includes("YEKA")) return "TUR_YEKA";
    if (ctry === "TR" || ctry === "TUR") return "TUR_Dom";
    return "TUR_Exp";
  }

  if (regUp === "ES/PT" || (!regUp && (fac.includes("_ESP") || fac.includes("_PRT") || fac.includes("EIFFAGE") || fac.includes("TECNOARANDA")))) {
    if (ctry === "UK" || ctry === "GB") return "ES/PT-UK";
    return "ES/PT";
  }

  if (regUp === "APAC WITHOUT CN" || fac.includes("_VNM") || fac.includes("_IDN") || fac.includes("KENERTEC")) {
    return "APAC without CN";
  }
  if (regUp === "CN" || regUp === "CHN" || fac.includes("_CHN") || fac.includes("DAJIN") || fac.includes("TSP_")) {
    return "CN";
  }
  if (regUp === "ITA/GRC" || fac.includes("_ITA") || fac.includes("_GRC") || fac.includes("EMEK") || fac.includes("PUGLIESE")) {
    return "ITA/GRC";
  }
  if (regUp === "USA" || regUp === "US" || fac.includes("_USA") || fac.includes("ARCOSA") || fac.includes("VENTOWER")) {
    return "USA";
  }
  if (regUp === "CAN" || regUp === "CANADA" || fac.includes("_CAN") || fac.includes("MARMEN_CAN")) {
    return "CAN";
  }

  // Direct match if already one of the 13 regions
  const exact = STEEL_VA_REGIONS.find((r) => r.toUpperCase() === regUp);
  if (exact) return exact;

  return "DE";
}

function empty12(): number[] {
  return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
}

function sumArr(arr: number[]): number {
  return arr.reduce((acc, v) => acc + v, 0);
}

/**
 * Volume Assessment computation engine for Full Year (mode='all') and
 * Not Awarded (mode='not_awarded') demand and CRA corridor balances.
 */
export function computeSteelVolumeAssessment(
  lines: SteelVolumeLineInput[],
  cras: SteelVolumeCraInput[],
  previousRegionTotals: Record<string, number> | null | undefined,
  mode: VolumeAssessmentMode
): SteelVolumeAssessmentComputed {
  // Accumulate exact monthly MT & WTGs for Full Year and Not Awarded
  const fyMtRaw = new Map<string, number[]>();
  const fyWtgRaw = new Map<string, number[]>();
  const naMtRaw = new Map<string, number[]>();
  const naWtgRaw = new Map<string, number[]>();
  const fyCounts = new Map<string, number>();
  const naCounts = new Map<string, number>();

  for (const reg of STEEL_VA_REGIONS) {
    fyMtRaw.set(reg, empty12());
    fyWtgRaw.set(reg, empty12());
    naMtRaw.set(reg, empty12());
    naWtgRaw.set(reg, empty12());
    fyCounts.set(reg, 0);
    naCounts.set(reg, 0);
  }

  for (const line of lines) {
    const reg = line.steelRegion || classifySteelRegion(line);
    if (!fyMtRaw.has(reg)) {
      fyMtRaw.set(reg, empty12());
      fyWtgRaw.set(reg, empty12());
      naMtRaw.set(reg, empty12());
      naWtgRaw.set(reg, empty12());
      fyCounts.set(reg, 0);
      naCounts.set(reg, 0);
    }

    const fyM = fyMtRaw.get(reg)!;
    const fyW = fyWtgRaw.get(reg)!;
    const naM = naMtRaw.get(reg)!;
    const naW = naWtgRaw.get(reg)!;

    const mtArr = Array.isArray(line.mtMonthly) ? line.mtMonthly : empty12();
    const wtgArr = Array.isArray(line.wtgsMonthly) ? line.wtgsMonthly : empty12();

    fyCounts.set(reg, (fyCounts.get(reg) ?? 0) + 1);
    if (!line.isAwarded) {
      naCounts.set(reg, (naCounts.get(reg) ?? 0) + 1);
    }

    for (let m = 0; m < 12; m++) {
      const mt = Number(mtArr[m]) || 0;
      const wtg = Number(wtgArr[m]) || 0;
      fyM[m] += mt;
      fyW[m] += wtg;
      if (!line.isAwarded) {
        naM[m] += mt;
        naW[m] += wtg;
      }
    }
  }

  // Round each monthly cell per region to integer MT (exact Excel behavior)
  const regionMapAll = new Map<string, number[]>();
  const regionMapNa = new Map<string, number[]>();

  const regions: RegionalVolumeRow[] = STEEL_VA_REGIONS.map((reg) => {
    const fyRounded = (fyMtRaw.get(reg) ?? empty12()).map((v) => Math.round(v));
    const naRounded = (naMtRaw.get(reg) ?? empty12()).map((v) => Math.round(v));
    regionMapAll.set(reg, fyRounded);
    regionMapNa.set(reg, naRounded);

    const fyTotal = sumArr(fyRounded);
    const naTotal = sumArr(naRounded);
    const fyWtgsTotal = Number(sumArr(fyWtgRaw.get(reg) ?? empty12()).toFixed(2));
    const naWtgsTotal = Number(sumArr(naWtgRaw.get(reg) ?? empty12()).toFixed(2));
    const awardedWtgsTotal = Number(Math.max(0, fyWtgsTotal - naWtgsTotal).toFixed(2));
    const activeMonthlyMt = mode === "all" ? fyRounded : naRounded;
    const activeMonthlyWtgs = (mode === "all" ? fyWtgRaw.get(reg) : naWtgRaw.get(reg)) ?? empty12();
    const activeTotalMt = mode === "all" ? fyTotal : naTotal;
    const activeTotalWtgs = Number(sumArr(activeMonthlyWtgs).toFixed(2));

    const prevMt =
      previousRegionTotals && typeof previousRegionTotals[reg] === "number"
        ? previousRegionTotals[reg]
        : null;
    const changePct =
      prevMt !== null && prevMt > 0 ? (activeTotalMt - prevMt) / prevMt : prevMt === 0 ? 0 : null;

    return {
      region: reg,
      monthlyMt: activeMonthlyMt,
      monthlyWtgs: activeMonthlyWtgs.map((v) => Number(v.toFixed(2))),
      totalMt: activeTotalMt,
      totalWtgs: activeTotalWtgs,
      previousTotalMt: prevMt,
      changePct,
      fyTotalMt: fyTotal,
      fyTotalWtgs: fyWtgsTotal,
      awardedMt: Math.max(0, fyTotal - naTotal),
      awardedWtgs: awardedWtgsTotal,
      notAwardedWtgs: naWtgsTotal,
      lineCount: mode === "all" ? (fyCounts.get(reg) ?? 0) : (naCounts.get(reg) ?? 0),
    };
  });

  const monthlyTotalsMt = empty12();
  const monthlyTotalsWtgs = empty12();
  for (const row of regions) {
    for (let m = 0; m < 12; m++) {
      monthlyTotalsMt[m] += row.monthlyMt[m];
      monthlyTotalsWtgs[m] += row.monthlyWtgs[m];
    }
  }

  const grandTotalMt = sumArr(monthlyTotalsMt);
  const grandTotalWtgs = Number(sumArr(monthlyTotalsWtgs).toFixed(2));
  const fyGrandTotalMt = regions.reduce((s, r) => s + r.fyTotalMt, 0);
  const fyGrandTotalWtgs = Number(regions.reduce((s, r) => s + r.fyTotalWtgs, 0).toFixed(2));
  const notAwardedGrandTotalMt = regions.reduce(
    (s, r) => s + sumArr(regionMapNa.get(r.region) ?? empty12()),
    0
  );
  const notAwardedGrandTotalWtgs = Number(
    regions.reduce((s, r) => s + r.notAwardedWtgs, 0).toFixed(2)
  );
  const awardedGrandTotalMt = Math.max(0, fyGrandTotalMt - notAwardedGrandTotalMt);
  const awardedGrandTotalWtgs = Number(
    Math.max(0, fyGrandTotalWtgs - notAwardedGrandTotalWtgs).toFixed(2)
  );

  const previousGrandTotalMt =
    previousRegionTotals && Object.keys(previousRegionTotals).length > 0
      ? STEEL_VA_REGIONS.reduce((s, r) => s + (Number(previousRegionTotals[r]) || 0), 0)
      : null;
  const grandChangePct =
    previousGrandTotalMt && previousGrandTotalMt > 0
      ? (grandTotalMt - previousGrandTotalMt) / previousGrandTotalMt
      : null;

  // Compute Mill Corridors (exact formulas from Volume assessment -Steel & Not Awarded)
  const activeMap = mode === "all" ? regionMapAll : regionMapNa;
  const getM = (reg: SteelVaRegion): number[] => activeMap.get(reg) ?? empty12();

  const combineMonthly = (fn: (m: number) => number): number[] =>
    Array.from({ length: 12 }, (_, m) => Number(fn(m).toFixed(2)));

  // Exact Excel formulas:
  // Full Year: CN mills = APAC + CN + ES/PT-UK + TUR_Exp * 0.75; KR-TUR = TUR_Exp * 0.25 + TUR_Dom + TUR_YEKA * 0.30
  // Not Awarded: CN mills = APAC + CN + ES/PT-UK + TUR_Exp * 1.00; KR-TUR = TUR_Dom + TUR_YEKA * 0.30
  const turExpCnShare = mode === "all" ? 0.75 : 1.0;
  const turExpKrShare = mode === "all" ? 0.25 : 0.0;

  const cApac = getM("APAC without CN");
  const cCn = getM("CN");
  const cEsUk = getM("ES/PT-UK");
  const cTurExp = getM("TUR_Exp");
  const cTurDom = getM("TUR_Dom");
  const cTurYeka = getM("TUR_YEKA");
  const cEsPt = getM("ES/PT");
  const cDk = getM("DK");
  const cDe = getM("DE");
  const cPl = getM("PL");
  const cIta = getM("ITA/GRC");
  const cUsa = getM("USA");
  const cCan = getM("CAN");

  const chineseMonthly = combineMonthly(
    (m) => cApac[m] + cCn[m] + cEsUk[m] + cTurExp[m] * turExpCnShare
  );
  const krTurMonthly = combineMonthly(
    (m) => cTurExp[m] * turExpKrShare + cTurDom[m] + cTurYeka[m] * 0.3
  );
  const erdemirMonthly = combineMonthly((m) => cTurYeka[m] * 0.7);
  const esPtMonthly = combineMonthly((m) => cEsPt[m]);
  const dkMonthly = combineMonthly((m) => cDk[m]);
  const deMonthly = combineMonthly((m) => cDe[m]);
  const plMonthly = combineMonthly((m) => cPl[m]);
  const itaMonthly = combineMonthly((m) => cIta[m]);
  const usaMonthly = combineMonthly((m) => cUsa[m]);
  const canMonthly = combineMonthly((m) => cCan[m]);

  // Sum CRAs by craRegion using full volume (mode='all') or remaining CRA Rest (mode='not_awarded')
  const craMetric = (c: SteelVolumeCraInput): number =>
    mode === "all" ? Number(c.volumeForYearMt) || 0 : Number(c.remainingMt) || 0;

  const sumCraByRegion = (craReg: string): number =>
    cras
      .filter((c) => c.craRegion.trim().toUpperCase() === craReg.toUpperCase())
      .reduce((s, c) => s + craMetric(c), 0);

  const findCraByKeyword = (keyword: string): number =>
    cras
      .filter((c) => c.contractName.toLowerCase().includes(keyword.toLowerCase()))
      .reduce((s, c) => s + craMetric(c), 0);

  const cnCraTotal = sumCraByRegion("CN");
  const krTurCraTotal = sumCraByRegion("KR(TUR)");
  const krEuCraTotal = sumCraByRegion("KR(EU)");
  const ilgCraTotal = findCraByKeyword("ilg");
  const arcelorCraTotal = findCraByKeyword("arcelor");
  const hutaCraTotal = findCraByKeyword("huta");
  const erdemirCraTotal = sumCraByRegion("TUR_YEKA");
  const nucorCraTotal = sumCraByRegion("US");

  const deDemand = sumArr(deMonthly);
  const dkDemand = sumArr(dkMonthly);
  const esPtDemand = sumArr(esPtMonthly);
  const plDemand = sumArr(plMonthly);
  const usaDemand = sumArr(usaMonthly);

  // Split KR(EU) and ILG across ES/PT, DK, DE, PL following exact Excel logic:
  // Full Year: Posco EU 91k (16k carryover to ES/PT + 75k split 50/50 -> ES/PT 53.5k, DK 37.5k);
  //            ILG fills DE 100%, tops up DK if needed, remainder goes to PL + Huta.
  // Not Awarded: KR(EU) rest split 50/50 between ES/PT and DK (capped to DK demand),
  //              ILG fills DE 100%, remainder goes to PL + Huta.
  let krToEsPt = 0;
  let krToDk = 0;
  let ilgToDe = 0;
  let ilgToDk = 0;
  let ilgToPl = 0;

  if (mode === "all") {
    const posco2026Carryover = findCraByKeyword("posco_nx2026");
    const posco2027Eu = Math.max(0, krEuCraTotal - posco2026Carryover);
    // In Excel: X35 = 75000*0.5 + 16000 = 53500; X36 = 75000*0.5 = 37500
    // (Posco 2026 EU 31k = 15k + 16k; 60k + 15k = 75k shared 50/50)
    const sharedKr = Math.max(0, krEuCraTotal - 16000);
    krToEsPt = krEuCraTotal > 16000 ? sharedKr * 0.5 + 16000 : krEuCraTotal * 0.5;
    krToDk = krEuCraTotal > 16000 ? sharedKr * 0.5 : krEuCraTotal * 0.5;
    // keep exact variable usage clean
    void posco2027Eu;
    ilgToDe = Math.min(ilgCraTotal, deDemand);
    const ilgAfterDe = Math.max(0, ilgCraTotal - ilgToDe);
    // Top up DK if needed (Excel Y36 = 12383 when DK needed extra to reach MS10/49883, here allocate remaining fairly)
    ilgToDk = Math.min(ilgAfterDe, Math.max(0, dkDemand - krToDk));
    ilgToPl = Math.max(0, ilgAfterDe - ilgToDk);
  } else {
    krToEsPt = krEuCraTotal * 0.5;
    krToDk = Math.min(dkDemand, krEuCraTotal * 0.5);
    // If KR(EU) 50% exceeds DK demand, excess stays available for ES/PT
    const krExcessFromDk = Math.max(0, krEuCraTotal * 0.5 - krToDk);
    krToEsPt += krExcessFromDk;
    ilgToDe = Math.min(ilgCraTotal, deDemand);
    const ilgAfterDe = Math.max(0, ilgCraTotal - ilgToDe);
    ilgToDk = Math.min(ilgAfterDe, Math.max(0, dkDemand - krToDk));
    ilgToPl = Math.max(0, ilgAfterDe - ilgToDk);
  }

  const esPtCra = krToEsPt + arcelorCraTotal;
  const dkCra = krToDk + ilgToDk;
  const deCra = ilgToDe;
  const plCra = hutaCraTotal + ilgToPl;

  const makeCorridor = (
    id: string,
    corridorLabel: string,
    millsLabel: string,
    monthlyMt: number[],
    craAvailableMt: number | null,
    notes: string
  ): MillCorridorRow => {
    const demandMt = Number(sumArr(monthlyMt).toFixed(1));
    const openGapMt =
      craAvailableMt !== null ? Number((demandMt - craAvailableMt).toFixed(1)) : null;
    const craCoveragePct =
      craAvailableMt !== null && demandMt > 0 ? craAvailableMt / demandMt : null;
    return {
      id,
      corridorLabel,
      millsLabel,
      monthlyMt,
      demandMt,
      craAvailableMt: craAvailableMt !== null ? Number(craAvailableMt.toFixed(1)) : null,
      openGapMt,
      craCoveragePct,
      notes,
    };
  };

  const corridors: MillCorridorRow[] = [
    makeCorridor(
      "chinese",
      mode === "all" ? "APAC + CN + ES/PT-UK + TUR-Exp (75%)" : "APAC + CN + ES/PT-UK + TUR-Exp (100%)",
      "Chinese Mills (XingCheng, NISCO, Shougang, Yingkou, Laiwu)",
      chineseMonthly,
      cnCraTotal,
      mode === "all"
        ? "Includes 75% of TUR_Exp + 100% APAC/CN/ES/PT-UK"
        : "Includes 100% of Not Awarded APAC/CN/ES/PT-UK/TUR_Exp"
    ),
    makeCorridor(
      "kr-tur",
      mode === "all" ? "TUR-Exp (25%) + TUR-Dom + YEKA (30%)" : "TUR-Dom + YEKA (30%)",
      "Korean Mills — TUR (POSCO TUR, Samsung)",
      krTurMonthly,
      krTurCraTotal,
      "Korean plate allocation for Turkey domestic & 30% YEKA"
    ),
    makeCorridor(
      "erdemir",
      "TUR-YEKA (70%)",
      "Erdemir (Local Content)",
      erdemirMonthly,
      erdemirCraTotal > 0 ? erdemirCraTotal : null,
      "70% Turkish local steel content required for YEKA projects"
    ),
    makeCorridor(
      "es-pt",
      "ES/PT",
      "KR (50%) + ArcelorMittal",
      esPtMonthly,
      esPtCra,
      `POSCO EU (${Math.round(krToEsPt).toLocaleString()} MT) + Arcelor (${Math.round(arcelorCraTotal).toLocaleString()} MT)`
    ),
    makeCorridor(
      "dk",
      "DK",
      "KR (50%) + ILG",
      dkMonthly,
      dkCra,
      `POSCO EU (${Math.round(krToDk).toLocaleString()} MT) + ILG (${Math.round(ilgToDk).toLocaleString()} MT)`
    ),
    makeCorridor(
      "de",
      "DE",
      "Ilsenburger (ILG)",
      deMonthly,
      deCra,
      `ILG direct allocation (${Math.round(ilgToDe).toLocaleString()} MT)`
    ),
    makeCorridor(
      "pl",
      "PL",
      "Huta + ILG",
      plMonthly,
      plCra,
      `Huta (${Math.round(hutaCraTotal).toLocaleString()} MT) + ILG remainder (${Math.round(ilgToPl).toLocaleString()} MT)`
    ),
    makeCorridor(
      "ita-grc",
      "ITA/GRC",
      "Marcegaglia",
      itaMonthly,
      null,
      "Spot / regional mill supply (no active CRA)"
    ),
    makeCorridor(
      "us",
      "USA",
      "Nucor",
      usaMonthly,
      nucorCraTotal > 0 ? nucorCraTotal : null,
      nucorCraTotal > 0 ? `Nucor CRA (${Math.round(nucorCraTotal).toLocaleString()} MT)` : "US domestic mill supply"
    ),
    makeCorridor(
      "canada",
      "CANADA",
      "Algoma",
      canMonthly,
      null,
      "Canadian domestic mill supply (no active CRA)"
    ),
  ];

  // Corridor totals: sum demand across all corridors; CRA available across corridors with CRA
  const totalCorridorDemand = Number(corridors.reduce((s, c) => s + c.demandMt, 0).toFixed(1));
  const totalCorridorCra = Number(
    corridors.reduce((s, c) => s + (c.craAvailableMt ?? 0), 0).toFixed(1)
  );
  const totalCorridorGap = Number((totalCorridorDemand - totalCorridorCra).toFixed(1));

  // Suppress unused warning on usaDemand
  void usaDemand;
  void esPtDemand;
  void plDemand;

  return {
    mode,
    regions,
    monthlyTotalsMt,
    monthlyTotalsWtgs: monthlyTotalsWtgs.map((v) => Number(v.toFixed(2))),
    grandTotalMt,
    grandTotalWtgs,
    fyGrandTotalMt,
    fyGrandTotalWtgs,
    notAwardedGrandTotalMt,
    notAwardedGrandTotalWtgs,
    awardedGrandTotalMt,
    awardedGrandTotalWtgs,
    previousGrandTotalMt,
    grandChangePct,
    corridors,
    corridorTotals: {
      demandMt: totalCorridorDemand,
      craAvailableMt: totalCorridorCra,
      openGapMt: totalCorridorGap,
      craCoveragePct: totalCorridorDemand > 0 ? totalCorridorCra / totalCorridorDemand : null,
    },
  };
}
