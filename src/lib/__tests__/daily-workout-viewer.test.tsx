import React, { type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { DailyStoryCard } from "@/lib/daily-workout";

vi.mock("@radix-ui/react-dialog", () => ({
  Root: ({ children }: ComponentProps<"div">) => <>{children}</>,
  Portal: ({ children }: ComponentProps<"div">) => <>{children}</>,
  Content: ({ children }: ComponentProps<"div">) => <div>{children}</div>,
  Title: ({ children, ...props }: ComponentProps<"h1">) => <h1 {...props}>{children}</h1>,
  Close: ({ children, ...props }: ComponentProps<"button">) => <button {...props}>{children}</button>,
}));
vi.mock("@/lib/exercise-library", () => ({ useExerciseMap: () => ({ map: new Map() }) }));
vi.mock("@/components/redesign/match/MatchDeck", () => ({ useMatchActions: () => ({ busy: false, start: vi.fn(), save: vi.fn() }) }));
vi.mock("@/components/redesign/post/PostAttachmentSave", () => ({ PostAttachmentSave: () => null }));
vi.mock("@/components/redesign/RedesignCheckInSheets", () => ({ RedesignWorkoutSheet: () => null }));
vi.mock("@/components/redesign/MealViews", () => ({ AttachmentMealCard: () => null }));
vi.mock("@/components/workout/WorkoutBits", () => ({ ExerciseThumb: () => null }));

import { DailyWorkoutViewer } from "@/components/redesign/home/DailyWorkoutViewer";

const cardInputs: Array<Pick<DailyStoryCard, "key" | "focus" | "isToday"> & { title: string }> = [
  { key: "glutes,core", focus: ["glutes", "core"], isToday: true, title: "Glutes + Core" },
  { key: "pull", focus: ["pull"], isToday: false, title: "Pull" },
];
const cards: DailyStoryCard[] = cardInputs.map(({ title, ...card }) => ({ ...card, daily: {
  title, focus: card.focus, equipment: "No equipment",
  workout: { name: `${title} Day`, signature: card.key, focus: card.focus, minutes: 30, coverage: "main", warmup: [], totalSets: 12, lastDone: null,
    moves: Array.from({ length: 4 }, (_, i) => ({ exerciseId: `move-${i}`, name: `Exercise ${i + 1}`, parts: [], dose: { sets: 3, reps: "10", restSeconds: 60 } })),
  },
} }));

function render(openKey: string) {
  return renderToStaticMarkup(<DailyWorkoutViewer cards={cards} openKey={openKey} userId="viewer" today="2026-12-16" onOpenKey={vi.fn()} onClose={vi.fn()} onPickToday={vi.fn()} />);
}

describe("daily workout viewer tabs", () => {
  it("renders ordered named tabs with the current workout selected, without story bars or edge buttons", () => {
    const html = render("pull");
    expect(html).toContain("Workouts for today");
    expect(html).toContain('aria-label="Close"');
    expect(html).toContain('role="tablist"');
    expect(html).toMatch(/id="daily-tab-glutes,core"[^>]*aria-selected="false"/);
    expect(html).toMatch(/id="daily-tab-pull"[^>]*aria-selected="true"/);
    expect(html.indexOf('id="daily-tab-glutes,core"')).toBeLessThan(html.indexOf('id="daily-tab-pull"'));
    expect(html).not.toContain("Picked for you");
    expect(html).not.toContain("h-[3px]");
    expect(html).not.toContain("Previous workout");
    expect(html).not.toContain("Next workout");
  });

  it.each([["pull", "Pull"], ["glutes,core", "Glutes + Core"]])("names the start action for %s and keeps one title and lists every exercise", (key, title) => {
    const html = render(key);
    expect(html).toContain(`Start ${title} workout`);
    expect(html).toContain('aria-label="Save to My workouts"');
    expect(html.split(`${title} Day`).length - 1).toBe(1);
    expect(html).not.toContain("new-post-section-heading");
    // Every move is listed; with no warm-up there are no section labels.
    expect(html).toContain("Exercise 4");
    expect(html).not.toContain("See all");
    expect(html).not.toContain("Warm-up");
    expect(html).not.toContain("Big moves first");
  });
});
describe("daily workout viewer warm-up", () => {
  it("lists the warm-up apart from the numbered exercises and counts only the exercises", () => {
    const withWarm: DailyStoryCard[] = cards.map((c) => ({ ...c, daily: { ...c.daily, workout: { ...c.daily.workout, warmup: [
      { exerciseId: "warm-1", name: "Cat-Cow", parts: [], dose: { sets: 1, reps: "10", restSeconds: 15 } },
      { exerciseId: "warm-2", name: "Dead Hang", parts: [], dose: { sets: 1, reps: "", restSeconds: 15, seconds: 30 } },
    ] } } }));
    const html = renderToStaticMarkup(<DailyWorkoutViewer cards={withWarm} openKey="pull" userId="viewer" today="2026-12-16" onOpenKey={vi.fn()} onClose={vi.fn()} onPickToday={vi.fn()} />);
    expect(html).toContain("Warm-up · 5 min");
    expect(html).toContain("The workout · Big moves first");
    expect(html).toContain("12 sets");
    expect(html).toContain("4 exercises · 12 sets · 30 min");
    expect(html.indexOf("Cat-Cow")).toBeLessThan(html.indexOf("Exercise 1"));
    expect(html).toContain("1 × 30 sec");
    expect(html).toContain("3 × 10");
  });
});
