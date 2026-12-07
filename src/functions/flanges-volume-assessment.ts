import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  dbSteelVolumeLines,
  dbSteelVolumeSnapshots,
} from "@/db/migrations/schema";
import { isTcsTowerModel } from "@/lib/flanges-volume-engine";
import {
  loadMtfFlangeSpecsMap,
  resolveMtfFlangeSpec,
} from "@/server/flanges-mtf-weights";

export type VolumeSnapshotSummary = typeof dbSteelVolumeSnapshots.$inferSelect;
export type BaseVolumeLineRecord = typeof dbSteelVolumeLines.$inferSelect;

export interface EnrichedFlangesVolumeLine extends BaseVolumeLineRecord {
  isTcs: boolean;
  mtfTowerCode: string | null;
  mtfFlangesCount: number | null;
  mtfFlangesGrossKg: number | null;
}

export interface FlangesVolumeAssessmentResponse {
  snapshots: VolumeSnapshotSummary[];
  activeSnapshot: VolumeSnapshotSummary | null;
  lines: EnrichedFlangesVolumeLine[];
}

const getFlangesVolumeInputSchema = z
  .object({
    snapshotId: z.string().optional(),
  })
  .optional();

export type GetFlangesVolumeAssessmentInput = z.infer<typeof getFlangesVolumeInputSchema>;

export const getFlangesVolumeAssessment = createServerFn({ method: "GET" })
  .inputValidator((d: GetFlangesVolumeAssessmentInput) => getFlangesVolumeInputSchema.parse(d))
  .handler(async ({ data }): Promise<FlangesVolumeAssessmentResponse> => {
    const snapshots = await db
      .select()
      .from(dbSteelVolumeSnapshots)
      .orderBy(desc(dbSteelVolumeSnapshots.planYear), desc(dbSteelVolumeSnapshots.createdAt));

    if (snapshots.length === 0) {
      return {
        snapshots: [],
        activeSnapshot: null,
        lines: [],
      };
    }

    const activeSnapshot =
      (data?.snapshotId ? snapshots.find((s) => s.id === data.snapshotId) : null) || snapshots[0];

    const [rawLines, flangeSpecMap] = await Promise.all([
      db
        .select()
        .from(dbSteelVolumeLines)
        .where(eq(dbSteelVolumeLines.snapshotId, activeSnapshot.id))
        .orderBy(asc(dbSteelVolumeLines.rowIndex)),
      loadMtfFlangeSpecsMap(),
    ]);

    const lines: EnrichedFlangesVolumeLine[] = rawLines.map((ln) => {
      const spec = resolveMtfFlangeSpec(ln.towerModel, flangeSpecMap);
      return {
        ...ln,
        isTcs: isTcsTowerModel(ln.towerModel),
        mtfTowerCode: spec?.mtfTowerCode ?? null,
        mtfFlangesCount: spec?.flangesCount ?? null,
        mtfFlangesGrossKg: spec?.flangesGrossKg ?? null,
      };
    });

    return {
      snapshots,
      activeSnapshot,
      lines,
    };
  });
