import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult, type ImportResult } from "../instagram-import";

/**
 * The two steps of an import (open, then read) against an in-memory
 * `instagram_imports` table: one Apify run and one count per reel, resuming a
 * reel that was opened but not read, a second fetch for an expired video
 * link, and no nutrition for a signed-in member under 18.
 */
const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), stream: vi.fn(), getClaims: vi.fn(), getRequest: vi.fn() }));
const admin = vi.hoisted(() => ({ from: mocks.from, rpc: mocks.rpc, auth: { getClaims: mocks.getClaims }, storage: { getBucket: async () => ({ data: {} }), from: () => ({ upload: async () => ({ error: null }) }) } }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));
// Two dynamic imports of a mocked module that start in the same tick are not both given the mock by the
// test runner: the second gets the real module. The real module builds its client with createClient, so
// that is replaced too and every request, however they overlap, talks to the same in-memory table.
vi.mock("@supabase/supabase-js", () => ({ createClient: () => admin }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: mocks.getRequest }));
// Stands in for the request that carries the video: the download is drawn in full, then the model answers.
vi.mock("../gateway-video-body.server", () => ({
  withStreamedVideo: async (mime: string, open: () => Promise<ReadableStream<Uint8Array>>, call: (url: string) => Promise<unknown>) => {
    const reader = (await open()).getReader();
    while (!(await reader.read()).done) { /* drawn */ }
    return call(`data:${mime};base64,`);
  },
}));
vi.mock("@lovable.dev/ai-gateway", () => ({ streamChatCompletion: mocks.stream, GatewayError: class extends Error {} }));

import { GatewayError } from "@lovable.dev/ai-gateway";

import { MAX_INLINE_VIDEO, fillFromScreenshots, importReel, importReelForCaller, loadImport, openReel, previewReel } from "../instagram-import.server";
import { VIDEO_RETRY_MS } from "../instagram-import";

const shortcode = "DhFX9Bkxht7";
const url = `https://www.instagram.com/reel/${shortcode}/`;
const caller = { userId: "member", ipHash: null };
// Read without the video, the squat stays only because the transcript names it.
const workout = { kind: "workout", title: "Leg day", complete: true, exercises: [{ name: "Barbell Squat", day: 1, sets: 3, reps: "10", evidence: "squat", source: "transcript" }] };
const meal = { kind: "meal", title: "Chicken bowl", complete: true, foods: [{ name: "Chicken breast", amount: 200, unit: "g", grams: 200 }], mealIdeas: [] };

type Row = Record<string, unknown> & { shortcode: string };
let rows: Row[];
/** What was asked of the imports table, in order. */
let steps: string[];
/** When set, that many requests get their first look at the table in the same instant, whatever order they were started in. */
let readTogether: number;
let readers: (() => void)[];
let birthdays: Record<string, string | null>;
let model: unknown;
let apifyRuns: number;
let apifyItem: Record<string, unknown>;
let failTranscript: boolean;
let tooBig: boolean;
let videoStatus: (videoUrl: string) => number;
let fillsSaved: Record<string, unknown>[];

