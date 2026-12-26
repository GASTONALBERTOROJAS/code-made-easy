import { db } from "@/db";
import {
  dbConversionProjects,
  dbConversionRfqs,
  dbMasterSchedule03Entrega,
  dbProjectLogisticsEvaluations,
  dbProjectLogisticsItems,
  dbProjectTowerProductionSchedules,
} from "@/db/migrations/schema";
import { asc, desc, eq, or, sql } from "drizzle-orm";
import { sendMailWithFallback } from "@/server/mailer";
import {
  mergeLogisticsSupplierNames,
  OFFICIAL_LOGISTICS_TEAM_RECIPIENTS,
  validateTowerLogisticsRequest,
} from "@/lib/rfq-dispatch-mode";

let logisticsSchemaEnsurePromise: Promise<void> | null = null;

export async function ensureLogisticsRfqRoutingSchema(): Promise<void> {
  if (!logisticsSchemaEnsurePromise) {
    logisticsSchemaEnsurePromise = (async () => {
      await db.execute(sql`
        ALTER TABLE "03_entrega"."db_conversion_rfqs"
          ADD COLUMN IF NOT EXISTS "include_logistics" boolean NOT NULL DEFAULT true;
      `);
      await db.execute(sql`
        ALTER TABLE "03_entrega"."db_project_logistics_evaluations"
          ADD COLUMN IF NOT EXISTS "requested_by" text,
          ADD COLUMN IF NOT EXISTS "request_notes" text,
          ADD COLUMN IF NOT EXISTS "request_source" text;
      `);
    })().catch((err) => {
      logisticsSchemaEnsurePromise = null;
      throw err;
    });
  }
  await logisticsSchemaEnsurePromise;
}

export interface TowerLogisticsItemSummary {
  id: string;
  supplierName: string;
  pol: string;
  pod: string;
  transportMode: string;
  comment: string;
  pricePerTower: number;
  projectTotal: number;
}

export interface TowerLogisticsRequestSummary {
  id: string;
  projectCode: string;
  projectName: string;
  projectSize: number;
  towerType: string;
  qtySections: number;
  currency: string;
  exchangeRateToEur: number;
  quarter: string;
  status: string;
  requestSource: string | null;
  requestedBy: string | null;
  requestNotes: string | null;
  notifiedAt: string | null;
  completedAt: string | null;
  updatedAt: string | null;
  items: TowerLogisticsItemSummary[];
  quotedSupplierCount: number;
  totalSupplierCount: number;
  minPricePerTower: number | null;
  maxPricePerTower: number | null;
}

export interface DispatchTowerLogisticsInput {
  projectCode?: string;
  projectName: string;
  towerModel?: string;
  wtgQty: number;
  originManufacturers: string[];
  requestedBy?: string;
  requestNotes?: string;
  requestSource?: "logistics_only" | "tm_and_logistics";
  origin?: string;
}

