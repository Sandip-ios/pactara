import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Dumbbell, Pencil, SwitchCamera, X } from "lucide-react";
import type { CameraFacing } from "@pactara/camera";
import { Button } from "@/components/ui/button";
import { FilterIntroSheet, YourWordSheet } from "@/components/redesign/CheckInFilterSheets";
import { WordEditor, useWordEditor } from "@/components/redesign/WordEditor";
import { NativeCameraRow } from "@/components/redesign/NativeCameraRow";
import { useCameraNotes } from "@/components/redesign/NewCheckInCameraControls";
import { newToastApi } from "@/components/redesign/new-toast";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { setCheckInPhoto } from "@/lib/checkin-photo-store";
import { clearCheckInStream } from "@/lib/checkin-stream-store";
import { checkInDefaultWord } from "@/lib/checkin-word";
import { CREAM, DAY_LOOKS, DEFAULT_WORD, FALLBACK_COLOR, lookAt, lookColor, sampleColors, wordColors } from "@/lib/day-filter";
import {
  FILTER_INTRO_KEY, FILTER_TRIED_KEY,
  acknowledgeWordTip, beginFilterVisit, markFilterTip, showFilterIntro, showFilterReminder, showWordTip, type FilterTips,
} from "@/lib/day-filter-ui";
import { clearDayFilterSession } from "@/lib/day-filter-store";
import {
  nativeCamera, nativeCameraErrorCode, readNativeRecording, startNativeCamera, stopNativeCamera,
} from "@/lib/native-camera";
import {
  CAMERA_FINISH_GRACE_MS, CAMERA_SECONDS,
  afterRecordingRoute, cameraPill, clampFilter, filterPayload, markNativeClip, previewRequest, recordingOver, recordingShare, secondsLeft, startFailure, swipeFilter,
} from "@/lib/native-camera-flow";
import { clearNewCheckIn, readNewCheckIn } from "@/lib/redesign-checkin";

type Phase = "starting" | "ready" | "recording" | "saving" | "denied";
/** The intro sheet waits this long for its two previews before opening without them. */
const INTRO_WAIT_MS = 1500;
const SOLID_INDEX = Math.max(0, DAY_LOOKS.findIndex((l) => l.key === "solid"));
const CONTROL = "h-11 w-11 shrink-0 rounded-full bg-[var(--new-camera-control)] text-[var(--new-white)] hover:bg-[var(--new-camera-control)] hover:text-[var(--new-white)]";

