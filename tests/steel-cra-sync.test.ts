import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSyncedCraRowFromContract,
  inferCraRegionFromSteelContract,
} from "../src/lib/steel-cra-sync";

test("infers CRA region accurately from steel contract country and naming", () => {
  assert.equal(
    inferCraRegionFromSteelContract({
      supplierCountry: "China",
      contractName: "CITICPACIFICSPECIALSTEEL-2027-01",
      supplierName: "CITIC PACIFIC SPECIAL STEEL",
    }),
    "CN",
  );
  assert.equal(
    inferCraRegionFromSteelContract({
      supplierCountry: "KR",
      contractName: "POSCOINTERNATIONALCORPORATION-2027-01",
      supplierName: "POSCO INTERNATIONAL CORPORATION",
    }),
    "KR(EU)",
  );
  assert.equal(
    inferCraRegionFromSteelContract({
      supplierCountry: "KR",
      contractName: "POSCOINTERNATIONALCORPORATION-2027-02",
      supplierName: "POSCO INTERNATIONAL CORPORATION",
    }),
    "KR(TUR)",
  );
  assert.equal(
    inferCraRegionFromSteelContract({
      supplierCountry: "Germany",
      contractName: "Ilsenburger-2026-02",
      supplierName: "Ilsenburger",
    }),
    "EU",
  );
  assert.equal(
    inferCraRegionFromSteelContract({
      supplierCountry: "USA",
      contractName: "Nucor-2027-01",
      supplierName: "Nucor",
    }),
    "US",
  );
});

test("computes total, consumed, remaining, and separate SPOT volumes cleanly", () => {
  const row = buildSyncedCraRowFromContract(
    {
      id: "ctr-1",
      contractName: "ShandongRuicheng-2027-01",
      supplierName: "Shandong Ruicheng",
      supplierCountry: "China",
      year: "2027",
      targetVolumeT: "16000",
      consumedVolumeT: "0",
      validUntil: "2027-12-30T23:00:00.000Z",
      status: "active",
    },
    {
      id: "2027::MS11::CTR-ctr-1",
      craRegion: "CN",
      consumedBeforeMt: 2500,
      consumedCurrentMonthMt: 0,
      spotAllocationMt: 4000,
      lastShipmentDate: null,
      projectExwCoveredDate: null,
      notes: null,
    },
    {
      contractMt: 3500,
      spotMt: 0,
      projectCount: 2,
    },
  );

  assert.equal(row.volumeForYearMt, 16000);
  assert.equal(row.consumedBeforeMt, 2500);
  assert.equal(row.consumedCurrentMonthMt, 3500);
  assert.equal(row.totalConsumedMt, 6000);
  assert.equal(row.remainingMt, 10000);
  // SPOT volume stays tracked separately and never reduces CRA remaining
  assert.equal(row.spotAllocationMt, 4000);
});
