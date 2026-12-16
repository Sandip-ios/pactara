/**
 * On-device person cutout for the Day looks (MediaPipe selfie segmenter).
 * Loaded only when asked for; nothing here runs on the server.
 */
export const TASKS_VISION_VERSION = "1.4.0";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

/** A part of the frame, each side as a share of the frame's width or height. */
export type Band = { left: number; right: number; top: number; bottom: number };

/** What the cutout found in one frame. The renderer decides whether it is good enough to use. */
export type CutoutMask = {
  /** The person as a white alpha mask with a soft edge. */
  canvas: HTMLCanvasElement;
  /** Share of the whole frame marked as the person (NaN when the values could not be read). */
  coverage: number;
  /** Changes whenever a new frame was cut out. */
  stamp: number;
  /** Share of one part of the frame marked as the person. */
  coverageIn: (band: Band) => number;
};

export type PersonSegmenter = {
  /** The cutout for this frame, or null when the frame could not be read at all. */
  mask: (source: TexImageSource, timestampMs: number) => CutoutMask | null;
  /** The engine that is running right now. */
  engine: () => Delegate;
};

export type Delegate = "GPU" | "CPU";

/**
 * Which engine to try first. On iPhone and iPad the graphics-card engine returns wrong masks
 * (everything marked as the person), so those start on the processor engine, which is correct there.
 */
export function cutoutDelegates(userAgent: string, platform: string, touchPoints: number): Delegate[] {
  const ios = /iPhone|iPad|iPod/i.test(userAgent) || /iPhone|iPad|iPod/i.test(platform) || (/Mac/i.test(platform) && touchPoints > 1);
  return ios ? ["CPU", "GPU"] : ["GPU", "CPU"];
}

/** A person filling more of the frame than this hides the look: the word then goes in front. */
export const FRAME_LIMIT = 0.85;
/** A person covering more of the word's own area than this hides the word: it then goes in front. */
export const BAND_LIMIT = 0.9;
/** Above this the engine is marking everything as the person (a broken engine, not a close-up). */
const BROKEN_LIMIT = 0.97;

/**
 * Whether a mask is a real cutout, from the share of the frame it marks as the person. Nearly
 * nothing (nobody found) or most of the frame (a close-up, or a broken engine) is not.
 */
export function cutoutUsable(coverage: number): boolean {
  return Number.isFinite(coverage) && coverage >= 0.004 && coverage <= FRAME_LIMIT;
}

export type CutoutReason = "ok" | "unreadable" | "nobody" | "frame" | "band";

/**
 * The full check for one frame: the mask must be a real cutout AND must leave part of the word's
 * own area free. `band` is the share of that area marked as the person (null when there is no word).
 */
export function judgeCutout(coverage: number, band: number | null): { usable: boolean; reason: CutoutReason } {
  if (!Number.isFinite(coverage)) return { usable: false, reason: "unreadable" };
  if (coverage < 0.004) return { usable: false, reason: "nobody" };
  if (coverage > FRAME_LIMIT) return { usable: false, reason: "frame" };
  if (band !== null && !(band <= BAND_LIMIT)) return { usable: false, reason: "band" };
  return { usable: true, reason: "ok" };
}

/** Share of `band` marked as the person in an alpha buffer (`stride` values per pixel, alpha at `offset`). */
export function bandCoverage(alpha: ArrayLike<number>, width: number, height: number, band: Band, stride = 4, offset = 3): number {
  const clamp = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
  const x0 = Math.floor(clamp(band.left) * width);
  const x1 = Math.max(x0 + 1, Math.ceil(clamp(band.right) * width));
  const y0 = Math.floor(clamp(band.top) * height);
  const y1 = Math.max(y0 + 1, Math.ceil(clamp(band.bottom) * height));
  let inside = 0;
  let total = 0;
  for (let y = y0; y < y1 && y < height; y++) {
    for (let x = x0; x < x1 && x < width; x++) {
      total++;
      if ((alpha[(y * width + x) * stride + offset] ?? 0) > 127) inside++;
    }
  }
  return total ? inside / total : Number.NaN;
}

/** How many unusable frames in a row still reuse the last good cutout before the word moves in front. */
export const HOLD_FRAMES = 6;

/** Frame by frame: use this frame's cutout, reuse the last good one for a few frames, or put the word in front. */
export function createCutoutHold(frames = HOLD_FRAMES) {
  let good = false;
  let misses = 0;
  return {
    step(usable: boolean): "mask" | "held" | "front" {
      if (usable) {
        good = true;
        misses = 0;
        return "mask";
      }
      misses++;
      if (misses > frames) good = false;
      return good ? "held" : "front";
    },
  };
}

