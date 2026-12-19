export const PRICE = 12.99; // monthly subscription
export const STORE_FEE = 0.15; // app store fee
export const CUT = 0.2; // creator's share after store fee
export const RATE = PRICE * (1 - STORE_FEE) * CUT; // ≈ $2.21 per paying member per month
export const PLAN_MONTHS = 12; // planner horizon
export const PLAN_CHURN = 0.05; // monthly cancellation assumption

// ---- Revenue share partners (referral_partners.revenue_share_bps) ----------

/** What one paying member adds per month for a partner on `bps` of net revenue. */
export const shareRate = (bps: number) => (PRICE * (1 - STORE_FEE) * bps) / 10000;

/** 2000 -> "20%", 1750 -> "17.5%". */
export const sharePercent = (bps: number) => `${+(bps / 100).toFixed(2)}%`;

const TZ = "America/Chicago";

/** "Jul 5, 2027" */
export function shareEndLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: TZ });
}

export function shareSentence(bps: number, endsAt: string | null): string {
  const base = `You earn ${sharePercent(bps)} of what your members pay, after Apple's fees and refunds`;
  return endsAt ? `${base}, until ${shareEndLabel(endsAt)}.` : `${base}.`;
}

/** First instant of the current calendar month in Chicago. */
export function chicagoMonthStart(now: Date): Date {
  const parts = (d: Date) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", hourCycle: "h23" }).formatToParts(d);
    const get = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
    return { y: get("year"), m: get("month"), d: get("day"), h: get("hour") };
  };
  const { y, m } = parts(now);
  // Midnight on the 1st is 06:00 UTC in winter and 05:00 UTC in summer.
  const winter = new Date(Date.UTC(y, m - 1, 1, 6));
  const local = parts(winter);
  return local.d === 1 && local.h === 0 ? winter : new Date(Date.UTC(y, m - 1, 1, 5));
}

/** "Keisha Morgan" -> "Keisha", or "Keisha M." with the last initial. Never a full last name. */
export function memberLabel(name: string | null | undefined, withLastInitial: boolean): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return "New member";
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const initial = last?.[0];
  return withLastInitial && initial ? `${first} ${initial.toUpperCase()}.` : first;
}
