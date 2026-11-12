import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { 
  dbProjectTowerProductionSchedules, 
  dbTowerModels, 
  dbMasterSchedule03Entrega,
  dbConversionProjects
} from "@/db/migrations/schema";
import { eq, or, sql } from "drizzle-orm";
import * as XLSX from "xlsx";
import * as fs from "fs";

// Canonical mapping from Capa Planning Col B to Master Schedule / ERP exact supplier names
export const CAPA_TO_MS_SUPPLIERS: Record<string, string> = {
  "Ates Celik_TUR": "Ates Celik",
  "Baltic_POL": "BALTIC OPERATOR",
  "CS Wind OFF_PRT": "CSWIND Portugal OFFSHORE",
  "CS Wind ON_PRT": "CSWIND Portugal ONSHORE",
  "CS Wind_CHN": "CSWind China",
  "CS Wind_TUR": "CSWind Turkey",
  "CS Wind_USA": "CSWIND USA",
  "CS Wind_VNM": "CSWind Vietnam",
  "Cimtas_Gemlik_TUR": "Cimtas Gemlik",
  "Cimtas_Gölcük_TUR": "Cimtas Go",
  "Dajin_CHN": "Dajin",
  "Dongkuk_KOR": "Dongkuk",
  "Eiffage_ESP": "EIFFAGE",
  "Emek_GRC": "Emek",
  "GRI Calvino_ARG": "GRI Calvino",
  "GRI Galicia_ESP": "GRI Galicia",
  "GRI_USA": "GRI USA",
  "Gesbey_TUR": "Gesbey",
  "Haizea TecnoAranda_ESP": "HAIZEA TECNO ARANDA",
  "KGW_DEU": "KGW",
  "Kenertec_IDN": "Kenertec",
  "Marmen_CAN": "Marmen",
  "Marmen_USA": "Marmen_USA",
  "Martifer_PRT": "Martifer",
  "Pugliese_ITA": "Pugliese",
  "SMB_DEU": "SMB",
  "Siag_CZE": "Siag Czech Republic",
  "Siag_DEU": "SIAG Germany",
  "Steel Tower Supplier": "Steel TowerInstallation",
  "TSP_CHN": "TSP",
  "Ventower_USA": "Ventower",
  "Welcon_DNK": "WELCON",
  "Windar_Asturias_ESP": "WINDAR AVILES",
  "Windar_Linares_ESP": "Windar Lin",
  "Windar_POL": "WINDAR Poland",
};

export function normalizeCapaSupplier(rawSupplier?: string | null): string {
  if (!rawSupplier) return "—";
  const trimmed = rawSupplier.trim();
  if (CAPA_TO_MS_SUPPLIERS[trimmed]) {
    return CAPA_TO_MS_SUPPLIERS[trimmed];
  }
  return trimmed.replace(/_[A-Z]{3}$/, "").trim();
}

export function excelSerialToDateString(serial: any): string | null {
  if (typeof serial !== "number" || isNaN(serial) || serial <= 0) {
    if (typeof serial === "string" && serial.match(/^\d{4}-\d{2}-\d{2}$/)) return serial;
    return null;
  }
  const utc_days = Math.floor(serial - 25569);
  const utc_value = utc_days * 86400;
  const date_info = new Date(utc_value * 1000);
  return date_info.toISOString().split("T")[0];
}

function colToIdx(col: string): number {
  let idx = 0;
  for (let i = 0; i < col.length; i++) {
    idx = idx * 26 + (col.charCodeAt(i) - 64);
  }
  return idx - 1;
}

function idxToCol(idx: number): string {
  let col = "";
  idx++;
  while (idx > 0) {
    const rem = (idx - 1) % 26;
    col = String.fromCharCode(65 + rem) + col;
    idx = Math.floor((idx - 1) / 26);
  }
  return col;
}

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
  totalWtg: number;
  sectionsPerTower: number;
  totalSections: number;
  weeklySchedule: WeeklyProductionEntry[];
  updatedAt?: string | null;
}

