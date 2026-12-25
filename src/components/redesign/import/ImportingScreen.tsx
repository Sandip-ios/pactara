import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Capacitor } from "@capacitor/core";
import { CircleAlert, Clock, Lock, Search, X } from "lucide-react";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import { reelThumbSrc } from "./ImportCards";
import { creatorCredit, isUnwatched, parseInstagramUrl, type ImportView } from "@/lib/instagram-import";
import { importInstagramReel, openInstagramReel } from "@/lib/instagram-import.functions";
import {
  COVER_OPEN_MS,
  FRAME_DELAY_MS,
  MIN_COVER_MS,
  REVEAL_HOLD_MS,
  REVEAL_ROWS_START,
  REVEAL_ROW_EVERY,
  WAITING,
  countUpProgress,
  coverShape,
  importErrorView,
  importReveal,
  nextWaitingChange,
  revealFit,
  revealLandedAt,
  revealSummary,
  waitingStep,
  type CoverShape,
  type ImportErrorAction,
  type RevealNumber,
  type RevealRow,
  type WaitingStep,
} from "@/lib/import-reveal";
import "./import.css";

const ERROR_ICONS = { lock: Lock, search: Search, clock: Clock, alert: CircleAlert } as const;
const prefersReducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** White status bar icons while the dark screen is open, black again when it closes. */
function useWhiteStatusBarIcons() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let alive = true;
    void import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
      if (alive) void StatusBar.setStyle({ style: Style.Dark }).catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      alive = false;
      void import("@capacitor/status-bar").then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => undefined);
    };
  }, []);
}

/** A number that counts up from 0 over `ms`; with `still` it is simply there. */
function CountUp({ number, ms, still, suffix = "" }: { number: RevealNumber; ms: number; still: boolean; suffix?: string }) {
  const ref = useRef<HTMLElement>(null);
  const { value } = number;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || still) return;
    const write = (n: number) => { el.textContent = `${n.toLocaleString("en-US")}${suffix}`; };
    let start: number | null = null;
    let frame = 0;
    const tick = (now: number) => {
      if (start === null) start = now;
      const p = countUpProgress(now, start, ms);
      write(Math.round(value * (1 - (1 - p) ** 3)));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    write(0);
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); write(value); };
  }, [value, ms, still, suffix]);
  return <b ref={ref}>{value.toLocaleString("en-US")}{suffix}</b>;
}

function ResultRow({ row, delay, onDay }: { row: RevealRow; delay: number; onDay: (day: number) => void }) {
  const style = { animationDelay: `${delay}ms` };
  if (row.type === "day") {
    return (
      <button type="button" className="imp-daycard" style={style} onClick={(e) => { e.stopPropagation(); onDay(row.dayNumber); }}>
        <span className="imp-day-pill">DAY {row.dayNumber}</span>
        <strong>{row.name}</strong>
        <small>{row.detail}</small>
        <span className="imp-daythumbs">
          {row.thumbs.map((t, i) => <ExerciseThumb key={i} name={t.name} primary={t.primary} image={t.image} size={54} radius={14} loading="eager" />)}
          {row.more > 0 && <span className="imp-plus">+{row.more}</span>}
        </span>
      </button>
    );
  }
  if (row.type === "exercise") {
    return (
      <div className="imp-r is-exercise" style={style}>
        <ExerciseThumb name={row.name} primary={row.primary} image={row.image} size={48} radius={14} loading="eager" />
        <span className="imp-r-text"><strong>{row.name}</strong></span>
        <span className="imp-r-value">{row.value}</span>
      </div>
    );
  }
  return (
    <div className={`imp-r${row.type === "meal" ? " is-two" : ""}`} style={style}>
      <span className="imp-r-tile" aria-hidden>{row.emoji}</span>
      <span className="imp-r-text"><strong>{row.name}</strong>{row.type === "meal" && <small>{row.detail}</small>}</span>
      {row.value && <span className="imp-r-value">{row.value}{row.type === "meal" && row.under && <small>{row.under}</small>}</span>}
    </div>
  );
}

