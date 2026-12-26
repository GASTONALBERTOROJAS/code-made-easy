import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { db } from "@/db";
import { 
  dbProjectLogisticsEvaluations, 
  dbProjectLogisticsItems, 
  dbConversionProjects,
  dbConversionRfqs,
  dbMasterSchedule03Entrega,
  dbProjectTowerProductionSchedules
} from "@/db/migrations/schema";
import { eq, desc, or, sql } from "drizzle-orm";
import { sendMailWithFallback } from "@/server/mailer";
import {
  mergeLogisticsSupplierNames,
  OFFICIAL_LOGISTICS_TEAM_RECIPIENTS,
} from "@/lib/rfq-dispatch-mode";
import {
  dispatchTowerLogisticsRequestServer,
  ensureLogisticsRfqRoutingSchema,
  listTowerLogisticsRequestsServer,
  type DispatchTowerLogisticsResult,
  type TowerLogisticsItemSummary,
  type TowerLogisticsRequestSummary,
} from "@/server/tower-logistics-service";

export type {
  DispatchTowerLogisticsResult,
  TowerLogisticsItemSummary,
  TowerLogisticsRequestSummary,
};

export interface LogisticsItemData {
  id?: string;
  supplierName: string;
  pol: string;
  transportMode: string;
  comment: string;
  preRun: number;
  portOpsOrigin: number;
  mainRun: number;
  co2Tax: number;
  bunkerHedging: number;
  demurrage: number;
  extrasCogh: number;
  vesselDischarge: number;
  finalRun: number;
  pod: string;
  pricePerTower?: number;
  projectTotal?: number;
  sortOrder?: number;
}

export interface LogisticsEvaluationData {
  id: string;
  projectId?: string | null;
  projectCode: string;
  projectName: string;
  projectSize: number;
  towerType: string;
  qtySections: number;
  towerSize: string;
  currency: string;
  exchangeRateToEur: number;
  quarter: string;
  towerCategory: string;
  status: string;
  notifiedAt?: string | null;
  completedAt?: string | null;
  country?: string;
  towerManufacturer?: string;
  firstExwDate?: string;
  items: LogisticsItemData[];
}

const DEFAULT_SUPPLIERS = [
  "KGW_DEU",
  "SMB_DEU",
  "Siag_DEU",
  "Welcon_DNK",
  "Windar_POL",
  "GP Baltic_POL",
  "Titan Wind",
  "GRI Towers",
  "Haizea Wind"
];

// Helper: Calculate item totals
export function calculateLogisticsItemTotals(item: LogisticsItemData, projectSize: number) {
  const pricePerTower = 
    (Number(item.preRun) || 0) +
    (Number(item.portOpsOrigin) || 0) +
    (Number(item.mainRun) || 0) +
    (Number(item.co2Tax) || 0) +
    (Number(item.bunkerHedging) || 0) +
    (Number(item.demurrage) || 0) +
    (Number(item.extrasCogh) || 0) +
    (Number(item.vesselDischarge) || 0) +
    (Number(item.finalRun) || 0);

  const projectTotal = pricePerTower * (projectSize > 0 ? projectSize : 1);
  return { pricePerTower, projectTotal };
}

// 1. Get all logistics evaluations and projects available
export const getLogisticsProjects = createServerFn({ method: "GET" }).handler(async () => {
  await ensureLogisticsRfqRoutingSchema();
  const [evaluations, convProjects, masterSchedules] = await Promise.all([
    db.select().from(dbProjectLogisticsEvaluations).orderBy(desc(dbProjectLogisticsEvaluations.updatedAt)),
    db.select().from(dbConversionProjects),
    db.select({
      projectId: dbMasterSchedule03Entrega.projectId,
      projectName: dbMasterSchedule03Entrega.projectName,
    }).from(dbMasterSchedule03Entrega),
  ]);

  const msMap = new Map<string, string>();
  masterSchedules.forEach((ms) => {
    if (ms.projectName && ms.projectId) {
      msMap.set(ms.projectName.toLowerCase(), ms.projectId);
    }
  });

  // Combine unique projects from evaluations and conversions
  const projectList: Array<{
    projectCode: string;
    projectName: string;
    projectSize: number;
    towerType: string;
    status: string;
    quarter: string;
    evaluationId?: string;
  }> = [];

  evaluations.forEach((ev) => {
    const sapCode = msMap.get((ev.projectName || "").toLowerCase()) || ev.projectCode || ev.projectName || "PRJ";
    projectList.push({
      projectCode: sapCode,
      projectName: ev.projectName || "Unnamed Project",
      projectSize: Number(ev.projectSize) || 1,
      towerType: ev.towerType || "TS-Standard",
      status: ev.status || "Pendiente",
      quarter: ev.quarter || "Q2 2027",
      evaluationId: ev.id,
    });
  });

  convProjects.forEach((cp) => {
    const pName = cp.projectName || "Unnamed Project";
    const sapCode = msMap.get(pName.toLowerCase()) || cp.id;
    if (!projectList.some((p) => p.projectName === pName)) {
      projectList.push({
        projectCode: sapCode,
        projectName: pName,
        projectSize: Number(cp.qtyTowers) || 1,
        towerType: cp.towerModel || "TS-Standard",
        status: "Pendiente",
        quarter: "Q2 2027",
      });
    }
  });

  return { projectList, evaluations };
});

