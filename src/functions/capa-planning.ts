import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { 
  dbProjectTowerProductionSchedules, 
  dbTowerModels
} from "@/db/migrations/schema";
import { eq, or, sql } from "drizzle-orm";

export interface WeeklyProductionEntry {
  col: string;
  cw: number;
  date: string;
  sections: number;
  towerModel?: string | null;
}

export interface CapaProjectScheduleLine {
  id: string;
  projectKey: string | null;
  projectId: string | null;
  projectName: string;
  pspElement: string | null;
  towerModel: string | null;
  supplierName: string;
  ordered?: string | null;
  awards?: string | null;
  isAwarded?: boolean | null;
  isActive?: boolean | null;
  firstExwDate: string | null;
  totalWtg: number | null;
  sectionsPerTower: number | null;
  totalSections: number | null;
  weeklySchedule: WeeklyProductionEntry[];
}

export interface CapaProjectScheduleData {
  id: string;
  projectKey: string | null;
  projectId: string | null;
  projectName: string;
  pspElement: string | null;
  towerModel: string | null;
  supplierName: string;
  ordered?: string | null;
  awards?: string | null;
  isAwarded?: boolean | null;
  isActive?: boolean | null;
  firstExwDate: string | null;
  totalWtg: number | null;
  sectionsPerTower: number | null;
  totalSections: number | null;
  weeklySchedule: WeeklyProductionEntry[] | null;
  lines?: CapaProjectScheduleLine[];
  updatedAt?: string | null;
}

// 1. Ingest/Sync Capa Planning from Excel file (.xlsb or .xlsx)
export const syncCapaPlanningFromFile = createServerFn({ method: "POST" })
  .inputValidator((d: { filePath?: string; fileBase64?: string; fileName?: string }) => d)
  .handler(async ({ data }) => {
    // Dynamic import isolates Node.js server dependencies (Buffer, fs, xlsx) from client bundle
    const { executeCapaPlanningSync } = await import("@/server/capa-planning-sync");
    return executeCapaPlanningSync(data);
  });

