export type CraRegionCode = "CN" | "KR(TUR)" | "KR(EU)" | "EU" | "US" | "TUR_YEKA";

export interface SteelContractForCraSync {
  id: string;
  contractName: string;
  supplierName: string;
  supplierCountry: string | null;
  year: string | number | null;
  targetVolumeT: number | string | null;
  consumedVolumeT: number | string | null;
  validUntil: string | Date | null;
  status: string | null;
}

export interface ExistingCraSnapshotValues {
  id: string;
  craRegion: string;
  consumedBeforeMt: number | null;
  consumedCurrentMonthMt: number | null;
  spotAllocationMt: number | null;
  lastShipmentDate: string | null;
  projectExwCoveredDate: string | null;
  notes: string | null;
}

export interface AutoTrackedContractVolumes {
  contractMt: number;
  spotMt: number;
  projectCount: number;
}

export interface SyncedCraRowValues {
  craRegion: CraRegionCode;
  contractName: string;
  linkedSteelContractId: string;
  volumeForYearMt: number;
  spotAllocationMt: number;
  consumedBeforeMt: number;
  consumedCurrentMonthMt: number;
  totalConsumedMt: number;
  remainingMt: number;
  lastShipmentDate: string | null;
  projectExwCoveredDate: string | null;
  notes: string | null;
}

const VALID_CRA_REGIONS = new Set<CraRegionCode>([
  "CN",
  "KR(TUR)",
  "KR(EU)",
  "EU",
  "US",
  "TUR_YEKA",
]);

export function inferCraRegionFromSteelContract(
  contract: Pick<SteelContractForCraSync, "supplierCountry" | "contractName" | "supplierName">,
): CraRegionCode {
  const country = (contract.supplierCountry || "").trim().toLowerCase();
  const name = (contract.contractName || "").trim().toLowerCase();

  if (country === "cn" || country.includes("china")) {
    return "CN";
  }

  if (country === "kr" || country.includes("korea")) {
    if (name.includes("tur") || name.endsWith("-02") || name.endsWith("_2")) {
      return "KR(TUR)";
    }
    return "KR(EU)";
  }

  if (country === "us" || country === "usa" || country.includes("united states")) {
    return "US";
  }

  if (country === "tr" || country.includes("turkey") || country.includes("türkiye")) {
    return "TUR_YEKA";
  }

  return "EU";
}

function formatValidUntilDate(val: string | Date | null): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function buildSyncedCraRowFromContract(
  contract: SteelContractForCraSync,
  existing: ExistingCraSnapshotValues | null,
  autoTracked: AutoTrackedContractVolumes | null,
): SyncedCraRowValues {
  const volumeForYearMt = Number(Number(contract.targetVolumeT || 0).toFixed(2));
  const consumedBeforeMt = existing
    ? Number((Number(existing.consumedBeforeMt) || 0).toFixed(2))
    : Number((Number(contract.consumedVolumeT) || 0).toFixed(2));
  const consumedCurrentMonthMt =
    autoTracked && autoTracked.projectCount > 0
      ? Number(autoTracked.contractMt.toFixed(2))
      : existing
        ? Number((Number(existing.consumedCurrentMonthMt) || 0).toFixed(2))
        : 0;
  const totalConsumedMt = Number((consumedBeforeMt + consumedCurrentMonthMt).toFixed(2));
  const remainingMt = Number(Math.max(0, volumeForYearMt - totalConsumedMt).toFixed(2));
  const spotAllocationMt =
    autoTracked && autoTracked.spotMt > 0
      ? Number(autoTracked.spotMt.toFixed(2))
      : existing
        ? Number((Number(existing.spotAllocationMt) || 0).toFixed(2))
        : 0;

  const existingRegion = existing?.craRegion as CraRegionCode | undefined;
  const craRegion: CraRegionCode =
    existingRegion && VALID_CRA_REGIONS.has(existingRegion)
      ? existingRegion
      : inferCraRegionFromSteelContract(contract);

  const validUntilStr = formatValidUntilDate(contract.validUntil);
  const yearLabel = contract.year ? `${contract.year}` : "N/A";
  const statusLabel = contract.status || "active";

  return {
    craRegion,
    contractName: contract.contractName || `${contract.supplierName} (${yearLabel})`,
    linkedSteelContractId: contract.id,
    volumeForYearMt,
    spotAllocationMt,
    consumedBeforeMt,
    consumedCurrentMonthMt,
    totalConsumedMt,
    remainingMt,
    lastShipmentDate: existing?.lastShipmentDate ?? validUntilStr,
    projectExwCoveredDate: existing?.projectExwCoveredDate ?? null,
    notes:
      existing?.notes ||
      `Synced from Steel Contracts (${contract.supplierName} · ${yearLabel} · ${statusLabel})`,
  };
}