const transcriptCalls = () => vi.mocked(fetch).mock.calls.filter((c) => String(c[0]).includes("api.apify.com") && JSON.parse(String(c[1]?.body)).includeTranscript === true);
const modelText = () => JSON.stringify(mocks.stream.mock.calls.at(-1)?.[0]?.messages);
const claims = () => mocks.rpc.mock.calls.filter((c) => c[0] === "claim_instagram_import").length;
const stored = () => rows.find((r) => r.shortcode === shortcode);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APIFY_API_TOKEN", "test-token");
  vi.stubEnv("SUPABASE_URL", "https://backend.example.com");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-key");
  rows = [];
  steps = [];
  readTogether = 0;
  readers = [];
  birthdays = {};
  model = workout;
  apifyRuns = 0;
  apifyItem = { caption: "Leg day", ownerUsername: "coach", displayUrl: "https://cdn.example.com/cover.jpg", videoUrl: "https://cdn.example.com/video.mp4" };
  failTranscript = false;
  tooBig = false;
  videoStatus = () => 200;
  fillsSaved = [];
  mocks.rpc.mockResolvedValue({ data: true, error: null });
  mocks.getRequest.mockReturnValue(undefined);
  mocks.stream.mockImplementation(async function* () {
    yield { choices: [{ delta: { content: JSON.stringify(model) } }] };
  });
  mocks.from.mockImplementation((table: string) => {
    let action: "select" | "insert" | "update" | "delete" = "select";
    let values: Record<string, unknown> = {};
    const filters: [string, unknown][] = [];
    const matches = (r: Row) => filters.every(([key, value]) => (key === "scrape->>transcriptFetched" ? String((r["scrape"] as { transcriptFetched?: boolean })?.transcriptFetched) : r[key] ?? null) === value);
    const run = () => {
      if (table === "instagram_imports") steps.push(action);
      if (table === "profiles") return { data: filters[0] && String(filters[0][1]) in birthdays ? { birthday: birthdays[String(filters[0][1])] } : null, error: null };
      if (table !== "instagram_imports") return { data: table === "instagram_import_fills" ? null : [], error: null };
      if (action === "insert") {
        if (rows.some((r) => r.shortcode === values["shortcode"])) return { data: null, error: { code: "23505", message: "duplicate key" } };
        rows.push({ shortcode: String(values["shortcode"]), creator_username: null, thumbnail_url: null, scrape: null, result: null, ...values });
        return { data: null, error: null };
      }
      const hit = rows.filter(matches);
      if (action === "update") hit.forEach((r) => Object.assign(r, values));
      if (action === "delete") rows = rows.filter((r) => !hit.includes(r));
      return { data: hit[0] ? { ...hit[0] } : null, error: null };
    };
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
      is: (key: string, value: unknown) => { filters.push([key, value]); return query; },
      order: () => query, range: () => query,
      insert: (value: Record<string, unknown>) => { action = "insert"; values = value; return query; },
      update: (value: Record<string, unknown>) => { action = "update"; values = value; return query; },
      delete: () => { action = "delete"; return query; },
      upsert: (value: Record<string, unknown>) => { if (table === "instagram_import_fills") fillsSaved.push(value); return query; },
      maybeSingle: async () => {
        if (readTogether && table === "instagram_imports" && action === "select") {
          await new Promise<void>((go) => {
            readers.push(go);
            if (readers.length < readTogether) return;
            readTogether = 0;
            readers.splice(0).forEach((reader) => reader());
          });
        }
        return run();
      },
      then: (resolve: (value: ReturnType<typeof run>) => unknown) => Promise.resolve(run()).then(resolve),
    };
    return query;
  });
  vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
    const target = String(input);
    if (target.includes("api.apify.com")) {
      apifyRuns++;
      // A scrape takes a while: long enough for a second request to arrive meanwhile.
      await new Promise((done) => setTimeout(done, 20));
      const transcript = JSON.parse(String(init?.body)).includeTranscript;
      if (transcript && failTranscript) return new Response("backup failed", { status: 500 });
      return new Response(JSON.stringify([{ ...apifyItem, ...(transcript ? { transcript: apifyItem["transcript"] ?? "Spoken squat instructions" } : {}) }]), { status: 200 });
    }
    if (target.endsWith(".jpg")) return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
    const status = videoStatus(target);
    return status === 200 ? new Response(new Uint8Array([1, 2]), { headers: { "content-type": "video/mp4", ...(tooBig ? { "content-length": String(MAX_INLINE_VIDEO + 1) } : {}) } }) : new Response("gone", { status });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("Instagram import in two steps", () => {
  it("fetches and counts a new reel once across opening and reading", async () => {
    const opened = await openReel(url, caller);
    expect(opened).toEqual({ shortcode, creator: "coach", thumbnailUrl: `${shortcode}.jpg` });
    // Opened, not read: the scrape and cover are stored with no result.
    expect(stored()).toMatchObject({ creator_username: "coach", thumbnail_url: `${shortcode}.jpg`, result: null });
    expect((stored()?.["scrape"] as { caption: string }).caption).toBe("Leg day");
    expect(mocks.stream).not.toHaveBeenCalled();

    const view = await importReel(url, caller);
    expect(view.result.title).toBe("Leg day");
    expect(view.thumbnailUrl).toBe(`${shortcode}.jpg`);
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
    expect(mocks.rpc).toHaveBeenCalledWith("claim_instagram_import", { _bucket: "member:member", _limit: 10 });
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect((stored()?.["result"] as ImportResult).version).toBe(IMPORT_RESULT_VERSION);
  });

  it("answers at once for a reel with a stored cover, and reads a cached result for free", async () => {
    await openReel(url, caller);
    await importReel(url, caller);
    await openReel(url, { userId: "someone-else", ipHash: null });
    await importReel(url, { userId: "someone-else", ipHash: null });
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
    expect(mocks.stream).toHaveBeenCalledTimes(1);
  });

  it("still works when the reading step is called on its own", async () => {
    const view = await importReel(url, caller);
    expect(view.result.exercises.map((e) => e.name)).toEqual(["Barbell Squat"]);
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
  });

  it("resumes a reel that was opened but not read, without fetching or counting again", async () => {
    await openReel(url, caller);
    // The member left; nothing reads the row as an import while it has no result.
    expect(await Promise.all([previewReel(url), previewReel(url)])).toEqual([null, null]);
    expect(await loadImport(shortcode, "member")).toBeNull();
    // Their hour is now full, and they paste the same link again.
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    expect(await openReel(url, caller)).toMatchObject({ thumbnailUrl: `${shortcode}.jpg` });
    expect((await importReel(url, caller)).result.title).toBe("Leg day");
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
  });

  it("does not scrape twice when two requests for the same reel arrive together", async () => {
    readTogether = 2;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    let settled = false;
    const both = Promise.all([openReel(url, caller), openReel(url, { userId: "other", ipHash: null })]).finally(() => { settled = true; });
    // Run the clock a second at a time (the one that lost waits and looks again), letting real work in between.
    for (let second = 0; second < 60 && !settled; second++) {
      await vi.advanceTimersByTimeAsync(1_000);
      await new Promise((next) => setImmediate(next));
    }
    const [first, second] = await both;
    expect(first).toEqual(second);
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
    expect(rows).toHaveLength(1);
    // Both asked before either had a row to see: the loser of the insert is the one that waited.
    // A real race: both read before either had a row to see, both tried to create it, one won.
    expect(steps.slice(0, 4)).toEqual(["select", "select", "insert", "insert"]);
  });

  it("lets a later request take over a reel whose fetch died long ago", async () => {
    rows = [{ shortcode, source_url: url, creator_username: null, thumbnail_url: null, scrape: null, result: null, updated_at: new Date(Date.now() - 10 * 60_000).toISOString() }];
    expect(await openReel(url, caller)).toMatchObject({ creator: "coach", thumbnailUrl: `${shortcode}.jpg` });
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
    expect(rows).toHaveLength(1);
  });

  it("waits for a fetch that looks under way, then takes over when it never finishes", async () => {
    vi.useFakeTimers();
    rows = [{ shortcode, source_url: url, creator_username: null, thumbnail_url: null, scrape: null, result: null, updated_at: new Date(Date.now() - 100_000).toISOString() }];
    let done = false;
    const opening = openReel(url, caller).then((r) => { done = true; return r; });
    await vi.advanceTimersByTimeAsync(15_000);
    // Still inside the two minutes the first request is given: nothing is fetched yet.
    expect(done).toBe(false);
    expect(apifyRuns).toBe(0);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await opening).toMatchObject({ creator: "coach" });
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(1);
  });

  it("gives the reel back when the hour is full, so nothing is fetched and the next try starts clean", async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(openReel(url, caller)).rejects.toMatchObject({ code: "limited" });
    expect(apifyRuns).toBe(0);
    expect(rows).toEqual([]);
  });

  it("gives the reel back when Instagram won't share it", async () => {
    apifyItem = { error: "restricted" };
    await expect(openReel(url, caller)).rejects.toMatchObject({ code: "not_found" });
    expect(rows).toEqual([]);
  });

  it("asks Apify without a transcript and with 4096 MB of memory", async () => {
    await openReel(url, caller);
    const call = vi.mocked(fetch).mock.calls.find((c) => String(c[0]).includes("api.apify.com"));
    if (!call) throw new Error("no Apify request was made");
    const [target, init] = call;
    expect(String(target)).toContain("memory=4096");
    expect(JSON.parse(String(init?.body))).toEqual({ username: [url], resultsLimit: 1, includeTranscript: false });
  });

  it("never fetches or counts without the Apify key", async () => {
    vi.stubEnv("APIFY_API_TOKEN", "");
    await expect(openReel(url, caller)).rejects.toMatchObject({ code: "not_configured" });
    expect(claims()).toBe(0);
    expect(rows).toEqual([]);
  });

  it("fetches the reel once more, uncounted, when the stored video link has expired", async () => {
    apifyItem = { ...apifyItem, videoUrl: "https://cdn.example.com/old.mp4" };
    await openReel(url, caller);
    // Later the member comes back: the stored link is refused, a fresh one works.
    apifyItem = { ...apifyItem, videoUrl: "https://cdn.example.com/new.mp4" };
    videoStatus = (target) => (target.includes("old.mp4") ? 403 : 200);
    const view = await importReel(url, caller);
    expect(view.result.read).toBe("video");
    expect(apifyRuns).toBe(2);
    expect(claims()).toBe(1);
    expect((stored()?.["scrape"] as { videoUrl: string }).videoUrl).toBe("https://cdn.example.com/new.mp4");
    expect(stored()?.["thumbnail_url"]).toBe(`${shortcode}.jpg`);
  });

  it("reads from the caption when the video is gone for good, after one more try", async () => {
    apifyItem = { ...apifyItem, videoUrl: "https://cdn.example.com/old.mp4" };
    await openReel(url, caller);
    videoStatus = () => 403;
    expect((await importReel(url, caller)).result.read).toBe("text");
    expect(apifyRuns).toBe(3);
    expect(claims()).toBe(1);
  });
});

