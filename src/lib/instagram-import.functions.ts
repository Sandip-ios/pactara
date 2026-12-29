import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { importForViewer, isShortcode, parseInstagramUrl, readRounds, type ImportView } from "./instagram-import";
import { ImportError, fillFromScreenshots, importCaller, importReelForCaller, loadImport, loadImportPreview, openReel, previewReel, saveImportServer, validScreenshot, viewerUnder18, type ImportErrorCode, type OpenedReel, type ReelPreview, type SaveImportResult } from "./instagram-import.server";

const urlInput = (i: unknown) => z.object({ url: z.string().trim().min(1).max(500).refine((u) => !!parseInstagramUrl(u), "Not an Instagram reel link") }).parse(i);
const importInput = (i: unknown) => ({ ...urlInput(i), retry: z.object({ retry: z.boolean().optional() }).parse(i).retry === true });
const codeInput = (i: unknown) => z.object({ shortcode: z.string().refine(isShortcode) }).parse(i);

type Failed = { ok: false; error: ImportErrorCode };
const failed = (e: unknown, where: string): Failed => {
  if (e instanceof ImportError) return { ok: false, error: e.code };
  console.error(`[instagram-import] ${where} failed`, e instanceof Error ? e.message : e);
  return { ok: false, error: "failed" };
};

/** Thumbnail, caption and creator for the "Copied link" card, only when the reel was imported before (null otherwise). Free: it never fetches the reel. */
export const previewInstagramReel = createServerFn({ method: "POST" })
  .inputValidator(urlInput)
  .handler(async ({ data }): Promise<{ ok: true; preview: ReelPreview | null } | Failed> => {
    try {
      return { ok: true, preview: await previewReel(data.url) };
    } catch (e) {
      return failed(e, "preview");
    }
  });

/** Step one of an import: the reel's cover and creator as soon as they are known. A reel seen before answers at once; a new one is fetched here (once, and counted once toward the hourly limit) and left for `importInstagramReel` to read. Same error codes. */
export const openInstagramReel = createServerFn({ method: "POST" })
  .inputValidator(urlInput)
  .handler(async ({ data }): Promise<({ ok: true } & OpenedReel) | Failed> => {
    try {
      return { ok: true, ...(await openReel(data.url, await importCaller())) };
    } catch (e) {
      return failed(e, "open");
    }
  });

/** Turns a reel link into a workout or a meal, reusing what `openInstagramReel` fetched (and fetching it itself when called on its own). No sign-in needed; results are cached by reel so a repeat costs nothing, and new reels are limited to 10 an hour per member (per IP when signed out). A signed-in member under 18 gets no calorie or macro numbers. `retry` is the "Try again" of a reel that could not be watched: the video is read again at once (signed in only) and nothing is counted. */
export const importInstagramReel = createServerFn({ method: "POST" })
  .inputValidator(importInput)
  .handler(async ({ data }): Promise<{ ok: true; view: ImportView } | Failed> => {
    try {
      return { ok: true, view: await importReelForCaller(data.url, data.retry) };
    } catch (e) {
      return failed(e, "import");
    }
  });

/** A finished import for the signed-in member: their screenshot-completed version when they made one, and no calorie or macro numbers under 18. `shareable`: the import everyone gets from its link has something to show (a reel only this member completed with screenshots may not). */
export const getMyInstagramImport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(codeInput)
  .handler(async ({ context, data }): Promise<{ view: ImportView | null; under18: boolean; shareable: boolean }> => {
    const [view, under18] = await Promise.all([loadImport(data.shortcode, context.userId), viewerUnder18(context)]);
    const shareable = !!view && view.result.kind !== "unclear" && !!(await loadImportPreview(data.shortcode));
    return { view: view ? { ...view, result: importForViewer(view.result, under18) } : null, under18, shareable };
  });

/** Screenshots fallback: up to 3 images fill in what the reel only showed on screen. */
export const importInstagramScreenshots = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ shortcode: z.string().refine(isShortcode), images: z.array(z.string().refine(validScreenshot, "Use a JPEG, PNG or WebP screenshot")).min(1).max(3) }).parse(i))
  .handler(async ({ context, data }): Promise<{ ok: true; view: ImportView } | Failed> => {
    try {
      const [view, under18] = await Promise.all([fillFromScreenshots(context.userId, data.shortcode, data.images), viewerUnder18(context)]);
      return { ok: true, view: { ...view, result: importForViewer(view.result, under18) } };
    } catch (e) {
      return failed(e, "screenshots");
    }
  });

/** Saves the import as a normal workout or meal on the member's profile. A batch recipe is saved for `servings` of what it makes (1 when not given), a circuit with the chosen `rounds` (what the reel shows when not given). */
export const saveImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ shortcode: z.string().refine(isShortcode), servings: z.number().int().min(1).max(100).optional(), rounds: z.record(z.string().max(10), z.number()).optional() }).parse(i))
  .handler(({ context, data }): Promise<SaveImportResult> => saveImportServer(context, data.shortcode, data.servings ?? 1, readRounds(data.rounds)));
