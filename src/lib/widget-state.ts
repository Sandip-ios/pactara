/**
 * iPhone widget: every decision about what the widget shows, in one pure
 * module. The endpoint loads WidgetInputs, this turns them into display-ready
 * views, and the Swift widget only draws them. Dates are member-local.
 *
 * Priority (roadmap "Native build 1.5"): membership lapsed, then a running
 * workout, then the crew-ended message, then checked in (waiting / all in /
 * day complete), then workout done but not checked in, then rest day, then
 * the evening "streak at risk" (past max(reminder, 6 PM)), then plan paused or
 * finished, then what's next today.
 */

import { zonedWallTimeToISO } from "./local-day-bounds";
import { addDaysIso } from "./streak-rules";

export const WIDGET_DEFAULT_REMINDER = "18:00";

export type WidgetFace = { name: string; avatarUrl: string | null; color: string; in: boolean };
export type WidgetButtonKind = "p" | "soft" | "o" | "g" | "w";
export type WidgetIcon = "cam" | "play" | "check" | "bell" | "none";
export type WidgetAction =
  | { type: "open"; url: string }
  | { type: "ateIt"; slug: string; slot: string; eatenOn: string }
  | { type: "nudge"; groupId: string; userIds: string[] };
export type WidgetButton = { label: string; kind: WidgetButtonKind; icon: WidgetIcon; action: WidgetAction };

export type SmallBottom =
  | { type: "button"; button: WidgetButton }
  | { type: "crew"; faces: WidgetFace[]; text: string; textColor: string; textSize: number; textGap: number }
  | { type: "tomorrow"; title: string };

export type SmallCard = {
  bg: string;
  fg: string;
  tag: string;
  tagColor: string;
  /** "{timer}" = live timer from the running workout; "{left}" = hours/minutes to midnight. */
  big: string;
  bigColor: string;
  emoji: string;
  sub: string;
  mid: string | null;
  bottom: SmallBottom;
};

export type MediumHeadRight =
  | { type: "text"; text: string }
  | { type: "faces"; faces: WidgetFace[]; text: string }
  | { type: "none" };

export type MediumBlock =
  | { type: "workout"; title: string; meta: string; button: WidgetButton }
  | { type: "meal"; title: string; pct: number; meta: string; button: WidgetButton | null; top: number }
  | { type: "sep" }
  | { type: "headline"; text: string; sub: string }
  | { type: "crew"; faces: WidgetFace[]; count: string; sub: string }
  | { type: "rest"; title: string; sub: string }
  | { type: "welcome"; text: string; sub: string };

export type MediumFooter =
  | { type: "strip"; faces: WidgetFace[]; text: string; link: { label: string; url: string } }
  | { type: "bar"; left: { type: "faces"; faces: WidgetFace[] } | { type: "link"; label: string; url: string } | { type: "text"; text: string } | { type: "button"; button: WidgetButton }; button: WidgetButton }
  | { type: "none" };

export type MediumCard = {
  bg: string;
  head: { left: string; color: string; chevron: boolean; right: MediumHeadRight };
  blocks: MediumBlock[];
  footer: MediumFooter;
};

export type CircularCard = { label: string; sub: string; progress: number | null };
export type RectangularCard = { line1: string; line2: string; line3: string; urgent: boolean };

export type WidgetState =
  | "membership" | "workout_running" | "crew_ended" | "day_complete" | "in_all" | "in_waiting"
  | "workout_done" | "rest_day" | "at_risk" | "plan_paused" | "plan_complete" | "today";

export type WidgetView = {
  state: WidgetState;
  url: string;
  small: SmallCard;
  medium: MediumCard;
  circular: CircularCard;
  rectangular: RectangularCard;
};

export type WidgetMember = {
  userId: string;
  firstName: string;
  avatarUrl: string | null;
  color: string;
  isYou: boolean;
  in: boolean;
  /** Rest or freeze row today: not due. */
  covered: boolean;
  /** ISO time of their first check-in today. */
  inAt: string | null;
};

export type WidgetCrew = {
  id: string;
  name: string;
  members: WidgetMember[];
  groupStreak: number;
  /** groups.kind; only "solo" gets the Just you view (member count never decides it). */
  kind?: string | null;
  /** Public crews: no crew streak, no "x of y", just "{n} checked in today". */
  isPublic?: boolean;
};

/** Solo-by-kind, same rule as crewIsSolo: no crew or a "solo" crew. */
export function widgetCrewIsSolo(crew: WidgetCrew | null): boolean {
  return !crew || crew.kind === "solo";
}

/** Crew count line: "{n} checked in today" on public crews, else "x of y in". */
export function widgetCountText(crew: WidgetCrew): string {
  const c = crewCounts(crew);
  return crew.isPublic ? `${c.inCount} checked in today` : `${c.inCount} of ${c.due || crew.members.length} in`;
}