// 2. Get or initialize evaluation for a specific project
export const getLogisticsEvaluationByProject = createServerFn({ method: "POST" })
  .inputValidator((d: { projectCode: string; projectName?: string }) => d)
  .handler(async ({ data }) => {
    await ensureLogisticsRfqRoutingSchema();
    const { projectCode, projectName } = data;

    // Look up exact SAP Project ID (Project_ID) from Master Schedule
    const targetProject = projectName || projectCode;
    const msQuery = await db
      .select({
        projectId: dbMasterSchedule03Entrega.projectId,
        projectName: dbMasterSchedule03Entrega.projectName,
        country: dbMasterSchedule03Entrega.country,
        towerManufacturer: dbMasterSchedule03Entrega.towerManufacturer,
        wtgTotal: dbMasterSchedule03Entrega.wtgTotal,
        fullTower: dbMasterSchedule03Entrega.fullTower,
      })
      .from(dbMasterSchedule03Entrega)
      .where(
        or(
          eq(dbMasterSchedule03Entrega.projectName, targetProject),
          eq(dbMasterSchedule03Entrega.projectKey, targetProject),
          eq(dbMasterSchedule03Entrega.projectId, targetProject),
          ...(projectName ? [eq(dbMasterSchedule03Entrega.projectName, projectName)] : []),
          ...(projectCode ? [eq(dbMasterSchedule03Entrega.projectId, projectCode), eq(dbMasterSchedule03Entrega.projectName, projectCode)] : [])
        )
      )
      .limit(1);

    const msRecord = msQuery[0];
    const sapProjectCode = msRecord?.projectId || projectCode;
    const resolvedProjectName = msRecord?.projectName || projectName || targetProject;

    // Search existing evaluation
    const existing = await db
      .select()
      .from(dbProjectLogisticsEvaluations)
      .where(
        or(
          eq(dbProjectLogisticsEvaluations.projectCode, projectCode),
          eq(dbProjectLogisticsEvaluations.projectCode, sapProjectCode),
          eq(dbProjectLogisticsEvaluations.projectName, resolvedProjectName)
        )
      )
      .limit(1);

    let evaluation = existing[0];

    if (evaluation && sapProjectCode && evaluation.projectCode !== sapProjectCode) {
      await db
        .update(dbProjectLogisticsEvaluations)
        .set({ projectCode: sapProjectCode, projectName: resolvedProjectName })
        .where(eq(dbProjectLogisticsEvaluations.id, evaluation.id));
      evaluation.projectCode = sapProjectCode;
      evaluation.projectName = resolvedProjectName;
    }

    // Fetch tower manufacturers associated with this project from RFQs
    const rfqs = await db
      .select({
        manufacturerName: dbConversionRfqs.manufacturerName,
      })
      .from(dbConversionRfqs)
      .where(
        or(
          eq(dbConversionRfqs.project, targetProject),
          eq(dbConversionRfqs.project, resolvedProjectName),
          eq(dbConversionRfqs.project, sapProjectCode),
          eq(dbConversionRfqs.project, projectCode)
        )
      );

    const projectSuppliers = Array.from(
      new Set(
        rfqs
          .map((r) => r.manufacturerName?.trim())
          .filter((name): name is string => Boolean(name && name.length > 0))
      )
    );

    // Find metadata from conversion projects
    const convProj = (
      await db
        .select()
        .from(dbConversionProjects)
        .where(
          or(
            eq(dbConversionProjects.projectName, resolvedProjectName),
            eq(dbConversionProjects.projectName, targetProject)
          )
        )
        .limit(1)
    )[0];

    // Query Capa Planning schedule to get firstExwDate, towerModel, sections
    const capaSchedule = (
      await db
        .select()
        .from(dbProjectTowerProductionSchedules)
        .where(
          or(
            sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${resolvedProjectName})`,
            sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${targetProject})`,
            eq(dbProjectTowerProductionSchedules.projectId, sapProjectCode),
            eq(dbProjectTowerProductionSchedules.projectKey, targetProject),
            eq(dbProjectTowerProductionSchedules.pspElement, targetProject),
            ...(projectCode ? [eq(dbProjectTowerProductionSchedules.projectId, projectCode)] : [])
          )
        )
        .limit(1)
    )[0];

    const resolvedCountry = msRecord?.country || convProj?.installationCountry || convProj?.location || "—";
    const resolvedTowerManufacturer = projectSuppliers.length > 0
      ? projectSuppliers.join(", ")
      : (capaSchedule?.supplierName || msRecord?.towerManufacturer || "—");
    const resolvedTowerModel = convProj?.towerModel || capaSchedule?.towerModel || msRecord?.fullTower || "TS125-04";
    const resolvedFirstExw = capaSchedule?.firstExwDate || "—";
    const resolvedQtySections = Number(capaSchedule?.sectionsPerTower) || 6;

    if (!evaluation) {
      const newId = crypto.randomUUID();
      const projectSize = Number(convProj?.qtyTowers) || Number(msRecord?.wtgTotal) || Number(capaSchedule?.totalWtg) || 1;
      const towerType = resolvedTowerModel;

      const newEval = {
        id: newId,
        projectId: convProj?.id || null,
        projectCode: sapProjectCode,
        projectName: resolvedProjectName,
        projectSize,
        towerType,
        qtySections: resolvedQtySections,
        towerSize: "Standard",
        currency: "EUR",
        exchangeRateToEur: 1.0,
        quarter: "Q2 2027",
        towerCategory: "Standard",
        status: "Pendiente",
        notifiedAt: null,
        completedAt: null,
      };

      await db.insert(dbProjectLogisticsEvaluations).values(newEval);

      // Fail-closed: only create rows for actual project manufacturers (no invented defaults)
      const defaultItems = projectSuppliers.map((s, idx) => ({
        id: crypto.randomUUID(),
        evaluationId: newId,
        supplierName: s,
        pol: "",
        transportMode: "Single",
        comment: "",
        preRun: 0,
        portOpsOrigin: 0,
        mainRun: 0,
        co2Tax: 0,
        bunkerHedging: 0,
        demurrage: 0,
        extrasCogh: 0,
        vesselDischarge: 0,
        finalRun: 0,
        pod: "",
        pricePerTower: 0,
        projectTotal: 0,
        sortOrder: idx,
      }));

      if (defaultItems.length > 0) {
        await db.insert(dbProjectLogisticsItems).values(defaultItems);
      }

      const items = await db
        .select()
        .from(dbProjectLogisticsItems)
        .where(eq(dbProjectLogisticsItems.evaluationId, newId));

      return {
        evaluation: {
          ...newEval,
          country: resolvedCountry,
          towerManufacturer: resolvedTowerManufacturer,
          firstExwDate: resolvedFirstExw,
          items: items.map((it) => ({
            id: it.id,
            supplierName: it.supplierName,
            pol: it.pol || "",
            transportMode: it.transportMode || "Single",
            comment: it.comment || "",
            preRun: Number(it.preRun) || 0,
            portOpsOrigin: Number(it.portOpsOrigin) || 0,
            mainRun: Number(it.mainRun) || 0,
            co2Tax: Number(it.co2Tax) || 0,
            bunkerHedging: Number(it.bunkerHedging) || 0,
            demurrage: Number(it.demurrage) || 0,
            extrasCogh: Number(it.extrasCogh) || 0,
            vesselDischarge: Number(it.vesselDischarge) || 0,
            finalRun: Number(it.finalRun) || 0,
            pod: it.pod || "",
            pricePerTower: Number(it.pricePerTower) || 0,
            projectTotal: Number(it.projectTotal) || 0,
            sortOrder: Number(it.sortOrder) || 0,
          })),
        },
      };
    }

    let items = await db
      .select()
      .from(dbProjectLogisticsItems)
      .where(eq(dbProjectLogisticsItems.evaluationId, evaluation.id));

    // Reconcile suppliers without dropping explicitly requested TOWER LOG origins or already-quoted rows
    if (projectSuppliers.length > 0) {
      const preserveExistingOrigins = Boolean(evaluation.requestSource || evaluation.notifiedAt);
      const targetSuppliers = mergeLogisticsSupplierNames(
        items,
        preserveExistingOrigins ? items.map((it) => it.supplierName) : [],
        projectSuppliers
      );
      const existingSuppliers = items.map((it) => it.supplierName.trim().toLowerCase());
      const needsSync =
        items.length !== targetSuppliers.length ||
        !targetSuppliers.every((s) => existingSuppliers.includes(s.toLowerCase()));

      if (needsSync) {
        const reconciledRows = targetSuppliers.map((supplierName, idx) => {
          const match = items.find(
            (it) => it.supplierName.trim().toLowerCase() === supplierName.toLowerCase()
          );
          if (match) {
            return {
              ...match,
              sortOrder: idx,
            };
          }
          return {
            id: crypto.randomUUID(),
            evaluationId: evaluation.id,
            supplierName,
            pol: "",
            transportMode: "Single",
            comment: "",
            preRun: 0,
            portOpsOrigin: 0,
            mainRun: 0,
            co2Tax: 0,
            bunkerHedging: 0,
            demurrage: 0,
            extrasCogh: 0,
            vesselDischarge: 0,
            finalRun: 0,
            pod: "",
            pricePerTower: 0,
            projectTotal: 0,
            sortOrder: idx,
          };
        });

        await db
          .delete(dbProjectLogisticsItems)
          .where(eq(dbProjectLogisticsItems.evaluationId, evaluation.id));
        if (reconciledRows.length > 0) {
          await db.insert(dbProjectLogisticsItems).values(reconciledRows);
        }
        items = reconciledRows;
      }
    }

    return {
      evaluation: {
        id: evaluation.id,
        projectId: evaluation.projectId || undefined,
        projectCode: evaluation.projectCode || sapProjectCode,
        projectName: evaluation.projectName || resolvedProjectName,
        projectSize: Number(evaluation.projectSize) || Number(msRecord?.wtgTotal) || Number(convProj?.qtyTowers) || 1,
        towerType: evaluation.towerType || resolvedTowerModel,
        qtySections: Number(evaluation.qtySections) && Number(evaluation.qtySections) > 1 ? Number(evaluation.qtySections) : resolvedQtySections,
        towerSize: evaluation.towerSize || "Standard",
        currency: evaluation.currency || "EUR",
        exchangeRateToEur: Number(evaluation.exchangeRateToEur) || 1.0,
        quarter: evaluation.quarter || "Q2 2027",
        towerCategory: evaluation.towerCategory || "Standard",
        status: evaluation.status || "Pendiente",
        notifiedAt: evaluation.notifiedAt,
        completedAt: evaluation.completedAt,
        country: resolvedCountry,
        towerManufacturer: resolvedTowerManufacturer,
        firstExwDate: resolvedFirstExw,
        items: items.map((it) => ({
          id: it.id,
          supplierName: it.supplierName,
          pol: it.pol || "",
          transportMode: it.transportMode || "Single",
          comment: it.comment || "",
          preRun: Number(it.preRun) || 0,
          portOpsOrigin: Number(it.portOpsOrigin) || 0,
          mainRun: Number(it.mainRun) || 0,
          co2Tax: Number(it.co2Tax) || 0,
          bunkerHedging: Number(it.bunkerHedging) || 0,
          demurrage: Number(it.demurrage) || 0,
          extrasCogh: Number(it.extrasCogh) || 0,
          vesselDischarge: Number(it.vesselDischarge) || 0,
          finalRun: Number(it.finalRun) || 0,
          pod: it.pod || "",
          pricePerTower: Number(it.pricePerTower) || 0,
          projectTotal: Number(it.projectTotal) || 0,
          sortOrder: Number(it.sortOrder) || 0,
        })),
      },
    };
  });

