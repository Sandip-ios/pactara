import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ChevronDown, ChevronUp, Ellipsis, RotateCcw } from "lucide-react";
import { NewSheet, NewSheetIcon, NewSheetRow } from "@/components/redesign/NewSheet";
import { GOAL_PHOTO, photoUrl, photoX, type SetupAnswers } from "@/lib/plan-setup-flow";
import { isPactaraArt } from "@/lib/pactara-art";
import { NO_SAFE_MEALS, resultTitle } from "@/lib/quiz/quiz-flow";
import { mealPhoto, mealThumb } from "@/lib/quiz/quiz-photos";
import type { QuizExercise, QuizMeal, QuizMealDay, QuizMeals, QuizWeek, QuizWorkouts } from "@/lib/quiz/quiz-types";
import type { Device } from "@/lib/quiz/quiz-visitor";
import { QuizLogo } from "./QuizLogo";

export type ResultTab = "workouts" | "meals";
/** What is open on the page, kept while the Android screens show. */
export type ResultView = { tab: ResultTab; open: string[] };
/** Keeps faces in the picture when a goal photo is cropped wide. */
const FACE_Y = 18;
type Opener = { isOpen: (key: string) => boolean; toggle: (key: string) => void };

export function QuizResult({ name, answers, week, device, view, onView, onTab, onSave, onAndroid, onChange, onStartOver }: {
  name: string; answers: SetupAnswers; week: QuizWeek; device: Device; view: ResultView; onView: (v: ResultView) => void;
  onTab: (t: ResultTab) => void; onSave: () => void; onAndroid: () => void; onChange: () => void; onStartOver: () => void;
}) {
  const [menu, setMenu] = useState(false);
  const id = useId();
  const tabs = useRef<Record<ResultTab, HTMLButtonElement | null>>({ workouts: null, meals: null });
  const both = answers.want === "both";
  const tab: ResultTab = both ? view.tab : answers.want === "meals" ? "meals" : "workouts";
  const nothing = !week.workouts && !week.meals;
  const opener: Opener = {
    isOpen: (key) => view.open.includes(key),
    toggle: (key) => onView({ ...view, open: view.open.includes(key) ? view.open.filter((k) => k !== key) : [...view.open, key] }),
  };
  const pick = (t: ResultTab) => { if (t === tab) return; onView({ ...view, tab: t }); onTab(t); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: ResultTab = tab === "workouts" ? "meals" : "workouts";
    pick(next);
    tabs.current[next]?.focus();
  };
  const goalPhoto = GOAL_PHOTO[answers.goal ?? "muscle"];
  const photos = [
    ...(week.workouts ? [{ src: photoUrl(week.workouts.photo), x: photoX(week.workouts.photo), y: week.workouts.photo === "band" ? 50 : FACE_Y }] : nothing ? [{ src: photoUrl(goalPhoto), x: photoX(goalPhoto), y: FACE_Y }] : []),
    ...(week.meals?.photo ? [{ src: mealPhoto(week.meals.photo), x: 50, y: 50 }] : []),
  ];
  const meals = week.meals ? <Meals meals={week.meals} {...opener} /> : <div className="qz-none"><p>{NO_SAFE_MEALS}</p><button type="button" className="qz-text" onClick={onChange}>Change my answers</button></div>;

  return <div className="qz-light">
    <div className="qz-col">
      <header className="qz-hero">
        <div className="qz-pair" aria-hidden="true">{photos.map((p) => <img key={p.src} src={p.src} alt="" fetchPriority="high" style={{ objectPosition: `${p.x}% ${p.y}%` }} />)}</div>
        <div className="qz-top"><QuizLogo /><button type="button" className="qz-more" aria-label="More" aria-haspopup="dialog" onClick={() => setMenu(true)}><Ellipsis aria-hidden="true" /></button></div>
        <div className="qz-hero-copy">{nothing ? <h1 className="small">{NO_SAFE_MEALS}</h1> : <><h1>{resultTitle(name)}</h1><p>Picked for your goal and your week.</p></>}</div>
      </header>
      <main className="qz-week">
        {nothing ? <button type="button" className="qz-primary" onClick={onChange}>Change my answers</button> : both ? <>
          <div className="qz-tabs" role="tablist" aria-label="Your plan" onKeyDown={onKey}>
            {(["workouts", "meals"] as const).map((t) => <button key={t} ref={(el) => { tabs.current[t] = el; }} type="button" role="tab" id={`${id}-${t}`} aria-selected={tab === t} aria-controls={`${id}-panel`} tabIndex={tab === t ? 0 : -1} onClick={() => pick(t)}>{t === "workouts" ? "Workouts" : "Meals"}</button>)}
          </div>
          <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>{tab === "workouts" && week.workouts ? <Workouts workouts={week.workouts} {...opener} /> : meals}</div>
        </> : week.workouts ? <Workouts workouts={week.workouts} {...opener} /> : meals}
      </main>
      {nothing ? null : <footer className="qz-bar">
        {device === "android"
          ? <><button type="button" className="qz-primary" onClick={onAndroid}>Tell me when it's on Android</button><p>Pactara is only on iPhone right now</p></>
          : <><button type="button" className="qz-primary" onClick={onSave}>Save my plan</button>
            {device === "unknown" ? <button type="button" className="qz-text" onClick={onAndroid}>On Android?</button> : null}</>}
      </footer>}
    </div>
    <NewSheet open={menu} onOpenChange={setMenu} title="Your plan" compact contentClassName="ph-no-capture">
      <NewSheetRow title="Start over" subtitle="Clears your answers and this plan" leading={<NewSheetIcon><RotateCcw /></NewSheetIcon>} onClick={() => { setMenu(false); onStartOver(); }} />
    </NewSheet>
  </div>;
}