export type WidgetInputs = {
  now: Date;
  today: string;
  timezone: string;
  /** "HH:MM", the member's daily reminder (fallback 6 PM). */
  reminderTime: string;
  membershipLapsed: boolean;
  running: { startedAt: string; title: string } | null;
  crews: WidgetCrew[];
  selectedCrewId: string | null;
  /** Newest ended crew, only used when the member has no active crew left. */
  endedCrew: { name: string } | null;
  checkedInToday: boolean;
  checkedInAt: string | null;
  streak: number;
  bestStreak: number;
  everCheckedIn: boolean;
  workoutDoneNotCheckedIn: boolean;
  plan: null | {
    slug: string;
    name: string;
    week: number;
    day: number;
    title: string;
    minutes: string;
    moveCount: number;
    paused: boolean;
    restToday: boolean;
    tomorrow: { title: string; minutes: string } | null;
  };
  completedPlan: null | { slug: string; name: string; weeks: number };
  meal: null | {
    slug: string;
    name: string;
    eaten: number;
    total: number;
    next: null | { slot: string; /** The meal it is eaten at, for 2 or 3 meals a day. */ sitting?: string | undefined; label: string; kcal: number | null; protein: number | null };
    proteinLeft: number | null;
  };
};

export const W = {
  purple: "#7C3AED",
  purpleDeep: "#6D28D9",
  soft: "#F1ECFF",
  ink: "#1C1917",
  muted: "#78716C",
  green: "#15803D",
  greenBg: "#F0FDF4",
  orange: "#EA580C",
  fireTag: "#FB923C",
  fireBig: "#FDBA74",
  rest: "#7C5CD6",
  restBg: "#F5F1FF",
  white: "#FFFFFF",
  wait: "#57534E",
} as const;

const SLOT_NAME: Record<string, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack1: "Snack", snack2: "Snack" };

export const links = {
  home: (groupId: string | null) => (groupId ? `pactara://home?group=${groupId}` : "pactara://home"),
  checkIn: (groupId: string | null) => (groupId ? `pactara://check-in?group=${groupId}&from=widget` : "pactara://check-in?from=widget"),
  planDay: (slug: string, week: number, day: number) => `pactara://plans/${slug}/day?week=${week}&day=${day}`,
  resume: "pactara://workout/log",
  plan: (slug: string) => `pactara://plans/${slug}`,
  findPlan: "pactara://find-plan",
  crews: "pactara://home?crews=1",
  signIn: "pactara://login",
};

