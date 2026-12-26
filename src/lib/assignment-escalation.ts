import type { ProjectUrgencyLevel } from "./conversion-urgency";

export type EscalationModuleType = "steel" | "flanges" | "internals" | "logistics";

export const ESCALATION_MODULES: readonly EscalationModuleType[] = [
  "steel",
  "flanges",
  "internals",
  "logistics",
] as const;

export const WEEKLY_REMINDER_PREFIX = "[WEEKLY_REMINDER]";
export const ESCALATION_2W_PREFIX = "[ESCALATION_2W]";
export const ESCALATION_OVERDUE_DAYS_THRESHOLD = 14; // > 2 weeks pending triggers GSM + Director escalation

export interface EscalationModuleMeta {
  moduleType: EscalationModuleType;
  label: string;
  targetRoleIds: readonly string[];
  targetRoute: string;
}

export const ESCALATION_MODULE_META: Record<EscalationModuleType, EscalationModuleMeta> = {
  steel: {
    moduleType: "steel",
    label: "Steel Plates",
    targetRoleIds: ["steel"],
    targetRoute: "/steel",
  },
  flanges: {
    moduleType: "flanges",
    label: "Flanges & Door Frames",
    targetRoleIds: ["flanges"],
    targetRoute: "/flanges",
  },
  internals: {
    moduleType: "internals",
    label: "Tower Internals",
    targetRoleIds: ["internals"],
    targetRoute: "/internals/pricelists",
  },
  logistics: {
    moduleType: "logistics",
    label: "Tower Logistics (TOWER LOG)",
    targetRoleIds: ["logistics", "conversion"],
    targetRoute: "/portal/logistics",
  },
};

export interface EscalationCandidateProjectInput {
  projectKey: string;
  projectName: string;
  country: string | null;
  towerModel: string | null;
  qtyTowers: number;
  assignedGsm: string | null;
  isAwardedOrOrdered: boolean;
  urgencyLevel: ProjectUrgencyLevel;
  daysUntilOi: number | null;
  firstExwDate: string | null;
  hasActiveRfq: boolean;
  hasPendingDirectBuyRequest: boolean;
  hasPendingTowerLogRequest: boolean;
  missingModules: readonly EscalationModuleType[];
  /** Earliest timestamp (ISO) when each missing module first became pending (from tracker, RFQ, or request). */
  pendingSinceByModule?: Partial<Record<EscalationModuleType, string | null>>;
}

export interface EscalationPendingItem {
  projectKey: string;
  projectName: string;
  country: string | null;
  towerModel: string | null;
  qtyTowers: number;
  assignedGsm: string | null;
  urgencyLevel: ProjectUrgencyLevel;
  daysUntilOi: number | null;
  firstExwDate: string | null;
  inclusionReason: "in_process" | "urgent" | "in_process_and_urgent";
  moduleType: EscalationModuleType;
  pendingSinceIso: string | null;
  pendingDays: number;
  requiresEscalation: boolean;
}

export interface EscalationModuleDigest {
  moduleType: EscalationModuleType;
  label: string;
  targetRoute: string;
  totalPending: number;
  criticalCount: number;
  dueSoonCount: number;
  escalatedCount: number;
  items: EscalationPendingItem[];
}

export interface EscalatedProjectSummary {
  projectKey: string;
  projectName: string;
  assignedGsm: string | null;
  urgencyLevel: ProjectUrgencyLevel;
  daysUntilOi: number | null;
  maxPendingDays: number;
  missingModules: EscalationModuleType[];
}

