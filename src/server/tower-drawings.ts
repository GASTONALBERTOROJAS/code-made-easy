import { db } from "@/db";
import { dbTowerEngineeringMaster } from "@/db/migrations/schema";

export interface TowerDrawingResolution {
  towerCode: string;
  drawingNoIec: string | null;
  drawingNoDibt: string | null;
  drawingRevision: string | null;
  statusCode: string | null;
  statusLabel: string | null;
  anchorCageDrawing: string | null;
  sourceFile: string | null;
  companionFile: string | null;
  documentDate: string | null;
  sourceType: string | null;
  maturityStage: string | null;
  towerMasterId: string | null;
}

function parseComparableDocumentDate(raw: string | null | undefined): number {
  if (!raw) return 0;
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const ms = Date.parse(trimmed.slice(0, 10));
    return Number.isFinite(ms) ? ms : 0;
  }
  // European DD.MM.YYYY or DD/MM/YYYY
  const eu = trimmed.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
  if (eu) {
    const ms = Date.parse(`${eu[3]}-${eu[2]}-${eu[1]}`);
    return Number.isFinite(ms) ? ms : 0;
  }
  const fallback = Date.parse(trimmed);
  return Number.isFinite(fallback) ? fallback : 0;
}

function buildTowerCodeCandidates(raw: string): string[] {
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return [];
  const candidates = new Set<string>();

  // Extract canonical Nordex tower code e.g. TS118-03, TCS164B-03, TCS164-03, TS112, R91
  const match = cleaned.match(/\b(TCS\d+[A-Z]?(?:-\d+)?|TS\d+(?:-\d+)?|TC\d+[A-Z]?(?:-\d+)?|R\d+(?:-\d+)?)\b/);
  const base = match ? match[1] : cleaned;

  const addVariants = (code: string) => {
    candidates.add(code);
    if (code.endsWith("-00")) {
      candidates.add(code.slice(0, -3));
    } else if (!code.includes("-")) {
      candidates.add(`${code}-00`);
    }
    const hybridWithLetter = code.match(/^(TCS\d+)[A-Z](-\d+)?$/);
    if (hybridWithLetter) {
      const stripped = `${hybridWithLetter[1]}${hybridWithLetter[2] || ""}`;
      candidates.add(stripped);
      if (!stripped.includes("-")) candidates.add(`${stripped}-00`);
    }
    const hybridNoLetter = code.match(/^(TCS\d+)(-\d+)?$/);
    if (hybridNoLetter) {
      for (const letter of ["B", "N", "H"]) {
        const withLetter = `${hybridNoLetter[1]}${letter}${hybridNoLetter[2] || ""}`;
        candidates.add(withLetter);
      }
    }
  };

  addVariants(base);
  const withoutParens = cleaned.replace(/\s*\([^)]*\)/g, "").trim();
  if (withoutParens && withoutParens !== base) {
    addVariants(withoutParens);
  }

  return Array.from(candidates);
}

const STATUS_PRIORITY: Record<string, number> = {
  "50": 100,
  FINAL_PDF: 95,
  "40": 90,
  PROC_FINAL: 85,
  "25": 80,
  PROC: 70,
  PREDESIGN_FINAL: 60,
  DEV: 40,
  MLC_ONLY: 20,
  EMPTY: 5,
};

/**
 * Server-only helper: resolves official IEC & DIBt drawing numbers, revision,
 * and maturity status from `db_tower_engineering_master` for RFQ tower models.
 */
