// Pure rules for the new-version "How your free week works" offer.

export const FALLBACK_TRIAL_DAYS = 7;
export const REMINDER_DAYS_BEFORE_END = 2;
export const FALLBACK_PRICES = { monthly: "$12.99", yearly: "$79.99", yearlyPerMonth: "$6.67" } as const;

export type IntroOffer = {
  price: number;
  periodUnit: string;
  periodNumberOfUnits: number;
  cycles: number;
} | null | undefined;

const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** Free-trial length in days from a store product's intro offer; 7 when there is none. */
export function trialDaysFromIntro(intro: IntroOffer): number {
  if (!intro || intro.price !== 0) return FALLBACK_TRIAL_DAYS;
  const unit = UNIT_DAYS[String(intro.periodUnit).toUpperCase()];
  const units = Number(intro.periodNumberOfUnits);
  const cycles = Number(intro.cycles) > 0 ? Number(intro.cycles) : 1;
  if (!unit || !Number.isFinite(units) || units <= 0) return FALLBACK_TRIAL_DAYS;
  return unit * units * cycles;
}

function addLocalDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

/** "Dec 4" style, in the viewer's own calendar. */
export function shortDate(date: Date, timeZone?: string): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(timeZone ? { timeZone } : {}) });
}

/** Reminder (trial end − 2 days) and plan start (trial end), counted from today. */
export function offerTimeline(today: Date, trialDays: number) {
  const planStarts = addLocalDays(today, trialDays);
  const reminder = addLocalDays(planStarts, -Math.min(REMINDER_DAYS_BEFORE_END, Math.max(0, trialDays)));
  return { reminder, planStarts, reminderLabel: shortDate(reminder), planStartsLabel: shortDate(planStarts) };
}

/** Whole-percent saving of yearly vs 12 × monthly, rounded down; null when it can't be shown. */
export function yearlySavingsPercent(monthly: number | null | undefined, yearly: number | null | undefined): number | null {
  if (typeof monthly !== "number" || typeof yearly !== "number" || monthly <= 0 || yearly <= 0) return null;
  const pct = Math.floor((1 - yearly / (monthly * 12)) * 100);
  return pct > 0 ? pct : null;
}

export function offerFinePrint(plan: "yearly" | "monthly", price: string): string {
  return `$0 today, then ${price}/${plan === "yearly" ? "year" : "month"}. Renews until you cancel.`;
}
