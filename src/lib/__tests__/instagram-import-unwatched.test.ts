import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { base64Between, base64Encoder, base64OfChunks } from "../base64-stream";
import { importErrorView } from "../import-reveal";
import {
  IMPORT_RESULT_VERSION, VIDEO_RETRY_MS, groundTextRead, isTrustedImportResult, isUnwatched, matchExercise, needsHelpCopy, shapeImportResult, spokenText, storedResultPlan,
  type ImportResult, type LibraryExercise,
} from "../instagram-import";

/**
 * A reel whose video cannot be watched: the video goes out as base64 chunk by
 * chunk, a read without it keeps only what the reel's own words name, and
 * such a result is tried again later instead of being final.
 */

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256);
const plain = (b: Uint8Array) => Buffer.from(b).toString("base64");
const split = (b: Uint8Array, sizes: number[]) => {
  const out: Uint8Array[] = [];
  let at = 0;
  for (let i = 0; at < b.length; i++) {
    const size = sizes[i % sizes.length] ?? 1;
    out.push(b.subarray(at, at + size));
    at += size;
  }
  return out;
};

describe("base64 by chunks", () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 2999, 3000, 3001, 3002, 3003, 65535, 65536, 65537])("equals the plain encoding for %i bytes, however the chunks are cut", (n) => {
    const data = bytes(n);
    for (const sizes of [[1], [2], [3], [4], [1, 2], [2, 1, 5], [7, 1, 1, 3], [1000], [1024, 1], [n || 1]]) {
      expect(base64OfChunks(split(data, sizes))).toBe(plain(data));
    }
  });

  it("keeps the remainder of 3 bytes between chunks and lets empty chunks pass", () => {
    const encoder = base64Encoder();
    const text = new TextDecoder();
    expect(text.decode(encoder.push(Uint8Array.of(77)))).toBe("");
    expect(text.decode(encoder.push(new Uint8Array(0)))).toBe("");
    expect(text.decode(encoder.push(Uint8Array.of(97)))).toBe("");
    expect(text.decode(encoder.push(Uint8Array.of(110, 33)))).toBe("TWFu");
    expect(text.decode(encoder.end())).toBe("IQ==");
  });

  it("streams the text before, the base64 and the text after as one body", async () => {
    const data = bytes(10_001);
    const source = new ReadableStream<Uint8Array>({ start(c) { for (const chunk of split(data, [4096, 1, 2])) c.enqueue(chunk); c.close(); } });
    const body = await new Response(base64Between('{"url":"data:video/mp4;base64,', async () => source, '"}')).text();
    expect(body).toBe(`{"url":"data:video/mp4;base64,${plain(data)}"}`);
    expect(JSON.parse(body).url.length).toBe(22 + Math.ceil(10_001 / 3) * 4);
  });
});

const ex = (name: string, evidence: string, source = "caption") => ({ name, day: 1, sets: 3, reps: "10-12", equipment: "", notes: "", evidence, source });
const food = (name: string, evidence: string, source = "caption") => ({ name, lookup: name.toLowerCase(), amount: 1, unit: "serving", grams: null, section: "", evidence, source });
const names = (raw: Record<string, unknown>) => shapeImportResult(raw).exercises.map((e) => e.name);