/** "Jade", "Jade and Ravi", "Jade, Ravi and Sam", "Jade, Ravi +2". */
export function joinNames(names: string[], style: "and" | "comma" = "and"): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  if (names.length > 3) return `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  if (style === "comma") return names.join(", ");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Minutes after local midnight of an "HH:MM" string; invalid falls back to 6 PM. */
export function reminderMinutes(time: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(time ?? "");
  if (!m) return 18 * 60;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : 18 * 60;
}

/** When the widget turns "streak at risk": the reminder time, never before 6 PM. */
export function atRiskMinutes(time: string | null | undefined): number {
  return Math.max(reminderMinutes(time), 18 * 60);
}

/** Wall-clock minutes since local midnight in a time zone. */
export function localMinutes(timezone: string, now: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return (h % 24) * 60 + m;
}

/** The instant a local wall-clock time happens on `today` (DST-safe via zonedWallTimeToISO). */
export function instantAt(timezone: string, today: string, minutesOfDay: number): Date {
  const day = minutesOfDay >= 24 * 60 ? addDaysIso(today, 1) : today;
  const m = minutesOfDay % (24 * 60);
  return new Date(zonedWallTimeToISO(timezone, day, Math.floor(m / 60), m % 60));
}

/** Next local midnight as an instant. */
export function nextMidnight(timezone: string, today: string): Date {
  return instantAt(timezone, today, 24 * 60);
}

/** "3h", "47m" for the small at-risk number. */
export function leftShort(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60000));
  return min >= 60 ? `${Math.floor(min / 60)}h` : `${min}m`;
}

/** "2H 47M" for the lock screen line. */
export function leftLong(ms: number): string {
  const min = Math.max(0, Math.ceil(ms / 60000));
  const h = Math.floor(min / 60);
  return h > 0 ? `${h}H ${min % 60}M` : `${min}M`;
}

export function timeLabel(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

const btn = (label: string, kind: WidgetButtonKind, icon: WidgetIcon, action: WidgetAction): WidgetButton => ({ label, kind, icon, action });
const open = (url: string): WidgetAction => ({ type: "open", url });
const mutSmall = (t: string) => t;

function faceOf(m: WidgetMember): WidgetFace {
  return { name: m.isYou ? "You" : m.firstName, avatarUrl: m.avatarUrl, color: m.color, in: m.in };
}

/** You first, then crewmates who are in, then the rest; at most four faces. */
function facesYouFirst(crew: WidgetCrew): WidgetFace[] {
  const you = crew.members.filter((m) => m.isYou);
  const others = crew.members.filter((m) => !m.isYou).sort((a, b) => Number(b.in) - Number(a.in));
  return [...you, ...others].slice(0, 4).map(faceOf);
}

/** Crewmates first (in before out), you last. */
function facesYouLast(crew: WidgetCrew): WidgetFace[] {
  const others = crew.members.filter((m) => !m.isYou).sort((a, b) => Number(b.in) - Number(a.in));
  return [...others, ...crew.members.filter((m) => m.isYou)].slice(0, 4).map(faceOf);
}

export type CrewCounts = { inCount: number; due: number; waiting: WidgetMember[]; othersIn: WidgetMember[]; othersDue: number };

export function crewCounts(crew: WidgetCrew): CrewCounts {
  const due = crew.members.filter((m) => m.in || !m.covered);
  const others = crew.members.filter((m) => !m.isYou);
  return {
    inCount: crew.members.filter((m) => m.in).length,
    due: due.length,
    waiting: others.filter((m) => !m.in && !m.covered),
    othersIn: others.filter((m) => m.in),
    othersDue: others.filter((m) => m.in || !m.covered).length,
  };
}

/** The crew the widget shows: the Edit Widget pick if still valid, else the first. */
export function pickCrew(crews: WidgetCrew[], selected: string | null): WidgetCrew | null {
  return crews.find((c) => c.id === selected) ?? crews[0] ?? null;
}

function mealRowFor(i: WidgetInputs, top: number, metaOverride?: string): MediumBlock | null {
  const meal = i.meal;
  if (!meal) return null;
  const pct = meal.total ? Math.round((meal.eaten / meal.total) * 100) : 0;
  const next = meal.next;
  const title = next ? `${SLOT_NAME[next.sitting ?? next.slot] ?? "Meal"} · ${next.label}` : `${meal.name} · all eaten`;
  const left = meal.proteinLeft !== null && meal.proteinLeft > 0 ? ` · ${meal.proteinLeft} g left` : "";
  return {
    type: "meal",
    title,
    pct,
    meta: metaOverride ?? `${meal.eaten} of ${meal.total} meals${left}`,
    button: next ? btn("Ate it", "soft", "check", { type: "ateIt", slug: meal.slug, slot: next.slot, eatenOn: i.today }) : null,
    top,
  };
}

function workoutMeta(plan: NonNullable<WidgetInputs["plan"]>): string {
  const ex = `${plan.moveCount} exercise${plan.moveCount === 1 ? "" : "s"}`;
  return `${ex} · ${plan.minutes} min`;
}

function workoutRow(plan: NonNullable<WidgetInputs["plan"]>): MediumBlock {
  return { type: "workout", title: plan.title, meta: workoutMeta(plan), button: btn("Start", "p", "play", open(links.planDay(plan.slug, plan.week, plan.day))) };
}

function streakRight(i: WidgetInputs): MediumHeadRight {
  return i.streak > 0 ? { type: "text", text: `${i.streak} 🔥` } : { type: "none" };
}

function circular(i: WidgetInputs, crew: WidgetCrew | null, rest: boolean): CircularCard {
  if (rest) return { label: "🌙", sub: "REST", progress: null };
  if (crew && !widgetCrewIsSolo(crew) && !crew.isPublic) {
    const c = crewCounts(crew);
    return { label: `${c.inCount}/${c.due || crew.members.length}`, sub: "CREW", progress: c.due ? c.inCount / c.due : 0 };
  }
  if (i.meal && i.meal.total) return { label: `${i.meal.eaten}/${i.meal.total}`, sub: "MEALS", progress: i.meal.eaten / i.meal.total };
  return { label: String(i.streak), sub: "STREAK", progress: i.checkedInToday ? 1 : 0 };
}

function nextLine(i: WidgetInputs): string {
  if (i.plan?.tomorrow) return `Next: ${i.plan.tomorrow.title}`;
  if (i.plan) return `Next: ${i.plan.title}`;
  return "See you tomorrow";
}

function rectToday(i: WidgetInputs): RectangularCard {
  if (i.plan && !i.plan.paused) {
    const meal = i.meal?.next ? ` · ${(SLOT_NAME[i.meal.next.sitting ?? i.meal.next.slot] ?? "meal").toLowerCase()} next` : "";
    return { line1: "TODAY", line2: i.plan.title, line3: `${i.plan.minutes} min${meal}`, urgent: false };
  }
  if (i.meal?.next) {
    const n = i.meal.next;
    const nutrition = n.kcal !== null && n.protein !== null ? `${n.kcal} cal · ${n.protein} g protein` : `${SLOT_NAME[n.sitting ?? n.slot] ?? "Meal"} · ${i.meal.eaten} of ${i.meal.total} eaten`;
    return { line1: "NEXT MEAL", line2: n.label, line3: nutrition, urgent: false };
  }
  return { line1: "TODAY", line2: "Any workout counts", line3: "Check in to keep it going", urgent: false };
}

function crewName(crew: WidgetCrew): string {
  return crew.name.toUpperCase();
}

/** Medium layout for "what's next" days: picks one of the approved boards by plans and crew. */
function mediumToday(i: WidgetInputs, crew: WidgetCrew | null, solo: boolean, crews: WidgetCrew[]): MediumCard {
  const plan = i.plan && !i.plan.paused ? i.plan : null;
  const checkIn = btn("Check in", "p", "cam", open(links.checkIn(crew?.id ?? null)));
  const c = crew ? crewCounts(crew) : null;
  const countText = crew ? widgetCountText(crew) : "";

  // Everyone else is in and you're the last one: the crew moment wins.
  if (crew && c && !solo && !crew.isPublic && c.othersDue > 0 && c.othersIn.length === c.othersDue) {
    const names = joinNames(c.othersIn.map((m) => m.firstName));
    return {
      bg: W.white,
      head: { left: `${names.toUpperCase()} ${c.othersIn.length === 1 ? "IS" : "ARE"} IN`, color: W.orange, chevron: false, right: streakRight(i) },
      blocks: [{ type: "headline", text: plan ? `Your turn. ${plan.title}.` : "Your turn.", sub: crew.groupStreak > 0 ? `Crew streak: ${crew.groupStreak} days · needs everyone` : "Crew streak needs everyone" }],
      footer: { type: "bar", left: { type: "faces", faces: facesYouLast(crew) }, button: checkIn },
    };
  }

  const head = (left: string, color: string = W.purple): MediumCard["head"] => ({ left, color, chevron: false, right: streakRight(i) });
  const mealBlock = mealRowFor(i, 0);
  if (plan && i.meal) {
    const right: MediumHeadRight = crew && !solo && !crew.isPublic && c ? { type: "faces", faces: facesYouLast(crew), text: `${c.inCount}/${c.due || crew.members.length}` } : streakRight(i);
    return {
      bg: W.white,
      head: { left: `TODAY · WEEK ${plan.week} DAY ${plan.day}`, color: W.purple, chevron: false, right },
      blocks: [workoutRow(plan), { type: "sep" }, ...(mealBlock ? [mealBlock] : [])],
      footer: { type: "none" },
    };
  }
  if (plan) {
    return {
      bg: W.white,
      head: head(`TODAY · WEEK ${plan.week} DAY ${plan.day}`),
      blocks: [workoutRow(plan)],
      footer: crew && !solo ? { type: "strip", faces: facesYouLast(crew), text: `${crew.name} · ${countText}`, link: { label: "Check in ›", url: links.checkIn(crew.id) } } : { type: "bar", left: { type: "text", text: "" }, button: checkIn },
    };
  }
  if (i.meal) {
    const row = mealRowFor(i, 7);
    return {
      bg: W.white,
      head: head(`TODAY · ${i.meal.name.toUpperCase()}`, W.orange),
      blocks: row ? [row] : [],
      footer: crew && !solo ? { type: "strip", faces: facesYouLast(crew), text: `${crew.name} · ${countText}`, link: { label: "Check in ›", url: links.checkIn(crew.id) } } : { type: "bar", left: { type: "text", text: "" }, button: checkIn },
    };
  }
  if (crew && !solo && c) {
    const latest = crew.members.filter((m) => m.in && !m.isYou && m.inAt).sort((a, b) => (b.inAt ?? "").localeCompare(a.inAt ?? ""))[0];
    const others = crews.filter((x) => x.id !== crew.id);
    if (others.length) {
      const o = others[0]!;
      return {
        bg: W.white,
        head: { left: crewName(crew), color: W.purple, chevron: true, right: streakRight(i) },
        blocks: [{ type: "crew", faces: facesYouLast(crew), count: countText, sub: `Also: ${o.name}, ${widgetCountText(o)}` }],
        footer: { type: "bar", left: { type: "text", text: "Pick the crew in Edit Widget" }, button: checkIn },
      };
    }
    return {
      bg: W.white,
      head: head(crewName(crew)),
      blocks: [{ type: "crew", faces: facesYouLast(crew), count: countText, sub: latest?.inAt ? `${latest.firstName} checked in at ${timeLabel(latest.inAt, i.timezone)}` : "Nobody's in yet" }],
      footer: { type: "bar", left: { type: "link", label: "Get a plan built for you ›", url: links.findPlan }, button: checkIn },
    };
  }
  return {
    bg: W.white,
    head: { left: "WELCOME TO PACTARA", color: W.purple, chevron: false, right: { type: "none" } },
    blocks: [{ type: "welcome", text: "Know what to do today.", sub: "Answer a few questions and get a plan built for you." }],
    footer: { type: "bar", left: { type: "button", button: btn("Take the quiz", "soft", "none", open(links.findPlan)) }, button: checkIn },
  };
}

function smallToday(i: WidgetInputs, crewId: string | null): SmallCard {
  const checkIn = btn("Check in", "p", "cam", open(links.checkIn(crewId)));
  const base = { bg: W.white, fg: W.ink, tagColor: W.purple, bigColor: W.ink, emoji: "🔥" };
  const streak = String(i.streak);
  if (i.plan && !i.plan.paused) {
    return { ...base, tag: "TODAY", big: streak, sub: i.plan.title, mid: mutSmall(`${i.plan.minutes} min · not in yet`), bottom: { type: "button", button: checkIn } };
  }
  if (i.meal?.next) {
    const n = i.meal.next;
    return {
      ...base,
      tag: "NEXT MEAL",
      tagColor: W.orange,
      big: streak,
      sub: `${SLOT_NAME[n.sitting ?? n.slot] ?? "Meal"} · ${n.label}`,
      mid: `${i.plan ? "" : "Meal plan only · "}${i.meal.eaten} of ${i.meal.total}`,
      bottom: { type: "button", button: btn("Ate it", "soft", "check", { type: "ateIt", slug: i.meal.slug, slot: n.slot, eatenOn: i.today }) },
    };
  }
  if (!i.everCheckedIn) {
    return { ...base, tag: "DAY 1", big: "Start", emoji: "✨", sub: "your streak today", mid: null, bottom: { type: "button", button: checkIn } };
  }
  if (i.streak === 0 && i.bestStreak > 0) {
    return { ...base, tag: "NEW STREAK", big: "0", emoji: "", sub: `Your best was ${i.bestStreak} day${i.bestStreak === 1 ? "" : "s"}. Start again today.`, mid: null, bottom: { type: "button", button: checkIn } };
  }
  return { ...base, tag: "TODAY", big: streak, sub: "day streak", mid: "Any workout counts", bottom: { type: "button", button: checkIn } };
}

/** The view for the current moment. `atRisk` forces the evening countdown variant. */
export function widgetView(i: WidgetInputs, opts: { atRisk?: boolean } = {}): WidgetView {
  const crew = pickCrew(i.crews, i.selectedCrewId);
  const solo = widgetCrewIsSolo(crew);
  const crewId = crew?.id ?? null;
  const home = links.home(crewId);
  const checkInUrl = links.checkIn(crewId);
  const streakTxt = String(i.streak);

  // 1. Membership lapsed.
  if (i.membershipLapsed) {
    return {
      state: "membership",
      url: links.home(null),
      small: { bg: W.white, fg: W.ink, tag: "MEMBERSHIP", tagColor: W.muted, big: streakTxt, bigColor: W.ink, emoji: "🔥", sub: "Your plan is on hold", mid: "Streak and crew are saved", bottom: { type: "button", button: btn("Keep going", "p", "none", open(links.home(null))) } },
      medium: { bg: W.white, head: { left: "MEMBERSHIP", color: W.muted, chevron: false, right: streakRight(i) }, blocks: [{ type: "headline", text: "Your plan is on hold", sub: "Streak and crew are saved" }], footer: { type: "bar", left: { type: "text", text: "" }, button: btn("Keep going", "p", "none", open(links.home(null))) } },
      circular: { label: streakTxt, sub: "STREAK", progress: null },
      rectangular: { line1: "MEMBERSHIP", line2: "Your plan is on hold", line3: "Streak and crew are saved", urgent: false },
    };
  }

  // 2. Workout running.
  if (i.running && !i.checkedInToday) return runningView(i, i.running.title);

  // 3. Crew pact ended, no active crew left.
  if (i.crews.length === 0 && i.endedCrew) {
    const action = btn("Start a new pact", "soft", "none", open(links.crews));
    return {
      state: "crew_ended",
      url: links.crews,
      small: { bg: W.white, fg: W.ink, tag: "CREW ENDED", tagColor: W.muted, big: streakTxt, bigColor: W.ink, emoji: "🔥", sub: `${i.endedCrew.name} wrapped up its pact`, mid: null, bottom: { type: "button", button: action } },
      medium: { bg: W.white, head: { left: "CREW ENDED", color: W.muted, chevron: false, right: streakRight(i) }, blocks: [{ type: "headline", text: `${i.endedCrew.name} wrapped up its pact`, sub: "Start a new pact to keep going together" }], footer: { type: "bar", left: { type: "text", text: "" }, button: action } },
      circular: { label: streakTxt, sub: "STREAK", progress: null },
      rectangular: { line1: "CREW ENDED", line2: i.endedCrew.name, line3: "Start a new pact", urgent: false },
    };
  }

  // 4. Checked in.
  // Public crews have no "whole crew" or waiting-on state: show your own day.
  if (i.checkedInToday) return checkedInView(i, crew, solo || !!crew?.isPublic);

  // 5. Workout logged, not checked in yet.
  if (i.workoutDoneNotCheckedIn) {
    const checkIn = btn("Check in", "p", "cam", open(checkInUrl));
    const meal = mealRowFor(i, 0);
    return {
      state: "workout_done",
      url: checkInUrl,
      small: { bg: W.white, fg: W.ink, tag: "WORKOUT DONE", tagColor: W.green, big: streakTxt, bigColor: W.ink, emoji: "🔥", sub: "Nice work. Check in so it counts.", mid: null, bottom: { type: "button", button: checkIn } },
      medium: { bg: W.white, head: { left: "WORKOUT DONE", color: W.green, chevron: false, right: streakRight(i) }, blocks: [{ type: "headline", text: "Nice work. Check in so it counts.", sub: i.plan ? i.plan.title : "Your crew sees it when you post" }, ...(meal ? [{ type: "sep" } as MediumBlock, meal] : [])], footer: meal ? { type: "none" } : { type: "bar", left: crew && !solo ? { type: "faces", faces: facesYouLast(crew) } : { type: "text", text: "" }, button: checkIn } },
      circular: circular(i, crew, false),
      rectangular: { line1: "WORKOUT DONE", line2: "Check in so it counts", line3: `${i.streak}-day streak`, urgent: false },
    };
  }

  // 6. Plan rest day (streak is safe).
  if (i.plan && !i.plan.paused && i.plan.restToday) {
    const tomorrow = i.plan.tomorrow;
    return {
      state: "rest_day",
      url: home,
      small: { bg: W.restBg, fg: W.ink, tag: "REST DAY", tagColor: W.rest, big: streakTxt, bigColor: W.ink, emoji: "🌙", sub: "streak is safe today", mid: null, bottom: tomorrow ? { type: "tomorrow", title: tomorrow.title } : { type: "tomorrow", title: i.plan.title } },
      medium: {
        bg: W.restBg,
        head: { left: `REST DAY · WEEK ${i.plan.week}`, color: W.rest, chevron: false, right: streakRight(i) },
        blocks: [
          { type: "rest", title: "Recover today. Streak is safe.", sub: tomorrow ? `Tomorrow: ${tomorrow.title} · ${tomorrow.minutes} min` : `Next: ${i.plan.title}` },
          ...(i.meal ? [{ type: "sep" } as MediumBlock, mealRowFor(i, 0, "Meals still count on rest days")!] : []),
        ],
        footer: { type: "none" },
      },
      circular: circular(i, crew, true),
      rectangular: { line1: "REST DAY", line2: "Streak is safe", line3: nextLine(i), urgent: false },
    };
  }

  // 7. Evening: streak at risk.
  if (opts.atRisk && i.streak > 0) {
    const c = crew && !solo ? crewCounts(crew) : null;
    const inNames = c ? c.othersIn.map((m) => m.firstName) : [];
    const checkInNow = btn("Check in now", "o", "cam", open(checkInUrl));
    return {
      state: "at_risk",
      url: checkInUrl,
      small: { bg: W.ink, fg: W.white, tag: "STREAK AT RISK", tagColor: W.fireTag, big: "{left}", bigColor: W.fireBig, emoji: "🔥", sub: `left to keep your ${i.streak}-day streak`, mid: null, bottom: { type: "button", button: checkInNow } },
      medium: {
        bg: W.ink,
        head: { left: "STREAK AT RISK", color: W.fireTag, chevron: false, right: { type: "text", text: `${i.streak} 🔥` } },
        blocks: [{ type: "headline", text: `{left} left to keep your ${i.streak}-day streak`, sub: inNames.length ? `${joinNames(inNames)} ${inNames.length === 1 ? "is" : "are"} in` : i.plan ? `Today: ${i.plan.title}` : "Any workout counts" }],
        footer: { type: "bar", left: crew && !solo ? { type: "faces", faces: facesYouLast(crew) } : { type: "text", text: "" }, button: checkInNow },
      },
      circular: circular(i, crew, false),
      rectangular: { line1: "⚠ {LEFT} LEFT", line2: `${i.streak}-day streak at risk`, line3: inNames.length ? `${joinNames(inNames)} ${inNames.length === 1 ? "is" : "are"} in` : "Check in before midnight", urgent: true },
    };
  }

  // 8. Plan paused or finished.
  if (i.plan?.paused) {
    const action = btn("Resume plan", "soft", "none", open(links.plan(i.plan.slug)));
    return {
      state: "plan_paused",
      url: links.plan(i.plan.slug),
      small: { bg: W.white, fg: W.ink, tag: "PLAN PAUSED", tagColor: W.muted, big: streakTxt, bigColor: W.ink, emoji: "🔥", sub: `${i.plan.name} is paused`, mid: "Any workout still counts", bottom: { type: "button", button: action } },
      medium: { bg: W.white, head: { left: "PLAN PAUSED", color: W.muted, chevron: false, right: streakRight(i) }, blocks: [{ type: "headline", text: `${i.plan.name} is paused`, sub: "Any workout still counts" }], footer: { type: "bar", left: { type: "button", button: action }, button: btn("Check in", "p", "cam", open(checkInUrl)) } },
      circular: circular(i, crew, false),
      rectangular: { line1: "PLAN PAUSED", line2: i.plan.name, line3: "Any workout still counts", urgent: false },
    };
  }
  if (!i.plan && i.completedPlan) {
    const action = btn("Pick next plan", "soft", "none", open(links.findPlan));
    const p = i.completedPlan;
    return {
      state: "plan_complete",
      url: links.findPlan,
      small: { bg: W.white, fg: W.ink, tag: "PLAN COMPLETE", tagColor: W.green, big: `${p.weeks} wks`, bigColor: W.ink, emoji: "", sub: `${p.name}, done 🎉`, mid: null, bottom: { type: "button", button: action } },
      medium: { bg: W.white, head: { left: "PLAN COMPLETE", color: W.green, chevron: false, right: streakRight(i) }, blocks: [{ type: "headline", text: `${p.name}, done 🎉`, sub: `${p.weeks} weeks finished. Pick what's next.` }], footer: { type: "bar", left: { type: "button", button: action }, button: btn("Check in", "p", "cam", open(checkInUrl)) } },
      circular: circular(i, crew, false),
      rectangular: { line1: "PLAN COMPLETE", line2: p.name, line3: "Pick your next plan", urgent: false },
    };
  }

  // 9. What's next today.
  return {
    state: "today",
    url: home,
    small: smallToday(i, crewId),
    medium: mediumToday(i, crew, solo, i.crews),
    circular: circular(i, crew, false),
    rectangular: rectToday(i),
  };
}