/** The waiting heading and line, bottom left; a change crossfades over 400ms. */
function WaitingText({ step, hidden }: { step: WaitingStep; hidden: boolean }) {
  const [leaving, setLeaving] = useState<WaitingStep | null>(null);
  const last = useRef(step);
  useEffect(() => {
    if (last.current === step) return;
    setLeaving(last.current);
    last.current = step;
    const t = window.setTimeout(() => setLeaving(null), 400);
    return () => window.clearTimeout(t);
  }, [step]);
  return (
    <div className="imp-wait" aria-live="polite" aria-hidden={hidden || undefined}>
      {leaving && leaving !== step && <div key={leaving} className="is-out" aria-hidden><h2>{WAITING[leaving].heading}</h2><p>{WAITING[leaving].line}</p></div>}
      <div key={step}><h2>{WAITING[step].heading}</h2><p>{WAITING[step].line}</p></div>
    </div>
  );
}

type Cover = { shape: CoverShape; width: number; height: number };
/** The placeholder reel frame: held back, showing, fading out, removed. */
type Frame = "idle" | "in" | "out" | "gone";

/** A reel-shaped placeholder shown while the cover has not arrived: drifting colour, a play button and a few pulsing shapes. */
function ReelFrame({ state, frameRef }: { state: Frame; frameRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={frameRef} className={`imp-frame${state === "in" ? " is-in" : state === "out" ? " is-out" : ""}`} aria-hidden>
      <span className="imp-cloud is-a" />
      <span className="imp-cloud is-b" />
      <span className="imp-cloud is-c" />
      <span className="imp-frame-veil" />
      <div className="imp-frame-ui">
        <span className="imp-frame-play"><svg width="28" height="28" viewBox="0 0 28 28"><path d="M9 4.5v19l15.5-9.5z" fill="#FFFFFF" /></svg></span>
        <span className="imp-ph is-1" />
        <span className="imp-ph is-2" />
        <span className="imp-ph is-3" />
        <span className="imp-ph is-4" />
        <span className="imp-ph is-5" />
        <span className="imp-ph is-6" />
      </div>
    </div>
  );
}

/**
 * The dark, full-screen import: the reel's cover under a light beam while it
 * is fetched and read, then the results, then `onDone`. Works signed out too
 * (the public /import page uses it). `onPasteAnother` exists only where the
 * paste-a-link sheet does; `onDone` gets the day when a day card was tapped.
 * A reel that could not be watched and gave nothing real goes to
 * `onUnwatched` (the screenshots sheet) where there is one, and is an error
 * otherwise; raising `videoRetry` reads the video again.
 */
