export type DirectBuyModuleType = "steel" | "flanges" | "door_frames" | "internals";
export type DirectBuyTargetRoleId = "steel" | "flanges" | "internals";
export type DirectBuyPriceRequestStatus = "pending" | "resolved";
export type DirectBuySlaDays = 1 | 2;

export interface MissingDirectBuyModuleGap {
  moduleType: DirectBuyModuleType;
  targetRoleId: DirectBuyTargetRoleId;
  moduleLabel: string;
  targetRoute: string;
  missingItems: string[];
  reason: string;
}

export interface DirectBuyPriceRequestSummary {
  id: string;
  projectId: string;
  projectName: string;
  rfqId: string | null;
  towerModel: string;
  moduleType: DirectBuyModuleType;
  targetRoleId: DirectBuyTargetRoleId;
  missingItems: string[];
  urgencyLevel: string;
  slaDays: DirectBuySlaDays;
  dueAt: string;
  status: DirectBuyPriceRequestStatus;
  requestedBy: string;
  requestedByRole: string | null;
  notes: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface DirectBuyBomLineLike {
  type?: string;
  name?: string;
  totalPrice?: number | null;
  unitPrice?: number | null;
}

export interface DirectBuyInternalsRowLike {
  component: string;
  hasPrice: boolean;
  nordexPriceEur?: number;
}

export interface DetectMissingDirectBuyPricesInput {
  towerModel: string;
  steelRequiredT?: number;
  steelContractId?: string | null;
  steelProvider?: string | null;
  flangesRequiredSets?: number;
  flangesContractId?: string | null;
  flangesProvider?: string | null;
  doorFramesRequiredSets?: number;
  doorFramesContractId?: string | null;
  doorFramesProvider?: string | null;
  bomItems: ReadonlyArray<DirectBuyBomLineLike>;
  internalsRows: ReadonlyArray<DirectBuyInternalsRowLike>;
  includeInternals?: boolean;
}

export const DIRECT_BUY_PRICE_REQUEST_PREFIX = "[PRICE_LIST_REQUEST]";

export function getDirectBuyTargetRole(
  moduleType: DirectBuyModuleType
): DirectBuyTargetRoleId {
  switch (moduleType) {
    case "steel":
      return "steel";
    case "flanges":
    case "door_frames":
      return "flanges";
    case "internals":
      return "internals";
  }
}

export function getDirectBuyModuleLabel(moduleType: DirectBuyModuleType): string {
  switch (moduleType) {
    case "steel":
      return "Steel Plates";
    case "flanges":
      return "Flanges";
    case "door_frames":
      return "Door Frames";
    case "internals":
      return "Tower Internals";
  }
}

export function getDirectBuyModuleRoute(moduleType: DirectBuyModuleType): string {
  switch (moduleType) {
    case "steel":
      return "/steel";
    case "flanges":
    case "door_frames":
      return "/flanges";
    case "internals":
      return "/internals/pricelists";
  }
}

export function isConcreteHybridTowerModel(towerModel: string | null | undefined): boolean {
  if (!towerModel) return false;
  return /\bTCS\d+/i.test(towerModel);
}

function sumBomTypeTotal(
  bomItems: ReadonlyArray<DirectBuyBomLineLike>,
  type: string
): number {
  let sum = 0;
  for (const item of bomItems) {
    if (item.type === type) {
      const val = Number(item.totalPrice ?? item.unitPrice ?? 0);
      if (Number.isFinite(val) && val > 0) {
        sum += val;
      }
    }
  }
  return sum;
}

function hasAssignedText(val: string | null | undefined): boolean {
  const s = (val || "").trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  return lower !== "unassigned" && lower !== "none" && lower !== "n/a" && lower !== "—";
}

/**
 * Detects missing Direct Buy price list / contract pricing during RFQ creation
 * across Steel, Flanges, Door Frames, and each individual Tower Internals component.
 * Never blocks RFQ creation; provides structured gaps to trigger in-app notifications.
 */
export function detectMissingDirectBuyPrices(
  input: DetectMissingDirectBuyPricesInput
): MissingDirectBuyModuleGap[] {
  const gaps: MissingDirectBuyModuleGap[] = [];
  const towerModel = (input.towerModel || "").trim();
  if (!towerModel) return gaps;

  // 1. Steel Plates
  const steelQty = Number(input.steelRequiredT ?? 0);
  if (steelQty > 0) {
    const steelTotal = sumBomTypeTotal(input.bomItems, "steel");
    const hasSteelContract = hasAssignedText(input.steelContractId);
    const hasSteelProvider = hasAssignedText(input.steelProvider);
    if (!hasSteelContract || !hasSteelProvider || steelTotal <= 0) {
      const missing: string[] = [];
      if (!hasSteelProvider || !hasSteelContract) {
        missing.push("Steel contract / supplier assignment");
      }
      if (steelTotal <= 0) {
        missing.push(`Steel plate price list rate (${towerModel})`);
      }
      gaps.push({
        moduleType: "steel",
        targetRoleId: getDirectBuyTargetRole("steel"),
        moduleLabel: getDirectBuyModuleLabel("steel"),
        targetRoute: getDirectBuyModuleRoute("steel"),
        missingItems: missing,
        reason: "Missing Steel Plates pricing for RFQ Direct Buy scope",
      });
    }
  }

  // 2. Flanges
  const flangesQty = Number(input.flangesRequiredSets ?? 0);
  if (flangesQty > 0) {
    const flangesTotal = sumBomTypeTotal(input.bomItems, "flanges");
    const hasFlangesContract = hasAssignedText(input.flangesContractId);
    const hasFlangesProvider = hasAssignedText(input.flangesProvider);
    if (!hasFlangesContract || !hasFlangesProvider || flangesTotal <= 0) {
      const missing: string[] = [];
      if (!hasFlangesProvider || !hasFlangesContract) {
        missing.push("Flanges contract / supplier assignment");
      }
      if (flangesTotal <= 0) {
        missing.push(`Flanges price list rate (${towerModel})`);
      }
      gaps.push({
        moduleType: "flanges",
        targetRoleId: getDirectBuyTargetRole("flanges"),
        moduleLabel: getDirectBuyModuleLabel("flanges"),
        targetRoute: getDirectBuyModuleRoute("flanges"),
        missingItems: missing,
        reason: "Missing Flanges pricing for RFQ Direct Buy scope",
      });
    }
  }

  // 3. Door Frames (excluded for TCS concrete hybrid towers)
  const doorFramesQty = Number(input.doorFramesRequiredSets ?? 0);
  if (doorFramesQty > 0 && !isConcreteHybridTowerModel(towerModel)) {
    const dfTotal = sumBomTypeTotal(input.bomItems, "doorframes");
    const hasDfContract = hasAssignedText(input.doorFramesContractId);
    const hasDfProvider = hasAssignedText(input.doorFramesProvider);
    if (!hasDfContract || !hasDfProvider || dfTotal <= 0) {
      const missing: string[] = [];
      if (!hasDfProvider || !hasDfContract) {
        missing.push("Door Frames contract / supplier assignment");
      }
      if (dfTotal <= 0) {
        missing.push(`Door Frames price list rate (${towerModel})`);
      }
      gaps.push({
        moduleType: "door_frames",
        targetRoleId: getDirectBuyTargetRole("door_frames"),
        moduleLabel: getDirectBuyModuleLabel("door_frames"),
        targetRoute: getDirectBuyModuleRoute("door_frames"),
        missingItems: missing,
        reason: "Missing Door Frames pricing for RFQ Direct Buy scope",
      });
    }
  }

  // 4. Tower Internals (per-component Price List resolution)
  if (input.includeInternals !== false) {
    if (input.internalsRows.length === 0) {
      gaps.push({
        moduleType: "internals",
        targetRoleId: getDirectBuyTargetRole("internals"),
        moduleLabel: getDirectBuyModuleLabel("internals"),
        targetRoute: getDirectBuyModuleRoute("internals"),
        missingItems: [`Full Tower Internals Price List (${towerModel})`],
        reason: "No Tower Internals price list items resolved for this tower model",
      });
    } else {
      const unpricedComponents = Array.from(
        new Set(
          input.internalsRows
            .filter((row) => !row.hasPrice)
            .map((row) => row.component.trim())
            .filter(Boolean)
        )
      );
      if (unpricedComponents.length > 0) {
        gaps.push({
          moduleType: "internals",
          targetRoleId: getDirectBuyTargetRole("internals"),
          moduleLabel: getDirectBuyModuleLabel("internals"),
          targetRoute: getDirectBuyModuleRoute("internals"),
          missingItems: unpricedComponents,
          reason: `${unpricedComponents.length} Internals ${
            unpricedComponents.length === 1 ? "component lacks" : "components lack"
          } price list rates for ${towerModel}`,
        });
      }
    }
  }

  return gaps;
}

/**
 * Recommends 1 business day SLA for urgent projects (Critical / Due Soon in Capa Planning)
 * and 2 business days for standard projects so urgent RFQs are never blocked.
 */
export function recommendDirectBuySlaDays(
  urgencyLevel?: string | null
): DirectBuySlaDays {
  const normalized = (urgencyLevel || "").trim().toLowerCase();
  if (normalized === "critical" || normalized === "due_soon" || normalized === "urgent") {
    return 1;
  }
  return 2;
}

/**
 * Computes the due timestamp adding `slaDays` business days (Mon-Fri), skipping weekends.
 */
export function computeDirectBuyDueAtIso(
  slaDays: DirectBuySlaDays,
  fromDate: Date = new Date()
): string {
  const target = new Date(fromDate.getTime());
  let remaining = slaDays === 1 ? 1 : 2;
  while (remaining > 0) {
    target.setUTCDate(target.getUTCDate() + 1);
    const day = target.getUTCDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return target.toISOString();
}

export interface PriceRequestSlaEvaluation {
  state: "resolved" | "overdue" | "due_soon" | "on_track";
  label: string;
  hoursRemaining: number;
}

export function evaluatePriceRequestSlaStatus(
  dueAtIso: string,
  status: DirectBuyPriceRequestStatus,
  now: Date = new Date()
): PriceRequestSlaEvaluation {
  if (status === "resolved") {
    return { state: "resolved", label: "Updated", hoursRemaining: 0 };
  }
  const dueMs = new Date(dueAtIso).getTime();
  if (!Number.isFinite(dueMs)) {
    return { state: "on_track", label: "Pending", hoursRemaining: 24 };
  }
  const diffHours = Math.round((dueMs - now.getTime()) / (1000 * 60 * 60));
  if (diffHours < 0) {
    const overdueH = Math.abs(diffHours);
    return {
      state: "overdue",
      label: overdueH >= 24 ? `Overdue ${Math.ceil(overdueH / 24)}d` : `Overdue ${overdueH}h`,
      hoursRemaining: diffHours,
    };
  }
  if (diffHours <= 12) {
    return {
      state: "due_soon",
      label: diffHours <= 1 ? "Due <1h" : `Due in ${diffHours}h`,
      hoursRemaining: diffHours,
    };
  }
  const days = Math.ceil(diffHours / 24);
  return {
    state: "on_track",
    label: `Due in ${days}d`,
    hoursRemaining: diffHours,
  };
}

export function formatPriceRequestNotificationContent(params: {
  moduleType: DirectBuyModuleType;
  projectName: string;
  towerModel: string;
  rfqId?: string | null;
  missingItems: string[];
  slaDays: DirectBuySlaDays;
  dueAtIso: string;
}): string {
  const label = getDirectBuyModuleLabel(params.moduleType);
  const dueDateLabel = params.dueAtIso.slice(0, 10);
  const rfqPart = params.rfqId ? ` (${params.rfqId})` : "";
  const previewItems =
    params.missingItems.length > 3
      ? `${params.missingItems.slice(0, 3).join(", ")} +${params.missingItems.length - 3} more`
      : params.missingItems.join(", ");
  return `${DIRECT_BUY_PRICE_REQUEST_PREFIX} ${label} price list missing for ${params.projectName}${rfqPart} [${params.towerModel}]: ${previewItems}. Please update within ${params.slaDays} business ${
    params.slaDays === 1 ? "day" : "days"
  } (due ${dueDateLabel}).`;
}

export function isPriceRequestNotificationContent(content: string): boolean {
  return content.startsWith(DIRECT_BUY_PRICE_REQUEST_PREFIX);
}

export function stripPriceRequestNotificationPrefix(content: string): string {
  if (!isPriceRequestNotificationContent(content)) return content;
  return content.slice(DIRECT_BUY_PRICE_REQUEST_PREFIX.length).trim();
}

export function filterPriceRequestsForRole(
  requests: DirectBuyPriceRequestSummary[],
  roleId: string | null | undefined,
  isAdmin = false
): DirectBuyPriceRequestSummary[] {
  if (isAdmin || roleId === "director" || roleId === "conversion") {
    return requests;
  }
  if (roleId === "steel") {
    return requests.filter((r) => r.targetRoleId === "steel");
  }
  if (roleId === "flanges") {
    return requests.filter((r) => r.targetRoleId === "flanges");
  }
  if (roleId === "internals") {
    return requests.filter((r) => r.targetRoleId === "internals");
  }
  return [];
}
