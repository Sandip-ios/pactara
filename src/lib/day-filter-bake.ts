/**
 * Bakes a Day look into the clip: the clip plays through the look's canvas at
 * its own resolution while MediaRecorder records the canvas (plus the clip's
 * sound when it has any). Photos come out as a JPEG.
 */
import { loadDayFont, type DayLook, type DayView } from "@/lib/day-filter";
import { DAY_VIDEO_BITS, drawDayLook } from "@/lib/day-look-draw";
import { pickMimeType } from "@/lib/video-mime";

export type BakeInput = {
  blob: Blob;
  look: DayLook;
  word: string;
  /** Already resolved with `lookColor`. */
  color: string;
  /** What the preview showed of the frame, so the inset lands where it was seen. */
  view?: DayView;
};

/** The word's face is loaded before the first frame is drawn (waits 3s at most; the fallback face still draws). */
const fontReady = () => Promise.race([loadDayFont(), new Promise<boolean>((resolve) => window.setTimeout(() => resolve(false), 3000))]);
const frameExtras = (input: BakeInput) => (input.view ? { view: input.view } : {});

type AudioCtor = typeof AudioContext;

/** Open the sound path during the tap itself, so iPhone lets the clip play with sound while it is re-recorded. */
export function openBakeAudio(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return null;
    const audio = new Ctor();
    void audio.resume().catch(() => undefined);
    return audio;
  } catch {
    return null;
  }
}

function hasSound(video: HTMLVideoElement): boolean {
  const v = video as HTMLVideoElement & { mozHasAudio?: boolean; webkitAudioDecodedByteCount?: number; audioTracks?: { length: number } };
  if (typeof v.mozHasAudio === "boolean") return v.mozHasAudio;
  if (v.audioTracks && typeof v.audioTracks.length === "number") return v.audioTracks.length > 0;
  if (typeof v.webkitAudioDecodedByteCount === "number") return v.webkitAudioDecodedByteCount > 0;
  return true;
}

const once = (target: EventTarget, event: string, timeoutMs: number) =>
  new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => resolve(false), timeoutMs);
    target.addEventListener(event, () => { window.clearTimeout(timer); resolve(true); }, { once: true });
  });

export async function bakeDayVideo(input: BakeInput, audio: AudioContext | null): Promise<Blob> {
  const url = URL.createObjectURL(input.blob);
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.muted = true;
  video.src = url;
  const stops: (() => void)[] = [() => URL.revokeObjectURL(url), () => { video.pause(); video.removeAttribute("src"); video.load(); }];
  try {
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA && !(await once(video, "loadeddata", 8000))) throw new Error("clip did not load");
    const w = video.videoWidth - (video.videoWidth % 2);
    const h = video.videoHeight - (video.videoHeight % 2);
    if (!w || !h) throw new Error("clip has no picture");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) throw new Error("no canvas");
    await fontReady();
    // Drawn straight onto the recorded canvas, at the clip's own size.
    const paint = () => drawDayLook(g, w, h, { source: video, look: input.look, word: input.word, color: input.color, ...frameExtras(input) });
    paint();

    const stream = canvas.captureStream(30);
    stops.push(() => stream.getTracks().forEach((t) => t.stop()));
    // The clip's own sound, routed straight into the recording (never to the speaker).
    if (audio && hasSound(video)) {
      try {
        const from = audio.createMediaElementSource(video);
        const to = audio.createMediaStreamDestination();
        from.connect(to);
        const track = to.stream.getAudioTracks()[0];
        if (track) { stream.addTrack(track); video.muted = false; }
      } catch {
        video.muted = true;
      }
    }
    if (audio) stops.push(() => { void audio.close().catch(() => undefined); });

    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: DAY_VIDEO_BITS });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const stopped = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error("recorder failed"));
    });

    let running = true;
    let failed: unknown = null;
    let drawnAt = -1;
    // Every screen frame, drawn only when the clip has moved on. (The clip's own frame callback does not
    // fire reliably for a clip that is not on the page, which left the baked file with a single frame.)
    const loop = () => {
      if (!running) return;
      requestAnimationFrame(loop);
      if (video.currentTime === drawnAt) return;
      drawnAt = video.currentTime;
      try {
        paint();
      } catch (error) {
        // A frame that cannot be drawn ends the bake with an error instead of a frozen clip.
        failed = error;
        running = false;
        video.pause();
        video.dispatchEvent(new Event("ended"));
      }
    };
    stops.push(() => { running = false; });

    video.currentTime = 0;
    recorder.start();
    try {
      await video.play();
    } catch {
      // Sound needs a tap on some phones; a silent look beats no look.
      video.muted = true;
      await video.play();
    }
    loop();
    const length = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 8;
    await once(video, "ended", (length + 6) * 1000);
    running = false;
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
    if (failed) throw failed;
    const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "video/webm" });
    if (!blob.size) throw new Error("empty recording");
    return blob;
  } finally {
    for (const stop of stops.reverse()) {
      try { stop(); } catch { /* keep cleaning up */ }
    }
  }
}

export async function bakeDayPhoto(input: BakeInput): Promise<Blob> {
  const url = URL.createObjectURL(input.blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const w = image.naturalWidth;
    const h = image.naturalHeight;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g || !w || !h) throw new Error("photo did not load");
    await fontReady();
    drawDayLook(g, w, h, { source: image, look: input.look, word: input.word, color: input.color, ...frameExtras(input) });
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) throw new Error("photo did not save");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
