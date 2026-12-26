export type CostDeviationStatus =
  | "pending_vp_unlock"
  | "vp_unlock_rejected"
  | "open_for_tm"
  | "pending_gsm_review"
  | "pending_vp_final_approval"
  | "approved"
  | "rejected";

export type DirectBuyReviewModule = "steel" | "flanges" | "internals";

export type DeviationGsmReviewStatus = "pending" | "verified" | "flagged";

/**
 * Scope identifiers authorized by Nordex Conversion (and VP for post-award) for targeted
 * Tower Manufacturer editing inside the Supplier Portal:
 * - "steel"
 * - "flanges"
 * - "door_frames"
 * - "internals" (all internals) or "internals:<Component Name>" (single component, e.g. "internals:Service Lift")
 * - "conversion"
 * - "additional_logistics"
 */
export type DeviationScopeKey =
  | "steel"
  | "flanges"
  | "door_frames"
  | "internals"
  | "conversion"
  | "additional_logistics"
  | `internals:${string}`;

export interface DeviationSnapshotComponentCost {
  key: string;
  label: string;
  module: "steel" | "flanges" | "door_frames" | "internals" | "conversion" | "logistics";
  costPerTowerEur: number;
}

export interface CostDeviationFinancialSnapshot {
  capturedAt: string;
  versionNumber: number | null;
  steelPerTowerEur: number;
  flangesPerTowerEur: number;
  doorFramesPerTowerEur: number;
  internalsPerTowerEur: number;
  directBuyPerTowerEur: number;
  handlingFeePerTowerEur: number;
  conversionPerTowerEur: number;
  towerCostPerTowerEur: number;
  towerTransportPerTowerEur: number;
  additionalLogisticsPerTowerEur: number;
  totalLandedPerTowerEur: number;
  totalProjectEur: number;
  wtgQty: number;
  internalsBreakdown: Array<{
    component: string;
    supplier: string;
    costPerTowerEur: number;
    comments?: string | null;
  }>;
}

export interface DeviationGsmReviewEntry {
  module: DirectBuyReviewModule;
  moduleLabel: string;
  affectedComponents: string[];
  status: DeviationGsmReviewStatus;
  feedback: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface CostDeviationRecord {
  id: string;
  rfqId: string;
  projectKey: string | null;
  projectName: string;
  manufacturerName: string;
  towerModel: string | null;
  wtgQty: number;
  isPostAward: boolean;
  status: CostDeviationStatus;
  unlockedScopes: string[];
  conversionJustification: string;
  requestedBy: string;
  requestedAt: string;
  vpUnlockBy: string | null;
  vpUnlockAt: string | null;
  vpUnlockNotes: string | null;
  baselineSnapshot: CostDeviationFinancialSnapshot;
  revisedSnapshot: CostDeviationFinancialSnapshot | null;
  tmSubmittedAt: string | null;
  tmVersionNumber: number | null;
  tmNotes: string | null;
  gsmReviews: DeviationGsmReviewEntry[];
  vpFinalBy: string | null;
  vpFinalAt: string | null;
  vpFinalNotes: string | null;
  updatedAt: string;
}

export interface DeviationDiffRow {
  key: string;
  label: string;
  beforePerTowerEur: number;
  afterPerTowerEur: number;
  deltaPerTowerEur: number;
  deltaProjectEur: number;
}

export interface CostDeviationBeforeAfterDiff {
  wtgQty: number;
  beforeLandedPerTowerEur: number;
  afterLandedPerTowerEur: number;
  deltaLandedPerTowerEur: number;
  beforeProjectEur: number;
  afterProjectEur: number;
  deltaProjectEur: number;
  rows: DeviationDiffRow[];
  internalsDiffs: DeviationDiffRow[];
}

export const TOP_LEVEL_DEVIATION_SCOPES: Array<{
  key: DeviationScopeKey;
  label: string;
  group: "Direct Buy" | "Manufacturing & Logistics";
}> = [
  { key: "steel", label: "1. Steel Plates", group: "Direct Buy" },
  { key: "flanges", label: "2. Flanges", group: "Direct Buy" },
  { key: "door_frames", label: "3. Door Frames", group: "Direct Buy" },
  { key: "internals", label: "4. All Tower Internals", group: "Direct Buy" },
  { key: "conversion", label: "5. Conversion Operations", group: "Manufacturing & Logistics" },
  {
    key: "additional_logistics",
    label: "7. Additional Logistics & Optional Costs",
    group: "Manufacturing & Logistics",
  },
];

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function normalizeScopeList(scopes: ReadonlyArray<string> | null | undefined): string[] {
  if (!Array.isArray(scopes)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const s of scopes) {
    const trimmed = String(s || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(trimmed);
    }
  }
  return clean;
}

export function formatDeviationScopeLabel(scope: string): string {
  const trimmed = scope.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "steel") return "1. Steel Plates";
  if (lower === "flanges") return "2. Flanges";
  if (lower === "door_frames") return "3. Door Frames";
  if (lower === "internals") return "4. Tower Internals (All)";
  if (lower === "conversion") return "5. Conversion Operations";
  if (lower === "additional_logistics") return "7. Additional Logistics";
  if (lower.startsWith("internals:")) {
    return `4. Internals → ${trimmed.slice("internals:".length).trim()}`;
  }
  return trimmed;
}

