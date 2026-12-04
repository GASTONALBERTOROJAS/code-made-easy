import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import {
  dbTowerEngineeringMaster,
  dbTowerEngineeringSections,
  dbTowerEngineeringFlanges,
  dbTowerEngineeringShells,
} from "@/db/migrations/schema";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

export type TowerEngineeringSummary = typeof dbTowerEngineeringMaster.$inferSelect;
export type TowerEngineeringSection = typeof dbTowerEngineeringSections.$inferSelect;
export type TowerEngineeringFlange = typeof dbTowerEngineeringFlanges.$inferSelect;
export type TowerEngineeringShell = typeof dbTowerEngineeringShells.$inferSelect;

export interface TowerEngineeringDetail {
  tower: TowerEngineeringSummary;
  sections: TowerEngineeringSection[];
  flanges: TowerEngineeringFlange[];
  shells: TowerEngineeringShell[];
}

export interface TowerCatalogResponse {
  towers: TowerEngineeringSummary[];
  stats: {
    totalRecords: number;
    uniqueTowerCodes: number;
    withSectionsData: number;
    byStatus: Record<string, number>;
    bySourceType: Record<string, number>;
    byFamily: Record<string, number>;
  };
}

export const getTowerEngineeringCatalog = createServerFn({ method: "GET" }).handler(
  async (): Promise<TowerCatalogResponse> => {
    const rows = await db
      .select()
      .from(dbTowerEngineeringMaster)
      .orderBy(asc(dbTowerEngineeringMaster.towerCode), asc(dbTowerEngineeringMaster.designNorm));

    const byStatus: Record<string, number> = {};
    const bySourceType: Record<string, number> = {};
    const byFamily: Record<string, number> = {};
    const uniqueCodes = new Set<string>();
    let withSectionsData = 0;

    for (const r of rows) {
      uniqueCodes.add(r.towerCode);
      byStatus[r.statusLabel] = (byStatus[r.statusLabel] || 0) + 1;
      bySourceType[r.sourceType] = (bySourceType[r.sourceType] || 0) + 1;
      byFamily[r.towerFamily] = (byFamily[r.towerFamily] || 0) + 1;
      if ((r.sectionsCount ?? 0) > 0) withSectionsData++;
    }

    return {
      towers: rows,
      stats: {
        totalRecords: rows.length,
        uniqueTowerCodes: uniqueCodes.size,
        withSectionsData,
        byStatus,
        bySourceType,
        byFamily,
      },
    };
  }
);

const towerDetailInputSchema = z.object({
  id: z.string().min(1),
});

export type TowerDetailInput = z.infer<typeof towerDetailInputSchema>;

export const getTowerEngineeringDetail = createServerFn({ method: "GET" })
  .inputValidator((d: TowerDetailInput) => towerDetailInputSchema.parse(d))
  .handler(async ({ data }): Promise<TowerEngineeringDetail | null> => {
    const masterRows = await db
      .select()
      .from(dbTowerEngineeringMaster)
      .where(eq(dbTowerEngineeringMaster.id, data.id))
      .limit(1);

    const tower = masterRows[0];
    if (!tower) return null;

    const [sections, flanges, shells] = await Promise.all([
      db
        .select()
        .from(dbTowerEngineeringSections)
        .where(eq(dbTowerEngineeringSections.towerMasterId, tower.id))
        .orderBy(asc(dbTowerEngineeringSections.sectionNumber)),
      db
        .select()
        .from(dbTowerEngineeringFlanges)
        .where(eq(dbTowerEngineeringFlanges.towerMasterId, tower.id))
        .orderBy(asc(dbTowerEngineeringFlanges.flangeIndex)),
      db
        .select()
        .from(dbTowerEngineeringShells)
        .where(eq(dbTowerEngineeringShells.towerMasterId, tower.id))
        .orderBy(asc(dbTowerEngineeringShells.ringOrder)),
    ]);

    return { tower, sections, flanges, shells };
  });

export interface TowerDrawingResolution {
  towerCode: string;
  drawingNoIec: string | null;
  drawingNoDibt: string | null;
  drawingRevision: string | null;
  statusCode: string | null;
  statusLabel: string | null;
  anchorCageDrawing: string | null;
  towerMasterId: string | null;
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
    // Strip -00 suffix or add -00 suffix
    if (code.endsWith("-00")) {
      candidates.add(code.slice(0, -3));
    } else if (!code.includes("-")) {
      candidates.add(`${code}-00`);
    }
    // TCS164B-03 <-> TCS164-03 and TCS164N-03 <-> TCS164-03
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
  // Also strip parenthetical notes like "(N20)" if raw itself was a catalog towerCode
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
 * Resolves official IEC & DIBt drawing numbers, revision, and maturity status
 * from the centralized Tower Engineering Catalog (`db_tower_engineering_master`)
 * for a list of RFQ tower model names.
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
      return bPrio - aPrio;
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
      towerMasterId: primary.id,
    };
  }

  return result;
}

const updateTowerMetadataSchema = z.object({
  id: z.string().min(1),
  drawingNumber: z.string().max(120).nullable().optional(),
  drawingRevision: z.string().max(40).nullable().optional(),
  statusCode: z.string().min(1).max(40),
  statusLabel: z.string().min(1).max(120),
  maturityStage: z.string().min(1).max(120).optional(),
  anchorCageDrawing: z.string().max(120).nullable().optional(),
});

export type UpdateTowerMetadataInput = z.infer<typeof updateTowerMetadataSchema>;

/**
 * Updates Teamcenter / official engineering governance fields (Drawing Number, Revision,
 * Status / Maturity, Anchor Cage Drawing) on a Tower Catalog entry.
 * Changes immediately flow through to the Supplier Portal and Quotation PDF.
 */
export const updateTowerEngineeringMetadata = createServerFn({ method: "POST" })
  .inputValidator((d: UpdateTowerMetadataInput) => updateTowerMetadataSchema.parse(d))
  .handler(async ({ data }): Promise<TowerEngineeringSummary> => {
    const cleanOptional = (v: string | null | undefined): string | null => {
      if (v === undefined || v === null) return null;
      const trimmed = v.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    const [updated] = await db
      .update(dbTowerEngineeringMaster)
      .set({
        drawingNumber: cleanOptional(data.drawingNumber),
        drawingRevision: cleanOptional(data.drawingRevision),
        statusCode: data.statusCode.trim(),
        statusLabel: data.statusLabel.trim(),
        maturityStage: (data.maturityStage || data.statusLabel).trim(),
        anchorCageDrawing: cleanOptional(data.anchorCageDrawing),
        extractedAt: new Date().toISOString(),
      })
      .where(eq(dbTowerEngineeringMaster.id, data.id))
      .returning();

    if (!updated) {
      throw new Error(`Tower catalog entry '${data.id}' not found.`);
    }

    return updated;
  });
