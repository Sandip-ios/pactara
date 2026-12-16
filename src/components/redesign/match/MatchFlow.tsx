import "./match.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronLeft, Settings, X } from "lucide-react";
import { NewSheetButton, NewSheetCheckbox, NewSheetRadio } from "../NewSheet";
import { newToast as toast } from "../new-toast";
import { MatchDeck } from "./MatchDeck";
import { RoundButton } from "./MatchBits";
import { MATCH_SETUP_KEY, localDay, useMatchHistory, useMatchSetup, useUserId } from "./useMatchData";
import { useExerciseMap } from "@/lib/exercise-library";
import { saveMatchSetup } from "@/lib/match.functions";
import { loadDeck, saveDeck, type DeckState } from "@/lib/match-deck-state";
import { trackMatch } from "@/lib/workout-analytics";
import {
  EQUIPMENT_CHOICES,
  FOCUSES,
  GOAL_CHOICES,
  LEVEL_CHOICES,
  TIME_CHOICES,
  buildMatches,
  equipmentLabel,
  focusTitle,
  levelLabel,
  timeNote,
  pickerFocus,
  toggleFocus,
  type FocusKey,
  type MatchMinutes,
  type MatchSetup,
} from "@/lib/workout-match";

export type MatchStep = "setup" | "focus" | "time" | "deck";
const INK = "#1C1917";
const MUTED = "#57534E";
const PURPLE = "#7C3AED";
const FONT = "Inter, system-ui, sans-serif";
const DEFAULT_SETUP: MatchSetup = { equipment: [], level: "beginner", goal: "muscle", minutes: null };