export function ImportingScreen({ url, onDone, onClose, onPasteAnother, onUnwatched, videoRetry = 0 }: { url: string; onDone: (view: ImportView, at?: { day: number }) => void; onClose: () => void; onPasteAnother?: () => void; onUnwatched?: (view: ImportView) => void; videoRetry?: number }) {
  useWhiteStatusBarIcons();
  const qc = useQueryClient();
  const link = parseInstagramUrl(url);
  const code = link?.shortcode ?? "";
  const openFn = useServerFn(openInstagramReel);
  const importFn = useServerFn(importInstagramReel);
  // Step one brings the cover and the creator; step two reads the reel it stored.
  const opened = useQuery({ queryKey: ["reel-open", code], queryFn: () => openFn({ data: { url: link?.url ?? "" } }), enabled: !!link, staleTime: Infinity, retry: false });
  const reel = opened.data?.ok ? opened.data : null;
  const imported = useQuery({ queryKey: ["reel-import", code, videoRetry], queryFn: () => importFn({ data: { url: link?.url ?? "", ...(videoRetry ? { retry: true } : {}) } }), enabled: !!link && !!reel, staleTime: Infinity, retry: false });

  const view = imported.data?.ok ? imported.data.view : null;
  const usable = view && view.result.kind !== "unclear" ? view : null;
  const unwatched = view && isUnwatched(view.result) ? view : null;
  const failure = !link ? "invalid_link"
    : opened.isError ? "failed"
    : opened.data && !opened.data.ok ? opened.data.error
    : imported.isError ? "failed"
    : imported.data && !imported.data.ok ? imported.data.error
    : unwatched ? (onUnwatched ? null : "unwatched")
    : view && view.result.kind === "unclear" ? "unclear"
    : null;

  const [reduced] = useState(prefersReducedMotion);
  const src = reelThumbSrc(reel?.thumbnailUrl ?? view?.thumbnailUrl);
  const [cover, setCover] = useState<Cover | null>(null);
  const [coverAt, setCoverAt] = useState<number | null>(null);
  // The import starts when this screen opens; "Try again" starts it over.
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [revealAt, setRevealAt] = useState<number | null>(null);
  const settle = () => setCoverAt((at) => at ?? Date.now());

  // A reel with no cover has still arrived once step one answers.
  useEffect(() => { if (reel && !src) settle(); }, [reel, src]);
  useEffect(() => {
    const wait = nextWaitingChange({ startedAt, coverAt, now: Date.now() });
    if (wait === null) return;
    const t = window.setTimeout(() => setNow(Date.now()), Math.max(0, wait) + 20);
    return () => window.clearTimeout(t);
  }, [startedAt, coverAt, now]);
  // Results never show before the real result is back, and a cached reel still gets its cover and beam first.
  useEffect(() => {
    if (!usable || revealAt !== null) return;
    // A cover that never finishes loading must not hold the results back.
    const wait = coverAt === null ? 2500 : coverAt + MIN_COVER_MS - Date.now();
    const t = window.setTimeout(() => (coverAt === null ? settle() : setRevealAt(Date.now())), Math.max(0, wait));
    return () => window.clearTimeout(t);
  }, [usable, coverAt, revealAt]);

  // "asking": the video was given up on and the screenshots sheet is up, so the screen no longer says it is watching.
  const phase = failure ? "error" : unwatched ? "asking" : revealAt !== null && usable ? "reveal" : "waiting";
  const busy = phase === "waiting" || phase === "reveal";
  const askFor = useRef(onUnwatched);
  askFor.current = onUnwatched;
  const asked = useRef<ImportView | null>(null);
  useEffect(() => {
    if (!unwatched || asked.current === unwatched) return;
    asked.current = unwatched;
    askFor.current?.(unwatched);
  }, [unwatched]);
  // "Try again" from the screenshots sheet starts the wait over.
  const tried = useRef(videoRetry);
  useEffect(() => {
    if (tried.current === videoRetry) return;
    tried.current = videoRetry;
    setRevealAt(null);
    setOpening(false);
    setStartedAt(Date.now());
  }, [videoRetry]);

  // The reel frame stands in for a cover that is slow to arrive; it is held back briefly so a stored reel never flashes it.
  const waitingForCover = phase === "waiting" && coverAt === null;
  const [frame, setFrame] = useState<Frame>("idle");
  const frameNow = useRef(frame);
  frameNow.current = frame;
  useEffect(() => {
    if (waitingForCover) {
      setFrame("idle");
      const t = window.setTimeout(() => setFrame("in"), FRAME_DELAY_MS);
      return () => window.clearTimeout(t);
    }
    setFrame((f) => (f === "in" || f === "out" ? "out" : "gone"));
    const t = window.setTimeout(() => setFrame("gone"), 900);
    return () => window.clearTimeout(t);
  }, [waitingForCover]);
  const stageEl = useRef<HTMLDivElement>(null);
  const frameEl = useRef<HTMLDivElement>(null);
  const coverEl = useRef<HTMLDivElement>(null);
  const [opening, setOpening] = useState(false);
  /** A portrait cover grows from the frame's own rectangle to the full screen; the clip is gone again when it ends. */
  const openFromFrame = () => {
    const stage = stageEl.current;
    const from = frameEl.current;
    const layer = coverEl.current;
    if (!stage || !from || !layer || typeof layer.animate !== "function") return;
    const s = stage.getBoundingClientRect();
    const r = from.getBoundingClientRect();
    layer.animate(
      [
        { clipPath: `inset(${r.top - s.top}px ${s.right - r.right}px ${s.bottom - r.bottom}px ${r.left - s.left}px round 28px)` },
        { clipPath: "inset(0px 0px 0px 0px round 0px)" },
      ],
      { duration: COVER_OPEN_MS, easing: "cubic-bezier(.65,0,.35,1)" },
    );
    setOpening(true);
  };
  const reveal = useMemo(() => (usable ? importReveal(usable.result) : null), [usable]);
  const list = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ shown: number; more: string | null } | null>(null);
  useLayoutEffect(() => {
    if (phase === "reveal" && reveal && list.current) setFit(revealFit(reveal, list.current.clientHeight));
  }, [phase, reveal]);

  const done = useRef(onDone);
  done.current = onDone;
  const finished = useRef(false);
  const finish = useCallback((day?: number) => {
    if (finished.current || !usable) return;
    finished.current = true;
    if (day === undefined) done.current(usable);
    else done.current(usable, { day });
  }, [usable]);
  const landed = revealLandedAt(fit?.shown ?? reveal?.rows.length ?? 0, reduced);
  useEffect(() => {
    if (phase !== "reveal" || !fit) return;
    const t = window.setTimeout(() => finish(), landed + REVEAL_HOLD_MS);
    return () => window.clearTimeout(t);
  }, [phase, fit, landed, finish]);

  const act = (action: ImportErrorAction) => {
    if (action === "close") return onClose();
    if (action === "paste") return (onPasteAnother ?? onClose)();
    setRevealAt(null);
    setOpening(false);
    setStartedAt(Date.now());
    if (!reel) setCoverAt(null);
    void qc.resetQueries({ queryKey: [reel ? "reel-import" : "reel-open", code] });
  };
  const error = failure ? importErrorView(failure, !!onPasteAnother) : null;
  const ErrorIcon = error ? ERROR_ICONS[error.icon] : null;
  const credit = creatorCredit(reel?.creator ?? view?.creator);
  const small = cover?.shape === "small" ? { width: `min(300px, ${cover.width}px, calc((100dvh - 320px) * ${cover.width / cover.height}))`, aspectRatio: `${cover.width} / ${cover.height}` } : undefined;

  return (
    // Only while the results show does a tap anywhere (except the X) skip ahead.
    <div ref={stageEl} className={`imp-stage is-${phase}${cover ? ` is-${cover.shape}` : ""}${coverAt !== null ? " has-cover" : ""}${opening ? " is-opening" : ""}`} onClick={phase === "reveal" ? () => finish() : undefined}>
      <div className="imp-layer imp-glow" />
      {frame !== "gone" && <ReelFrame state={frame} frameRef={frameEl} />}
      {src && (
        <>
          <div className={`imp-layer imp-blur${cover ? " is-on" : ""}`}><img src={src} alt="" /></div>
          <div className="imp-layer imp-dim" />
          <div ref={coverEl} className={`imp-layer imp-cover${cover ? " is-on" : ""}`}>
            <img
              src={src}
              alt=""
              style={small}
              onLoad={(e) => {
                const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
                const shape = coverShape(width, height);
                if (shape === "full" && !reduced && frameNow.current === "in") openFromFrame();
                setCover({ shape, width, height });
                settle();
              }}
              onError={settle}
            />
          </div>
        </>
      )}
      {busy && <div className="imp-layer imp-beams"><span className="imp-beam is-down" /><span className="imp-beam is-up" /></div>}
      <div className="imp-layer imp-shade" />
      <div className="imp-col">
        <div className="imp-bar">
          <button type="button" className="imp-dark-x" aria-label="Close" onClick={(e) => { e.stopPropagation(); onClose(); }}><X size={20} /></button>
          {/* While the frame shows, the creator waits for the cover and fades in once it has started to open. */}
          {credit && (coverAt !== null || frame !== "in" || phase !== "waiting") && <span className={`imp-by${frame === "in" || frame === "out" ? " is-late" : ""}`}>{credit}</span>}
        </div>
        {busy && <WaitingText step={waitingStep({ startedAt, coverAt, now })} hidden={phase !== "waiting"} />}
        {phase === "reveal" && reveal && (
          <div className="imp-reveal">
            <p className="sr-only" role="status">{revealSummary(reveal)}</p>
            <div className="imp-head">
              <h2>{reveal.title}</h2>
              <div className="imp-nums" aria-hidden>
                {reveal.numbers.map((n) => <span key={n.label}><CountUp number={n} ms={landed} still={reduced} /><span>{n.label}</span></span>)}
              </div>
              {reveal.macros.length > 0 && (
                <div className="imp-macros" aria-hidden>
                  {reveal.macros.map((m) => <span key={m.label}><CountUp number={m} ms={landed} still={reduced} suffix=" g" /><span>{m.label}</span></span>)}
                </div>
              )}
            </div>
            <div className="imp-list" ref={list}>
              {fit && reveal.rows.slice(0, fit.shown).map((row, i) => <ResultRow key={i} row={row} delay={reduced ? 0 : REVEAL_ROWS_START + i * REVEAL_ROW_EVERY} onDay={finish} />)}
              {fit?.more && <p className="imp-more" style={{ animationDelay: `${reduced ? 0 : landed}ms` }}>{fit.more}</p>}
            </div>
          </div>
        )}
        {error && ErrorIcon && (
          <div className="imp-err" role="alert">
            <span className="imp-err-tile" aria-hidden><ErrorIcon size={28} /></span>
            <h2>{error.title}</h2>
            <p>{error.body}</p>
            <div className="imp-err-actions">
              <button type="button" className="imp-err-main" onClick={() => act(error.main.action)}>{error.main.label}</button>
              {error.secondary && <button type="button" className="imp-err-alt" onClick={() => act(error.secondary?.action ?? "close")}>{error.secondary.label}</button>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
