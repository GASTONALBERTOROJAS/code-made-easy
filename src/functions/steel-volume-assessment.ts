import { createServerFn } from "@tanstack/react-start";
import { asc, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  dbSteelContracts,
  dbSteelVolumeCras,
  dbSteelVolumeLines,
  dbSteelVolumeSnapshots,
} from "@/db/migrations/schema";
import { classifySteelRegion } from "@/lib/steel-volume-engine";
import {
  loadContractAutoTrackedMap,
  loadMtfPlateWeightsMap,
  resolveMtfPlateWeight,
} from "@/server/steel-mtf-weights";
import {
  syncCraLedgerWithSteelContracts,
  type SyncCraLedgerFromContractsResult,
} from "@/server/steel-cra-ledger-sync";

export type SteelVolumeSnapshotRecord = typeof dbSteelVolumeSnapshots.$inferSelect;
export type SteelVolumeLineRecord = typeof dbSteelVolumeLines.$inferSelect;
export type SteelVolumeCraRecord = typeof dbSteelVolumeCras.$inferSelect;

export interface EnrichedSteelVolumeCra extends SteelVolumeCraRecord {
  autoTrackedContractMt: number;
  autoTrackedSpotMt: number;
  autoTrackedProjectCount: number;
}

export interface EnrichedSteelVolumeLine extends SteelVolumeLineRecord {
  mtfTowerCode: string | null;
  mtfPlatesNetMt: number | null;
  mtfWeightWithScrapMt: number | null;
  mtfMethod: "mtf_plates" | "mtf_net_minus_flanges" | null;
  weightSource: "mtf" | "ms_fallback";
}

export interface MissingMtfTowerSummary {
  towerModel: string;
  lineCount: number;
  totalWtgs: number;
  msFallbackMt: number;
}

export interface MtfCoverageSummary {
  totalLines: number;
  mtfMatchedLines: number;
  fallbackLines: number;
  totalWtgs: number;
  mtfMatchedWtgs: number;
  missingTowerModels: MissingMtfTowerSummary[];
}

export interface SteelContractLinkOption {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string | null;
  targetVolumeT: number;
  consumedVolumeT: number;
  status: string;
}

export interface SteelVolumeAssessmentResponse {
  snapshots: SteelVolumeSnapshotRecord[];
  activeSnapshot: SteelVolumeSnapshotRecord | null;
  lines: EnrichedSteelVolumeLine[];
  cras: EnrichedSteelVolumeCra[];
  steelContracts: SteelContractLinkOption[];
  mtfCoverage: MtfCoverageSummary;
}

const getAssessmentInputSchema = z
  .object({
    snapshotId: z.string().optional(),
  })
  .optional();

export type GetSteelVolumeAssessmentInput = z.infer<typeof getAssessmentInputSchema>;

