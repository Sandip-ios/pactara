import { drawCameraFrame, mirrorsRecording, needsCanvasRecording } from "@/lib/camera-mirror";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { X, HelpCircle, SwitchCamera, Timer } from "lucide-react";
import { setCheckInPhoto } from "@/lib/checkin-photo-store";
import { pickMimeType } from "@/lib/video-mime";
import { takeCheckInStream } from "@/lib/checkin-stream-store";
import HowToRecordSheet from "@/components/HowToRecordSheet";
import { cameraOpenedDirect, markCameraDirect } from "@/lib/active-workout";
import { useAppVersion } from "@/hooks/use-app-version";
import { NewCheckInCameraControls } from "@/components/redesign/NewCheckInCameraControls";
import { NativeCheckInCamera } from "@/components/redesign/NativeCheckInCamera";
import { nativeCameraAvailable, nativeCameraPossible } from "@/lib/native-camera";
import { afterRecordingRoute, cameraChoice } from "@/lib/native-camera-flow";
import { clearNewCheckIn, readNewCheckIn } from "@/lib/redesign-checkin";
import { recordingBits } from "@/lib/day-look-draw";
import {
  NEW_CHECK_IN_TAIL_MS,
  RECORDER_START_FALLBACK_MS,
  recordingAutoStopDelayMs,
  recordingElapsedSeconds,
} from "@/lib/checkin-recording";

const JAKARTA = "'Plus Jakarta Sans', Inter, system-ui, sans-serif";
const PURPLE = "#7C3AED";
const RED = "#EF4444";
const GREEN = "#10B981";
const MIN_SECS = 5;
const MAX_SECS = 60;

type Look = { id: string; label: string; css: string; swatch: string };

// Colour looks. `css` is used both for the live preview (CSS filter) and for
// baking the look into the recorded file (canvas ctx.filter).
const LOOKS: Look[] = [
  { id: "none", label: "Normal", css: "none", swatch: "linear-gradient(135deg,#8E8E93,#3A3A3C)" },
  { id: "golden", label: "Golden", css: "sepia(0.22) saturate(1.3) contrast(1.05) brightness(1.04)", swatch: "linear-gradient(135deg,#FFD98E,#E8994A)" },
  { id: "arctic", label: "Arctic", css: "saturate(1.1) contrast(1.1) hue-rotate(12deg) brightness(1.03)", swatch: "linear-gradient(135deg,#9FD8FF,#3A7BD5)" },
  { id: "mono", label: "Mono", css: "grayscale(1) contrast(1.18)", swatch: "linear-gradient(135deg,#FFFFFF,#1C1C1E)" },
  { id: "film", label: "Film", css: "sepia(0.4) saturate(0.85) contrast(1.12) brightness(0.98)", swatch: "linear-gradient(135deg,#D8C3A5,#8A6A4F)" },
  { id: "vivid", label: "Vivid", css: "saturate(1.65) contrast(1.15)", swatch: "linear-gradient(135deg,#FF5E7E,#7C3AED)" },
  { id: "fade", label: "Fade", css: "contrast(0.9) saturate(0.78) brightness(1.1)", swatch: "linear-gradient(135deg,#F2E9E4,#B8B0C9)" },
];

