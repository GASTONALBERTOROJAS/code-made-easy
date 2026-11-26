import { db, pbiDb } from "@/db";
import {
  dbCommercialSalesProjectsCostsCleaned,
  dbPbiTowerMaterials,
} from "@/db/migrations/schema";
import { and, eq, isNotNull } from "drizzle-orm";

export interface CommercialGateBreakdown {
  gateType: "Gate 3" | "Gate 4";
  calculationId: number | null;
  fechaRegistro: string | null;
  towerType: string | null;
  shellRaw: number;
  adjustmentsTotal: number;
  towerShellTotal: number;
  towerShellPerWtg: number;
  internalsRaw: number;
  optionalsTotal: number;
  towerInternalsTotal: number;
  towerInternalsPerWtg: number;
  comparableTotal: number;
  comparablePerWtg: number;
  otherItemsTotal: number;
  rawTotalTowers: number;
}

export interface CommercialSalesCalcBreakdown {
  towerModelKey: string;
  matchedRegion: string;
  steelTotal: number;
  flangesTotal: number;
  conversionTotal: number;
  towerShellTotal: number;
  internalsBaseTotal: number;
  damperTotal: number;
  mvCablesTotal: number;
  boltsAndAnchorTotal: number;
  optionalsTotal: number;
  towerInternalsTotal: number;
  comparableTotal: number;
  unitSteel: number;
  unitFlanges: number;
  unitConversion: number;
  unitTowerShell: number;
  unitInternalsBase: number;
  unitDamper: number;
  unitMvCables: number;
  unitBoltsAndAnchor: number;
  unitOptionals: number;
  unitTowerInternals: number;
  unitComparableTotal: number;
}

export interface ProjectCommercialBenchmark {
  gate3: CommercialGateBreakdown | null;
  gate4: CommercialGateBreakdown | null;
  salesCalculation: CommercialSalesCalcBreakdown | null;
}

type SalesSqlRow = typeof dbCommercialSalesProjectsCostsCleaned.$inferSelect;

function buildGateBreakdown(
  rows: SalesSqlRow[],
  gateType: "Gate 3" | "Gate 4",
  fallbackWtgQty: number
): CommercialGateBreakdown | null {
  const gateRows = rows.filter((r) => r.gateType === gateType);
  if (gateRows.length === 0) return null;

  let latestCalcId: number | null = null;
  for (const r of gateRows) {
    if (r.calculationId !== null && (latestCalcId === null || r.calculationId > latestCalcId)) {
      latestCalcId = r.calculationId;
    }
  }

  const activeRows =
    latestCalcId !== null ? gateRows.filter((r) => r.calculationId === latestCalcId) : gateRows;

  let shellRaw = 0;
  let towerShellTotal = 0;
  let adjustmentsTotal = 0;
  let internalsRaw = 0;
  let towerInternalsTotal = 0;
  let optionalsTotal = 0;
  let rawTotalTowers = 0;
  let otherItemsTotal = 0;
  let towerType: string | null = null;
  let fechaRegistro: string | null = null;
  let wtgQtyFromSql = 0;

  for (const r of activeRows) {
    if (!towerType && r.towerType) towerType = r.towerType;
    if (!fechaRegistro && r.fechaRegistro) fechaRegistro = String(r.fechaRegistro);
    if (!wtgQtyFromSql && r.towerSupplierIQty && r.towerSupplierIQty > 0) {
      wtgQtyFromSql = r.towerSupplierIQty;
    }

    const totalEur = Number(r.totalCostEur) || 0;
    const norm = (r.specsNormalized || "").toLowerCase();
    const specsRaw = (r.specs || "").toLowerCase();
    const comp = (r.component || "").toLowerCase();
    const code = (r.itemCode || "").trim();

    if (norm === "total towers" || code === "100300") {
      rawTotalTowers += totalEur;
    } else if (norm.includes("tower shell")) {
      shellRaw += totalEur;
      towerShellTotal += totalEur;
    } else if (norm.includes("adjustment")) {
      adjustmentsTotal += totalEur;
      towerShellTotal += totalEur;
    } else if (
      norm.includes("tower internals") ||
      norm.includes("optional") ||
      comp === "tower options" ||
      norm.includes("damper") ||
      specsRaw.includes("damper") ||
      norm.includes("mv cable") ||
      specsRaw.includes("mv cable")
    ) {
      if (norm.includes("optional") || comp === "tower options") {
        optionalsTotal += totalEur;
      } else {
        internalsRaw += totalEur;
      }
      towerInternalsTotal += totalEur;
    } else {
      otherItemsTotal += totalEur;
    }
  }

  const wtgDivisor = wtgQtyFromSql > 0 ? wtgQtyFromSql : Math.max(1, fallbackWtgQty);
  const comparableTotal = towerShellTotal + towerInternalsTotal;

  return {
    gateType,
    calculationId: latestCalcId,
    fechaRegistro,
    towerType,
    shellRaw: Math.round(shellRaw),
    adjustmentsTotal: Math.round(adjustmentsTotal),
    towerShellTotal: Math.round(towerShellTotal),
    towerShellPerWtg: Math.round(towerShellTotal / wtgDivisor),
    internalsRaw: Math.round(internalsRaw),
    optionalsTotal: Math.round(optionalsTotal),
    towerInternalsTotal: Math.round(towerInternalsTotal),
    towerInternalsPerWtg: Math.round(towerInternalsTotal / wtgDivisor),
    comparableTotal: Math.round(comparableTotal),
    comparablePerWtg: Math.round(comparableTotal / wtgDivisor),
    otherItemsTotal: Math.round(otherItemsTotal),
    rawTotalTowers: Math.round(rawTotalTowers),
  };
}

