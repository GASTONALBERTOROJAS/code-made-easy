import test from "node:test";
import assert from "node:assert/strict";
import {
  matchExcelTowerToMasterSchedule,
  normalizeIncotermCode,
  parseMultiCountryPricelistRows,
  resolveCountryPriceEntry,
  type MasterScheduleTowerEntry,
} from "../src/lib/internals-country-matrix";

test("normalizeIncotermCode maps raw supplier strings to standard ICC codes", () => {
  assert.equal(normalizeIncotermCode("DAP Germany"), "DAP");
  assert.equal(normalizeIncotermCode("DAP Sintra"), "DAP");
  assert.equal(normalizeIncotermCode("DAP Indiana"), "DAP");
  assert.equal(normalizeIncotermCode("EXW Lapp Poland"), "EXW");
  assert.equal(normalizeIncotermCode("EXW LAPP Miltronic AB"), "EXW");
  assert.equal(normalizeIncotermCode("EXW Lapp Shanghai"), "EXW");
  assert.equal(normalizeIncotermCode("EXW"), "EXW");
  assert.equal(normalizeIncotermCode("CPT 3K€"), "CPT");
  assert.equal(normalizeIncotermCode("CPT"), "CPT");
  assert.equal(normalizeIncotermCode("FCA"), "FCA");
  assert.equal(normalizeIncotermCode("n.n."), "TBD");
  assert.equal(normalizeIncotermCode(""), "TBD");
  assert.equal(normalizeIncotermCode(null), "TBD");
});

test("multi-country parser extracts Tower, SAP-No., countries + normalized Incoterms and skips obsolete='x'", () => {
  const sampleSheet: unknown[][] = [
    [],
    ["Category", "Sub-Category", "Tower", "Length", "SAP-No.", "obsolete", "Germany", "Poland", "Spain", "Indonesia", "Mexiko"],
    [null, null, null, null, null, null, "DAP Germany", "EXW Lapp Poland", "CPT 3K€", "n.n.", "EXW"],
    ["Cable", "FOC", "TS78", 83, "8039962-00", null, 263.9, 263.9, 274.456, 310.12, 350.987],
    ["Cable", "FOC", "R75", 92, "8002836-00", "x", 280.5, 280.5, 291.72, 320.0, 373.065],
    ["Cable", "FOC", "TCS179N-00", 198, "9020184-00", "", 475.85, 475.85, 494.884, 510.0, 632.8805],
  ];

  const parsed = parseMultiCountryPricelistRows(sampleSheet);
  assert.equal(parsed.isMultiCountryFormat, true);
  assert.equal(parsed.skippedObsoleteCount, 1);
  assert.equal(parsed.items.length, 2);

  const first = parsed.items[0];
  assert.equal(first.towerModel, "TS78");
  assert.equal(first.sapCode, "8039962-00");
  assert.deepEqual(first.countryPrices["Germany"], { price: 263.9, incoterm: "DAP" });
  assert.deepEqual(first.countryPrices["Poland"], { price: 263.9, incoterm: "EXW" });
  assert.deepEqual(first.countryPrices["Spain"], { price: 274.46, incoterm: "CPT" });
  assert.deepEqual(first.countryPrices["Indonesia"], { price: 310.12, incoterm: "TBD" });
  assert.deepEqual(first.countryPrices["Mexico"], { price: 350.99, incoterm: "EXW" });
});

test("resolveCountryPriceEntry resolves ISO codes and country names with normalized Incoterms", () => {
  const map = {
    Germany: { price: 470.7, incoterm: "DAP Germany" },
    Poland: { price: 470.7, incoterm: "EXW Lapp Poland" },
    Spain: { price: 489.53, incoterm: "CPT 3K€" },
    USA: { price: 597.79, incoterm: "DAP Indiana" },
  };

  assert.deepEqual(resolveCountryPriceEntry(map, "DE"), {
    country: "Germany",
    price: 470.7,
    incoterm: "DAP",
  });
  assert.deepEqual(resolveCountryPriceEntry(map, "Spain"), {
    country: "Spain",
    price: 489.53,
    incoterm: "CPT",
  });
  assert.deepEqual(resolveCountryPriceEntry(map, "PL"), {
    country: "Poland",
    price: 470.7,
    incoterm: "EXW",
  });
  assert.equal(resolveCountryPriceEntry(map, "Brazil"), null);
});

test("matchExcelTowerToMasterSchedule enforces exact MS matching, 50Hz/60Hz splits, and fail-closed exclusions", () => {
  const msPairs: MasterScheduleTowerEntry[] = [
    { shortTower: "TS100-00", fullTower: "Tower N149/5.X IECS TS100-00 TiN 50HZ NCV" },
    { shortTower: "TS105-04", fullTower: "Tower N155/5.X IECS TS105-04 TiN 50HZ NCV" },
    { shortTower: "TS105-04", fullTower: "Tower N155/5.X IECS TS105-04 TiN 60HZ NCV" },
    { shortTower: "TS112-01", fullTower: "Tower N175/6.X IECS TS112-01 TiN 50HZ CCV" },
    { shortTower: "TS125-04", fullTower: "Tower N149/5.X IECS TS125-04 TiN 50HZ NCV" },
    { shortTower: "TCS162-00", fullTower: "Tower N175/6.X IECS TCS162-00 TiN 50HZ NCV" },
    { shortTower: "TCS164-00 (N20)", fullTower: "Tower N133/4800 DIBTS TCS164-00 (N20) TiN 50HZ NCV" },
  ];

  const allExcel = new Set(["ts105-04", "ts105-04 us/csa", "ts125-04", "ts125-04 us/csa"]);

  // 50Hz / 60Hz split when US/CSA sibling exists
  const ts105Iec = matchExcelTowerToMasterSchedule("TS105-04", msPairs, allExcel);
  assert.deepEqual(ts105Iec.map((m) => m.fullTower), ["Tower N155/5.X IECS TS105-04 TiN 50HZ NCV"]);

  const ts105Us = matchExcelTowerToMasterSchedule("TS105-04 US/CSA", msPairs, allExcel);
  assert.deepEqual(ts105Us.map((m) => m.fullTower), ["Tower N155/5.X IECS TS105-04 TiN 60HZ NCV"]);

  // US/CSA without a 60HZ MS entry must fail closed
  assert.deepEqual(matchExcelTowerToMasterSchedule("TS125-04 US/CSA", msPairs, allExcel), []);

  // Canonical TCS164B-00 (N20) -> TCS164-00 (N20)
  const tcs164 = matchExcelTowerToMasterSchedule("TCS164B-00 (N20)", msPairs);
  assert.deepEqual(tcs164.map((m) => m.fullTower), ["Tower N133/4800 DIBTS TCS164-00 (N20) TiN 50HZ NCV"]);

  // Revision/variant mismatches must fail closed (never match a different revision)
  assert.deepEqual(matchExcelTowerToMasterSchedule("TS100", msPairs), []);
  assert.deepEqual(matchExcelTowerToMasterSchedule("TS112-01 AT", msPairs), []);
  assert.deepEqual(matchExcelTowerToMasterSchedule("TCS162B", msPairs), []);
});
