import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { dbSteelContracts, dbSteelVolumeCras } from "@/db/migrations/schema";
import {
  buildSyncedCraRowFromContract,
  type ExistingCraSnapshotValues,
} from "@/lib/steel-cra-sync";
import {
  loadContractAutoTrackedMap,
  loadMtfPlateWeightsMap,
} from "@/server/steel-mtf-weights";

export interface SyncCraLedgerFromContractsResult {
  syncedCount: number;
  removedLegacyCount: number;
  totalContracts: number;
}

export async function syncCraLedgerWithSteelContracts(
  snapshotId: string,
): Promise<SyncCraLedgerFromContractsResult> {
  const [rawContracts, existingCras, mtfMap] = await Promise.all([
    db
      .select({
        id: dbSteelContracts.id,
        contractName: dbSteelContracts.contractName,
        supplierName: dbSteelContracts.supplierName,
        supplierCountry: dbSteelContracts.supplierCountry,
        year: dbSteelContracts.year,
        targetVolumeT: dbSteelContracts.targetVolumeT,
        consumedVolumeT: dbSteelContracts.consumedVolumeT,
        validUntil: dbSteelContracts.validUntil,
        status: dbSteelContracts.status,
      })
      .from(dbSteelContracts)
      .orderBy(asc(dbSteelContracts.year), asc(dbSteelContracts.contractName)),
    db
      .select()
      .from(dbSteelVolumeCras)
      .where(eq(dbSteelVolumeCras.snapshotId, snapshotId)),
    loadMtfPlateWeightsMap(),
  ]);

  const activeContracts = rawContracts.filter((c) => {
    const s = (c.status || "").toLowerCase();
    return s !== "eliminado" && s !== "deleted";
  });

  const autoTrackedMap = await loadContractAutoTrackedMap(mtfMap);

  const existingByLinkedId = new Map<string, ExistingCraSnapshotValues>();
  for (const row of existingCras) {
    if (row.linkedSteelContractId) {
      existingByLinkedId.set(row.linkedSteelContractId, {
        id: row.id,
        craRegion: row.craRegion,
        consumedBeforeMt: row.consumedBeforeMt,
        consumedCurrentMonthMt: row.consumedCurrentMonthMt,
        spotAllocationMt: row.spotAllocationMt,
        lastShipmentDate: row.lastShipmentDate,
        projectExwCoveredDate: row.projectExwCoveredDate,
        notes: row.notes,
      });
    }
  }

  const validContractIds = new Set(activeContracts.map((c) => c.id));
  let removedLegacyCount = 0;

  for (const row of existingCras) {
    if (!row.linkedSteelContractId || !validContractIds.has(row.linkedSteelContractId)) {
      await db.delete(dbSteelVolumeCras).where(eq(dbSteelVolumeCras.id, row.id));
      removedLegacyCount += 1;
    }
  }

  let sortOrder = 1;
  let syncedCount = 0;

  for (const contract of activeContracts) {
    const existing = existingByLinkedId.get(contract.id) ?? null;
    const autoTracked = autoTrackedMap.get(contract.id) ?? null;
    const values = buildSyncedCraRowFromContract(
      {
        id: contract.id,
        contractName: contract.contractName || contract.id,
        supplierName: contract.supplierName || "Unknown",
        supplierCountry: contract.supplierCountry ?? null,
        year: contract.year ?? null,
        targetVolumeT: contract.targetVolumeT,
        consumedVolumeT: contract.consumedVolumeT,
        validUntil: contract.validUntil ?? null,
        status: contract.status ?? "active",
      },
      existing,
      autoTracked,
    );

    if (existing) {
      await db
        .update(dbSteelVolumeCras)
        .set({
          sortOrder,
          craRegion: values.craRegion,
          contractName: values.contractName,
          linkedSteelContractId: values.linkedSteelContractId,
          volumeForYearMt: values.volumeForYearMt,
          spotAllocationMt: values.spotAllocationMt,
          consumedBeforeMt: values.consumedBeforeMt,
          consumedCurrentMonthMt: values.consumedCurrentMonthMt,
          totalConsumedMt: values.totalConsumedMt,
          remainingMt: values.remainingMt,
          lastShipmentDate: values.lastShipmentDate,
          projectExwCoveredDate: values.projectExwCoveredDate,
          notes: values.notes,
        })
        .where(eq(dbSteelVolumeCras.id, existing.id));
    } else {
      const craId = `${snapshotId}::CTR-${contract.id.slice(0, 8)}`;
      await db.insert(dbSteelVolumeCras).values({
        id: craId,
        snapshotId,
        sortOrder,
        craRegion: values.craRegion,
        contractName: values.contractName,
        linkedSteelContractId: values.linkedSteelContractId,
        volumeForYearMt: values.volumeForYearMt,
        spotAllocationMt: values.spotAllocationMt,
        consumedBeforeMt: values.consumedBeforeMt,
        consumedCurrentMonthMt: values.consumedCurrentMonthMt,
        totalConsumedMt: values.totalConsumedMt,
        remainingMt: values.remainingMt,
        lastShipmentDate: values.lastShipmentDate,
        projectExwCoveredDate: values.projectExwCoveredDate,
        notes: values.notes,
      });
    }

    sortOrder += 1;
    syncedCount += 1;
  }

  return {
    syncedCount,
    removedLegacyCount,
    totalContracts: activeContracts.length,
  };
}
