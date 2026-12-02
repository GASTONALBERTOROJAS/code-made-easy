import PDFDocument from "pdfkit";

export interface AwardNotificationAllocationRow {
  towerModel: string;
  wtgCount: number;
  unitCostEur: number;
  totalCostEur: number;
  sharePercent: number;
}

export interface AwardNotificationAssignedContracts {
  steel: string[];
  flanges: string[];
  doorFrames: string[];
  internals: string[];
}

export interface AwardNotificationScheduleSummary {
  firstExwDate?: string | null;
  firstCw?: number | null;
  lastCw?: number | null;
  sectionsPerTower?: number | null;
  totalSections?: number | null;
}

export interface AwardNotificationPackageInput {
  awardReference: string;
  awardStatus: "awarded" | "awarded_conditional";
  conditionsNote?: string | null;
  projectName: string;
  projectKey: string;
  sapProjectId?: string | null;
  country: string;
  region: string;
  supplierName: string;
  supplierCountry?: string | null;
  plantLocation?: string | null;
  supplierErpRef?: string | null;
  awardedAtIso: string;
  awardedByName: string;
  vpApprovedByName: string;
  allocations: AwardNotificationAllocationRow[];
  totalWtgAwarded: number;
  totalProjectWtgs: number;
  totalAwardedEur: number;
  weightedUnitCostEur: number;
  offeredIncoterm: string;
  destinationPort?: string | null;
  paintingSystem?: string | null;
  deliveryDate?: string | null;
  orderIntakeDate?: string | null;
  installationStartDate?: string | null;
  steelTonnagePerTower?: number | null;
  grossSteelTonnagePerTower?: number | null;
  flangesTonnagePerTower?: number | null;
  assignedContracts: AwardNotificationAssignedContracts;
  scheduleSummary?: AwardNotificationScheduleSummary | null;
  customMessage?: string | null;
  recipients: string[];
}

const NORDEX_BLUE = "#0D3A6B";
const NORDEX_BLUE_LIGHT = "#EFF4FA";
const EMERALD_BG = "#ECFDF5";
const EMERALD_TEXT = "#065F46";
const EMERALD_BORDER = "#A7F3D0";
const AMBER_BG = "#FFFBEB";
const AMBER_TEXT = "#92400E";
const AMBER_BORDER = "#FCD34D";
const BORDER_COLOR = "#CBD5E1";
const TEXT_DARK = "#0F172A";
const TEXT_MUTED = "#475569";