describe("one-time transcript backup", () => {
  it("sends inline video with the measured instruction, never buying a transcript", async () => {
    expect((await importReel(url, caller)).result.read).toBe("video");
    expect(transcriptCalls()).toHaveLength(0);
    expect(modelText()).toContain("No transcript is given: listen to what is said in the video and read any text shown on screen.");
    expect(modelText()).not.toContain("Transcript:");
    expect(claims()).toBe(1);
  });

  it.each(["no link", "too big", "download failed", "model refused"])("buys one transcript for %s and uses it in the text read", async (reason) => {
    if (reason === "no link") delete apifyItem["videoUrl"];
    if (reason === "too big") tooBig = true;
    if (reason === "download failed") videoStatus = () => 403;
    // Refused twice: the video is tried once more before it is given up on.
    if (reason === "model refused") mocks.stream.mockRejectedValueOnce(new Error("video unsupported")).mockRejectedValueOnce(new Error("video unsupported"));
    await openReel(url, caller);
    const view = await importReel(url, caller);
    expect(view.result.read).toBe("text");
    expect(transcriptCalls()).toHaveLength(1);
    expect(modelText()).toContain("Spoken squat instructions");
    expect(modelText()).toContain("Transcript:");
    expect(modelText()).toContain("image_url");
    expect(stored()?.["scrape"]).toMatchObject({ transcriptFetched: true, transcriptPending: false });
    expect(claims()).toBe(1);
    // Force a later read to prove the fetched mark, not only the result cache, prevents another payment.
    stored()!["result"] = null;
    expect((await importReel(url, caller)).result.title).toBe("Leg day");
    expect(transcriptCalls()).toHaveLength(1);
    expect(claims()).toBe(1);
  });

  it("does not refetch a transcript that was fetched but empty", async () => {
    delete apifyItem["videoUrl"];
    apifyItem["transcript"] = "";
    await importReel(url, caller);
    stored()!["result"] = null;
    await importReel(url, caller);
    expect(transcriptCalls()).toHaveLength(1);
    expect(stored()?.["scrape"]).toMatchObject({ transcript: "", transcriptFetched: true });
    expect(claims()).toBe(1);
  });

  it("keeps reading caption and cover after a failed backup, and never retries it", async () => {
    delete apifyItem["videoUrl"];
    // With no transcript, the caption has to name the exercise.
    apifyItem["caption"] = "Leg day: heavy squat";
    failTranscript = true;
    expect((await importReel(url, caller)).result.title).toBe("Leg day");
    expect(modelText()).toContain("Leg day");
    expect(modelText()).toContain("image_url");
    stored()!["result"] = null;
    await importReel(url, caller);
    expect(transcriptCalls()).toHaveLength(1);
    expect(claims()).toBe(1);
  });

  it.each([401, 402, 403, 429])("never pays after terminal gateway HTTP %s", async (httpStatus) => {
    const error = Object.assign(new Error("terminal"), { httpStatus });
    Object.setPrototypeOf(error, GatewayError.prototype);
    mocks.stream.mockRejectedValueOnce(error);
    await expect(importReel(url, caller)).rejects.toBe(error);
    expect(transcriptCalls()).toHaveLength(0);
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect(claims()).toBe(1);
  });

  it.each(["no link", "expired link"])("makes simultaneous %s fallbacks wait for the one paid transcript", async (reason) => {
    if (reason === "no link") delete apifyItem["videoUrl"];
    else videoStatus = () => 403;
    await openReel(url, caller);
    readTogether = 2;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    let settled = false;
    const both = Promise.all([importReel(url, caller), importReel(url, caller)]).finally(() => { settled = true; });
    for (let second = 0; second < 60 && !settled; second++) {
      await vi.advanceTimersByTimeAsync(1_000);
      await new Promise((next) => setImmediate(next));
    }
    const views = await both;
    expect(views.every((v) => v.result.read === "text")).toBe(true);
    expect(transcriptCalls()).toHaveLength(1);
    expect(mocks.stream).toHaveBeenCalledTimes(2);
    expect(mocks.stream.mock.calls.every((call) => JSON.stringify(call[0].messages).includes("Spoken squat instructions"))).toBe(true);
    expect(claims()).toBe(1);
  });

  it.each([true, undefined])("keeps stored transcript and fetched status %s on expired-link refetch", async (transcriptFetched) => {
    await openReel(url, caller);
    stored()!["scrape"] = { caption: "Old caption", transcript: "Already paid spoken words", videoUrl: "https://cdn.example.com/old.mp4", seconds: 30, ...(transcriptFetched === undefined ? {} : { transcriptFetched }) };
    videoStatus = (target) => target.includes("old.mp4") ? 403 : 200;
    expect((await importReel(url, caller)).result.read).toBe("video");
    expect(modelText()).toContain("Already paid spoken words");
    expect(modelText()).toContain("Transcript:");
    expect(stored()?.["scrape"]).toMatchObject({ transcript: "Already paid spoken words", transcriptFetched: true });
    expect(transcriptCalls()).toHaveLength(0);
    expect(apifyRuns).toBe(2);
    expect(claims()).toBe(1);
  });

  it("old rows send their stored transcript without buying one", async () => {
    await openReel(url, caller);
    stored()!["scrape"] = { caption: "Old caption", transcript: "Legacy words", videoUrl: null, seconds: null };
    await importReel(url, caller);
    expect(modelText()).toContain("Legacy words");
    expect(transcriptCalls()).toHaveLength(0);
    expect(claims()).toBe(1);
  });
});

