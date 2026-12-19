import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { recordReferralPayment } from "../referral-revenue.server";
import { chicagoMonthStart } from "../creator-payout";

const partners: string[] = [];
const admin = () =>
  createClient<Database>("http://127.0.0.1:8001", process.env["SUPABASE_SERVICE_ROLE_KEY"]!, { auth: { persistSession: false } });

// Draft-local only: the webhook's recording step and the dashboard totals against the real tables.
describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Creator revenue share records", () => {
  afterAll(async () => {
    if (partners.length) await admin().from("referral_partners").delete().in("id", partners);
  });

  async function setup(share: { bps: number | null; starts?: string; ends?: string }) {
    const db = admin();
    const { data: partner, error } = await db
      .from("referral_partners")
      .insert({ slug: `t-${randomUUID().slice(0, 8)}`, name: "Test Partner", revenue_share_bps: share.bps, share_starts_at: share.starts ?? null, share_ends_at: share.ends ?? null })
      .select("id")
      .single();
    if (error) throw error;
    partners.push(partner.id);
    const userId = randomUUID();
    await db.from("referral_installs").insert({ partner_id: partner.id, user_id: userId, linked_at: new Date().toISOString() });
    return { db, partnerId: partner.id, userId };
  }
  const now = Date.now();
  const ev = (over: Record<string, unknown>) => ({ id: `evt_${randomUUID()}`, environment: "PRODUCTION", type: "RENEWAL", product_id: "monthly", price: 12.99, event_timestamp_ms: now, ...over });
  const totals = async (db: ReturnType<typeof admin>, partnerId: string) => {
    const { data, error } = await db.rpc("referral_partner_earnings", { p_partner: partnerId, p_month_start: chicagoMonthStart(new Date(now)).toISOString() }).maybeSingle();
    if (error) throw error;
    return { lifetime: Number(data?.lifetime_cents), month: Number(data?.month_cents) };
  };

  it("records each event once, refunds as negatives, and totals lifetime and this month", async () => {
    const { db, partnerId, userId } = await setup({ bps: 2000 });
    expect(await totals(db, partnerId)).toEqual({ lifetime: 0, month: 0 });

    const first = ev({ type: "INITIAL_PURCHASE" });
    expect(await recordReferralPayment(db, userId, first, now)).toEqual({ recorded: true });
    // RevenueCat redelivers the same event: still one row.
    expect(await recordReferralPayment(db, userId, first, now)).toEqual({ recorded: false });
    // A payment two months back counts for lifetime only.
    expect(await recordReferralPayment(db, userId, ev({ event_timestamp_ms: now - 62 * 86400000 }), now)).toEqual({ recorded: true });
    expect(await recordReferralPayment(db, userId, ev({ environment: "SANDBOX" }), now)).toEqual({ recorded: false });
    expect(await totals(db, partnerId)).toEqual({ lifetime: 442, month: 221 });

    // Refund without a price gives back the last payment for that product.
    expect(await recordReferralPayment(db, userId, ev({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT", price: 0 }), now)).toEqual({ recorded: true });
    expect(await totals(db, partnerId)).toEqual({ lifetime: 221, month: 0 });

    const { data: rows } = await db.from("referral_payments").select("gross_cents, net_cents, partner_cents").eq("partner_id", partnerId).order("gross_cents");
    expect(rows).toEqual([
      { gross_cents: -1299, net_cents: -1104, partner_cents: -221 },
      { gross_cents: 1299, net_cents: 1104, partner_cents: 221 },
      { gross_cents: 1299, net_cents: 1104, partner_cents: 221 },
    ]);
  });

  it("records nothing for a flat-payout partner, an unreferred member or a payment outside the window", async () => {
    const flat = await setup({ bps: null });
    expect(await recordReferralPayment(flat.db, flat.userId, ev({}), now)).toEqual({ recorded: false });
    const ended = await setup({ bps: 2000, starts: new Date(now - 90 * 86400000).toISOString(), ends: new Date(now - 86400000).toISOString() });
    expect(await recordReferralPayment(ended.db, ended.userId, ev({}), now)).toEqual({ recorded: false });
    expect(await recordReferralPayment(ended.db, randomUUID(), ev({}), now)).toEqual({ recorded: false });
    expect(await totals(ended.db, ended.partnerId)).toEqual({ lifetime: 0, month: 0 });
  });
});
