import assert from "node:assert/strict";
import test from "node:test";
import {
  convertLogisticsAmountToEur,
  formatTowerLogDateDmy,
  resolveProjectTowerLogCost,
  type TowerLogEvaluationLike,
} from "../src/lib/tower-log-cost";

const SAMPLE_MULTI_EVAL: TowerLogEvaluationLike = {
  id: "eval-1",
  projectCode: "117506",
  projectName: "Libental",
  projectSize: 21,
  towerType: "TS125-06",
  currency: "EUR",
  exchangeRateToEur: 1,
  status: "Completado",
  requestSource: "logistics_only",
  items: [
    {
      id: "i1",
      supplierName: "Gesbey",
      pol: "Bandirma",
      pod: "Constanta",
      transportMode: "Vessel + Road",
      comment: "",
      pricePerTower: 208200,
      projectTotal: 4372200,
    },
    {
      id: "i2",
      supplierName: "CSWind Turkey",
      pol: "Izmir",
      pod: "Constanta",
      transportMode: "Vessel + Road",
      comment: "",
      pricePerTower: 235000,
      projectTotal: 4935000,
    },
    {
      id: "i3",
      supplierName: "KGW_DEU",
      pol: "Rostock",
      pod: "Constanta",
      transportMode: "Road",
      comment: "",
      pricePerTower: 0,
      projectTotal: 0,
    },
  ],
};

test("returns not_requested (fail-closed) when project has no TOWER LOG evaluation", () => {
  const res = resolveProjectTowerLogCost({
    projectName: "Unknown Project",
    qtyTowers: 5,
    awardedRfqs: [],
    evaluations: [SAMPLE_MULTI_EVAL],
  });
  assert.equal(res.state, "not_requested");
  assert.equal(res.perTowerEur, null);
  assert.equal(res.projectTotalEur, null);
  assert.equal(res.quotedOriginCount, 0);
});

test("shows only the awarded manufacturer's logistics cost when project is awarded", () => {
  const res = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 21,
    awardedRfqs: [{ manufacturer: "Gesbey", qty: 21, status: "Adjudicado" }],
    evaluations: [SAMPLE_MULTI_EVAL],
  });
  assert.equal(res.state, "assigned");
  assert.equal(res.perTowerEur, 208200);
  assert.equal(res.projectTotalEur, 4372200);
  assert.equal(res.supplierLabel, "Gesbey");
  assert.equal(res.awardedManufacturerCount, 1);
});

test("computes WTG-weighted average and total for dual-award splits", () => {
  const res = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 21,
    awardedRfqs: [
      { manufacturer: "Gesbey", qty: 10, status: "Adjudicado" },
      { manufacturer: "CSWind Turkey", qty: 11, status: "Adjudicado" },
    ],
    evaluations: [SAMPLE_MULTI_EVAL],
  });
  assert.equal(res.state, "assigned");
  assert.equal(res.projectTotalEur, 10 * 208200 + 11 * 235000);
  assert.equal(res.perTowerEur, Math.round(((10 * 208200 + 11 * 235000) / 21) * 100) / 100);
  assert.equal(res.supplierLabel, "2 mfr.");
  assert.equal(res.awardedManufacturerCount, 2);
});

test("fails closed to pending if awarded manufacturer has no quoted logistics row (never picks competitor)", () => {
  const res = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 21,
    awardedRfqs: [{ manufacturer: "KGW", qty: 21, status: "Adjudicado" }],
    evaluations: [SAMPLE_MULTI_EVAL],
  });
  assert.equal(res.state, "pending");
  assert.equal(res.perTowerEur, null);
  assert.equal(res.supplierLabel, "KGW");
});

test("returns multi_quoted with lowest reference when not awarded and multiple origins are quoted", () => {
  const res = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 21,
    awardedRfqs: [],
    evaluations: [SAMPLE_MULTI_EVAL],
  });
  assert.equal(res.state, "multi_quoted");
  assert.equal(res.perTowerEur, null);
  assert.equal(res.minPerTowerEur, 208200);
  assert.equal(res.quotedOriginCount, 2);
  assert.equal(res.totalOriginCount, 3);
});

