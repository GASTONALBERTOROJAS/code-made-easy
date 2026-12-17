export type OverrideComponentType =
  | "steel"
  | "flanges"
  | "door_frames"
  | "internals";

export type OverrideReviewStatus = "pending" | "approved" | "rejected";

export interface OverrideSnapshotInput {
  provider?: string | null;
  contract?: string | null;
  incoterm?: string | null;
}

export interface OverrideNotificationSummary {
  id: string;
  projectId: string;
  projectName?: string | null;
  rfqId?: string | null;
  manufacturerName?: string | null;
  componentType: OverrideComponentType;
  originalContractId?: string | null;
  overriddenContractId: string;
  changeSummary?: string | null;
  status: OverrideReviewStatus;
  changedBy?: string | null;
  reason?: string | null;
  createdAt?: string | null;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
}

export const RFQ_OVERRIDE_NOTIFICATION_PREFIX = "[RFQ_OVERRIDE]";

export function getTargetRoleForOverrideComponent(
  componentType: OverrideComponentType,
): "steel" | "flanges" | "internals" {
  switch (componentType) {
    case "steel":
      return "steel";
    case "flanges":
    case "door_frames":
      return "flanges";
    case "internals":
      return "internals";
  }
}

export function getOverrideComponentLabel(
  componentType: OverrideComponentType,
): string {
  switch (componentType) {
    case "steel":
      return "Steel";
    case "flanges":
      return "Flanges";
    case "door_frames":
      return "Door Frames";
    case "internals":
      return "Internals";
  }
}

export function formatContractSnapshotSummary(
  input: OverrideSnapshotInput,
): string {
  const provider = (input.provider || "").trim();
  const contract = (input.contract || "").trim();
  const incoterm = (input.incoterm || "").trim();

  const mainParts: string[] = [];
  if (provider) mainParts.push(provider);
  if (contract && contract.toLowerCase() !== provider.toLowerCase()) {
    mainParts.push(contract);
  }

  const base = mainParts.length > 0 ? mainParts.join(" · ") : "Unassigned";
  return incoterm ? `${base} (${incoterm})` : base;
}

export function buildOverrideChangeSummary(
  before: OverrideSnapshotInput,
  after: OverrideSnapshotInput,
): string | null {
  const beforeSummary = formatContractSnapshotSummary(before);
  const afterSummary = formatContractSnapshotSummary(after);
  if (beforeSummary === afterSummary) {
    return null;
  }
  return `${beforeSummary} → ${afterSummary}`;
}

export function formatOverrideNotificationContent(params: {
  componentType: OverrideComponentType;
  rfqId: string;
  manufacturerName: string;
  originalSummary: string;
  finalSummary: string;
  reason: string;
}): string {
  const label = getOverrideComponentLabel(params.componentType);
  const mfrPart = params.manufacturerName ? ` (${params.manufacturerName})` : "";
  return `${RFQ_OVERRIDE_NOTIFICATION_PREFIX} ${label} modified in ${params.rfqId}${mfrPart}: ${params.originalSummary} → ${params.finalSummary}. Reason: ${params.reason}`;
}

export function isOverrideNotificationContent(content: string): boolean {
  return content.startsWith(RFQ_OVERRIDE_NOTIFICATION_PREFIX);
}

export function stripOverrideNotificationPrefix(content: string): string {
  if (!isOverrideNotificationContent(content)) return content;
  return content.slice(RFQ_OVERRIDE_NOTIFICATION_PREFIX.length).trim();
}

export function filterOverridesForRole(
  overrides: OverrideNotificationSummary[],
  roleId: string | null | undefined,
  isAdmin = false,
): OverrideNotificationSummary[] {
  if (isAdmin || roleId === "director" || roleId === "conversion") {
    return overrides;
  }
  if (roleId === "steel") {
    return overrides.filter((o) => o.componentType === "steel");
  }
  if (roleId === "flanges") {
    return overrides.filter(
      (o) => o.componentType === "flanges" || o.componentType === "door_frames",
    );
  }
  if (roleId === "internals") {
    return overrides.filter((o) => o.componentType === "internals");
  }
  return [];
}
