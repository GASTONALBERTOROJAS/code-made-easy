import { normalizeIncotermCode } from "./internals-country-matrix";

export type FireSystemSelection = "none" | "detection" | "extinction" | "both";

export interface FireSystemPriceConfig {
  detectionSapNo: string | null;
  detectionPriceEur: number | null;
  extinctionSapNo: string | null;
  extinctionPriceEur: number | null;
}

export interface FireSystemOptionMeta {
  id: FireSystemSelection;
  label: string;
  shortLabel: string;
}

export const FIRE_SYSTEM_OPTIONS: readonly FireSystemOptionMeta[] = [
  { id: "none", label: "None (Not installed)", shortLabel: "None" },
  { id: "detection", label: "A — Fire Detection System", shortLabel: "Detection (A)" },
  { id: "extinction", label: "B — Fire Extinction System", shortLabel: "Extinction (B)" },
  {
    id: "both",
    label: "Both — Fire Detection + Fire Extinction (A + B)",
    shortLabel: "Both (A + B)",
  },
] as const;

export interface FireSystemPriceBreakdownItem {
  code: "A" | "B";
  label: string;
  sapNo: string | null;
  priceEur: number;
}

export interface FireSystemPriceResolution {
  available: boolean;
  totalEur: number | null;
  breakdown: FireSystemPriceBreakdownItem[];
  missingReason?: string;
}

export function isFireDetectionCategory(category: string | null | undefined): boolean {
  const norm = (category || "").trim().toLowerCase();
  return (
    norm === "fire detection system" ||
    norm === "fire detection & extinction system" ||
    norm.includes("fire detection")
  );
}

export function normalizeTcoFireSystemSelection(
  raw: string | null | undefined,
): FireSystemSelection | null {
  const text = (raw || "").trim().toLowerCase();
  if (!text) return null;
  if (
    text === "none" ||
    text === "no" ||
    text === "n/a" ||
    text === "not included" ||
    text === "not applicable"
  ) {
    return "none";
  }
  const hasDetection = text.includes("detection") || text === "a" || text.includes("option a");
  const hasExtinction =
    text.includes("extinction") ||
    text.includes("extinguish") ||
    text === "b" ||
    text.includes("option b");

  if (text.includes("both") || (hasDetection && hasExtinction)) {
    return "both";
  }
  if (hasDetection) return "detection";
  if (hasExtinction) return "extinction";
  return null;
}

export function computeFireSystemConfiguredPrice(
  prices: FireSystemPriceConfig | null | undefined,
  selection: FireSystemSelection,
): FireSystemPriceResolution {
  if (selection === "none") {
    return { available: true, totalEur: 0, breakdown: [] };
  }

  if (!prices) {
    return {
      available: false,
      totalEur: null,
      breakdown: [],
      missingReason: "No Fire Detection / Extinction prices configured for this tower.",
    };
  }

  const detPrice =
    typeof prices.detectionPriceEur === "number" && Number.isFinite(prices.detectionPriceEur)
      ? prices.detectionPriceEur
      : null;
  const extPrice =
    typeof prices.extinctionPriceEur === "number" && Number.isFinite(prices.extinctionPriceEur)
      ? prices.extinctionPriceEur
      : null;

  if (selection === "detection") {
    if (detPrice === null) {
      return {
        available: false,
        totalEur: null,
        breakdown: [],
        missingReason: "Fire Detection System (A) price not available for this tower.",
      };
    }
    return {
      available: true,
      totalEur: Number(detPrice.toFixed(2)),
      breakdown: [
        {
          code: "A",
          label: "Fire Detection System",
          sapNo: prices.detectionSapNo ?? null,
          priceEur: Number(detPrice.toFixed(2)),
        },
      ],
    };
  }

  if (selection === "extinction") {
    if (extPrice === null) {
      return {
        available: false,
        totalEur: null,
        breakdown: [],
        missingReason: "Fire Extinction System (B) price not available for this tower.",
      };
    }
    return {
      available: true,
      totalEur: Number(extPrice.toFixed(2)),
      breakdown: [
        {
          code: "B",
          label: "Fire Extinction System",
          sapNo: prices.extinctionSapNo ?? null,
          priceEur: Number(extPrice.toFixed(2)),
        },
      ],
    };
  }

  // selection === "both": fail-closed if either cable is unquoted
  if (detPrice === null || extPrice === null) {
    const missing =
      detPrice === null && extPrice === null
        ? "Fire Detection (A) and Fire Extinction (B)"
        : detPrice === null
          ? "Fire Detection (A)"
          : "Fire Extinction (B)";
    return {
      available: false,
      totalEur: null,
      breakdown: [],
      missingReason: `${missing} price not available for this tower.`,
    };
  }

  return {
    available: true,
    totalEur: Number((detPrice + extPrice).toFixed(2)),
    breakdown: [
      {
        code: "A",
        label: "Fire Detection System",
        sapNo: prices.detectionSapNo ?? null,
        priceEur: Number(detPrice.toFixed(2)),
      },
      {
        code: "B",
        label: "Fire Extinction System",
        sapNo: prices.extinctionSapNo ?? null,
        priceEur: Number(extPrice.toFixed(2)),
      },
    ],
  };
}

export interface ParsedFireDetectionRow {
  towerModel: string;
  incoterm: string;
  fireSystemPrices: FireSystemPriceConfig;
  unitPrice: number;
  materialCode: string | null;
}

export interface FireDetectionTemplateInputRow {
  towerModel: string;
  incoterm?: string | null;
  fireSystemPrices?: FireSystemPriceConfig | null;
}

