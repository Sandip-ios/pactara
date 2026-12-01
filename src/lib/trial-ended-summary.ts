// Pure rules for the new-version "trial ended" paywall summary.

export type SummaryTile = { value: number; label: string };

/** Tiles in order; zero values are left out. Empty array hides the card's stats. */
export function summaryTiles(input: { daysIn: number; workouts: number; crews: number }): SummaryTile[] {
  const tiles: SummaryTile[] = [
    { value: input.daysIn, label: input.daysIn === 1 ? "day in" : "days in" },
    { value: input.workouts, label: input.workouts === 1 ? "workout" : "workouts" },
    { value: input.crews, label: input.crews === 1 ? "crew" : "crews" },
  ];
  return tiles.filter((t) => t.value > 0);
}

/** Bold names part of the crew line, plus the verb that agrees with it. */
export function crewLineParts(names: string[]): { bold: string; verb: string } | null {
  const n = names.filter(Boolean);
  if (n.length === 0) return null;
  if (n.length === 1) return { bold: n[0], verb: "checks in with you" };
  if (n.length === 2) return { bold: `${n[0]} and ${n[1]}`, verb: "check in with you" };
  return { bold: `${n[0]}, ${n[1]} and ${n.length - 2} more`, verb: "check in with you" };
}

/** The crew with the most other (unblocked) members; ties keep the first. */
export function pickCrew<T extends { others: unknown[] }>(crews: T[]): T | null {
  let best: T | null = null;
  for (const c of crews) if (c.others.length > 0 && (!best || c.others.length > best.others.length)) best = c;
  return best;
}

export function trialEndedHeadline(firstName: string | null | undefined): { line1: string; name: string | null } {
  const name = (firstName ?? "").trim();
  return name ? { line1: "Keep showing up,", name } : { line1: "Keep showing up", name: null };
}

export function renewsFinePrint(plan: "yearly" | "monthly", price: string): string {
  return `Renews at ${price} a ${plan === "yearly" ? "year" : "month"}. Cancel anytime.`;
}