function Head({ title, meta, note }: { title: string; meta: string; note?: string | null }) {
  return <><h2>{title}</h2><p className="qz-meta">{meta}<br />Here's your first week.</p>{note ? <p className="qz-days-note">{note}</p> : null}</>;
}
function Chevron({ open }: { open: boolean }) { return open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />; }

/* --------------------------------- workouts -------------------------------- */

const exercises = (n: number) => `${n} ${n === 1 ? "exercise" : "exercises"}`;
function Workouts({ workouts, isOpen, toggle }: { workouts: QuizWorkouts } & Opener) {
  return <>
    <Head title={workouts.title} meta={workouts.meta} note={workouts.note} />
    {workouts.days.map((d, i) => {
      const key = `w${i}`;
      const open = isOpen(key);
      return <section key={key} className="qz-card" aria-label={`Day ${i + 1}, ${d.title}`}>
        <h3><button type="button" className="qz-day" aria-expanded={open} onClick={() => toggle(key)}>
          <span className="qz-day-name"><small>Day {i + 1}</small><strong>{d.title}</strong></span><u>{exercises(d.count)}</u><Chevron open={open} />
        </button></h3>
        {open ? d.groups.map((g, gi) => <div key={gi}>
          {g.label ? <h4 className="qz-group">{g.label}</h4> : null}
          {g.items.map((e, ei) => { const k = `${key}-${gi}-${ei}`; return <ExerciseItem key={k} exercise={e} open={isOpen(k)} onToggle={() => toggle(k)} />; })}
        </div>) : null}
      </section>;
    })}
  </>;
}
function ExerciseItem({ exercise: e, open, onToggle }: { exercise: QuizExercise; open: boolean; onToggle: () => void }) {
  return <Item open={open} onToggle={onToggle} big={<Drawing src={e.image} name={e.name} />} thumb={<img src={e.image} alt="" loading="lazy" decoding="async" width={60} height={60} />} title={e.name} sub={e.dose}>
    {e.plain ? <p>{e.plain}</p> : null}
    {e.steps.length ? <ol>{e.steps.map((s, i) => <li key={i}>{s}</li>)}</ol> : null}
  </Item>;
}

/**
 * Fills the panel like the design when nothing of the drawing is lost that
 * way (someone lying down); a standing figure is shown whole on the drawing's
 * own background, so no head or feet are cut off.
 */
function Drawing({ src, name }: { src: string; name: string }) {
  const [look, setLook] = useState<{ fit: "cover" | "contain"; bg: string } | null>(null);
  const measure = (img: HTMLImageElement) => {
    const fallback = { fit: "contain" as const, bg: "#D8F1FD" };
    try {
      const n = 48;
      const c = document.createElement("canvas");
      c.width = n; c.height = n;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx || !img.clientWidth) { setLook(fallback); return; }
      ctx.drawImage(img, 0, 0, n, n);
      const px = ctx.getImageData(0, 0, n, n).data;
      const at = (x: number, y: number) => { const i = (y * n + x) * 4; return [px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0] as const; };
      const [r, g, b] = at(1, 1);
      const cut = Math.max(0, Math.ceil(((1 - img.clientHeight / img.clientWidth) / 2) * n));
      let drawn = false;
      for (let y = 0; y < n && !drawn; y++) {
        if (y >= cut && y < n - cut) continue;
        for (let x = 0; x < n; x++) { const [r2, g2, b2] = at(x, y); if (Math.abs(r - r2) + Math.abs(g - g2) + Math.abs(b - b2) > 60) { drawn = true; break; } }
      }
      setLook({ fit: drawn || isPactaraArt(src) ? "contain" : "cover", bg: `rgb(${r}, ${g}, ${b})` });
    } catch { setLook(fallback); }
  };
  return <span className="qz-drawing" style={look ? { background: look.bg } : undefined}>
    <img src={src} alt={`How to do ${name}`} onLoad={(e) => measure(e.currentTarget)} style={{ objectFit: look?.fit ?? "contain", opacity: look ? 1 : 0 }} />
  </span>;
}

