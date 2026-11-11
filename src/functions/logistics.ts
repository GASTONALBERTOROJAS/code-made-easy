import { createServerFn } from "@tanstack/react-start";
import { db } from "@/db";
import { 
  dbProjectLogisticsEvaluations, 
  dbProjectLogisticsItems, 
  dbConversionProjects,
  dbConversionRfqs,
  dbMasterSchedule03Entrega
} from "@/db/migrations/schema";
import { eq, desc } from "drizzle-orm";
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

      // Create default supplier rows based on the template
      const defaultItems = DEFAULT_SUPPLIERS.map((s, idx) => ({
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
        finalRun: idx < 3 ? 208200 : idx === 3 ? 269300 : idx === 4 ? 247000 : idx === 5 ? 278700 : 0,
        pod: "",
        pricePerTower: idx < 3 ? 208200 : idx === 3 ? 269300 : idx === 4 ? 247000 : idx === 5 ? 278700 : 0,
        projectTotal: (idx < 3 ? 208200 : idx === 3 ? 269300 : idx === 4 ? 247000 : idx === 5 ? 278700 : 0) * projectSize,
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

    const items = await db
      .select()
      .from(dbProjectLogisticsItems)
      .where(eq(dbProjectLogisticsItems.evaluationId, evaluation.id));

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
export async function sendLogisticsNotificationEmail(data: {
  projectCode: string;
  projectName: string;
  wtgCount?: number;
  towerModel?: string;
  origin?: string;
}): Promise<{ success: boolean; previewUrl?: string | false; messageId?: string; error?: string }> {
  const targetEmail = "GRojas2@nordex-online.com";
  const origin = data.origin || "http://localhost:8080";
  const logisticsUrl = `${origin}/logistics?project=${encodeURIComponent(data.projectCode || data.projectName)}`;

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

    const subject = `[LOGISTICS REQUEST] Costes de Transporte requeridos - Proyecto ${data.projectName} (${data.projectCode})`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; color: #2C2C2C; line-height: 1.5;">
        <div style="background-color: #0D3A6B; color: #ffffff; padding: 16px 20px; border-radius: 6px 6px 0 0;">
          <h2 style="margin: 0; font-size: 18px; font-weight: bold;">Nordex Energy — Sourcing & Logistics Notification</h2>
        </div>
        <div style="padding: 20px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 6px 6px; background-color: #F8FAFC;">
          <p style="font-size: 14px; margin-top: 0;">Estimado equipo de Logística,</p>
          <p style="font-size: 14px;">El departamento de <b>Conversión</b> acaba de enviar una solicitud de cotización (RFQ) a los fabricantes de torres para el siguiente proyecto:</p>
          
          <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #ffffff; border: 1px solid #CBD5E1; font-size: 13px;">
            <tr>
              <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1; width: 40%;">Proyecto:</td>
              <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.projectName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Código:</td>
              <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.projectCode}</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Volumen WTG:</td>
              <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${data.wtgCount || 2} aerogeneradores</td>
            </tr>
            <tr>
              <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9;">Modelo de Torre:</td>
              <td style="padding: 8px 12px;">${data.towerModel || "TS125-04"}</td>
            </tr>
          </table>

          <p style="font-size: 13px;">Por favor, ingresad en el módulo de Logística del ERP para completar los costes de transporte correspondientes (plantilla de evaluación logística). Esta información se consolidará directamente en el módulo de <b>AWARDING</b>.</p>

          <div style="text-align: center; margin: 24px 0;">
            <a href="${logisticsUrl}" style="background-color: #135091; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block; font-size: 13px;">
              Abrir Plantilla de Logística en ERP
            </a>
          </div>

          <p style="font-size: 11px; color: #64748B; margin-bottom: 0;">Enlace directo: <a href="${logisticsUrl}" style="color: #135091;">${logisticsUrl}</a></p>
        </div>
      </div>
    `;

    const info = await transporter.sendMail({
      from: '"Nordex Global Procurement" <no-reply@nordex-online.com>',
      to: targetEmail,
      subject,
      html,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    console.log(`[Logistics Notification] Email sent to ${targetEmail}. MessageId: ${info.messageId}`);
    console.log(`[Logistics Notification] Preview URL: %s`, previewUrl);
    return { success: true, previewUrl, messageId: info.messageId };
  } catch (err: any) {
    console.error("[Logistics Notification] Error sending notification:", err);
    return { success: false, error: err.message };
  }
}

export const notifyLogisticsTeam = createServerFn({ method: "POST" })
  .inputValidator((d: { 
    projectCode: string; 
    projectName: string; 
    wtgCount?: number; 
    towerModel?: string; 
    origin?: string;
  }) => d)
  .handler(async ({ data }) => {
    return sendLogisticsNotificationEmail(data);
  });
