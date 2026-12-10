import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMultiCountryTemplateSheetData,
  matchExcelTowerToMasterSchedule,
  normalizeIncotermCode,
  parseLeadTimeRange,
  parseMultiCountryPricelistRows,
  resolveCountryPriceEntry,
  resolveMasterScheduleBatchMatches,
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

  // Revision/variant mismatches must fail closed in single-row exact matcher
  assert.deepEqual(matchExcelTowerToMasterSchedule("TS100", msPairs), []);
  assert.deepEqual(matchExcelTowerToMasterSchedule("TS112-01 AT", msPairs), []);
  assert.deepEqual(matchExcelTowerToMasterSchedule("TCS162B", msPairs), []);
});

test("resolveMasterScheduleBatchMatches resolves similar revisions while keeping exact matches locked and absent families excluded", () => {
  const msPairs: MasterScheduleTowerEntry[] = [
    { shortTower: "TS100-00", fullTower: "Tower N149/5.X IECS TS100-00 TiN 50HZ NCV" },
    { shortTower: "TS142-02", fullTower: "Tower N175/6.X IECS TS142-02 TiN 50HZ NCV" },
    { shortTower: "TS142-03", fullTower: "Tower N175/6.X IECS TS142-03 TiN 50HZ NCV" },
    { shortTower: "TS162-01", fullTower: "Tower N175/6.X IECS TS162-01 TiN 50HZ CCV" },
    { shortTower: "TCS162-00", fullTower: "Tower N175/6.X IECS TCS162-00 TiN 50HZ NCV" },
    { shortTower: "TCS179N-03", fullTower: "Tower N175/6.X IECS TCS179N-03 TiN 50HZ NCV" },
    { shortTower: "R70", fullTower: "Tower N80/2500 IECIA R70 50HZ NCV" },
  ];

  const excelItems = [
    { towerModel: "TS100", sapCode: "8039963-00" },
    { towerModel: "TS142-00", sapCode: "9035775-00" },
    { towerModel: "TS142-02", sapCode: "9085712-00" },
    { towerModel: "TS162-00", sapCode: "9038692-00" },
    { towerModel: "TCS162B", sapCode: "9114366-00" },
    { towerModel: "TCS179N-00", sapCode: "9020184-00" },
    { towerModel: "TS78", sapCode: "8039962-00" },
  ];

  const res = resolveMasterScheduleBatchMatches(excelItems, msPairs);

  const byFullTower = new Map(res.matched.map((m) => [m.msEntry.fullTower, m]));
  assert.equal(byFullTower.get("Tower N149/5.X IECS TS100-00 TiN 50HZ NCV")?.item.towerModel, "TS100");
  assert.equal(byFullTower.get("Tower N175/6.X IECS TS142-02 TiN 50HZ NCV")?.matchType, "exact");
  assert.equal(byFullTower.get("Tower N175/6.X IECS TS142-03 TiN 50HZ NCV")?.item.towerModel, "TS142-02");
  assert.equal(byFullTower.get("Tower N175/6.X IECS TS162-01 TiN 50HZ CCV")?.item.towerModel, "TS162-00");
  assert.equal(byFullTower.get("Tower N175/6.X IECS TCS162-00 TiN 50HZ NCV")?.item.towerModel, "TCS162B");
  assert.equal(byFullTower.get("Tower N175/6.X IECS TCS179N-03 TiN 50HZ NCV")?.item.towerModel, "TCS179N-00");

  // Absent Excel family stays excluded; absent MS family stays uncovered
  assert.deepEqual(res.unmatchedExcelItems.map((i) => i.towerModel), ["TS78"]);
  assert.deepEqual(res.uncoveredMsTowers.map((m) => m.shortTower), ["R70"]);
});

test("multi-country Excel template builds clean editable layout and round-trips losslessly through parser", () => {
  const countries = [
    { country: "Germany", incoterm: "DAP" },
    { country: "Poland", incoterm: "EXW" },
    { country: "Spain", incoterm: "CPT" },
    { country: "Indonesia", incoterm: "TBD" },
    { country: "USA", incoterm: "DAP" },
  ];

  const built = buildMultiCountryTemplateSheetData({
    category: "Network Cable",
    supplierName: "U.I. Lapp GmbH",
    countries,
    generatedDate: "2026-12-10",
    rows: [
      {
        fullTowerName: "Tower N117/3000 IECS TS76 TiT 50HZ NCV",
        sapCode: "8021615-00",
        norm: "IEC",
        productionTimeMinWeeks: 8,
        productionTimeMaxWeeks: 10,
        countryPrices: {
          Germany: { price: 260.2, incoterm: "DAP" },
          Poland: { price: 260.2, incoterm: "EXW" },
          Spain: { price: 270.61, incoterm: "CPT" },
          Indonesia: { price: 286.22, incoterm: "TBD" },
          USA: { price: 330.45, incoterm: "DAP" },
        },
      },
      {
        fullTowerName: "Tower N163/5.X IECS TS111-01 TiN 60HZ CCV",
        sapCode: "9053382-00",
        norm: "UL",
        productionTimeMinWeeks: 16,
        productionTimeMaxWeeks: 20,
        countryPrices: {
          Germany: { price: 612.4, incoterm: "DAP" },
          Poland: { price: 612.4, incoterm: "EXW" },
          Spain: { price: 636.9, incoterm: "CPT" },
          USA: { price: 777.75, incoterm: "DAP" },
        },
      },
    ],
  });

  // Round-trip directly back into the multi-country Excel parser
  const parsed = parseMultiCountryPricelistRows(built.priceListRows);
  assert.equal(parsed.isMultiCountryFormat, true);
  assert.equal(parsed.countries.length, 5);
  assert.equal(parsed.items.length, 2);

  const iec = parsed.items[0];
  assert.equal(iec.fullTowerName, "Tower N117/3000 IECS TS76 TiT 50HZ NCV");
  assert.equal(iec.sapCode, "8021615-00");
  assert.equal(iec.norm, "IEC");
  assert.equal(iec.productionTimeMinWeeks, 8);
  assert.equal(iec.productionTimeMaxWeeks, 10);
  assert.deepEqual(iec.countryPrices["Spain"], { price: 270.61, incoterm: "CPT" });
  assert.deepEqual(iec.countryPrices["Indonesia"], { price: 286.22, incoterm: "TBD" });

  const ul = parsed.items[1];
  assert.equal(ul.fullTowerName, "Tower N163/5.X IECS TS111-01 TiN 60HZ CCV");
  assert.equal(ul.norm, "UL");
  assert.equal(ul.productionTimeMinWeeks, 16);
  assert.equal(ul.productionTimeMaxWeeks, 20);
  assert.deepEqual(ul.countryPrices["USA"], { price: 777.75, incoterm: "DAP" });

  assert.deepEqual(parseLeadTimeRange("8-10"), { min: 8, max: 10 });
  assert.deepEqual(parseLeadTimeRange("16–20 wks"), { min: 16, max: 20 });
  assert.deepEqual(parseLeadTimeRange(12), { min: 12, max: 12 });
});
