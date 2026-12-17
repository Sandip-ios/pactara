import { Capacitor } from "@capacitor/core";

/**
 * Library picker: the native photo picker in the iOS app when the build has the
 * plugin, otherwise null so the caller opens its file input (web and older builds).
 */
export async function pickFromNativeLibrary(limit: number): Promise<{ blob: Blob; name: string }[] | null> {
  // Multi-pick returns file addresses that the remotely served iOS WebView cannot fetch.
  // Its callers use the file input instead; single-pick already returns base64 data.
  if (limit !== 1 || !Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("FilePicker")) return null;
  const { FilePicker } = await import("@capawesome/capacitor-file-picker");
  try {
    const res = await FilePicker.pickMedia({ limit, ordered: true, skipTranscoding: false, ...(limit === 1 ? { readData: true } : {}) });
    const out: { blob: Blob; name: string }[] = [];
    for (const f of res.files) {
      if (f.data) {
        const bytes = Uint8Array.from(atob(f.data), char => char.charCodeAt(0));
        out.push({ blob: new Blob([bytes], { type: f.mimeType || 'image/jpeg' }), name: f.name });
        continue;
      }
      if (f.blob) { out.push({ blob: f.blob, name: f.name }); continue; }
      const sources = [...new Set([f.webPath, f.path ? Capacitor.convertFileSrc(f.path) : null].filter((src): src is string => Boolean(src)))];
      if (!sources.length) continue;
      let blob: Blob | undefined;
      for (const src of sources) {
        try {
          const response = await fetch(src);
          if (!response.ok) throw new Error(`Photo read failed (${response.status})`);
          blob = await response.blob();
          break;
        } catch (error) {
          if (src === sources.at(-1)) throw error;
        }
      }
      if (!blob) continue;
      out.push({ blob: blob.type ? blob : new Blob([blob], { type: f.mimeType }), name: f.name });
    }
    return out;
  } catch (e) {
    // Cancelled: nothing picked.
    if (/cancel/i.test(String((e as Error)?.message ?? e))) return [];
    console.error('[media-picker] Failed to read picked media', {
      message: e instanceof Error ? e.message : typeof e === 'object' && e !== null && 'message' in e ? String(e.message) : String(e),
      code: typeof e === 'object' && e !== null && 'code' in e ? e.code : undefined,
    });
    throw e;
  }
}

/** Share workout's multi-pick must open inside the tap, before any await consumes WKWebView's gesture. */
export function openShareWorkoutFileInput(openFileInput: () => void): boolean {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") return false;
  openFileInput();
  return true;
}

/** Grab a JPEG frame at `time` seconds (the chosen cover). */
export async function posterAt(blob: Blob, time: number, maxWidth = 720): Promise<Blob | null> {
  if (typeof document === "undefined") return null;
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error("timeout")), 5000);
      video.addEventListener("loadeddata", () => { window.clearTimeout(t); resolve(); }, { once: true });
      video.addEventListener("error", () => { window.clearTimeout(t); reject(new Error("load")); }, { once: true });
    });
    await new Promise<void>((resolve) => {
      video.addEventListener("seeked", () => resolve(), { once: true });
      window.setTimeout(resolve, 1000);
      try { video.currentTime = Math.max(0.1, time); } catch { resolve(); }
    });
    const w = Math.min(maxWidth, video.videoWidth || maxWidth);
    const h = Math.round((w / (video.videoWidth || w)) * (video.videoHeight || w));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(video, 0, 0, w, h);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.8));
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