test("returns single_quote with EUR conversion when exactly 1 origin is quoted in USD", () => {
  const usdEval: TowerLogEvaluationLike = {
    id: "eval-usd",
    projectCode: "121246",
    projectName: "Altendonop (UKA)",
    projectSize: 2,
    towerType: "TCS179B-01",
    currency: "USD",
    exchangeRateToEur: 1.1,
    status: "Completado",
    items: [
      {
        id: "u1",
        supplierName: "WELCON",
        pol: "Esbjerg",
        pod: "Site",
        transportMode: "Road",
        comment: "",
        pricePerTower: 110000,
        projectTotal: 220000,
      },
    ],
  };

  assert.equal(convertLogisticsAmountToEur(110000, "USD", 1.1), 100000);

  const res = resolveProjectTowerLogCost({
    projectName: "Altendonop (UKA)",
    qtyTowers: 2,
    awardedRfqs: [],
    evaluations: [usdEval],
  });
  assert.equal(res.state, "single_quote");
  assert.equal(res.perTowerEur, 100000);
  assert.equal(res.projectTotalEur, 200000);
  assert.equal(res.supplierLabel, "WELCON");
});

test("returns pending when evaluation exists with 0 quoted origins", () => {
  const pendingEval: TowerLogEvaluationLike = {
    id: "eval-pend",
    projectCode: "114095",
    projectName: "SNG_Alosbi",
    projectSize: 1,
    towerType: "TS119-00",
    currency: "EUR",
    exchangeRateToEur: 1,
    status: "Pendiente",
    items: [
      {
        id: "p1",
        supplierName: "BALTIC OPERATOR",
        pol: "",
        pod: "",
        transportMode: "Single",
        comment: "",
        pricePerTower: 0,
        projectTotal: 0,
      },
    ],
  };

  const res = resolveProjectTowerLogCost({
    projectName: "SNG_Alosbi",
    qtyTowers: 1,
    awardedRfqs: [],
    evaluations: [pendingEval],
  });
  assert.equal(res.state, "pending");
  assert.equal(res.quotedOriginCount, 0);
  assert.equal(res.totalOriginCount, 1);
  assert.equal(res.needsLogisticsUpdate, true);
  assert.equal(res.lastUpdatedAt, null);
});

test("tracks lastUpdatedAt date formatting and flags WTG scope change when project volume differs from logistics quote", () => {
  const datedEval: TowerLogEvaluationLike = {
    ...SAMPLE_MULTI_EVAL,
    projectSize: 14,
    updatedAt: "2026-11-11 09:22:56.253384",
    completedAt: null,
  };

  assert.equal(formatTowerLogDateDmy("2026-11-11 09:22:56.253384"), "11/11/2026");
  assert.equal(formatTowerLogDateDmy("2026-12-26T15:30:00Z"), "26/12/2026");
  assert.equal(formatTowerLogDateDmy(null), null);

  const matchingScope = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 14,
    awardedRfqs: [],
    evaluations: [datedEval],
  });
  assert.equal(matchingScope.lastUpdatedAt, "2026-11-11 09:22:56.253384");
  assert.equal(matchingScope.isScopeChanged, false);
  assert.equal(matchingScope.needsLogisticsUpdate, false);

  const changedScope = resolveProjectTowerLogCost({
    projectName: "Libental",
    qtyTowers: 21,
    awardedRfqs: [],
    evaluations: [datedEval],
  });
  assert.equal(changedScope.isScopeChanged, true);
  assert.equal(changedScope.needsLogisticsUpdate, true);
  assert.equal(changedScope.evaluatedProjectSize, 14);
  assert.ok(changedScope.updateStatusReason?.includes("14 WTG quoted vs 21 WTG current"));
});