/** One exercise or meal: a row that turns into a big picture with everything under it. One button either way, so focus stays put. */
function Item({ open, onToggle, big, thumb, label, title, sub, meal = false, children }: {
  open: boolean; onToggle: () => void; big: ReactNode; thumb: ReactNode; label?: ReactNode; title: string; sub?: ReactNode; meal?: boolean; children: ReactNode;
}) {
  const id = useId();
  return <div className={`qz-item${open ? " open" : ""}`}>
    <button type="button" className={open ? "qz-big" : `qz-row${meal ? " meal" : ""}`} aria-expanded={open} aria-controls={id} onClick={onToggle}>
      {open ? big : thumb}
      <span className="qz-item-name">{label ? <small className="qz-slot">{label}</small> : null}<strong>{title}</strong>{sub ? <small>{sub}</small> : null}</span>
      {open ? null : <ChevronDown aria-hidden="true" />}
    </button>
    <div id={id} hidden={!open} className="qz-detail">{open ? children : null}</div>
  </div>;
}

/* ---------------------------------- meals ---------------------------------- */

/** A closed day shows each sitting's main dish; "3 and snacks" its first three photos. */
const dayPhotos = (d: QuizMealDay) => (d.sittings ? d.sittings.flatMap((s) => d.meals[s.items[0] ?? -1] ?? []) : d.meals).filter((m) => m.photo).slice(0, 3);
function Meals({ meals, isOpen, toggle }: { meals: QuizMeals } & Opener) {
  return <>
    <Head title={meals.title} meta={meals.meta} />
    {meals.days.map((d, i) => {
      const key = `m${i}`;
      const open = isOpen(key);
      const row = (m: QuizMeal | undefined, mi: number) => { const k = `${key}-${mi}`; return m ? <MealItem key={k} meal={m} open={isOpen(k)} onToggle={() => toggle(k)} /> : null; };
      return <section key={key} className="qz-card" aria-label={`Day ${i + 1} meals`}>
        <h3><button type="button" className="qz-day" aria-expanded={open} onClick={() => toggle(key)}>
          <span className="qz-day-name"><strong>Day {i + 1}</strong><u>{d.line}</u></span>
          {open ? null : <span className={`qz-thumbs${d.sittings ? " mains" : ""}`} aria-hidden="true">{dayPhotos(d).map((m, k) => <img key={k} src={mealThumb(m.photo!)} alt="" loading="lazy" decoding="async" width={40} height={40} />)}</span>}
          <Chevron open={open} />
        </button></h3>
        {!open ? null : d.sittings ? d.sittings.map((s) => <div key={s.name} className="qz-sitting">
          <h4><span>{s.name}</span><small>{s.count}</small></h4>
          {s.items.map((mi) => row(d.meals[mi], mi))}
        </div>) : d.meals.map(row)}
      </section>;
    })}
    <p className="qz-note">Have a food allergy? Check the label on everything you buy. These meals are general ideas, not medical advice.</p>
  </>;
}
function Contains({ meal: m }: { meal: QuizMeal }) {
  const lines = [...(m.coconut ? ["Contains coconut"] : []), ...(m.contains ? [m.contains] : [])];
  return lines.length ? <span className="qz-contains">{lines.map((l) => <span key={l}>{l}</span>)}</span> : null;
}
function MealItem({ meal: m, open, onToggle }: { meal: QuizMeal; open: boolean; onToggle: () => void }) {
  const label = [m.slot, m.leftovers ? "Leftovers" : null, m.time].filter(Boolean).join(" · ");
  const emoji = <span className="qz-emoji" aria-hidden="true">{m.emoji}</span>;
  // Plain fruit has no recipe, so there is nothing to open.
  if (!m.ingredients.length) return <div className="qz-item"><div className="qz-row meal">{emoji}<span className="qz-item-name"><small className="qz-slot">{label}</small><strong>{m.name}</strong><Contains meal={m} /></span></div></div>;
  return <Item meal open={open} onToggle={onToggle} title={m.name} label={label} sub={m.coconut || m.contains ? <Contains meal={m} /> : null}
    big={m.photo ? <img className="qz-meal-photo" src={mealPhoto(m.photo)} alt="" /> : emoji}
    thumb={m.photo ? <img src={mealThumb(m.photo)} alt="" loading="lazy" decoding="async" width={72} height={72} /> : emoji}>
    <h4>Ingredients{m.servings ? <span> · {m.servings}</span> : null}</h4>
    <ul>{m.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul>
    <h4>Steps</h4>
    <ol>{m.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
    {m.labelChecks.map((x, i) => <p key={i} className="qz-label-check"><b>Label check:</b> {x}</p>)}
  </Item>;
}