export interface WeeklyEscalationPlan {
  weekKey: string;
  generatedAtIso: string;
  evaluatedActiveProjects: number;
  totalPendingProjects: number;
  totalEscalatedProjects: number;
  digestsByModule: Record<EscalationModuleType, EscalationModuleDigest>;
  escalatedProjects: EscalatedProjectSummary[];
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const utc = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function computePendingDays(
  pendingSinceIso: string | null | undefined,
  now: Date = new Date()
): number {
  if (!pendingSinceIso) return 0;
  const trimmed = pendingSinceIso.trim();
  if (!trimmed) return 0;
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return 0;
  const diffMs = now.getTime() - parsed.getTime();
  if (diffMs <= 0) return 0;
  return Math.floor(diffMs / 86400000);
}

function urgencyRank(level: ProjectUrgencyLevel): number {
  switch (level) {
    case "critical":
      return 0;
    case "due_soon":
      return 1;
    case "on_track":
      return 2;
    case "no_date":
      return 3;
    case "ordered":
      return 4;
  }
}

/**
 * Evaluates Option A scope strictly:
 * - Active (non-awarded/non-ordered) projects only.
 * - Included ONLY when in-process (active RFQ, pending Direct Buy request, or pending TOWER LOG request)
 *   OR urgent (Critical < 0d or Due Soon 0–29d).
 * - Flags > 14 days (> 2 weeks) pending items for automatic escalation to Responsible GSM & Director (VP).
 */
export function buildWeeklyEscalationPlan(
  candidates: readonly EscalationCandidateProjectInput[],
  now: Date = new Date()
): WeeklyEscalationPlan {
  const digestsByModule: Record<EscalationModuleType, EscalationModuleDigest> = {
    steel: {
      moduleType: "steel",
      label: ESCALATION_MODULE_META.steel.label,
      targetRoute: ESCALATION_MODULE_META.steel.targetRoute,
      totalPending: 0,
      criticalCount: 0,
      dueSoonCount: 0,
      escalatedCount: 0,
      items: [],
    },
    flanges: {
      moduleType: "flanges",
      label: ESCALATION_MODULE_META.flanges.label,
      targetRoute: ESCALATION_MODULE_META.flanges.targetRoute,
      totalPending: 0,
      criticalCount: 0,
      dueSoonCount: 0,
      escalatedCount: 0,
      items: [],
    },
    internals: {
      moduleType: "internals",
      label: ESCALATION_MODULE_META.internals.label,
      targetRoute: ESCALATION_MODULE_META.internals.targetRoute,
      totalPending: 0,
      criticalCount: 0,
      dueSoonCount: 0,
      escalatedCount: 0,
      items: [],
    },
    logistics: {
      moduleType: "logistics",
      label: ESCALATION_MODULE_META.logistics.label,
      targetRoute: ESCALATION_MODULE_META.logistics.targetRoute,
      totalPending: 0,
      criticalCount: 0,
      dueSoonCount: 0,
      escalatedCount: 0,
      items: [],
    },
  };

  let evaluatedActiveProjects = 0;
  const pendingProjectKeys = new Set<string>();
  const escalatedMap = new Map<string, EscalatedProjectSummary>();

  for (const proj of candidates) {
    if (proj.isAwardedOrOrdered || proj.urgencyLevel === "ordered") {
      continue;
    }
    evaluatedActiveProjects++;

    const inProcess =
      proj.hasActiveRfq || proj.hasPendingDirectBuyRequest || proj.hasPendingTowerLogRequest;
    const isUrgent = proj.urgencyLevel === "critical" || proj.urgencyLevel === "due_soon";
    if (!inProcess && !isUrgent) {
      continue;
    }

    const uniqueModules = Array.from(new Set(proj.missingModules)).filter((m) =>
      ESCALATION_MODULES.includes(m)
    );
    if (uniqueModules.length === 0) {
      continue;
    }

    const inclusionReason: EscalationPendingItem["inclusionReason"] =
      inProcess && isUrgent
        ? "in_process_and_urgent"
        : inProcess
        ? "in_process"
        : "urgent";

    pendingProjectKeys.add(proj.projectKey);

    for (const moduleType of uniqueModules) {
      const pendingSinceIso = proj.pendingSinceByModule?.[moduleType] ?? null;
      const pendingDays = computePendingDays(pendingSinceIso, now);
      const requiresEscalation = pendingDays > ESCALATION_OVERDUE_DAYS_THRESHOLD;

      const item: EscalationPendingItem = {
        projectKey: proj.projectKey,
        projectName: proj.projectName,
        country: proj.country,
        towerModel: proj.towerModel,
        qtyTowers: proj.qtyTowers,
        assignedGsm: proj.assignedGsm,
        urgencyLevel: proj.urgencyLevel,
        daysUntilOi: proj.daysUntilOi,
        firstExwDate: proj.firstExwDate,
        inclusionReason,
        moduleType,
        pendingSinceIso,
        pendingDays,
        requiresEscalation,
      };

      const digest = digestsByModule[moduleType];
      digest.items.push(item);
      digest.totalPending++;
      if (proj.urgencyLevel === "critical") digest.criticalCount++;
      if (proj.urgencyLevel === "due_soon") digest.dueSoonCount++;
      if (requiresEscalation) {
        digest.escalatedCount++;
        const existingEsc = escalatedMap.get(proj.projectKey);
        if (existingEsc) {
          if (!existingEsc.missingModules.includes(moduleType)) {
            existingEsc.missingModules.push(moduleType);
          }
          existingEsc.maxPendingDays = Math.max(existingEsc.maxPendingDays, pendingDays);
        } else {
          escalatedMap.set(proj.projectKey, {
            projectKey: proj.projectKey,
            projectName: proj.projectName,
            assignedGsm: proj.assignedGsm,
            urgencyLevel: proj.urgencyLevel,
            daysUntilOi: proj.daysUntilOi,
            maxPendingDays: pendingDays,
            missingModules: [moduleType],
          });
        }
      }
    }
  }

  for (const mod of ESCALATION_MODULES) {
    digestsByModule[mod].items.sort((a, b) => {
      if (a.requiresEscalation !== b.requiresEscalation) {
        return a.requiresEscalation ? -1 : 1;
      }
      const rankDiff = urgencyRank(a.urgencyLevel) - urgencyRank(b.urgencyLevel);
      if (rankDiff !== 0) return rankDiff;
      const aOi = a.daysUntilOi ?? Number.POSITIVE_INFINITY;
      const bOi = b.daysUntilOi ?? Number.POSITIVE_INFINITY;
      if (aOi !== bOi) return aOi - bOi;
      return b.pendingDays - a.pendingDays;
    });
  }

  const escalatedProjects = Array.from(escalatedMap.values()).sort((a, b) => {
    const rankDiff = urgencyRank(a.urgencyLevel) - urgencyRank(b.urgencyLevel);
    if (rankDiff !== 0) return rankDiff;
    return b.maxPendingDays - a.maxPendingDays;
  });

  return {
    weekKey: getIsoWeekKey(now),
    generatedAtIso: now.toISOString(),
    evaluatedActiveProjects,
    totalPendingProjects: pendingProjectKeys.size,
    totalEscalatedProjects: escalatedProjects.length,
    digestsByModule,
    escalatedProjects,
  };
}

export function formatWeeklyModuleNotification(
  digest: EscalationModuleDigest,
  weekKey: string
): { title: string; message: string; linkUrl: string } {
  const topNames = digest.items
    .slice(0, 5)
    .map((it) => {
      const tag = it.requiresEscalation
        ? ` (${it.pendingDays}d overdue)`
        : it.urgencyLevel === "critical"
        ? " (Critical)"
        : it.urgencyLevel === "due_soon"
        ? " (Due Soon)"
        : "";
      return `${it.projectName}${tag}`;
    })
    .join(", ");
  const extraCount = Math.max(0, digest.items.length - 5);
  const extraSuffix = extraCount > 0 ? ` +${extraCount} more` : "";

  const title = `${WEEKLY_REMINDER_PREFIX} ${digest.label}: ${digest.totalPending} pending assignment${digest.totalPending === 1 ? "" : "s"} (${weekKey})`;
  const message = `Weekly reminder (${weekKey}): ${digest.totalPending} active in-process/urgent project(s) still require ${digest.label} assignment (${digest.criticalCount} Critical, ${digest.dueSoonCount} Due Soon, ${digest.escalatedCount} >2w overdue). Projects: ${topNames}${extraSuffix}.`;

  return {
    title,
    message,
    linkUrl: digest.targetRoute,
  };
}

export function formatOverdueEscalationNotification(
  projects: readonly EscalatedProjectSummary[],
  weekKey: string,
  recipientKind: "gsm" | "director"
): { title: string; message: string; linkUrl: string } {
  const topLines = projects
    .slice(0, 6)
    .map((p) => {
      const mods = p.missingModules.map((m) => ESCALATION_MODULE_META[m].label).join(" + ");
      return `${p.projectName} [${mods}, ${p.maxPendingDays}d pending]`;
    })
    .join("; ");
  const extraCount = Math.max(0, projects.length - 6);
  const extraSuffix = extraCount > 0 ? ` (+${extraCount} more)` : "";
  const audienceLabel = recipientKind === "director" ? "Director / VP" : "Responsible GSM";

  return {
    title: `${ESCALATION_2W_PREFIX} ${projects.length} project${projects.length === 1 ? "" : "s"} >2 weeks overdue (${weekKey})`,
    message: `Escalation to ${audienceLabel} (${weekKey}): Direct Buy / TOWER LOG assignment has remained incomplete for more than 2 weeks on ${projects.length} project(s): ${topLines}${extraSuffix}.`,
    linkUrl: "/conversion/projects",
  };
}