function normalizeTowerKey(raw: string): string {
  let clean = raw.toLowerCase().replace(/\s+/g, " ").trim();
  clean = clean.replace(/n133\/4800/g, "n133/4.8");
  clean = clean.replace(/n149\/4800/g, "n149/4.0-4.5");
  clean = clean.replace(/n149\/4.0-4.5/g, "n149/4.8");
  clean = clean.replace(/n149\/5.x/g, "n149/5");
  clean = clean.replace(/n163\/5.x/g, "n163/5");
  clean = clean.replace(/n163\/6.x/g, "n163/6");
  clean = clean.replace(/n175\/6.x/g, "n175/6");
  clean = clean.replace(/tcs179n-00/g, "tcs179-00");
  clean = clean.replace(/tcs179n/g, "tcs179");
  clean = clean.replace(/ts164-01\s*\(n21\)/g, "ts164-01");
  clean = clean.replace(/ts164\s*\(n21\)/g, "ts164");
  return clean;
}

function extractCoreSpec(raw: string): string {
  const clean = normalizeTowerKey(raw);
  const modelMatch = clean.match(/(n\d{3}\/[^ ]+)/);
  const model = modelMatch ? modelMatch[1].replace(".0-4.5", "").replace(".x", "").replace(/ controlled/, "") : "";
  const heightMatch = clean.match(/(tcs\d+|ts\d+)/);
  const height = heightMatch ? heightMatch[1] : "";
  const ccvMatch = clean.match(/\b(ccv|ncv)\b/);
  const ccv = ccvMatch ? ccvMatch[1] : "";
  return `${model}__${height}__${ccv}`;
}

function resolveRegion(country: string, availableRegions: string[]): string {
  const normCountry = (country || "").trim().toLowerCase();
  const direct = availableRegions.find((r) => r.toLowerCase() === normCountry);
  if (direct) return direct;
  if (normCountry.includes("turkey") || normCountry.includes("turqu")) return "Turkey";
  if (normCountry.includes("united states") || normCountry.includes("usa") || normCountry.includes("us")) return "Arcosa US";
  if (normCountry.includes("canada")) return "Canada";
  if (normCountry.includes("china")) return "China";
  return "Europe";
}

export interface CommercialBenchmarkResolver {
  resolve: (params: {
    projectName: string;
    projectId?: string | null;
    towerName?: string | null;
    country?: string | null;
    wtgCount: number;
  }) => ProjectCommercialBenchmark | null;
}

