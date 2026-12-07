import { db } from "@/db";
import { dbTowerEngineeringMaster } from "@/db/migrations/schema";

export interface MtfFlangeSpecEntry {
  mtfTowerCode: string;
  flangesCount: number | null;
  flangesGrossKg: number | null;
  flangesNetKg: number | null;
}

/**
 * Loads real flange specs per tower model from MTF Tower Catalog
 * (`db_tower_engineering_master`) for informational flange tonnage & ring counts.
 */
export async function loadMtfFlangeSpecsMap(): Promise<Map<string, MtfFlangeSpecEntry>> {
  const rows = await db
    .select({
      towerCode: dbTowerEngineeringMaster.towerCode,
      designNorm: dbTowerEngineeringMaster.designNorm,
      flangesCount: dbTowerEngineeringMaster.flangesCount,
      flangesWeightGrossKg: dbTowerEngineeringMaster.flangesWeightGrossKg,
      flangesWeightKg: dbTowerEngineeringMaster.flangesWeightKg,
    })
    .from(dbTowerEngineeringMaster);

  const sorted = [...rows].sort((a, b) => {
    const aHas = (Number(a.flangesWeightGrossKg ?? a.flangesWeightKg) || 0) > 0 ? 1 : 0;
    const bHas = (Number(b.flangesWeightGrossKg ?? b.flangesWeightKg) || 0) > 0 ? 1 : 0;
    if (bHas !== aHas) return bHas - aHas;
    const aIec = a.designNorm === "IEC" ? 1 : 0;
    const bIec = b.designNorm === "IEC" ? 1 : 0;
    return bIec - aIec;
  });

  const map = new Map<string, MtfFlangeSpecEntry>();
  for (const r of sorted) {
    const grossKg = Number(r.flangesWeightGrossKg ?? r.flangesWeightKg ?? 0);
    const netKg = Number(r.flangesWeightKg ?? 0);
    if (grossKg <= 0 && !r.flangesCount) continue;

    const entry: MtfFlangeSpecEntry = {
      mtfTowerCode: r.towerCode,
      flangesCount: r.flangesCount ?? null,
      flangesGrossKg: grossKg > 0 ? grossKg : null,
      flangesNetKg: netKg > 0 ? netKg : null,
    };

    const exact = r.towerCode.trim().toUpperCase();
    if (!map.has(exact)) map.set(exact, entry);
    const stripped = exact.replace(/\s*\([^)]*\)/g, "").trim();
    if (stripped && !map.has(stripped)) map.set(stripped, entry);
  }

  return map;
}

export function resolveMtfFlangeSpec(
  towerModel: string | null | undefined,
  map: Map<string, MtfFlangeSpecEntry>
): MtfFlangeSpecEntry | null {
  if (!towerModel) return null;
  const norm = towerModel.trim().toUpperCase();
  if (!norm) return null;

  const exact = map.get(norm);
  if (exact) return exact;

  const stripped = norm.replace(/\s*\([^)]*\)/g, "").trim();
  if (stripped && map.has(stripped)) return map.get(stripped) ?? null;

  const baseMatch = norm.match(/\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:\.\d+)?(?:-\d+)?)\b/);
  if (baseMatch && map.has(baseMatch[1])) return map.get(baseMatch[1]) ?? null;

  return null;
}