export async function resolveTowerDrawingsByModelNames(
  modelNames: string[]
): Promise<Record<string, TowerDrawingResolution>> {
  const uniqueNames = Array.from(new Set(modelNames.map((n) => n.trim()).filter(Boolean)));
  if (uniqueNames.length === 0) return {};

  const rows = await db
    .select({
      id: dbTowerEngineeringMaster.id,
      towerCode: dbTowerEngineeringMaster.towerCode,
      designNorm: dbTowerEngineeringMaster.designNorm,
      drawingNumber: dbTowerEngineeringMaster.drawingNumber,
      drawingRevision: dbTowerEngineeringMaster.drawingRevision,
      statusCode: dbTowerEngineeringMaster.statusCode,
      statusLabel: dbTowerEngineeringMaster.statusLabel,
      anchorCageDrawing: dbTowerEngineeringMaster.anchorCageDrawing,
      sourceFile: dbTowerEngineeringMaster.sourceFile,
      companionFile: dbTowerEngineeringMaster.companionFile,
      documentDate: dbTowerEngineeringMaster.documentDate,
      sourceType: dbTowerEngineeringMaster.sourceType,
      maturityStage: dbTowerEngineeringMaster.maturityStage,
    })
    .from(dbTowerEngineeringMaster);

  type MasterSlim = (typeof rows)[number];
  const byCandidateKey = new Map<string, MasterSlim[]>();

  for (const r of rows) {
    const keys = buildTowerCodeCandidates(r.towerCode);
    for (const k of keys) {
      const list = byCandidateKey.get(k);
      if (list) {
        list.push(r);
      } else {
        byCandidateKey.set(k, [r]);
      }
    }
  }

  const pickBestRow = (list: MasterSlim[]): MasterSlim | null => {
    if (list.length === 0) return null;
    const sorted = [...list].sort((a, b) => {
      const aHasDrw = a.drawingNumber && a.drawingNumber.trim() ? 1 : 0;
      const bHasDrw = b.drawingNumber && b.drawingNumber.trim() ? 1 : 0;
      if (aHasDrw !== bHasDrw) return bHasDrw - aHasDrw;
      const aPrio = STATUS_PRIORITY[a.statusCode] ?? 10;
      const bPrio = STATUS_PRIORITY[b.statusCode] ?? 10;
      if (aPrio !== bPrio) return bPrio - aPrio;
      const aHasFile = a.sourceFile && a.sourceFile.trim() ? 1 : 0;
      const bHasFile = b.sourceFile && b.sourceFile.trim() ? 1 : 0;
      if (aHasFile !== bHasFile) return bHasFile - aHasFile;
      const aDate = parseComparableDocumentDate(a.documentDate);
      const bDate = parseComparableDocumentDate(b.documentDate);
      return bDate - aDate;
    });
    return sorted[0];
  };

  const result: Record<string, TowerDrawingResolution> = {};

  for (const modelName of uniqueNames) {
    const candidates = buildTowerCodeCandidates(modelName);
    let matchedRows: MasterSlim[] = [];
    for (const c of candidates) {
      const hit = byCandidateKey.get(c);
      if (hit && hit.length > 0) {
        matchedRows = hit;
        break;
      }
    }
    if (matchedRows.length === 0) continue;

    const iecRows = matchedRows.filter((r) => r.designNorm.toUpperCase() !== "DIBT");
    const dibtRows = matchedRows.filter((r) => r.designNorm.toUpperCase() === "DIBT");
    const bestIec = pickBestRow(iecRows);
    const bestDibt = pickBestRow(dibtRows);
    const primary = bestIec || bestDibt;
    if (!primary) continue;

    result[modelName] = {
      towerCode: primary.towerCode,
      drawingNoIec: bestIec?.drawingNumber?.trim() || null,
      drawingNoDibt: bestDibt?.drawingNumber?.trim() || null,
      drawingRevision: primary.drawingRevision?.trim() || bestDibt?.drawingRevision?.trim() || null,
      statusCode: primary.statusCode || null,
      statusLabel: primary.statusLabel || null,
      anchorCageDrawing:
        bestIec?.anchorCageDrawing?.trim() || bestDibt?.anchorCageDrawing?.trim() || null,
      sourceFile: primary.sourceFile?.trim() || bestDibt?.sourceFile?.trim() || null,
      companionFile: primary.companionFile?.trim() || bestDibt?.companionFile?.trim() || null,
      documentDate: primary.documentDate?.trim() || bestDibt?.documentDate?.trim() || null,
      sourceType: primary.sourceType || null,
      maturityStage: primary.maturityStage || null,
      towerMasterId: primary.id,
    };
  }

  return result;
}