describe("a read without the video never guesses", () => {
  // The recorded case: only hashtags in the caption, background music as the transcript, four invented exercises.
  const caption = "Shoulders 😤🔥\n\nBack to work!! 💪🏿\n\nBusy professionals, ready to change your physique & more, DM me the word “READY” \n\nFollow for More ✅\n\n#shoulders #shoulderworkout #explorepage #workout #fitness";
  const invented = {
    kind: "workout", title: "Complete shoulder workout", complete: true, muscles: ["Shoulders"],
    exercises: [ex("Dumbbell Shoulder Press", "#shoulderworkout"), ex("Lateral Raise", "Shoulders"), ex("Front Raise", "Back to work"), ex("Rear Delt Fly", "")],
  };

  it("gives nothing for a caption of hashtags and a topic", () => {
    const checked = groundTextRead(invented, { caption, transcript: "♪ work work work work work ♪" });
    expect(checked).toMatchObject({ kept: 0, dropped: 4 });
    const result = shapeImportResult(checked.raw);
    expect(result).toMatchObject({ kind: "unclear", complete: false, exercises: [], foods: [] });
    expect(isUnwatched({ ...result, read: "text" })).toBe(true);
  });

  it("does not take a muscle name, a topic or a hashtag for an exercise even when it is quoted correctly", () => {
    const raw = { kind: "workout", complete: true, exercises: [ex("Shoulders", "Shoulders"), ex("Shoulder Workout", "#shoulderworkout"), ex("Back", "Back to work")] };
    expect(groundTextRead(raw, { caption, transcript: "" }).kept).toBe(0);
  });

  it("keeps everything a real caption list names, and calls it complete", () => {
    const list = "Shoulder day 🔥\n1. DB shoulder press 4x10\n2. Lateral raises 3x15\n3. Rear delt flyes 3x12\n#shoulders";
    const raw = { kind: "workout", title: "Shoulder day", complete: true, exercises: [ex("Dumbbell Shoulder Press", "DB shoulder press 4x10"), ex("Lateral Raise", "Lateral raises 3x15"), ex("Rear Delt Fly", "Rear delt flyes")] };
    const checked = groundTextRead(raw, { caption: list, transcript: "" });
    expect(checked).toMatchObject({ kept: 3, dropped: 0 });
    expect(names(checked.raw)).toEqual(["Dumbbell Shoulder Press", "Lateral Raise", "Rear Delt Fly"]);
    expect(shapeImportResult(checked.raw).complete).toBe(true);
  });

  it("keeps the evidence out of the result", () => {
    const checked = groundTextRead({ kind: "workout", complete: true, exercises: [ex("Squat", "squats 5x5")] }, { caption: "Today: squats 5x5", transcript: "" });
    expect(JSON.stringify(checked.raw)).not.toMatch(/evidence|"source"/);
    expect(JSON.stringify(shapeImportResult(checked.raw))).not.toMatch(/evidence|squats 5x5/);
  });

  it("drops an item whose evidence is not in the caption or transcript, and is then not complete", () => {
    const raw = { kind: "workout", complete: true, exercises: [ex("Squat", "squats 5x5"), ex("Leg Press", "leg press 4x12"), ex("Lunge", "walking lunges", "transcript")] };
    const checked = groundTextRead(raw, { caption: "Today: squats 5x5", transcript: "finish with walking lunges" });
    expect(names(checked.raw)).toEqual(["Squat", "Lunge"]);
    expect(checked.dropped).toBe(1);
    expect(shapeImportResult(checked.raw).complete).toBe(false);
  });

  it("is not complete unless the model says the caption or transcript gives the full list", () => {
    const raw = { kind: "workout", complete: false, exercises: [ex("Squat", "squats 5x5")] };
    expect(shapeImportResult(groundTextRead(raw, { caption: "Today: squats 5x5 and more in the video", transcript: "" }).raw).complete).toBe(false);
  });

  it("gives nothing for song lyrics", () => {
    const raw = { kind: "workout", complete: true, exercises: [ex("Push Up", "push it", "transcript"), ex("Shoulder Press", "press play", "transcript"), ex("Lateral Raise", "raise my hands", "transcript"), ex("Squat", "squat", "transcript")] };
    // Marked as music, a line is no speech at all, even when it holds an exercise word.
    expect(groundTextRead(raw, { caption: "", transcript: "♪ Push it, squat low, press play and raise my hands ♪\n[Music]" }).kept).toBe(0);
    // Unmarked, a lyric still has to name the whole movement.
    expect(names(groundTextRead({ ...raw, exercises: raw.exercises.slice(0, 3) }, { caption: "", transcript: "Push it real good, press play and raise my hands" }).raw)).toEqual([]);
    expect(spokenText("♪ la la ♪\nThree sets of squats\n(upbeat music)")).not.toMatch(/la la|music/);
  });

  it("allows cover evidence only when the quoted words name the item, and never as a complete list", () => {
    const raw = { kind: "workout", complete: true, exercises: [ex("Hip Thrust", "HIP THRUSTS 4x12", "cover"), ex("Leg Curl", "", "cover"), ex("Squat", "a woman training legs", "cover")] };
    const checked = groundTextRead(raw, { caption: "#legday", transcript: "" });
    expect(names(checked.raw)).toEqual(["Hip Thrust"]);
    expect(shapeImportResult(checked.raw).complete).toBe(false);
  });

  it("checks foods the same way, also inside meal ideas", () => {
    const meal = { kind: "meal", complete: true, foods: [food("Chicken breast", "200g chicken breast"), food("White rice", "#mealprep"), food("Avocado", "healthy fats")], mealIdeas: [] };
    const checked = groundTextRead(meal, { caption: "Lunch: 200g chicken breast, healthy fats #mealprep", transcript: "" });
    expect(shapeImportResult(checked.raw).foods.map((f) => f.name)).toEqual(["Chicken breast"]);
    const ideas = { kind: "meal", complete: true, foods: [], mealIdeas: [{ title: "Tacos", emoji: "🌮", foods: [{ ...food("Salmon", "salmon tacos"), estimated: true }] }, { title: "Bowl", emoji: "🥗", foods: [{ ...food("Quinoa", "healthy bowl"), estimated: true }] }] };
    const left = groundTextRead(ideas, { caption: "Dinner ideas: salmon tacos or a healthy bowl", transcript: "" }).raw["mealIdeas"] as { title: string }[];
    expect(left.map((i) => i.title)).toEqual(["Tacos"]);
  });
});

