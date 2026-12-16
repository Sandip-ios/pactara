import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckInFilterRow } from "@/components/redesign/CheckInFilterRow";
import { NewSheet, NewSheetButton } from "@/components/redesign/NewSheet";
import { newToastApi } from "@/components/redesign/new-toast";
import {
  DAY_LOOKS, DEFAULT_WORD, FALLBACK_COLOR, CREAM, WORD_CHIPS, WORD_MAX,
  cleanWord, createDayRenderer, cutoutNote, dayFontState, loadDayFont, lookAt, lookColor, sampleColors, swipeTarget, visibleView, wordColors,
  type DayDebug, type DayView,
} from "@/lib/day-filter";
import {
  FILTER_INTRO_KEY, FILTER_TRIED_KEY,
  acknowledgeWordTip, countReminderShown, createTipStore, introClosed, markFilterTip, readFilterTips, showFilterIntro, showFilterReminder, showWordTip, titleWord,
  type FilterTips, type TipStore,
} from "@/lib/day-filter-ui";
import { bakeDayPhoto, bakeDayVideo, openBakeAudio } from "@/lib/day-filter-bake";
import type { DayChoice } from "@/lib/day-filter-store";
import { cutoutUsable, loadPersonSegmenter, type CutoutMask, type PersonSegmenter } from "@/lib/person-segmenter";

type Split = { x: number; other: number; side: "left" | "right" };
type Cutout = "idle" | "loading" | "ready" | "failed";
const PREVIEW_LONG_SIDE = 960;
const SNAP_MS = 180;
/** A cutout that has not loaded by now counts as failed: the word stays in front. */
const CUTOUT_WAIT_MS = 25_000;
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

/** One store for the app's lifetime: it keeps its own copy, so the tips behave even where the phone's storage does not. */
const seenStore = createTipStore(() => (typeof window === "undefined" ? null : window.localStorage));
const tipStore = (): TipStore => seenStore;
/** A sheet closed before it could be read comes back at most this many times in one visit. */
const INTRO_REOPENS = 2;
const INTRO_REOPEN_MS = 450;

/** The middle of `from`, cropped to `w` x `h` (cover), as a small JPEG. */
function cropStill(from: HTMLCanvasElement, w: number, h: number): string | null {
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d");
  if (!g) return null;
  const cover = Math.max(w / from.width, h / from.height);
  const sw = w / cover;
  const sh = h / cover;
  g.drawImage(from, (from.width - sw) / 2, (from.height - sh) / 2, sw, sh, 0, 0, w, h);
  try { return out.toDataURL("image/jpeg", 0.82); } catch { return null; }
}