function tipStore(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

/**
 * The check-in camera when the iPhone app has the native camera (new version only). The camera picture,
 * the filter and the recording all happen in the app behind this see-through screen; this draws the
 * controls, and sends the finished clip straight to the post screen.
 */
export function NativeCheckInCamera({ onFallback }: { onFallback: () => void }) {
  const navigate = useNavigate();
  useHideBottomTabs(true, false);
  const { alreadyIn, attachment } = useCameraNotes();
  const [picked] = useState(() => checkInDefaultWord());

  const [phase, setPhase] = useState<Phase>("starting");
  const [attempt, setAttempt] = useState(0);
  const [facing, setFacing] = useState<CameraFacing>("front");
  const [flipping, setFlipping] = useState(false);
  const [index, setIndex] = useState(0);
  const [word, setWord] = useState(picked.word || DEFAULT_WORD);
  const [color, setColor] = useState<string>(FALLBACK_COLOR);
  const [colorChosen, setColorChosen] = useState(false);
  const [sampled, setSampled] = useState<[string, string]>([FALLBACK_COLOR, CREAM]);
  const [stills, setStills] = useState<Record<string, string>>({});
  const [cards, setCards] = useState<{ before: string | null; after: string | null }>({ before: null, after: null });
  const [retry, setRetry] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [sheet, setSheet] = useState(false);
  const editor = useWordEditor();
  const [tips, setTips] = useState<FilterTips | null>(null);
  const [introWanted, setIntroWanted] = useState(false);
  const [intro, setIntro] = useState(false);
  const [wordTip, setWordTip] = useState<number | null>(null);

  const look = lookAt(index);
  const live = phase === "ready" || phase === "recording" || phase === "saving";
  const recording = phase === "recording" || phase === "saving";
  const state = useRef({ phase, index });
  state.current = { phase, index };
  const fallback = useRef(onFallback);
  fallback.current = onFallback;
  const busy = useRef(false);
  const finished = useRef(false);
  const safety = useRef(0);
  const sampledOnce = useRef(false);
  const stage = useRef<HTMLDivElement>(null);

  // ---------- The camera ----------

  const finish = async () => {
    if (finished.current) return;
    finished.current = true;
    window.clearTimeout(safety.current);
    setPhase("saving");
    try {
      const clip = await readNativeRecording(await nativeCamera.stopRecording());
      // The clip is already filtered: nothing is left over from an earlier review step.
      clearDayFilterSession();
      setCheckInPhoto(clip);
      markNativeClip(clip);
      await stopNativeCamera();
      await navigate({ to: afterRecordingRoute("native", "new") });
    } catch (error) {
      console.warn("[native-camera] the clip could not be saved", error);
      busy.current = false;
      setElapsed(0);
      setPhase("ready");
      newToastApi("The video couldn't be saved. Tap record to try again.");
    }
  };
  const onProgress = useRef<(event: { elapsed: number; finished: boolean }) => void>(() => undefined);
  onProgress.current = (event) => {
    if (state.current.phase !== "recording") return;
    setElapsed(Math.min(CAMERA_SECONDS, event.elapsed));
    if (recordingOver(event)) void finish();
  };
  const onError = useRef<(event: { message: string; code: string }) => void>(() => undefined);
  onError.current = (event) => {
    console.warn("[native-camera]", event.code, event.message);
    if (state.current.phase !== "recording") return;
    window.clearTimeout(safety.current);
    finished.current = true;
    busy.current = false;
    setElapsed(0);
    setPhase("ready");
    newToastApi("Recording stopped. Tap record to try again.");
  };

  useEffect(() => {
    let gone = false;
    const handles: { remove: () => Promise<void> }[] = [];
    const keep = (handle: { remove: () => Promise<void> }) => {
      if (gone) void handle.remove(); else handles.push(handle);
    };
    // The web camera must let go of the phone's camera before the native one takes it.
    clearCheckInStream();
    document.documentElement.classList.add("native-camera-on");
    setPhase("starting");
    void (async () => {
      try {
        keep(await nativeCamera.addListener("recordingProgress", (event) => onProgress.current(event)));
        keep(await nativeCamera.addListener("error", (event) => onError.current(event)));
        const started = await startNativeCamera("front");
        if (gone) return;
        setFacing(started.facing);
        setPhase("ready");
      } catch (error) {
        if (gone) return;
        console.warn("[native-camera] the camera could not start", error);
        await stopNativeCamera();
        if (gone) return;
        if (startFailure(nativeCameraErrorCode(error)) === "denied") setPhase("denied");
        else fallback.current();
      }
    })();
    return () => {
      gone = true;
      window.clearTimeout(safety.current);
      handles.forEach((handle) => void handle.remove());
      document.documentElement.classList.remove("native-camera-on");
      void stopNativeCamera();
    };
  }, [attempt]);

  // Back from Settings after turning the camera on: try again.
  useEffect(() => {
    if (phase !== "denied") return;
    const back = () => { if (!document.hidden) setAttempt((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [phase]);

  // The filter is applied live.
  useEffect(() => {
    if (!live) return;
    void nativeCamera.setFilter(filterPayload({ index, word, color, colorChosen })).catch(() => undefined);
  }, [live, index, word, color, colorChosen]);

  // The row's round stills (and the intro sheet's two cards) come from the camera's current frame.
  const wantCards = introWanted || intro;
  useEffect(() => {
    if (phase !== "ready") return;
    let off = false;
    const timer = window.setTimeout(() => {
      void (async () => {
        const request = previewRequest({ word, color, colorChosen });
        try {
          const round = await nativeCamera.getFilterPreviews(request);
          if (off) return;
          setStills(round.previews);
          if (wantCards) {
            const tall = await nativeCamera.getFilterPreviews({ ...request, shape: "tall" });
            if (!off) setCards({ before: tall.previews.none ?? null, after: tall.previews.solid ?? null });
          }
        } catch {
          // The camera had no frame yet: try a few more times, then leave the circles dark.
          if (!off && retry < 4) setRetry((n) => n + 1);
        }
      })();
    }, 450);
    return () => { off = true; window.clearTimeout(timer); };
  }, [phase, word, color, colorChosen, facing, wantCards, retry]);

  // The first stills also give the two colors picked from the member's own picture.
  const plain = stills["none"];
  useEffect(() => {
    if (!plain || sampledOnce.current) return;
    const image = new Image();
    image.onload = () => {
      if (sampledOnce.current) return;
      sampledOnce.current = true;
      const colors = sampleColors(image);
      setSampled(colors);
      setColor((current) => (colorChosen ? current : colors[0]));
    };
    image.src = plain;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plain]);

  // ---------- Show once: the intro sheet, the word tip and the reminder ----------

  useEffect(() => {
    const seen = beginFilterVisit(tipStore());
    setTips(seen);
    if (showFilterIntro(seen)) setIntroWanted(true);
  }, []);
  // The intro sheet opens once the camera is on and its two previews are drawn (or shortly after, without them).
  const cardsReady = !!cards.before && !!cards.after;
  useEffect(() => {
    if (!introWanted || phase !== "ready") return;
    const open = () => {
      setIntroWanted(false);
      setIntro(true);
      markFilterTip(tipStore(), FILTER_INTRO_KEY);
      setTips((t) => (t ? { ...t, introSeen: true } : t));
    };
    if (cardsReady) { open(); return; }
    const wait = window.setTimeout(open, INTRO_WAIT_MS);
    return () => window.clearTimeout(wait);
  }, [introWanted, cardsReady, phase]);
  const introUp = intro || introWanted;
  // A filter that lands counts as tried: the reminder and its badge are gone for good.
  useEffect(() => {
    if (look === "none" || !tips || tips.tried) return;
    markFilterTip(tipStore(), FILTER_TRIED_KEY);
    setTips((t) => (t ? { ...t, tried: true } : t));
  }, [look, tips]);
  // Displaying the word tip does not acknowledge it.
  useEffect(() => {
    if (!tips || !showWordTip({ seen: tips.wordTipSeen, look, introOpen: introUp })) return;
    setWordTip(index);
  }, [tips, look, introUp, index]);
  const wordTipOn = wordTip === index && look !== "none" && !introUp && !sheet && phase === "ready";
  const dismissWordTip = (action: "word" | "filter") => {
    if (acknowledgeWordTip(tipStore(), wordTipOn, action)) setTips((t) => (t ? { ...t, wordTipSeen: true } : t));
    setWordTip(null);
  };
  const reminder = phase === "ready" && !!tips && showFilterReminder({ ...tips, introOpen: introUp, look });

  // ---------- Actions ----------

  const select = (to: number) => {
    if (state.current.phase !== "ready") return;
    const target = clampFilter(to);
    if (target === state.current.index) return;
    dismissWordTip("filter");
    state.current = { ...state.current, index: target };
    setIndex(target);
  };

  const record = async () => {
    if (busy.current || state.current.phase !== "ready" || sheet || introUp) return;
    busy.current = true;
    finished.current = false;
    setElapsed(0);
    setPhase("recording");
    try {
      await nativeCamera.startRecording({ maxSeconds: CAMERA_SECONDS });
      // The phone ends the clip at 5 seconds and says so; this only covers a phone that never does.
      safety.current = window.setTimeout(() => void finish(), CAMERA_SECONDS * 1000 + CAMERA_FINISH_GRACE_MS);
    } catch (error) {
      console.warn("[native-camera] recording could not start", error);
      busy.current = false;
      setPhase("ready");
      newToastApi("The video couldn't start recording. Tap record to try again.");
    }
  };

  const flip = async () => {
    if (flipping || state.current.phase !== "ready") return;
    setFlipping(true);
    try {
      setFacing((await nativeCamera.flip()).facing);
    } catch (error) {
      console.warn("[native-camera] the camera could not be switched", error);
    } finally {
      setFlipping(false);
    }
  };

  const cancel = async () => {
    if (state.current.phase === "saving") return;
    window.clearTimeout(safety.current);
    finished.current = true;
    await stopNativeCamera();
    // /check-in relaunches the camera, so exit to where the check-in started.
    const session = readNewCheckIn();
    clearNewCheckIn();
    if (session?.returnToActivity) void navigate({ to: "/activity", replace: true });
    else if (session?.returnCrewId) void navigate({ to: "/crews/$groupId", params: { groupId: session.returnCrewId } });
    else void navigate({ to: "/home" });
  };

  // Swiping the camera itself moves one filter. Touch uses non-passive listeners so the phone never claims the drag.
  const swipe = useRef<{ x: number; y: number; locked: boolean; dead: boolean; lastX: number; lastT: number; v: number } | null>(null);
  const selectRef = useRef(select);
  selectRef.current = select;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      swipe.current = t && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, locked: false, dead: false, lastX: t.clientX, lastT: performance.now(), v: 0 } : null;
    };
    const moving = (e: TouchEvent) => {
      const t = e.touches[0];
      const s = swipe.current;
      if (!t || !s || s.dead) return;
      const dx = t.clientX - s.x;
      if (!s.locked) {
        if (Math.abs(dx) < 8 && Math.abs(t.clientY - s.y) < 8) return;
        if (Math.abs(t.clientY - s.y) > Math.abs(dx)) { s.dead = true; return; }
        s.locked = true;
      }
      const now = performance.now();
      if (now > s.lastT) { s.v = (t.clientX - s.lastX) / (now - s.lastT); s.lastX = t.clientX; s.lastT = now; }
      if (e.cancelable) e.preventDefault();
    };
    const done = (e: TouchEvent) => {
      const s = swipe.current;
      swipe.current = null;
      const t = e.changedTouches[0];
      if (!s || !s.locked || !t) return;
      selectRef.current(swipeFilter({ index: state.current.index, dx: t.clientX - s.x, width: el.clientWidth, velocity: s.v }));
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", moving, { passive: false });
    el.addEventListener("touchend", done);
    el.addEventListener("touchcancel", done);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", moving);
      el.removeEventListener("touchend", done);
      el.removeEventListener("touchcancel", done);
    };
  }, []);

  const pill = cameraPill({ look, word, recording, elapsed });
  const colors = wordColors(sampled);
  const shownColor = lookColor(look, color, colorChosen);
  const pillClass = "flex h-9 min-w-0 max-w-full items-center rounded-full bg-[var(--new-camera-control)] px-3.5 text-[15px] font-bold text-[var(--new-white)]";

  return <div data-testid="native-camera" className={`redesign-step3 fixed inset-0 overflow-hidden text-[var(--new-white)] ${live ? "bg-transparent" : "bg-[var(--new-camera)]"}`}>
    <div ref={stage} className="absolute inset-0 touch-none select-none" />
    <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 25%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.55) 100%)" }} />

    {phase === "starting" && <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-white/80" />
    </div>}

    {phase === "denied" && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8">
      <p className="max-w-[280px] text-center text-[15px] text-white/80">Pactara needs the camera to record your check-in. Turn it on in Settings, then come back.</p>
      <Button variant="ghost" onClick={() => { window.location.href = "app-settings:"; }}
        className="h-11 rounded-full bg-[var(--new-white)] px-5 text-[15px] font-bold text-[var(--new-ink)] hover:bg-[var(--new-white)] hover:text-[var(--new-ink)]">Open Settings</Button>
    </div>}

    <div className="absolute inset-x-0 top-0 pt-[calc(max(env(safe-area-inset-top),54px)+4px)]">
      <div className="flex items-center justify-between gap-2 px-3">
        <Button variant="ghost" size="icon" onClick={() => void cancel()} disabled={phase === "saving"} aria-label="Cancel" className={CONTROL}><X className="!size-5" /></Button>
        <div className="flex min-w-0 flex-1 justify-center">
          {pill.kind === "word" ? <div className="relative flex min-w-0 max-w-full">
            <Button variant="ghost" disabled={phase !== "ready"} onClick={() => { dismissWordTip("word"); setSheet(true); }} aria-label={`Change the word, now ${word || "empty"}`}
              className={`h-9 min-w-0 max-w-full gap-1.5 rounded-full bg-[var(--new-camera-control)] px-3.5 text-[14px] font-bold tracking-[.04em] text-[var(--new-white)] backdrop-blur-md hover:bg-[var(--new-camera-control)] hover:text-[var(--new-white)] disabled:opacity-100 ${wordTipOn ? "shadow-[0_0_0_3px_#FFFFFF,0_0_0_6px_rgba(124,58,237,.7)]" : ""}`}>
              <Pencil className="!size-[14px] shrink-0" /><span className="truncate">{pill.text}</span></Button>
            {wordTipOn && <div role="status" data-testid="word-tip" className="pointer-events-none absolute left-1/2 top-full z-10 mt-[16px] -translate-x-1/2 whitespace-nowrap rounded-[14px] bg-[var(--new-white)] px-3.5 py-2.5 text-[14px] font-bold text-[var(--new-ink)] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
              <span aria-hidden className="absolute left-1/2 top-[-5px] h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-[var(--new-white)]" />
              Tap to change the word
            </div>}
          </div> : <span className={pillClass} aria-live={pill.kind === "recording" ? "polite" : undefined}><span className="truncate">{pill.text}</span></span>}
        </div>
        <Button variant="ghost" size="icon" onClick={() => void flip()} disabled={phase !== "ready" || flipping} aria-label="Switch camera" className={CONTROL}><SwitchCamera className="!size-5" /></Button>
      </div>
      {alreadyIn && !recording && <p className="mx-4 mt-3 rounded-[12px] bg-[var(--new-camera-control)] px-[14px] py-[10px] text-center text-[14px] text-[var(--new-white)]">You're already in today. This check-in won't add to your streak.</p>}
    </div>

    {live && <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center pb-[calc(env(safe-area-inset-bottom)+98px)]">
      {attachment && !recording && <span className="mx-4 mb-4 flex max-w-[calc(100%-32px)] items-center gap-2 rounded-full bg-[var(--new-camera-plan)] px-3.5 py-2 text-[14px] font-bold"><Dumbbell size={17} /><span className="truncate">{attachment}</span></span>}
      {reminder && <div className="mb-[14px] flex justify-center">
        <div role="status" data-testid="filter-reminder" className="relative rounded-[14px] bg-[var(--new-white)] px-3.5 py-2.5 text-[14px] font-bold text-[var(--new-ink)] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
          ← Swipe to try a filter
          <span aria-hidden className="absolute bottom-[-5px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] bg-[var(--new-white)]" />
        </div>
      </div>}
      <NativeCameraRow filters={DAY_LOOKS} index={index} stills={stills} disabled={phase !== "ready"} badgeKey={reminder ? "solid" : null}
        recording={recording} share={recordingShare(elapsed)} secondsLeft={secondsLeft(elapsed)} busy={phase !== "ready"}
        onSelect={select} onRecord={() => void record()} />
    </div>}

    <YourWordSheet open={sheet} onOpenChange={(open) => { setSheet(open); if (!open && !word.trim()) setWord(picked.word || DEFAULT_WORD); }}
      pickedFrom={picked.pickedFrom} word={word} onWord={setWord} colors={colors} shownColor={shownColor}
      onColor={(c) => { setColor(c); setColorChosen(true); }} onType={() => editor.show(() => setSheet(false))} />

    <WordEditor open={editor.open} inputRef={editor.inputRef} word={word} color={shownColor} fallbackWord={picked.word || DEFAULT_WORD} colors={colors}
      onClose={(result) => { editor.hide(); setWord(result.word); if (result.colorPicked) { setColor(result.color); setColorChosen(true); } }} />

    <FilterIntroSheet open={intro} onClose={() => setIntro(false)} before={cards.before} after={cards.after} word={word}
      onTry={() => { setIntro(false); select(SOLID_INDEX); }} />
  </div>;
}