// 3. Save logistics evaluation
export const saveLogisticsEvaluation = createServerFn({ method: "POST" })
  .inputValidator((d: LogisticsEvaluationData) => d)
  .handler(async ({ data }) => {
    const projectSize = Number(data.projectSize) || 1;

    // Update evaluation header
    await db
      .update(dbProjectLogisticsEvaluations)
      .set({
        projectCode: data.projectCode,
        projectName: data.projectName,
        projectSize,
        towerType: data.towerType,
        qtySections: Number(data.qtySections) || 1,
        towerSize: data.towerSize,
        currency: data.currency,
        exchangeRateToEur: Number(data.exchangeRateToEur) || 1.0,
        quarter: data.quarter,
        towerCategory: data.towerCategory,
        status: data.status || "Completado",
        completedAt: data.status === "Completado" ? new Date().toISOString() : undefined,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(dbProjectLogisticsEvaluations.id, data.id));

    // Delete old items and insert fresh rows
    await db
      .delete(dbProjectLogisticsItems)
      .where(eq(dbProjectLogisticsItems.evaluationId, data.id));

    const rowsToInsert = data.items.map((it, idx) => {
      const manualPrice = Number(it.pricePerTower);
      const manualTotal = Number(it.projectTotal);

      return {
        id: it.id && it.id.length > 10 ? it.id : crypto.randomUUID(),
        evaluationId: data.id,
        supplierName: it.supplierName || `Supplier ${idx + 1}`,
        pol: it.pol || "",
        transportMode: it.transportMode || "Single",
        comment: it.comment || "",
        preRun: Math.max(0, Number(it.preRun) || 0),
        portOpsOrigin: Math.max(0, Number(it.portOpsOrigin) || 0),
        mainRun: Math.max(0, Number(it.mainRun) || 0),
        co2Tax: Math.max(0, Number(it.co2Tax) || 0),
        bunkerHedging: Math.max(0, Number(it.bunkerHedging) || 0),
        demurrage: Math.max(0, Number(it.demurrage) || 0),
        extrasCogh: Math.max(0, Number(it.extrasCogh) || 0),
        vesselDischarge: Math.max(0, Number(it.vesselDischarge) || 0),
        finalRun: Math.max(0, Number(it.finalRun) || 0),
        pod: it.pod || "",
        pricePerTower: !isNaN(manualPrice) && manualPrice > 0 ? manualPrice : 0,
        projectTotal: !isNaN(manualTotal) && manualTotal > 0 ? manualTotal : 0,
        sortOrder: idx,
      };
    });

    if (rowsToInsert.length > 0) {
      await db.insert(dbProjectLogisticsItems).values(rowsToInsert);
    }

    return { success: true };
  });

// Official Logistics team distribution list
export const LOGISTICS_TEAM_RECIPIENTS = [...OFFICIAL_LOGISTICS_TEAM_RECIPIENTS];

// 4. Send email notification to logistics team
export const notifyLogisticsTeam = createServerFn({ method: "POST" })
  .inputValidator((d: { 
    projectCode: string; 
    projectName: string; 
    wtgCount?: number; 
    towerModel?: string; 
    origin?: string;
  }) => d)
  .handler(async ({ data }) => {
    await ensureLogisticsRfqRoutingSchema();
    // Resolve SAP Project Code (Project_ID) from Master Schedule
    let resolvedProjectCode = data.projectCode;
    let resolvedProjectName = data.projectName;

    const msRecord = (
      await db
        .select({
          projectId: dbMasterSchedule03Entrega.projectId,
          projectName: dbMasterSchedule03Entrega.projectName,
        })
        .from(dbMasterSchedule03Entrega)
        .where(
          or(
            eq(dbMasterSchedule03Entrega.projectName, data.projectName),
            eq(dbMasterSchedule03Entrega.projectKey, data.projectName),
            eq(dbMasterSchedule03Entrega.projectId, data.projectName),
            ...(data.projectCode ? [eq(dbMasterSchedule03Entrega.projectId, data.projectCode), eq(dbMasterSchedule03Entrega.projectName, data.projectCode)] : [])
          )
        )
        .limit(1)
    )[0];

    if (msRecord?.projectId) {
      resolvedProjectCode = msRecord.projectId;
    }
    if (msRecord?.projectName) {
      resolvedProjectName = msRecord.projectName;
    }


    const targetEmails = LOGISTICS_TEAM_RECIPIENTS;
    const targetEmailString = targetEmails.join(", ");
    const origin = data.origin || process.env.APP_URL || "http://localhost:8080";
    const logisticsUrl = `${origin}/portal/logistics?project=${encodeURIComponent(resolvedProjectName || data.projectName)}`;

    console.log(`[Logistics Notification] Preparing email to ${targetEmailString} for project ${resolvedProjectName} (SAP Code: ${resolvedProjectCode})...`);

    try {
      const subject = `Logistic cost required - ${resolvedProjectName}`;
      const html = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; color: #2C2C2C; line-height: 1.5;">
          <div style="background-color: #0D3A6B; color: #ffffff; padding: 16px 20px; border-radius: 6px 6px 0 0;">
            <h2 style="margin: 0; font-size: 18px; font-weight: bold;">Nordex Energy — Sourcing & Logistics Notification</h2>
          </div>
          <div style="padding: 20px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 6px 6px; background-color: #F8FAFC;">
            <p style="font-size: 14px; margin-top: 0;">Dear Logistics Team,</p>
            <p style="font-size: 14px;">The <b>Conversion</b> department has dispatched a Request for Quotation (RFQ) to tower manufacturers for the following project:</p>
            
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #ffffff; border: 1px solid #CBD5E1; font-size: 13px;">
              <tr>
                <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1; width: 40%;">Project Name:</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${resolvedProjectName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project Code:</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${resolvedProjectCode}</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project Size:</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.wtgCount || 1} Units</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9;">Tower Type:</td>
                <td style="padding: 8px 12px;">${data.towerModel || "TS125-04"}</td>
              </tr>
            </table>

            <p style="font-size: 13px;">Please access to the portal and add the logistics costs associated with the project required.</p>

            <div style="text-align: center; margin: 24px 0;">
              <a href="${logisticsUrl}" style="background-color: #135091; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block; font-size: 13px;">
                Fill the logistics costs
              </a>
            </div>
          </div>
        </div>
      `;

      const mailRes = await sendMailWithFallback({
        to: targetEmails,
        subject,
        html,
      });

      if (!mailRes.sent) {
        return { success: false, error: mailRes.error || "Email delivery failed", targetEmails, targetEmail: targetEmailString };
      }

      const previewUrl = mailRes.previewUrl || false;
      console.log(`[Logistics Notification] Email sent to ${targetEmailString}. MessageId: ${mailRes.messageId}`);
      if (previewUrl) {
        console.log(`[Logistics Notification] Preview URL: %s`, previewUrl);
      }
      await db
        .update(dbProjectLogisticsEvaluations)
        .set({
          notifiedAt: new Date().toISOString(),
          requestSource: "tm_and_logistics",
          updatedAt: new Date().toISOString(),
        })
        .where(
          or(
            eq(dbProjectLogisticsEvaluations.projectName, resolvedProjectName),
            eq(dbProjectLogisticsEvaluations.projectCode, resolvedProjectCode)
          )
        );
      return { success: true, previewUrl, targetEmails, targetEmail: targetEmailString };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error("[Logistics Notification] Error sending notification:", err);
      return { success: false, error: message };
    }
  });

const DispatchTowerLogisticsSchema = z.object({
  projectCode: z.string().optional(),
  projectName: z.string().min(1, "Project name is required"),
  towerModel: z.string().optional(),
  wtgQty: z.number().positive("WTG quantity must be greater than 0"),
  originManufacturers: z.array(z.string().min(1)).min(1, "At least one origin manufacturer is required"),
  requestedBy: z.string().optional(),
  requestNotes: z.string().max(1000).optional(),
  requestSource: z.enum(["logistics_only", "tm_and_logistics"]).optional(),
  origin: z.string().optional(),
});

// 5. Dispatch standalone TOWER LOG request (without creating or sending TM RFQs)
export const dispatchTowerLogisticsRequest = createServerFn({ method: "POST" })
  .inputValidator((d: z.infer<typeof DispatchTowerLogisticsSchema>) =>
    DispatchTowerLogisticsSchema.parse(d)
  )
  .handler(async ({ data }): Promise<DispatchTowerLogisticsResult> => {
    return await dispatchTowerLogisticsRequestServer(data);
  });

// 6. List all TOWER LOG evaluations & requests for Conversion visibility
export const getTowerLogisticsRequests = createServerFn({ method: "GET" }).handler(
  async (): Promise<TowerLogisticsRequestSummary[]> => {
    return await listTowerLogisticsRequestsServer();
  }
);