describe("a result read without the video is not final", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");
  const base: ImportResult = { ...shapeImportResult({ kind: "workout", exercises: [{ name: "Squat" }] }), version: IMPORT_RESULT_VERSION };
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it("serves a result read from the video, always", () => {
    expect(storedResultPlan({ ...base, read: "video" }, now)).toBe("serve");
    expect(storedResultPlan({ ...base, read: "video" }, now, true)).toBe("serve");
    expect(storedResultPlan(base, now)).toBe("serve");
  });

  it("tries the video again for a text result, at most once an hour per reel", () => {
    // Saved before this rule existed: no try time, so the next import tries the video.
    expect(storedResultPlan({ ...base, read: "text" }, now)).toBe("retry_video");
    expect(storedResultPlan({ ...base, read: "text", grounded: true, videoTriedAt: ago(10 * 60_000) }, now)).toBe("serve");
    expect(storedResultPlan({ ...base, read: "text", grounded: true, videoTriedAt: ago(VIDEO_RETRY_MS - 1) }, now)).toBe("serve");
    expect(storedResultPlan({ ...base, read: "text", grounded: true, videoTriedAt: ago(VIDEO_RETRY_MS) }, now)).toBe("retry_video");
  });

  it("never serves an unchecked text result while it waits for its next try", () => {
    expect(storedResultPlan({ ...base, read: "text", videoTriedAt: ago(60_000) }, now)).toBe("reread_text");
    expect(isTrustedImportResult({ ...base, read: "text" })).toBe(false);
    expect(isTrustedImportResult({ ...base, read: "text", grounded: true })).toBe(true);
    expect(isTrustedImportResult({ ...base, read: "video" })).toBe(true);
  });

  it("tries at once when the member asks, and reads an old version in full", () => {
    expect(storedResultPlan({ ...base, read: "text", grounded: true, videoTriedAt: ago(1000) }, now, true)).toBe("retry_video");
    expect(storedResultPlan({ ...base, version: IMPORT_RESULT_VERSION - 1, read: "text" }, now)).toBe("read");
    expect(storedResultPlan(null, now)).toBe("read");
  });
});

describe("the screenshots sheet for a reel that could not be watched", () => {
  const unwatched: ImportResult = { ...shapeImportResult({ kind: "unclear" }), version: IMPORT_RESULT_VERSION, read: "text", grounded: true };

  it("uses the same sheet with its own wording, nothing found and Try again", () => {
    expect(needsHelpCopy(unwatched)).toEqual({
      title: "We couldn't watch this reel",
      subtitle: "Add a few screenshots of the exercises or food and we'll take it from there.",
      slots: "Add screenshots",
      found: [],
      retry: true,
    });
  });

  it("keeps Almost there for a partial result, and today's screen for a reel that was watched", () => {
    const partial: ImportResult = { ...shapeImportResult({ kind: "workout", complete: false, exercises: [{ name: "Squat" }] }), read: "text", grounded: true };
    expect(needsHelpCopy(partial)).toMatchObject({ title: "Almost there", retry: false, found: ["Squat · 3 sets"] });
    expect(isUnwatched({ kind: "unclear", read: "video" })).toBe(false);
    expect(isUnwatched({ kind: "unclear" })).toBe(false);
    expect(importErrorView("unclear", true).title).toBe("No workout or meal found");
    expect(importErrorView("unwatched", false)).toMatchObject({ title: "We couldn't watch this reel", main: { action: "close" } });
  });
});

describe("shoulder exercises that look alike reach the right library exercise", () => {
  const library = JSON.parse(readFileSync(new URL("./fixtures/exercise-library.json", import.meta.url), "utf8")) as LibraryExercise[];
  const match = (name: string, equipment: string) => matchExercise(name, library, { equipment, muscles: ["Shoulders"] })?.name ?? null;

  it.each([
    ["Seated Dumbbell Front Raise", "dumbbell", "Dumbbell Front Raise"],
    ["Seated Dumbbell Lateral Raise", "dumbbell", "Seated Dumbbell Lateral Raise"],
    ["Kneeling EZ-Bar Upright Row", "barbell", "EZ-Bar Upright Row"],
    ["Seated Alternating Dumbbell Shoulder Press", "dumbbell", "Seated Dumbbell Shoulder Press"],
    ["Incline Alternating Dumbbell Shoulder Press", "dumbbell", "Seated Dumbbell Shoulder Press"],
    ["Standing Cable Rear Delt Fly", "cable", "Cable Reverse Fly"],
    ["Cable Y Raise", "cable", "Cable Y Raise"],
    ["Incline Dumbbell Y Raise", "dumbbell", "Incline Dumbbell Y Raise"],
  ])("%s", (name, equipment, expected) => {
    expect(match(name, equipment)).toBe(expected);
  });

  it("keeps the reel's own name when the library has no such movement with that equipment", () => {
    // Out to the sides and all the way overhead, with dumbbells: not a lateral raise, and not the cable or incline Y raise.
    expect(match("Seated Dumbbell Full-Range Lateral Raise", "dumbbell")).toBeNull();
    expect(match("Full-Range Lateral Raise", "dumbbell")).toBeNull();
    // A cable fly is not a machine fly.
    expect(match("Cable Rear Delt Fly", "cable")).not.toBe("Machine Reverse Fly");
    expect(match("Machine Rear Delt Fly", "machine")).toBe("Machine Reverse Fly");
  });
});