function fmtEur(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `€ ${val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtNum(val: number | null | undefined, decimals = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val) || val <= 0) return "—";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateDisplay(isoOrDate: string | null | undefined): string {
  if (!isoOrDate || !isoOrDate.trim()) return "TBD";
  const cleaned = isoOrDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    return cleaned.slice(0, 10);
  }
  return cleaned;
}

function sanitizeFilenameSegment(val: string): string {
  return val.replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "Award";
}

export async function generateAwardNotificationPdf(
  input: AwardNotificationPackageInput
): Promise<{ buffer: Buffer; filename: string }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: 36,
      bufferPages: true,
      info: {
        Title: `Nordex Official Award Confirmation - ${input.projectName}`,
        Author: "Nordex Global Supply Chain — VEGA ERP",
        Subject: `Project Award Notification for ${input.supplierName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", (err: Error) => reject(err));
    doc.on("end", () => {
      const buffer = Buffer.concat(chunks);
      const projSlug = sanitizeFilenameSegment(input.projectName);
      const supSlug = sanitizeFilenameSegment(input.supplierName);
      const dateSlug = formatDateDisplay(input.awardedAtIso).replace(/-/g, "");
      const filename = `Nordex_Award_Confirmation_${projSlug}_${supSlug}_${dateSlug}.pdf`;
      resolve({ buffer, filename });
    });

    const pageWidth = doc.page.width;
    const left = 36;
    const contentWidth = pageWidth - left * 2;
    const isConditional = input.awardStatus === "awarded_conditional";

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > doc.page.height - 54) {
        doc.addPage();
      }
    };

    const drawSectionHeader = (title: string) => {
      ensureSpace(34);
      const y = doc.y;
      doc.rect(left, y, contentWidth, 20).fill(NORDEX_BLUE);
      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .text(title.toUpperCase(), left + 8, y + 5.5, { width: contentWidth - 16 });
      doc.y = y + 25;
      doc.fillColor(TEXT_DARK);
    };

    // --- TOP HEADER BANNER ---
    doc.rect(0, 0, pageWidth, 82).fill(NORDEX_BLUE);
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(17)
      .text("NORDEX", left, 20, { continued: true })
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#CBD5E1")
      .text("   |   GLOBAL SUPPLY CHAIN — STEEL TOWERS", { baseline: "alphabetic" });

    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(13)
      .text(
        isConditional ? "CONDITIONAL PROJECT AWARD NOTIFICATION" : "OFFICIAL PROJECT AWARD NOTIFICATION",
        left,
        44
      );

    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text(
        `Ref: ${input.awardReference}   ·   Issued: ${formatDateDisplay(input.awardedAtIso)}   ·   VEGA ERP`,
        left,
        62
      );

    // Status Pill top-right
    const pillText = isConditional ? "CONDITIONAL AWARD" : "AWARDED · VP APPROVED";
    const pillWidth = 148;
    const pillX = pageWidth - left - pillWidth;
    doc
      .roundedRect(pillX, 24, pillWidth, 24, 4)
      .fill(isConditional ? AMBER_BG : EMERALD_BG);
    doc
      .fillColor(isConditional ? AMBER_TEXT : EMERALD_TEXT)
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .text(pillText, pillX, 32, { width: pillWidth, align: "center" });

    doc.y = 96;

    // --- CONDITIONAL BANNER IF APPLICABLE ---
    if (isConditional && input.conditionsNote) {
      const boxY = doc.y;
      const condText = `Conditional Award Requirements: ${input.conditionsNote}`;
      const textH = doc.font("Helvetica").fontSize(8.5).heightOfString(condText, { width: contentWidth - 20 });
      const boxH = Math.max(30, textH + 16);
      doc.roundedRect(left, boxY, contentWidth, boxH, 4).fillAndStroke(AMBER_BG, AMBER_BORDER);
      doc
        .fillColor(AMBER_TEXT)
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(condText, left + 10, boxY + 8, { width: contentWidth - 20 });
      doc.y = boxY + boxH + 10;
    }

    // --- SECTION 1: AWARD & PROJECT SUMMARY ---
    drawSectionHeader("1. Awarded Supplier & Project Overview");

    const colW = contentWidth / 2 - 6;
    const summaryY = doc.y;

    const leftRows: Array<[string, string]> = [
      ["Awarded Supplier", input.supplierName],
      ["Facility / Country", [input.plantLocation, input.supplierCountry].filter(Boolean).join(" · ") || "—"],
      ["Supplier ERP Ref.", input.supplierErpRef || "—"],
      ["Offered Incoterm", input.offeredIncoterm || "EXW"],
      ["Destination Port", input.destinationPort || "—"],
      ["Painting System", input.paintingSystem || "Standard Nordex Spec"],
    ];

    const rightRows: Array<[string, string]> = [
      ["Project Name", input.projectName],
      ["Project Code / SAP ID", [input.projectKey, input.sapProjectId].filter(Boolean).join(" · ")],
      ["Installation Country", `${input.country} (${input.region})`],
      ["Awarded Quantity", `${input.totalWtgAwarded} WTG${input.totalProjectWtgs > input.totalWtgAwarded ? ` (of ${input.totalProjectWtgs} WTG total project)` : ""}`],
      ["Target EXW Delivery", formatDateDisplay(input.deliveryDate)],
      ["Order Intake / Install", `${formatDateDisplay(input.orderIntakeDate)} / ${formatDateDisplay(input.installationStartDate)}`],
    ];

    const rowHeight = 17;
    const cardHeight = leftRows.length * rowHeight + 12;
    doc.roundedRect(left, summaryY, colW, cardHeight, 4).fillAndStroke(NORDEX_BLUE_LIGHT, BORDER_COLOR);
    doc.roundedRect(left + colW + 12, summaryY, colW, cardHeight, 4).fillAndStroke(NORDEX_BLUE_LIGHT, BORDER_COLOR);

    leftRows.forEach(([label, value], idx) => {
      const y = summaryY + 7 + idx * rowHeight;
      doc.fillColor(TEXT_MUTED).font("Helvetica-Bold").fontSize(8).text(`${label}:`, left + 8, y, { width: 92 });
      doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(8.5).text(value, left + 102, y, { width: colW - 110, ellipsis: true });
    });

    rightRows.forEach(([label, value], idx) => {
      const x = left + colW + 12;
      const y = summaryY + 7 + idx * rowHeight;
      doc.fillColor(TEXT_MUTED).font("Helvetica-Bold").fontSize(8).text(`${label}:`, x + 8, y, { width: 96 });
      doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(8.5).text(value, x + 106, y, { width: colW - 114, ellipsis: true });
    });

    doc.y = summaryY + cardHeight + 14;

    // --- SECTION 2: AWARDED SCOPE & COMMERCIAL SUMMARY ---
    drawSectionHeader("2. Awarded Tower Scope & Commercial Summary");

    const cols = [
      { label: "Tower Model", x: left, w: 225, align: "left" as const },
      { label: "WTGs", x: left + 225, w: 50, align: "center" as const },
      { label: "Share", x: left + 275, w: 55, align: "right" as const },
      { label: "Unit Price (EUR / WTG)", x: left + 330, w: 95, align: "right" as const },
      { label: "Total Awarded (EUR)", x: left + 425, w: contentWidth - 425, align: "right" as const },
    ];

    const thY = doc.y;
    doc.rect(left, thY, contentWidth, 20).fill("#E2E8F0");
    cols.forEach((c) => {
      doc
        .fillColor(TEXT_DARK)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(c.label, c.x + 5, thY + 6, { width: c.w - 10, align: c.align });
    });
    doc.y = thY + 20;

    input.allocations.forEach((alloc, idx) => {
      ensureSpace(22);
      const ry = doc.y;
      if (idx % 2 === 1) {
        doc.rect(left, ry, contentWidth, 20).fill("#F8FAFC");
      }
      doc.moveTo(left, ry + 20).lineTo(left + contentWidth, ry + 20).strokeColor(BORDER_COLOR).lineWidth(0.5).stroke();

      doc.fillColor(TEXT_DARK).font("Helvetica-Bold").fontSize(8.5).text(alloc.towerModel, cols[0].x + 5, ry + 5.5, { width: cols[0].w - 10, ellipsis: true });
      doc.font("Helvetica").text(`${alloc.wtgCount}x`, cols[1].x + 5, ry + 5.5, { width: cols[1].w - 10, align: "center" });
      doc.text(`${alloc.sharePercent.toFixed(1)}%`, cols[2].x + 5, ry + 5.5, { width: cols[2].w - 10, align: "right" });
      doc.text(fmtEur(alloc.unitCostEur), cols[3].x + 5, ry + 5.5, { width: cols[3].w - 10, align: "right" });
      doc.font("Helvetica-Bold").text(fmtEur(alloc.totalCostEur), cols[4].x + 5, ry + 5.5, { width: cols[4].w - 10, align: "right" });
      doc.y = ry + 20;
    });

    // Total Row
    ensureSpace(28);
    const totY = doc.y;
    doc.rect(left, totY, contentWidth, 24).fill(NORDEX_BLUE_LIGHT);
    doc.rect(left, totY, contentWidth, 24).strokeColor(NORDEX_BLUE).lineWidth(0.8).stroke();
    doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(9).text("TOTAL AWARDED SCOPE", cols[0].x + 5, totY + 7, { width: cols[0].w - 10 });
    doc.text(`${input.totalWtgAwarded}x`, cols[1].x + 5, totY + 7, { width: cols[1].w - 10, align: "center" });
    doc.text("—", cols[2].x + 5, totY + 7, { width: cols[2].w - 10, align: "right" });
    doc.text(fmtEur(input.weightedUnitCostEur), cols[3].x + 5, totY + 7, { width: cols[3].w - 10, align: "right" });
    doc.text(fmtEur(input.totalAwardedEur), cols[4].x + 5, totY + 7, { width: cols[4].w - 10, align: "right" });
    doc.y = totY + 34;

    // --- SECTION 3: ASSIGNED MATERIAL CONTRACTS & TECHNICAL WEIGHTS ---
    drawSectionHeader("3. Assigned Nordex Contracts & Technical Parameters");

    const contractRows: Array<[string, string]> = [
      ["Steel Plates Contract(s)", input.assignedContracts.steel.length > 0 ? input.assignedContracts.steel.join(" · ") : "Per awarded quotation / SPOT"],
      ["Flanges Contract(s)", input.assignedContracts.flanges.length > 0 ? input.assignedContracts.flanges.join(" · ") : "Per awarded quotation / SPOT"],
      ["Door Frames Contract(s)", input.assignedContracts.doorFrames.length > 0 ? input.assignedContracts.doorFrames.join(" · ") : "Per awarded quotation / SPOT"],
      ["Tower Internals Scope", input.assignedContracts.internals.length > 0 ? input.assignedContracts.internals.join(" · ") : "Per Nordex standard BoM / Pricelist"],
      [
        "Reference Weights / Tower",
        `Net Steel: ${fmtNum(input.steelTonnagePerTower)} t  ·  Gross Steel: ${fmtNum(input.grossSteelTonnagePerTower)} t  ·  Flanges: ${fmtNum(input.flangesTonnagePerTower)} t`,
      ],
    ];

    contractRows.forEach(([label, value], idx) => {
      ensureSpace(22);
      const y = doc.y;
      const valH = doc.font("Helvetica").fontSize(8.5).heightOfString(value, { width: contentWidth - 155 });
      const rowH = Math.max(19, valH + 8);
      if (idx % 2 === 0) {
        doc.rect(left, y, contentWidth, rowH).fill("#F8FAFC");
      }
      doc.moveTo(left, y + rowH).lineTo(left + contentWidth, y + rowH).strokeColor(BORDER_COLOR).lineWidth(0.5).stroke();
      doc.fillColor(TEXT_MUTED).font("Helvetica-Bold").fontSize(8).text(label, left + 6, y + 5, { width: 140 });
      doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(8.5).text(value, left + 150, y + 5, { width: contentWidth - 156 });
      doc.y = y + rowH;
    });

    doc.y += 12;

    // --- SECTION 4: MANUFACTURING SCHEDULE (IF AVAILABLE) ---
    if (input.scheduleSummary && (input.scheduleSummary.firstCw || input.scheduleSummary.firstExwDate)) {
      drawSectionHeader("4. Reference Manufacturing Schedule (Capacity Planning)");
      const sch = input.scheduleSummary;
      const schLine = [
        sch.firstExwDate ? `First EXW Date: ${formatDateDisplay(sch.firstExwDate)}` : null,
        sch.firstCw && sch.lastCw ? `Production Window: CW${sch.firstCw} – CW${sch.lastCw}` : null,
        sch.sectionsPerTower ? `Sections / Tower: ${sch.sectionsPerTower}` : null,
        sch.totalSections ? `Total Sections: ${sch.totalSections}` : null,
      ]
        .filter(Boolean)
        .join("   |   ");

      const y = doc.y;
      doc.roundedRect(left, y, contentWidth, 26, 4).fillAndStroke(NORDEX_BLUE_LIGHT, BORDER_COLOR);
      doc.fillColor(TEXT_DARK).font("Helvetica-Bold").fontSize(8.5).text(schLine || "Per agreed master schedule.", left + 10, y + 8, { width: contentWidth - 20 });
      doc.y = y + 36;
    }

    // --- OPTIONAL CUSTOM NOTE ---
    if (input.customMessage && input.customMessage.trim()) {
      ensureSpace(48);
      const y = doc.y;
      const noteText = `Buyer / Procurement Note: ${input.customMessage.trim()}`;
      const h = doc.font("Helvetica").fontSize(8.5).heightOfString(noteText, { width: contentWidth - 20 });
      const boxH = Math.max(30, h + 16);
      doc.roundedRect(left, y, contentWidth, boxH, 4).fillAndStroke("#F8FAFC", BORDER_COLOR);
      doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(8.5).text(noteText, left + 10, y + 8, { width: contentWidth - 20 });
      doc.y = y + boxH + 12;
    }

    // --- GOVERNANCE SIGN-OFF & NEXT STEPS ---
    ensureSpace(88);
    const signY = doc.y;
    doc.roundedRect(left, signY, contentWidth, 72, 4).fillAndStroke("#F8FAFC", BORDER_COLOR);
    doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(9).text("Next Steps & Governance Sign-Off", left + 10, signY + 8);
    doc
      .fillColor(TEXT_DARK)
      .font("Helvetica")
      .fontSize(8)
      .text(
        "Please review this official award confirmation and confirm production slot lock-in with your Nordex Procurement contact. Formal SAP Purchase Order(s) and technical documentation package will follow per agreed contract terms.",
        left + 10,
        signY + 22,
        { width: contentWidth - 20 }
      );
    doc
      .fillColor(TEXT_MUTED)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(
        `Prepared by: ${input.awardedByName}   ·   VP Approval: ${input.vpApprovedByName}   ·   Date: ${formatDateDisplay(input.awardedAtIso)}`,
        left + 10,
        signY + 52,
        { width: contentWidth - 20 }
      );

    // Page footers
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          `Nordex Global Supply Chain — Confidential Award Notification (${input.awardReference})`,
          left,
          doc.page.height - 28,
          { width: contentWidth - 70 }
        )
        .text(`Page ${i + 1} of ${range.count}`, pageWidth - left - 65, doc.page.height - 28, {
          width: 65,
          align: "right",
        });
    }

    doc.end();
  });
}

