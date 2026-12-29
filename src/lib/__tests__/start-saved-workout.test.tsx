import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rows: vi.fn(), claim: vi.fn(), error: vi.fn(), navigate: vi.fn(), savedDevice: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: () => ({ select: () => ({ order: () => ({ range: mocks.rows }) }) }),
  auth: { getSession: async () => ({ data: { session: { user: { id: "me" } } } }) },
} }));
vi.mock("@/lib/exercise-library-device", () => ({ saveDeviceLibrary: mocks.savedDevice }));
vi.mock("@/lib/lifts.functions", () => ({ getLiftHistory: async () => ({ unit: "lb", byExercise: {} }), getMyWorkouts: vi.fn(), startLoggedSession: async () => ({ sessionId: null }) }));
vi.mock("@/lib/new-workout.functions", () => ({ claimWorkoutExercises: mocks.claim }));
vi.mock("@/components/workout/savedToast", () => ({ showTopError: mocks.error }));
vi.mock("@/hooks/use-app-version", () => ({ useAppVersion: () => "new" }));

import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { finishPayload, getActiveWorkout, liveFromItem, setActiveWorkout } from "@/lib/active-workout";
import { EXERCISE_LIBRARY_KEY, refreshExerciseLibrary, type LibraryExercise } from "@/lib/exercise-library";
import type { ExerciseHistory } from "@/lib/lifts.functions";

const names = ["Pogo Jumps", "Torso Twists", "Squat", "Butt Kicks", "Toe Touch to High Knee", "Squat Reach"];
const lib = (i: number): LibraryExercise => ({ id: `e${i}`, name: names[i] ?? "", primary: [], detail: [], secondary: [], equipment: "bodyweight", category: "strength", logType: i === 2 ? "reps" : "timed", imageStart: null, imagePeak: null, imageBg: null, custom: i !== 2, difficulty: null, variationGroup: null, parts: [] });
const row = (i: number) => ({ id: `e${i}`, name: names[i], primary_muscles: [], equipment: "bodyweight", category: "strength", log_type: i === 2 ? "reps" : "timed", owner_id: i === 2 ? null : "me" });
const six = [0, 1, 2, 3, 4, 5];
const workout = { id: "w1", name: "Six rounds", exercises: six.map((i) => ({ exerciseId: `e${i}`, sets: 1, reps: "20 sec", seconds: 20, restSeconds: 10 })) };

let qc: QueryClient;
function hook() {
  let api: ReturnType<typeof useStartWorkout> | undefined;
  const Probe = () => { api = useStartWorkout(); return null; };
  renderToStaticMarkup(<QueryClientProvider client={qc}><Probe /></QueryClientProvider>);
  return api!;
}
beforeEach(() => {
  vi.clearAllMocks();
  setActiveWorkout(null);
  vi.stubGlobal("window", { location: { pathname: "/workouts/w1" } });
  qc = new QueryClient();
  // The phone's copy from before the import: two of the six, and not due for a refresh.
  qc.setQueryData(EXERCISE_LIBRARY_KEY, [lib(1), lib(2)]);
  mocks.rows.mockResolvedValue({ data: six.map(row), error: null });
  mocks.claim.mockResolvedValue(null);
});

