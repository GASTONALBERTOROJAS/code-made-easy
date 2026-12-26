import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  dbAssignmentEscalationRuns,
  dbAssignmentEscalationTracker,
  dbConversionProjects,
  dbConversionRfqs,
  dbDirectBuyPriceRequests,
  dbMasterSchedule03Entrega,
  dbProjectLogisticsEvaluations,
  dbProjectLogisticsItems,
  dbProjectTowerProductionSchedules,
  dbUserNotifications,
  dbUsers,
} from "@/db/migrations/schema";
import { computeProjectUrgency } from "@/lib/conversion-urgency";
import {
  buildWeeklyEscalationPlan,
  ESCALATION_MODULE_META,
  ESCALATION_MODULES,
  formatOverdueEscalationNotification,
  formatWeeklyModuleNotification,
  getIsoWeekKey,
  type EscalationCandidateProjectInput,
  type EscalationModuleType,
  type WeeklyEscalationPlan,
} from "@/lib/assignment-escalation";

let escalationSchemaPromise: Promise<void> | null = null;
let weeklyAutoCheckInFlight: Promise<void> | null = null;
let lastCheckedWeekKey: string | null = null;

export async function ensureAssignmentEscalationSchema(): Promise<void> {
  if (!escalationSchemaPromise) {
    escalationSchemaPromise = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "03_entrega"."db_assignment_escalation_runs" (
          "id" text PRIMARY KEY NOT NULL,
          "week_key" text NOT NULL,
          "trigger_mode" text NOT NULL DEFAULT 'automatic',
          "triggered_by" text NOT NULL,
          "projects_evaluated" integer NOT NULL DEFAULT 0,
          "pending_projects_count" integer NOT NULL DEFAULT 0,
          "escalated_projects_count" integer NOT NULL DEFAULT 0,
          "pending_by_module" jsonb NOT NULL DEFAULT '{}'::jsonb,
          "notified_users_count" integer NOT NULL DEFAULT 0,
          "escalated_users_count" integer NOT NULL DEFAULT 0,
          "summary_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
          "created_at" timestamp NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE INDEX IF NOT EXISTS "idx_assignment_escalation_runs_week_mode"
          ON "03_entrega"."db_assignment_escalation_runs" ("week_key", "trigger_mode")
      `);
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS "03_entrega"."db_assignment_escalation_tracker" (
          "id" text PRIMARY KEY NOT NULL,
          "project_key" text NOT NULL,
          "project_name" text NOT NULL,
          "module_type" text NOT NULL,
          "first_detected_at" timestamp NOT NULL DEFAULT now(),
          "last_reminded_at" timestamp,
          "reminder_count" integer NOT NULL DEFAULT 0,
          "escalated_at" timestamp,
          "resolved_at" timestamp,
          "updated_at" timestamp NOT NULL DEFAULT now()
        )
      `);
      await db.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "idx_assignment_escalation_tracker_proj_mod"
          ON "03_entrega"."db_assignment_escalation_tracker" ("project_key", "module_type")
      `);
    })().catch((err) => {
      escalationSchemaPromise = null;
      throw err;
    });
  }
  await escalationSchemaPromise;
}

export interface AssignmentEscalationRunRecord {
  id: string;
  weekKey: string;
  triggerMode: "automatic" | "manual";
  triggeredBy: string;
  projectsEvaluated: number;
  pendingProjectsCount: number;
  escalatedProjectsCount: number;
  pendingByModule: Record<string, number>;
  notifiedUsersCount: number;
  escalatedUsersCount: number;
  createdAt: string;
}

export interface WeeklyEscalationDashboardData {
  currentWeekKey: string;
  alreadyRanThisWeek: boolean;
  plan: WeeklyEscalationPlan;
  recentRuns: AssignmentEscalationRunRecord[];
}

export interface RunWeeklyEscalationResult {
  executed: boolean;
  skippedReason?: string;
  run: AssignmentEscalationRunRecord | null;
  plan: WeeklyEscalationPlan;
}

function normalizeName(v: string | null | undefined): string {
  return (v || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isModuleAssignedStatus(status: string | null | undefined): boolean {
  const s = (status || "").trim().toLowerCase();
  return s === "cubierto" || s === "assigned" || s === "awarded" || s === "completado";
}

function pickEarliestIso(...candidates: Array<string | null | undefined>): string | null {
  let earliestMs = Number.POSITIVE_INFINITY;
  let earliestIso: string | null = null;
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) continue;
    if (parsed.getTime() < earliestMs) {
      earliestMs = parsed.getTime();
      earliestIso = parsed.toISOString();
    }
  }
  return earliestIso;
}

export async function previewWeeklyAssignmentEscalation(
  now: Date = new Date()
): Promise<WeeklyEscalationPlan> {
  await ensureAssignmentEscalationSchema();

  const [
    projects,
    msRows,
    capaSchedules,
    rfqs,
    dbReqs,
    logEvals,
    logItems,
    trackerRows,
  ] = await Promise.all([
    db.select().from(dbConversionProjects),
    db
      .select({
        projectId: dbMasterSchedule03Entrega.projectId,
        projectKey: dbMasterSchedule03Entrega.projectKey,
        projectName: dbMasterSchedule03Entrega.projectName,
      })
      .from(dbMasterSchedule03Entrega),
    db.select().from(dbProjectTowerProductionSchedules),
    db.select().from(dbConversionRfqs),
    db.select().from(dbDirectBuyPriceRequests).catch(() => []),
    db.select().from(dbProjectLogisticsEvaluations),
    db.select().from(dbProjectLogisticsItems),
    db.select().from(dbAssignmentEscalationTracker),
  ]);

  const msByName = new Map<string, { projectId: string | null; projectKey: string | null }>();
  for (const row of msRows) {
    const key = normalizeName(row.projectName);
    if (key && !msByName.has(key)) {
      msByName.set(key, { projectId: row.projectId, projectKey: row.projectKey });
    }
  }

  const activeRfqsByProject = new Map<string, string[]>();
  const awardedRfqProjects = new Set<string>();
  for (const rfq of rfqs) {
    const pKey = normalizeName(rfq.project);
    if (!pKey) continue;
    if (rfq.status === "Adjudicado") {
      awardedRfqProjects.add(pKey);
      continue;
    }
    if (rfq.status !== "Rechazado") {
      const dates = activeRfqsByProject.get(pKey) ?? [];
      if (rfq.date) dates.push(rfq.date);
      if (rfq.createdAt) dates.push(String(rfq.createdAt));
      activeRfqsByProject.set(pKey, dates);
    }
  }

  const pendingDbReqsByProject = new Map<
    string,
    Partial<Record<EscalationModuleType, string[]>>
  >();
  for (const req of dbReqs) {
    if (req.status !== "pending") continue;
    const pKey = normalizeName(req.projectName);
    if (!pKey) continue;
    const mappedMod: EscalationModuleType =
      req.moduleType === "steel"
        ? "steel"
        : req.moduleType === "flanges" || req.moduleType === "door_frames"
        ? "flanges"
        : "internals";
    const entry = pendingDbReqsByProject.get(pKey) ?? {};
    const list = entry[mappedMod] ?? [];
    if (req.createdAt) list.push(new Date(req.createdAt).toISOString());
    entry[mappedMod] = list;
    pendingDbReqsByProject.set(pKey, entry);
  }

  const logItemsByEval = new Map<string, Array<{ pricePerTower: number }>>();
  for (const it of logItems) {
    const arr = logItemsByEval.get(it.evaluationId) ?? [];
    arr.push({ pricePerTower: Number(it.pricePerTower) || 0 });
    logItemsByEval.set(it.evaluationId, arr);
  }

  const logEvalByName = new Map<
    string,
    {
      hasQuotedPrice: boolean;
      createdAt: string | null;
      notifiedAt: string | null;
      updatedAt: string | null;
    }
  >();
  for (const ev of logEvals) {
    const pKey = normalizeName(ev.projectName);
    if (!pKey || pKey === "{nombreproyecto}") continue;
    const items = logItemsByEval.get(ev.id) ?? [];
    const hasQuotedPrice = items.some((i) => i.pricePerTower > 0);
    logEvalByName.set(pKey, {
      hasQuotedPrice,
      createdAt: ev.createdAt ?? null,
      notifiedAt: ev.notifiedAt ?? null,
      updatedAt: ev.updatedAt ?? null,
    });
  }

  const trackerByProjMod = new Map<string, string>();
  for (const tr of trackerRows) {
    if (tr.resolvedAt) continue;
    trackerByProjMod.set(`${tr.projectKey}::${tr.moduleType}`, tr.firstDetectedAt);
  }

  const candidates: EscalationCandidateProjectInput[] = projects.map((p) => {
    const cleanProjName = normalizeName(p.projectName);
    const msData = msByName.get(cleanProjName);
    const matchedCapa = capaSchedules.filter((cs) => {
      const csName = normalizeName(cs.projectName);
      if (
        csName &&
        (csName === cleanProjName ||
          cleanProjName.includes(csName) ||
          csName.includes(cleanProjName))
      ) {
        return true;
      }
      if (msData) {
        if (cs.projectId && (cs.projectId === msData.projectId || cs.projectId === msData.projectKey)) {
          return true;
        }
        if (cs.projectKey && (cs.projectKey === msData.projectKey || cs.projectKey === msData.projectId)) {
          return true;
        }
        if (cs.pspElement && (cs.pspElement === msData.projectId || cs.pspElement === msData.projectKey)) {
          return true;
        }
      }
      return false;
    });

    const exwDates = matchedCapa
      .map((c) => c.firstExwDate)
      .filter((d): d is string => Boolean(d && d.trim().length > 0))
      .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
    const firstExwDate = exwDates[0] ?? null;

    const isCapaAwarded = matchedCapa.some((c) => Boolean(c.isAwarded));
    const isAwardedOrOrdered = isCapaAwarded || awardedRfqProjects.has(cleanProjName);

    const urgency = computeProjectUrgency({
      firstExwDate,
      isAwarded: isAwardedOrOrdered,
      capaStatus: isAwardedOrOrdered ? "awarded" : "active",
      referenceDate: now,
    });

    const rfqDates = activeRfqsByProject.get(cleanProjName) ?? [];
    const dbReqEntry = pendingDbReqsByProject.get(cleanProjName) ?? {};
    const logInfo = logEvalByName.get(cleanProjName) ?? null;

    const hasActiveRfq = rfqDates.length > 0;
    const hasPendingDirectBuyRequest = Object.keys(dbReqEntry).length > 0;
    const hasPendingTowerLogRequest = Boolean(logInfo && !logInfo.hasQuotedPrice);

    const missingModules: EscalationModuleType[] = [];
    if (!isModuleAssignedStatus(p.steelStatus)) missingModules.push("steel");
    if (!isModuleAssignedStatus(p.flangesStatus)) missingModules.push("flanges");
    if (!isModuleAssignedStatus(p.internalsStatus)) missingModules.push("internals");
    if (!logInfo || !logInfo.hasQuotedPrice) missingModules.push("logistics");

    const projectKey = p.id;
    const pendingSinceByModule: Partial<Record<EscalationModuleType, string | null>> = {};
    for (const mod of missingModules) {
      const trackedSince = trackerByProjMod.get(`${projectKey}::${mod}`) ?? null;
      const reqDates = dbReqEntry[mod] ?? [];
      if (mod === "logistics") {
        pendingSinceByModule[mod] = pickEarliestIso(
          trackedSince,
          logInfo?.notifiedAt,
          logInfo?.createdAt,
          ...rfqDates
        );
      } else {
        pendingSinceByModule[mod] = pickEarliestIso(trackedSince, ...reqDates, ...rfqDates);
      }
    }

    return {
      projectKey,
      projectName: p.projectName || "Unnamed Project",
      country: p.installationCountry || p.location || null,
      towerModel: p.towerModel || null,
      qtyTowers: Number(p.qtyTowers) || 1,
      assignedGsm: p.assignedGsm || null,
      isAwardedOrOrdered,
      urgencyLevel: urgency.level,
      daysUntilOi: urgency.daysToOi,
      firstExwDate,
      hasActiveRfq,
      hasPendingDirectBuyRequest,
      hasPendingTowerLogRequest,
      missingModules,
      pendingSinceByModule,
    };
  });

  return buildWeeklyEscalationPlan(candidates, now);
}

export async function listAssignmentEscalationRuns(
  limit = 12
): Promise<AssignmentEscalationRunRecord[]> {
  await ensureAssignmentEscalationSchema();
  const rows = await db
    .select()
    .from(dbAssignmentEscalationRuns)
    .orderBy(desc(dbAssignmentEscalationRuns.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    weekKey: r.weekKey,
    triggerMode: r.triggerMode === "manual" ? "manual" : "automatic",
    triggeredBy: r.triggeredBy,
    projectsEvaluated: Number(r.projectsEvaluated) || 0,
    pendingProjectsCount: Number(r.pendingProjectsCount) || 0,
    escalatedProjectsCount: Number(r.escalatedProjectsCount) || 0,
    pendingByModule: (r.pendingByModule as Record<string, number>) || {},
    notifiedUsersCount: Number(r.notifiedUsersCount) || 0,
    escalatedUsersCount: Number(r.escalatedUsersCount) || 0,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
  }));
}

export async function getWeeklyEscalationDashboard(): Promise<WeeklyEscalationDashboardData> {
  await ensureAssignmentEscalationSchema();
  const currentWeekKey = getIsoWeekKey(new Date());
  const [plan, recentRuns, weekAutomaticRuns] = await Promise.all([
    previewWeeklyAssignmentEscalation(new Date()),
    listAssignmentEscalationRuns(12),
    db
      .select({ id: dbAssignmentEscalationRuns.id })
      .from(dbAssignmentEscalationRuns)
      .where(
        and(
          eq(dbAssignmentEscalationRuns.weekKey, currentWeekKey),
          eq(dbAssignmentEscalationRuns.triggerMode, "automatic")
        )
      )
      .limit(1),
  ]);

  return {
    currentWeekKey,
    alreadyRanThisWeek: weekAutomaticRuns.length > 0,
    plan,
    recentRuns,
  };
}

export async function runWeeklyAssignmentEscalation(options: {
  triggerMode: "automatic" | "manual";
  triggeredBy: string;
}): Promise<RunWeeklyEscalationResult> {
  await ensureAssignmentEscalationSchema();

  const now = new Date();
  const nowIso = now.toISOString();
  const weekKey = getIsoWeekKey(now);

  if (options.triggerMode === "automatic") {
    const existingAuto = await db
      .select({ id: dbAssignmentEscalationRuns.id })
      .from(dbAssignmentEscalationRuns)
      .where(
        and(
          eq(dbAssignmentEscalationRuns.weekKey, weekKey),
          eq(dbAssignmentEscalationRuns.triggerMode, "automatic")
        )
      )
      .limit(1);

    if (existingAuto.length > 0) {
      const plan = await previewWeeklyAssignmentEscalation(now);
      return {
        executed: false,
        skippedReason: `Weekly automatic reminder already dispatched for ${weekKey}.`,
        run: null,
        plan,
      };
    }
  }

  const plan = await previewWeeklyAssignmentEscalation(now);

  // Sync tracker table: create/increment active pending items and mark resolved items no longer pending
  const existingTrackers = await db.select().from(dbAssignmentEscalationTracker);
  const existingMap = new Map(
    existingTrackers.map((t) => [`${t.projectKey}::${t.moduleType}`, t])
  );
  const activePendingKeys = new Set<string>();

  for (const mod of ESCALATION_MODULES) {
    for (const item of plan.digestsByModule[mod].items) {
      const trackKey = `${item.projectKey}::${mod}`;
      activePendingKeys.add(trackKey);
      const existing = existingMap.get(trackKey);
      if (existing) {
        await db
          .update(dbAssignmentEscalationTracker)
          .set({
            projectName: item.projectName,
            lastRemindedAt: nowIso,
            reminderCount: (Number(existing.reminderCount) || 0) + 1,
            escalatedAt: item.requiresEscalation
              ? existing.escalatedAt || nowIso
              : existing.escalatedAt,
            resolvedAt: null,
            updatedAt: nowIso,
          })
          .where(eq(dbAssignmentEscalationTracker.id, existing.id));
      } else {
        await db.insert(dbAssignmentEscalationTracker).values({
          id: crypto.randomUUID(),
          projectKey: item.projectKey,
          projectName: item.projectName,
          moduleType: mod,
          firstDetectedAt: item.pendingSinceIso || nowIso,
          lastRemindedAt: nowIso,
          reminderCount: 1,
          escalatedAt: item.requiresEscalation ? nowIso : null,
          resolvedAt: null,
          updatedAt: nowIso,
        });
      }
    }
  }

  // Resolve any previously tracked open items that are no longer pending
  for (const tr of existingTrackers) {
    if (!tr.resolvedAt && !activePendingKeys.has(`${tr.projectKey}::${tr.moduleType}`)) {
      await db
        .update(dbAssignmentEscalationTracker)
        .set({ resolvedAt: nowIso, updatedAt: nowIso })
        .where(
          and(
            eq(dbAssignmentEscalationTracker.id, tr.id),
            isNull(dbAssignmentEscalationTracker.resolvedAt)
          )
        );
    }
  }

  // Send 100% in-app notifications via db_user_notifications
  const users = await db
    .select({
      id: dbUsers.id,
      name: dbUsers.name,
      roleId: dbUsers.roleId,
      isActive: dbUsers.isActive,
    })
    .from(dbUsers);
  const activeUsers = users.filter((u) => u.isActive !== false);

  const notificationsToInsert: Array<{
    id: string;
    recipientUserId: string;
    recipientRoleId: string;
    authorName: string;
    authorRole: string;
    projectKey: string;
    projectName: string;
    commentContent: string;
    isRead: boolean;
  }> = [];

  const notifiedUserIds = new Set<string>();
  const escalatedUserIds = new Set<string>();

  // 1. Weekly consolidated module reminders to each responsible role
  for (const mod of ESCALATION_MODULES) {
    const digest = plan.digestsByModule[mod];
    if (digest.totalPending === 0) continue;

    const targetRoles = ESCALATION_MODULE_META[mod].targetRoleIds;
    const recipients = activeUsers.filter((u) => targetRoles.includes((u.roleId || "").toLowerCase()));
    if (recipients.length === 0) continue;

    const payload = formatWeeklyModuleNotification(digest, weekKey);
    for (const user of recipients) {
      notifiedUserIds.add(user.id);
      notificationsToInsert.push({
        id: crypto.randomUUID(),
        recipientUserId: user.id,
        recipientRoleId: user.roleId || "conversion",
        authorName: options.triggeredBy,
        authorRole: "VEGA Weekly Escalation",
        projectKey: payload.linkUrl,
        projectName: `${digest.label} (${weekKey})`,
        commentContent: `${payload.title} — ${payload.message}`,
        isRead: false,
      });
    }
  }

  // 2. Automatic >2 weeks escalation to Responsible GSM + Director (VP)
  if (plan.escalatedProjects.length > 0) {
    // 2a. Director / VP receives consolidated escalation of all >2w overdue projects
    const directors = activeUsers.filter((u) => (u.roleId || "").toLowerCase() === "director");
    const directorPayload = formatOverdueEscalationNotification(
      plan.escalatedProjects,
      weekKey,
      "director"
    );
    for (const dir of directors) {
      escalatedUserIds.add(dir.id);
      notificationsToInsert.push({
        id: crypto.randomUUID(),
        recipientUserId: dir.id,
        recipientRoleId: dir.roleId || "director",
        authorName: options.triggeredBy,
        authorRole: "VEGA Escalation (>2w)",
        projectKey: directorPayload.linkUrl,
        projectName: `Overdue Escalation (${weekKey})`,
        commentContent: `${directorPayload.title} — ${directorPayload.message}`,
        isRead: false,
      });
    }

    // 2b. Each Responsible GSM receives escalation for their own >2w overdue projects
    const projectsByGsmUserId = new Map<string, typeof plan.escalatedProjects>();
    const conversionFallbackUsers = activeUsers.filter(
      (u) => (u.roleId || "").toLowerCase() === "conversion"
    );

    for (const proj of plan.escalatedProjects) {
      const gsmNameNorm = normalizeName(proj.assignedGsm);
      const matchedGsm = gsmNameNorm
        ? activeUsers.find((u) => {
            const uName = normalizeName(u.name);
            return uName === gsmNameNorm || uName.includes(gsmNameNorm) || gsmNameNorm.includes(uName);
          })
        : undefined;

      const targetGsmUsers = matchedGsm ? [matchedGsm] : conversionFallbackUsers;
      for (const u of targetGsmUsers) {
        const list = projectsByGsmUserId.get(u.id) ?? [];
        list.push(proj);
        projectsByGsmUserId.set(u.id, list);
      }
    }

    for (const [gsmUserId, gsmProjects] of projectsByGsmUserId.entries()) {
      const gsmUser = activeUsers.find((u) => u.id === gsmUserId);
      escalatedUserIds.add(gsmUserId);
      const gsmPayload = formatOverdueEscalationNotification(gsmProjects, weekKey, "gsm");
      notificationsToInsert.push({
        id: crypto.randomUUID(),
        recipientUserId: gsmUserId,
        recipientRoleId: gsmUser?.roleId || "conversion",
        authorName: options.triggeredBy,
        authorRole: "VEGA Escalation (>2w)",
        projectKey: gsmPayload.linkUrl,
        projectName: `Responsible GSM Escalation (${weekKey})`,
        commentContent: `${gsmPayload.title} — ${gsmPayload.message}`,
        isRead: false,
      });
    }
  }

  if (notificationsToInsert.length > 0) {
    await db.insert(dbUserNotifications).values(notificationsToInsert);
  }

  const pendingByModule: Record<string, number> = {
    steel: plan.digestsByModule.steel.totalPending,
    flanges: plan.digestsByModule.flanges.totalPending,
    internals: plan.digestsByModule.internals.totalPending,
    logistics: plan.digestsByModule.logistics.totalPending,
  };

  const runId = crypto.randomUUID();
  await db.insert(dbAssignmentEscalationRuns).values({
    id: runId,
    weekKey,
    triggerMode: options.triggerMode,
    triggeredBy: options.triggeredBy,
    projectsEvaluated: plan.evaluatedActiveProjects,
    pendingProjectsCount: plan.totalPendingProjects,
    escalatedProjectsCount: plan.totalEscalatedProjects,
    pendingByModule,
    notifiedUsersCount: notifiedUserIds.size,
    escalatedUsersCount: escalatedUserIds.size,
    summaryPayload: {
      topEscalatedProjects: plan.escalatedProjects.slice(0, 10),
    },
  });

  lastCheckedWeekKey = weekKey;

  const runRecord: AssignmentEscalationRunRecord = {
    id: runId,
    weekKey,
    triggerMode: options.triggerMode,
    triggeredBy: options.triggeredBy,
    projectsEvaluated: plan.evaluatedActiveProjects,
    pendingProjectsCount: plan.totalPendingProjects,
    escalatedProjectsCount: plan.totalEscalatedProjects,
    pendingByModule,
    notifiedUsersCount: notifiedUserIds.size,
    escalatedUsersCount: escalatedUserIds.size,
    createdAt: nowIso,
  };

  return {
    executed: true,
    run: runRecord,
    plan,
  };
}

/**
 * Idempotent weekly check invoked safely from server-side notification loads.
 * Guarantees at most one automatic weekly run per ISO calendar week across restarts.
 */
export function triggerWeeklyEscalationCheckIfDue(): void {
  const weekKey = getIsoWeekKey(new Date());
  if (lastCheckedWeekKey === weekKey || weeklyAutoCheckInFlight) {
    return;
  }
  weeklyAutoCheckInFlight = (async () => {
    try {
      await runWeeklyAssignmentEscalation({
        triggerMode: "automatic",
        triggeredBy: "VEGA Weekly Scheduler",
      });
      lastCheckedWeekKey = weekKey;
    } catch (err) {
      console.warn("[assignment-escalation] Weekly auto-check skipped:", err);
    } finally {
      weeklyAutoCheckInFlight = null;
    }
  })();
}
