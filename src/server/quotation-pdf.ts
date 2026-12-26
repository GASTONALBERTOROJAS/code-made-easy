import PDFDocument from "pdfkit";
import type { AdditionalCostItem } from "../lib/additional-costs";

export interface QuotationPdfContractRow {
  isSpot?: boolean;
  component: string;
  contract: string;
  baselinePrice: number | null;
  currency: string;
  surcharges: number | null;
  contractIncoterm: string;
  portOfEntry: string;
  exchangeRate: number | null;
  logisticCost: number | null;
  deliveryIncoterm: string;
  handlingFeePct: number | null;
  antiDumpingPct: number | null;
  tariffPct: number | null;
  quantity: number | null;
}

export interface QuotationPdfInternalSubComponent {
  id: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  comments?: string | null;
}

export interface QuotationPdfInternalRow {
  component: string;
  subSpecs?: Array<{ label: string; value: string }>;
  contract: string;
  baselinePrice: number;
  towerManufacturerPrice?: number | null;
  currency: string;
  contractIncoterm: string;
  exchangeRate: number;
  logisticCost: number;
  deliveryIncoterm: string;
  handlingFeePct: number;
  antiDumpingPct: number;
  tariffPct: number;
  quantity: number;
  comments?: string | null;
  notRequired?: boolean;
  subComponents?: QuotationPdfInternalSubComponent[];
}

export interface QuotationPdfConversionItem {
  name: string;
  category?: string;
  localCost?: number;
  cost: number;
  comments?: string | null;
}

export interface QuotationPdfTcoRow {
  category: string;
  parameter: string;
  specification: string;
  impact: string;
}

export interface QuotationPdfDoorDirectives {
  securityDoorLock: string;
  openDoorDetection: string;
  corrosionProtection: string;
}

export interface QuotationPdfConsolidatedTotal {
  currency: string;
  symbol: string;
  totalPerTower: number;
  totalProject: number;
}

export interface QuotationPdfInput {
  offerId: string;
  supplierErpRef?: string | null;
  projectName: string;
  sapProjectCode?: string | null;
  milestone?: string | null;
  manufacturerName: string;
  towerModel: string;
  towerVariant?: string | null;
  drawingNoIec?: string | null;
  drawingNoDibt?: string | null;
  drawingRevision?: string | null;
  wtgCount: number;
  netSteelTonnage?: number;
  scrapPct?: number;
  grossSteelTonnage: number;
  offeredIncoterm: string;
  hasDiscount: boolean;
  discountTerms?: string | null;
  conversionCurrency: string;
  conversionTargetCurrency: string;
  conversionExchangeRate: number;
  submittedAtIso: string;
  quoteValidityDays?: number | null;
  quoteValidUntil?: string | null;
  additionalCosts?: AdditionalCostItem[];
  recipients: string[];
  steelContracts: QuotationPdfContractRow[];
  flangesContracts: QuotationPdfContractRow[];
  doorFramesContracts: QuotationPdfContractRow[];
  doorFrameDirectives?: QuotationPdfDoorDirectives | null;
  internalsContracts?: QuotationPdfInternalRow[];
  conversionItems: QuotationPdfConversionItem[];
  conversionTotalLocalPerTower?: number;
  conversionTotalPerTower: number;
  conversionTotalProject: number;
  tcoRows?: QuotationPdfTcoRow[];
  consolidatedTotals?: QuotationPdfConsolidatedTotal[];
  grandTotalPerTowerEur: number;
  grandTotalProjectEur: number;
}

const NORDEX_BLUE = "#0D3A6B";
const NORDEX_BLUE_LIGHT = "#EFF4FA";
const AMBER_BG = "#FEF3C7";
const AMBER_TEXT = "#92400E";
const BORDER_COLOR = "#CBD5E1";
const TEXT_DARK = "#0F172A";
const TEXT_MUTED = "#475569";

const CURRENCY_SYMBOLS: Record<string, string> = {
  EUR: "€",
  USD: "$",
  CNY: "¥",
  RMB: "¥",
  GBP: "£",
  BRL: "R$",
  INR: "₹",
  TRY: "₺",
};

function fmtMoney(val: number | null | undefined, currency = "EUR"): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const formatted = val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sym = CURRENCY_SYMBOLS[currency] || currency;
  return `${sym} ${formatted}`;
}