describe("importInstagramReel for the member asking", () => {
  const withNumbers = (): ImportResult => {
    const r = shapeImportResult(meal);
    return { ...r, version: IMPORT_RESULT_VERSION, creatorPerServing: { calories: 580, protein: 55 }, foods: r.foods.map((f) => ({ ...f, nutrition: { calories: 330, protein: 62, carbs: 0, fat: 7 } })) };
  };
  const signedInAs = (userId: string) => {
    mocks.getRequest.mockReturnValue({ headers: new Headers({ authorization: "Bearer header.payload.signature" }) });
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: userId } } });
  };
  const today = new Date();
  const born = (yearsAgo: number) => `${today.getFullYear() - yearsAgo}-01-01`;
  beforeEach(() => {
    rows = [{ shortcode, source_url: url, creator_username: "coach", thumbnail_url: `${shortcode}.jpg`, scrape: { caption: "", transcript: "", videoUrl: null, seconds: null }, result: withNumbers() }];
  });

  it("strips every calorie and macro number for a signed-in member under 18", async () => {
    signedInAs("teen");
    birthdays = { teen: born(15) };
    const { result } = await importReelForCaller(url);
    expect(result.foods.map((f) => f.name)).toEqual(["Chicken breast"]);
    expect(result.foods.every((f) => Object.values(f.nutrition).every((v) => v === null))).toBe(true);
    expect(result.creatorPerServing).toBeUndefined();
    expect(JSON.stringify(result)).not.toMatch(/330|580/);
  });

  it("keeps the numbers for an adult member and for a signed-out visitor", async () => {
    signedInAs("adult");
    birthdays = { adult: born(30) };
    expect((await importReelForCaller(url)).result.foods[0]?.nutrition.calories).toBe(330);
    mocks.getRequest.mockReturnValue({ headers: new Headers() });
    mocks.from.mockClear();
    expect((await importReelForCaller(url)).result.foods[0]?.nutrition.calories).toBe(330);
    expect(mocks.from).not.toHaveBeenCalledWith("profiles");
  });

  it("filters a first import too, not only a cached one", async () => {
    rows = [];
    model = meal;
    signedInAs("teen");
    birthdays = { teen: born(16) };
    const { result } = await importReelForCaller(url);
    expect(result.kind).toBe("meal");
    expect(result.foods.every((f) => f.nutrition.calories === null)).toBe(true);
  });
});

