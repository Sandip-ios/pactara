import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ saved: false }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: state.saved, isPending: false, isError: false }),
  useQueryClient: () => ({ setQueryData: vi.fn(), invalidateQueries: vi.fn() }),
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/lifts.functions", () => ({ getWorkoutDetail: vi.fn() }));
vi.mock("@/lib/workout-share.functions", () => ({ saveCrewWorkout: vi.fn() }));
vi.mock("@/lib/post-attachment.functions", () => ({ getPostAttachmentSaved: vi.fn(), togglePostAttachment: vi.fn() }));
vi.mock("@/lib/checkin-workout.functions", () => ({ getCheckInWorkout: vi.fn(), toggleCheckInWorkout: vi.fn() }));
vi.mock("@/components/redesign/NewSheet", () => ({ NewSheet: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/workout/WorkoutBits", () => ({ ExerciseThumb: () => null }));
vi.mock("@/components/workout/savedToast", () => ({ showSavedToast: vi.fn(), showTopError: vi.fn() }));
vi.mock("@/components/redesign/new-toast", () => ({ newToast: vi.fn() }));
vi.mock("@/components/redesign/MealViews", () => ({ AttachmentMealCard: () => null }));

import { PostWorkoutCard } from "@/components/redesign/post/PostSections";

describe("workout sheet actions", () => {
  it.each([false, true])("renders save, View plan, Close in order (saved: %s)", (saved) => {
    state.saved = saved;
    const html = renderToStaticMarkup(<PostWorkoutCard
      postId="camera-roll-check-in"
      isMine={false}
      author={null}
      workout={{ source: "session", title: "Leg day", minutes: 20, sets: 1, prCount: 0, moves: [] }}
      checkIn={{
        card: { kind: "plan", title: "Leg day", label: "PLAN", line: "1 set", pr: false },
        planSlug: "build-muscle",
        detail: { title: "Leg day", exercises: [], summary: null, isMine: false, dayLabel: null, savedWorkoutId: null },
      }}
    />);
    const buttons = [...html.matchAll(/<button\b[^>]*>(.*?)<\/button>/gs)].map((match) => (match[1] ?? "").replace(/<[^>]*>/g, "").trim());
    expect(buttons.slice(-3)).toEqual([saved ? "Saved · Open in Workouts" : "Save to my workouts", "View plan", "Close"]);
    // The feed card retains its compact action while the sheet uses its own label.
    expect(buttons).toContain(saved ? "Added" : "Add to my workouts");
  });
});