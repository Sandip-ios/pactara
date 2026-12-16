/**
 * On-device person cutout for the Day looks (MediaPipe selfie segmenter).
 * Loaded only when asked for; nothing here runs on the server.
 */
export const TASKS_VISION_VERSION = "1.4.0";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

export type PersonSegmenter = {
  /** The person in this frame as a white alpha mask (soft edge), or null when there is no usable cutout for it. */
  mask: (source: TexImageSource, timestampMs: number) => HTMLCanvasElement | null;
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

/**
 * Whether a mask is a real cutout, from the share of the frame it marks as the person. Nearly
 * everything (a broken engine) or nearly nothing (nobody found) is not: the word then goes in front.
 */
export function cutoutUsable(coverage: number): boolean {
  return Number.isFinite(coverage) && coverage >= 0.004 && coverage <= 0.97;
}

/** How many unusable frames in a row still reuse the last good cutout before the word moves in front. */
const HOLD_FRAMES = 6;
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
  let good = false;
  let misses = 0;
  let fullRun = 0;
  let switching = false;
  let warnedRead = false;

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
      if (shown && cutoutUsable(out.coverage)) {
        if (canvas.width !== shown.width || canvas.height !== shown.height) {
          canvas.width = shown.width;
          canvas.height = shown.height;
        }
        ctx.putImageData(shown, 0, 0);
        good = true;
        misses = 0;
        fullRun = 0;
        return canvas;
      }
      if (out.coverage > 0.97) {
        fullRun++;
        if (fullRun >= BROKEN_AFTER) {
          good = false;
          switchToCpu();
        }
      } else {
        fullRun = 0;
      }
      misses++;
      if (misses > HOLD_FRAMES) good = false;
      return good ? canvas : null;
    },
  };
}