export function buildAwardNotificationEmailHtml(input: AwardNotificationPackageInput): string {
  const isConditional = input.awardStatus === "awarded_conditional";
  const badgeBg = isConditional ? "#FEF3C7" : "#D1FAE5";
  const badgeColor = isConditional ? "#92400E" : "#065F46";
  const badgeText = isConditional ? "CONDITIONAL AWARD" : "OFFICIAL PROJECT AWARD";

  const allocationRowsHtml = input.allocations
    .map(
      (a) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;font-weight:600;color:#0F172A;">${escapeHtml(a.towerModel)}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:center;color:#0F172A;">${a.wtgCount}x</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:right;color:#475569;">${a.sharePercent.toFixed(1)}%</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;color:#0F172A;">${escapeHtml(fmtEur(a.unitCostEur))}</td>
        <td style="padding:10px 12px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;font-weight:700;color:#0D3A6B;">${escapeHtml(fmtEur(a.totalCostEur))}</td>
      </tr>`
    )
    .join("");

  const contractsListHtml = [
    ["Steel Plates", input.assignedContracts.steel.join(" · ") || "Per awarded quotation"],
    ["Flanges", input.assignedContracts.flanges.join(" · ") || "Per awarded quotation"],
    ["Door Frames", input.assignedContracts.doorFrames.join(" · ") || "Per awarded quotation"],
    ["Internals", input.assignedContracts.internals.join(" · ") || "Per Nordex standard BoM"],
  ]
    .map(
      ([label, value]) => `
      <tr>
        <td style="padding:6px 10px;color:#475569;font-weight:600;width:150px;border-bottom:1px solid #F1F5F9;">${escapeHtml(label)}</td>
        <td style="padding:6px 10px;color:#0F172A;border-bottom:1px solid #F1F5F9;">${escapeHtml(value)}</td>
      </tr>`
    )
    .join("");

  const conditionalBanner =
    isConditional && input.conditionsNote
      ? `<div style="margin:16px 0;padding:12px 16px;background:#FFFBEB;border:1px solid #FCD34D;border-radius:8px;color:#92400E;font-size:13px;">
          <strong>Conditional Award Conditions:</strong><br/>
          ${escapeHtml(input.conditionsNote)}
        </div>`
      : "";

  const customNoteBanner =
    input.customMessage && input.customMessage.trim()
      ? `<div style="margin:16px 0;padding:12px 16px;background:#F8FAFC;border-left:4px solid #0D3A6B;border-radius:4px;color:#0F172A;font-size:13px;">
          <strong>Additional Note from Nordex Procurement:</strong><br/>
          ${escapeHtml(input.customMessage.trim()).replace(/\n/g, "<br/>")}
        </div>`
      : "";

  const scheduleInfo =
    input.scheduleSummary && (input.scheduleSummary.firstCw || input.scheduleSummary.firstExwDate)
      ? `<p style="margin:8px 0 0;font-size:12.5px;color:#334155;">
          <strong>Manufacturing Schedule:</strong>
          ${input.scheduleSummary.firstExwDate ? `First EXW ${escapeHtml(formatDateDisplay(input.scheduleSummary.firstExwDate))}` : ""}
          ${input.scheduleSummary.firstCw && input.scheduleSummary.lastCw ? ` · CW${input.scheduleSummary.firstCw}–CW${input.scheduleSummary.lastCw}` : ""}
          ${input.scheduleSummary.totalSections ? ` · ${input.scheduleSummary.totalSections} sections total` : ""}
        </p>`
      : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:24px;background:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0F172A;">
  <div style="max-width:720px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #CBD5E1;box-shadow:0 4px 12px rgba(15,23,42,0.06);">
    <div style="background:#0D3A6B;padding:24px 28px;color:#FFFFFF;">
      <div style="font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#93C5FD;font-weight:700;">
        NORDEX GLOBAL SUPPLY CHAIN — STEEL TOWERS
      </div>
      <h1 style="margin:6px 0 10px;font-size:20px;font-weight:700;color:#FFFFFF;">
        ${escapeHtml(input.projectName)} — Project Award Confirmation
      </h1>
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:700;letter-spacing:0.5px;">
        ${badgeText}
      </span>
      <span style="margin-left:10px;font-size:12px;color:#CBD5E1;">
        Ref: ${escapeHtml(input.awardReference)} · ${escapeHtml(formatDateDisplay(input.awardedAtIso))}
      </span>
    </div>

    <div style="padding:24px 28px;">
      <p style="margin:0 0 12px;font-size:14px;line-height:1.55;">
        Dear <strong>${escapeHtml(input.supplierName)}</strong> Team,
      </p>
      <p style="margin:0 0 16px;font-size:13.5px;line-height:1.55;color:#334155;">
        We are pleased to inform you that Nordex has officially ${isConditional ? "conditionally " : ""}awarded your company the tower supply scope detailed below for project <strong>${escapeHtml(input.projectName)}</strong> (${escapeHtml(input.country)}). Please find the official <strong>Award Confirmation PDF</strong> attached to this email.
      </p>

      ${conditionalBanner}
      ${customNoteBanner}

      <div style="background:#EFF4FA;border:1px solid #BFDBFE;border-radius:8px;padding:14px 16px;margin:16px 0;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#0D3A6B;letter-spacing:0.6px;margin-bottom:8px;">
          Project & Delivery Summary
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;">
          <tr>
            <td style="padding:3px 0;color:#475569;width:160px;">Project / Code:</td>
            <td style="padding:3px 0;font-weight:600;color:#0F172A;">${escapeHtml(input.projectName)} (${escapeHtml(input.projectKey)})</td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;">Destination / Region:</td>
            <td style="padding:3px 0;font-weight:600;color:#0F172A;">${escapeHtml(input.country)} · ${escapeHtml(input.region)}</td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;">Incoterm / Port:</td>
            <td style="padding:3px 0;font-weight:600;color:#0F172A;">${escapeHtml(input.offeredIncoterm)}${input.destinationPort ? ` · ${escapeHtml(input.destinationPort)}` : ""}</td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;">Target EXW Delivery:</td>
            <td style="padding:3px 0;font-weight:600;color:#0F172A;">${escapeHtml(formatDateDisplay(input.deliveryDate))}</td>
          </tr>
          <tr>
            <td style="padding:3px 0;color:#475569;">Painting System:</td>
            <td style="padding:3px 0;font-weight:600;color:#0F172A;">${escapeHtml(input.paintingSystem || "Standard Nordex Spec")}</td>
          </tr>
        </table>
        ${scheduleInfo}
      </div>

      <h3 style="margin:20px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:0.5px;color:#0D3A6B;">
        Awarded Scope & Pricing
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid #CBD5E1;border-radius:8px;overflow:hidden;">
        <thead>
          <tr style="background:#0D3A6B;color:#FFFFFF;">
            <th style="padding:9px 12px;text-align:left;font-size:11px;text-transform:uppercase;">Tower Model</th>
            <th style="padding:9px 12px;text-align:center;font-size:11px;text-transform:uppercase;">WTGs</th>
            <th style="padding:9px 12px;text-align:right;font-size:11px;text-transform:uppercase;">Share</th>
            <th style="padding:9px 12px;text-align:right;font-size:11px;text-transform:uppercase;">Unit Price</th>
            <th style="padding:9px 12px;text-align:right;font-size:11px;text-transform:uppercase;">Total (EUR)</th>
          </tr>
        </thead>
        <tbody>
          ${allocationRowsHtml}
          <tr style="background:#EFF4FA;">
            <td style="padding:10px 12px;font-weight:700;color:#0D3A6B;">TOTAL AWARDED</td>
            <td style="padding:10px 12px;text-align:center;font-weight:700;color:#0D3A6B;">${input.totalWtgAwarded}x</td>
            <td style="padding:10px 12px;text-align:right;color:#475569;">—</td>
            <td style="padding:10px 12px;text-align:right;font-family:monospace;font-weight:700;color:#0D3A6B;">${escapeHtml(fmtEur(input.weightedUnitCostEur))}</td>
            <td style="padding:10px 12px;text-align:right;font-family:monospace;font-weight:700;color:#0D3A6B;">${escapeHtml(fmtEur(input.totalAwardedEur))}</td>
          </tr>
        </tbody>
      </table>

      <h3 style="margin:20px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:0.5px;color:#0D3A6B;">
        Assigned Contracts & Material Scope
      </h3>
      <table style="width:100%;border-collapse:collapse;font-size:12.5px;border:1px solid #E2E8F0;border-radius:8px;">
        <tbody>
          ${contractsListHtml}
        </tbody>
      </table>

      <p style="margin:20px 0 0;font-size:12.5px;line-height:1.55;color:#475569;">
        Please confirm receipt of this award confirmation and production slot lock-in with your Nordex Procurement contact. Formal SAP Purchase Orders will follow accordingly.
      </p>
    </div>

    <div style="background:#F8FAFC;border-top:1px solid #E2E8F0;padding:14px 28px;font-size:11.5px;color:#64748B;">
      <strong>Nordex Global Supply Chain · VEGA ERP</strong><br/>
      Award Prepared by: ${escapeHtml(input.awardedByName)} · VP Approval: ${escapeHtml(input.vpApprovedByName)}
    </div>
  </div>
</body>
</html>
  `.trim();
}