export interface DispatchTowerLogisticsResult {
  success: boolean;
  evaluationId: string;
  projectCode: string;
  projectName: string;
  originManufacturers: string[];
  logisticsUrl: string;
  emailSent: boolean;
  emailError?: string;
  previewUrl?: string | false;
  targetEmails: string[];
  targetEmail: string;
  notifiedAt: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function dispatchTowerLogisticsRequestServer(
  input: DispatchTowerLogisticsInput
): Promise<DispatchTowerLogisticsResult> {
  await ensureLogisticsRfqRoutingSchema();

  const validation = validateTowerLogisticsRequest({
    projectName: input.projectName,
    wtgQty: input.wtgQty,
    originManufacturers: input.originManufacturers,
  });
  if (!validation.valid) {
    throw new Error(validation.error || "Invalid TOWER LOG request parameters.");
  }

  const normalizedOrigins = validation.normalizedManufacturers;
  const targetProject = input.projectName.trim();
  const inputCode = input.projectCode?.trim() || "";

  const [msRows, convProjRows, capaRows, existingRfqs] = await Promise.all([
    db
      .select({
        projectId: dbMasterSchedule03Entrega.projectId,
        projectName: dbMasterSchedule03Entrega.projectName,
        country: dbMasterSchedule03Entrega.country,
        wtgTotal: dbMasterSchedule03Entrega.wtgTotal,
        fullTower: dbMasterSchedule03Entrega.fullTower,
      })
      .from(dbMasterSchedule03Entrega)
      .where(
        or(
          eq(dbMasterSchedule03Entrega.projectName, targetProject),
          eq(dbMasterSchedule03Entrega.projectKey, targetProject),
          eq(dbMasterSchedule03Entrega.projectId, targetProject),
          ...(inputCode
            ? [
                eq(dbMasterSchedule03Entrega.projectId, inputCode),
                eq(dbMasterSchedule03Entrega.projectName, inputCode),
              ]
            : [])
        )
      )
      .limit(1),
    db
      .select()
      .from(dbConversionProjects)
      .where(eq(dbConversionProjects.projectName, targetProject))
      .limit(1),
    db
      .select()
      .from(dbProjectTowerProductionSchedules)
      .where(
        or(
          sql`LOWER(${dbProjectTowerProductionSchedules.projectName}) = LOWER(${targetProject})`,
          ...(inputCode
            ? [eq(dbProjectTowerProductionSchedules.projectId, inputCode)]
            : [])
        )
      )
      .limit(1),
    db
      .select({ manufacturerName: dbConversionRfqs.manufacturerName })
      .from(dbConversionRfqs)
      .where(eq(dbConversionRfqs.project, targetProject)),
  ]);

  const msRecord = msRows[0];
  const convProj = convProjRows[0];
  const capaSchedule = capaRows[0];

  const resolvedProjectName = msRecord?.projectName || targetProject;
  const resolvedProjectCode =
    msRecord?.projectId || inputCode || convProj?.id || resolvedProjectName;
  const resolvedTowerType =
    input.towerModel?.trim() ||
    convProj?.towerModel ||
    capaSchedule?.towerModel ||
    msRecord?.fullTower ||
    "TS-Standard";
  const resolvedProjectSize = Math.max(1, Math.round(Number(input.wtgQty) || 1));
  const resolvedQtySections = Math.max(
    1,
    Number(capaSchedule?.sectionsPerTower) || 6
  );
  const resolvedCountry =
    msRecord?.country ||
    convProj?.installationCountry ||
    convProj?.location ||
    "—";
  const resolvedFirstExw = capaSchedule?.firstExwDate || "—";
  const nowIso = new Date().toISOString();
  const requestSource = input.requestSource ?? "logistics_only";
  const requestedBy = input.requestedBy?.trim() || "Conversion User";
  const requestNotes = input.requestNotes?.trim() || null;

  const existingEvalRows = await db
    .select()
    .from(dbProjectLogisticsEvaluations)
    .where(
      or(
        eq(dbProjectLogisticsEvaluations.projectName, resolvedProjectName),
        eq(dbProjectLogisticsEvaluations.projectCode, resolvedProjectCode),
        ...(inputCode
          ? [eq(dbProjectLogisticsEvaluations.projectCode, inputCode)]
          : [])
      )
    )
    .limit(1);

  const existingEval = existingEvalRows[0];
  let evaluationId: string;

  const rfqManufacturers = existingRfqs
    .map((r) => r.manufacturerName?.trim() || "")
    .filter((name) => name.length > 0);

  if (existingEval) {
    evaluationId = existingEval.id;
    const existingItems = await db
      .select()
      .from(dbProjectLogisticsItems)
      .where(eq(dbProjectLogisticsItems.evaluationId, evaluationId))
      .orderBy(asc(dbProjectLogisticsItems.sortOrder));

    const mergedSupplierNames = mergeLogisticsSupplierNames(
      existingItems,
      normalizedOrigins,
      rfqManufacturers
    );

    const existingByLower = new Map(
      existingItems.map((it) => [it.supplierName.trim().toLowerCase(), it])
    );

    const reconciledRows = mergedSupplierNames.map((supplierName, idx) => {
      const match = existingByLower.get(supplierName.trim().toLowerCase());
      if (match) {
        return {
          ...match,
          sortOrder: idx,
        };
      }
      return {
        id: crypto.randomUUID(),
        evaluationId,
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

    const allRowsQuoted =
      reconciledRows.length > 0 &&
      reconciledRows.every((row) => (Number(row.pricePerTower) || 0) > 0);

    await db
      .update(dbProjectLogisticsEvaluations)
      .set({
        projectCode: resolvedProjectCode,
        projectName: resolvedProjectName,
        projectSize: resolvedProjectSize,
        towerType: resolvedTowerType,
        qtySections: resolvedQtySections,
        status: allRowsQuoted ? "Completado" : "Pendiente",
        requestedBy,
        requestNotes,
        requestSource,
        notifiedAt: nowIso,
        updatedAt: nowIso,
      })
      .where(eq(dbProjectLogisticsEvaluations.id, evaluationId));

    await db
      .delete(dbProjectLogisticsItems)
      .where(eq(dbProjectLogisticsItems.evaluationId, evaluationId));

    if (reconciledRows.length > 0) {
      await db.insert(dbProjectLogisticsItems).values(reconciledRows);
    }
  } else {
    evaluationId = crypto.randomUUID();
    await db.insert(dbProjectLogisticsEvaluations).values({
      id: evaluationId,
      projectId: convProj?.id || null,
      projectCode: resolvedProjectCode,
      projectName: resolvedProjectName,
      projectSize: resolvedProjectSize,
      towerType: resolvedTowerType,
      qtySections: resolvedQtySections,
      towerSize: "Standard",
      currency: "EUR",
      exchangeRateToEur: 1.0,
      quarter: "Q2 2027",
      towerCategory: "Standard",
      status: "Pendiente",
      requestedBy,
      requestNotes,
      requestSource,
      notifiedAt: nowIso,
      completedAt: null,
      updatedAt: nowIso,
    });

    const supplierNames = mergeLogisticsSupplierNames(
      [],
      normalizedOrigins,
      rfqManufacturers
    );
    const itemsToInsert = supplierNames.map((supplierName, idx) => ({
      id: crypto.randomUUID(),
      evaluationId,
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
    }));

    if (itemsToInsert.length > 0) {
      await db.insert(dbProjectLogisticsItems).values(itemsToInsert);
    }
  }

  const targetEmails = [...OFFICIAL_LOGISTICS_TEAM_RECIPIENTS];
  const targetEmail = targetEmails.join(", ");
  const origin = input.origin || process.env.APP_URL || "http://localhost:8080";
  const logisticsUrl = `${origin}/portal/logistics?project=${encodeURIComponent(resolvedProjectName)}`;

  const introParagraph =
    requestSource === "logistics_only"
      ? "The <b>Conversion</b> department has requested a <b>TOWER LOG</b> transport cost estimate directly from Logistics (prior to / independent of dispatching RFQs to Tower Manufacturers) for the following project:"
      : "The <b>Conversion</b> department has dispatched a Request for Quotation (RFQ) to tower manufacturers and requests the associated <b>TOWER LOG</b> transport costs for the following project:";

  const notesRowHtml = requestNotes
    ? `<tr>
        <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-top: 1px solid #CBD5E1;">Conversion Notes:</td>
        <td style="padding: 8px 12px; border-top: 1px solid #CBD5E1;">${escapeHtml(requestNotes)}</td>
      </tr>`
    : "";

  const subject = `TOWER LOG cost required - ${resolvedProjectName}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 620px; color: #2C2C2C; line-height: 1.5;">
      <div style="background-color: #0D3A6B; color: #ffffff; padding: 16px 20px; border-radius: 6px 6px 0 0;">
        <h2 style="margin: 0; font-size: 18px; font-weight: bold;">Nordex Energy — TOWER LOG Cost Request</h2>
      </div>
      <div style="padding: 20px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 6px 6px; background-color: #F8FAFC;">
        <p style="font-size: 14px; margin-top: 0;">Dear Logistics Team,</p>
        <p style="font-size: 14px;">${introParagraph}</p>

        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background-color: #ffffff; border: 1px solid #CBD5E1; font-size: 13px;">
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1; width: 38%;">Project Name:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${escapeHtml(resolvedProjectName)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">SAP Project Code:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${escapeHtml(resolvedProjectCode)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Destination Country:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${escapeHtml(resolvedCountry)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project Size:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${resolvedProjectSize} WTG (${resolvedQtySections} sections/tower)</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Tower Type:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${escapeHtml(resolvedTowerType)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">1st EXW Date:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;">${escapeHtml(resolvedFirstExw)}</td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Origin Factories to Quote:</td>
            <td style="padding: 8px 12px; border-bottom: 1px solid #CBD5E1;"><b>${escapeHtml(normalizedOrigins.join(", "))}</b></td>
          </tr>
          <tr>
            <td style="padding: 8px 12px; font-weight: bold; background-color: #F1F5F9;">Requested By:</td>
            <td style="padding: 8px 12px;">${escapeHtml(requestedBy)}</td>
          </tr>
          ${notesRowHtml}
        </table>

        <p style="font-size: 13px;">Please access the VEGA Logistics Portal and complete the transport cost breakdown for each listed origin factory.</p>

        <div style="text-align: center; margin: 24px 0;">
          <a href="${logisticsUrl}" style="background-color: #0D3A6B; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold; display: inline-block; font-size: 13px;">
            Open VEGA Logistics Portal
          </a>
        </div>
      </div>
    </div>
  `;

  let emailSent = false;
  let emailError: string | undefined;
  let previewUrl: string | false | undefined;

  try {
    const mailRes = await sendMailWithFallback({
      to: targetEmails,
      subject,
      html,
    });
    emailSent = Boolean(mailRes.sent);
    emailError = mailRes.error;
    previewUrl = mailRes.previewUrl || false;
  } catch (err: unknown) {
    emailSent = false;
    emailError = err instanceof Error ? err.message : String(err);
  }

  return {
    success: true,
    evaluationId,
    projectCode: resolvedProjectCode,
    projectName: resolvedProjectName,
    originManufacturers: normalizedOrigins,
    logisticsUrl,
    emailSent,
    emailError,
    previewUrl,
    targetEmails,
    targetEmail,
    notifiedAt: nowIso,
  };
}

export async function listTowerLogisticsRequestsServer(): Promise<
  TowerLogisticsRequestSummary[]
> {
  await ensureLogisticsRfqRoutingSchema();

  const [evaluations, allItems] = await Promise.all([
    db
      .select()
      .from(dbProjectLogisticsEvaluations)
      .orderBy(
        desc(dbProjectLogisticsEvaluations.notifiedAt),
        desc(dbProjectLogisticsEvaluations.updatedAt)
      ),
    db
      .select()
      .from(dbProjectLogisticsItems)
      .orderBy(asc(dbProjectLogisticsItems.sortOrder)),
  ]);

  const itemsByEval = new Map<string, TowerLogisticsItemSummary[]>();
  for (const item of allItems) {
    const list = itemsByEval.get(item.evaluationId) ?? [];
    list.push({
      id: item.id,
      supplierName: item.supplierName,
      pol: item.pol || "",
      pod: item.pod || "",
      transportMode: item.transportMode || "Single",
      comment: item.comment || "",
      pricePerTower: Number(item.pricePerTower) || 0,
      projectTotal: Number(item.projectTotal) || 0,
    });
    itemsByEval.set(item.evaluationId, list);
  }

  return evaluations
    .filter((ev) => {
      const name = (ev.projectName || "").trim();
      return name.length > 0 && name !== "{NombreProyecto}";
    })
    .map((ev) => {
      const items = itemsByEval.get(ev.id) ?? [];
      const positivePrices = items
        .map((it) => it.pricePerTower)
        .filter((price) => price > 0);
      return {
        id: ev.id,
        projectCode: ev.projectCode || ev.projectName || "—",
        projectName: ev.projectName || "Unnamed Project",
        projectSize: Number(ev.projectSize) || 1,
        towerType: ev.towerType || "—",
        qtySections: Number(ev.qtySections) || 1,
        currency: ev.currency || "EUR",
        exchangeRateToEur: Number(ev.exchangeRateToEur) > 0 ? Number(ev.exchangeRateToEur) : 1,
        quarter: ev.quarter || "—",
        status: ev.status || "Pendiente",
        requestSource: ev.requestSource ?? null,
        requestedBy: ev.requestedBy ?? null,
        requestNotes: ev.requestNotes ?? null,
        notifiedAt: ev.notifiedAt ?? null,
        completedAt: ev.completedAt ?? null,
        updatedAt: ev.updatedAt ?? null,
        items,
        quotedSupplierCount: positivePrices.length,
        totalSupplierCount: items.length,
        minPricePerTower:
          positivePrices.length > 0 ? Math.min(...positivePrices) : null,
        maxPricePerTower:
          positivePrices.length > 0 ? Math.max(...positivePrices) : null,
      };
    });
}
