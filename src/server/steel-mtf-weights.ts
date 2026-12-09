import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  dbSteelProjectAssignments,
  dbTowerEngineeringMaster,
  dbTowerEngineeringShells,
} from "@/db/migrations/schema";

export const MTF_STEEL_SCRAP_FACTOR = 1.05; // +5% scrap allowance on net steel plates (excluding flanges)

export interface MtfPlateWeightEntry {
  mtfTowerCode: string;
  designNorm: string;
  platesNetMt: number;
  weightWithScrapMt: number;
  plateRowsCount: number;
  method: "mtf_plates" | "mtf_net_minus_flanges";
}

/**
 * Loads live steel plate weights from MTF Drawings (`db_tower_engineering_shells`
 * where `item_type = 'plate'`, strictly excluding flanges and flange necks) and
 * applies +5% scrap allowance.
 */
export async function loadMtfPlateWeightsMap(): Promise<Map<string, MtfPlateWeightEntry>> {
  const [masters, plateShells] = await Promise.all([
    db
      .select({
        id: dbTowerEngineeringMaster.id,
        towerCode: dbTowerEngineeringMaster.towerCode,
        designNorm: dbTowerEngineeringMaster.designNorm,
        steelWeightNetT: dbTowerEngineeringMaster.steelWeightNetT,
        flangesWeightKg: dbTowerEngineeringMaster.flangesWeightKg,
        flangesWeightGrossKg: dbTowerEngineeringMaster.flangesWeightGrossKg,
      })
      .from(dbTowerEngineeringMaster),
    db
      .select({
        towerMasterId: dbTowerEngineeringShells.towerMasterId,
        weightKg: dbTowerEngineeringShells.weightKg,
        weightNetKg: dbTowerEngineeringShells.weightNetKg,
      })
      .from(dbTowerEngineeringShells)
      .where(eq(dbTowerEngineeringShells.itemType, "plate")),
  ]);

  const platesByMaster = new Map<string, { sumKg: number; count: number }>();
  for (const sh of plateShells) {
    const kg = Number(sh.weightKg ?? sh.weightNetKg ?? 0);
    if (kg <= 0) continue;
    const prev = platesByMaster.get(sh.towerMasterId) ?? { sumKg: 0, count: 0 };
    prev.sumKg += kg;
    prev.count += 1;
    platesByMaster.set(sh.towerMasterId, prev);
  }

  // Prefer entries with actual plate shell rows, then IEC norm
  const sortedMasters = [...masters].sort((a, b) => {
    const aHas = (platesByMaster.get(a.id)?.count ?? 0) > 0 ? 1 : 0;
    const bHas = (platesByMaster.get(b.id)?.count ?? 0) > 0 ? 1 : 0;
    if (bHas !== aHas) return bHas - aHas;
    const aIec = a.designNorm === "IEC" ? 1 : 0;
    const bIec = b.designNorm === "IEC" ? 1 : 0;
    return bIec - aIec;
  });

  const result = new Map<string, MtfPlateWeightEntry>();

  for (const m of sortedMasters) {
    const shellAgg = platesByMaster.get(m.id);
    let entry: MtfPlateWeightEntry | null = null;

    if (shellAgg && shellAgg.sumKg > 0) {
      const platesNetMt = Number((shellAgg.sumKg / 1000).toFixed(4));
      entry = {
        mtfTowerCode: m.towerCode,
        designNorm: m.designNorm,
        platesNetMt,
        weightWithScrapMt: Number((platesNetMt * MTF_STEEL_SCRAP_FACTOR).toFixed(4)),
        plateRowsCount: shellAgg.count,
        method: "mtf_plates",
      };
    } else {
      const totalMt = Number(m.steelWeightNetT) || 0;
      const flgMt = Number(m.flangesWeightGrossKg ?? m.flangesWeightKg ?? 0) / 1000;
      const estPlatesMt = totalMt > flgMt ? totalMt - flgMt : 0;
      if (estPlatesMt > 0) {
        const platesNetMt = Number(estPlatesMt.toFixed(4));
        entry = {
          mtfTowerCode: m.towerCode,
          designNorm: m.designNorm,
          platesNetMt,
          weightWithScrapMt: Number((platesNetMt * MTF_STEEL_SCRAP_FACTOR).toFixed(4)),
          plateRowsCount: 0,
          method: "mtf_net_minus_flanges",
        };
      }
    }

    if (!entry) continue;
    const exactCode = m.towerCode.trim().toUpperCase();
    if (!result.has(exactCode)) result.set(exactCode, entry);

    const strippedCode = exactCode.replace(/\s*\([^)]*\)/g, "").trim();
    if (strippedCode && !result.has(strippedCode)) result.set(strippedCode, entry);
  }

  return result;
}

/**
 * Resolves a Master Schedule tower model string against the MTF plate weight map.
 */
export function resolveMtfPlateWeight(
  towerModel: string | null | undefined,
  mtfMap: Map<string, MtfPlateWeightEntry>
): MtfPlateWeightEntry | null {
  if (!towerModel) return null;
  const norm = towerModel.trim().toUpperCase();
  if (!norm) return null;

  const exact = mtfMap.get(norm);
  if (exact) return exact;

  const stripped = norm.replace(/\s*\([^)]*\)/g, "").trim();
  if (stripped && mtfMap.has(stripped)) {
    return mtfMap.get(stripped) ?? null;
  }

  const baseMatch = norm.match(/\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:\.\d+)?(?:-\d+)?)\b/);
  if (baseMatch && mtfMap.has(baseMatch[1])) {
    return mtfMap.get(baseMatch[1]) ?? null;
  }

  return null;
}

export interface ContractAutoTrackedSummary {
  contractMt: number;
  spotMt: number;
  projectCount: number;
}

/**
 * Computes live contract vs. separate SPOT tonnage assigned per steel contract ID
 * from `db_steel_project_assignments`, using MTF plate weight (+5% scrap) per tower
 * (with fallback to 250 MT/tower when a tower model is missing in MTF).
 */
export async function loadContractAutoTrackedMap(
  mtfMap: Map<string, MtfPlateWeightEntry>
): Promise<Map<string, ContractAutoTrackedSummary>> {
  const assignments = await db.select().from(dbSteelProjectAssignments);
  const summaryMap = new Map<string, ContractAutoTrackedSummary>();

  for (const a of assignments) {
    if (!a.contractId) continue;
    const towers = Number(a.numTowersAssigned) || 0;
    if (towers <= 0) continue;

    const mtf = resolveMtfPlateWeight(a.towerModel, mtfMap);
    const weightPerTower = mtf ? mtf.weightWithScrapMt : 250;
    const mt = Number((towers * weightPerTower).toFixed(2));

    const prev = summaryMap.get(a.contractId) ?? {
      contractMt: 0,
      spotMt: 0,
      projectCount: 0,
    };

    if (a.allocationType === "spot") {
      prev.spotMt = Number((prev.spotMt + mt).toFixed(2));
    } else {
      prev.contractMt = Number((prev.contractMt + mt).toFixed(2));
    }
    prev.projectCount += 1;
    summaryMap.set(a.contractId, prev);
  }

  return summaryMap;
}
