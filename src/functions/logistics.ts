import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { 
  dbProjectLogisticsEvaluations, 
  dbProjectLogisticsItems, 
  dbConversionProjects,
  dbConversionRfqs,
  dbMasterSchedule03Entrega
} from "@/db/migrations/schema";
import { eq, desc, or } from "drizzle-orm";
import nodemailer from "nodemailer";
import * as XLSX from "xlsx";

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
  const [evaluations, convProjects, masterSchedules] = await Promise.all([
    db.select().from(dbProjectLogisticsEvaluations).orderBy(desc(dbProjectLogisticsEvaluations.updatedAt)),
    db.select().from(dbConversionProjects),
    db.select().from(dbMasterSchedule03Entrega).limit(50),
  ]);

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
    projectList.push({
      projectCode: ev.projectCode || ev.projectName || "PRJ",
      projectName: ev.projectName || "Unnamed Project",
      projectSize: Number(ev.projectSize) || 1,
      towerType: ev.towerType || "TS-Standard",
      status: ev.status || "Pendiente",
      quarter: ev.quarter || "Q2 2027",
      evaluationId: ev.id,
    });
  });

  convProjects.forEach((cp) => {
    const code = cp.projectName || cp.id;
    if (!projectList.some((p) => p.projectName === cp.projectName || p.projectCode === code)) {
      projectList.push({
        projectCode: code,
        projectName: cp.projectName || "Unnamed Project",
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
    const { projectCode, projectName } = data;

    // Search existing evaluation
    const existing = await db
      .select()
      .from(dbProjectLogisticsEvaluations)
      .where(eq(dbProjectLogisticsEvaluations.projectCode, projectCode))
      .limit(1);

    let evaluation = existing[0];

    if (!evaluation && projectName) {
      const byName = await db
        .select()
        .from(dbProjectLogisticsEvaluations)
        .where(eq(dbProjectLogisticsEvaluations.projectName, projectName))
        .limit(1);
      evaluation = byName[0];
    }

    // Fetch tower manufacturers associated with this project from RFQs
    const targetProject = projectName || projectCode;
    const rfqs = await db
      .select({
        manufacturerName: dbConversionRfqs.manufacturerName,
      })
      .from(dbConversionRfqs)
      .where(
        or(
          eq(dbConversionRfqs.project, targetProject),
          eq(dbConversionRfqs.project, projectCode),
          ...(projectName ? [eq(dbConversionRfqs.project, projectName)] : [])
        )
      );

    const projectSuppliers = Array.from(
      new Set(
        rfqs
          .map((r) => r.manufacturerName?.trim())
          .filter((name): name is string => Boolean(name && name.length > 0))
      )
    );

    if (!evaluation) {
      // Find metadata from conversion projects or master schedule
      const convProj = (
        await db
          .select()
          .from(dbConversionProjects)
          .where(eq(dbConversionProjects.projectName, projectName || projectCode))
          .limit(1)
      )[0];

      const newId = crypto.randomUUID();
      const projectSize = Number(convProj?.qtyTowers) || 2;
      const towerType = convProj?.towerModel || "TS125-04";

      const newEval = {
        id: newId,
        projectId: convProj?.id || null,
        projectCode: projectCode || "NDE-ALPA-01",
        projectName: projectName || convProj?.projectName || "Aldenhoven Pattern 2",
        projectSize,
        towerType,
        qtySections: 6,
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

      // Create supplier rows based on project's assigned tower manufacturers (or fallback if empty)
      const suppliersToInit = projectSuppliers.length > 0 ? projectSuppliers : DEFAULT_SUPPLIERS;
      const defaultItems = suppliersToInit.map((s, idx) => ({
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

      await db.insert(dbProjectLogisticsItems).values(defaultItems);

      const items = await db
        .select()
        .from(dbProjectLogisticsItems)
        .where(eq(dbProjectLogisticsItems.evaluationId, newId));

      return {
        evaluation: {
          ...newEval,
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

    // Reconcile suppliers if project has specific tower manufacturers assigned via RFQ
    if (projectSuppliers.length > 0) {
      const existingSuppliers = items.map((it) => it.supplierName.trim().toLowerCase());
      const needsSync =
        items.length !== projectSuppliers.length ||
        !projectSuppliers.every((s) => existingSuppliers.includes(s.toLowerCase()));

      if (needsSync) {
        const reconciledRows = projectSuppliers.map((supplierName, idx) => {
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
        await db.insert(dbProjectLogisticsItems).values(reconciledRows);
        items = reconciledRows;
      }
    }

    return {
      evaluation: {
        id: evaluation.id,
        projectId: evaluation.projectId || undefined,
        projectCode: evaluation.projectCode || "",
        projectName: evaluation.projectName || "",
        projectSize: Number(evaluation.projectSize) || 1,
        towerType: evaluation.towerType || "TS-Standard",
        qtySections: Number(evaluation.qtySections) || 1,
        towerSize: evaluation.towerSize || "Standard",
        currency: evaluation.currency || "EUR",
        exchangeRateToEur: Number(evaluation.exchangeRateToEur) || 1.0,
        quarter: evaluation.quarter || "Q2 2027",
        towerCategory: evaluation.towerCategory || "Standard",
        status: evaluation.status || "Pendiente",
        notifiedAt: evaluation.notifiedAt,
        completedAt: evaluation.completedAt,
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
      const { pricePerTower, projectTotal } = calculateLogisticsItemTotals(it, projectSize);
      return {
        id: it.id && it.id.length > 10 ? it.id : crypto.randomUUID(),
        evaluationId: data.id,
        supplierName: it.supplierName || `Supplier ${idx + 1}`,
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
        pricePerTower,
        projectTotal,
        sortOrder: idx,
      };
    });

    if (rowsToInsert.length > 0) {
      await db.insert(dbProjectLogisticsItems).values(rowsToInsert);
    }

    return { success: true };
  });

// 4. Send email notification to logistics team (provisional: GRojas2@nordex-online.com)
export const notifyLogisticsTeam = createServerFn({ method: "POST" })
  .inputValidator((d: { 
    projectCode: string; 
    projectName: string; 
    wtgCount?: number; 
    towerModel?: string; 
    origin?: string;
  }) => d)
  .handler(async ({ data }) => {
    const targetEmail = "GRojas2@nordex-online.com";
    const origin = data.origin || "http://localhost:8080";
    const logisticsUrl = `${origin}/portal/logistics?project=${encodeURIComponent(data.projectCode || data.projectName)}`;

    console.log(`[Logistics Notification] Preparing email to ${targetEmail} for project ${data.projectName}...`);

    try {
      const testAccount = await nodemailer.createTestAccount();
      const transporter = nodemailer.createTransport({
        host: "smtp.ethereal.email",
        port: 587,
        secure: false,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });

      const subject = `Logistic cost required - ${data.projectName}`;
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
                <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.projectName}</td>
              </tr>
              <tr>
                <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project Code:</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.projectCode}</td>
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

      const info = await transporter.sendMail({
        from: '"Nordex Global Procurement" <no-reply@nordex-online.com>',
        to: targetEmail,
        subject,
        html,
      });

      console.log(`[Logistics Notification] Email sent to ${targetEmail}. MessageId: ${info.messageId}`);
      console.log(`[Logistics Notification] Preview URL: %s`, nodemailer.getTestMessageUrl(info));
      return { success: true, previewUrl: nodemailer.getTestMessageUrl(info) };
    } catch (err: any) {
      console.error("[Logistics Notification] Error sending notification:", err);
      return { success: false, error: err.message };
    }
  });
