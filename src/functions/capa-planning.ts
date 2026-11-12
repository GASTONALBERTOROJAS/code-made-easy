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
}

export interface CapaProjectScheduleData {
  id: string;
  projectKey: string | null;
  projectId: string | null;
  projectName: string;
  pspElement: string | null;
  towerModel: string | null;
  supplierName: string;
  firstExwDate: string | null;
  totalWtg: number | null;
  sectionsPerTower: number | null;
  totalSections: number | null;
  weeklySchedule: WeeklyProductionEntry[] | null;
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

// 2. Query Capa Planning Schedule for a specific project
export const getProjectCapaSchedule = createServerFn({ method: "POST" })
  .inputValidator((d: { projectName?: string; projectCode?: string }) => d)
  .handler(async ({ data }) => {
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
      .where(or(...conditions))
      .limit(1);

    if (records.length === 0) return null;
    return records[0];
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
