import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeQuoteValidUntil,
  evaluateQuoteValidity,
  formatIsoDateDmy,
  parseQuoteValidityDays,
} from "../src/lib/quote-validity";

describe("Supplier Quotation Validity", () => {
  it("validates integer calendar days strictly within [1, 365]", () => {
    assert.equal(parseQuoteValidityDays(""), null);
    assert.equal(parseQuoteValidityDays(null), null);
    assert.equal(parseQuoteValidityDays(undefined), null);
    assert.equal(parseQuoteValidityDays("0"), null);
    assert.equal(parseQuoteValidityDays("-10"), null);
    assert.equal(parseQuoteValidityDays("366"), null);
    assert.equal(parseQuoteValidityDays("30.5"), null);
    assert.equal(parseQuoteValidityDays("abc"), null);
    assert.equal(parseQuoteValidityDays("1"), 1);
    assert.equal(parseQuoteValidityDays("30"), 30);
    assert.equal(parseQuoteValidityDays(90), 90);
    assert.equal(parseQuoteValidityDays("365"), 365);
  });

  it("computes exact valid-until ISO date and DD/MM/YYYY display", () => {
    const submitDate = new Date("2026-12-25T17:30:00Z");
    const validUntil = computeQuoteValidUntil(30, submitDate);
    assert.equal(validUntil, "2027-01-24");
    assert.equal(formatIsoDateDmy(validUntil), "24/01/2027");
  });

  it("classifies valid, expiring soon (<=7d), expired (<0d), and not_specified states accurately", () => {
    const ref = new Date("2027-01-10T12:00:00Z");

    const valid = evaluateQuoteValidity({
      quoteValidityDays: 30,
      quoteValidUntil: "2027-01-24",
      referenceDate: ref,
    });
    assert.equal(valid.state, "valid");
    assert.equal(valid.daysRemaining, 14);

    const expiringSoon = evaluateQuoteValidity({
      quoteValidityDays: 30,
      quoteValidUntil: "2027-01-17",
      referenceDate: ref,
    });
    assert.equal(expiringSoon.state, "expiring_soon");
    assert.equal(expiringSoon.daysRemaining, 7);

    const lastDay = evaluateQuoteValidity({
      quoteValidityDays: 30,
      quoteValidUntil: "2027-01-10",
      referenceDate: ref,
    });
    assert.equal(lastDay.state, "expiring_soon");
    assert.equal(lastDay.daysRemaining, 0);

    const expired = evaluateQuoteValidity({
      quoteValidityDays: 30,
      quoteValidUntil: "2027-01-09",
      referenceDate: ref,
    });
    assert.equal(expired.state, "expired");
    assert.equal(expired.daysRemaining, -1);

    // Fail-closed when missing
    const missing = evaluateQuoteValidity({
      quoteValidityDays: null,
      quoteValidUntil: null,
      referenceDate: ref,
    });
    assert.equal(missing.state, "not_specified");
    assert.equal(missing.hasValidity, false);
  });
});
