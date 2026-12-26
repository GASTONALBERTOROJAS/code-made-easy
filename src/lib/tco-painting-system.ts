export type CanonicalPaintingSystemCode =
  | "C3_C4_H_STANDARD"
  | "C4_C5_H_ADVANCED"
  | "C3_C4_VH_SPECIAL"
  | "C4_C5_VH_SPECIAL"
  | "OTHER"
  | "NOT_SPECIFIED";

export type CanonicalPaintingSystemLabel =
  | "C3 / C4 (H) - Standard"
  | "C4 / C5 (H) - Advanced Corrosion Protection"
  | "C3 / C4 (VH) - Special (ECR)"
  | "C4 / C5 (VH) - Special (ECR)"
  | "Other (See TCO Comment)"
  | "Not Specified in TCO";

export interface NormalizedTcoPaintingSystem {
  code: CanonicalPaintingSystemCode;
  label: CanonicalPaintingSystemLabel;
  rfqCode: "C4" | "C5M" | null;
  comment: string | null;
  displayLabel: string;
  isExplicitInTco: boolean;
}

export interface NormalizeTcoPaintingSystemInput {
  tcoFile?: string | null;
  towerBasicsCorrosion?: string | null;
  towerBasicsComments?: string | null;
  specsPaintingSystem?: string | null;
  /**
   * When true, allows normalizing a standalone `specsPaintingSystem` string
   * (e.g. from a legacy frozen RFQ snapshot where `towerBasics` was not persisted),
   * while still rejecting synthetic extractor defaults and Word placeholders.
   */
  allowSpecsFallback?: boolean;
}

const SYNTHETIC_FALLBACK_PATTERNS: RegExp[] = [
  /^c4\s*\(high industrial standard\s*-\s*iso\s*12944\)$/i,
  /^c5-?m\s*\(marine\s*&\s*coastal environment\s*-\s*iso\s*12944\)$/i,
  /^c4\s*\(standard industrial\)$/i,
  /^iso\s*12944\s*c5-?m\s*high durability$/i,
];

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^choose an item\.?$/i,
  /^click here to enter text\.?$/i,
  /^not\s*applicable\.?$/i,
  /^not\s*specified(?:\s+in\s+tco)?\.?$/i,
  /^n\/?a$/i,
  /^-+$/,
  /^—+$/,
];

function cleanText(raw: string | null | undefined): string {
  return (raw || "").replace(/\s+/g, " ").trim();
}

function isPlaceholder(text: string): boolean {
  if (!text) return true;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(text));
}

function isSyntheticFallback(text: string): boolean {
  return SYNTHETIC_FALLBACK_PATTERNS.some((re) => re.test(text));
}

function buildResult(
  code: CanonicalPaintingSystemCode,
  label: CanonicalPaintingSystemLabel,
  rfqCode: "C4" | "C5M" | null,
  comment: string | null,
  isExplicitInTco: boolean
): NormalizedTcoPaintingSystem {
  const showCommentInDisplay =
    Boolean(comment) &&
    (code === "OTHER" || code === "C3_C4_VH_SPECIAL" || code === "C4_C5_VH_SPECIAL");
  return {
    code,
    label,
    rfqCode,
    comment,
    displayLabel: showCommentInDisplay && comment ? `${label} — ${comment}` : label,
    isExplicitInTco,
  };
}

function hasC4C5VeryHigh(text: string): boolean {
  return /c4\s*(?:\(h\))?\s*\/\s*c5(?:-?m)?\b.*(?:\bvh\b|very\s*high)/i.test(text);
}

function hasC3C4VeryHigh(text: string): boolean {
  return /c3\s*(?:\(h\))?\s*\/\s*c4\b.*(?:\bvh\b|very\s*high)/i.test(text);
}

/**
 * Normalizes raw TCO corrosion protection / painting system values into canonical VEGA labels.
 * Enforces fail-closed behavior (Option A): missing TCOs, Word placeholders, and legacy
 * synthetic extractor defaults resolve strictly to "Not Specified in TCO".
 */