export const Route = createFileRoute("/_authenticated/check-in/camera")({
  component: CameraRoute,
  head: () => ({ meta: [
    { title: "Check-in camera · Pactara" },
    { name: "description", content: "Record your check-in video for your Pactara crew." },
    { property: "og:title", content: "Check-in camera · Pactara" },
    { property: "og:description", content: "Record your check-in video for your Pactara crew." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function CameraRoute() {
  const version = useAppVersion();
  // New version only: an iPhone build that ships the native camera uses it; everything else keeps the web camera below.
  const [possible] = useState(() => nativeCameraPossible());
  const [available, setAvailable] = useState<boolean | null>(null);
  const wanted = version === "new" && possible;
  useEffect(() => {
    if (!wanted || available !== null) return;
    let off = false;
    void nativeCameraAvailable().then((ok) => { if (!off) setAvailable(ok); });
    return () => { off = true; };
  }, [wanted, available]);
  const choice = cameraChoice({ version, possible, available });
  if (choice === "checking") return <div className="fixed inset-0 bg-[#090909]" />;
  // A native camera that cannot start hands over to the web camera for this visit.
  if (choice === "native") return <NativeCheckInCamera onFallback={() => setAvailable(false)} />;
  return <VideoRecordScreen />;
}

function VideoRecordScreen() {
  const navigate = useNavigate();
  const version = useAppVersion();
  const maxSeconds = version === "new" ? MIN_SECS : MAX_SECS;
  // ⚡ came straight here (video-only habit), so offer "Start a workout instead".
  const [openedDirect] = useState(() => {
    const direct = cameraOpenedDirect();
    markCameraDirect(false);
    return direct;
  });
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startedAtRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const autoStopRef = useRef<number | null>(null);
  const recorderStartFallbackRef = useRef<number | null>(null);
  const countdownTimeoutRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);

  const [ready, setReady] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [starting, setStarting] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [timerDelay, setTimerDelay] = useState<0 | 3 | 5 | 10>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null);
  // First-timers see the "for the best proof" sheet over the warming-up
  // camera, then tapping "Record now" (or closing it) drops them straight in.
  const [helpOpen, setHelpOpen] = useState(
    () => typeof localStorage === "undefined" || localStorage.getItem("howto-record-seen") !== "1",
  );
  // One-time "new: timer" popover pointing at the timer control.
  const [showTimerTip, setShowTimerTip] = useState(
    () => typeof localStorage === "undefined" || localStorage.getItem("camera-timer-tip-seen") !== "1",
  );
  const dismissTimerTip = () => {
    if (typeof localStorage !== "undefined") localStorage.setItem("camera-timer-tip-seen", "1");
    setShowTimerTip(false);
  };
  const [facingMode, setFacingMode] = useState<"environment" | "user">("user");
  // Read by the recording canvas on every frame: the saved clip is mirrored exactly when the preview is.
  const facingRef = useRef(facingMode);
  facingRef.current = facingMode;
  const [switching, setSwitching] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [lookIndex, setLookIndex] = useState(0);
  const [dragOffset, setDragOffset] = useState(0); // live drag, in look units
  const [dragging, setDragging] = useState(false);
  const lastStepRef = useRef(0);
  const displayIndex = Math.min(
    LOOKS.length - 1,
    Math.max(0, Math.round(lookIndex + dragOffset)),
  );
  const look = LOOKS[displayIndex] ?? LOOKS[0];
  const lookRef = useRef(look.css);
  lookRef.current = look.css;
  const bakeCleanupRef = useRef<(() => void) | null>(null);
  
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; native: boolean }>({
    min: 1,
    max: 1,
    native: false,
  });

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const streamIsLive = (stream: MediaStream | null) =>
    Boolean(stream?.getVideoTracks().some((track) => track.readyState === "live"));

  const detectZoom = (stream: MediaStream) => {
    const track = stream.getVideoTracks()[0];
    const caps = (track && "getCapabilities" in track
      ? (track as MediaStreamTrack & { getCapabilities?: () => MediaTrackCapabilities }).getCapabilities?.()
      : undefined) as (MediaTrackCapabilities & { zoom?: { min: number; max: number; step?: number } }) | undefined;
    const nativeZoom = caps?.zoom;
    // Only treat native zoom as useful when it actually spans a range.
    const useNative = Boolean(nativeZoom && nativeZoom.max > nativeZoom.min);
    const min = useNative ? nativeZoom!.min : 1;
    const max = useNative ? nativeZoom!.max : 4; // CSS-scale fallback caps at 4x
    setZoomRange({ min, max, native: useNative });
    // Always start fully zoomed out, on both the front and rear camera.
    setZoom(min);
    if (useNative) {
      try {
        void track.applyConstraints({
          advanced: [{ zoom: min } as MediaTrackConstraintSet & { zoom: number }],
        });
      } catch {
        /* noop */
      }
    }
  };

  const applyZoom = async (value: number, range = zoomRange) => {
    const clamped = Math.min(range.max, Math.max(range.min, value));
    const stream = streamRef.current;
    setZoom(clamped);
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track) return;
    if (range.native) {
      try {
        await track.applyConstraints({ advanced: [{ zoom: clamped } as MediaTrackConstraintSet & { zoom: number }] });
      } catch {
        /* noop */
      }
    }
  };

  // ---- Pinch to zoom -------------------------------------------------
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
  const [pinching, setPinching] = useState(false);

  const pinchDistance = () => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return 0;
    const dx = pts[0].x - pts[1].x;
    const dy = pts[0].y - pts[1].y;
    return Math.hypot(dx, dy);
  };

  // ---- Swipe to change look (Snapchat-style) -------------------------
  const swipeRef = useRef<{ x: number; y: number; id: number; done: boolean } | null>(null);
  const draggedRef = useRef(false);


  const stepLook = (dir: 1 | -1) => {
    setLookIndex((i) => Math.min(LOOKS.length - 1, Math.max(0, i + dir)));
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      try { navigator.vibrate?.(8); } catch { /* noop */ }
    }
  };

  const onPointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      pinchRef.current = { dist: pinchDistance(), zoom };
      setPinching(true);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const start = pinchRef.current;
    if (!start || pointersRef.current.size < 2) return;
    const dist = pinchDistance();
    if (!dist || !start.dist) return;
    void applyZoom(start.zoom * (dist / start.dist));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
      setPinching(false);
    }
  };

  // ---- Swipe on the filter carousel itself ---------------------------
  // The carousel tracks the finger continuously (fractional index) and snaps
  // to the nearest look on release — Snapchat-style, no stepped jumps.
  const SPACING = 72;

  const onCarouselPointerDown = (e: React.PointerEvent) => {
    if (recording) return;
    swipeRef.current = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false };
    draggedRef.current = false;
    lastStepRef.current = 0;
    setDragging(true);

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onCarouselPointerMove = (e: React.PointerEvent) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x;
    if (Math.abs(dx) > 4) swipe.done = true; // a real drag, not a tap
    // Positive drag (finger right) moves toward earlier looks.
    let units = -dx / SPACING;
    const min = -lookIndex;
    const max = LOOKS.length - 1 - lookIndex;
    // Rubber-band past the ends.
    if (units < min) units = min + (units - min) * 0.25;
    if (units > max) units = max + (units - max) * 0.25;
    setDragOffset(units);

    const step = Math.round(units);
    if (step !== lastStepRef.current && step >= min && step <= max) {
      lastStepRef.current = step;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try { navigator.vibrate?.(6); } catch { /* noop */ }
      }
    }
  };

  const onCarouselPointerUp = (e: React.PointerEvent) => {
    const swipe = swipeRef.current;
    if (!swipe || swipe.id !== e.pointerId) return;
    const dragged = swipe.done;
    swipeRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
    } catch { /* noop */ }
    setDragging(false);
    draggedRef.current = dragged;
    const target = Math.min(
      LOOKS.length - 1,
      Math.max(0, lookIndex + Math.round(dragOffset)),
    );
    setDragOffset(0);
    setLookIndex(target);
  };


  const attachStream = (stream: MediaStream) => {
    streamRef.current = stream;
    setFrameReady(false);
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
    const settings = stream.getVideoTracks()[0]?.getSettings?.() as
      | (MediaTrackSettings & { facingMode?: string })
      | undefined;
    // What the phone really gave us, so a soft clip can be traced to the stream.
    const track = stream.getVideoTracks()[0];
    console.log("[camera] track settings", { width: settings?.width, height: settings?.height, frameRate: settings?.frameRate, facingMode: settings?.facingMode });
    try {
      const can = track?.getCapabilities?.();
      if (can) console.log("[camera] track can do", { width: can.width?.max, height: can.height?.max, frameRate: can.frameRate?.max });
    } catch { /* not every browser reports this */ }
    if (settings?.facingMode === "environment" || settings?.facingMode === "user") {
      setFacingMode(settings.facingMode);
    }
    detectZoom(stream);
    setReady(true);
  };


  const requestStream = async (mode: "environment" | "user") => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera not supported on this device.");
      return null;
    }
    try {
      // Phone camera sensors are natively 4:3 (landscape orientation of the
      // sensor). Asking for a tall 9:16 or 3:4 portrait stream makes iOS
      // digitally crop into the sensor, which is what made our preview look
      // much more zoomed-in than Snapchat's. Snapchat requests the full
      // sensor frame and letterboxes/crops it in the UI. So we request the
      // widest full-sensor frame available and let CSS object-cover fit it
      // to the portrait screen — same framing, far less zoom.
      const videoConstraints: MediaTrackConstraints = {
        facingMode: { ideal: mode },
        frameRate: { ideal: 30 },
        width: { ideal: 1920 },
        height: { ideal: 1440 },
        aspectRatio: { ideal: 4 / 3 },
      };

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };

      try {
        return await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: audioConstraints,
        });
      } catch (audioErr) {
        const audioName = (audioErr as DOMException)?.name;
        // If the mic is unavailable/denied, still let them record video.
        if (audioName === "NotAllowedError" || audioName === "NotFoundError" || audioName === "NotReadableError") {
          return await navigator.mediaDevices.getUserMedia({
            video: videoConstraints,
            audio: false,
          });
        }
        throw audioErr;
      }
    } catch (err) {
      const name = (err as DOMException)?.name;
      if (name === "NotAllowedError") setError("Camera permission denied. Enable it in your browser settings.");
      else if (name === "NotFoundError") setError("No camera found on this device.");
      else if (name === "NotReadableError") setError("Camera is being used by another app.");
      else setError("Camera unavailable.");
      return null;
    }
  };

  const clearRecordingClock = () => {
    if (recorderStartFallbackRef.current !== null) {
      window.clearTimeout(recorderStartFallbackRef.current);
      recorderStartFallbackRef.current = null;
    }
    if (autoStopRef.current !== null) {
      window.clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const existing = takeCheckInStream();
      if (existing && streamIsLive(existing)) {
        if (cancelled) {
          existing.getTracks().forEach((t) => t.stop());
          return;
        }
        attachStream(existing);
        return;
      }
      if (existing) existing.getTracks().forEach((t) => t.stop());
      const stream = await requestStream(facingMode);
      if (!stream) return;
      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      attachStream(stream);
    })();
    return () => {
      cancelled = true;
      mountedRef.current = false;
      clearRecordingClock();
      if (countdownTimeoutRef.current) window.clearTimeout(countdownTimeoutRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try { recorderRef.current.stop(); } catch { /* noop */ }
      }
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchCamera = async () => {
    if (recording || switching) return;
    setSwitching(true);
    const next = facingMode === "environment" ? "user" : "environment";
    stopStream();
    setReady(false);
    const stream = await requestStream(next);
    if (stream) {
      setFacingMode(next);
      attachStream(stream);
    }
    setSwitching(false);
  };

  // When iOS sends the app to the background it suspends (and often ends) the
  // camera tracks. Coming back, the <video> stays paused and no frame event
  // ever fires, so the loading spinner would hang forever. On resume we
  // re-play the preview and, if the tracks are dead, acquire a fresh stream.
  useEffect(() => {
    let recovering = false;

    const recover = async () => {
      if (recovering || recording || switching || document.hidden) return;
      recovering = true;
      try {
        const stream = streamRef.current;
        if (stream && streamIsLive(stream)) {
          const video = videoRef.current;
          if (video) {
            if (video.srcObject !== stream) video.srcObject = stream;
            try {
              await video.play();
            } catch {
              /* noop */
            }
            if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
              setFrameReady(true);
              setReady(true);
              recovering = false;
              return;
            }
          }
          // Give the existing stream a beat to produce a frame before we
          // tear it down and ask for a new one.
          await new Promise((r) => window.setTimeout(r, 900));
          if (document.hidden || recording) {
            recovering = false;
            return;
          }
          if (videoRef.current && videoRef.current.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
            setFrameReady(true);
            setReady(true);
            recovering = false;
            return;
          }
        }
        // Stream is gone or stalled — restart it.
        stopStream();
        setReady(false);
        setFrameReady(false);
        const fresh = await requestStream(facingMode);
        if (fresh) attachStream(fresh);
      } finally {
        recovering = false;
      }
    };

    const onVisible = () => {
      if (!document.hidden) void recover();
    };

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode, recording, switching]);

  // Draws the live camera frames through a canvas that is recorded instead of
  // the camera itself: the selected look becomes part of the saved video, and
  // a front-camera clip is saved mirrored, exactly as the preview shows it.
  const buildBakedStream = (src: MediaStream, css: string): { stream: MediaStream; cleanup: () => void } => {
    const noop = { stream: src, cleanup: () => {} };
    if (!needsCanvasRecording(facingRef.current, css)) return noop;
    const video = videoRef.current;
    if (!video) return noop;
    const settings = src.getVideoTracks()[0]?.getSettings?.() ?? {};
    // The size the preview really draws at (a phone held upright can report its sensor's sideways size in the settings).
    const w = Math.round(video.videoWidth || settings.width || 1280);
    const h = Math.round(video.videoHeight || settings.height || 960);
    if (!w || !h) return noop;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") return noop;
    const canFilter = "filter" in ctx;
    // A look this browser cannot draw is left out, as before; the mirror never needs it.
    if (!canFilter && !mirrorsRecording(facingRef.current)) return noop;

    let stopped = false;
    let raf = 0;
    const draw = () => {
      if (stopped) return;
      try {
        if (canFilter) ctx.filter = lookRef.current === "none" ? "none" : lookRef.current;
        drawCameraFrame(ctx, video, w, h, mirrorsRecording(facingRef.current));
      } catch {
        /* frame not ready */
      }
      raf = requestAnimationFrame(draw);
    };
    draw();

    let out: MediaStream;
    try {
      out = canvas.captureStream(30);
    } catch {
      stopped = true;
      cancelAnimationFrame(raf);
      return noop;
    }
    src.getAudioTracks().forEach((t) => out.addTrack(t));

    return {
      stream: out,
      cleanup: () => {
        stopped = true;
        cancelAnimationFrame(raf);
        out.getVideoTracks().forEach((t) => t.stop());
      },
    };
  };

  const tick = () => {
    const secs = recordingElapsedSeconds(startedAtRef.current, Date.now(), maxSeconds);
    setElapsed(secs);
    if (secs < maxSeconds && recordingRef.current) {
      rafRef.current = requestAnimationFrame(tick);
    } else {
      rafRef.current = null;
    }
  };

  const startRecording = async () => {
    if (recordingRef.current || startingRef.current) return;
    // Lock synchronously before any camera readiness await. Without this, the
    // countdown clears first and a second tap can create another recorder,
    // causing both recorders to share and corrupt the same chunk buffer.
    startingRef.current = true;
    setStarting(true);
    setError(null);

    let stream = streamRef.current;
    if (!streamIsLive(stream)) {
      stopStream();
      stream = await requestStream(facingMode);
      if (!stream) {
        startingRef.current = false;
        setStarting(false);
        return;
      }
      attachStream(stream);
    }

    if (!stream) {
      startingRef.current = false;
      setStarting(false);
      setError("Camera unavailable.");
      return;
    }

    // A timer starts recording from a delayed callback. On iOS the preview can
    // become paused while that callback waits, which leaves MediaRecorder with
    // no video frames. Resume it and wait for a drawable frame before starting.
    const preview = videoRef.current;
    if (preview) {
      try {
        await preview.play();
      } catch {
        startingRef.current = false;
        setStarting(false);
        setError("The camera paused before recording. Tap record to try again.");
        return;
      }
      if (preview.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        const frameAvailable = await new Promise<boolean>((resolve) => {
          const timeout = window.setTimeout(() => resolve(false), 1500);
          preview.addEventListener("canplay", () => {
            window.clearTimeout(timeout);
            resolve(true);
          }, { once: true });
        });
        if (!frameAvailable || !mountedRef.current) {
          startingRef.current = false;
          setStarting(false);
          setError("The camera wasn't ready. Tap record to try again.");
          return;
        }
      }
    }

    // Bake the selected look and the front camera's mirroring into the recording
    // by drawing the camera frames through a canvas and recording that instead.
    const baked = buildBakedStream(stream, lookRef.current);
    bakeCleanupRef.current = baked.cleanup;

    const mimeType = pickMimeType();
    let rec: MediaRecorder;
    try {
      // Cap the bitrate: without it phones record ~3-5 Mbps, making every
      // check-in 10-25 MB and slow to load in the feed. The new version's
      // short clips are recorded sharper.
      rec = new MediaRecorder(baked.stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: recordingBits(version),
      });
    } catch {
      baked.cleanup();
      bakeCleanupRef.current = null;
      startingRef.current = false;
      setStarting(false);
      setError("Recording isn't supported on this browser.");
      return;
    }
    chunksRef.current = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };
    rec.onerror = () => {
      clearRecordingClock();
      recordingRef.current = false;
      setRecording(false);
      bakeCleanupRef.current?.();
      bakeCleanupRef.current = null;
      setError("The video couldn't be recorded. Tap record to try again.");
    };
    rec.onstop = () => {
      const type = rec.mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      chunksRef.current = [];
      bakeCleanupRef.current?.();
      bakeCleanupRef.current = null;
      recorderRef.current = null;
      if (blob.size === 0) {
        recordingRef.current = false;
        setRecording(false);
        setError("The video wasn't saved. Tap record to try again.");
        return;
      }
      setCheckInPhoto(blob);
      stopStream();
      // New version: pick a Day look first. Classic goes straight to the post screen.
      navigate({ to: afterRecordingRoute("web", version) });
    };
    clearRecordingClock();
    recorderRef.current = rec;
    startedAtRef.current = 0;
    setElapsed(0);
    recordingRef.current = true;
    startingRef.current = false;
    setStarting(false);
    setRecording(true);

    const beginRecordingClock = () => {
      if (
        startedAtRef.current !== 0
        || !recordingRef.current
        || recorderRef.current !== rec
        || rec.state === "inactive"
      ) return;
      if (recorderStartFallbackRef.current !== null) {
        window.clearTimeout(recorderStartFallbackRef.current);
        recorderStartFallbackRef.current = null;
      }
      startedAtRef.current = Date.now();
      rafRef.current = requestAnimationFrame(tick);
      autoStopRef.current = window.setTimeout(() => {
        stopRecording();
      }, recordingAutoStopDelayMs(maxSeconds, version === "new" ? NEW_CHECK_IN_TAIL_MS : 0));
    };
    // iOS can spend several hundred ms preparing its encoder after start().
    // Only the recorder's start event proves that capture has begun.
    rec.onstart = beginRecordingClock;
    // Ask for regular fragments instead of leaving the whole recording in
    // Safari's encoder buffer. Some iOS versions otherwise finalize only the
    // first ~15-second MP4 fragment even though the recording UI reaches 60s.
    // MediaRecorder guarantees that all fragments from one recording form a
    // playable Blob when concatenated in order.
    try {
      rec.start(1000);
    } catch {
      clearRecordingClock();
      startedAtRef.current = 0;
      recordingRef.current = false;
      startingRef.current = false;
      setRecording(false);
      setStarting(false);
      recorderRef.current = null;
      baked.cleanup();
      bakeCleanupRef.current = null;
      setError("The video couldn't start recording. Tap record to try again.");
      return;
    }
    // A missing start event must not leave the recorder running forever.
    if (startedAtRef.current === 0) {
      recorderStartFallbackRef.current = window.setTimeout(
        beginRecordingClock,
        RECORDER_START_FALLBACK_MS,
      );
    }
  };

  const stopRecording = () => {
    clearRecordingClock();
    recordingRef.current = false;
    setRecording(false);
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      // Safari can reject requestData while still accepting stop. Keep these
      // separate so a fragment-flush error never prevents finalization.
      try { rec.requestData(); } catch { /* stop still finalizes the video */ }
      try { rec.stop(); } catch {
        setError("The video couldn't be saved. Tap record to try again.");
      }
    }
  };

  const onTapButton = () => {
    if (!recordingRef.current && !startingRef.current) {
      if (countdownRemaining !== null) return;
      if (timerDelay === 0) {
        void startRecording();
        return;
      }

      let remaining = timerDelay;
      setCountdownRemaining(remaining);
      const advanceCountdown = () => {
        remaining -= 1;
        if (remaining <= 0) {
          countdownTimeoutRef.current = null;
          setCountdownRemaining(null);
          void startRecording();
          return;
        }
        setCountdownRemaining(remaining);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try { navigator.vibrate?.(20); } catch { /* noop */ }
        }
        countdownTimeoutRef.current = window.setTimeout(advanceCountdown, 1000);
      };
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try { navigator.vibrate?.(20); } catch { /* noop */ }
      }
      countdownTimeoutRef.current = window.setTimeout(advanceCountdown, 1000);
      return;
    }
    if (elapsed >= MIN_SECS) stopRecording();
  };

  const cycleTimer = () => {
    if (recording || countdownRemaining !== null) return;
    dismissTimerTip();
    setTimerDelay((current) => current === 0 ? 3 : current === 3 ? 5 : current === 5 ? 10 : 0);
  };

  const cancel = (to: "/home" | "/workout" = "/home") => {
    if (countdownTimeoutRef.current) {
      window.clearTimeout(countdownTimeoutRef.current);
      countdownTimeoutRef.current = null;
    }
    setCountdownRemaining(null);
    clearRecordingClock();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      } catch { /* noop */ }
    }
    bakeCleanupRef.current?.();
    bakeCleanupRef.current = null;
    stopStream();
    // /check-in relaunches the camera, so exit to the origin instead of bouncing back.
    const newSession = version === "new" && to === "/home" ? readNewCheckIn() : null;
    if (version === "new") clearNewCheckIn();
    if (newSession?.returnToActivity) navigate({ to: "/activity", replace: true });
    else if (newSession?.returnCrewId) navigate({ to: "/crews/$groupId", params: { groupId: newSession.returnCrewId } });
    else navigate({ to });
  };

  const progress = Math.min(1, elapsed / MAX_SECS);
  const R = 42;
  const C = 2 * Math.PI * R;
  const dash = C * progress;

  const timerLabel = (() => {
    const s = Math.floor(elapsed);
    return `0:${String(s).padStart(2, "0")}`;
  })();

  const canStop = recording && elapsed >= MIN_SECS;

  return (
    <div
      className={version === "new" ? "redesign-step3 fixed inset-0 overflow-hidden bg-[var(--new-camera)] text-[var(--new-white)]" : "fixed inset-0 text-white overflow-hidden"}
      style={{
        ...(version === "classic" ? { fontFamily: JAKARTA, background: "linear-gradient(180deg, #0D0D0D 0%, #1A1A2E 100%)" } : {}),
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        onLoadedMetadata={() => setFrameReady(true)}
        onCanPlay={() => setFrameReady(true)}
        onPlaying={() => setFrameReady(true)}
        className="absolute inset-0 w-full h-full object-cover"
        style={{
          // Keep the preview hidden until the stream's frame size is known
          // so the user never sees the initial resize/settling animation.
          opacity: ready && frameReady ? 1 : 0,
          // Mirror the front camera preview like Snapchat / Instagram so
          // the user sees themselves the way they see themselves in a
          // mirror. Rear camera is never mirrored. When the platform
          // doesn't support native zoom, we fall back to a CSS scale so
          // the pinch/preset zoom still feels responsive.
          transform: `${facingMode === "user" ? "scaleX(-1) " : ""}${
            !zoomRange.native && zoom !== 1 ? `scale(${zoom})` : ""
          }`.trim() || "none",
          transformOrigin: "center center",
          filter: look.css,
        }}
      />
      <div className="absolute inset-0 pointer-events-none" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 25%, rgba(0,0,0,0) 65%, rgba(0,0,0,0.55) 100%)" }} />

      {/* Pinch-to-zoom surface (sits under the controls) */}
      <div
        className="absolute inset-0"
        style={{ touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerUp}
      />

      {(!ready || !frameReady) && !error && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-7 w-7 rounded-full border-2 border-white/25 border-t-white/80 animate-spin" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex items-center justify-center px-8">
          <p className="text-center text-[15px] text-white/80 max-w-[280px]">{error}</p>
        </div>
      )}

      {version === "new" ? <NewCheckInCameraControls
        recording={recording} starting={starting} elapsed={elapsed} switching={switching}
        onCancel={() => cancel()} onFlip={switchCamera} onRecord={() => void startRecording()}
      /> : <>
      {/* Top controls */}
      <div className="absolute top-0 inset-x-0 pt-safe-6 px-4 flex items-center justify-between">
        <button
          onClick={() => cancel()}
          className="h-10 w-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"
          aria-label="Cancel"
        >
          <X size={20} />
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cycleTimer}
            disabled={recording || countdownRemaining !== null}
            className="relative h-10 w-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center disabled:opacity-40"
            aria-label={timerDelay === 0 ? "Turn on timer" : `${timerDelay} second timer selected`}
          >
            <Timer size={20} />
            {timerDelay > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-black leading-none text-black tabular-nums">
                {timerDelay}
              </span>
            )}
          </button>
          <button
            onClick={switchCamera}
            disabled={recording || switching || countdownRemaining !== null}
            className="h-10 w-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center disabled:opacity-40"
            aria-label="Switch camera"
          >
            <SwitchCamera size={20} />
          </button>
          <button
            onClick={() => setHelpOpen(true)}
            className="h-10 w-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center"
            aria-label="Help"
          >
            <HelpCircle size={20} />
          </button>
        </div>
      </div>

      {/* ⚡ skipped "Start a workout" (video-only habit): offer it here instead. */}
      {openedDirect && !recording && countdownRemaining === null && (
        <div className="absolute inset-x-0 flex justify-center" style={{ top: "calc(env(safe-area-inset-top) + 72px)" }}>
          <button
            type="button"
            onClick={() => cancel("/workout")}
            className="h-9 rounded-full bg-black/50 px-4 text-[13px] font-semibold text-white backdrop-blur"
          >
            Start a workout instead
          </button>
        </div>
      )}

      {timerDelay > 0 && !recording && (
        <div
          className="absolute left-5 top-[calc(env(safe-area-inset-top)+68px)] text-[72px] font-semibold leading-none text-white tabular-nums drop-shadow-lg"
          aria-live="assertive"
          aria-label={countdownRemaining === null ? `${timerDelay} second timer` : `${countdownRemaining}`}
        >
          {countdownRemaining ?? timerDelay}
        </div>
      )}

      {/* One-time popover pointing at the timer control */}
      {showTimerTip && ready && !error && !recording && !helpOpen && countdownRemaining === null && (
        <div
          className="absolute z-50"
          style={{ top: "calc(env(safe-area-inset-top) + 76px)", right: 16 }}
        >
          <div className="relative">
            {/* Caret pointing up at the timer button (centered ~132px from the right edge) */}
            <div className="absolute -top-[7px] right-[109px] h-3.5 w-3.5 rotate-45 rounded-[3px] bg-white" />
            <button
              type="button"
              onClick={dismissTimerTip}
              className="relative block max-w-[248px] rounded-2xl bg-white px-4 py-3 text-left shadow-xl active:opacity-90"
              aria-label="Dismiss timer tip"
            >
              <div className="flex items-center gap-1.5">
                <span className="rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide" style={{ background: "#F3EEFF", color: PURPLE }}>
                  New
                </span>
                <span className="text-[13px] font-bold text-[#111827] leading-tight">Time your videos</span>
              </div>
              <div className="mt-1 text-[12px] text-[#6B7280] leading-snug">
                We just added a timer — tap it to count down 3, 5, or 10 seconds before recording starts.
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Bottom recording UI */}
      <div className="absolute inset-x-0 bottom-0 pb-[calc(env(safe-area-inset-bottom)+32px)] flex flex-col items-center gap-3">
        {recording && canStop && (
          <div
            className="px-4 py-2 rounded-full text-white text-[13px] font-semibold"
            style={{ background: GREEN }}
          >
            ✓ Min reached — tap to stop
          </div>
        )}

        {recording && (
          <div className="px-3 py-1.5 rounded-full bg-black/60 text-white text-[14px] font-semibold tabular-nums">
            {timerLabel}
          </div>
        )}

        {/* Pinch-to-zoom readout */}
        {ready && (pinching || Math.abs(zoom - zoomRange.min) > 0.01) && (
          <div
            className="px-3 py-1 rounded-full bg-black/55 backdrop-blur text-[12px] font-bold tabular-nums transition-opacity"
            style={{ color: "#FBBF24" }}
          >
            {zoom.toFixed(1)}
            <span style={{ fontSize: 9, marginLeft: 1 }}>×</span>
          </div>
        )}

        {/* Lens carousel: record button in the centre, looks slide past it */}
        <div
          className="relative w-full h-28 flex items-center justify-center"
          style={{ touchAction: "none" }}
          onPointerDown={onCarouselPointerDown}
          onPointerMove={onCarouselPointerMove}
          onPointerUp={onCarouselPointerUp}
          onPointerCancel={onCarouselPointerUp}
        >
          {ready && !error && !recording && countdownRemaining === null && LOOKS.map((l, i) => {
            // Fractional offset so circles glide with the finger.
            const offset = i - (lookIndex + dragOffset);
            const abs = Math.abs(offset);
            if (abs > 3.6) return null;
            const t = Math.min(1, abs);
            // Centre slot is occupied by the record button: push circles out.
            const gap = offset === 0 ? 0 : Math.sign(offset) * 14 * t;
            const x = offset * SPACING + gap;
            const size = 54 - Math.min(abs, 3) * 6;
            const opacity = Math.max(0.35, 0.95 - Math.min(abs, 3) * 0.2) * (abs < 0.45 ? abs / 0.45 : 1);
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => {
                  if (dragging || draggedRef.current) return;
                  setLookIndex(i);
                }}
                aria-label={l.label}
                className="absolute rounded-full"
                style={{
                  height: size,
                  width: size,
                  transform: `translateX(${x}px)`,
                  background: l.swatch,
                  border: "2px solid rgba(255,255,255,0.75)",
                  opacity,
                  touchAction: "none",
                  pointerEvents: abs < 0.45 ? "none" : "auto",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.35)",
                  transition: dragging
                    ? "none"
                    : "transform 220ms cubic-bezier(0.22,1,0.36,1), opacity 220ms ease, height 220ms ease, width 220ms ease",
                }}
              />
            );
          })}



          <div className="relative h-24 w-24 flex items-center justify-center">
          {/* Progress ring */}
          <svg className="absolute inset-0 pointer-events-none" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
            <circle cx="48" cy="48" r={R} stroke="rgba(255,255,255,0.25)" strokeWidth="4" fill="none" />
            {recording && (
              <circle
                cx="48"
                cy="48"
                r={R}
                stroke={PURPLE}
                strokeWidth="4"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${dash} ${C - dash}`}
                transform="rotate(-90 48 48)"
              />
            )}
          </svg>
          <button
            type="button"
            onClick={() => {
              if (draggedRef.current) return;
              onTapButton();
            }}
            disabled={starting || (recording && !canStop) || countdownRemaining !== null}
            aria-label={starting ? "Starting recording" : recording ? (canStop ? "Stop recording" : "Recording") : countdownRemaining !== null ? `Recording starts in ${countdownRemaining}` : "Start recording"}
            className="relative z-10 h-20 w-20 rounded-full flex items-center justify-center transition-colors"
            style={{
              background: recording ? RED : "#FFFFFF",
              border: "2px solid rgba(255,255,255,0.9)",
              boxShadow: "0 4px 12px rgba(0,0,0,0.35)",
              opacity: starting || (recording && !canStop) || countdownRemaining !== null ? 0.9 : 1,
              touchAction: "none",
              cursor: starting || (recording && !canStop) || countdownRemaining !== null ? "not-allowed" : "pointer",
            }}
          />

          </div>
        </div>

        {/* Active look name (below the carousel) */}
        {ready && !error && !recording && countdownRemaining === null && (
          <div
            className="px-3.5 py-1.5 rounded-full text-[13px] font-bold tracking-wide whitespace-nowrap"
            style={{ background: "rgba(0,0,0,0.45)", backdropFilter: "blur(6px)" }}
          >
            {look.label}
          </div>
        )}


      </div>

      <HowToRecordSheet
        open={helpOpen}
        onClose={() => {
          if (typeof localStorage !== "undefined") localStorage.setItem("howto-record-seen", "1");
          setHelpOpen(false);
        }}
        onRecord={() => {
          if (typeof localStorage !== "undefined") localStorage.setItem("howto-record-seen", "1");
          setHelpOpen(false);
        }}
      />
      </>}
    </div>
  );
}
