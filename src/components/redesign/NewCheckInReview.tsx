import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckInFilterRow } from "@/components/redesign/CheckInFilterRow";
import { NewSheet, NewSheetButton } from "@/components/redesign/NewSheet";
import { newToastApi } from "@/components/redesign/new-toast";
import {
  DAY_LOOKS, DEFAULT_WORD, FALLBACK_COLOR, CREAM, WORD_CHIPS, WORD_MAX,
  FRONT_DIM, cleanWord, dayFontState, loadDayFont, lookAt, lookColor, sampleColors, swipeTarget, visibleView, wordColors,
  type DayLook, type DayView,
} from "@/lib/day-filter";
import { canvasDraws, drawDayLook, drawReadout, errorText, previewScale, type DayDrawReport } from "@/lib/day-look-draw";
import { DayLookOverlay } from "@/components/redesign/DayLookOverlay";
import {
  FILTER_INTRO_KEY, FILTER_TRIED_KEY,
  acknowledgeWordTip, beginFilterVisit, markFilterTip, showFilterIntro, showFilterReminder, showWordTip, titleWord, type FilterTips,
} from "@/lib/day-filter-ui";
import { bakeDayPhoto, bakeDayVideo, openBakeAudio } from "@/lib/day-filter-bake";
import type { DayChoice } from "@/lib/day-filter-store";

type Split = { x: number; other: number; side: "left" | "right" };
/** After this many frames in a row that cannot be drawn, the plain overlay takes over. */
const DRAW_FAILS = 3;
const SNAP_MS = 180;
/** The hidden readout: hold the selected filter circle this long to turn it on or off. */
const DEBUG_KEY = "pactara.day-look-debug";
const DEBUG_HOLD_MS = 2000;
/** The stills in the filter row and on the intro sheet are drawn from one frame at this long side. */
const STILL_LONG_SIDE = 480;
const STILL_CIRCLE = 168;
const STILL_INSET = 0.76;
const INTRO_W = 132;
const INTRO_H = 200;
/** The intro sheet waits this long for its two previews before opening without them. */
const INTRO_WAIT_MS = 1500;
const SOLID_INDEX = Math.max(0, DAY_LOOKS.findIndex((l) => l.key === "solid"));
type Stills = { row: Record<string, string>; before: string | null; after: string | null };