export function normalizeTcoPaintingSystem(
  input: NormalizeTcoPaintingSystemInput
): NormalizedTcoPaintingSystem {
  const rawComment = cleanText(input.towerBasicsComments);
  const comment = rawComment && !isPlaceholder(rawComment) ? rawComment : null;

  const hasNoTcoFile = input.tcoFile === null;
  if (hasNoTcoFile && !input.allowSpecsFallback) {
    return buildResult("NOT_SPECIFIED", "Not Specified in TCO", null, null, false);
  }

  const fromTowerBasics = cleanText(input.towerBasicsCorrosion);
  const fromSpecs = cleanText(input.specsPaintingSystem);

  let raw = fromTowerBasics;
  if (!raw && input.allowSpecsFallback) {
    if (fromSpecs && !isSyntheticFallback(fromSpecs)) {
      raw = fromSpecs;
    }
  }

  if (!raw || isPlaceholder(raw) || isSyntheticFallback(raw)) {
    return buildResult("NOT_SPECIFIED", "Not Specified in TCO", null, null, false);
  }

  // Already canonical labels (idempotent)
  if (raw === "C3 / C4 (H) - Standard") {
    return buildResult("C3_C4_H_STANDARD", "C3 / C4 (H) - Standard", "C4", comment, true);
  }
  if (raw === "C4 / C5 (H) - Advanced Corrosion Protection") {
    return buildResult(
      "C4_C5_H_ADVANCED",
      "C4 / C5 (H) - Advanced Corrosion Protection",
      "C5M",
      comment,
      true
    );
  }
  if (raw === "C3 / C4 (VH) - Special (ECR)") {
    return buildResult("C3_C4_VH_SPECIAL", "C3 / C4 (VH) - Special (ECR)", "C4", comment, true);
  }
  if (raw === "C4 / C5 (VH) - Special (ECR)") {
    return buildResult("C4_C5_VH_SPECIAL", "C4 / C5 (VH) - Special (ECR)", "C5M", comment, true);
  }
  if (raw === "Other (See TCO Comment)") {
    return buildResult("OTHER", "Other (See TCO Comment)", null, comment, true);
  }

  // "other, please comment" — inspect TCO comment for explicit VH/ECR directives
  if (/^other\b/i.test(raw)) {
    if (comment && hasC4C5VeryHigh(comment)) {
      return buildResult("C4_C5_VH_SPECIAL", "C4 / C5 (VH) - Special (ECR)", "C5M", comment, true);
    }
    if (comment && hasC3C4VeryHigh(comment)) {
      return buildResult("C3_C4_VH_SPECIAL", "C3 / C4 (VH) - Special (ECR)", "C4", comment, true);
    }
    const inferredRfqCode: "C4" | "C5M" | null =
      comment && /\bc5(?:-?m)?\b/i.test(comment)
        ? "C5M"
        : comment && /\bc3\b|\bc4\b/i.test(comment)
          ? "C4"
          : null;
    return buildResult("OTHER", "Other (See TCO Comment)", inferredRfqCode, comment, true);
  }

  // Explicit Very High (VH) durability in raw value or accompanying TCO comment
  if (hasC4C5VeryHigh(raw) || (comment && hasC4C5VeryHigh(comment))) {
    const detail = hasC4C5VeryHigh(raw) ? raw.replace(/^comments:\s*/i, "").trim() : comment;
    return buildResult("C4_C5_VH_SPECIAL", "C4 / C5 (VH) - Special (ECR)", "C5M", detail, true);
  }
  if (hasC3C4VeryHigh(raw) || (comment && hasC3C4VeryHigh(comment))) {
    const detail = hasC3C4VeryHigh(raw) ? raw.replace(/^comments:\s*/i, "").trim() : comment;
    return buildResult("C3_C4_VH_SPECIAL", "C3 / C4 (VH) - Special (ECR)", "C4", detail, true);
  }

  // Advanced corrosion protection: C4/C5-m (h), C4 (h)/C5 (h), C4/C5 (h), or standalone C5 / C5M
  if (
    /c4\s*(?:\(h\))?\s*\/\s*c5(?:-?m)?/i.test(raw) ||
    /advanced\s+corrosion\s+protection/i.test(raw) ||
    /\bc5(?:-?m)?\b/i.test(raw)
  ) {
    return buildResult(
      "C4_C5_H_ADVANCED",
      "C4 / C5 (H) - Advanced Corrosion Protection",
      "C5M",
      comment,
      true
    );
  }

  // Standard corrosion protection: C3 / C4 (h), C3 (h)/C4 (h), or standalone C4
  if (/c3\s*(?:\(h\))?\s*\/\s*c4/i.test(raw) || /^c4$/i.test(raw)) {
    return buildResult("C3_C4_H_STANDARD", "C3 / C4 (H) - Standard", "C4", comment, true);
  }

  // Unknown explicit TCO value — never drop real data
  return buildResult("OTHER", "Other (See TCO Comment)", null, comment || raw, true);
}