export const getSteelVolumeAssessment = createServerFn({ method: "GET" })
  .inputValidator((d: GetSteelVolumeAssessmentInput) => getAssessmentInputSchema.parse(d))
  .handler(async ({ data }): Promise<SteelVolumeAssessmentResponse> => {
    const [snapshots, rawContracts] = await Promise.all([
      db
        .select()
        .from(dbSteelVolumeSnapshots)
        .orderBy(asc(dbSteelVolumeSnapshots.planYear), desc(dbSteelVolumeSnapshots.createdAt)),
      db
        .select({
          id: dbSteelContracts.id,
          contractName: dbSteelContracts.contractName,
          supplierName: dbSteelContracts.supplierName,
          supplierCountry: dbSteelContracts.supplierCountry,
          targetVolumeT: dbSteelContracts.targetVolumeT,
          consumedVolumeT: dbSteelContracts.consumedVolumeT,
          status: dbSteelContracts.status,
        })
        .from(dbSteelContracts)
        .orderBy(asc(dbSteelContracts.contractName)),
    ]);

    const steelContracts: SteelContractLinkOption[] = rawContracts
      .filter((c) => {
        const s = (c.status || "").toLowerCase();
        return s !== "eliminado" && s !== "deleted";
      })
      .map((c) => ({
        id: c.id,
        contractName: c.contractName || c.id,
        supplierName: c.supplierName || "Unknown",
        supplierCountry: c.supplierCountry ?? null,
        targetVolumeT: Number(c.targetVolumeT) || 0,
        consumedVolumeT: Number(c.consumedVolumeT) || 0,
        status: c.status || "active",
      }));

    if (snapshots.length === 0) {
      return {
        snapshots: [],
        activeSnapshot: null,
        lines: [],
        cras: [],
        steelContracts,
        mtfCoverage: {
          totalLines: 0,
          mtfMatchedLines: 0,
          fallbackLines: 0,
          totalWtgs: 0,
          mtfMatchedWtgs: 0,
          missingTowerModels: [],
        },
      };
    }

    const activeSnapshot =
      (data?.snapshotId ? snapshots.find((s) => s.id === data.snapshotId) : null) || snapshots[0];

    const [rawLines, rawCras, mtfMap] = await Promise.all([
      db
        .select()
        .from(dbSteelVolumeLines)
        .where(eq(dbSteelVolumeLines.snapshotId, activeSnapshot.id))
        .orderBy(asc(dbSteelVolumeLines.rowIndex)),
      db
        .select()
        .from(dbSteelVolumeCras)
        .where(eq(dbSteelVolumeCras.snapshotId, activeSnapshot.id))
        .orderBy(asc(dbSteelVolumeCras.sortOrder), asc(dbSteelVolumeCras.contractName)),
      loadMtfPlateWeightsMap(),
    ]);

    const autoTrackedMap = await loadContractAutoTrackedMap(mtfMap);
    const cras: EnrichedSteelVolumeCra[] = rawCras.map((c) => {
      const tracked = c.linkedSteelContractId
        ? autoTrackedMap.get(c.linkedSteelContractId)
        : undefined;
      return {
        ...c,
        spotAllocationMt: Number(c.spotAllocationMt) || 0,
        autoTrackedContractMt: tracked?.contractMt ?? 0,
        autoTrackedSpotMt: tracked?.spotMt ?? 0,
        autoTrackedProjectCount: tracked?.projectCount ?? 0,
      };
    });

    let mtfMatchedLines = 0;
    let fallbackLines = 0;
    let totalWtgs = 0;
    let mtfMatchedWtgs = 0;
    const missingMap = new Map<string, MissingMtfTowerSummary>();

    const lines: EnrichedSteelVolumeLine[] = rawLines.map((ln) => {
      const mtf = resolveMtfPlateWeight(ln.towerModel, mtfMap);
      const wtgs = Number(ln.totalWtgs) || 0;
      totalWtgs += wtgs;

      if (mtf) {
        mtfMatchedLines += 1;
        mtfMatchedWtgs += wtgs;
        return {
          ...ln,
          mtfTowerCode: mtf.mtfTowerCode,
          mtfPlatesNetMt: mtf.platesNetMt,
          mtfWeightWithScrapMt: mtf.weightWithScrapMt,
          mtfMethod: mtf.method,
          weightSource: "mtf",
        };
      }

      fallbackLines += 1;
      const modelKey = (ln.towerModel || "Unspecified").trim();
      const prev = missingMap.get(modelKey) ?? {
        towerModel: modelKey,
        lineCount: 0,
        totalWtgs: 0,
        msFallbackMt: 0,
      };
      prev.lineCount += 1;
      prev.totalWtgs = Number((prev.totalWtgs + wtgs).toFixed(2));
      prev.msFallbackMt = Number((prev.msFallbackMt + (Number(ln.totalMt) || 0)).toFixed(2));
      missingMap.set(modelKey, prev);

      return {
        ...ln,
        mtfTowerCode: null,
        mtfPlatesNetMt: null,
        mtfWeightWithScrapMt: null,
        mtfMethod: null,
        weightSource: "ms_fallback",
      };
    });

    const missingTowerModels = [...missingMap.values()].sort((a, b) => b.totalWtgs - a.totalWtgs);

    return {
      snapshots,
      activeSnapshot,
      lines,
      cras,
      steelContracts,
      mtfCoverage: {
        totalLines: lines.length,
        mtfMatchedLines,
        fallbackLines,
        totalWtgs: Number(totalWtgs.toFixed(2)),
        mtfMatchedWtgs: Number(mtfMatchedWtgs.toFixed(2)),
        missingTowerModels,
      },
    };
  });