/**
 * Checks whether a top-level portal section ("steel" | "flanges" | "door_frames" | "internals" | "conversion" | "additional_logistics")
 * is editable under an active scoped deviation.
 * When `unlockedScopes` is null/empty (normal open RFQ), everything is editable (returns true).
 */
export function isPortalSectionEditable(
  unlockedScopes: ReadonlyArray<string> | null | undefined,
  section: "steel" | "flanges" | "door_frames" | "internals" | "conversion" | "additional_logistics"
): boolean {
  if (!Array.isArray(unlockedScopes) || unlockedScopes.length === 0) return true;
  const normalized = unlockedScopes.map((s) => s.trim().toLowerCase());
  if (normalized.includes(section)) return true;
  if (section === "internals") {
    return normalized.some((s) => s.startsWith("internals:"));
  }
  return false;
}

/**
 * Checks whether a specific Tower Internals component row (e.g. "Service Lift") is editable
 * under an active scoped deviation.
 */
export function isPortalInternalsComponentEditable(
  unlockedScopes: ReadonlyArray<string> | null | undefined,
  componentName: string
): boolean {
  if (!Array.isArray(unlockedScopes) || unlockedScopes.length === 0) return true;
  const normalized = unlockedScopes.map((s) => s.trim().toLowerCase());
  if (normalized.includes("internals")) return true;
  const target = componentName.trim().toLowerCase();
  if (!target) return false;
  return normalized.some((s) => {
    if (!s.startsWith("internals:")) return false;
    const scopeComp = s.slice("internals:".length).trim();
    return scopeComp === target || target.includes(scopeComp) || scopeComp.includes(target);
  });
}

/**
 * Derives which Direct Buy GSM role modules must review and provide feedback when a deviation
 * modifies Direct Buy components. Fail-closed: returns [] when only Conversion / Logistics changed.
 */
export function buildInitialGsmReviewsForScopes(
  unlockedScopes: ReadonlyArray<string>
): DeviationGsmReviewEntry[] {
  const byModule = new Map<DirectBuyReviewModule, { label: string; components: Set<string> }>();

  const add = (module: DirectBuyReviewModule, label: string, component: string) => {
    const existing = byModule.get(module);
    if (existing) {
      existing.components.add(component);
    } else {
      byModule.set(module, { label, components: new Set([component]) });
    }
  };

  for (const raw of unlockedScopes) {
    const trimmed = raw.trim();
    const lower = trimmed.toLowerCase();
    if (lower === "steel") {
      add("steel", "Steel Plates GSM", "Steel Plates");
    } else if (lower === "flanges") {
      add("flanges", "Flanges & Door Frames GSM", "Flanges");
    } else if (lower === "door_frames") {
      add("flanges", "Flanges & Door Frames GSM", "Door Frames");
    } else if (lower === "internals") {
      add("internals", "Tower Internals GSM", "Tower Internals (All)");
    } else if (lower.startsWith("internals:")) {
      const comp = trimmed.slice("internals:".length).trim() || "Tower Internals";
      add("internals", "Tower Internals GSM", comp);
    }
  }

  return Array.from(byModule.entries()).map(([module, info]) => ({
    module,
    moduleLabel: info.label,
    affectedComponents: Array.from(info.components),
    status: "pending",
    feedback: null,
    reviewedBy: null,
    reviewedAt: null,
  }));
}

/**
 * Determines the initial status when Conversion creates a Cost Deviation request:
 * - Post-award (VP already approved project): requires VP Unlock Approval first ("pending_vp_unlock")
 * - Pre-award (before VP approval): unlocks immediately for the Tower Manufacturer ("open_for_tm")
 */
export function resolveInitialDeviationStatus(isPostAward: boolean): CostDeviationStatus {
  return isPostAward ? "pending_vp_unlock" : "open_for_tm";
}

/**
 * Determines the next status right after the Tower Manufacturer submits the scoped revision:
 * - If Direct Buy GSM reviews exist -> "pending_gsm_review" (so responsible Direct Buy GSM checks & leaves feedback)
 * - Else if Post-Award -> "pending_vp_final_approval"
 * - Else (Pre-Award, non-Direct-Buy) -> "approved"
 */
export function resolvePostTmSubmissionStatus(params: {
  isPostAward: boolean;
  gsmReviews: ReadonlyArray<DeviationGsmReviewEntry>;
}): CostDeviationStatus {
  if (params.gsmReviews.length > 0) {
    return "pending_gsm_review";
  }
  return params.isPostAward ? "pending_vp_final_approval" : "approved";
}

