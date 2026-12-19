/**
 * Creator revenue share: turns one RevenueCat webhook event into the payment
 * row a partner is owed for. Pure, so the money math stays testable.
 */

export type SharePartner = {
  id: string;
  revenue_share_bps: number | null;
  share_starts_at: string | null;
  share_ends_at: string | null;
};

export type ReferralPaymentRow = {
  partner_id: string;
  user_id: string;
  rc_event_id: string;
  event_type: string;
  product_id: string | null;
  gross_cents: number;
  net_cents: number;
  partner_cents: number;
  occurred_at: string;
};

type RcEvent = Record<string, unknown>;

const PAID_EVENTS = new Set(["INITIAL_PURCHASE", "RENEWAL", "NON_RENEWING_PURCHASE", "PRODUCT_CHANGE"]);
const REFUND_REASONS = new Set(["CUSTOMER_SUPPORT", "REFUND"]);
export const DEFAULT_COMMISSION = 0.15;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const upper = (v: unknown) => (typeof v === "string" ? v.toUpperCase() : "");
/** Rounds half away from zero, so a refund is the exact negative of its payment. */
const roundCents = (n: number) => Math.sign(n) * Math.round(Math.abs(n) + 1e-9);
const fraction = (v: unknown, fallback: number) => {
  const n = num(v);
  return n !== null && n >= 0 && n < 1 ? n : fallback;
};

/** Sandbox and test purchases never earn a share. */
export function isProductionEvent(event: RcEvent): boolean {
  return upper(event["environment"]) === "PRODUCTION";
}

/** Is this event money in, money back, or neither? */
export function classifyRevenueEvent(event: RcEvent): "payment" | "refund" | null {
  const type = upper(event["type"]);
  const price = num(event["price"]) ?? 0;
  if (type === "REFUND") return "refund";
  if (type === "CANCELLATION" && REFUND_REASONS.has(upper(event["cancel_reason"]))) return "refund";
  if (price < 0) return "refund";
  if (PAID_EVENTS.has(type) && price > 0) return "payment";
  return null;
}

export function eventTimeMs(event: RcEvent, nowMs: number): number {
  const t = num(event["event_timestamp_ms"]) ?? num(event["purchased_at_ms"]);
  return t !== null && t > 0 ? t : nowMs;
}

/** Inside [share_starts_at, share_ends_at]; an empty bound is open. */
export function inShareWindow(partner: SharePartner, atMs: number): boolean {
  if (partner.share_starts_at && atMs < new Date(partner.share_starts_at).getTime()) return false;
  if (partner.share_ends_at && atMs > new Date(partner.share_ends_at).getTime()) return false;
  return true;
}

/** Net after tax and store commission, and the partner's share of that net. */
export function shareAmounts(grossCents: number, bps: number, taxPct: unknown, commissionPct: unknown) {
  const tax = fraction(taxPct, 0);
  const commission = fraction(commissionPct, DEFAULT_COMMISSION);
  const netCents = roundCents(grossCents * (1 - tax) * (1 - commission));
  const partnerCents = roundCents((netCents * bps) / 10000);
  return { netCents, partnerCents };
}

/**
 * The row to store for this event, or null when it earns nothing: sandbox,
 * no event id, not a payment or refund, partner without a revenue share, or
 * outside the share window. `refundFallbackCents` is the member's last
 * payment, used only when a refund event carries no price.
 */
export function paymentFromEvent(input: {
  event: RcEvent;
  partner: SharePartner;
  userId: string;
  nowMs: number;
  refundFallbackCents?: number | null;
}): ReferralPaymentRow | null {
  const { event, partner, userId, nowMs } = input;
  const bps = partner.revenue_share_bps;
  if (!bps || bps <= 0) return null;
  if (!isProductionEvent(event)) return null;
  const eventId = typeof event["id"] === "string" ? event["id"] : "";
  if (!eventId) return null;
  const kind = classifyRevenueEvent(event);
  if (!kind) return null;
  const atMs = eventTimeMs(event, nowMs);
  if (!inShareWindow(partner, atMs)) return null;

  const priceCents = Math.abs(Math.round((num(event["price"]) ?? 0) * 100));
  let grossCents: number;
  if (kind === "payment") grossCents = priceCents;
  else {
    const back = priceCents || Math.abs(input.refundFallbackCents ?? 0);
    if (!back) return null;
    grossCents = -back;
  }
  const { netCents, partnerCents } = shareAmounts(grossCents, bps, event["tax_percentage"], event["commission_percentage"]);
  return {
    partner_id: partner.id,
    user_id: userId,
    rc_event_id: eventId,
    event_type: upper(event["type"]),
    product_id: typeof event["product_id"] === "string" ? event["product_id"] : null,
    gross_cents: grossCents,
    net_cents: netCents,
    partner_cents: partnerCents,
    occurred_at: new Date(atMs).toISOString(),
  };
}