function fmtNum(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function calcContractRowLandedEur(
  row: QuotationPdfContractRow,
  zeroLogisticOnDap: boolean
): { totalEachEur: number; totalRowEur: number } {
  const fx = row.exchangeRate && row.exchangeRate > 0 ? row.exchangeRate : 1.0;
  const pricePlusSurcharge = (row.baselinePrice ?? 0) + (row.surcharges ?? 0);
  const baseEur = row.currency === "USD" ? pricePlusSurcharge / fx : pricePlusSurcharge;
  const isDap =
    zeroLogisticOnDap &&
    ((row.contractIncoterm || "").toUpperCase() === "DAP" ||
      (row.deliveryIncoterm || "").toUpperCase() === "DAP");
  const logisticEur = isDap ? 0 : (row.logisticCost ?? 0);
  const dutiesPct = ((row.antiDumpingPct ?? 0) + (row.tariffPct ?? 0)) / 100;
  const handlingEur = (baseEur + logisticEur) * ((row.handlingFeePct ?? 0) / 100);
  const totalEachEur = baseEur * (1 + dutiesPct) + logisticEur + handlingEur;
  const totalRowEur = totalEachEur * (row.quantity ?? 0);
  return { totalEachEur, totalRowEur };
}

function calcInternalRowLandedEur(row: QuotationPdfInternalRow): {
  totalEachEur: number;
  totalRowEur: number;
  subComponentsTotalEur: number;
} {
  if (row.notRequired) {
    return { totalEachEur: 0, totalRowEur: 0, subComponentsTotalEur: 0 };
  }
  const fx = row.exchangeRate > 0 ? row.exchangeRate : 1.0;
  const baseEur = row.currency === "USD" ? row.baselinePrice / fx : row.baselinePrice;
  const dutiesEur = baseEur * (((row.antiDumpingPct || 0) + (row.tariffPct || 0)) / 100);
  const logisticEur = row.logisticCost || 0;
  const handlingEur = (baseEur + logisticEur) * ((row.handlingFeePct || 0) / 100);
  const subComponentsTotalEur = (row.subComponents || []).reduce(
    (sum, sc) => sum + (Number(sc.totalPrice) || (Number(sc.quantity) || 0) * (Number(sc.unitPrice) || 0)),
    0
  );
  const totalEachEur = baseEur + dutiesEur + logisticEur + handlingEur + subComponentsTotalEur;
  const totalRowEur = totalEachEur * (row.quantity || 0);
  return { totalEachEur, totalRowEur, subComponentsTotalEur };
}

export async function generateQuotationPdf(
  input: QuotationPdfInput
): Promise<{ buffer: Buffer; filename: string }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 32,
      bufferPages: true,
      info: {
        Title: `Nordex Complete Quotation Copy - ${input.offerId}`,
        Author: "Nordex Partner Portal — VEGA ERP",
        Subject: `Complete Official Quotation Confirmation for ${input.projectName}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", (err: Error) => reject(err));
    doc.on("end", () => {
      const safeOffer = input.offerId.replace(/[^A-Za-z0-9_-]/g, "_");
      const safeMfr = input.manufacturerName.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 30);
      resolve({
        buffer: Buffer.concat(chunks),
        filename: `Nordex_Quotation_${safeOffer}_${safeMfr}.pdf`,
      });
    });

    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const margin = 32;
    const contentW = pageW - margin * 2;
    const bottomLimit = pageH - 44;

    const ensureSpace = (neededHeight: number): boolean => {
      if (doc.y + neededHeight > bottomLimit) {
        doc.addPage();
        doc.y = margin;
        return true;
      }
      return false;
    };

    const drawSingleLine = (
      text: string,
      x: number,
      y: number,
      opts: { width: number; align?: "left" | "center" | "right"; ellipsis?: boolean }
    ) => {
      doc.text(text, x, y, {
        width: opts.width,
        align: opts.align ?? "left",
        ellipsis: opts.ellipsis ?? true,
        lineBreak: false,
      });
    };

    const submittedFormatted = new Date(input.submittedAtIso).toLocaleString("en-GB", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });

    // --- HEADER BANNER ---
    doc.rect(0, 0, pageW, 62).fill(NORDEX_BLUE);
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(16)
      .text("NORDEX PARTNER PORTAL", margin, 14);
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text("COMPLETE OFFICIAL QUOTATION SUBMISSION COPY — VEGA PROCUREMENT PLATFORM", margin, 35);

    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(`${input.offerId}  ·  ${input.manufacturerName}`, pageW - margin - 300, 16, {
        width: 300,
        align: "right",
      });
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Submitted: ${submittedFormatted}`, pageW - margin - 300, 32, {
        width: 300,
        align: "right",
      });
    if (input.quoteValidityDays && input.quoteValidUntil) {
      const untilParts = input.quoteValidUntil.split("-");
      const untilDisplay =
        untilParts.length === 3
          ? `${untilParts[2]}/${untilParts[1]}/${untilParts[0]}`
          : input.quoteValidUntil;
      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .text(
          `Offer Validity: ${input.quoteValidityDays} days (Valid until ${untilDisplay})`,
          pageW - margin - 300,
          46,
          {
            width: 300,
            align: "right",
          }
        );
    }

    doc.y = 74;

    // --- HEADER KPI STRIP (Matches Portal Top Cards) ---
    const metaBoxY = doc.y;
    const metaBoxH = 56;
    doc
      .roundedRect(margin, metaBoxY, contentW, metaBoxH, 5)
      .fillAndStroke(NORDEX_BLUE_LIGHT, BORDER_COLOR);

    const primaryDrawingValue =
      input.drawingNoIec || input.drawingNoDibt || "TBD / Pending";
    const drawingSubParts: string[] = [];
    if (input.drawingNoIec && input.drawingNoDibt) {
      drawingSubParts.push(`DIBt: ${input.drawingNoDibt}`);
    } else if (input.drawingNoIec) {
      drawingSubParts.push("IEC Standard");
    } else if (input.drawingNoDibt) {
      drawingSubParts.push("DIBt Standard");
    } else {
      drawingSubParts.push("Teamcenter Pending");
    }
    if (input.drawingRevision) {
      drawingSubParts.push(`Rev. ${input.drawingRevision}`);
    }

    const metaCols = [
      {
        label: "OFFER ID",
        value: input.offerId,
        sub: input.supplierErpRef ? `Supplier Ref: ${input.supplierErpRef}` : "Official RFQ Tender",
      },
      {
        label: "PROJECT / SAP",
        value: input.projectName || "—",
        sub: input.sapProjectCode ? `SAP: ${input.sapProjectCode}` : "Master Schedule",
      },
      {
        label: "MILESTONE",
        value: input.milestone || "M1 - Quotation",
        sub: `Incoterm: ${input.offeredIncoterm}`,
      },
      {
        label: "TOWER TYPE",
        value: input.towerModel || "—",
        sub: input.towerVariant ? `Variant: ${input.towerVariant}` : "Complete Scope",
      },
      {
        label: "MAIN DRAWING NO.",
        value: primaryDrawingValue,
        sub: drawingSubParts.join(" · "),
      },
      {
        label: "TOWER QUANTITY",
        value: `${input.wtgCount} Towers (WTG)`,
        sub: `Gross Steel: ${fmtNum(input.grossSteelTonnage, 0)} t`,
      },
    ];
    const colW = contentW / metaCols.length;

    metaCols.forEach((col, i) => {
      const x = margin + i * colW + 7;
      if (i > 0) {
        doc
          .moveTo(margin + i * colW, metaBoxY + 8)
          .lineTo(margin + i * colW, metaBoxY + metaBoxH - 8)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.6)
          .stroke();
      }
      doc.fillColor(TEXT_MUTED).font("Helvetica-Bold").fontSize(6.6).text(col.label, x, metaBoxY + 9, { width: colW - 12, lineBreak: false, ellipsis: true });
      doc.fillColor(TEXT_DARK).font("Helvetica-Bold").fontSize(8.2).text(col.value, x, metaBoxY + 21, { width: colW - 12, lineBreak: false, ellipsis: true });
      doc.fillColor(TEXT_MUTED).font("Helvetica").fontSize(6.9).text(col.sub, x, metaBoxY + 37, { width: colW - 12, lineBreak: false, ellipsis: true });
    });

    doc.y = metaBoxY + metaBoxH + 10;

    // --- HELPER: SECTION TITLE ---
    const drawSectionHeader = (title: string, subtitle?: string) => {
      ensureSpace(44);
      const y = doc.y + 4;
      doc.rect(margin, y, 4, 14).fill(NORDEX_BLUE);
      doc
        .fillColor(NORDEX_BLUE)
        .font("Helvetica-Bold")
        .fontSize(10.5)
        .text(title, margin + 10, y + 1, { continued: Boolean(subtitle) });
      if (subtitle) {
        doc
          .fillColor(TEXT_MUTED)
          .font("Helvetica")
          .fontSize(8.2)
          .text(`   ${subtitle}`);
      }
      doc.y = y + 20;
    };

    // Track section totals for the executive summary table
    let steelSectionTotal = 0;
    let flangesSectionTotal = 0;
    let doorFramesSectionTotal = 0;
    let internalsSectionTotal = 0;

    // --- HELPER: PROCUREMENT CONTRACT MATRIX TABLE ---
    const drawContractTable = (
      title: string,
      unitLabel: string,
      logisticUnit: string,
      rows: QuotationPdfContractRow[],
      zeroLogisticOnDap: boolean,
      extraBanner?: () => void,
      hideQuantityColumn: boolean = false
    ): number => {
      const spotCount = rows.filter((r) => r.isSpot).length;
      drawSectionHeader(
        title,
        spotCount > 0 ? `(${rows.length} rows · includes ${spotCount} SPOT)` : `(${rows.length} rows)`
      );

      if (extraBanner) extraBanner();

      if (rows.length === 0) {
        doc.fillColor(TEXT_MUTED).font("Helvetica-Oblique").fontSize(8.2).text("No contracts provided.", margin);
        doc.moveDown(0.7);
        return 0;
      }

      const columns = hideQuantityColumn
        ? [
            { label: "Component", w: 108, align: "left" as const },
            { label: "Contract", w: 87, align: "center" as const },
            { label: "Baseline", w: 62, align: "right" as const },
            { label: "Surch.", w: 46, align: "right" as const },
            { label: "Inc.", w: 34, align: "center" as const },
            { label: "Port of Entry", w: 83, align: "left" as const },
            { label: "FX", w: 36, align: "right" as const },
            { label: `Log. ${logisticUnit}`, w: 54, align: "right" as const },
            { label: "Deliv.", w: 36, align: "center" as const },
            { label: "Hdl%", w: 34, align: "right" as const },
            { label: "AD%", w: 34, align: "right" as const },
            { label: "Tar%", w: 34, align: "right" as const },
            { label: "Total Each", w: 62, align: "right" as const },
            { label: "Row Total €", w: 67.89, align: "right" as const },
          ]
        : [
            { label: "Component", w: 88, align: "left" as const },
            { label: "Contract", w: 72, align: "center" as const },
            { label: "Baseline", w: 62, align: "right" as const },
            { label: "Surch.", w: 46, align: "right" as const },
            { label: "Inc.", w: 34, align: "center" as const },
            { label: "Port of Entry", w: 68, align: "left" as const },
            { label: "FX", w: 36, align: "right" as const },
            { label: `Log. ${logisticUnit}`, w: 54, align: "right" as const },
            { label: "Deliv.", w: 36, align: "center" as const },
            { label: "Hdl%", w: 34, align: "right" as const },
            { label: "AD%", w: 34, align: "right" as const },
            { label: "Tar%", w: 34, align: "right" as const },
            { label: `Qty (${unitLabel})`, w: 50, align: "right" as const },
            { label: "Total Each", w: 62, align: "right" as const },
            { label: "Row Total €", w: 67.89, align: "right" as const },
          ];

        const drawHeaderRow = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7);
        for (const c of columns) {
          drawSingleLine(c.label, x + 3, y + 5, { width: c.w - 6, align: c.align });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawHeaderRow();

      let totalQty = 0;
      let totalLanded = 0;

      rows.forEach((row, idx) => {
        if (ensureSpace(20)) {
          drawHeaderRow();
        }
        const y = doc.y;
        const rowH = 18;
        const { totalEachEur, totalRowEur } = calcContractRowLandedEur(row, zeroLogisticOnDap);
        totalQty += row.quantity ?? 0;
        totalLanded += totalRowEur;

        const isSpot = Boolean(row.isSpot);
        const bg = isSpot ? AMBER_BG : idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF";
        doc.rect(margin, y, contentW, rowH).fill(bg);
        doc
          .moveTo(margin, y + rowH)
          .lineTo(margin + contentW, y + rowH)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.4)
          .stroke();

        const cells = [
          row.component || "—",
          isSpot ? "SPOT" : (row.contract || "—"),
          fmtMoney(row.baselinePrice, row.currency),
          fmtMoney(row.surcharges, row.currency),
          row.contractIncoterm || "—",
          row.portOfEntry || "—",
          fmtNum(row.exchangeRate, 3),
          fmtMoney(row.logisticCost, "EUR"),
          row.deliveryIncoterm || "—",
          row.handlingFeePct !== null ? `${fmtNum(row.handlingFeePct, 1)}%` : "—",
          row.antiDumpingPct !== null ? `${fmtNum(row.antiDumpingPct, 1)}%` : "—",
          row.tariffPct !== null ? `${fmtNum(row.tariffPct, 1)}%` : "—",
          ...(hideQuantityColumn ? [] : [fmtNum(row.quantity, unitLabel === "Tn" ? 0 : 1)]),
          fmtMoney(totalEachEur, "EUR"),
          fmtMoney(totalRowEur, "EUR"),
        ];

        let x = margin;
        const totalColStartIdx = columns.length - 2;
        cells.forEach((val, ci) => {
          const col = columns[ci];
          const isSpotCell = isSpot && ci === 1;
          doc
            .fillColor(isSpotCell ? AMBER_TEXT : ci >= totalColStartIdx ? NORDEX_BLUE : TEXT_DARK)
            .font(isSpotCell || ci >= totalColStartIdx ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.1);
          drawSingleLine(val, x + 3, y + 5, { width: col.w - 6, align: col.align });
          x += col.w;
        });

        doc.y = y + rowH;
      });

      ensureSpace(22);
      const fy = doc.y;
      const weightedDap = totalQty > 0 ? totalLanded / totalQty : 0;
      doc.rect(margin, fy, contentW, 20).fill(NORDEX_BLUE_LIGHT);
      doc
        .moveTo(margin, fy)
        .lineTo(margin + contentW, fy)
        .strokeColor(NORDEX_BLUE)
        .lineWidth(0.8)
        .stroke();

      doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(7.5);
      drawSingleLine("TOTAL / WEIGHTED DAP", margin + 4, fy + 6, { width: 200 });
      drawSingleLine(
        hideQuantityColumn
          ? `Weighted DAP: ${fmtMoney(weightedDap, "EUR")}   |   Total Section: ${fmtMoney(totalLanded, "EUR")}`
          : `Total Qty: ${fmtNum(totalQty, unitLabel === "Tn" ? 0 : 1)} ${unitLabel}   |   Weighted DAP: ${fmtMoney(weightedDap, "EUR")}   |   Total Section: ${fmtMoney(totalLanded, "EUR")}`,
        margin + 210,
        fy + 6,
        { width: contentW - 216, align: "right" }
      );
      doc.y = fy + 26;
      return totalLanded;
    };

    // --- SECTION 1: STEEL PLATES (+ Net / Scrap / Gross Balance) ---
    steelSectionTotal = drawContractTable(
      "1. STEEL PLATES CONTRACT",
      "Tn",
      "€/TN",
      input.steelContracts,
      false,
      () => {
        if (input.netSteelTonnage !== undefined || input.grossSteelTonnage > 0) {
          ensureSpace(26);
          const by = doc.y;
          const net = input.netSteelTonnage ?? Math.round(input.grossSteelTonnage / 1.03);
          const gross = input.grossSteelTonnage;
          const scrapT = Math.max(0, gross - net);
          const scrapPct =
            input.scrapPct !== undefined ? input.scrapPct : net > 0 ? (scrapT / net) * 100 : 0;
          doc.roundedRect(margin, by, contentW, 22, 4).fillAndStroke("#F8FAFC", BORDER_COLOR);
          doc
            .fillColor(TEXT_MUTED)
            .font("Helvetica-Bold")
            .fontSize(7.5)
            .text(
              `STEEL TONNAGE BALANCE:    Net Steel (Nordex): ${fmtNum(net, 0)} t    →    Scrap Allowance: +${fmtNum(scrapPct, 1)}% (+${fmtNum(scrapT, 0)} t)    →    Gross Steel (Tower Manufacturer): ${fmtNum(gross, 0)} t`,
              margin + 10,
              by + 7,
              { width: contentW - 20 }
            );
          doc.y = by + 28;
        }
      }
    );

    // --- SECTION 2: FLANGES ---
    flangesSectionTotal = drawContractTable(
      "2. FLANGES CONTRACT",
      "Sets",
      "€/Set",
      input.flangesContracts,
      true,
      undefined,
      true
    );

    // --- SECTION 3: DOOR FRAMES (+ TCO Technical Directives) ---
    doorFramesSectionTotal = drawContractTable(
      "3. DOOR FRAMES CONTRACT",
      "Units",
      "€/Unit",
      input.doorFramesContracts,
      false,
      undefined,
      true
    );

    if (input.doorFrameDirectives) {
      ensureSpace(44);
      const dy = doc.y;
      const boxH = 38;
      doc.roundedRect(margin, dy, contentW, boxH, 4).fillAndStroke("#F8FAFC", BORDER_COLOR);
      const dCols = [
        { label: "SECURITY DOOR LOCK (TCO)", value: input.doorFrameDirectives.securityDoorLock },
        { label: "OPEN DOOR DETECTION (TCO)", value: input.doorFrameDirectives.openDoorDetection },
        { label: "CORROSION PROTECTION (TCO)", value: input.doorFrameDirectives.corrosionProtection },
      ];
      const dw = contentW / 3;
      dCols.forEach((dc, idx) => {
        const dx = margin + idx * dw + 8;
        if (idx > 0) {
          doc
            .moveTo(margin + idx * dw, dy + 6)
            .lineTo(margin + idx * dw, dy + boxH - 6)
            .strokeColor(BORDER_COLOR)
            .lineWidth(0.5)
            .stroke();
        }
        doc.fillColor(TEXT_MUTED).font("Helvetica-Bold").fontSize(6.6).text(dc.label, dx, dy + 6, { width: dw - 16 });
        doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(7.4).text(dc.value || "—", dx, dy + 16, { width: dw - 16, ellipsis: true });
      });
      doc.y = dy + boxH + 8;
    }

    // --- SECTION 4: TOWER INTERNALS (Full table with subSpecs) ---
    if (input.internalsContracts && input.internalsContracts.length > 0) {
      drawSectionHeader("4. TOWER INTERNALS", `(${input.internalsContracts.length} components)`);
      const intCols = [
        { label: "Component & Sub-Specifications", w: 214, align: "left" as const },
        { label: "Contract", w: 96, align: "left" as const },
        { label: "Baseline", w: 68, align: "right" as const },
        { label: "Inc.", w: 38, align: "center" as const },
        { label: "FX", w: 38, align: "right" as const },
        { label: "Logistic €", w: 60, align: "right" as const },
        { label: "Deliv.", w: 40, align: "center" as const },
        { label: "Hdl%", w: 38, align: "right" as const },
        { label: "AD%", w: 36, align: "right" as const },
        { label: "Tar%", w: 36, align: "right" as const },
        { label: "Total Each", w: 56, align: "right" as const },
        { label: "Row Total €", w: 57.89, align: "right" as const },
      ];

      const drawIntHeader = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(6.9);
        for (const c of intCols) {
          doc.text(c.label, x + 3, y + 5, { width: c.w - 6, align: c.align, ellipsis: true });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawIntHeader();

      input.internalsContracts.forEach((row, idx) => {
        const subParts: string[] = [];
        if (row.subSpecs && row.subSpecs.length > 0) {
          subParts.push(row.subSpecs.map((s) => `${s.label}: ${s.value}`).join(" · "));
        }
        if (row.comments && row.comments.trim()) {
          subParts.push(`Note: ${row.comments.trim()}`);
        }
        const subText = subParts.join("  |  ");
        const rowH = subText ? 28 : 18;

        if (ensureSpace(rowH + 2)) {
          drawIntHeader();
        }
        const y = doc.y;
        const { totalEachEur, totalRowEur } = calcInternalRowLandedEur(row);
        internalsSectionTotal += totalRowEur;

        doc.rect(margin, y, contentW, rowH).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
        doc
          .moveTo(margin, y + rowH)
          .lineTo(margin + contentW, y + rowH)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.4)
          .stroke();

        // Component + subSpecs
        doc.fillColor(row.notRequired ? TEXT_MUTED : TEXT_DARK).font("Helvetica-Bold").fontSize(7.2);
        drawSingleLine(
          row.notRequired ? `${row.component} [NOT REQUIRED]` : row.component,
          margin + 3,
          y + 4,
          { width: intCols[0].w - 6 }
        );
        if (subText) {
          doc.fillColor(TEXT_MUTED).font("Helvetica").fontSize(6.3);
          drawSingleLine(subText, margin + 3, y + 15, { width: intCols[0].w - 6 });
        }

        const otherCells = row.notRequired
          ? ["Not required", "—", "—", "—", "—", "—", "—", "—", "—", "—", "—"]
          : [
              row.contract || "—",
              fmtMoney(row.baselinePrice, row.currency),
              row.contractIncoterm || "—",
              fmtNum(row.exchangeRate, 3),
              fmtMoney(row.logisticCost, "EUR"),
              row.deliveryIncoterm || "—",
              `${fmtNum(row.handlingFeePct, 1)}%`,
              `${fmtNum(row.antiDumpingPct, 1)}%`,
              `${fmtNum(row.tariffPct, 1)}%`,
              fmtMoney(totalEachEur, "EUR"),
              fmtMoney(totalRowEur, "EUR"),
            ];

        let x = margin + intCols[0].w;
        const textY = subText ? y + 9 : y + 5;
        otherCells.forEach((val, ci) => {
          const col = intCols[ci + 1];
          const isTotalCol = ci >= 9;
          doc
            .fillColor(isTotalCol ? NORDEX_BLUE : TEXT_DARK)
            .font(isTotalCol ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7);
          drawSingleLine(val, x + 3, textY, { width: col.w - 6, align: col.align });
          x += col.w;
        });

        doc.y = y + rowH;

        // Render sub-components indented below parent row
        if (Array.isArray(row.subComponents) && row.subComponents.length > 0) {
          row.subComponents.forEach((sc) => {
            const scTotal = Number(sc.totalPrice) || (Number(sc.quantity) || 0) * (Number(sc.unitPrice) || 0);
            const scRowH = 16;
            if (ensureSpace(scRowH + 2)) {
              drawIntHeader();
            }
            const sy = doc.y;
            doc.rect(margin, sy, contentW, scRowH).fill("#F1F5F9");
            doc
              .moveTo(margin, sy + scRowH)
              .lineTo(margin + contentW, sy + scRowH)
              .strokeColor(BORDER_COLOR)
              .lineWidth(0.3)
              .stroke();
            const label = `↳ ${sc.name || "Sub-component"}${sc.comments ? ` (${sc.comments})` : ""}`;
            doc.fillColor(TEXT_MUTED).font("Helvetica-Oblique").fontSize(6.6);
            drawSingleLine(label, margin + 10, sy + 4, { width: intCols[0].w + intCols[1].w - 14 });
            doc.fillColor(TEXT_MUTED).font("Helvetica").fontSize(6.6);
            drawSingleLine(
              `Qty ${fmtNum(sc.quantity, 0)} × ${fmtMoney(sc.unitPrice, "EUR")} = ${fmtMoney(scTotal, "EUR")}`,
              margin + contentW - 220,
              sy + 4,
              { width: 214, align: "right" }
            );
            doc.y = sy + scRowH;
          });
        }
      });

      ensureSpace(22);
      const fy = doc.y;
      doc.rect(margin, fy, contentW, 20).fill(NORDEX_BLUE_LIGHT);
      doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(7.5);
      drawSingleLine(`TOTAL TOWER INTERNALS:   ${fmtMoney(internalsSectionTotal, "EUR")}`, margin + 4, fy + 6, {
        width: contentW - 10,
        align: "right",
      });
      doc.y = fy + 26;
    }

    // --- SECTION 5: CONVERSION (ALL operations + Commercial Terms) ---
    drawSectionHeader(
      "5. CONVERSION MANUFACTURING BREAKDOWN",
      `(${input.conversionItems.length} operations · Input: ${input.conversionCurrency} → Target: ${input.conversionTargetCurrency} @ FX ${fmtNum(input.conversionExchangeRate, 3)})`
    );

    // Commercial terms ribbon (Incoterm, Discount, Currencies)
    ensureSpace(28);
    const termY = doc.y;
    const discountStr = input.hasDiscount
      ? `Yes — ${input.discountTerms?.trim() || "Applicable"}`
      : "No commercial discount declared";
    doc.roundedRect(margin, termY, contentW, 22, 4).fillAndStroke("#F8FAFC", BORDER_COLOR);
    doc
      .fillColor(TEXT_MUTED)
      .font("Helvetica-Bold")
      .fontSize(7.4)
      .text(
        `COMMERCIAL TERMS:    Offered Incoterm: ${input.offeredIncoterm}    |    Input Currency: ${input.conversionCurrency}    |    Target Currency: ${input.conversionTargetCurrency} (FX: ${fmtNum(input.conversionExchangeRate, 3)})    |    Discount: ${discountStr}`,
        margin + 10,
        termY + 7,
        { width: contentW - 20, ellipsis: true }
      );
    doc.y = termY + 28;

    const showLocalCol = input.conversionCurrency !== input.conversionTargetCurrency;
    const convCols = showLocalCol
      ? [
          { label: "Category", w: 120, align: "left" as const },
          { label: "Manufacturing Operation / Line Item", w: 215, align: "left" as const },
          { label: `Unit (${input.conversionCurrency})`, w: 82, align: "right" as const },
          { label: `Unit (${input.conversionTargetCurrency})`, w: 85, align: "right" as const },
          { label: `Project (${input.conversionTargetCurrency})`, w: 92, align: "right" as const },
          { label: "Supplier Comments / Notes", w: contentW - 594, align: "left" as const },
        ]
      : [
          { label: "Category", w: 130, align: "left" as const },
          { label: "Manufacturing Operation / Line Item", w: 240, align: "left" as const },
          { label: `Cost / Tower (${input.conversionTargetCurrency})`, w: 100, align: "right" as const },
          { label: `Project Total (${input.conversionTargetCurrency})`, w: 110, align: "right" as const },
          { label: "Supplier Comments / Notes", w: contentW - 580, align: "left" as const },
        ];

    const drawConvHeader = () => {
      const y = doc.y;
      doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
      let x = margin;
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.2);
      for (const c of convCols) {
        doc.text(c.label, x + 4, y + 5, { width: c.w - 8, align: c.align, ellipsis: true });
        x += c.w;
      }
      doc.y = y + 18;
    };

    drawConvHeader();

    // Render ALL conversion items so the copy reflects the complete form
    input.conversionItems.forEach((item, idx) => {
      const commentText = item.comments?.trim() || "—";
      const commentW = convCols[convCols.length - 1].w - 8;
      doc.font("Helvetica").fontSize(7.2);
      const commentH = doc.heightOfString(commentText, { width: commentW });
      const rowH = Math.max(18, Math.min(44, Math.ceil(commentH) + 8));

      if (ensureSpace(rowH + 2)) {
        drawConvHeader();
      }
      const y = doc.y;
      doc.rect(margin, y, contentW, rowH).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
      doc
        .moveTo(margin, y + rowH)
        .lineTo(margin + contentW, y + rowH)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.4)
        .stroke();

      const cells = showLocalCol
        ? [
            item.category || "Conversion",
            item.name,
            fmtMoney(item.localCost ?? item.cost * input.conversionExchangeRate, input.conversionCurrency),
            fmtMoney(item.cost, input.conversionTargetCurrency),
            fmtMoney(item.cost * input.wtgCount, input.conversionTargetCurrency),
            commentText,
          ]
        : [
            item.category || "Conversion",
            item.name,
            fmtMoney(item.cost, input.conversionTargetCurrency),
            fmtMoney(item.cost * input.wtgCount, input.conversionTargetCurrency),
            commentText,
          ];

      let x = margin;
      cells.forEach((val, ci) => {
        const col = convCols[ci];
        const isCostCol = showLocalCol ? ci >= 2 && ci <= 4 : ci === 2 || ci === 3;
        doc
          .fillColor(isCostCol ? NORDEX_BLUE : ci === 0 ? TEXT_MUTED : TEXT_DARK)
          .font(isCostCol ? "Helvetica-Bold" : "Helvetica")
          .fontSize(7.2)
          .text(val, x + 4, y + 5, {
            width: col.w - 8,
            align: col.align,
            ellipsis: ci !== cells.length - 1,
          });
        x += col.w;
      });
      doc.y = y + rowH;
    });

    ensureSpace(22);
    const convFy = doc.y;
    doc.rect(margin, convFy, contentW, 20).fill(NORDEX_BLUE_LIGHT);
    doc
      .fillColor(NORDEX_BLUE)
      .font("Helvetica-Bold")
      .fontSize(7.8)
      .text(
        `CONVERSION SUBTOTAL:   ${fmtMoney(input.conversionTotalPerTower, input.conversionTargetCurrency)} / tower   |   ${fmtMoney(input.conversionTotalProject, input.conversionTargetCurrency)} project total (${input.wtgCount} WTGs)`,
        margin + 6,
        convFy + 6,
        { width: contentW - 12, align: "right" }
      );
    doc.y = convFy + 26;

    // --- SECTION 6: TCO CONFIGURATION (Complete) ---
    if (input.tcoRows && input.tcoRows.length > 0) {
      drawSectionHeader("6. TCO CONFIGURATION & TECHNICAL DIRECTIVES", `(${input.tcoRows.length} baseline requirements)`);

      const tcoCols = [
        { label: "Category", w: 145, align: "left" as const },
        { label: "Technical Parameter", w: 175, align: "left" as const },
        { label: "Contractual Specification (TCO)", w: 275, align: "left" as const },
        { label: "Manufacturing Impact", w: contentW - 595, align: "left" as const },
      ];

      const drawTcoHeader = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.2);
        for (const c of tcoCols) {
          doc.text(c.label, x + 4, y + 5, { width: c.w - 8, align: c.align });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawTcoHeader();

      input.tcoRows.forEach((row, idx) => {
        doc.font("Helvetica").fontSize(7.2);
        const hSpec = doc.heightOfString(row.specification || "—", { width: tcoCols[2].w - 8 });
        const hImpact = doc.heightOfString(row.impact || "—", { width: tcoCols[3].w - 8 });
        const hParam = doc.heightOfString(row.parameter || "—", { width: tcoCols[1].w - 8 });
        const rowH = Math.max(20, Math.ceil(Math.max(hSpec, hImpact, hParam)) + 9);

        if (ensureSpace(rowH + 2)) {
          drawTcoHeader();
        }
        const y = doc.y;
        doc.rect(margin, y, contentW, rowH).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
        doc
          .moveTo(margin, y + rowH)
          .lineTo(margin + contentW, y + rowH)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.4)
          .stroke();

        const cells = [row.category, row.parameter, row.specification, row.impact];
        let x = margin;
        cells.forEach((val, ci) => {
          const col = tcoCols[ci];
          doc
            .fillColor(ci === 0 ? NORDEX_BLUE : ci === 3 ? TEXT_MUTED : TEXT_DARK)
            .font(ci === 0 || ci === 1 ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.2)
            .text(val || "—", x + 4, y + 5, { width: col.w - 8, align: col.align });
          x += col.w;
        });

        doc.y = y + rowH;
      });

      doc.y += 10;
    }

    // --- 7. ADDITIONAL / OPTIONAL COSTS ---
    const validAdditionalCosts = (input.additionalCosts || []).filter(
      (item) => (item.description && item.description.trim() !== "") || (Number(item.costPerTower) || 0) > 0
    );
    const additionalPerTowerTotal = validAdditionalCosts.reduce(
      (sum, item) => sum + (Number(item.costPerTower) || 0),
      0
    );
    const additionalProjectTotal = additionalPerTowerTotal * Math.max(1, input.wtgCount);

    if (validAdditionalCosts.length > 0) {
      drawSectionHeader(
        "7. ADDITIONAL LOGISTICS & OPTIONAL COSTS",
        `(${validAdditionalCosts.length} item${validAdditionalCosts.length === 1 ? "" : "s"} · Logistics items classified under Logistics, never Conversion)`
      );

      const addCols = [
        { label: "#", w: 26, align: "center" as const },
        { label: "Category", w: 68, align: "center" as const },
        { label: "Description", w: 204, align: "left" as const },
        { label: "Cost / Tower (EUR)", w: 110, align: "right" as const },
        { label: `Total Project (${input.wtgCount} WTG)`, w: 120, align: "right" as const },
        { label: "Notes / Details", w: contentW - 528, align: "left" as const },
      ];

      const drawAddHeader = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.4);
        for (const c of addCols) {
          doc.text(c.label, x + 5, y + 5, { width: c.w - 10, align: c.align });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawAddHeader();

      validAdditionalCosts.forEach((item, idx) => {
        const perTower = Number(item.costPerTower) || 0;
        const perProject = perTower * Math.max(1, input.wtgCount);
        const categoryLabel = item.category === "logistics" ? "Logistics" : "Optional";
        const rowH = 20;
        if (doc.y + rowH > pageH - 42) {
          doc.addPage();
          doc.y = margin;
          drawAddHeader();
        }
        const y = doc.y;
        doc.rect(margin, y, contentW, rowH).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
        doc
          .moveTo(margin, y + rowH)
          .lineTo(margin + contentW, y + rowH)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.4)
          .stroke();

        const cells = [
          String(item.itemNumber || idx + 1),
          categoryLabel,
          item.description || "—",
          fmtMoney(perTower, "EUR"),
          fmtMoney(perProject, "EUR"),
          item.notes || "—",
        ];
        let x = margin;
        cells.forEach((val, ci) => {
          const col = addCols[ci];
          doc
            .fillColor(
              ci === 1 && item.category === "logistics"
                ? NORDEX_BLUE
                : ci === 3 || ci === 4
                  ? NORDEX_BLUE
                  : ci === 5
                    ? TEXT_MUTED
                    : TEXT_DARK
            )
            .font(ci === 1 || ci === 2 || ci === 3 || ci === 4 ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.3)
            .text(val, x + 5, y + 6, { width: col.w - 10, align: col.align, ellipsis: true, lineBreak: false });
          x += col.w;
        });
        doc.y = y + rowH;
      });

      // Total Additional Costs row
      ensureSpace(22);
      const ty = doc.y;
      doc.rect(margin, ty, contentW, 20).fill(NORDEX_BLUE_LIGHT);
      doc
        .moveTo(margin, ty + 20)
        .lineTo(margin + contentW, ty + 20)
        .strokeColor(NORDEX_BLUE)
        .lineWidth(0.8)
        .stroke();
      doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(7.6);
      doc.text("TOTAL ADDITIONAL / OPTIONAL COSTS", margin + 5, ty + 6, { width: 250 });
      doc.text(fmtMoney(additionalPerTowerTotal, "EUR"), margin + 265, ty + 6, { width: 105, align: "right" });
      doc.text(fmtMoney(additionalProjectTotal, "EUR"), margin + 380, ty + 6, { width: 115, align: "right" });
      doc.y = ty + 28;
    }

    // --- SECTION-BY-SECTION CONSOLIDATED COST SUMMARY ---
    ensureSpace(155);
    drawSectionHeader("CONSOLIDATED QUOTATION SUMMARY");

    const sumCols = [
      { label: "Cost Block", w: 320, align: "left" as const },
      { label: "Per Tower (EUR)", w: 225, align: "right" as const },
      { label: `Project Total (${input.wtgCount} WTGs)`, w: contentW - 545, align: "right" as const },
    ];

    const sy = doc.y;
    doc.rect(margin, sy, contentW, 18).fill(NORDEX_BLUE);
    let sx = margin;
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5);
    for (const c of sumCols) {
      doc.text(c.label, sx + 6, sy + 5, { width: c.w - 12, align: c.align });
      sx += c.w;
    }
    doc.y = sy + 18;

    const wtg = Math.max(1, input.wtgCount);
    const summaryRows: Array<{ label: string; perTower: string; project: string }> = [
      {
        label: "1. Steel Plates Direct Procurement",
        perTower: fmtMoney(steelSectionTotal / wtg, "EUR"),
        project: fmtMoney(steelSectionTotal, "EUR"),
      },
      {
        label: "2. Flanges Direct Procurement",
        perTower: fmtMoney(flangesSectionTotal / wtg, "EUR"),
        project: fmtMoney(flangesSectionTotal, "EUR"),
      },
      {
        label: "3. Door Frames Direct Procurement",
        perTower: fmtMoney(doorFramesSectionTotal / wtg, "EUR"),
        project: fmtMoney(doorFramesSectionTotal, "EUR"),
      },
      {
        label: "4. Tower Internals Direct Procurement",
        perTower: fmtMoney(internalsSectionTotal / wtg, "EUR"),
        project: fmtMoney(internalsSectionTotal, "EUR"),
      },
      {
        label: `5. Conversion Manufacturing (${input.conversionTargetCurrency})`,
        perTower: fmtMoney(input.conversionTotalPerTower, input.conversionTargetCurrency),
        project: fmtMoney(input.conversionTotalProject, input.conversionTargetCurrency),
      },
      ...(validAdditionalCosts.length > 0
        ? [
            {
              label: `7. Additional / Optional Costs (${validAdditionalCosts.length} items — separate)`,
              perTower: fmtMoney(additionalPerTowerTotal, "EUR"),
              project: fmtMoney(additionalProjectTotal, "EUR"),
            },
          ]
        : []),
    ];

    summaryRows.forEach((sr, idx) => {
      const ry = doc.y;
      doc.rect(margin, ry, contentW, 18).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
      doc
        .moveTo(margin, ry + 18)
        .lineTo(margin + contentW, ry + 18)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.4)
        .stroke();

      doc.fillColor(TEXT_DARK).font("Helvetica-Bold").fontSize(7.5).text(sr.label, margin + 6, ry + 5, { width: sumCols[0].w - 12 });
      doc.fillColor(TEXT_DARK).font("Helvetica").fontSize(7.5).text(sr.perTower, margin + sumCols[0].w + 6, ry + 5, { width: sumCols[1].w - 12, align: "right" });
      doc.fillColor(NORDEX_BLUE).font("Helvetica-Bold").fontSize(7.5).text(sr.project, margin + sumCols[0].w + sumCols[1].w + 6, ry + 5, { width: sumCols[2].w - 12, align: "right" });
      doc.y = ry + 18;
    });

    doc.y += 8;

    // --- GRAND TOTAL BANNER(S) ---
    const totalsList =
      input.consolidatedTotals && input.consolidatedTotals.length > 0
        ? input.consolidatedTotals
        : [
            {
              currency: "EUR",
              symbol: "€",
              totalPerTower: input.grandTotalPerTowerEur,
              totalProject: input.grandTotalProjectEur,
            },
          ];

    const bannerH = 26 + totalsList.length * 22;
    ensureSpace(bannerH + 22);
    const boxY = doc.y;
    doc.roundedRect(margin, boxY, contentW, bannerH, 6).fill(NORDEX_BLUE);
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("GRAND TOTAL CONSOLIDATED OFFER (DIRECT PROCUREMENT + CONVERSION)", margin + 14, boxY + 9);

    totalsList.forEach((tot, i) => {
      const ty = boxY + 24 + i * 21;
      const prefix = totalsList.length > 1 ? `[${tot.currency}]  ` : "";
      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(12.5)
        .text(
          `${prefix}Total Cost per Tower:  ${fmtMoney(tot.totalPerTower, tot.currency)}`,
          margin + 14,
          ty,
          { width: contentW / 2 - 20 }
        );
      doc
        .fillColor("#FFFFFF")
        .font("Helvetica-Bold")
        .fontSize(12.5)
        .text(
          `${prefix}Total Project (${input.wtgCount} WTGs):  ${fmtMoney(tot.totalProject, tot.currency)}`,
          margin + contentW / 2,
          ty,
          { width: contentW / 2 - 14, align: "right" }
        );
    });

    doc.y = boxY + bannerH + 8;

    if (input.recipients.length > 0) {
      ensureSpace(16);
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Official confirmation copy dispatched to: ${input.recipients.join(", ")}`, margin, doc.y);
    }

    // --- PAGE FOOTERS (Temporarily zero bottom margin + lineBreak:false so PDFKit never spawns blank pages) ---
    const pageRange = doc.bufferedPageRange();
    const totalPages = pageRange.count;
    for (let i = 0; i < totalPages; i++) {
      doc.switchToPage(pageRange.start + i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = pageH - 22;
      doc
        .moveTo(margin, footerY - 4)
        .lineTo(margin + contentW, footerY - 4)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();
      doc.fillColor(TEXT_MUTED).font("Helvetica").fontSize(7.2);
      doc.text(
        `Nordex Energy SE — VEGA Procurement Platform · Complete Partner Quotation Copy (${input.offerId})`,
        margin,
        footerY,
        { width: contentW - 90, lineBreak: false }
      );
      doc.text(`Page ${i + 1} of ${totalPages}`, margin, footerY, {
        width: contentW,
        align: "right",
        lineBreak: false,
      });
      doc.page.margins.bottom = prevBottom;
    }

    doc.end();
  });
}

export function buildQuotationReceiptEmailHtml(input: QuotationPdfInput): string {
  const spotSteelCount = input.steelContracts.filter((r) => r.isSpot).length;
  const spotFlangesCount = input.flangesContracts.filter((r) => r.isSpot).length;
  const spotDoorsCount = input.doorFramesContracts.filter((r) => r.isSpot).length;
  const totalSpot = spotSteelCount + spotFlangesCount + spotDoorsCount;

  const submittedFormatted = new Date(input.submittedAtIso).toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });

  return `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 640px; margin: 0 auto; color: #1E293B; line-height: 1.5;">
      <div style="background-color: #0D3A6B; color: #ffffff; padding: 20px 24px; border-radius: 8px 8px 0 0;">
        <div style="font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: #CBD5E1; font-weight: bold;">
          Nordex Partner Portal — Official Receipt
        </div>
        <h2 style="margin: 6px 0 0; font-size: 19px; font-weight: bold;">
          Complete Quotation Submission Copy
        </h2>
      </div>

      <div style="padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 8px 8px; background-color: #F8FAFC;">
        <p style="margin-top: 0; font-size: 14px;">Dear <strong>${input.manufacturerName}</strong> Team,</p>
        <p style="font-size: 14px;">
          Thank you for submitting your official quotation to <strong>Nordex Energy</strong>.
          Attached to this email is your <strong>complete PDF copy</strong> covering all 6 portal sections: Steel Plates (incl. Net/Scrap/Gross tonnage), Flanges, Door Frames &amp; TCO Directives, Tower Internals, full Conversion Operations breakdown, and TCO Configuration.
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 18px 0; background-color: #ffffff; border: 1px solid #CBD5E1; font-size: 13px;">
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1; width: 42%;">Offer ID</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1; font-family: monospace; font-weight: bold;">${input.offerId}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${input.projectName}${input.sapProjectCode ? ` (${input.sapProjectCode})` : ""}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Tower Type / Quantity</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${input.towerModel} · <strong>${input.wtgCount} WTGs</strong></td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Main Drawing No.</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1; font-family: monospace;">${
              [
                input.drawingNoIec ? `IEC: ${input.drawingNoIec}` : null,
                input.drawingNoDibt ? `DIBt: ${input.drawingNoDibt}` : null,
                input.drawingRevision ? `(Rev. ${input.drawingRevision})` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "TBD / Pending"
            }</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Offered Incoterm</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${input.offeredIncoterm}</td>
          </tr>
          ${
            totalSpot > 0
              ? `<tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">SPOT Contracts Included</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${totalSpot} SPOT row(s) (Steel: ${spotSteelCount}, Flanges: ${spotFlangesCount}, Door Frames: ${spotDoorsCount})</td>
          </tr>`
              : ""
          }
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Total Cost per Tower</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1; font-family: monospace; font-weight: bold; color: #0D3A6B;">${fmtMoney(input.grandTotalPerTowerEur, "EUR")}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Total Cost per Project</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1; font-family: monospace; font-weight: bold; color: #0D3A6B;">${fmtMoney(input.grandTotalProjectEur, "EUR")}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9;">Submitted At</td>
            <td style="padding: 9px 12px;">${submittedFormatted}</td>
          </tr>
        </table>

        <div style="background-color: #EFF6FF; border: 1px solid #BFDBFE; border-radius: 6px; padding: 12px 14px; font-size: 12.5px; color: #1E3A8A;">
          <strong>Complete PDF attachment included:</strong> All 6 sections, technical directives, SPOT rows, conversion line items, and consolidated totals are archived in the attached document. You may revisit your portal link within 24 hours if any revision is required.
        </div>

        <p style="font-size: 12px; color: #64748B; margin-top: 20px; margin-bottom: 0;">
          Best regards,<br />
          <strong>Nordex Energy SE — Global Towers Procurement</strong>
        </p>
      </div>
    </div>
  `;
}