describe("a reel whose video cannot be watched", () => {
  // The recorded case: hashtags only, and a model that makes a workout up anyway.
  const invented = {
    kind: "workout", title: "Complete shoulder workout", complete: true,
    exercises: ["Dumbbell Shoulder Press", "Lateral Raise", "Front Raise", "Rear Delt Fly"].map((name) => ({ name, day: 1, sets: 3, reps: "10-12", evidence: "#shoulderworkout", source: "caption" })),
  };
  const watched = { kind: "workout", title: "Shoulders", complete: true, exercises: [{ name: "Seated Dumbbell Front Raise", day: 1, sets: 3, reps: "10-12" }] };
  const videoDownloads = () => vi.mocked(fetch).mock.calls.filter((c) => String(c[0]).endsWith(".mp4")).length;
  const systemText = () => String(mocks.stream.mock.calls.at(-1)?.[0]?.messages?.[0]?.content);
  const result = () => stored()?.["result"] as Record<string, unknown>;
  const hoursAgo = (h: number) => new Date(Date.now() - h * VIDEO_RETRY_MS).toISOString();
  beforeEach(() => {
    apifyItem = { ...apifyItem, caption: "Shoulders 😤🔥 #shoulders #shoulderworkout", transcript: "♪ work work work ♪" };
    model = invented;
  });

  it("reads a video just under the limit, and sends one over it to the text read", async () => {
    expect(MAX_INLINE_VIDEO).toBeGreaterThanOrEqual(40_000_000);
    model = watched;
    expect((await importReel(url, caller)).result).toMatchObject({ read: "video", kind: "workout" });
    rows = [];
    tooBig = true;
    model = invented;
    const view = await importReel(url, caller);
    expect(view.result).toMatchObject({ read: "text", grounded: true, kind: "unclear", exercises: [] });
    expect(systemText()).toContain("The video could NOT be watched");
    expect(systemText()).toContain("Song lyrics and background music in the transcript are not speech");
  });

  it("stops a download that turns out bigger than the limit while it streams", async () => {
    const chunk = new Uint8Array(8_000_000);
    let sent = 0;
    // No size is declared, and 80 MB arrive.
    const big = () => new ReadableStream<Uint8Array>({ pull(c) { if (sent++ >= 10) c.close(); else c.enqueue(chunk); } });
    const usual = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => (String(input).endsWith(".mp4") ? new Response(big(), { headers: { "content-type": "video/mp4" } }) : usual(input, init)));
    expect((await importReel(url, caller)).result).toMatchObject({ read: "text", kind: "unclear" });
    // Too big is never tried twice.
    expect(videoDownloads()).toBe(1);
  });

  it("tries a refused video once more before giving up on it", async () => {
    model = watched;
    mocks.stream.mockRejectedValueOnce(new Error("video unsupported"));
    expect((await importReel(url, caller)).result.read).toBe("video");
    expect(videoDownloads()).toBe(2);
    rows = [];
    model = invented;
    mocks.stream.mockRejectedValueOnce(new Error("video unsupported")).mockRejectedValueOnce(new Error("video unsupported"));
    expect((await importReel(url, caller)).result).toMatchObject({ read: "text", kind: "unclear" });
    expect(videoDownloads()).toBe(4);
  });

  it("uses a smaller version of the video when the scraper lists one and the main one is too big", async () => {
    model = watched;
    apifyItem = { ...apifyItem, videoVersions: [{ url: "https://cdn.example.com/small.mp4", width: 480 }, { url: "https://cdn.example.com/medium.mp4", width: 720 }] };
    const usual = vi.mocked(fetch).getMockImplementation()!;
    vi.mocked(fetch).mockImplementation(async (input, init) => (String(input).endsWith("/video.mp4") ? new Response(new Uint8Array([1]), { headers: { "content-type": "video/mp4", "content-length": String(MAX_INLINE_VIDEO + 1) } }) : usual(input, init)));
    expect((await importReel(url, caller)).result.read).toBe("video");
    expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0])).filter((u) => u.endsWith(".mp4"))).toEqual(["https://cdn.example.com/video.mp4", "https://cdn.example.com/medium.mp4"]);
  });

  it("never shows or stores the made-up workout", async () => {
    tooBig = true;
    const view = await importReel(url, caller);
    expect(view.result.kind).toBe("unclear");
    expect(JSON.stringify(result())).not.toMatch(/Lateral Raise|shoulderworkout|evidence|Complete shoulder workout/);
    expect(result()["videoTriedAt"]).toEqual(expect.any(String));
  });

  it("does not try the video again within the hour, and tries it again after", async () => {
    tooBig = true;
    await importReel(url, caller);
    expect(videoDownloads()).toBe(1);
    const calls = mocks.stream.mock.calls.length;
    expect((await importReel(url, caller)).result.kind).toBe("unclear");
    expect(videoDownloads()).toBe(1);
    expect(mocks.stream.mock.calls.length).toBe(calls);
    // An hour later the video fits: the reel is watched and the new result replaces the old one.
    result()["videoTriedAt"] = hoursAgo(1);
    tooBig = false;
    model = watched;
    const view = await importReel(url, caller);
    expect(view.result).toMatchObject({ read: "video", kind: "workout" });
    expect(result()).toMatchObject({ read: "video", kind: "workout" });
    expect(videoDownloads()).toBe(2);
    // A result read from the video is final.
    await importReel(url, caller);
    expect(videoDownloads()).toBe(2);
    // None of it counted toward the member's hour: only the first fetch did.
    expect(claims()).toBe(1);
    expect(apifyRuns).toBe(2); // the reel and its one transcript backup
  });

  it("keeps an earlier checked text result when the video still cannot be watched", async () => {
    apifyItem = { ...apifyItem, caption: "Leg day: squats 5x5" };
    model = { kind: "workout", title: "Leg day", complete: true, exercises: [{ name: "Squat", day: 1, sets: 5, reps: "5", evidence: "squats 5x5", source: "caption" }] };
    tooBig = true;
    const first = await importReel(url, caller);
    expect(first.result).toMatchObject({ read: "text", grounded: true, kind: "workout", complete: true });
    result()["videoTriedAt"] = hoursAgo(2);
    const calls = mocks.stream.mock.calls.length;
    const fillDeletes = () => mocks.from.mock.calls.filter((c) => c[0] === "instagram_import_fills").length;
    const before = fillDeletes();
    const again = await importReel(url, caller);
    expect(again.result.exercises.map((e) => e.name)).toEqual(first.result.exercises.map((e) => e.name));
    expect(videoDownloads()).toBe(2);
    // Not read again from the text, and the screenshots members added to it stay.
    expect(mocks.stream.mock.calls.length).toBe(calls);
    expect(fillDeletes()).toBe(before);
    // The failed try is remembered, so the next import within the hour does not download it again.
    await importReel(url, caller);
    expect(videoDownloads()).toBe(2);
  });

  it("corrects a text result saved before this rule on its next import, without counting it", async () => {
    // What production holds for the recorded reel: the made-up workout, marked complete, read from text.
    const old = { ...shapeImportResult(invented), version: IMPORT_RESULT_VERSION, read: "text" as const };
    rows = [{ shortcode, source_url: url, creator_username: "coach", thumbnail_url: `${shortcode}.jpg`, scrape: { caption: "Shoulders #shoulderworkout", transcript: "♪ work ♪", videoUrl: "https://cdn.example.com/old.mp4", seconds: 29 }, result: old, updated_at: "2026-12-01T00:00:00.000Z" }];
    // Still too big: the old result does not pass the check, so it is replaced by an honest one.
    tooBig = true;
    expect((await importReel(url, caller)).result).toMatchObject({ read: "text", grounded: true, kind: "unclear" });
    // Next hour the stored link has expired; the reel is fetched once more and watched.
    result()["videoTriedAt"] = hoursAgo(1);
    tooBig = false;
    videoStatus = (target) => (target.endsWith("old.mp4") ? 403 : 200);
    model = watched;
    expect((await importReel(url, caller)).result).toMatchObject({ read: "video", kind: "workout" });
    expect(apifyRuns).toBe(1);
    expect(claims()).toBe(0);
  });

  it("opening or saving by shortcode never uses an unchecked text result", async () => {
    const old = { ...shapeImportResult(invented), version: IMPORT_RESULT_VERSION, read: "text" as const };
    rows = [{ shortcode, source_url: url, creator_username: "coach", thumbnail_url: `${shortcode}.jpg`, scrape: { caption: "Shoulders #shoulderworkout", transcript: "", videoUrl: null, seconds: 29, transcriptFetched: true }, result: old, updated_at: "2026-12-01T00:00:00.000Z" }];
    expect((await loadImport(shortcode, "member"))?.result).toMatchObject({ kind: "unclear", grounded: true });
  });

  it("lets the member's Try again read the video at once, but pays for a new fetch at most once an hour", async () => {
    tooBig = true;
    await importReel(url, caller);
    expect(videoDownloads()).toBe(1);
    await importReel(url, caller, { retryVideo: true });
    expect(videoDownloads()).toBe(2);
    // The link stopped working: fetched moments ago, so no new fetch is paid for.
    tooBig = false;
    videoStatus = () => 403;
    const runs = apifyRuns;
    await importReel(url, caller, { retryVideo: true });
    expect(apifyRuns).toBe(runs);
    expect(claims()).toBe(1);
  });

  it("gives Try again to signed-in members only", async () => {
    tooBig = true;
    await importReel(url, caller);
    mocks.getRequest.mockReturnValue({ headers: new Headers() });
    await importReelForCaller(url, true);
    expect(videoDownloads()).toBe(1);
  });

  describe("the screenshot step", () => {
    const shot = "data:image/jpeg;base64,AAAA";
    const fromScreenshots = { kind: "workout", title: "Shoulder day", complete: true, exercises: [{ name: "Dumbbell Front Raise", day: 1, sets: 3, reps: "10-12" }] };

    it("works with no partial result and an unknown kind", async () => {
      tooBig = true;
      expect((await importReel(url, caller)).result.kind).toBe("unclear");
      model = fromScreenshots;
      const view = await fillFromScreenshots("member", shortcode, [shot]);
      expect(view.result).toMatchObject({ kind: "workout", title: "Shoulder day", complete: true, read: "text" });
      expect(view.result.exercises.map((e) => e.name)).toEqual(["Dumbbell Front Raise"]);
      expect(modelText()).toContain("could not be watched");
      expect(modelText()).toContain("image_url");
      expect(fillsSaved).toHaveLength(1);
      expect(fillsSaved[0]).toMatchObject({ shortcode, user_id: "member" });
      // The reel's own result stays empty for everyone else.
      expect(result()["kind"]).toBe("unclear");
    });

    it("is refused when the screenshots show nothing either", async () => {
      tooBig = true;
      await importReel(url, caller);
      model = { kind: "unclear" };
      await expect(fillFromScreenshots("member", shortcode, [shot])).rejects.toMatchObject({ code: "unreadable" });
      expect(fillsSaved).toEqual([]);
    });

    it("stays closed for a reel that was watched and has no workout or meal", async () => {
      model = { kind: "unclear" };
      expect((await importReel(url, caller)).result).toMatchObject({ kind: "unclear", read: "video" });
      await expect(fillFromScreenshots("member", shortcode, [shot])).rejects.toMatchObject({ code: "not_found" });
    });
  });
});
