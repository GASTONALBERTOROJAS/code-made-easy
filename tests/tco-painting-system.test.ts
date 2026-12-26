import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computePaintingSystemPricing,
  normalizeTcoPaintingSystem,
  type CanonicalPaintingSystemLabel,
} from "../src/lib/tco-painting-system";

describe("TCO Painting / Corrosion Protection System Normalization", () => {
  it("normalizes all standard C3/C4 and advanced C4/C5 variants into canonical labels", () => {
    const std1 = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Test.docx",
      towerBasicsCorrosion: "C3 / C4 (h) - standard",
    });
    assert.equal(std1.code, "C3_C4_H_STANDARD");
    assert.equal(std1.label, "C3 / C4 (H) - Standard");
    assert.equal(std1.rfqCode, "C4");

    const std2 = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Test.docx",
      towerBasicsCorrosion: "C3 (h)/C4 (h) - standard",
    });
    assert.equal(std2.code, "C3_C4_H_STANDARD");
    assert.equal(std2.label, "C3 / C4 (H) - Standard");

    for (const rawAdv of [
      "C4/C5-m (h) - advanced corrosion protection",
      "C4 (h)/C5 (h) - advanced corrosion protection",
      "C4/C5 (h) - advanced corrosion protection",
    ]) {
      const adv = normalizeTcoPaintingSystem({
        tcoFile: "TCO_Test.docx",
        towerBasicsCorrosion: rawAdv,
      });
      assert.equal(adv.code, "C4_C5_H_ADVANCED");
      assert.equal(adv.label, "C4 / C5 (H) - Advanced Corrosion Protection");
      assert.equal(adv.rfqCode, "C5M");
    }
  });

  it("captures Very High (VH) durability ECR requirements and Other comments without losing data", () => {
    const enoch = normalizeTcoPaintingSystem({
      tcoFile: "TCO_D3k_EN8.00_Enoch Hill_N117.docx",
      towerBasicsCorrosion:
        "Comments:  Corrosion protection C3/C4 (VH)  durability  required as per ECR.",
    });
    assert.equal(enoch.code, "C3_C4_VH_SPECIAL");
    assert.equal(enoch.label, "C3 / C4 (VH) - Special (ECR)");
    assert.equal(enoch.rfqCode, "C4");
    assert.ok(enoch.comment?.includes("C3/C4 (VH)"));

    const golticlay = normalizeTcoPaintingSystem({
      tcoFile: "TCO_D4k_EN8.13_Golticlay_R00.docx",
      towerBasicsCorrosion: "other, please comment",
      towerBasicsComments:
        "BS EN 81-44 compliance of lift required Corrosion protection C4/C5 very high is required – please see ECR",
    });
    assert.equal(golticlay.code, "C4_C5_VH_SPECIAL");
    assert.equal(golticlay.label, "C4 / C5 (VH) - Special (ECR)");
    assert.equal(golticlay.rfqCode, "C5M");
    assert.ok(golticlay.comment?.includes("C4/C5 very high"));

    const montes = normalizeTcoPaintingSystem({
      tcoFile: "TCO_D4k_EN8.13_Montes del Cierzo.docx",
      towerBasicsCorrosion: "other, please comment",
      towerBasicsComments:
        "C3 (h) internal and C4 external CHG0043858 for retrofit of WTG doors",
    });
    assert.equal(montes.code, "OTHER");
    assert.equal(montes.label, "Other (See TCO Comment)");
    assert.equal(montes.rfqCode, "C4");
    assert.ok(montes.comment?.includes("C3 (h) internal"));
  });

  it("enforces fail-closed Option A: rejects Word placeholders, missing TCOs, and synthetic extractor defaults", () => {
    const northHills = normalizeTcoPaintingSystem({
      tcoFile: "TCO_D4k_EN8.14_Dummy_North_Hills.docx",
      towerBasicsCorrosion: "Choose an item.",
    });
    assert.equal(northHills.code, "NOT_SPECIFIED");
    assert.equal(northHills.label, "Not Specified in TCO");
    assert.equal(northHills.rfqCode, null);

    const legacySynthetic = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Quenstedt 1_20211203.DOCX",
      towerBasicsCorrosion: undefined,
      specsPaintingSystem: "C4 (High Industrial Standard - ISO 12944)",
    });
    assert.equal(legacySynthetic.code, "NOT_SPECIFIED");
    assert.equal(legacySynthetic.label, "Not Specified in TCO");

    const noTco = normalizeTcoPaintingSystem({
      tcoFile: null,
      specsPaintingSystem: "C5-M (Marine & Coastal Environment - ISO 12944)",
    });
    assert.equal(noTco.code, "NOT_SPECIFIED");
    assert.equal(noTco.label, "Not Specified in TCO");
  });

  it("classifies 100% of all 785 real TCO catalog records into clean canonical labels with zero leaks", () => {
    const catalogPath = path.resolve(
      process.cwd(),
      "src/lib/tco/tco_project_catalog.json"
    );
    const raw = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as Record<
      string,
      {
        projectName: string;
        tcoFile: string | null;
        specs?: { paintingSystem?: string };
        towerBasics?: { corrosionProtection?: string; comments?: string };
      }
    >;

    const allowedLabels = new Set<CanonicalPaintingSystemLabel>([
      "C3 / C4 (H) - Standard",
      "C4 / C5 (H) - Advanced Corrosion Protection",
      "C3 / C4 (VH) - Special (ECR)",
      "C4 / C5 (VH) - Special (ECR)",
      "Other (See TCO Comment)",
      "Not Specified in TCO",
    ]);

    const counts: Record<string, number> = {};
    const entries = Object.values(raw);
    for (const rec of entries) {
      const res = normalizeTcoPaintingSystem({
        tcoFile: rec.tcoFile,
        towerBasicsCorrosion: rec.towerBasics?.corrosionProtection,
        towerBasicsComments: rec.towerBasics?.comments,
        specsPaintingSystem: rec.specs?.paintingSystem,
      });
      assert.ok(
        allowedLabels.has(res.label),
        `Unexpected label for ${rec.projectName}: ${res.label}`
      );
      counts[res.label] = (counts[res.label] || 0) + 1;
    }

    assert.equal(entries.length, 785);
    assert.equal(counts["C3 / C4 (H) - Standard"], 693);
    assert.equal(counts["C4 / C5 (H) - Advanced Corrosion Protection"], 11);
    assert.equal(counts["C3 / C4 (VH) - Special (ECR)"], 1);
    assert.equal(counts["C4 / C5 (VH) - Special (ECR)"], 2);
    assert.equal(counts["Other (See TCO Comment)"], 2);
    assert.equal(counts["Not Specified in TCO"], 76);
  });

  it("computes C4/C5 = C3/C4 + Additional Cost and locks sub-row 3.1 to 0 on C3/C4 Standard", () => {
    const stdPainting = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Std.docx",
      towerBasicsCorrosion: "C3 / C4 (h) - standard",
    });
    const stdPricing = computePaintingSystemPricing({
      normalizedPainting: stdPainting,
      basePaintingAreaCost: 12500,
      paintingSystemAdditionalCost: 2000, // stale/attempted value must be forced to 0
    });
    assert.equal(stdPricing.isC4C5FormulaActive, false);
    assert.equal(stdPricing.isAdditionalCostLocked, true);
    assert.equal(stdPricing.baseC3C4Cost, 12500);
    assert.equal(stdPricing.additionalCost, 0);
    assert.equal(stdPricing.totalPaintingCost, 12500);

    const advPainting = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Adv.docx",
      towerBasicsCorrosion: "C4/C5-m (h) - advanced corrosion protection",
    });
    const advPricing = computePaintingSystemPricing({
      normalizedPainting: advPainting,
      basePaintingAreaCost: 12500,
      paintingSystemAdditionalCost: 2350,
    });
    assert.equal(advPricing.isC4C5FormulaActive, true);
    assert.equal(advPricing.isAdditionalCostLocked, false);
    assert.equal(advPricing.baseC3C4Cost, 12500);
    assert.equal(advPricing.additionalCost, 2350);
    assert.equal(advPricing.totalPaintingCost, 14850);

    const vhC4C5 = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Golticlay.docx",
      towerBasicsCorrosion: "other, please comment",
      towerBasicsComments: "Corrosion protection C4/C5 very high is required – please see ECR",
    });
    const vhPricing = computePaintingSystemPricing({
      normalizedPainting: vhC4C5,
      basePaintingAreaCost: 14000,
      paintingSystemAdditionalCost: 3100,
    });
    assert.equal(vhPricing.isC4C5FormulaActive, true);
    assert.equal(vhPricing.isAdditionalCostLocked, false);
    assert.equal(vhPricing.totalPaintingCost, 17100);

    const otherPainting = normalizeTcoPaintingSystem({
      tcoFile: "TCO_Montes.docx",
      towerBasicsCorrosion: "other, please comment",
      towerBasicsComments: "C3 (h) internal and C4 external",
    });
    const otherPricing = computePaintingSystemPricing({
      normalizedPainting: otherPainting,
      basePaintingAreaCost: 11000,
      paintingSystemAdditionalCost: 500,
    });
    assert.equal(otherPricing.isC4C5FormulaActive, false);
    assert.equal(otherPricing.isAdditionalCostLocked, false);
    assert.equal(otherPricing.totalPaintingCost, 11500);
  });
});
