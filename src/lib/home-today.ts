export type TodayCover = "rest" | "freeze";

export type TodayCrewInput = {
  id: string;
  name: string;
  checkedIn: boolean;
  cover: TodayCover | null;
  checkedInCount: number;
  dueCount: number;
  isPublic?: boolean;
  /** Today is the crew's last pact day. */
  lastDay?: boolean;
  /** Rest days the member still has in this crew this week. */
  restLeft?: number;
};

export type TodayPlanInput = {
  slug: string;
  name: string;
  week: number;
  day: number;
  title: string;
  minutes: string;
  coverUrl: string | null;
  status: "not_started" | "in_progress" | "done" | "checked_in";
  elapsedMinutes: number;
};

export type TodayMealInput = {
  slug: string;
  name: string;
  coverUrl: string | null;
  week: number;
  day: number;
  eaten: number;
  total: number;
};

export type TodayMealState = "none" | "open" | "done";

export type TodayCrewState =
  | "empty"
  | "single-not-checked"
  | "single-checked"
  | "single-covered"
  | "multi-not-checked"
  | "multi-partial"
  | "multi-all-checked"
  | "multi-covered";

export type TodayPlanState = "none" | "not-started" | "in-progress" | "done" | "checked-in";

export type TodaySelection =
  | { card: "loading" }
  | { card: "error" }
  | {
      card: "ready";
      crew: TodayCrewState;
      cover: TodayCover | null;
      plan: TodayPlanState;
      checkedInCrewIds: string[];
      missingCrewIds: string[];
      meal: TodayMealState;
      /** Everything for today is done: show one slim line and no plan rows. */
      collapsed: boolean;
    };

/** Pure state selection for every new-version Home Today card. */
export function selectTodayState(input: {
  status: "loading" | "error" | "ready";
  crews: TodayCrewInput[];
  plan: TodayPlanInput | null;
  meal?: TodayMealInput | null;
  /** Meals still loading: never collapse yet. */
  mealPending?: boolean;
}): TodaySelection {
  if (input.status === "loading") return { card: "loading" };
  if (input.status === "error") return { card: "error" };

  const { crews } = input;
  const checkedInCrewIds = crews.filter((crew) => crew.checkedIn).map((crew) => crew.id);
  const missingCrewIds = crews.filter((crew) => !crew.checkedIn && !crew.cover).map((crew) => crew.id);
  const covered = crews.filter((crew) => !crew.checkedIn && crew.cover);
  let crew: TodayCrewState;
  if (crews.length === 0) crew = "empty";
  else if (crews.length === 1) {
    const only = crews[0]!;
    crew = only.checkedIn ? "single-checked" : only.cover ? "single-covered" : "single-not-checked";
  } else if (checkedInCrewIds.length === crews.length) crew = "multi-all-checked";
  else if (checkedInCrewIds.length > 0) crew = "multi-partial";
  else if (covered.length === crews.length) crew = "multi-covered";
  else crew = "multi-not-checked";

  const cover = covered.some((item) => item.cover === "freeze") && covered.every((item) => item.cover === "freeze")
    ? "freeze"
    : covered.length
      ? "rest"
      : null;
  const resting = crew === "single-covered" || crew === "multi-covered";
  const plan: TodayPlanState = resting || !input.plan
    ? "none"
    : input.plan.status === "not_started"
      ? "not-started"
      : input.plan.status === "in_progress"
        ? "in-progress"
        : input.plan.status === "done"
          ? "done"
          : "checked-in";

  const mealInput = input.meal ?? null;
  const meal: TodayMealState = !mealInput || mealInput.total <= 0 ? "none" : mealInput.eaten >= mealInput.total ? "done" : "open";
  const mealSettled = meal !== "open" && !input.mealPending;
  let collapsed: boolean;
  if (crew === "empty") {
    // No crew means no check-in: done once the workout (if any) and the meals (if any) are done.
    const hasAny = !!input.plan || meal !== "none";
    collapsed = hasAny && (plan === "none" || plan === "done" || plan === "checked-in") && mealSettled;
  } else {
    const crewDone = crew === "single-checked" || crew === "multi-all-checked" || crew === "single-covered" || crew === "multi-covered";
    collapsed = crewDone && (plan === "none" || plan === "checked-in") && mealSettled && meal !== "none";
  }

  return { card: "ready", crew, cover, plan, checkedInCrewIds, missingCrewIds, meal, collapsed };
}