export function MatchFlow({ step, focusParam, edit }: { step: MatchStep | null; focusParam: FocusKey[]; edit: boolean }) {
  const navigate = useNavigate();
  const userId = useUserId();
  const setupQ = useMatchSetup();
  const historyQ = useMatchHistory();
  const { data: lib, map } = useExerciseMap();
  const [deck, setDeck] = useState<DeckState | null>(null);
  const [loading, setLoading] = useState<null | { focus: FocusKey[]; minutes: MatchMinutes }>(null);
  const today = localDay();
  const go = (s: MatchStep, extra: { focus?: FocusKey[]; edit?: boolean } = {}, replace = false) =>
    void navigate({ to: "/match", search: { step: s, ...(extra.focus?.length ? { focus: extra.focus.join(",") } : {}), ...(extra.edit ? { edit: "1" } : {}) }, replace });

  // Today's deck resumes from this device.
  const current = deck ?? (userId ? loadDeck(userId, today) : null);

  // First screen: setup the first time, today's deck when there is one, else the focus picker.
  const ready = !!userId && !setupQ.isLoading;
  useEffect(() => {
    if (!ready || step) return;
    if (!setupQ.data) go("setup", {}, true);
    else if (loadDeck(userId!, today)) go("deck", {}, true);
    else go("focus", {}, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, step]);

  const close = () => void navigate({ to: "/home" });
  const setup = setupQ.data ?? null;

  if (!ready || !step) return <div className="fixed inset-0" style={{ background: "#FFFFFF" }} />;
  if (loading) return <MatchLoading focus={loading.focus} minutes={loading.minutes} setup={setup ?? DEFAULT_SETUP} />;

  if (step === "setup") {
    return <SetupSteps initial={setup ?? DEFAULT_SETUP} editing={edit || !!setup} onClose={() => (setup ? window.history.back() : close())} onDone={(focus) => go("focus", { focus: focus.length ? focus : current?.focus ?? [] }, true)} />;
  }
  if (!setup) return <Navigate to="/match" search={{ step: "setup" }} replace />;
  if (step === "focus") {
    return <FocusStep initial={focusParam.length ? focusParam : current?.focus ?? []} onClose={close} onSettings={() => go("setup", { edit: true })} onNext={(f) => go("time", { focus: f })} />;
  }
  if (step === "time") {
    if (!focusParam.length) return <Navigate to="/match" search={{ step: "focus" }} replace />;
    return (
      <TimeStep
        focus={focusParam}
        setup={setup}
        lib={lib ?? []}
        onBack={() => window.history.back()}
        onFind={(minutes) => {
          if (!userId || !lib?.length) return;
          setLoading({ focus: focusParam, minutes });
          const started = Date.now();
          const res = buildMatches({ focus: focusParam, equipment: setup.equipment, level: setup.level, goal: setup.goal, minutes, library: lib, history: historyQ.data ?? [], today });
          // Preload (and decode) the first two cards' images so the deck opens with no blank tiles.
          const loads: Promise<unknown>[] = [];
          for (const w of res.workouts.slice(0, 2)) for (const m of [...w.moves, ...w.warmup]) {
            const ex = map.get(m.exerciseId);
            for (const src of [ex?.imageStart, ex?.imagePeak]) if (src) {
              const img = new Image();
              img.src = src;
              loads.push(img.decode().catch(() => undefined));
            }
          }
          const ready = Promise.race([Promise.all(loads), new Promise((r) => window.setTimeout(r, 8000))]);
          const next: DeckState = { day: today, focus: focusParam, minutes, workouts: res.workouts, reason: res.reason, pos: 0, decisions: [] };
          saveDeck(userId, next);
          const minWait = new Promise((r) => window.setTimeout(r, Math.max(0, 2500 - (Date.now() - started))));
          void Promise.all([ready, minWait]).then(() => {
            setDeck(next);
            setLoading(null);
            go("deck", {}, true);
          });
        }}
      />
    );
  }
  // deck
  if (!current) return <Navigate to="/match" search={{ step: "focus" }} replace />;
  return (
    <MatchDeck
      deck={current}
      setup={setup}
      userId={userId!}
      onChange={(d) => {
        setDeck(d);
        saveDeck(userId, d);
      }}
      onClose={close}
      onSettings={() => go("setup", { edit: true })}
      onAnotherFocus={() => go("focus")}
    />
  );
}

function TopBar({ left, right, progress }: { left: React.ReactNode; right?: React.ReactNode; progress?: number }) {
  return (
    <div className="shrink-0 px-4 pt-new-top">
      <div className="flex h-11 items-center justify-between">
        {left}
        {right ?? <span className="w-11" />}
      </div>
      {progress != null && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full" style={{ background: "#EDE9FE" }}>
          <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${Math.round(progress * 100)}%`, background: PURPLE }} />
        </div>
      )}
    </div>
  );
}
function Screen({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="fixed inset-0 flex flex-col bg-white" style={{ color: INK, fontFamily: FONT }}>
      {children}
      <div className="shrink-0 px-5 pt-2" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>{footer}</div>
    </div>
  );
}
function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="px-5 pt-5">
      <h1 className="m-0 text-[26px] font-extrabold leading-[1.15] tracking-[-0.4px]">{title}</h1>
      {subtitle && <p className="mt-1.5 text-[15px]" style={{ color: MUTED }}>{subtitle}</p>}
    </div>
  );
}
function ChoiceRow({ title, subtitle, trailing, onClick, selected }: { title: string; subtitle?: string | undefined; trailing: React.ReactNode; onClick: () => void; selected: boolean }) {
  return (
    <button type="button" role="checkbox" aria-checked={selected} onClick={onClick} className="flex min-h-[64px] w-full items-center gap-3 rounded-[16px] border px-4 py-3 text-left" style={{ borderColor: selected ? PURPLE : "#E7E3DE", background: selected ? "#F5F0FF" : "#FFFFFF" }}>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-bold">{title}</span>
        {subtitle && <span className="mt-0.5 block text-[13px]" style={{ color: MUTED }}>{subtitle}</span>}
      </span>
      {trailing}
    </button>
  );
}

function SetupSteps({ initial, editing, onClose, onDone }: { initial: MatchSetup; editing: boolean; onClose: () => void; onDone: (focus: FocusKey[]) => void }) {
  const qc = useQueryClient();
  const saveFn = useServerFn(saveMatchSetup);
  const [i, setI] = useState(0);
  const [s, setS] = useState<MatchSetup>(initial);
  const [busy, setBusy] = useState(false);
  const finish = async (final: MatchSetup) => {
    if (busy) return;
    setBusy(true);
    try {
      const saved = await saveFn({ data: final });
      qc.setQueryData(MATCH_SETUP_KEY, saved);
      trackMatch("match_setup_completed", { equipment: final.equipment, level: final.level, goal: final.goal, editing });
      onDone([]);
    } catch (e) {
      console.error("[match] setup save failed", e);
      toast("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const next = () => (i < 2 ? setI(i + 1) : void finish(s));
  const back = () => (i > 0 ? setI(i - 1) : onClose());
  const titles = ["What equipment do you have?", "How experienced are you?", "What's your main goal?"];
  return (
    <Screen footer={<NewSheetButton onClick={next} disabled={busy}>{i < 2 ? "Continue" : busy ? "Saving…" : "Continue"}</NewSheetButton>}>
      <TopBar
        progress={(i + 1) / 3}
        left={<RoundButton label="Back" onClick={back}><ChevronLeft size={24} /></RoundButton>}
        right={<button type="button" onClick={next} className="h-11 px-2 text-[15px] font-bold" style={{ color: MUTED }}>Skip</button>}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Heading title={titles[i]!} subtitle={i === 0 ? "Pick all that apply. Bodyweight moves are always in." : undefined} />
        <div className="flex flex-col gap-2.5 px-5 pb-6 pt-5">
          {i === 0 &&
            EQUIPMENT_CHOICES.map((c) => {
              const on = c.key === "bodyweight" ? s.equipment.includes("bodyweight") || s.equipment.length === 0 : s.equipment.includes(c.key);
              const toggle = () =>
                setS((p) => {
                  if (c.key === "bodyweight") return { ...p, equipment: on ? p.equipment.filter((e) => e !== "bodyweight") : ["bodyweight"] };
                  const rest = p.equipment.filter((e) => e !== "bodyweight");
                  return { ...p, equipment: rest.includes(c.key) ? rest.filter((e) => e !== c.key) : [...rest, c.key] };
                });
              return <ChoiceRow key={c.key} title={c.title} subtitle={c.subtitle} selected={on} onClick={toggle} trailing={<NewSheetCheckbox checked={on} />} />;
            })}
          {i === 1 && LEVEL_CHOICES.map((c) => <ChoiceRow key={c.key} title={c.title} selected={s.level === c.key} onClick={() => setS((p) => ({ ...p, level: c.key }))} trailing={<NewSheetRadio checked={s.level === c.key} />} />)}
          {i === 2 && GOAL_CHOICES.map((c) => <ChoiceRow key={c.key} title={c.title} subtitle={c.subtitle} selected={s.goal === c.key} onClick={() => setS((p) => ({ ...p, goal: c.key }))} trailing={<NewSheetRadio checked={s.goal === c.key} />} />)}
        </div>
      </div>
    </Screen>
  );
}

function FocusStep({ initial, onClose, onSettings, onNext }: { initial: FocusKey[]; onClose: () => void; onSettings: () => void; onNext: (f: FocusKey[]) => void }) {
  const [picked, setPicked] = useState<FocusKey[]>(() => pickerFocus(initial));
  return (
    <Screen
      footer={
        <NewSheetButton disabled={!picked.length} onClick={() => { trackMatch("match_focus_picked", { focus: picked }); onNext(picked); }}>
          Next
        </NewSheetButton>
      }
    >
      <TopBar left={<RoundButton label="Close" onClick={onClose}><X size={22} /></RoundButton>} right={<RoundButton label="Edit your setup" onClick={onSettings}><Settings size={20} /></RoundButton>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Heading title="What are you training today?" subtitle="Pick all that apply." />
        <div className="grid grid-cols-2 gap-2.5 px-5 pb-6 pt-5">
          {FOCUSES.map((f) => {
            const on = picked.includes(f.key);
            return (
              <button key={f.key} type="button" role="checkbox" aria-checked={on} onClick={() => setPicked((p) => toggleFocus(p, f.key))} className="relative flex min-h-[84px] flex-col justify-end rounded-[18px] border p-3.5 text-left" style={{ borderColor: on ? PURPLE : "#E7E3DE", background: on ? "#F5F0FF" : "#FFFFFF" }}>
                <span className="absolute right-3 top-3"><NewSheetCheckbox checked={on} /></span>
                <span className="pr-8 text-[17px] font-extrabold leading-tight">{f.title}</span>
                <span className="mt-1 text-[12px] leading-[1.3]" style={{ color: MUTED }}>{f.subtitle}</span>
              </button>
            );
          })}
        </div>
      </div>
    </Screen>
  );
}

function TimeStep({ focus, setup, lib, onBack, onFind }: { focus: FocusKey[]; setup: MatchSetup; lib: Parameters<typeof timeNote>[0]["library"]; onBack: () => void; onFind: (m: MatchMinutes) => void }) {
  const [minutes, setMinutes] = useState<MatchMinutes>(setup.minutes ?? 45);
  const qc = useQueryClient();
  const saveFn = useServerFn(saveMatchSetup);
  const note = useMemo(() => (lib.length ? timeNote({ focus, equipment: setup.equipment, level: setup.level, library: lib }, minutes) : null), [focus, setup, lib, minutes]);
  const find = () => {
    trackMatch("match_time_picked", { minutes, focus });
    if (setup.minutes !== minutes) {
      const next = { ...setup, minutes };
      qc.setQueryData(MATCH_SETUP_KEY, next);
      void saveFn({ data: next }).catch(() => {});
    }
    onFind(minutes);
  };
  return (
    <Screen footer={<NewSheetButton onClick={find} disabled={!lib.length}>Find my matches</NewSheetButton>}>
      <TopBar left={<RoundButton label="Back" onClick={onBack}><ChevronLeft size={24} /></RoundButton>} />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Heading title="How much time do you have?" subtitle={`For ${focusTitle(focus)} today.`} />
        <div className="flex flex-col gap-2.5 px-5 pt-5">
          {TIME_CHOICES.map((t) => <ChoiceRow key={t.key} title={t.title} subtitle={t.subtitle} selected={minutes === t.key} onClick={() => setMinutes(t.key)} trailing={<NewSheetRadio checked={minutes === t.key} />} />)}
        </div>
        {note && <p className="mx-5 mt-4 rounded-[14px] px-4 py-3 text-[14px] leading-[1.4]" style={{ background: "#FEF3C7", color: "#92400E" }}>{note}</p>}
      </div>
    </Screen>
  );
}

function MatchLoading({ focus, minutes, setup }: { focus: FocusKey[]; minutes: MatchMinutes; setup: MatchSetup }) {
  const [ticks, setTicks] = useState(0);
  const timer = useRef<number[]>([]);
  useEffect(() => {
    timer.current = [1, 2, 3, 4].map((n) => window.setTimeout(() => setTicks(n), 350 + (n - 1) * 600));
    return () => timer.current.forEach((t) => window.clearTimeout(t));
  }, []);
  const lines = [equipmentLabel(setup.equipment), `${levelLabel(setup.level)} moves`, "Covering every part", `Fitting it into ${minutes === 60 ? "60+" : minutes} min`];
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-white px-8" style={{ color: INK, fontFamily: FONT }} role="status" aria-live="polite">
      <div className="relative h-[150px] w-[120px]" aria-hidden>
        {["match-fan-l", "match-fan-r", ""].map((cls, i) => (
          <div key={i} className={`absolute inset-0 rounded-[18px] bg-white ${cls}`} style={{ boxShadow: "0 8px 24px rgba(20,18,24,.16)", border: "1px solid #F0EDE9" }}>
            <div className="m-2 grid grid-cols-3 gap-1">
              {Array.from({ length: 6 }, (_, k) => <span key={k} className="aspect-square rounded-[5px]" style={{ background: k % 2 ? "#EDE9FE" : "#DDD6FE" }} />)}
            </div>
            <div className="mx-2 mt-2 h-2 w-16 rounded-full bg-[#E7E3DE]" />
            <div className="mx-2 mt-1.5 h-2 w-10 rounded-full bg-[#F0EDE9]" />
          </div>
        ))}
      </div>
      <h1 className="mt-10 text-[24px] font-extrabold">Finding your matches…</h1>
      <p className="mt-1 text-[15px]" style={{ color: MUTED }}>Building complete {focusTitle(focus)} workouts</p>
      <ul className="mt-7 flex w-full max-w-[280px] flex-col gap-3">
        {lines.map((l, i) => (
          <li key={l} className="flex items-center gap-3 text-[15px] font-semibold" style={{ color: i < ticks ? INK : "#A8A29E" }}>
            <span className={`flex h-6 w-6 items-center justify-center rounded-full ${i < ticks ? "match-tick" : ""}`} style={{ background: i < ticks ? "#16A34A" : "#F0EDE9", color: "#FFFFFF" }}>
              {i < ticks && <Check size={15} strokeWidth={3} />}
            </span>
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}