function runningView(i: WidgetInputs, title: string): WidgetView {
  const meal = mealRowFor(i, 0);
  const resume = btn("Resume", "p", "play", open(links.resume));
  return {
    state: "workout_running",
    url: links.resume,
    small: { bg: W.white, fg: W.ink, tag: "IN PROGRESS", tagColor: W.purple, big: "{timer}", bigColor: W.ink, emoji: "", sub: title, mid: "{exercise}", bottom: { type: "button", button: resume } },
    medium: {
      bg: W.white,
      head: { left: "IN PROGRESS", color: W.purple, chevron: false, right: { type: "text", text: "{timer}" } },
      blocks: [{ type: "workout", title, meta: "{exercise_long}", button: resume }, ...(meal ? [{ type: "sep" } as MediumBlock, meal] : [])],
      footer: { type: "none" },
    },
    circular: { label: "{timer}", sub: "WORKOUT", progress: null },
    rectangular: { line1: "IN PROGRESS", line2: title, line3: "{exercise}", urgent: false },
  };
}

/** Template the widget uses when the phone itself says a workout is running (offline, or before the server knows). */
export function widgetRunningView(i: WidgetInputs): WidgetView {
  return runningView(i, "{title}");
}

function checkedInView(i: WidgetInputs, crew: WidgetCrew | null, solo: boolean): WidgetView {
  const c = crew && !solo ? crewCounts(crew) : null;
  const waiting = c?.waiting ?? [];
  const allIn = !c || waiting.length === 0;
  const mealsDone = !i.meal || (i.meal.total > 0 && i.meal.eaten >= i.meal.total);
  const crewId = crew?.id ?? null;
  const at = i.checkedInAt ? timeLabel(i.checkedInAt, i.timezone) : null;
  const rect: RectangularCard = { line1: "✓ DONE TODAY", line2: `${i.streak}-day streak`, line3: nextLine(i), urgent: false };

  if (!allIn && crew && c) {
    const names = waiting.map((m) => m.firstName);
    return {
      state: "in_waiting",
      url: links.home(crewId),
      small: { bg: W.greenBg, fg: W.ink, tag: "YOU'RE IN", tagColor: W.green, big: String(i.streak), bigColor: W.ink, emoji: "🔥", sub: "day streak", mid: null, bottom: { type: "crew", faces: facesYouFirst(crew), text: `Waiting on ${joinNames(names, "comma")}`, textColor: W.wait, textSize: 11, textGap: 5 } },
      medium: {
        bg: W.greenBg,
        head: { left: `YOU'RE IN · ${crewName(crew)}`, color: W.green, chevron: false, right: { type: "text", text: `${i.streak} 🔥` } },
        blocks: [{ type: "headline", text: `Waiting on ${joinNames(names)}`, sub: at ? `You checked in at ${at}` : "You're checked in" }],
        footer: { type: "bar", left: { type: "faces", faces: facesYouFirst(crew) }, button: btn(waiting.length === 1 ? "Nudge" : "Nudge them", "soft", "bell", { type: "nudge", groupId: crew.id, userIds: waiting.map((m) => m.userId) }) },
      },
      circular: circular(i, crew, false),
      rectangular: rect,
    };
  }

  const faces = crew ? facesYouFirst(crew) : [];
  const smallBottom: SmallBottom = crew && !solo
    ? { type: "crew", faces, text: "Whole crew is in", textColor: W.green, textSize: 11.5, textGap: 5 }
    : { type: "crew", faces: [], text: "Nice work today", textColor: W.green, textSize: 11.5, textGap: 0 };
  const small: SmallCard = { bg: W.greenBg, fg: W.ink, tag: "YOU'RE IN", tagColor: W.green, big: String(i.streak), bigColor: W.ink, emoji: "🔥", sub: "day streak", mid: null, bottom: smallBottom };
  const see = btn("See check-ins", "g", "none", open(links.home(crewId)));
  const tomorrow = i.plan?.tomorrow ? `Tomorrow: ${i.plan.tomorrow.title}` : i.plan ? `Next: ${i.plan.title}` : crew && !solo ? "Whole crew is in" : "See you tomorrow";

  if (mealsDone) {
    const headline = i.meal ? `Workout done. All ${i.meal.total} meals eaten.` : crew && !solo ? "You're in. Whole crew is in." : "You're in for today.";
    return {
      state: "day_complete",
      url: links.home(crewId),
      small,
      medium: {
        bg: W.greenBg,
        head: { left: "DAY COMPLETE", color: W.green, chevron: false, right: { type: "text", text: `${i.streak} 🔥` } },
        blocks: [{ type: "headline", text: headline, sub: tomorrow }],
        footer: { type: "bar", left: faces.length ? { type: "faces", faces } : { type: "text", text: "" }, button: see },
      },
      circular: circular(i, crew, false),
      rectangular: rect,
    };
  }
  const meal = mealRowFor(i, 0);
  return {
    state: "in_all",
    url: links.home(crewId),
    small,
    medium: {
      bg: W.greenBg,
      head: { left: crew && !solo ? `YOU'RE IN · ${crewName(crew)}` : "YOU'RE IN", color: W.green, chevron: false, right: { type: "text", text: `${i.streak} 🔥` } },
      blocks: [{ type: "headline", text: crew && !solo ? "Whole crew is in" : "Workout done", sub: at ? `You checked in at ${at}` : "You're checked in" }, ...(meal ? [{ type: "sep" } as MediumBlock, meal] : [])],
      footer: meal ? { type: "none" } : { type: "bar", left: faces.length ? { type: "faces", faces } : { type: "text", text: "" }, button: see },
    },
    circular: circular(i, crew, false),
    rectangular: rect,
  };
}

