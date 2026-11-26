import PDFDocument from "pdfkit";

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

export interface QuotationPdfInternalRow {
  component: string;
  contract: string;
  baselinePrice: number;
  currency: string;
  contractIncoterm: string;
  exchangeRate: number;
  logisticCost: number;
  deliveryIncoterm: string;
  handlingFeePct: number;
  antiDumpingPct: number;
  tariffPct: number;
  quantity: number;
}

export interface QuotationPdfConversionItem {
  name: string;
  cost: number;
  comments?: string | null;
}

export interface QuotationPdfInput {
  offerId: string;
  projectName: string;
  manufacturerName: string;
  towerModel: string;
  wtgCount: number;
  grossSteelTonnage: number;
  offeredIncoterm: string;
  hasDiscount: boolean;
  discountTerms?: string | null;
  conversionCurrency: string;
  conversionTargetCurrency: string;
  conversionExchangeRate: number;
  submittedAtIso: string;
  recipients: string[];
  steelContracts: QuotationPdfContractRow[];
  flangesContracts: QuotationPdfContractRow[];
  doorFramesContracts: QuotationPdfContractRow[];
  internalsContracts?: QuotationPdfInternalRow[];
  conversionItems: QuotationPdfConversionItem[];
  conversionTotalPerTower: number;
  conversionTotalProject: number;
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

function fmtMoney(val: number | null | undefined, currency = "EUR"): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const formatted = val.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (currency === "USD") return `$ ${formatted}`;
  return `€ ${formatted}`;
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
} {
  const fx = row.exchangeRate > 0 ? row.exchangeRate : 1.0;
  const baseEur = row.currency === "USD" ? row.baselinePrice / fx : row.baselinePrice;
  const dutiesEur = baseEur * (((row.antiDumpingPct || 0) + (row.tariffPct || 0)) / 100);
  const logisticEur = row.logisticCost || 0;
  const handlingEur = (baseEur + logisticEur) * ((row.handlingFeePct || 0) / 100);
  const totalEachEur = baseEur + dutiesEur + logisticEur + handlingEur;
  const totalRowEur = totalEachEur * (row.quantity || 0);
  return { totalEachEur, totalRowEur };
}