const upsertCraSchema = z.object({
  id: z.string().optional(),
  snapshotId: z.string().min(1),
  craRegion: z.enum(["CN", "KR(TUR)", "KR(EU)", "EU", "US", "TUR_YEKA"]),
  contractName: z.string().trim().min(2),
  linkedSteelContractId: z.string().nullable().optional(),
  volumeForYearMt: z.number().min(0),
  spotAllocationMt: z.number().min(0).default(0),
  consumedBeforeMt: z.number().min(0).default(0),
  consumedCurrentMonthMt: z.number().min(0).default(0),
  lastShipmentDate: z.string().nullable().optional(),
  projectExwCoveredDate: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export type UpsertSteelVolumeCraInput = z.infer<typeof upsertCraSchema>;

export const upsertSteelVolumeCra = createServerFn({ method: "POST" })
  .inputValidator((d: UpsertSteelVolumeCraInput) => upsertCraSchema.parse(d))
  .handler(async ({ data }): Promise<SteelVolumeCraRecord> => {
    const totalConsumedMt = Number(
      (data.consumedBeforeMt + data.consumedCurrentMonthMt).toFixed(3)
    );
    const remainingMt = Number(Math.max(0, data.volumeForYearMt - totalConsumedMt).toFixed(3));
    const craId = data.id || `${data.snapshotId}::CRA-${Date.now()}`;

    const existing = data.id
      ? await db
          .select()
          .from(dbSteelVolumeCras)
          .where(eq(dbSteelVolumeCras.id, data.id))
          .limit(1)
      : [];

    if (existing.length > 0) {
      const [updated] = await db
        .update(dbSteelVolumeCras)
        .set({
          craRegion: data.craRegion,
          contractName: data.contractName,
          linkedSteelContractId: data.linkedSteelContractId ?? null,
          volumeForYearMt: data.volumeForYearMt,
          spotAllocationMt: data.spotAllocationMt,
          consumedBeforeMt: data.consumedBeforeMt,
          consumedCurrentMonthMt: data.consumedCurrentMonthMt,
          totalConsumedMt,
          remainingMt,
          lastShipmentDate: data.lastShipmentDate?.trim() || null,
          projectExwCoveredDate: data.projectExwCoveredDate?.trim() || null,
          notes: data.notes?.trim() || null,
        })
        .where(eq(dbSteelVolumeCras.id, data.id!))
        .returning();
      return updated;
    }

    const currentCras = await db
      .select({ sortOrder: dbSteelVolumeCras.sortOrder })
      .from(dbSteelVolumeCras)
      .where(eq(dbSteelVolumeCras.snapshotId, data.snapshotId));
    const maxSort = currentCras.reduce((m, r) => Math.max(m, r.sortOrder), 0);

    const [inserted] = await db
      .insert(dbSteelVolumeCras)
      .values({
        id: craId,
        snapshotId: data.snapshotId,
        sortOrder: maxSort + 1,
        craRegion: data.craRegion,
        contractName: data.contractName,
        linkedSteelContractId: data.linkedSteelContractId ?? null,
        volumeForYearMt: data.volumeForYearMt,
        spotAllocationMt: data.spotAllocationMt,
        consumedBeforeMt: data.consumedBeforeMt,
        consumedCurrentMonthMt: data.consumedCurrentMonthMt,
        totalConsumedMt,
        remainingMt,
        lastShipmentDate: data.lastShipmentDate?.trim() || null,
        projectExwCoveredDate: data.projectExwCoveredDate?.trim() || null,
        notes: data.notes?.trim() || null,
      })
      .returning();

    return inserted;
  });

const syncCraConsumptionSchema = z.object({
  snapshotId: z.string().min(1),
});

export type SyncSteelCraConsumptionInput = z.infer<typeof syncCraConsumptionSchema>;

export const syncSteelCraConsumption = createServerFn({ method: "POST" })
  .inputValidator((d: SyncSteelCraConsumptionInput) => syncCraConsumptionSchema.parse(d))
  .handler(async ({ data }): Promise<{ updatedCount: number }> => {
    const [cras, mtfMap] = await Promise.all([
      db
        .select()
        .from(dbSteelVolumeCras)
        .where(eq(dbSteelVolumeCras.snapshotId, data.snapshotId)),
      loadMtfPlateWeightsMap(),
    ]);

    const autoTrackedMap = await loadContractAutoTrackedMap(mtfMap);
    let updatedCount = 0;

    for (const c of cras) {
      if (!c.linkedSteelContractId) continue;
      const tracked = autoTrackedMap.get(c.linkedSteelContractId);
      if (!tracked || tracked.projectCount === 0) continue;

      const consumedBefore = Number(c.consumedBeforeMt) || 0;
      const consumedCurrent = Number(tracked.contractMt.toFixed(2));
      const totalConsumed = Number((consumedBefore + consumedCurrent).toFixed(2));
      const remaining = Number(Math.max(0, (Number(c.volumeForYearMt) || 0) - totalConsumed).toFixed(2));
      const spotAlloc =
        tracked.spotMt > 0 ? Number(tracked.spotMt.toFixed(2)) : Number(c.spotAllocationMt) || 0;

      await db
        .update(dbSteelVolumeCras)
        .set({
          consumedCurrentMonthMt: consumedCurrent,
          totalConsumedMt: totalConsumed,
          remainingMt: remaining,
          spotAllocationMt: spotAlloc,
        })
        .where(eq(dbSteelVolumeCras.id, c.id));
      updatedCount += 1;
    }

    return { updatedCount };
  });

export const syncSteelCraLedgerFromContracts = createServerFn({ method: "POST" })
  .inputValidator((d: SyncSteelCraConsumptionInput) => syncCraConsumptionSchema.parse(d))
  .handler(async ({ data }): Promise<SyncCraLedgerFromContractsResult> => {
    return await syncCraLedgerWithSteelContracts(data.snapshotId);
  });

const deleteCraSchema = z.object({
  id: z.string().min(1),
});

export type DeleteSteelVolumeCraInput = z.infer<typeof deleteCraSchema>;

export const deleteSteelVolumeCra = createServerFn({ method: "POST" })
  .inputValidator((d: DeleteSteelVolumeCraInput) => deleteCraSchema.parse(d))
  .handler(async ({ data }): Promise<{ deleted: boolean }> => {
    await db.delete(dbSteelVolumeCras).where(eq(dbSteelVolumeCras.id, data.id));
    return { deleted: true };
  });

const importLineSchema = z.object({
  rowIndex: z.number().int().min(1),
  projectKey: z.string().nullable().optional(),
  countryShort: z.string().nullable().optional(),
  projectName: z.string().min(1),
  wtgTotal: z.number().optional().default(0),
  platform: z.string().nullable().optional(),
  towerModel: z.string().nullable().optional(),
  orderIntakeDate: z.string().nullable().optional(),
  item: z.string().nullable().optional(),
  milestone: z.string().nullable().optional(),
  factory: z.string().nullable().optional(),
  towerWeightMt: z.number().min(0).optional().default(0),
  msRegion: z.string().nullable().optional(),
  orderedOrAwarded: z.string().nullable().optional(),
  wtgsMonthly: z.array(z.number()).length(12),
  mtMonthly: z.array(z.number()).length(12).optional(),
});

const importSnapshotSchema = z.object({
  planYear: z.number().int().min(2024).max(2035),
  msVersion: z.string().trim().min(1).max(40),
  sourceFile: z.string().trim().min(1).max(200),
  uploadedBy: z.string().trim().optional(),
  copyCrasFromSnapshotId: z.string().optional(),
  lines: z.array(importLineSchema).min(1),
});

export type ImportSteelVolumeSnapshotInput = z.infer<typeof importSnapshotSchema>;

export const importSteelVolumeSnapshot = createServerFn({ method: "POST" })
  .inputValidator((d: ImportSteelVolumeSnapshotInput) => importSnapshotSchema.parse(d))
  .handler(async ({ data }): Promise<{ snapshotId: string; importedLines: number; totalMt: number }> => {
    const cleanVersion = data.msVersion.replace(/\s+/g, "");
    const snapshotId = `${data.planYear}::${cleanVersion}`;

    // Load live MTF Drawings steel plate weights (plates only + 5% scrap, strictly excluding flanges)
    const mtfMap = await loadMtfPlateWeightsMap();

    // Previous snapshot baseline for real % Change tracking
    const existingSnaps = await db
      .select()
      .from(dbSteelVolumeSnapshots)
      .orderBy(desc(dbSteelVolumeSnapshots.createdAt));
    const prevSnap = existingSnaps.find((s) => s.id !== snapshotId && s.planYear === data.planYear) || null;

    let previousRegionTotals: Record<string, number> | null = null;
    if (prevSnap) {
      const prevLines = await db
        .select({
          steelRegion: dbSteelVolumeLines.steelRegion,
          mtMonthly: dbSteelVolumeLines.mtMonthly,
        })
        .from(dbSteelVolumeLines)
        .where(eq(dbSteelVolumeLines.snapshotId, prevSnap.id));
      const regMonthly = new Map<string, number[]>();
      for (const pl of prevLines) {
        const arr = regMonthly.get(pl.steelRegion) ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        for (let m = 0; m < 12; m++) arr[m] += Number(pl.mtMonthly?.[m]) || 0;
        regMonthly.set(pl.steelRegion, arr);
      }
      previousRegionTotals = {};
      for (const [reg, arr] of regMonthly.entries()) {
        previousRegionTotals[reg] = arr.reduce((s, v) => s + Math.round(v), 0);
      }
    }

    const preparedLines = data.lines
      .map((ln) => {
        const mtfHit = resolveMtfPlateWeight(ln.towerModel, mtfMap);
        const excelWeight = Number(ln.towerWeightMt) || 0;
        // Primary: MTF plate weight + 5% scrap (excluding flanges); fallback to MS Excel weight only if missing in MTF
        const weight = mtfHit ? mtfHit.weightWithScrapMt : excelWeight;
        const wtgsMonthly = ln.wtgsMonthly.map((v) => Number(v) || 0);
        const mtMonthly = mtfHit
          ? wtgsMonthly.map((w) => Number((w * mtfHit.weightWithScrapMt).toFixed(4)))
          : ln.mtMonthly && ln.mtMonthly.some((v) => v > 0)
            ? ln.mtMonthly.map((v) => Number(v) || 0)
            : wtgsMonthly.map((w) => Number((w * weight).toFixed(4)));
        const totalWtgs = Number(wtgsMonthly.reduce((s, v) => s + v, 0).toFixed(4));
        const totalMt = Number(mtMonthly.reduce((s, v) => s + v, 0).toFixed(4));

        const orderedRaw = (ln.orderedOrAwarded || "0").trim();
        const isAwarded = orderedRaw !== "" && orderedRaw !== "0" && orderedRaw !== "0.0";
        const steelRegion = classifySteelRegion({
          msRegion: ln.msRegion,
          factory: ln.factory,
          countryShort: ln.countryShort,
          projectName: ln.projectName,
        });

        return {
          id: `${snapshotId}::R${ln.rowIndex}`,
          snapshotId,
          rowIndex: ln.rowIndex,
          projectKey: ln.projectKey?.trim() || null,
          countryShort: ln.countryShort?.trim() || null,
          projectName: ln.projectName.trim(),
          wtgTotal: ln.wtgTotal ?? totalWtgs,
          platform: ln.platform?.trim() || null,
          towerModel: ln.towerModel?.trim() || null,
          orderIntakeDate: ln.orderIntakeDate?.trim() || null,
          item: ln.item?.trim() || "Steel Tower",
          milestone: ln.milestone?.trim() || "Exworks",
          factory: ln.factory?.trim() || null,
          towerWeightMt: weight,
          msRegion: ln.msRegion?.trim() || null,
          steelRegion,
          orderedOrAwarded: isAwarded ? orderedRaw : "0",
          isAwarded,
          wtgsMonthly,
          mtMonthly,
          totalWtgs,
          totalMt,
        };
      })
      .filter((ln) => ln.totalWtgs > 0 || ln.totalMt > 0);

    const regFy = new Map<string, number[]>();
    const regNa = new Map<string, number[]>();
    for (const ln of preparedLines) {
      const f = regFy.get(ln.steelRegion) ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      const n = regNa.get(ln.steelRegion) ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let m = 0; m < 12; m++) {
        f[m] += ln.mtMonthly[m];
        if (!ln.isAwarded) n[m] += ln.mtMonthly[m];
      }
      regFy.set(ln.steelRegion, f);
      regNa.set(ln.steelRegion, n);
    }

    const totalWtgs = Number(preparedLines.reduce((s, l) => s + l.totalWtgs, 0).toFixed(2));
    const totalMt = Array.from(regFy.values()).reduce(
      (s, arr) => s + arr.reduce((a, v) => a + Math.round(v), 0),
      0
    );
    const notAwardedMt = Array.from(regNa.values()).reduce(
      (s, arr) => s + arr.reduce((a, v) => a + Math.round(v), 0),
      0
    );
    const prevTotalMt = previousRegionTotals
      ? Object.values(previousRegionTotals).reduce((s, v) => s + v, 0)
      : null;

    await db
      .insert(dbSteelVolumeSnapshots)
      .values({
        id: snapshotId,
        planYear: data.planYear,
        msVersion: data.msVersion,
        previousMsVersion: prevSnap?.msVersion ?? null,
        sourceFile: data.sourceFile,
        totalWtgs,
        totalMt,
        notAwardedMt,
        previousTotalMt: prevTotalMt,
        previousRegionTotals,
        uploadedBy: data.uploadedBy || "VEGA Steel User",
      })
      .onConflictDoUpdate({
        target: dbSteelVolumeSnapshots.id,
        set: {
          msVersion: data.msVersion,
          sourceFile: data.sourceFile,
          totalWtgs,
          totalMt,
          notAwardedMt,
          previousMsVersion: prevSnap?.msVersion ?? null,
          previousTotalMt: prevTotalMt,
          previousRegionTotals,
          uploadedBy: data.uploadedBy || "VEGA Steel User",
          createdAt: new Date().toISOString(),
        },
      });

    await db.delete(dbSteelVolumeLines).where(eq(dbSteelVolumeLines.snapshotId, snapshotId));
    if (preparedLines.length > 0) {
      await db.insert(dbSteelVolumeLines).values(preparedLines);
    }

    // Copy CRA rows from previous snapshot if requested and this snapshot has no CRAs yet
    const sourceCraSnapId = data.copyCrasFromSnapshotId || prevSnap?.id;
    if (sourceCraSnapId && sourceCraSnapId !== snapshotId) {
      const existingCras = await db
        .select({ id: dbSteelVolumeCras.id })
        .from(dbSteelVolumeCras)
        .where(eq(dbSteelVolumeCras.snapshotId, snapshotId));
      if (existingCras.length === 0) {
        const prevCras = await db
          .select()
          .from(dbSteelVolumeCras)
          .where(eq(dbSteelVolumeCras.snapshotId, sourceCraSnapId))
          .orderBy(asc(dbSteelVolumeCras.sortOrder));
        if (prevCras.length > 0) {
          await db.insert(dbSteelVolumeCras).values(
            prevCras.map((c, idx) => ({
              ...c,
              id: `${snapshotId}::CRA${String(idx + 1).padStart(2, "0")}`,
              snapshotId,
            }))
          );
        }
      }
    }

    return {
      snapshotId,
      importedLines: preparedLines.length,
      totalMt,
    };
  });
