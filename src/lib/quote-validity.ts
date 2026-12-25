export const MIN_QUOTE_VALIDITY_DAYS = 1;
export const MAX_QUOTE_VALIDITY_DAYS = 365;
export const QUOTE_EXPIRING_SOON_DAYS = 7;

export type QuoteValidityState =
  | "valid"
  | "expiring_soon"
  | "expired"
  | "not_specified";

export interface QuoteValidityEvaluation {
  hasValidity: boolean;
  days: number | null;
  validUntil: string | null;
  daysRemaining: number | null;
  state: QuoteValidityState;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toUtcMidnightMs(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function parseIsoDateMidnightMs(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (match) {
    const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isFinite(ms) ? ms : null;
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  const d = new Date(parsed);
  return toUtcMidnightMs(d);
}

/**
 * Parses and validates a supplier-provided quotation validity duration in whole calendar days.
 * Returns null if blank, non-numeric, or outside [1, 365].
 */
export function parseQuoteValidityDays(
  raw: number | string | null | undefined
): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (!/^\d+$/.test(str)) return null;
  const parsed = Number(str);
  if (!Number.isInteger(parsed)) return null;
  if (parsed < MIN_QUOTE_VALIDITY_DAYS || parsed > MAX_QUOTE_VALIDITY_DAYS) {
    return null;
  }
  return parsed;
}

/**
 * Computes the inclusive expiration date (YYYY-MM-DD) for a quotation submitted on `fromDate`.
 */
export function computeQuoteValidUntil(days: number, fromDate: Date = new Date()): string {
  const baseMs = toUtcMidnightMs(fromDate);
  const untilMs = baseMs + Math.round(days) * MS_PER_DAY;
  return new Date(untilMs).toISOString().slice(0, 10);
}

/**
 * Formats an ISO date string (YYYY-MM-DD) as DD/MM/YYYY for UI & PDF display.
 */
export function formatIsoDateDmy(iso: string | null | undefined): string {
  if (!iso) return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Evaluates a submitted quotation's validity state for Nordex Conversion users.
 * Strictly fail-closed: returns `not_specified` when neither validity days nor valid-until date exist.
 */
export function evaluateQuoteValidity(params: {
  quoteValidityDays?: number | null;
  quoteValidUntil?: string | null;
  submittedAt?: string | null;
  referenceDate?: Date;
}): QuoteValidityEvaluation {
  const {
    quoteValidityDays = null,
    quoteValidUntil = null,
    submittedAt = null,
    referenceDate = new Date(),
  } = params;

  const days = parseQuoteValidityDays(quoteValidityDays);
  let validUntilMs = parseIsoDateMidnightMs(quoteValidUntil);

  if (validUntilMs === null && days !== null && submittedAt) {
    const submittedMs = parseIsoDateMidnightMs(submittedAt);
    if (submittedMs !== null) {
      validUntilMs = submittedMs + days * MS_PER_DAY;
    }
  }

  if (validUntilMs === null) {
    return {
      hasValidity: days !== null,
      days,
      validUntil: null,
      daysRemaining: null,
      state: "not_specified",
    };
  }

  const todayMs = toUtcMidnightMs(referenceDate);
  const daysRemaining = Math.round((validUntilMs - todayMs) / MS_PER_DAY);
  const validUntil = new Date(validUntilMs).toISOString().slice(0, 10);

  let state: QuoteValidityState;
  if (daysRemaining < 0) {
    state = "expired";
  } else if (daysRemaining <= QUOTE_EXPIRING_SOON_DAYS) {
    state = "expiring_soon";
  } else {
    state = "valid";
  }

  return {
    hasValidity: true,
    days,
    validUntil,
    daysRemaining,
    state,
  };
}