export interface PaintingSystemPricingSummary {
  /** True when the TCO specifies C4/C5 (H) or C4/C5 (VH) — applies C4/C5 = C3/C4 + Additional Cost */
  isC4C5FormulaActive: boolean;
  /** True when the TCO is strictly C3/C4 (H) Standard — sub-row 3.1 is locked at 0 to prevent double billing */
  isAdditionalCostLocked: boolean;
  /** Base C3/C4 painting cost (from row 3 "Material - Painting Area") */
  baseC3C4Cost: number;
  /** Effective additional upgrade cost (strictly 0 when locked, else non-negative number from sub-row 3.1) */
  additionalCost: number;
  /** Combined painting cost = baseC3C4Cost + additionalCost */
  totalPaintingCost: number;
}

export function isPaintingSystemAdditionalCostLocked(
  normalizedPainting: Pick<NormalizedTcoPaintingSystem, "code">
): boolean {
  return normalizedPainting.code === "C3_C4_H_STANDARD";
}

export function isC4C5PaintingSystem(
  normalizedPainting: Pick<NormalizedTcoPaintingSystem, "code">
): boolean {
  return (
    normalizedPainting.code === "C4_C5_H_ADVANCED" ||
    normalizedPainting.code === "C4_C5_VH_SPECIAL"
  );
}

/**
 * Computes the effective painting cost breakdown for the Tower Manufacturer portal:
 * - For C4/C5 (Advanced or VH): Total C4/C5 = Base C3/C4 + Additional Cost
 * - For C3/C4 (H) Standard: Additional Cost is locked at 0 (included in base painting)
 * - For C3/C4 (VH), Other, or Not Specified: Additional Cost remains optional/editable
 */
export function computePaintingSystemPricing(params: {
  normalizedPainting: Pick<NormalizedTcoPaintingSystem, "code">;
  basePaintingAreaCost: number;
  paintingSystemAdditionalCost: number;
}): PaintingSystemPricingSummary {
  const locked = isPaintingSystemAdditionalCostLocked(params.normalizedPainting);
  const isC4C5 = isC4C5PaintingSystem(params.normalizedPainting);
  const baseC3C4Cost = Math.max(0, Number(params.basePaintingAreaCost) || 0);
  const additionalCost = locked
    ? 0
    : Math.max(0, Number(params.paintingSystemAdditionalCost) || 0);
  const totalPaintingCost = Math.round((baseC3C4Cost + additionalCost) * 100) / 100;

  return {
    isC4C5FormulaActive: isC4C5,
    isAdditionalCostLocked: locked,
    baseC3C4Cost,
    additionalCost,
    totalPaintingCost,
  };
}