/** This many "everything is the person" frames in a row on the graphics-card engine means it is broken here. */
const BROKEN_AFTER = 3;

let loading: Promise<PersonSegmenter> | null = null;

export function loadPersonSegmenter(): Promise<PersonSegmenter> {
  loading ??= create().catch((error: unknown) => {
    loading = null;
    console.warn("[day-look] the person cutout could not load", error);
    throw error;
  });
  return loading;
}

async function create(): Promise<PersonSegmenter> {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_URL);
  const make = (delegate: Delegate) =>
    ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  type Engine = Awaited<ReturnType<typeof make>>;
  const order = cutoutDelegates(navigator.userAgent, navigator.platform ?? "", navigator.maxTouchPoints ?? 0);
  let segmenter: Engine | null = null;
  let delegate: Delegate = order[0] ?? "GPU";
  let lastError: unknown = null;
  for (const next of order) {
    try {
      segmenter = await make(next);
      delegate = next;
      break;
    } catch (error) {
      lastError = error;
      console.warn(`[day-look] the ${next} cutout engine did not start`, error);
    }
  }
  if (!segmenter) throw lastError instanceof Error ? lastError : new Error("no cutout engine started");

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let image: ImageData | null = null;
  let last = 0;
  let fullRun = 0;
  let switching = false;
  let warnedRead = false;
  const found: CutoutMask = {
    canvas,
    coverage: Number.NaN,
    stamp: 0,
    coverageIn: (band) => (image ? bandCoverage(image.data, image.width, image.height, band) : Number.NaN),
  };

  // The graphics-card engine marks the whole frame as the person on some phones: swap to the processor engine once.
  const switchToCpu = () => {
    if (switching || delegate === "CPU") return;
    switching = true;
    console.warn("[day-look] the GPU cutout marks the whole frame as the person; switching to the CPU engine");
    make("CPU").then(
      (cpu) => {
        const old = segmenter;
        segmenter = cpu;
        delegate = "CPU";
        last = 0;
        try { old?.close(); } catch { /* already gone */ }
      },
      (error: unknown) => console.warn("[day-look] the CPU cutout engine did not start", error),
    );
  };

  return {
    mask(source, timestampMs) {
      if (!ctx || !segmenter) return null;
      const stamp = Math.max(last + 1, Math.round(timestampMs));
      last = stamp;
      const out: { image: ImageData | null; coverage: number } = { image: null, coverage: Number.NaN };
      try {
        segmenter.segmentForVideo(source, stamp, (result) => {
          const masks = result.confidenceMasks;
          // The last mask is the person (a one-mask model returns only the person).
          const mask = masks?.[masks.length - 1];
          if (!mask) return;
          const values = mask.getAsFloat32Array();
          const { width, height } = mask;
          if (!width || !height || values.length < width * height) return;
          if (!image || image.width !== width || image.height !== height) image = ctx.createImageData(width, height);
          const data = image.data;
          let inside = 0;
          let broken = 0;
          for (let i = 0; i < values.length; i++) {
            const value = values[i] ?? 0;
            if (value !== value) broken++;
            // Feather: fully see-through below 0.3, solid above 0.7.
            const t = Math.min(1, Math.max(0, (value - 0.3) / 0.4)) || 0;
            const alpha = Math.round(t * t * (3 - 2 * t) * 255);
            if (alpha > 127) inside++;
            data[i * 4] = 255;
            data[i * 4 + 1] = 255;
            data[i * 4 + 2] = 255;
            data[i * 4 + 3] = alpha;
          }
          out.coverage = broken > values.length * 0.01 ? Number.NaN : inside / values.length;
          out.image = image;
        });
      } catch (error) {
        if (!warnedRead) console.warn("[day-look] a frame could not be cut out", error);
        warnedRead = true;
      }
      const shown = out.image;
      if (!shown) return null;
      if (canvas.width !== shown.width || canvas.height !== shown.height) {
        canvas.width = shown.width;
        canvas.height = shown.height;
      }
      ctx.putImageData(shown, 0, 0);
      if (out.coverage > BROKEN_LIMIT) {
        fullRun++;
        if (fullRun >= BROKEN_AFTER) switchToCpu();
      } else {
        fullRun = 0;
      }
      found.coverage = out.coverage;
      found.stamp++;
      return found;
    },
    engine: () => delegate,
  };
}
