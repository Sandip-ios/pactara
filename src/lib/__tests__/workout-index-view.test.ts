import { describe, expect, it } from "vitest";
import { savedWorkoutsView, sortWorkoutsByRecency } from "@/lib/workout-index-view";

type Fixture = {
  id: string;
  lastDoneAt: string | null;
  lastStartedAt?: string | null;
};

const ids = <T extends { id: string }>(items: readonly T[]) => items.map((item) => item.id);

describe("Start a workout saved list", () => {
  it("orders by the latest done or started date, then keeps never-used workouts in their current order", () => {
    const workouts: Fixture[] = [
      { id: "unused-a", lastDoneAt: null },
      { id: "done-older", lastDoneAt: "2026-12-01T10:00:00Z" },
      { id: "started-latest", lastDoneAt: null, lastStartedAt: "2026-12-18T10:00:00Z" },
      { id: "done-newer", lastDoneAt: "2026-12-10T10:00:00Z", lastStartedAt: "2026-12-11T10:00:00Z" },
      { id: "unused-b", lastDoneAt: null },
    ];

    expect(ids(sortWorkoutsByRecency(workouts))).toEqual(["started-latest", "done-newer", "done-older", "unused-a", "unused-b"]);
    expect(ids(workouts)).toEqual(["unused-a", "done-older", "started-latest", "done-newer", "unused-b"]);
  });

  it("keeps the incoming order when used workouts have the same timestamp", () => {
    const usedAt = "2026-12-18T10:00:00Z";
    const workouts: Fixture[] = [
      { id: "first", lastDoneAt: usedAt },
      { id: "second", lastDoneAt: null, lastStartedAt: usedAt },
    ];

    expect(ids(sortWorkoutsByRecency(workouts))).toEqual(["first", "second"]);
  });

  it("shows only four of nine collapsed workouts and offers See all 9 workouts", () => {
    const workouts: Fixture[] = Array.from({ length: 9 }, (_, index) => ({
      id: `workout-${index + 1}`,
      lastDoneAt: `2026-12-${String(index + 1).padStart(2, "0")}T10:00:00Z`,
    }));

    const view = savedWorkoutsView(workouts, false);
    expect(ids(view.visible)).toEqual(["workout-9", "workout-8", "workout-7", "workout-6"]);
    expect(view.showToggle).toBe(true);
    expect(view.toggleLabel).toBe("See all 9 workouts");
  });

  it("expands in place and changes the button to Show less", () => {
    const workouts: Fixture[] = Array.from({ length: 5 }, (_, index) => ({ id: `workout-${index + 1}`, lastDoneAt: null }));

    const view = savedWorkoutsView(workouts, true);
    expect(view.visible).toHaveLength(5);
    expect(ids(view.visible)).toEqual(ids(workouts));
    expect(view.showToggle).toBe(true);
    expect(view.toggleLabel).toBe("Show less");
  });

  it.each([0, 3, 4])("hides the expansion button with %i workouts", (count) => {
    const workouts: Fixture[] = Array.from({ length: count }, (_, index) => ({ id: `workout-${index + 1}`, lastDoneAt: null }));

    const view = savedWorkoutsView(workouts, false);
    expect(view.visible).toHaveLength(count);
    expect(view.showToggle).toBe(false);
    expect(view.toggleLabel).toBeNull();
  });
});