function tipStore(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

/** The middle of `from`, cropped to `w` x `h` (cover) on the reused `out` canvas, as a small JPEG. */
function cropStill(from: HTMLCanvasElement, out: HTMLCanvasElement, w: number, h: number): string | null {
  if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
  const g = out.getContext("2d");
  if (!g) return null;
  const cover = Math.max(w / from.width, h / from.height);
  const sw = w / cover;
  const sh = h / cover;
  g.drawImage(from, (from.width - sw) / 2, (from.height - sh) / 2, sw, sh, 0, 0, w, h);
  try { return out.toDataURL("image/jpeg", 0.82); } catch { return null; }
}

const NO_REPORT: DayDrawReport = { contextNull: false, canvasW: 0, canvasH: 0, clipW: 0, clipH: 0, dpr: 1, mode: "canvas", error: null };

function reducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** The post-capture step: pick a filter from the row (or swipe the clip itself), then Next. */
export function NewCheckInReview(p: {
  src: string; blob: Blob; isVideo: boolean;
  /** The word picked from the attached workout, and that workout's title when the word came from it. */
  defaultWord: string; pickedFrom: string | null;
  /** The look chosen earlier for this clip (back from the post screen). */
  initial: DayChoice | null;
  onBack: () => void;
  onNext: (choice: DayChoice, baked: Blob | null) => void;
}) {
  const startIndex = Math.max(0, DAY_LOOKS.findIndex((l) => l.key === (p.initial?.look ?? "none")));
  const [index, setIndex] = useState(startIndex);
  const [word, setWord] = useState(p.initial?.word || p.defaultWord || DEFAULT_WORD);
  const [color, setColor] = useState(p.initial?.color ?? FALLBACK_COLOR);
  const [colorChosen, setColorChosen] = useState(p.initial?.colorChosen ?? false);
  const [sampled, setSampled] = useState<[string, string]>([FALLBACK_COLOR, CREAM]);
  /** Set when the canvas cannot draw: the plain overlay shows the filter over the clip instead. */
  const [fallback, setFallback] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState(false);
  const [baking, setBaking] = useState(false);
  const [flash, setFlash] = useState<{ name: string; on: boolean } | null>(null);
  const [tips, setTips] = useState<FilterTips | null>(null);
  const [introWanted, setIntroWanted] = useState(false);
  const [intro, setIntro] = useState(false);
  const [wordTip, setWordTip] = useState<number | null>(null);
  const [stills, setStills] = useState<Stills>({ row: {}, before: null, after: null });
  const stillsWanted = useRef(true);
  const [debugOn, setDebugOn] = useState(false);
  const [readout, setReadout] = useState<string[]>([]);
  const report = useRef<DayDrawReport>(NO_REPORT);
  /** The only two scratch canvases, made once: the stills are drawn on one and cropped on the other. */
  const scratch = useRef<{ still: HTMLCanvasElement; crop: HTMLCanvasElement } | null>(null);
  const scratchCanvases = () => (scratch.current ??= { still: document.createElement("canvas"), crop: document.createElement("canvas") });

  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const split = useRef<Split | null>(null);
  const paused = useRef(false);
  const view = useRef<DayView | null>(null);
  const look = lookAt(index);
  const live = useRef({ index, word, color, colorChosen });
  live.current = { index, word, color, colorChosen };

  // What this phone has already seen: the intro sheet, the word tip and the reminder each show by their own rule.
  useEffect(() => {
    const seen = beginFilterVisit(tipStore());
    setTips(seen);
    if (showFilterIntro(seen)) setIntroWanted(true);
  }, []);
  // The intro sheet opens once its two previews are drawn (or shortly after, without them).
  const previewsReady = !!stills.before && !!stills.after;
  useEffect(() => {
    if (!introWanted) return;
    const open = () => {
      setIntroWanted(false);
      setIntro(true);
      markFilterTip(tipStore(), FILTER_INTRO_KEY);
      setTips((t) => (t ? { ...t, introSeen: true } : t));
    };
    if (previewsReady) { open(); return; }
    const wait = window.setTimeout(open, INTRO_WAIT_MS);
    return () => window.clearTimeout(wait);
  }, [introWanted, previewsReady]);
  const introUp = intro || introWanted;
  // A filter that lands counts as tried: the reminder and its badge are gone for good.
  useEffect(() => {
    if (look === "none" || !tips || tips.tried) return;
    markFilterTip(tipStore(), FILTER_TRIED_KEY);
    setTips((t) => (t ? { ...t, tried: true } : t));
  }, [look, tips]);
  // Displaying the word tip does not acknowledge it. Next/Back leave it eligible next visit.
  useEffect(() => {
    if (!tips || !showWordTip({ seen: tips.wordTipSeen, look, introOpen: introUp })) return;
    setWordTip(index);
  }, [tips, look, introUp, index]);
  const wordTipOn = wordTip === index && look !== "none" && !introUp && !sheet;
  const dismissWordTip = (action: "word" | "filter") => {
    if (acknowledgeWordTip(tipStore(), wordTipOn, action)) {
      setTips((t) => (t ? { ...t, wordTipSeen: true } : t));
    }
    setWordTip(null);
  };
  const changeFilter = (target: number) => {
    dismissWordTip("filter");
    live.current = { ...live.current, index: target };
    setIndex(target);
  };
  const reminder = !!tips && showFilterReminder({ ...tips, introOpen: introUp, look });

  useEffect(() => { void loadDayFont().then(() => { stillsWanted.current = true; }); }, []);
  // The stills are drawn again when what they show changes.
  useEffect(() => { stillsWanted.current = true; }, [word, color, colorChosen]);

  // The hidden readout (hold the selected filter circle for 2 seconds); remembered on this phone.
  useEffect(() => {
    try { setDebugOn(localStorage.getItem(DEBUG_KEY) === "1"); } catch { /* private mode */ }
  }, []);
  const toggleDebug = () => setDebugOn((on) => {
    try { localStorage.setItem(DEBUG_KEY, on ? "0" : "1"); } catch { /* private mode */ }
    return !on;
  });
  useEffect(() => {
    if (!debugOn) return;
    const read = () => setReadout(drawReadout(report.current, dayFontState()));
    read();
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [debugOn]);

  // The plain overlay follows the size of the screen.
  useEffect(() => {
    if (!fallback) return;
    const measure = () => setBox({ w: stage.current?.clientWidth ?? 0, h: stage.current?.clientHeight ?? 0 });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [fallback]);

  // The filter's name flashes across the middle when it lands.
  const landedOn = useRef(index);
  useEffect(() => {
    if (landedOn.current === index) return;
    landedOn.current = index;
    setFlash({ name: DAY_LOOKS[index]?.name ?? "None", on: true });
    const fade = window.setTimeout(() => setFlash((f) => (f ? { ...f, on: false } : f)), 1000);
    return () => window.clearTimeout(fade);
  }, [index]);

  const sample = useCallback((source: CanvasImageSource) => {
    const colors = sampleColors(source, scratchCanvases().crop);
    setSampled(colors);
    if (!p.initial) setColor((current) => (live.current.colorChosen ? current : colors[0]));
  }, [p.initial]);

  // Draw loop: every frame goes straight onto the one visible canvas (the clip, the darkening, the word in front),
  // plus the incoming look on its side of the line while swiping.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let g: CanvasRenderingContext2D | null = null;
    let contextError: unknown = null;
    try { g = el.getContext("2d"); } catch (error) { contextError = error; }
    const state: DayDrawReport = { ...NO_REPORT, contextNull: !g, dpr: window.devicePixelRatio || 1, error: contextError ? errorText(contextError) : null };
    report.current = state;
    setFallback(null);
    let readyTicks = 0;
    let frame = 0;
    let stopped = false;
    let overlay = false;
    let tested = false;
    let warned = false;
    let fails = 0;
    /** The first error is reported once, in the console and in the hidden readout. */
    const failed = (error: unknown) => {
      if (!warned) console.warn("[day-look] draw failed", error);
      warned = true;
      state.error ??= errorText(error);
    };
    /** The canvas cannot show the filter: the plain overlay does from here on. */
    const useOverlay = (w: number, h: number) => {
      overlay = true;
      state.mode = "overlay";
      // The baked file still places the word inside what the screen shows.
      view.current = visibleView(w, h, stage.current?.clientWidth ?? 0, stage.current?.clientHeight ?? 0);
      setFallback({ w, h });
    };
    type FrameFor = (l: DayLook, within: DayView) => { source: CanvasImageSource; look: DayLook; word: string; color: string; view: DayView };
    /** One frame on the visible canvas; hands over to the plain overlay when the canvas cannot draw. */
    const paintMain = (source: CanvasImageSource, sw: number, sh: number, frameFor: FrameFor) => {
      if (!g) {
        failed(contextError ?? new Error('getContext("2d") returned null'));
        useOverlay(sw, sh);
        return;
      }
      // As many pixels as the screen really has, never more than the clip.
      const scale = previewScale(sw, sh, el.clientWidth, el.clientHeight, state.dpr);
      const w = Math.max(2, Math.round(sw * scale));
      const h = Math.max(2, Math.round(sh * scale));
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      state.canvasW = w;
      state.canvasH = h;
      if (!tested) {
        tested = true;
        const test = canvasDraws(g, w, h);
        if (test.ok === false) {
          failed(test.error);
          useOverlay(sw, sh);
          return;
        }
      }
      const sp = split.current;
      const current = lookAt(live.current.index);
      const incoming = sp ? lookAt(sp.other) : null;
      // What the screen shows of the frame (the canvas covers the screen, so its sides can be cropped).
      const shown = visibleView(w, h, el.clientWidth, el.clientHeight);
      view.current = shown;
      try {
        drawDayLook(g, w, h, frameFor(current, shown));
        if (sp && incoming) {
          // Screen x -> canvas x (the canvas covers the screen, so its sides can be cropped).
          const rect = el.getBoundingClientRect();
          const cover = Math.max(rect.width / w, rect.height / h) || 1;
          const x = (w - rect.width / cover) / 2 + sp.x / cover;
          g.save();
          try {
            g.beginPath();
            if (sp.side === "right") g.rect(x, 0, w - x, h);
            else g.rect(0, 0, x, h);
            g.clip();
            drawDayLook(g, w, h, frameFor(incoming, shown));
          } finally {
            g.restore();
          }
        }
        fails = 0;
      } catch (error) {
        failed(error);
        if (++fails >= DRAW_FAILS) {
          useOverlay(sw, sh);
          return;
        }
      }
    };
    const tick = () => {
      if (stopped) return;
      frame = requestAnimationFrame(tick);
      if (paused.current) return;
      const v = video.current;
      const img = photo.current;
      const source = p.isVideo ? v : img;
      const sw = p.isVideo ? v?.videoWidth ?? 0 : img?.naturalWidth ?? 0;
      const sh = p.isVideo ? v?.videoHeight ?? 0 : img?.naturalHeight ?? 0;
      if (!source || !sw || !sh || (p.isVideo && (v?.readyState ?? 0) < 2)) return;
      state.clipW = sw;
      state.clipH = sh;
      state.dpr = window.devicePixelRatio || 1;
      const s = live.current;
      const frameFor = (l: DayLook, within: DayView) => ({ source, look: l, word: s.word, color: lookColor(l, s.color, s.colorChosen), view: within });
      // The stills wait for a frame a moment into the clip, so they are not drawn from a black first frame.
      readyTicks++;
      const still = stillsWanted.current && (!p.isVideo || (v?.currentTime ?? 0) > 0.15 || readyTicks > 45);
      if (!overlay) paintMain(source, sw, sh, frameFor);
      if (!still) return;
      // The row's round stills and the intro sheet's two previews: this frame, once per filter.
      stillsWanted.current = false;
      try {
        const k = Math.min(1, STILL_LONG_SIDE / Math.max(sw, sh));
        const tw = Math.max(2, Math.round(sw * k));
        const th = Math.max(2, Math.round(sh * k));
        const { still: stillCanvas, crop } = scratchCanvases();
        if (stillCanvas.width !== tw || stillCanvas.height !== th) { stillCanvas.width = tw; stillCanvas.height = th; }
        const sg = stillCanvas.getContext("2d");
        if (!sg) throw new Error('the previews\' getContext("2d") returned null');
        const made: Stills = { row: {}, before: null, after: null };
        const paint = (l: DayLook, boxW: number, boxH: number, inset = 1) => {
          // A round still keeps the word inside the circle: it is placed in a slightly smaller box than the crop.
          const area = visibleView(tw, th, boxW, boxH);
          const midX = (area.left + area.right) / 2;
          const midY = (area.top + area.bottom) / 2;
          const within = { left: midX - (midX - area.left) * inset, right: midX + (area.right - midX) * inset, top: midY - (midY - area.top) * inset, bottom: midY + (area.bottom - midY) * inset };
          try {
            drawDayLook(sg, tw, th, frameFor(l, within));
          } catch (error) {
            // A still that cannot take the word still shows the clip, darkened for a filter.
            failed(error);
            sg.drawImage(source, 0, 0, tw, th);
            if (l !== "none") { sg.fillStyle = `rgba(0,0,0,${FRONT_DIM})`; sg.fillRect(0, 0, tw, th); }
          }
          return cropStill(stillCanvas, crop, boxW, boxH);
        };
        for (const l of DAY_LOOKS) {
          const url = paint(l.key, STILL_CIRCLE, STILL_CIRCLE, STILL_INSET);
          if (url) made.row[l.key] = url;
        }
        made.before = paint("none", INTRO_W * 2, INTRO_H * 2);
        made.after = paint("solid", INTRO_W * 2, INTRO_H * 2);
        setStills(made);
      } catch (error) {
        failed(error);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => { stopped = true; cancelAnimationFrame(frame); };
  }, [p.isVideo, p.src]);

  // Swiping. Touch uses non-passive listeners so the phone never claims the drag; mouse and pen use pointer events.
  const drag = useRef<{ x: number; y: number; locked: boolean; dead: boolean; lastX: number; lastT: number; v: number } | null>(null);
  const anim = useRef(0);
  const setLine = (s: Split | null) => {
    split.current = s;
    const el = line.current;
    if (!el) return;
    el.style.opacity = s ? "1" : "0";
    if (s) el.style.transform = `translateX(${s.x - 1}px)`;
  };
  const settle = useRef<(() => void) | null>(null);
  /** One selection for the clip swipe, the row and its circles. */
  const select = (to: number) => {
    if (baking) return;
    const target = Math.min(DAY_LOOKS.length - 1, Math.max(0, to));
    cancelAnimationFrame(anim.current);
    settle.current?.();
    drag.current = null;
    setLine(null);
    if (target === live.current.index) return;
    changeFilter(target);
  };
  const begin = (x: number, y: number) => {
    if (baking || sheet || intro) return;
    // A new swipe during the snap finishes that snap first, so quick swipes never lose a look.
    cancelAnimationFrame(anim.current);
    settle.current?.();
    drag.current = { x, y, locked: false, dead: false, lastX: x, lastT: performance.now(), v: 0 };
  };
  const move = (x: number, y: number): boolean => {
    const d = drag.current;
    if (!d || d.dead) return false;
    const dx = x - d.x;
    if (!d.locked) {
      if (Math.abs(dx) < 8 && Math.abs(y - d.y) < 8) return false;
      if (Math.abs(y - d.y) > Math.abs(dx)) { d.dead = true; return false; }
      d.locked = true;
    }
    const now = performance.now();
    if (now > d.lastT) { d.v = (x - d.lastX) / (now - d.lastT); d.lastX = x; d.lastT = now; }
    const width = stage.current?.clientWidth ?? 0;
    const other = live.current.index + (dx < 0 ? 1 : -1);
    if (reducedMotion() || other < 0 || other >= DAY_LOOKS.length || !dx) setLine(null);
    else setLine(dx < 0 ? { x: Math.max(0, width + dx), other, side: "right" } : { x: Math.min(width, dx), other, side: "left" });
    return true;
  };
  const end = (x: number) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !d.locked) return;
    const width = stage.current?.clientWidth ?? 0;
    const from = live.current.index;
    const target = swipeTarget({ index: from, count: DAY_LOOKS.length, dx: x - d.x, width, velocity: d.v });
    const sp = split.current;
    if (!sp) { setLine(null); if (target !== from) changeFilter(target); return; }
    const go = target !== from;
    const to = sp.side === "right" ? (go ? 0 : width) : (go ? width : 0);
    const start = sp.x;
    const t0 = performance.now();
    const finish = () => {
      settle.current = null;
      if (go) changeFilter(target);
      setLine(null);
    };
    settle.current = finish;
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / SNAP_MS);
      const eased = 1 - (1 - k) ** 3;
      setLine({ ...sp, x: start + (to - start) * eased });
      if (k < 1) anim.current = requestAnimationFrame(step);
      else finish();
    };
    anim.current = requestAnimationFrame(step);
  };
  const handlers = useRef({ begin, move, end });
  handlers.current = { begin, move, end };
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const start = (e: TouchEvent) => { const t = e.touches[0]; if (t && e.touches.length === 1) handlers.current.begin(t.clientX, t.clientY); };
    const moving = (e: TouchEvent) => { const t = e.touches[0]; if (t && handlers.current.move(t.clientX, t.clientY)) e.preventDefault(); };
    const done = (e: TouchEvent) => { const t = e.changedTouches[0]; handlers.current.end(t?.clientX ?? 0); };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", moving, { passive: false });
    el.addEventListener("touchend", done);
    el.addEventListener("touchcancel", done);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", moving);
      el.removeEventListener("touchend", done);
      el.removeEventListener("touchcancel", done);
      cancelAnimationFrame(anim.current);
    };
  }, []);

  const choice = (): DayChoice => ({ look, word, color, colorChosen });
  const next = async () => {
    if (baking) return;
    if (look === "none") { p.onNext(choice(), null); return; }
    // Opened during the tap, so the clip keeps its sound.
    const audio = p.isVideo ? openBakeAudio() : null;
    setBaking(true);
    paused.current = true;
    video.current?.pause();
    try {
      const input = { blob: p.blob, look, word, color: lookColor(look, color, colorChosen), ...(view.current ? { view: view.current } : {}) };
      const baked = p.isVideo ? await bakeDayVideo(input, audio) : await bakeDayPhoto(input);
      p.onNext(choice(), baked);
    } catch (error) {
      console.warn("[day-look] the filter could not be applied", error);
      void audio?.close().catch(() => undefined);
      newToastApi("Couldn't apply the filter. Try again.");
      paused.current = false;
      void video.current?.play().catch(() => undefined);
      setBaking(false);
    }
  };

  const colors = wordColors(sampled);
  const shownColor = lookColor(look, color, colorChosen);
  const media = "absolute inset-0 h-full w-full object-cover";

  return <div className="redesign-step3 fixed inset-0 z-40 overflow-hidden bg-[var(--new-camera)] text-[var(--new-white)]">
    <div ref={stage} className="absolute inset-0 touch-none select-none"
      onPointerDown={(e) => { if (e.pointerType === "touch") return; e.currentTarget.setPointerCapture(e.pointerId); begin(e.clientX, e.clientY); }}
      onPointerMove={(e) => { if (e.pointerType !== "touch") move(e.clientX, e.clientY); }}
      onPointerUp={(e) => { if (e.pointerType !== "touch") end(e.clientX); }}
      onPointerCancel={(e) => { if (e.pointerType !== "touch") end(e.clientX); }}>
      {p.isVideo
        ? <video ref={video} src={p.src} muted loop playsInline autoPlay preload="auto" className={media} onLoadedData={(e) => sample(e.currentTarget)} />
        : <img ref={photo} src={p.src} alt="Your check-in" className={media} onLoad={(e) => sample(e.currentTarget)} />}
      <canvas ref={canvas} aria-hidden data-testid="day-look-canvas" className={`${media} ${fallback ? "hidden" : ""}`} />
      {fallback && <DayLookOverlay look={look} word={word} color={shownColor} clipW={fallback.w} clipH={fallback.h} boxW={box.w} boxH={box.h} />}
      <div ref={line} aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-[var(--new-white)] opacity-0" />
    </div>

    {flash && <div aria-live="polite" className={`pointer-events-none absolute inset-x-0 top-1/2 flex h-10 -translate-y-1/2 items-center justify-center bg-[rgba(0,0,0,.45)] text-[16px] font-bold text-[var(--new-white)] transition-opacity duration-300 motion-reduce:transition-none ${flash.on ? "opacity-100" : "opacity-0"}`}>{flash.name}</div>}

    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center px-3 pt-new-top">
      <Button variant="ghost" size="icon" aria-label="Back" disabled={baking} onClick={p.onBack} className="pointer-events-auto h-11 w-11 shrink-0 rounded-full bg-[var(--new-camera-control)] text-[var(--new-white)] backdrop-blur-md hover:bg-[var(--new-camera-control)] hover:text-[var(--new-white)]"><ChevronLeft className="!size-6" /></Button>
      <div className="flex min-w-0 flex-1 justify-center px-2">
        {look !== "none" && <div className="relative flex min-w-0 max-w-full">
          <Button variant="ghost" disabled={baking} onClick={() => { dismissWordTip("word"); setSheet(true); }} aria-label={`Change the word, now ${word || "empty"}`} className={`pointer-events-auto h-9 min-w-0 max-w-full gap-1.5 rounded-full bg-[var(--new-camera-control)] px-3.5 text-[14px] font-bold tracking-[.04em] text-[var(--new-white)] backdrop-blur-md hover:bg-[var(--new-camera-control)] hover:text-[var(--new-white)] ${wordTipOn ? "shadow-[0_0_0_3px_#FFFFFF,0_0_0_6px_rgba(124,58,237,.7)]" : ""}`}><Pencil className="!size-[14px] shrink-0" /><span className="truncate">{word || "ADD A WORD"}</span></Button>
          {wordTipOn && <div role="status" data-testid="word-tip" className="pointer-events-none absolute left-1/2 top-full z-10 mt-[16px] -translate-x-1/2 whitespace-nowrap rounded-[14px] bg-[var(--new-white)] px-3.5 py-2.5 text-[14px] font-bold text-[var(--new-ink)] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
            <span aria-hidden className="absolute left-1/2 top-[-5px] h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-[var(--new-white)]" />
            Tap to change the word
          </div>}
        </div>}
      </div>
      <span className="w-11 shrink-0" aria-hidden />
    </div>

    {debugOn && <div data-testid="day-look-debug" className="pointer-events-none absolute left-3 top-[calc(max(env(safe-area-inset-top),44px)+64px)] rounded-[10px] bg-[rgba(0,0,0,.72)] px-2.5 py-2 font-mono text-[11px] leading-[1.45] text-[var(--new-white)]">
      {readout.map((row) => <div key={row}>{row}</div>)}
    </div>}

    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black via-[rgba(0,0,0,.6)] to-transparent px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-24">
      {reminder && <div className="mb-[14px] flex justify-center">
        <div role="status" data-testid="filter-reminder" className="relative rounded-[14px] bg-[var(--new-white)] px-3.5 py-2.5 text-[14px] font-bold text-[var(--new-ink)] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
          ← Swipe to try a filter
          <span aria-hidden className="absolute bottom-[-5px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-[var(--new-white)]" />
        </div>
      </div>}
      <div className="-mx-4 mb-3">
        <CheckInFilterRow filters={DAY_LOOKS} index={index} stills={stills.row} disabled={baking} badgeKey={reminder ? "solid" : null}
          onSelect={select} onHold={toggleDebug} holdMs={DEBUG_HOLD_MS} />
      </div>
      <Button variant="ghost" disabled={baking} onClick={() => void next()} className="pointer-events-auto h-[52px] w-full gap-2 rounded-full bg-[var(--new-purple)] text-[17px] font-bold text-[var(--new-white)] hover:bg-[var(--new-purple)] hover:text-[var(--new-white)] disabled:opacity-100">
        {baking ? <><Loader2 className="!size-5 animate-spin" />Applying…</> : "Next"}</Button>
    </div>

    <NewSheet open={sheet} onOpenChange={(open) => { setSheet(open); if (!open && !word.trim()) setWord(p.defaultWord || DEFAULT_WORD); }} title="Your word"
      subtitle={p.pickedFrom ? `Picked from ${p.pickedFrom}. Change it anytime.` : "Pick a word"}>
      <div className="flex flex-wrap gap-2">
        {WORD_CHIPS.map((c) => { const on = word === c.word; return <button key={c.key} type="button" aria-pressed={on} onClick={() => setWord(c.word)}
          className={`flex h-9 items-center rounded-full px-3.5 text-[14px] font-semibold ${on ? "border-[1.5px] border-[#7C3AED] bg-[#F5F0FF] text-[#6D28D9]" : "border border-[#E7E3DE] bg-[var(--new-white)] text-[var(--new-ink)]"}`}>{c.label}</button>; })}
      </div>
      <label className="mt-4 block">
        <span className="text-[13px] font-bold text-[var(--new-muted)]">Type your own</span>
        <input value={word} maxLength={WORD_MAX} onChange={(e) => setWord(cleanWord(e.target.value))} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done"
          className="mt-1.5 h-12 w-full rounded-[14px] border border-[#E7E3DE] bg-[var(--new-white)] px-3.5 text-[16px] font-bold uppercase text-[var(--new-ink)] outline-hidden focus:border-[#7C3AED]" />
      </label>
      <p className="mt-4 text-[11px] font-extrabold tracking-[1px] text-[var(--new-muted)]">COLOR</p>
      <div className="mt-2 flex w-full justify-between" role="radiogroup" aria-label="Color">
        {colors.map(({ color: c, label }, i) => { const on = shownColor.toUpperCase() === c.toUpperCase(); return <button key={`${c}-${i}`} type="button" role="radio" aria-checked={on}
          aria-label={label} onClick={() => { setColor(c); setColorChosen(true); }}
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${on ? "ring-2 ring-[#7C3AED] ring-offset-2" : ""}`}>
          <span className="h-9 w-9 rounded-full border border-[#E7E3DE]" style={{ background: c }} /></button>; })}
      </div>
      <NewSheetButton onClick={() => setSheet(false)}>Done</NewSheetButton>
    </NewSheet>

    <NewSheet open={intro} onOpenChange={(open) => { if (!open) setIntro(false); }} title="New: Filters" hideTitle
      description="Put your workout behind you in big letters. Swipe through the circles to try a filter.">
      <div className="flex flex-col items-center text-center" data-testid="filter-intro">
        <div className="flex justify-center gap-3">
          {([["Before", stills.before], [titleWord(word) || "Filter", stills.after]] as const).map(([chip, still], i) => <div key={i} className="relative h-[200px] w-[132px] overflow-hidden rounded-[16px] bg-[#2A2730]">
            {still && <img src={still} alt="" className="h-full w-full object-cover" />}
            <span className="absolute left-2 top-2 max-w-[calc(100%-16px)] truncate rounded-full bg-[rgba(20,18,24,.72)] px-2.5 py-1 text-[11px] font-bold leading-[14px] text-[var(--new-white)]">{chip}</span>
          </div>)}
        </div>
        <h2 className="mt-5 text-[22px] font-extrabold leading-[1.2] text-[var(--new-ink)]">New: Filters</h2>
        <p className="mt-2 text-[15px] leading-[1.45] text-[var(--new-muted)]">Put your workout behind you in big letters, like BACK DAY or LEG DAY. Swipe through the circles to try a filter, then tap the word at the top to change it.</p>
        <NewSheetButton className="mt-5" onClick={() => { setIntro(false); select(SOLID_INDEX); }}>Try a filter</NewSheetButton>
        <button type="button" onClick={() => setIntro(false)} className="mt-1 h-12 w-full text-[16px] font-bold text-[var(--new-ink)]">Not now</button>
      </div>
    </NewSheet>
  </div>;
}
