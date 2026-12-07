/** End-of-pact rules (new version). Dates are local ISO days (YYYY-MM-DD). */
export const PACT_LENGTHS = [
  { days: 30, sub: "1 month" },
  { days: 60, sub: "2 months" },
  { days: 90, sub: "3 months" },
] as const;

const DAY = 86_400_000;
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Last day of a pact that starts on `start` and lasts `duration` days. */
export const pactLastDay = (start: string, duration: number) => addDays(start, Math.max(1, duration) - 1);

/** The pact is done once the viewer's today is after its last day. */
export const isPactDone = (today: string, start: string, duration: number) => today > pactLastDay(start, duration);

/** Days a member showed up within a pact (unique check-in days). */
export const daysShownUp = (dates: Iterable<string>, start: string, duration: number) => {
  const end = pactLastDay(start, duration);
  const seen = new Set<string>();
  for (const d of dates) if (d >= start && d <= end) seen.add(d);
  return seen.size;
};

/** Longest run of consecutive pact days on which every member who had joined by then checked in. */
export function longestCrewRun(members: { joinedOn: string; days: Set<string> }[], start: string, duration: number) {
  let best = 0, run = 0;
  for (let i = 0; i < duration; i++) {
    const d = addDays(start, i);
    const due = members.filter((m) => m.joinedOn <= d);
    if (due.length > 0 && due.every((m) => m.days.has(d))) best = Math.max(best, ++run);
    else run = 0;
  }
  return best;
}

export const pactDoneSubtitle = (longest: number, together: number) => {
  const total = `${together} check-in${together === 1 ? "" : "s"} together.`;
  return longest > 0 ? `Longest crew streak this pact: ${longest} day${longest === 1 ? "" : "s"}. ${total}` : total;
};

export const shareResultText = (shown: number, total: number, crew: string) => `I showed up ${shown} of ${total} days with ${crew} on Pactara`;

export const nextPactStartLabel = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export const newPactPush = (crew: string, days: number) => `${crew} started a new ${days}-day pact.`;

export const newPactBannerBody = (last: { shown: number; total: number } | null) =>
  `${last ? `Last pact you showed up ${last.shown} of ${last.total} days. ` : ""}Everyone is in for this one. Set a new goal for it.`;

/** "A, B and C get a notification…" from first names of the other members. */
export const notifyNamesLine = (names: string[]) => {
  const list = names.length <= 1 ? (names[0] ?? "Your crew") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${list} get${names.length === 1 ? "s" : ""} a notification. They stay in unless they leave.`;
};

/** Where today sits in a pact: still going, on its last day, or past its last day. */
export type PactPhase = "running" | "last_day" | "over";
export const pactPhase = (today: string, start: string, duration: number): PactPhase => {
  const last = pactLastDay(start, duration);
  return today > last ? "over" : today === last ? "last_day" : "running";
};

/** Pact start as the database reads it: start_date, else the creation day; 30 days by default. */
export const pactBounds = (g: { start_date?: string | null; created_on: string; duration_days?: number | null }) => {
  const start = g.start_date ?? g.created_on;
  const duration = g.duration_days ?? 30;
  return { start, duration, lastDay: pactLastDay(start, duration) };
};

/** Crews that still count today (Today card, composer, reminders): everything not past its last day. */
export const crewsStillCounting = <T extends { pactPhase: PactPhase }>(crews: T[]) => crews.filter((c) => c.pactPhase !== "over");
export const crewsPactOver = <T extends { pactPhase: PactPhase }>(crews: T[]) => crews.filter((c) => c.pactPhase === "over");

const shortDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Copy for the Home pact-complete card. Owners get "Go again?"; members can't renew. */
export const pactCompleteCopy = (p: { crew: string; duration: number; start: string; lastDay: string; shownUp: number; isOwner: boolean }) => ({
  title: `${p.crew} finished its ${p.duration}-day pact`,
  sub: `${shortDate(p.start)} to ${shortDate(p.lastDay)} · You showed up ${p.shownUp} day${p.shownUp === 1 ? "" : "s"}.${p.isOwner ? " Go again?" : ""}`,
});

export const askOwnerLabel = (ownerFirstName: string) => `💬 Ask ${ownerFirstName} to renew`;
export const OWNER_ONLY_NOTE = "Only the person who runs this crew can renew or end it.";