export async function loadCommercialBenchmarkResolver(): Promise<CommercialBenchmarkResolver> {
  const [salesRows, salesCalcRows] = await Promise.all([
    db
      .select()
      .from(dbCommercialSalesProjectsCostsCleaned)
      .catch((err: unknown) => {
        console.error("[commercial-benchmark] Failed loading commercial_sales:", err instanceof Error ? err.message : String(err));
        return [] as SalesSqlRow[];
      }),
    pbiDb
      .select({
        towerKey: dbPbiTowerMaterials.key,
        component: dbPbiTowerMaterials.component,
        region: dbPbiTowerMaterials.region,
        costEur: dbPbiTowerMaterials.costCurrency1,
      })
      .from(dbPbiTowerMaterials)
      .where(and(eq(dbPbiTowerMaterials.yearProduction, 2026), isNotNull(dbPbiTowerMaterials.key)))
      .catch((err: unknown) => {
        console.error("[commercial-benchmark] Failed loading pbi tower_materials:", err instanceof Error ? err.message : String(err));
        return [] as Array<{ towerKey: string | null; component: string | null; region: string | null; costEur: string | null }>;
      }),
  ]);

  const salesByProjectId = new Map<string, SalesSqlRow[]>();
  const salesByProjectName = new Map<string, SalesSqlRow[]>();
  for (const row of salesRows) {
    if (row.projectId !== null && row.projectId !== undefined) {
      const idKey = String(row.projectId).trim();
      const arr = salesByProjectId.get(idKey) || [];
      arr.push(row);
      salesByProjectId.set(idKey, arr);
    }
    if (row.projectName) {
      const nameKey = row.projectName.trim().toLowerCase();
      const arr = salesByProjectName.get(nameKey) || [];
      arr.push(row);
      salesByProjectName.set(nameKey, arr);
    }
  }

  const salesCalcMap = new Map<string, Map<string, Record<string, number>>>();
  const salesCalcCoreMap = new Map<string, Map<string, Record<string, number>>>();

  for (const r of salesCalcRows) {
    const rawKey = (r.towerKey || "").trim().toLowerCase();
    if (!rawKey) continue;
    const reg = (r.region || "Europe").trim();
    const comp = (r.component || "").trim();
    const val = Number(r.costEur) || 0;

    let regMap = salesCalcMap.get(rawKey);
    if (!regMap) {
      regMap = new Map<string, Record<string, number>>();
      salesCalcMap.set(rawKey, regMap);
    }
    if (!regMap.has(reg)) regMap.set(reg, {});
    regMap.get(reg)![comp] = val;

    const core = extractCoreSpec(r.towerKey || "");
    if (core && !salesCalcCoreMap.has(core)) {
      salesCalcCoreMap.set(core, regMap);
    }
  }

  return {
    resolve: ({ projectName, projectId, towerName, country, wtgCount }) => {
      let matchedSalesRows: SalesSqlRow[] = [];
      if (projectId) {
        const byId = salesByProjectId.get(String(projectId).trim());
        if (byId && byId.length > 0) matchedSalesRows = byId;
      }
      if (matchedSalesRows.length === 0 && projectName) {
        matchedSalesRows = salesByProjectName.get(projectName.trim().toLowerCase()) || [];
      }

      const gate3 = buildGateBreakdown(matchedSalesRows, "Gate 3", wtgCount);
      const gate4 = buildGateBreakdown(matchedSalesRows, "Gate 4", wtgCount);

      let salesCalculation: CommercialSalesCalcBreakdown | null = null;
      const effectiveTower = towerName || gate4?.towerType || gate3?.towerType || null;
      if (effectiveTower) {
        const raw = effectiveTower.trim().toLowerCase();
        let regMap = salesCalcMap.get(raw);
        if (!regMap) {
          const core = extractCoreSpec(effectiveTower);
          if (core) regMap = salesCalcCoreMap.get(core);
        }
        if (regMap) {
          const availableRegions = Array.from(regMap.keys());
          const matchedRegion = resolveRegion(country || "", availableRegions);
          const comps =
            regMap.get(matchedRegion) ||
            regMap.get("Europe") ||
            (availableRegions[0] ? regMap.get(availableRegions[0]) : null);

          if (comps) {
            const unitSteel = comps["Steel Plates"] || 0;
            const unitFlanges = comps["Flanges"] || 0;
            const unitConversion = comps["Conversion"] || 0;
            const unitTowerShell = comps["Tower Shell"] || (unitSteel + unitFlanges + unitConversion);

            const rawInternals = comps["Tower Internals"] || 0;
            const unitDamper = comps["Thereof Damper"] || 0;
            const unitMvCables = comps["Thereof D4K-cable"] || comps["Option: MV Cables Canada/US- CSA/UL Std"] || 0;
            const unitInternalsBase = Math.max(0, rawInternals - unitDamper - unitMvCables);
            const unitBoltsAndAnchor = (comps["Tower Bolts Set"] || 0) + (comps["Anchor cage"] || 0);

            let unitOptionals = 0;
            for (const [cName, cVal] of Object.entries(comps)) {
              if (
                cName.startsWith("Option") ||
                cName.includes("Quality Inspectors") ||
                cName.includes("Concrete Tower") ||
                cName.includes("Foundations") ||
                cName.includes("CBAM")
              ) {
                unitOptionals += cVal;
              }
            }

            const unitTowerInternals = rawInternals + unitBoltsAndAnchor + unitOptionals;
            const unitComparableTotal = unitTowerShell + unitTowerInternals;
            const qty = Math.max(1, wtgCount);

            salesCalculation = {
              towerModelKey: effectiveTower,
              matchedRegion,
              steelTotal: Math.round(unitSteel * qty),
              flangesTotal: Math.round(unitFlanges * qty),
              conversionTotal: Math.round(unitConversion * qty),
              towerShellTotal: Math.round(unitTowerShell * qty),
              internalsBaseTotal: Math.round(unitInternalsBase * qty),
              damperTotal: Math.round(unitDamper * qty),
              mvCablesTotal: Math.round(unitMvCables * qty),
              boltsAndAnchorTotal: Math.round(unitBoltsAndAnchor * qty),
              optionalsTotal: Math.round(unitOptionals * qty),
              towerInternalsTotal: Math.round(unitTowerInternals * qty),
              comparableTotal: Math.round(unitComparableTotal * qty),
              unitSteel: Math.round(unitSteel),
              unitFlanges: Math.round(unitFlanges),
              unitConversion: Math.round(unitConversion),
              unitTowerShell: Math.round(unitTowerShell),
              unitInternalsBase: Math.round(unitInternalsBase),
              unitDamper: Math.round(unitDamper),
              unitMvCables: Math.round(unitMvCables),
              unitBoltsAndAnchor: Math.round(unitBoltsAndAnchor),
              unitOptionals: Math.round(unitOptionals),
              unitTowerInternals: Math.round(unitTowerInternals),
              unitComparableTotal: Math.round(unitComparableTotal),
            };
          }
        }
      }

      if (!gate3 && !gate4 && !salesCalculation) return null;
      return { gate3, gate4, salesCalculation };
    },
  };
}