export type WidgetPayload = {
  v: 1;
  serverTime: string;
  timezone: string;
  midnightAt: string;
  reminderAt: string;
  crews: { id: string; name: string }[];
  groupId: string | null;
  view: WidgetView;
  /** reminderAt is the at-risk switch: max(reminder, 6 PM) local. Switch to this at reminderAt when nothing else changes (null = no switch today). */
  atRiskView: WidgetView | null;
  /** Used when the phone says a workout is running and the view is not already that. */
  runningView: WidgetView | null;
  running: { startedAt: string; title: string } | null;
};

/** Everything GET /api/public/widget/today returns. */
export function widgetPayload(i: WidgetInputs): WidgetPayload {
  const reminderMin = atRiskMinutes(i.reminderTime);
  const nowMin = localMinutes(i.timezone, i.now);
  const pastReminder = nowMin >= reminderMin;
  const view = widgetView(i, { atRisk: pastReminder });
  const risk = widgetView(i, { atRisk: true });
  const crew = pickCrew(i.crews, i.selectedCrewId);
  return {
    v: 1,
    serverTime: i.now.toISOString(),
    timezone: i.timezone,
    midnightAt: nextMidnight(i.timezone, i.today).toISOString(),
    reminderAt: instantAt(i.timezone, i.today, reminderMin).toISOString(),
    crews: i.crews.map((c) => ({ id: c.id, name: c.name })),
    groupId: crew?.id ?? null,
    view,
    atRiskView: !pastReminder && risk.state === "at_risk" && view.state === "today" ? risk : null,
    runningView: i.membershipLapsed || i.checkedInToday ? null : widgetRunningView(i),
    running: i.running,
  };
}