/**
 * Determines the next status after a Direct Buy GSM records their review/feedback:
 * - If any GSM review is still "pending" -> remains "pending_gsm_review"
 * - Once all Direct Buy GSMs have reviewed -> "pending_vp_final_approval" (if post-award) else "approved"
 */
export function resolvePostGsmReviewStatus(params: {
  isPostAward: boolean;
  gsmReviews: ReadonlyArray<DeviationGsmReviewEntry>;
}): CostDeviationStatus {
  const stillPending = params.gsmReviews.some((r) => r.status === "pending");
  if (stillPending) return "pending_gsm_review";
  return params.isPostAward ? "pending_vp_final_approval" : "approved";
}

/**
 * Computes exact Before vs After financial deltas (per tower & total project) for VP review.
 */
export function computeDeviationBeforeAfterDiff(
  baseline: CostDeviationFinancialSnapshot,
  revised: CostDeviationFinancialSnapshot | null | undefined
): CostDeviationBeforeAfterDiff | null {
  if (!revised) return null;
  const qty = Math.max(1, Number(revised.wtgQty || baseline.wtgQty) || 1);

  const makeRow = (
    key: string,
    label: string,
    beforeVal: number,
    afterVal: number
  ): DeviationDiffRow => {
    const b = round2(Number(beforeVal) || 0);
    const a = round2(Number(afterVal) || 0);
    const d = round2(a - b);
    return {
      key,
      label,
      beforePerTowerEur: b,
      afterPerTowerEur: a,
      deltaPerTowerEur: d,
      deltaProjectEur: round2(d * qty),
    };
  };

  const rows: DeviationDiffRow[] = [
    makeRow("steel", "1. Steel Plates", baseline.steelPerTowerEur, revised.steelPerTowerEur),
    makeRow("flanges", "2. Flanges", baseline.flangesPerTowerEur, revised.flangesPerTowerEur),
    makeRow("door_frames", "3. Door Frames", baseline.doorFramesPerTowerEur, revised.doorFramesPerTowerEur),
    makeRow("internals", "4. Tower Internals", baseline.internalsPerTowerEur, revised.internalsPerTowerEur),
    makeRow("handling_fee", "Direct Buy Handling Fee", baseline.handlingFeePerTowerEur, revised.handlingFeePerTowerEur),
    makeRow("conversion", "5. Conversion Operations", baseline.conversionPerTowerEur, revised.conversionPerTowerEur),
    makeRow("transport", "Tower Transport Freight", baseline.towerTransportPerTowerEur, revised.towerTransportPerTowerEur),
    makeRow(
      "additional_logistics",
      "7. Additional Logistics (TM)",
      baseline.additionalLogisticsPerTowerEur,
      revised.additionalLogisticsPerTowerEur
    ),
  ];

  // Component-level internals diff (e.g. Service Lift: €15,000 -> €16,800)
  const beforeIntMap = new Map<string, number>();
  for (const item of baseline.internalsBreakdown || []) {
    beforeIntMap.set(item.component.trim(), Number(item.costPerTowerEur) || 0);
  }
  const afterIntMap = new Map<string, number>();
  for (const item of revised.internalsBreakdown || []) {
    afterIntMap.set(item.component.trim(), Number(item.costPerTowerEur) || 0);
  }
  const allIntNames = Array.from(new Set([...beforeIntMap.keys(), ...afterIntMap.keys()]));
  const internalsDiffs: DeviationDiffRow[] = [];
  for (const comp of allIntNames) {
    const row = makeRow(
      `internals:${comp}`,
      comp,
      beforeIntMap.get(comp) ?? 0,
      afterIntMap.get(comp) ?? 0
    );
    if (Math.abs(row.deltaPerTowerEur) >= 0.01) {
      internalsDiffs.push(row);
    }
  }

  const beforeLanded = round2(baseline.totalLandedPerTowerEur);
  const afterLanded = round2(revised.totalLandedPerTowerEur);
  const deltaLanded = round2(afterLanded - beforeLanded);

  return {
    wtgQty: qty,
    beforeLandedPerTowerEur: beforeLanded,
    afterLandedPerTowerEur: afterLanded,
    deltaLandedPerTowerEur: deltaLanded,
    beforeProjectEur: round2(beforeLanded * qty),
    afterProjectEur: round2(afterLanded * qty),
    deltaProjectEur: round2(deltaLanded * qty),
    rows,
    internalsDiffs,
  };
}

export function getDeviationStatusLabel(status: CostDeviationStatus): string {
  switch (status) {
    case "pending_vp_unlock":
      return "Pending VP Unlock Approval";
    case "vp_unlock_rejected":
      return "VP Unlock Rejected";
    case "open_for_tm":
      return "Open for Supplier Revision";
    case "pending_gsm_review":
      return "Pending Direct Buy GSM Check";
    case "pending_vp_final_approval":
      return "Pending VP Final Approval";
    case "approved":
      return "Deviation Approved";
    case "rejected":
      return "Deviation Rejected";
  }
}
