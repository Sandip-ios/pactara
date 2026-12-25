import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult, type ImportResult } from "../instagram-import";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), stream: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock("@tanstack/react-start/server", () => ({ getRequest: vi.fn() }));
// Stands in for the request that carries the video: the download is drawn in full, then the model answers.
vi.mock("../gateway-video-body.server", () => ({
  withStreamedVideo: async (mime: string, open: () => Promise<ReadableStream<Uint8Array>>, call: (url: string) => Promise<unknown>) => {
    const reader = (await open()).getReader();
    while (!(await reader.read()).done) { /* drawn */ }
    return call(`data:${mime};base64,`);
  },
}));
vi.mock("@lovable.dev/ai-gateway", () => ({ streamChatCompletion: mocks.stream, GatewayError: class extends Error {} }));

import { importReel, loadImport } from "../instagram-import.server";

const shortcode = "DhFX9Bkxht7";
const url = `https://www.instagram.com/reel/${shortcode}/`;
const caller = { userId: "member", ipHash: null };
const raw = {
  kind: "workout", title: "Leg days", complete: true,
  days: [{ number: 1, focus: "Quads" }, { number: 2, focus: "Glutes" }],
  // The stored scrape has no video, so these are read from the caption and each one must be named in it.
  exercises: [{ name: "Barbell Squat", day: 1, sets: 3, reps: "10", evidence: "barbell squat", source: "caption" }, { name: "Hip Thrust", day: 2, sets: 3, reps: "10", evidence: "hip thrust", source: "caption" }],
};
const fresh = (): ImportResult => ({ ...shapeImportResult(raw), version: IMPORT_RESULT_VERSION });
type CachedRow = {
  shortcode: string; source_url: string; creator_username: string | null; thumbnail_url: string | null;
  scrape: { caption: string; transcript: string; videoUrl: string | null; seconds: number | null } | null;
  result: ImportResult | null;
};
let row: CachedRow;
let fills: { user_id: string; result: ImportResult }[];
let writes: string[];
let updateError: string | null;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APIFY_API_TOKEN", "");
  row = { shortcode, source_url: url, creator_username: "coach", thumbnail_url: null,
    scrape: { caption: "Two leg days. Day 1: barbell squat. Day 2: hip thrust.", transcript: "", videoUrl: null, seconds: null }, result: fresh() };
  fills = [];
  writes = [];
  updateError = null;
  mocks.rpc.mockResolvedValue({ data: false, error: null }); // The hourly bucket is already full.
  mocks.stream.mockImplementation(async function* () {
    yield { choices: [{ delta: { content: JSON.stringify(raw) } }] };
  });
  mocks.from.mockImplementation((table: string) => {
    let action = "select";
    let values: Partial<CachedRow> = {};
    const filters = new Map<string, unknown>();
    const reply = () => {
      if (action === "delete") {
        writes.push("delete fills");
        fills = filters.has("user_id") ? fills.filter((f) => f.user_id !== filters.get("user_id")) : [];
      } else if (action === "update" || action === "upsert") {
        writes.push(`${action} base`);
        if (updateError) return { data: null, error: { message: updateError } };
        row = { ...row, ...values };
      }
      return { data: table === "instagram_imports" ? row : table === "instagram_import_fills" ? fills.find((f) => f.user_id === filters.get("user_id")) ?? null : [], error: null };
    };
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.set(key, value); return query; },
      is: () => query, order: () => query, range: () => query,
      delete: () => { action = "delete"; return query; },
      update: (value: Partial<CachedRow>) => { action = "update"; values = value; return query; },
      upsert: (value: Partial<CachedRow>) => { action = "upsert"; values = value; return query; },
      maybeSingle: async () => reply(),
      then: (resolve: (value: ReturnType<typeof reply>) => unknown) => Promise.resolve(reply()).then(resolve),
    };
    return query;
  });
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("Instagram import cache refresh", () => {
  it.each([undefined, 1, 4])("re-runs version %s from the stored scrape and overwrites the base without a rate-limit charge", async (version) => {
    row.result = { ...shapeImportResult({ kind: "workout", exercises: [{ name: "Bodyweight Squat" }] }), ...(version === undefined ? {} : { version }) };
    // Even a new-version fill must be discarded when its base is old.
    fills = [{ user_id: "member", result: fresh() }, { user_id: "other", result: fresh() }];
    const result = await importReel(url, caller);
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(result.result.version).toBe(IMPORT_RESULT_VERSION);
    expect(result.result.days?.map((d) => d.exercises[0]?.name)).toEqual(["Barbell Squat", "Hip Thrust"]);
    expect(row.result).toEqual(result.result);
    expect(fills).toEqual([]);
    expect(writes).toEqual(["delete fills", "update base"]);
  });

  it.each([IMPORT_RESULT_VERSION, IMPORT_RESULT_VERSION + 1])("serves current version %s unchanged from cache", async (version) => {
    row.result = { ...fresh(), version };
    const cached = row.result;
    expect((await importReel(url, caller)).result).toBe(cached);
    expect(mocks.stream).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it("fetches again when a stale cache has no stored scrape, still without charging the limit", async () => {
    row.result = { ...fresh(), version: 3 };
    row.scrape = null;
    vi.stubEnv("APIFY_API_TOKEN", "test-token");
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify([{ caption: "Two days", ownerUsername: "coach" }]), { status: 200 }));
    expect((await importReel(url, caller)).result.version).toBe(IMPORT_RESULT_VERSION);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(String(vi.mocked(fetch).mock.calls[0]?.[0])).toContain("api.apify.com");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("reuses the stored video without calling Apify", async () => {
    row.result = { ...fresh(), version: 3 };
    row.scrape!.videoUrl = "https://example.com/video.mp4";
    vi.mocked(fetch).mockResolvedValue(new Response(new Uint8Array([1, 2]), { headers: { "content-type": "video/mp4" } }));
    expect((await importReel(url, caller)).result.read).toBe("video");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("https://example.com/video.mp4", expect.any(Object));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("charges a new import and refuses it when the hourly bucket is full", async () => {
    row.result = null;
    row.scrape = null;
    vi.stubEnv("APIFY_API_TOKEN", "test-token");
    await expect(importReel(url, caller)).rejects.toMatchObject({ code: "limited" });
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.rpc).toHaveBeenCalledWith("claim_instagram_import", { _bucket: "member:member", _limit: 10 });
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("refreshes a stale base on direct load before considering the member's fill", async () => {
    row.result = { ...fresh(), version: 3 };
    fills = [{ user_id: "member", result: { ...fresh(), title: "Outdated fill" } }];
    expect((await loadImport(shortcode, "member"))?.result.title).toBe("Leg days");
    expect(fills).toEqual([]);
    expect(mocks.stream).toHaveBeenCalledTimes(1);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("drops an old-version member fill but keeps a current fill", async () => {
    fills = [{ user_id: "member", result: { ...fresh(), version: 3 } }, { user_id: "other", result: { ...fresh(), title: "Completed from screenshots" } }];
    expect((await loadImport(shortcode, "member"))?.result).toBe(row.result);
    expect((await loadImport(shortcode, "other"))?.result.title).toBe("Completed from screenshots");
    expect(fills.map((f) => f.user_id)).toEqual(["other"]);
    expect(mocks.stream).not.toHaveBeenCalled();
  });

  it("does not serve a refresh as successful when overwriting the cache fails", async () => {
    row.result = { ...fresh(), version: 3 };
    updateError = "Cache write failed";
    await expect(importReel(url, caller)).rejects.toMatchObject({ code: "failed", message: "Cache write failed" });
    expect(row.result.version).toBe(3);
  });
});