export async function generateQuotationPdf(
  input: QuotationPdfInput
): Promise<{ buffer: Buffer; filename: string }> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 36,
      bufferPages: true,
      info: {
        Title: `Nordex Quotation Copy - ${input.offerId}`,
        Author: "Nordex Partner Portal — VEGA ERP",
        Subject: `Official Quotation Confirmation for ${input.projectName}`,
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
    const margin = 36;
    const contentW = pageW - margin * 2;
    const bottomLimit = pageH - 46;

    const ensureSpace = (neededHeight: number) => {
      if (doc.y + neededHeight > bottomLimit) {
        doc.addPage();
        doc.y = margin;
      }
    };

    // --- HEADER BANNER ---
    doc.rect(0, 0, pageW, 64).fill(NORDEX_BLUE);
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(16)
      .text("NORDEX PARTNER PORTAL", margin, 16, { continued: false });
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(9)
      .text("OFFICIAL QUOTATION SUBMISSION COPY — VEGA PROCUREMENT PLATFORM", margin, 37);

    const submittedFormatted = new Date(input.submittedAtIso).toLocaleString("en-GB", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });

    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(input.offerId, pageW - margin - 220, 18, { width: 220, align: "right" });
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica")
      .fontSize(8.5)
      .text(`Submitted: ${submittedFormatted}`, pageW - margin - 220, 35, {
        width: 220,
        align: "right",
      });

    doc.y = 78;

    // --- METADATA SUMMARY CARDS ---
    const metaBoxY = doc.y;
    const metaBoxH = 62;
    doc
      .roundedRect(margin, metaBoxY, contentW, metaBoxH, 5)
      .fillAndStroke(NORDEX_BLUE_LIGHT, BORDER_COLOR);

    const metaCols = [
      { label: "MANUFACTURING PARTNER", value: input.manufacturerName || "—" },
      { label: "PROJECT", value: input.projectName || "—" },
      { label: "TOWER TYPE", value: input.towerModel || "—" },
      { label: "TOWER QTY / GROSS STEEL", value: `${input.wtgCount} WTGs · ${fmtNum(input.grossSteelTonnage, 0)} t` },
      { label: "INCOTERM / CONVERSION FX", value: `${input.offeredIncoterm} · ${input.conversionCurrency}→${input.conversionTargetCurrency} (${fmtNum(input.conversionExchangeRate, 3)})` },
    ];
    const colW = contentW / metaCols.length;

    metaCols.forEach((col, i) => {
      const x = margin + i * colW + 10;
      if (i > 0) {
        doc
          .moveTo(margin + i * colW, metaBoxY + 10)
          .lineTo(margin + i * colW, metaBoxY + metaBoxH - 10)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.6)
          .stroke();
      }
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica-Bold")
        .fontSize(7)
        .text(col.label, x, metaBoxY + 12, { width: colW - 18 });
      doc
        .fillColor(TEXT_DARK)
        .font("Helvetica-Bold")
        .fontSize(9)
        .text(col.value, x, metaBoxY + 25, { width: colW - 18, ellipsis: true, lineBreak: true });
    });

    doc.y = metaBoxY + metaBoxH + 10;

    if (input.hasDiscount && input.discountTerms) {
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica-Bold")
        .fontSize(8)
        .text(`Commercial Discount / Conditions: `, margin, doc.y, { continued: true })
        .font("Helvetica")
        .fillColor(TEXT_DARK)
        .text(input.discountTerms);
      doc.moveDown(0.5);
    }

    // --- HELPER: SECTION TITLE ---
    const drawSectionHeader = (title: string, subtitle?: string) => {
      ensureSpace(46);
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
          .fontSize(8.5)
          .text(`   ${subtitle}`);
      }
      doc.y = y + 20;
    };

    // --- HELPER: PROCUREMENT CONTRACT MATRIX TABLE ---
    const drawContractTable = (
      title: string,
      unitLabel: string,
      logisticUnit: string,
      rows: QuotationPdfContractRow[],
      zeroLogisticOnDap: boolean
    ) => {
      const spotCount = rows.filter((r) => r.isSpot).length;
      drawSectionHeader(
        title,
        spotCount > 0 ? `(${rows.length} rows · includes ${spotCount} SPOT)` : `(${rows.length} rows)`
      );

      if (rows.length === 0) {
        doc.fillColor(TEXT_MUTED).font("Helvetica-Oblique").fontSize(8.5).text("No contracts provided.", margin);
        doc.moveDown(0.8);
        return;
      }

      const columns = [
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
        { label: `Qty (${unitLabel})`, w: 48, align: "right" as const },
        { label: "Total Each", w: 60, align: "right" as const },
        { label: "Row Total €", w: 63.89, align: "right" as const },
      ];

      const drawHeaderRow = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7);
        for (const c of columns) {
          doc.text(c.label, x + 3, y + 5, { width: c.w - 6, align: c.align, ellipsis: true });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawHeaderRow();

      let totalQty = 0;
      let totalLanded = 0;

      rows.forEach((row, idx) => {
        ensureSpace(20);
        if (doc.y <= margin + 2) {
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
          fmtNum(row.quantity, unitLabel === "Tn" ? 0 : 1),
          fmtMoney(totalEachEur, "EUR"),
          fmtMoney(totalRowEur, "EUR"),
        ];

        let x = margin;
        cells.forEach((val, ci) => {
          const col = columns[ci];
          const isSpotCell = isSpot && ci === 1;
          doc
            .fillColor(isSpotCell ? AMBER_TEXT : ci >= 13 ? NORDEX_BLUE : TEXT_DARK)
            .font(isSpotCell || ci >= 13 ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.2)
            .text(val, x + 3, y + 5, { width: col.w - 6, align: col.align, ellipsis: true });
          x += col.w;
        });

        doc.y = y + rowH;
      });

      // Totals footer row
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

      doc
        .fillColor(NORDEX_BLUE)
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text("TOTAL / WEIGHTED DAP", margin + 4, fy + 6, { width: 220 });
      doc.text(
        `Total Qty: ${fmtNum(totalQty, unitLabel === "Tn" ? 0 : 1)} ${unitLabel}   |   Weighted DAP: ${fmtMoney(weightedDap, "EUR")}   |   Total Section: ${fmtMoney(totalLanded, "EUR")}`,
        margin + 230,
        fy + 6,
        { width: contentW - 236, align: "right" }
      );
      doc.y = fy + 26;
    };

    // Sections 1, 2, 3
    drawContractTable("1. STEEL PLATES CONTRACT", "Tn", "€/TN", input.steelContracts, false);
    drawContractTable("2. FLANGES CONTRACT", "Sets", "€/Set", input.flangesContracts, true);
    drawContractTable("3. DOOR FRAMES CONTRACT", "Units", "€/Unit", input.doorFramesContracts, false);

    // Section 4: Tower Internals (optional)
    if (input.internalsContracts && input.internalsContracts.length > 0) {
      drawSectionHeader("4. TOWER INTERNALS", `(${input.internalsContracts.length} components)`);
      const intCols = [
        { label: "Component", w: 180, align: "left" as const },
        { label: "Contract", w: 110, align: "left" as const },
        { label: "Baseline", w: 72, align: "right" as const },
        { label: "Inc.", w: 40, align: "center" as const },
        { label: "Logistic", w: 68, align: "right" as const },
        { label: "Deliv.", w: 42, align: "center" as const },
        { label: "Hdl%", w: 44, align: "right" as const },
        { label: "AD/Tar%", w: 50, align: "right" as const },
        { label: "Qty", w: 44, align: "right" as const },
        { label: "Total Each €", w: 59, align: "right" as const },
        { label: "Row Total €", w: 60.89, align: "right" as const },
      ];

      const drawIntHeader = () => {
        const y = doc.y;
        doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
        let x = margin;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7);
        for (const c of intCols) {
          doc.text(c.label, x + 3, y + 5, { width: c.w - 6, align: c.align, ellipsis: true });
          x += c.w;
        }
        doc.y = y + 18;
      };

      drawIntHeader();
      let intTotal = 0;

      input.internalsContracts.forEach((row, idx) => {
        ensureSpace(20);
        if (doc.y <= margin + 2) drawIntHeader();
        const y = doc.y;
        const { totalEachEur, totalRowEur } = calcInternalRowLandedEur(row);
        intTotal += totalRowEur;

        doc.rect(margin, y, contentW, 18).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
        doc
          .moveTo(margin, y + 18)
          .lineTo(margin + contentW, y + 18)
          .strokeColor(BORDER_COLOR)
          .lineWidth(0.4)
          .stroke();

        const cells = [
          row.component,
          row.contract || "—",
          fmtMoney(row.baselinePrice, row.currency),
          row.contractIncoterm || "—",
          fmtMoney(row.logisticCost, "EUR"),
          row.deliveryIncoterm || "—",
          `${fmtNum(row.handlingFeePct, 1)}%`,
          `${fmtNum((row.antiDumpingPct || 0) + (row.tariffPct || 0), 1)}%`,
          fmtNum(row.quantity, 0),
          fmtMoney(totalEachEur, "EUR"),
          fmtMoney(totalRowEur, "EUR"),
        ];

        let x = margin;
        cells.forEach((val, ci) => {
          const col = intCols[ci];
          doc
            .fillColor(ci >= 9 ? NORDEX_BLUE : TEXT_DARK)
            .font(ci >= 9 ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.2)
            .text(val, x + 3, y + 5, { width: col.w - 6, align: col.align, ellipsis: true });
          x += col.w;
        });
        doc.y = y + 18;
      });

      ensureSpace(22);
      const fy = doc.y;
      doc.rect(margin, fy, contentW, 20).fill(NORDEX_BLUE_LIGHT);
      doc
        .fillColor(NORDEX_BLUE)
        .font("Helvetica-Bold")
        .fontSize(7.5)
        .text(`TOTAL TOWER INTERNALS: ${fmtMoney(intTotal, "EUR")}`, margin + 4, fy + 6, {
          width: contentW - 10,
          align: "right",
        });
      doc.y = fy + 26;
    }

    // Section 5: Conversion Breakdown
    const pricedConversionItems = input.conversionItems.filter(
      (it) => it.cost > 0 || (it.comments && it.comments.trim().length > 0)
    );
    const itemsToDisplay = pricedConversionItems.length > 0 ? pricedConversionItems : input.conversionItems;

    drawSectionHeader(
      "5. CONVERSION MANUFACTURING BREAKDOWN",
      `(Currency: ${input.conversionTargetCurrency} · ${input.wtgCount} Towers)`
    );

    const convCols = [
      { label: "Manufacturing Operation / Item", w: 300, align: "left" as const },
      { label: `Cost / Tower (${input.conversionTargetCurrency})`, w: 120, align: "right" as const },
      { label: `Project Total (${input.conversionTargetCurrency})`, w: 125, align: "right" as const },
      { label: "Supplier Comments / Notes", w: contentW - 545, align: "left" as const },
    ];

    const drawConvHeader = () => {
      const y = doc.y;
      doc.rect(margin, y, contentW, 18).fill(NORDEX_BLUE);
      let x = margin;
      doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.5);
      for (const c of convCols) {
        doc.text(c.label, x + 4, y + 5, { width: c.w - 8, align: c.align, ellipsis: true });
        x += c.w;
      }
      doc.y = y + 18;
    };

    drawConvHeader();

    itemsToDisplay.forEach((item, idx) => {
      ensureSpace(20);
      if (doc.y <= margin + 2) drawConvHeader();
      const y = doc.y;
      doc.rect(margin, y, contentW, 18).fill(idx % 2 === 1 ? "#F8FAFC" : "#FFFFFF");
      doc
        .moveTo(margin, y + 18)
        .lineTo(margin + contentW, y + 18)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.4)
        .stroke();

      const cells = [
        item.name,
        fmtMoney(item.cost, input.conversionTargetCurrency),
        fmtMoney(item.cost * input.wtgCount, input.conversionTargetCurrency),
        item.comments?.trim() || "—",
      ];

      let x = margin;
      cells.forEach((val, ci) => {
        const col = convCols[ci];
        doc
          .fillColor(ci === 1 || ci === 2 ? NORDEX_BLUE : TEXT_DARK)
          .font(ci === 1 || ci === 2 ? "Helvetica-Bold" : "Helvetica")
          .fontSize(7.5)
          .text(val, x + 4, y + 5, { width: col.w - 8, align: col.align, ellipsis: true });
        x += col.w;
      });
      doc.y = y + 18;
    });

    ensureSpace(22);
    const convFy = doc.y;
    doc.rect(margin, convFy, contentW, 20).fill(NORDEX_BLUE_LIGHT);
    doc
      .fillColor(NORDEX_BLUE)
      .font("Helvetica-Bold")
      .fontSize(8)
      .text(
        `CONVERSION SUBTOTAL:   ${fmtMoney(input.conversionTotalPerTower, input.conversionTargetCurrency)} / tower   |   ${fmtMoney(input.conversionTotalProject, input.conversionTargetCurrency)} project total`,
        margin + 6,
        convFy + 6,
        { width: contentW - 12, align: "right" }
      );
    doc.y = convFy + 30;

    // --- GRAND TOTAL CONSOLIDATED BOX ---
    ensureSpace(64);
    const boxY = doc.y;
    doc.roundedRect(margin, boxY, contentW, 52, 6).fill(NORDEX_BLUE);
    doc
      .fillColor("#CBD5E1")
      .font("Helvetica-Bold")
      .fontSize(8)
      .text("CONSOLIDATED OFFER SUMMARY (DIRECT PROCUREMENT + CONVERSION)", margin + 16, boxY + 10);

    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(
        `Total Cost per Tower:  ${fmtMoney(input.grandTotalPerTowerEur, "EUR")}`,
        margin + 16,
        boxY + 25,
        { width: contentW / 2 - 20 }
      );
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(14)
      .text(
        `Total Cost per Project (${input.wtgCount} WTGs):  ${fmtMoney(input.grandTotalProjectEur, "EUR")}`,
        margin + contentW / 2,
        boxY + 25,
        { width: contentW / 2 - 16, align: "right" }
      );

    doc.y = boxY + 62;

    if (input.recipients.length > 0) {
      ensureSpace(18);
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica")
        .fontSize(7.5)
        .text(`Confirmation copy dispatched to: ${input.recipients.join(", ")}`, margin, doc.y);
    }

    // --- PAGE FOOTERS ---
    const pageRange = doc.bufferedPageRange();
    for (let i = 0; i < pageRange.count; i++) {
      doc.switchToPage(i);
      const footerY = pageH - 26;
      doc
        .moveTo(margin, footerY - 5)
        .lineTo(margin + contentW, footerY - 5)
        .strokeColor(BORDER_COLOR)
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor(TEXT_MUTED)
        .font("Helvetica")
        .fontSize(7.5)
        .text(
          `Nordex Energy SE — VEGA Procurement Platform · Official Partner Quotation Copy (${input.offerId})`,
          margin,
          footerY
        );
      doc.text(`Page ${i + 1} of ${pageRange.count}`, margin, footerY, {
        width: contentW,
        align: "right",
      });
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
          Quotation Submission Confirmation
        </h2>
      </div>

      <div style="padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 8px 8px; background-color: #F8FAFC;">
        <p style="margin-top: 0; font-size: 14px;">Dear <strong>${input.manufacturerName}</strong> Team,</p>
        <p style="font-size: 14px;">
          Thank you for submitting your official quotation to <strong>Nordex Energy</strong>.
          Attached to this email you will find a complete <strong>PDF copy</strong> containing all contract allocations, SPOT offers, direct procurement terms, and conversion manufacturing costs submitted.
        </p>

        <table style="width: 100%; border-collapse: collapse; margin: 18px 0; background-color: #ffffff; border: 1px solid #CBD5E1; font-size: 13px;">
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1; width: 42%;">Offer ID</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1; font-family: monospace; font-weight: bold;">${input.offerId}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Project</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${input.projectName}</td>
          </tr>
          <tr>
            <td style="padding: 9px 12px; font-weight: bold; background-color: #F1F5F9; border-bottom: 1px solid #CBD5E1;">Tower Type / Quantity</td>
            <td style="padding: 9px 12px; border-bottom: 1px solid #CBD5E1;">${input.towerModel} · <strong>${input.wtgCount} WTGs</strong></td>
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
          <strong>Attachment included:</strong> Please find your official quotation copy in PDF format attached to this message. You may revisit your portal link within 24 hours if any revision is required.
        </div>

        <p style="font-size: 12px; color: #64748B; margin-top: 20px; margin-bottom: 0;">
          Best regards,<br />
          <strong>Nordex Energy SE — Global Towers Procurement</strong>
        </p>
      </div>
    </div>
  `;
}