const percent = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? `${Math.round(n * 100)}%` : "n/a");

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
  const [cutout, setCutout] = useState<Cutout>("idle");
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
  const stats = useRef<{ engine: string | null; drawn: DayDebug | null }>({ engine: null, drawn: null });

  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const segmenter = useRef<PersonSegmenter | null>(null);
  const segmenterLoad = useRef<Promise<PersonSegmenter | null> | null>(null);
  const split = useRef<Split | null>(null);
  const paused = useRef(false);
  const view = useRef<DayView | null>(null);
  const look = lookAt(index);
  const live = useRef({ index, word, color, colorChosen, cutout });
  live.current = { index, word, color, colorChosen, cutout };

  // What this phone has already seen: the intro sheet, the word tip and the reminder each show by their own rule.
  // Opening the screen only reads; a tip counts as seen when the member has actually seen or answered it.
  useEffect(() => {
    const seen = readFilterTips(tipStore());
    setTips(seen);
    if (showFilterIntro(seen)) setIntroWanted(true);
  }, []);
  const introOpenedAt = useRef(0);
  const introLive = useRef(false);
  const introReopens = useRef(0);
  const introTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(introTimer.current), []);
  // The intro sheet opens once its two previews are drawn (or shortly after, without them).
  const previewsReady = !!stills.before && !!stills.after;
  useEffect(() => {
    if (!introWanted) return;
    const open = () => {
      setIntroWanted(false);
      introOpenedAt.current = performance.now();
      introLive.current = true;
      setIntro(true);
    };
    if (previewsReady) { open(); return; }
    const wait = window.setTimeout(open, INTRO_WAIT_MS);
    return () => window.clearTimeout(wait);
  }, [introWanted, previewsReady]);
  /** The sheet is answered by its buttons, or by being closed after it was really on screen; closed sooner, it comes back. */
  const closeIntro = (how: "button" | "dismiss") => {
    // One answer per opening: a button tap is not followed by a second "closed" from the sheet itself.
    if (!introLive.current) return;
    introLive.current = false;
    setIntro(false);
    if (introClosed(how, performance.now() - introOpenedAt.current) === "reopen" && introReopens.current < INTRO_REOPENS) {
      introReopens.current++;
      window.clearTimeout(introTimer.current);
      introTimer.current = window.setTimeout(() => setIntroWanted(true), INTRO_REOPEN_MS);
      return;
    }
    markFilterTip(tipStore(), FILTER_INTRO_KEY);
    setTips((t) => (t ? { ...t, introSeen: true } : t));
  };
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
  // A visit counts toward the reminder's three only when the reminder was really on screen.
  const reminderCounted = useRef(false);
  useEffect(() => {
    if (!reminder || reminderCounted.current) return;
    reminderCounted.current = true;
    countReminderShown(tipStore());
  }, [reminder]);

  useEffect(() => { void loadDayFont().then(() => { stillsWanted.current = true; }); }, []);
  // The stills are drawn again when what they show changes.
  useEffect(() => { stillsWanted.current = true; }, [word, color, colorChosen, cutout]);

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
    const read = () => {
      const s = live.current;
      const d = stats.current.drawn;
      const none = lookAt(s.index) === "none";
      setReadout([
        `engine: ${stats.current.engine ?? "not loaded"}`,
        `cutout: ${s.cutout}`,
        `mask coverage: ${none ? "n/a" : percent(d?.coverage)}`,
        `word band: ${none ? "n/a" : percent(d?.band)}`,
        `word hidden: ${none ? "n/a" : percent(d?.hidden)}`,
        cutoutNote(none ? null : d),
        `font: ${dayFontState() === "ready" ? "loaded" : dayFontState()}`,
      ]);
    };
    read();
    const timer = window.setInterval(read, 250);
    return () => window.clearInterval(timer);
  }, [debugOn]);

  const ensureCutout = useCallback(() => {
    if (segmenterLoad.current) return segmenterLoad.current;
    setCutout("loading");
    const slow = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("the cutout took too long to load")), CUTOUT_WAIT_MS));
    segmenterLoad.current = Promise.race([loadPersonSegmenter(), slow]).then(
      (s) => { segmenter.current = s; setCutout("ready"); return s; },
      (error: unknown) => { console.warn("[day-look] no cutout, the word stays in front", error); setCutout("failed"); return null; },
    );
    return segmenterLoad.current;
  }, []);

  // The cutout loads the first time a filter lands.
  useEffect(() => { if (look !== "none") void ensureCutout(); }, [look, ensureCutout]);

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
    const colors = sampleColors(source);
    setSampled(colors);
    if (!p.initial) setColor((current) => (live.current.colorChosen ? current : colors[0]));
  }, [p.initial]);

  // Draw loop: one canvas shows the current look, plus the incoming one on its side of the line while swiping.
  useEffect(() => {
    const el = canvas.current;
    const g = el?.getContext("2d");
    if (!el || !g) return;
    const renderer = createDayRenderer();
    const stillRenderer = createDayRenderer();
    const stillCanvas = document.createElement("canvas");
    let readyTicks = 0;
    let frame = 0;
    let mask: CutoutMask | null = null;
    let maskTime = -1;
    let photoTries = 0;
    let photoTriedAt = 0;
    let warned = false;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (paused.current) return;
      const v = video.current;
      const img = photo.current;
      const source = p.isVideo ? v : img;
      const sw = p.isVideo ? v?.videoWidth ?? 0 : img?.naturalWidth ?? 0;
      const sh = p.isVideo ? v?.videoHeight ?? 0 : img?.naturalHeight ?? 0;
      if (!source || !sw || !sh || (p.isVideo && (v?.readyState ?? 0) < 2)) return;
      const scale = Math.min(1, PREVIEW_LONG_SIDE / Math.max(sw, sh));
      const w = Math.round(sw * scale);
      const h = Math.round(sh * scale);
      if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
      const s = live.current;
      const sp = split.current;
      const current = lookAt(s.index);
      const incoming = sp ? lookAt(sp.other) : null;
      const seg = segmenter.current;
      // The stills wait for a frame a moment into the clip, so they are not drawn from a black first frame.
      readyTicks++;
      const still = stillsWanted.current && (!p.isVideo || (v?.currentTime ?? 0) > 0.15 || readyTicks > 45);
      if (seg && (current !== "none" || (incoming && incoming !== "none") || still)) {
        const time = p.isVideo ? v?.currentTime ?? 0 : 0;
        const now = performance.now();
        // A photo has one frame: when it gives no cutout it is tried again a few times, not on every tick.
        const retryPhoto = !p.isVideo && (!mask || !cutoutUsable(mask.coverage)) && photoTries < 8 && now - photoTriedAt > 400;
        if (p.isVideo ? time !== maskTime || !mask : maskTime < 0 || retryPhoto) {
          mask = seg.mask(source, now);
          maskTime = time;
          if (!p.isVideo) { photoTries++; photoTriedAt = now; }
        }
      }
      // What the screen shows of the frame (the canvas covers the screen, so its sides can be cropped).
      const shown = visibleView(w, h, el.clientWidth, el.clientHeight);
      view.current = shown;
      const frameFor = (l: typeof current) => ({
        source, look: l, word: s.word, color: lookColor(l, s.color, s.colorChosen), mask: seg ? mask : null, cutoutFailed: s.cutout === "failed", view: shown,
      });
      try {
        renderer.draw(g, w, h, frameFor(current));
        stats.current = { engine: seg?.engine() ?? null, drawn: renderer.debug(current) };
        if (sp && incoming) {
          // Screen x -> canvas x (the canvas covers the screen, so its sides can be cropped).
          const box = el.getBoundingClientRect();
          const cover = Math.max(box.width / w, box.height / h) || 1;
          const x = (w - box.width / cover) / 2 + sp.x / cover;
          g.save();
          g.beginPath();
          if (sp.side === "right") g.rect(x, 0, w - x, h);
          else g.rect(0, 0, x, h);
          g.clip();
          renderer.draw(g, w, h, frameFor(incoming));
          g.restore();
        }
      } catch (error) {
        // A frame that cannot be drawn is skipped; the clip underneath stays visible.
        if (!warned) console.warn("[day-look] a frame could not be drawn", error);
        warned = true;
      }
      if (!still) return;
      // The row's round stills and the intro sheet's two previews: this frame, once per filter.
      stillsWanted.current = false;
      try {
        const k = Math.min(1, STILL_LONG_SIDE / Math.max(sw, sh));
        const tw = Math.max(2, Math.round(sw * k));
        const th = Math.max(2, Math.round(sh * k));
        if (stillCanvas.width !== tw || stillCanvas.height !== th) { stillCanvas.width = tw; stillCanvas.height = th; }
        const sg = stillCanvas.getContext("2d");
        if (!sg) return;
        const made: Stills = { row: {}, before: null, after: null };
        const paint = (l: typeof current, boxW: number, boxH: number, inset = 1) => {
          // A round still keeps the word inside the circle: it is placed in a slightly smaller box than the crop.
          const box = visibleView(tw, th, boxW, boxH);
          const midX = (box.left + box.right) / 2;
          const midY = (box.top + box.bottom) / 2;
          const within = { left: midX - (midX - box.left) * inset, right: midX + (box.right - midX) * inset, top: midY - (midY - box.top) * inset, bottom: midY + (box.bottom - midY) * inset };
          stillRenderer.draw(sg, tw, th, {
            source, look: l, word: s.word, color: lookColor(l, s.color, s.colorChosen), mask: seg ? mask : null, cutoutFailed: s.cutout === "failed",
            view: within,
          });
          return cropStill(stillCanvas, boxW, boxH);
        };
        for (const l of DAY_LOOKS) {
          const url = paint(l.key, STILL_CIRCLE, STILL_CIRCLE, STILL_INSET);
          if (url) made.row[l.key] = url;
        }
        made.before = paint("none", INTRO_W * 2, INTRO_H * 2);
        made.after = paint("solid", INTRO_W * 2, INTRO_H * 2);
        setStills(made);
      } catch (error) {
        console.warn("[day-look] the filter previews could not be drawn", error);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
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
      const seg = await ensureCutout();
      const input = { blob: p.blob, look, word, color: lookColor(look, color, colorChosen), segmenter: seg, cutoutFailed: !seg, ...(view.current ? { view: view.current } : {}) };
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
      <canvas ref={canvas} aria-hidden className={media} />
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
      {look !== "none" && cutout === "loading" && !baking && <p className="mb-2 text-center text-[13px] font-semibold text-[var(--new-white)]">Getting your filter ready…</p>}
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

    <NewSheet open={intro} onOpenChange={(open) => { if (!open) closeIntro("dismiss"); }} title="New: Filters" hideTitle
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
        <NewSheetButton className="mt-5" onClick={() => { closeIntro("button"); select(SOLID_INDEX); }}>Try a filter</NewSheetButton>
        <button type="button" onClick={() => closeIntro("button")} className="mt-1 h-12 w-full text-[16px] font-bold text-[var(--new-ink)]">Not now</button>
      </div>
    </NewSheet>
  </div>;
}