export function buildFireDetectionTemplateData(params: {
  supplierName: string;
  defaultIncoterm?: string | null;
  rows: FireDetectionTemplateInputRow[];
}): Array<Array<string | number>> {
  const incoterm = normalizeIncotermCode(params.defaultIncoterm || "EXW") || "EXW";
  const header = [
    "Full Tower",
    "Incoterm",
    "SAP-No. (Fire Detection)",
    "Fire Detection System (EUR)",
    "SAP-No. (Fire Extinction)",
    "Fire Extinction System (EUR)",
  ];

  const dataRows = params.rows.map((r) => {
    const fp = r.fireSystemPrices ?? null;
    const rowIncoterm = normalizeIncotermCode(r.incoterm || incoterm) || incoterm;
    return [
      r.towerModel,
      rowIncoterm,
      fp?.detectionSapNo ?? "",
      fp?.detectionPriceEur !== null && fp?.detectionPriceEur !== undefined
        ? fp.detectionPriceEur
        : "",
      fp?.extinctionSapNo ?? "",
      fp?.extinctionPriceEur !== null && fp?.extinctionPriceEur !== undefined
        ? fp.extinctionPriceEur
        : "",
    ];
  });

  return [
    [
      "VEGA Fire Detection & Extinction System Price List",
      params.supplierName,
      "Currency: EUR",
      "A = Fire Detection | B = Fire Extinction",
      "Leave blank if not offered",
      "",
    ],
    header,
    ...dataRows,
  ];
}

function parseNullableEuroNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? Number(raw.toFixed(2)) : null;
  }
  const str = String(raw).trim();
  if (!str || str === "-" || str === "—" || str.toLowerCase() === "n/a") return null;
  const cleaned = str.replace(/[€$£\s]/g, "");
  if (!cleaned) return null;

  let normalized = cleaned;
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    normalized =
      lastComma > lastDot
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (lastComma !== -1) {
    normalized = cleaned.replace(",", ".");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : null;
}

function cleanOptionalText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  return s.length > 0 ? s : null;
}

export function isFireDetectionSheet(rawRows: unknown[][]): boolean {
  for (let i = 0; i < Math.min(5, rawRows.length); i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const hasDetection = cells.some((c) => c.includes("fire detection"));
    const hasExtinction = cells.some((c) => c.includes("fire extinction"));
    if (hasDetection && hasExtinction) return true;
  }
  return false;
}

export function parseFireDetectionSheet(
  rawRows: unknown[][],
  defaultIncoterm = "EXW",
): ParsedFireDetectionRow[] {
  let headerIdx = -1;
  let colTower = -1;
  let colIncoterm = -1;
  let colDetSap = -1;
  let colDetPrice = -1;
  let colExtSap = -1;
  let colExtPrice = -1;

  for (let i = 0; i < Math.min(8, rawRows.length); i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const cells = row.map((c) => String(c ?? "").trim().toLowerCase());
    const tIdx = cells.findIndex(
      (c) => c.includes("full tower") || c === "tower" || c.includes("tower model"),
    );
    const dPriceIdx = cells.findIndex(
      (c) => c.includes("fire detection") && !c.includes("sap"),
    );
    const ePriceIdx = cells.findIndex(
      (c) => c.includes("fire extinction") && !c.includes("sap"),
    );

    if (tIdx !== -1 && (dPriceIdx !== -1 || ePriceIdx !== -1)) {
      headerIdx = i;
      colTower = tIdx;
      colIncoterm = cells.findIndex((c) => c.includes("incoterm"));
      colDetSap = cells.findIndex(
        (c) => c.includes("sap") && c.includes("detection"),
      );
      colDetPrice = dPriceIdx;
      colExtSap = cells.findIndex(
        (c) => c.includes("sap") && c.includes("extinction"),
      );
      colExtPrice = ePriceIdx;
      break;
    }
  }

  if (headerIdx === -1 || colTower === -1) return [];

  const fallbackIncoterm = normalizeIncotermCode(defaultIncoterm) || "EXW";
  const results: ParsedFireDetectionRow[] = [];

  for (let i = headerIdx + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const towerModel = cleanOptionalText(row[colTower]);
    if (!towerModel) continue;

    const detectionSapNo = colDetSap !== -1 ? cleanOptionalText(row[colDetSap]) : null;
    const detectionPriceEur =
      colDetPrice !== -1 ? parseNullableEuroNumber(row[colDetPrice]) : null;
    const extinctionSapNo = colExtSap !== -1 ? cleanOptionalText(row[colExtSap]) : null;
    const extinctionPriceEur =
      colExtPrice !== -1 ? parseNullableEuroNumber(row[colExtPrice]) : null;

    if (
      detectionPriceEur === null &&
      extinctionPriceEur === null &&
      detectionSapNo === null &&
      extinctionSapNo === null
    ) {
      continue;
    }

    const rawIncoterm = colIncoterm !== -1 ? cleanOptionalText(row[colIncoterm]) : null;
    const incoterm = normalizeIncotermCode(rawIncoterm || fallbackIncoterm) || fallbackIncoterm;
    const unitPrice = detectionPriceEur ?? extinctionPriceEur ?? 0;

    results.push({
      towerModel,
      incoterm,
      fireSystemPrices: {
        detectionSapNo,
        detectionPriceEur,
        extinctionSapNo,
        extinctionPriceEur,
      },
      unitPrice,
      materialCode: detectionSapNo ?? extinctionSapNo ?? null,
    });
  }

  return results;
}