// 2. Query Capa Planning Schedule for a specific project (consolidates all matching lines/tower models)
export const getProjectCapaSchedule = createServerFn({ method: "POST" })
  .inputValidator((d: { projectName?: string; projectCode?: string }) => d)
  .handler(async ({ data }): Promise<CapaProjectScheduleData | null> => {
    const { projectName, projectCode } = data;
    if (!projectName && !projectCode) return null;

    const conditions = [];
    if (projectName) {
      const cleanName = projectName.trim();
      conditions.push(sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${cleanName})`);
      conditions.push(sql`${cleanName} ILIKE ('%' || ${dbProjectTowerProductionSchedules.projectName} || '%')`);
      conditions.push(sql`${dbProjectTowerProductionSchedules.projectName} ILIKE ('%' || ${cleanName} || '%')`);
    }
    if (projectCode) {
      const cleanCode = projectCode.trim();
      conditions.push(eq(dbProjectTowerProductionSchedules.projectId, cleanCode));
      conditions.push(eq(dbProjectTowerProductionSchedules.projectKey, cleanCode));
      conditions.push(eq(dbProjectTowerProductionSchedules.pspElement, cleanCode));
      conditions.push(sql`LOWER(${dbProjectTowerProductionSchedules.pspElement}) = LOWER(${cleanCode})`);
    }

    const records = await db
      .select()
      .from(dbProjectTowerProductionSchedules)
      .where(or(...conditions));

    if (records.length === 0) return null;

    // Filter to the best matching set of records
    let matchedRecords = records;
    if (projectName) {
      const clean = projectName.trim().toLowerCase();
      const exact = records.filter((r) => (r.projectName || "").toLowerCase().trim() === clean);
      if (exact.length > 0) {
        matchedRecords = exact;
      }
    }

    // Build line items
    const lines: CapaProjectScheduleLine[] = matchedRecords.map((r) => ({
      id: r.id,
      projectKey: r.projectKey,
      projectId: r.projectId,
      projectName: r.projectName,
      pspElement: r.pspElement,
      towerModel: r.towerModel,
      supplierName: r.supplierName,
      ordered: r.ordered,
      awards: r.awards,
      isAwarded: r.isAwarded ?? false,
      isActive: r.isActive ?? true,
      firstExwDate: r.firstExwDate,
      totalWtg: r.totalWtg,
      sectionsPerTower: r.sectionsPerTower,
      totalSections: r.totalSections,
      weeklySchedule: ((r.weeklySchedule as WeeklyProductionEntry[]) || []).map((w) => ({
        ...w,
        towerModel: r.towerModel,
      })),
    }));

    if (matchedRecords.length === 1) {
      const single = matchedRecords[0];
      return {
        ...single,
        lines,
      };
    }

    // Multi-line consolidation (e.g. Dörphof-Thumby with 3 tower models)
    const suppliers = Array.from(new Set(matchedRecords.map((r) => r.supplierName).filter(Boolean)));
    const supplierName = suppliers.join(" / ") || matchedRecords[0].supplierName;

    const towerModels = Array.from(new Set(matchedRecords.map((r) => r.towerModel).filter(Boolean)));
    const towerModel = towerModels.join(" + ");

    const psps = Array.from(new Set(matchedRecords.map((r) => r.pspElement).filter(Boolean)));
    const pspElement = psps.join(", ") || matchedRecords[0].pspElement;

    const totalWtg = matchedRecords.reduce((sum, r) => sum + (Number(r.totalWtg) || 0), 0);
    const totalSections = matchedRecords.reduce((sum, r) => sum + (Number(r.totalSections) || 0), 0);
    const sectionsPerTower = totalWtg > 0 ? Math.round((totalSections / totalWtg) * 10) / 10 : null;

    const validDates = matchedRecords
      .map((r) => r.firstExwDate)
      .filter((d): d is string => Boolean(d && d.match(/^\d{4}-\d{2}-\d{2}$/)))
      .sort();
    const firstExwDate = validDates[0] || null;

    // Consolidate weekly schedule by date
    const weeklyByDate = new Map<string, WeeklyProductionEntry>();
    for (const rec of matchedRecords) {
      const schedule = (rec.weeklySchedule as WeeklyProductionEntry[]) || [];
      for (const w of schedule) {
        if (!w.date || !w.sections) continue;
        const existing = weeklyByDate.get(w.date);
        if (existing) {
          existing.sections += w.sections;
        } else {
          weeklyByDate.set(w.date, {
            col: w.col,
            cw: w.cw,
            date: w.date,
            sections: w.sections,
          });
        }
      }
    }

    const consolidatedWeekly = Array.from(weeklyByDate.values()).sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );

    return {
      id: matchedRecords[0].id,
      projectKey: matchedRecords[0].projectKey,
      projectId: matchedRecords[0].projectId,
      projectName: matchedRecords[0].projectName,
      pspElement,
      towerModel,
      supplierName,
      firstExwDate,
      totalWtg,
      sectionsPerTower,
      totalSections,
      weeklySchedule: consolidatedWeekly,
      lines,
      updatedAt: matchedRecords[0].updatedAt,
    };
  });

// 2b. Query all Capa Planning Schedules matching a project
export const getProjectCapaSchedules = createServerFn({ method: "POST" })
  .inputValidator((d: { projectName?: string; projectCode?: string }) => d)
  .handler(async ({ data }) => {
    const { projectName, projectCode } = data;
    if (!projectName && !projectCode) return [];

    const conditions = [];
    if (projectName) {
      const cleanName = projectName.trim();
      conditions.push(sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${cleanName})`);
      conditions.push(sql`${cleanName} ILIKE ('%' || ${dbProjectTowerProductionSchedules.projectName} || '%')`);
      conditions.push(sql`${dbProjectTowerProductionSchedules.projectName} ILIKE ('%' || ${cleanName} || '%')`);
    }
    if (projectCode) {
      const cleanCode = projectCode.trim();
      conditions.push(eq(dbProjectTowerProductionSchedules.projectId, cleanCode));
      conditions.push(eq(dbProjectTowerProductionSchedules.projectKey, cleanCode));
      conditions.push(eq(dbProjectTowerProductionSchedules.pspElement, cleanCode));
      conditions.push(sql`LOWER(${dbProjectTowerProductionSchedules.pspElement}) = LOWER(${cleanCode})`);
    }

    return db
      .select()
      .from(dbProjectTowerProductionSchedules)
      .where(or(...conditions));
  });

// 3. Get all tower models catalog
export const getTowerModelsCatalog = createServerFn({ method: "GET" }).handler(async () => {
  return db.select().from(dbTowerModels);
});
