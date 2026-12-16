/**
 * On-device person cutout for the Day looks (MediaPipe selfie segmenter).
 * Loaded only when asked for; nothing here runs on the server.
 */
export const TASKS_VISION_VERSION = "1.4.0";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

export type PersonSegmenter = {
  /** The person in this frame as a white alpha mask (soft edge), or null when the frame could not be read. */
  mask: (source: TexImageSource, timestampMs: number) => HTMLCanvasElement | null;
};

let loading: Promise<PersonSegmenter> | null = null;

export function loadPersonSegmenter(): Promise<PersonSegmenter> {
  loading ??= create().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function create(): Promise<PersonSegmenter> {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(WASM_URL);
  const make = (delegate: "GPU" | "CPU") =>
    ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
    });
  let segmenter: Awaited<ReturnType<typeof make>>;
  try {
    segmenter = await make("GPU");
  } catch {
    segmenter = await make("CPU");
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let image: ImageData | null = null;
  let last = 0;

  return {
    mask(source, timestampMs) {
      if (!ctx) return null;
      const stamp = Math.max(last + 1, Math.round(timestampMs));
      last = stamp;
      let ok = false;
      try {
        segmenter.segmentForVideo(source, stamp, (result) => {
          const masks = result.confidenceMasks;
          // The last mask is the person (a one-mask model returns only the person).
          const mask = masks?.[masks.length - 1];
          if (!mask) return;
          const values = mask.getAsFloat32Array();
          const { width, height } = mask;
          if (!image || image.width !== width || image.height !== height) {
            canvas.width = width;
            canvas.height = height;
            image = ctx.createImageData(width, height);
            image.data.fill(255);
          }
          const data = image.data;
          for (let i = 0; i < values.length; i++) {
            // Feather: fully see-through below 0.3, solid above 0.7.
            const t = Math.min(1, Math.max(0, ((values[i] ?? 0) - 0.3) / 0.4));
            data[i * 4 + 3] = Math.round(t * t * (3 - 2 * t) * 255);
          }
          ctx.putImageData(image, 0, 0);
          ok = true;
        });
      } catch {
        return null;
      }
      return ok ? canvas : null;
    },
  };
}
