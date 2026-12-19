import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { classifyRevenueEvent, isProductionEvent, paymentFromEvent } from "./referral-revenue";

type Admin = SupabaseClient<Database>;

/**
 * Records a referred member's payment or refund for a revenue-share partner.
 * Safe to call for every webhook event and to repeat: one row per RevenueCat
 * event id. Throws only when the write itself fails, so the webhook can retry.
 */
export async function recordReferralPayment(
  admin: Admin,
  userId: string,
  event: Record<string, unknown>,
  nowMs: number = Date.now(),
): Promise<{ recorded: boolean }> {
  if (!isProductionEvent(event)) return { recorded: false };
  const kind = classifyRevenueEvent(event);
  if (!kind) return { recorded: false };

  const { data: install, error: installError } = await admin
    .from("referral_installs")
    .select("partner_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (installError) throw new Error(`referral install lookup failed: ${installError.message}`);
  if (!install) return { recorded: false };
  const { data: partner, error: partnerError } = await admin
    .from("referral_partners")
    .select("id, revenue_share_bps, share_starts_at, share_ends_at")
    .eq("id", install.partner_id)
    .maybeSingle();
  if (partnerError) throw new Error(`referral partner lookup failed: ${partnerError.message}`);
  if (!partner?.revenue_share_bps) return { recorded: false };

  // A refund without a price gives back the member's last payment.
  let refundFallbackCents: number | null = null;
  if (kind === "refund" && !(typeof event["price"] === "number" && event["price"] !== 0)) {
    let q = admin
      .from("referral_payments")
      .select("gross_cents")
      .eq("partner_id", partner.id)
      .eq("user_id", userId)
      .gt("gross_cents", 0);
    if (typeof event["product_id"] === "string") q = q.eq("product_id", event["product_id"]);
    const { data: last } = await q.order("occurred_at", { ascending: false }).limit(1).maybeSingle();
    refundFallbackCents = last?.gross_cents ?? null;
  }

  const row = paymentFromEvent({ event, partner, userId, nowMs, refundFallbackCents });
  if (!row) return { recorded: false };
  const { data, error } = await admin
    .from("referral_payments")
    .upsert(row, { onConflict: "rc_event_id", ignoreDuplicates: true })
    .select("id");
  if (error) throw new Error(`referral payment write failed: ${error.message}`);
  return { recorded: (data ?? []).length > 0 };
}
