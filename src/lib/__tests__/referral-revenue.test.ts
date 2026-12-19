import { describe, expect, it } from "vitest";
import { classifyRevenueEvent, paymentFromEvent, shareAmounts, type SharePartner } from "../referral-revenue";
import { chicagoMonthStart, memberLabel, shareRate, shareSentence } from "../creator-payout";

const partner: SharePartner = {
  id: "p1",
  revenue_share_bps: 2000,
  share_starts_at: "2026-07-05T00:00:00Z",
  share_ends_at: "2027-07-05T00:00:00Z",
};
const at = Date.parse("2026-12-19T12:00:00Z");
const base = { id: "evt_1", environment: "PRODUCTION", type: "INITIAL_PURCHASE", product_id: "monthly", price: 12.99, event_timestamp_ms: at };
const row = (event: Record<string, unknown>, p: SharePartner = partner, refundFallbackCents?: number) =>
  paymentFromEvent({ event, partner: p, userId: "u1", nowMs: at, ...(refundFallbackCents === undefined ? {} : { refundFallbackCents }) });

describe("creator revenue share math", () => {
  it("net assumes 0 tax and 15% commission when the payload has neither", () => {
    expect(row(base)).toMatchObject({ gross_cents: 1299, net_cents: 1104, partner_cents: 221, rc_event_id: "evt_1", event_type: "INITIAL_PURCHASE", product_id: "monthly", occurred_at: new Date(at).toISOString() });
  });

  it("net = price x (1 - tax) x (1 - commission) from the payload", () => {
    // 12.99 x 0.9 x 0.7 = 8.1837 -> 818; 20% -> 164
    expect(row({ ...base, tax_percentage: 0.1, commission_percentage: 0.3 })).toMatchObject({ gross_cents: 1299, net_cents: 818, partner_cents: 164 });
  });

  it("partner share follows the partner's bps", () => {
    expect(shareAmounts(10000, 2000, 0, 0.15)).toEqual({ netCents: 8500, partnerCents: 1700 });
    expect(shareAmounts(10000, 1750, 0, 0.15)).toEqual({ netCents: 8500, partnerCents: 1488 });
    expect(row(base, { ...partner, revenue_share_bps: 5000 })?.partner_cents).toBe(552);
  });

  it("records renewals, one-off purchases and priced product changes", () => {
    for (const type of ["RENEWAL", "NON_RENEWING_PURCHASE", "PRODUCT_CHANGE"]) expect(row({ ...base, type })?.partner_cents).toBe(221);
    expect(row({ ...base, type: "PRODUCT_CHANGE", price: 0 })).toBeNull();
    expect(row({ ...base, period_type: "TRIAL", price: 0 })).toBeNull();
  });

  it("refunds are negative rows, the exact opposite of the payment", () => {
    const refund = { ...base, id: "evt_2", type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", price: -12.99 };
    expect(row(refund)).toMatchObject({ gross_cents: -1299, net_cents: -1104, partner_cents: -221 });
    // A refund reported with a positive price is still money back.
    expect(row({ ...refund, price: 12.99 })?.partner_cents).toBe(-221);
    // Any event with a negative price is a refund.
    expect(row({ ...base, id: "evt_3", type: "RENEWAL", price: -12.99 })?.gross_cents).toBe(-1299);
    // No price on the refund: the member's last payment is given back.
    expect(row({ ...refund, price: 0 }, partner, 1299)?.partner_cents).toBe(-221);
    expect(row({ ...refund, price: 0 })).toBeNull();
  });

  it("an ordinary cancellation or expiry is not a payment", () => {
    expect(classifyRevenueEvent({ type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE", price: 12.99 })).toBeNull();
    expect(classifyRevenueEvent({ type: "EXPIRATION", price: 12.99 })).toBeNull();
    expect(row({ ...base, type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" })).toBeNull();
  });

  it("ignores events outside the share window, and keeps both ends inclusive", () => {
    expect(row({ ...base, event_timestamp_ms: Date.parse("2026-07-04T23:59:59Z") })).toBeNull();
    expect(row({ ...base, event_timestamp_ms: Date.parse("2027-07-05T00:00:01Z") })).toBeNull();
    expect(row({ ...base, event_timestamp_ms: Date.parse("2026-07-05T00:00:00Z") })).not.toBeNull();
    expect(row({ ...base, event_timestamp_ms: Date.parse("2027-07-05T00:00:00Z") })).not.toBeNull();
    expect(row({ ...base, id: "r", type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", price: -12.99, event_timestamp_ms: Date.parse("2027-08-01T00:00:00Z") })).toBeNull();
  });

  it("ignores sandbox events, events without an id and partners without a share", () => {
    expect(row({ ...base, environment: "SANDBOX" })).toBeNull();
    expect(row({ ...base, environment: undefined })).toBeNull();
    expect(row({ ...base, id: undefined })).toBeNull();
    expect(row(base, { ...partner, revenue_share_bps: null })).toBeNull();
  });
});

describe("creator dashboard, revenue share", () => {
  it("planner pays the share of the monthly price after the store fee", () => {
    expect(shareRate(2000)).toBeCloseTo(12.99 * 0.85 * 0.2, 10);
    expect(shareRate(1000)).toBeCloseTo(12.99 * 0.85 * 0.1, 10);
  });

  it("explains the share with the partner's percent and end date", () => {
    expect(shareSentence(2000, "2027-07-05T17:00:00Z")).toBe("You earn 20% of what your members pay, after Apple's fees and refunds, until Jul 5, 2027.");
    expect(shareSentence(1750, null)).toBe("You earn 17.5% of what your members pay, after Apple's fees and refunds.");
  });

  it("This month starts at midnight on the 1st in Chicago, winter and summer", () => {
    expect(chicagoMonthStart(new Date("2026-12-19T00:58:00Z")).toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(chicagoMonthStart(new Date("2027-07-15T12:00:00Z")).toISOString()).toBe("2027-07-01T05:00:00.000Z");
    // 03:00 UTC on Jan 1 is still December in Chicago.
    expect(chicagoMonthStart(new Date("2027-01-01T03:00:00Z")).toISOString()).toBe("2026-12-01T06:00:00.000Z");
  });

  it("recent members show a first name and last initial, never a full last name", () => {
    expect(memberLabel("Keisha Morgan", true)).toBe("Keisha M.");
    expect(memberLabel("Keisha de la Morgan", true)).toBe("Keisha M.");
    expect(memberLabel("  keisha   morgan ", true)).toBe("keisha M.");
    expect(memberLabel("Keisha", true)).toBe("Keisha");
    expect(memberLabel("", true)).toBe("New member");
    // Flat-payout partners keep first names only.
    expect(memberLabel("Keisha Morgan", false)).toBe("Keisha");
  });
});
