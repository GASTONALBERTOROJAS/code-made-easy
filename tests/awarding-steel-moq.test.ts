import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSteelMoqBundles,
  resolveSteelContractRouteMoq,
  type AwardingProjectSteelMoqEntry,
  type SteelContractRouteLike,
} from "../src/lib/awarding-steel-moq";

describe("awarding-steel-moq bundling by Steel Mill + Contract + Destination Region", () => {
  it("resolves exact route MOQ per Steel Contract + Tower Manufacturer and separates regions", () => {
    const routes: SteelContractRouteLike[] = [
      { contractId: "ctr-nanjing-26", manufacturerName: "EIFFAGE-ES", region: "Europe", moq: 5000 },
      { contractId: "ctr-nanjing-26", manufacturerName: "Gesbey-TR", region: "Turkey", moq: 3000 },
      { contractId: "ctr-ilsenburger", manufacturerName: "KGW-DE", region: "Europe", moq: null },
    ];

    const eiffage = resolveSteelContractRouteMoq({
      routes,
      contractId: "ctr-nanjing-26",
      towerManufacturer: "EIFFAGE",
      fallbackRegionOrCountry: "Spain",
    });
    assert.equal(eiffage.moqTonnes, 5000);
    assert.equal(eiffage.destinationRegion, "Europe");

    const gesbey = resolveSteelContractRouteMoq({
      routes,
      contractId: "ctr-nanjing-26",
      towerManufacturer: "Gesbey",
      fallbackRegionOrCountry: "Turkey",
    });
    assert.equal(gesbey.moqTonnes, 3000);
    assert.equal(gesbey.destinationRegion, "Turkey");

    const noMoq = resolveSteelContractRouteMoq({
      routes,
      contractId: "ctr-ilsenburger",
      towerManufacturer: "KGW",
      fallbackRegionOrCountry: "Germany",
    });
    assert.equal(noMoq.moqTonnes, null);
    assert.equal(noMoq.destinationRegion, "Europe");
  });

  it("combines Gross Steel across projects in same Steel Mill + Contract + Region and avoids double-counting competing RFQs", () => {
    const entries: AwardingProjectSteelMoqEntry[] = [
      // Cluster Terrer has two competing RFQs (EIFFAGE & WINDAR) on the same Nanjing Europe contract -> must NOT double-count!
      {
        entryId: "e-1",
        projectKey: "PRJ-TERRER",
        projectName: "Cluster Terrer",
        awardingStatus: "ready_for_sb",
        steelMill: "Nanjing Iron & Steel",
        steelContractId: "ctr-nanjing-26",
        steelContractName: "Nanjing-2026-01",
        destinationRegion: "Europe",
        towerManufacturer: "EIFFAGE",
        towerModel: "TS112-01",
        wtgCount: 5,
        netSteelTonnes: 1696,
        grossSteelTonnes: 1747,
        moqTonnes: 5000,
        source: "rfq",
        rfqId: "RFQ-2026-006",
      },
      {
        entryId: "e-2",
        projectKey: "PRJ-TERRER",
        projectName: "Cluster Terrer",
        awardingStatus: "ready_for_sb",
        steelMill: "Nanjing Iron & Steel",
        steelContractId: "ctr-nanjing-26",
        steelContractName: "Nanjing-2026-01",
        destinationRegion: "Europe",
        towerManufacturer: "WINDAR AVILES",
        towerModel: "TS112-01",
        wtgCount: 5,
        netSteelTonnes: 1696,
        grossSteelTonnes: 1747,
        moqTonnes: 5000,
        source: "rfq",
        rfqId: "RFQ-2026-007",
      },
      // Second project on same Nanjing Europe contract -> combined = 1747 + 3400 = 5147t >= 5000t (MOQ Reached!)
      {
        entryId: "e-3",
        projectKey: "PRJ-IBERIA",
        projectName: "Iberia Wind",
        awardingStatus: "pending",
        steelMill: "Nanjing Iron & Steel",
        steelContractId: "ctr-nanjing-26",
        steelContractName: "Nanjing-2026-01",
        destinationRegion: "Europe",
        towerManufacturer: "EIFFAGE",
        towerModel: "TS125-04",
        wtgCount: 9,
        netSteelTonnes: 3300,
        grossSteelTonnes: 3400,
        moqTonnes: 5000,
        source: "rfq",
        rfqId: "RFQ-2026-020",
      },
      // Separate Turkey region bundle on same contract -> 1800t < 3000t (Shortfall -1200t)
      {
        entryId: "e-4",
        projectKey: "PRJ-ANATOLIA",
        projectName: "Anatolia Park",
        awardingStatus: "pending",
        steelMill: "Nanjing Iron & Steel",
        steelContractId: "ctr-nanjing-26",
        steelContractName: "Nanjing-2026-01",
        destinationRegion: "Turkey",
        towerManufacturer: "Gesbey",
        towerModel: "TS112-01",
        wtgCount: 5,
        netSteelTonnes: 1748,
        grossSteelTonnes: 1800,
        moqTonnes: 3000,
        source: "rfq",
        rfqId: "RFQ-2026-021",
      },
      // Rejected project excluded by default
      {
        entryId: "e-5",
        projectKey: "PRJ-REJ",
        projectName: "Cancelled Park",
        awardingStatus: "rejected",
        steelMill: "Nanjing Iron & Steel",
        steelContractId: "ctr-nanjing-26",
        steelContractName: "Nanjing-2026-01",
        destinationRegion: "Turkey",
        towerManufacturer: "Gesbey",
        towerModel: "TS112-01",
        wtgCount: 10,
        netSteelTonnes: 3000,
        grossSteelTonnes: 3090,
        moqTonnes: 3000,
        source: "rfq",
      },
    ];

    const { bundles, summary } = buildSteelMoqBundles(entries);
    assert.equal(bundles.length, 2);
    assert.equal(summary.shortfallCount, 1);
    assert.equal(summary.reachedCount, 1);

    // Shortfall sorts first
    const turkeyBundle = bundles[0];
    assert.equal(turkeyBundle.destinationRegion, "Turkey");
    assert.equal(turkeyBundle.status, "shortfall");
    assert.equal(turkeyBundle.combinedGrossTonnes, 1800);
    assert.equal(turkeyBundle.deltaTonnes, -1200);
    assert.equal(turkeyBundle.totalProjectCount, 1);

    const europeBundle = bundles[1];
    assert.equal(europeBundle.destinationRegion, "Europe");
    assert.equal(europeBundle.status, "reached");
    assert.equal(europeBundle.totalProjectCount, 2); // Cluster Terrer counted ONCE + Iberia Wind
    assert.equal(europeBundle.combinedGrossTonnes, 5147);
    assert.equal(europeBundle.deltaTonnes, 147);

    // Excluding Iberia Wind via checkbox flips Europe bundle to shortfall (-3253t)
    const { bundles: simulated } = buildSteelMoqBundles(entries, new Set(["e-3"]));
    const simEurope = simulated.find((b) => b.destinationRegion === "Europe");
    assert.equal(simEurope?.status, "shortfall");
    assert.equal(simEurope?.combinedGrossTonnes, 1747);
    assert.equal(simEurope?.deltaTonnes, -3253);
  });
});