// 1. Core Ingest/Sync logic
export async function executeCapaPlanningSync(data: { filePath?: string; fileBase64?: string; fileName?: string }) {
  let wb: XLSX.WorkBook;

  if (data.fileBase64) {
    const buffer = Buffer.from(data.fileBase64, "base64");
    wb = XLSX.read(buffer, { type: "buffer", sheets: ["Planning"], cellFormula: false, cellHTML: false });
  } else {
    const targetPath = data.filePath || "C:/Users/RojasG1/OneDrive - Nordex SE/Desktop/Capa_Planung_MS11.xlsb";
    if (!fs.existsSync(targetPath)) {
      throw new Error(`Capa Planning file not found at: ${targetPath}`);
    }
    const buffer = fs.readFileSync(targetPath);
    wb = XLSX.read(buffer, { type: "buffer", sheets: ["Planning"], cellFormula: false, cellHTML: false });
  }

  const ws = wb.Sheets["Planning"];
  if (!ws) {
    throw new Error("Sheet 'Planning' was not found in the Capa Planning workbook.");
  }

  // Read Master Schedule for mapping
  const msProjects = await db.select({
    projectId: dbMasterSchedule03Entrega.projectId,
    projectName: dbMasterSchedule03Entrega.projectName,
    projectKey: dbMasterSchedule03Entrega.projectKey,
    towerManufacturer: dbMasterSchedule03Entrega.towerManufacturer,
  }).from(dbMasterSchedule03Entrega);

  const msByName = new Map<string, typeof msProjects[0]>();
  const msByCode = new Map<string, typeof msProjects[0]>();
  msProjects.forEach((p) => {
    if (p.projectName) msByName.set(p.projectName.toLowerCase().trim(), p);
    if (p.projectId) msByCode.set(String(p.projectId).toLowerCase().trim(), p);
    if (p.projectKey) msByCode.set(p.projectKey.toLowerCase().trim(), p);
  });

  // Calendar column definitions from AH to II
  const startCol = colToIdx("AH");
  const endCol = colToIdx("II");
  const calendarHeaders: Array<{ colIdx: number; colLetter: string; cw: number; dateStr: string }> = [];

  for (let c = startCol; c <= endCol; c++) {
    const colLetter = idxToCol(c);
    const cw = Number(ws[colLetter + "5"]?.v) || 0;
    const serial = ws[colLetter + "6"]?.v;
    const dateStr = excelSerialToDateString(serial) || "";
    calendarHeaders.push({ colIdx: c, colLetter, cw, dateStr });
  }

  const towerModelsMap = new Map<string, number>();
  const scheduleRecords: Array<{
    id: string;
    projectKey: string | null;
    projectId: string | null;
    projectName: string;
    pspElement: string | null;
    towerModel: string | null;
    supplierName: string;
    firstExwDate: string | null;
    totalWtg: number;
    sectionsPerTower: number;
    totalSections: number;
    weeklySchedule: WeeklyProductionEntry[];
  }> = [];

  // Scan rows from 7 to 1300
  for (let r = 7; r <= 1300; r++) {
    const rawProject = ws["F" + r]?.v;
    if (!rawProject) continue;
    const projectName = String(rawProject).trim();

    // Skip summary / aggregated lines
    if (["delta", "capa total", "all projects", "Project", "sections to be ordered", "sections already ordered", "capa available", "capa ordered towers"].includes(projectName)) {
      continue;
    }

    const rawTower = ws["L" + r]?.v;
    const rawPsp = ws["M" + r]?.v;
    const rawExw = ws["U" + r]?.v;
    const rawSupplier = ws["B" + r]?.v;
    const rawProjectCode = ws["D" + r]?.v;
    const rawWtg = ws["X" + r]?.v;
    const rawSecPerTower = ws["Y" + r]?.v;
    const rawSections = ws["Z" + r]?.v;

    const towerModel = rawTower ? String(rawTower).trim() : null;
    const pspElement = rawPsp ? String(rawPsp).trim() : null;
    const projectCode = rawProjectCode ? String(rawProjectCode).trim() : null;
    const supplierName = normalizeCapaSupplier(rawSupplier ? String(rawSupplier) : null);
    const firstExwDate = excelSerialToDateString(rawExw);

    const totalWtg = Number(rawWtg) || 0;
    const sectionsPerTower = Number(rawSecPerTower) || 0;
    const totalSections = Number(rawSections) || 0;

    if (towerModel && sectionsPerTower > 0) {
      towerModelsMap.set(towerModel, sectionsPerTower);
    }

    // Collect weekly schedule entries
    const weeklySchedule: WeeklyProductionEntry[] = [];
    calendarHeaders.forEach((ch) => {
      const val = ws[ch.colLetter + r]?.v;
      if (typeof val === "number" && val > 0) {
        weeklySchedule.push({
          col: ch.colLetter,
          cw: ch.cw,
          date: ch.dateStr,
          sections: val,
        });
      }
    });

    // Match against Master Schedule
    const match = msByName.get(projectName.toLowerCase()) || 
      (projectCode ? msByCode.get(projectCode.toLowerCase()) : null) ||
      (pspElement ? msByCode.get(pspElement.toLowerCase()) : null);

    const projectKey = match?.projectKey || projectCode || projectName;
    const projectId = match?.projectId || projectCode;

    scheduleRecords.push({
      id: crypto.randomUUID(),
      projectKey: projectKey || null,
      projectId: projectId ? String(projectId) : null,
      projectName,
      pspElement,
      towerModel,
      supplierName,
      firstExwDate,
      totalWtg,
      sectionsPerTower,
      totalSections,
      weeklySchedule,
    });
  }

  // Persist Tower Models Catalog
  for (const [model, count] of towerModelsMap.entries()) {
    await db
      .insert(dbTowerModels)
      .values({
        towerModel: model,
        sectionsCount: count,
      })
      .onConflictDoUpdate({
        target: dbTowerModels.towerModel,
        set: {
          sectionsCount: count,
          updatedAt: new Date().toISOString(),
        },
      });
  }

  // Persist Project Schedules (clean replacement)
  await db.delete(dbProjectTowerProductionSchedules);
  if (scheduleRecords.length > 0) {
    // Chunk inserts in batches of 100
    const batchSize = 100;
    for (let i = 0; i < scheduleRecords.length; i += batchSize) {
      const batch = scheduleRecords.slice(i, i + batchSize);
      await db.insert(dbProjectTowerProductionSchedules).values(batch);
    }
  }

  return {
    success: true,
    projectsSynced: scheduleRecords.length,
    towerModelsCataloged: towerModelsMap.size,
  };
}

// 1. Ingest/Sync Capa Planning from Excel file (.xlsb or .xlsx)
export const syncCapaPlanningFromFile = createServerFn({ method: "POST" })
  .inputValidator((d: { filePath?: string; fileBase64?: string; fileName?: string }) => d)
  .handler(async ({ data }) => {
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