describe("starting a saved workout with an out-of-date library", () => {
  it("starts all six, in order, as timed sets with their seconds and rest", async () => {
    expect(await hook().startSaved(workout)).toBe(true);
    const w = getActiveWorkout();
    expect(w?.exercises.map((e) => e.name)).toEqual(names);
    expect(w?.exercises.every((e) => e.logType === "timed" && e.restSeconds === 10 && e.sets.length === 1 && e.sets[0]?.seconds === 20 && e.sets[0]?.reps === null)).toBe(true);
    expect(mocks.rows).toHaveBeenCalledTimes(1);
    expect(mocks.savedDevice).toHaveBeenCalled();
  });
  it("offline: shows an error and starts nothing", async () => {
    mocks.rows.mockResolvedValue({ data: null, error: { message: "Failed to fetch" } });
    expect(await hook().startSaved(workout)).toBe(false);
    expect(getActiveWorkout()).toBeNull();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith(expect.stringMatching(/connection/), "new");
  });
  it("never starts short when an exercise is really gone", async () => {
    mocks.rows.mockResolvedValue({ data: [0, 1, 2].map(row), error: null });
    expect(await hook().startSaved(workout)).toBe(false);
    expect(getActiveWorkout()).toBeNull();
    expect(mocks.error).toHaveBeenCalled();
  });
  it("someone else's workout starts with the member's own copies", async () => {
    mocks.claim.mockResolvedValue(workout.exercises);
    const theirs = { ...workout, id: null, exercises: workout.exercises.map((e) => ({ ...e, exerciseId: `author-${e.exerciseId}` })) };
    expect(await hook().startSaved(theirs, "Maya", { shareCode: "Ab3dEf7h" })).toBe(true);
    expect(mocks.claim).toHaveBeenCalledWith({ data: { id: "Ab3dEf7h" } });
    expect(getActiveWorkout()?.exercises).toHaveLength(6);
  });
  it("does not fetch when the library has everything", async () => {
    qc.setQueryData(EXERCISE_LIBRARY_KEY, six.map(lib));
    expect(await hook().startSaved(workout)).toBe(true);
    expect(mocks.rows).not.toHaveBeenCalled();
  });
});

it("refreshing after a save works with no screen using the library, and ignores a fetch that began before it", async () => {
  let answerOld: (v: unknown) => void = () => undefined;
  mocks.rows.mockReturnValueOnce(new Promise((done) => { answerOld = done; }));
  void refreshExerciseLibrary(qc).catch(() => undefined);
  await new Promise((r) => setTimeout(r, 0));
  const fresh = await refreshExerciseLibrary(qc);
  answerOld({ data: [row(1)], error: null });
  await new Promise((r) => setTimeout(r, 0));
  expect(fresh).toHaveLength(6);
  expect(qc.getQueryData<LibraryExercise[]>(EXERCISE_LIBRARY_KEY)?.map((e) => e.name)).toEqual(names);
});

describe("a time dose on an exercise logged in reps", () => {
  const reps = { date: "2026-12-01", sets: [{ weight: null, reps: 15, seconds: null, unit: "lb" as const }] };
  const timed = { date: "2026-12-20", sets: [{ weight: null, reps: null, seconds: 45, unit: "lb" as const }] };
  const hist: ExerciseHistory = { last: reps, lastReps: reps, lastTimed: timed, best: { weight: 0, reps: 15, seconds: null, unit: "lb" }, sessions: 2, lastDoneAt: "2026-12-20T00:00:00Z" };
  it("starts with the written time, saves seconds without reps, and leaves the reps history alone", () => {
    const live = liveFromItem(lib(2), hist, { exerciseId: "e2", sets: 1, reps: "20 sec", seconds: 20 }, "lb");
    expect(live).toMatchObject({ logType: "timed", last: timed });
    expect(live.sets[0]).toMatchObject({ seconds: 20, reps: null });
    const done = { ...live, sets: live.sets.map((s) => ({ ...s, done: true })) };
    expect(finishPayload({ unit: "lb", exercises: [done] } as never)[0]?.sets[0]).toMatchObject({ reps: null, seconds: 20 });
    expect(liveFromItem(lib(2), hist, { exerciseId: "e2", sets: 1 }, "lb")).toMatchObject({ logType: "reps", last: reps, sets: [{ reps: 15 }] });
  });
  it.each([["10-12", 10], ["10 each", 10], ["to failure", 15]])("%s starts as reps, as before", (dose, n) => {
    const live = liveFromItem(lib(2), hist, { exerciseId: "e2", sets: 2, reps: dose }, "lb");
    expect(live.logType).toBe("reps");
    expect(live.sets.map((s) => [s.reps, s.seconds])).toEqual([[n, null], [n, null]]);
  });
});
