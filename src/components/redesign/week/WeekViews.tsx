import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, ChevronUp, Dumbbell, Moon, Play, Utensils } from "lucide-react";
import { mealLayout, showMoreLabel, WEEK_ERROR, type WeekMeal } from "@/lib/week-plan";
import type { WeekDayView, WeekExercise, WeekHeader } from "@/lib/week-view";
import "./week.css";

/** Presentation only: the same page draws on /my-week and in the preview-only sample. */
export type WeekHandlers = {
  /** Start today's workout (or Resume the running one). */
  onStart: (day: WeekDayView) => void;
  onResume: () => void;
  /** The full workout view. */
  onView: (day: WeekDayView) => void;
  onExercise: (day: WeekDayView, exercise: WeekExercise) => void;
  onMeal: (day: WeekDayView, meal: WeekMeal) => void;
  /** "Feel like training?" on today's rest day. */
  onTrain: (day: WeekDayView) => void;
};

/** A calm height change when a day opens or closes (none with reduced motion, see week.css). */
function Grow({ open, children }: { open: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    setHeight(el.offsetHeight);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div className="wk-grow" data-open={open ? "" : undefined} style={height == null ? undefined : { height }}><div ref={inner}>{children}</div></div>;
}

const DateBlock = ({ day }: { day: WeekDayView }) => (
  <div className={`wk-date${day.isToday ? " today" : ""}`}><b>{day.dayLabel}</b><i>{day.dayNumber}</i></div>
);
const DonePill = () => <span className="wk-pill done"><Check size={14} strokeWidth={3} aria-hidden />Done</span>;
const isDone = (day: WeekDayView) => day.status === "done" || day.status === "checked";
const long = (title: string, at: number) => (title.length > at ? " long" : "");

function ClosedDay({ day, busy, onOpen, onStart }: { day: WeekDayView; busy: boolean; onOpen: () => void; onStart: () => void }) {
  if (day.kind === "workout") {
    return (
      <div className="wk-band" data-status={day.status ?? undefined}>
        {day.photo ? <div className="wk-band-photo" aria-hidden><img src={day.photo.src} alt="" loading="lazy" style={day.photo.band} /></div> : null}
        <button type="button" className="wk-tap" aria-expanded={false} aria-label={`${day.dayLabel} ${day.dayNumber}: ${day.title}`} onClick={onOpen} />
        <DateBlock day={day} />
        <div className="wk-band-text">
          <h2 className={long(day.title, 12).trim() || undefined}>{day.title}</h2>
          {day.line ? <p>{day.line}</p> : null}
        </div>
        <div className="wk-band-end">
          {isDone(day) ? <DonePill /> : day.status === "missed" ? <span className="wk-pill missed">Missed</span>
            : day.canPlay ? <button type="button" className="wk-play" disabled={busy} aria-label={`Start ${day.title}`} onClick={onStart}><Play size={18} fill="currentColor" aria-hidden /></button> : null}
        </div>
      </div>
    );
  }
  return (
    <div className="wk-rest">
      {day.expandable ? <button type="button" className="wk-tap" aria-expanded={false} aria-label={`${day.dayLabel} ${day.dayNumber}: ${day.title}`} onClick={onOpen} /> : null}
      <DateBlock day={day} />
      <h2>{day.title}</h2>
      {day.plates.length ? <div className="wk-plates" aria-hidden>{day.plates.map((src, i) => <img key={i} src={src} alt="" loading="lazy" />)}</div>
        : day.kind === "rest" ? <Moon className="wk-moon" size={24} aria-hidden /> : null}
    </div>
  );
}

function MealArt({ meal }: { meal: WeekMeal }) {
  return (
    <span className="wk-meal-art">
      {meal.photo ? <img src={meal.photo} alt="" loading="lazy" /> : <Utensils size={22} aria-hidden />}
    </span>
  );
}
const Eaten = () => <span className="wk-eaten" role="img" aria-label="Eaten"><Check size={16} strokeWidth={3} aria-hidden /></span>;

function MealRow({ meal, onTap }: { meal: WeekMeal; onTap: () => void }) {
  return (
    <button type="button" className="wk-meal-row" onClick={onTap}>
      <MealArt meal={meal} />
      <span className="wk-meal-text"><small>{meal.label}</small><b>{meal.name}</b></span>
      {meal.eaten ? <Eaten /> : <ChevronRight size={20} aria-hidden />}
    </button>
  );
}

/** The day's meals: photos for up to four, a list from five; snacks always as slim rows underneath. */
export function MealsBlock({ meals, onMeal }: { meals: WeekMeal[]; onMeal: (meal: WeekMeal) => void }) {
  const [allMains, setAllMains] = useState(false);
  const [allSnacks, setAllSnacks] = useState(false);
  const mains = meals.filter((m) => !m.snack);
  const snacks = meals.filter((m) => m.snack);
  const layout = mealLayout(mains.length, snacks.length);
  if (!meals.length) return null;
  const shownSnacks = allSnacks ? snacks : snacks.slice(0, layout.snacks);
  return (
    <div className="wk-meals">
      {layout.grid !== "none" && layout.grid !== "list" ? (
        <div className={`wk-meal-grid ${layout.grid}`}>
          {mains.map((m) => (
            <button key={m.key} type="button" className="wk-meal" onClick={() => onMeal(m)}>
              <span className="wk-meal-art">
                {m.photo ? <img src={m.photo} alt="" loading="lazy" /> : <Utensils size={26} aria-hidden />}
                {m.eaten ? <Eaten /> : null}
              </span>
              <small>{m.label}</small><b>{m.name}</b>
            </button>
          ))}
        </div>
      ) : null}
      {layout.grid === "list" ? (
        <div className="wk-meal-list">
          {(allMains ? mains : mains.slice(0, layout.mains)).map((m) => <MealRow key={m.key} meal={m} onTap={() => onMeal(m)} />)}
          {!allMains && layout.mainsMore ? <button type="button" className="wk-more" onClick={() => setAllMains(true)}>{showMoreLabel(layout.mainsMore)}</button> : null}
        </div>
      ) : null}
      {shownSnacks.length ? (
        <div className="wk-meal-list">
          {shownSnacks.map((m) => <MealRow key={m.key} meal={m} onTap={() => onMeal(m)} />)}
          {!allSnacks && layout.snacksMore ? <button type="button" className="wk-more" onClick={() => setAllSnacks(true)}>{showMoreLabel(layout.snacksMore)}</button> : null}
        </div>
      ) : null}
    </div>
  );
}

function OpenDay({ day, busy, onClose, h }: { day: WeekDayView; busy: boolean; onClose: () => void; h: WeekHandlers }) {
  if (day.kind === "workout" && day.hero) {
    const { button } = day.hero;
    const press = () => (button.action === "start" ? h.onStart(day) : button.action === "resume" ? h.onResume() : h.onView(day));
    return (
      <article className="wk-open" aria-label={`${day.dayLabel} ${day.dayNumber}: ${day.title}`}>
        <div className="wk-hero" data-status={day.status ?? undefined}>
          {day.photo ? <div className="wk-hero-photo" aria-hidden><img src={day.photo.src} alt="" style={day.photo.hero} /></div> : null}
          <button type="button" className="wk-tap" aria-label={`See ${day.title}`} onClick={() => h.onView(day)} />
          <div className="wk-hero-top">
            {isDone(day) ? <DonePill /> : day.status === "missed" ? <span className="wk-pill missed">Missed</span> : null}
            {day.isToday ? null : <button type="button" className="wk-collapse" aria-label="Close this day" aria-expanded onClick={onClose}><ChevronUp size={22} aria-hidden /></button>}
          </div>
          <div className="wk-hero-text">
            <p className="wk-eyebrow">{day.hero.eyebrow}</p>
            <h2 className={long(day.title, 10).trim() || undefined}>{day.title}</h2>
            {day.hero.line ? <p className="wk-hero-line">{day.hero.line}</p> : null}
            <button type="button" className={`wk-hero-btn ${button.tone}`} disabled={busy && button.action === "start"} onClick={press}>
              {button.action === "view" ? null : <Play size={16} fill="currentColor" aria-hidden />}{button.label}
            </button>
          </div>
        </div>
        {day.exercises ? (
          <section className="wk-sec" aria-label="Exercises">
            <div className="wk-sec-head">
              <h3>Exercises</h3>
              <button type="button" className="wk-see-all" onClick={() => h.onView(day)}>See all {day.exercises.length}<ChevronRight size={18} aria-hidden /></button>
            </div>
            <div className="wk-ex-row">
              {day.exercises.map((e, i) => {
                const body = <>
                  <span className={`wk-ex-art${e.image ? "" : " none"}`} style={e.image && e.bg ? { background: e.bg } : undefined}>
                    {e.image ? <img src={e.image} alt="" loading="lazy" /> : <Dumbbell size={30} aria-hidden />}
                  </span>
                  <b>{e.name}</b><small>{e.dose}</small>
                </>;
                return e.id ? <button key={`${e.id}-${i}`} type="button" className="wk-ex" onClick={() => h.onExercise(day, e)}>{body}</button> : <div key={`${e.name}-${i}`} className="wk-ex">{body}</div>;
              })}
            </div>
          </section>
        ) : null}
        {day.meals.length ? (
          <section className="wk-sec" aria-label="Meals">
            <div className="wk-sec-head"><h3>Meals</h3></div>
            <MealsBlock meals={day.meals} onMeal={(m) => h.onMeal(day, m)} />
          </section>
        ) : null}
      </article>
    );
  }
  const head = <>
    <DateBlock day={day} />
    <div><h2>{day.title}</h2>{day.rest?.next ? <p>{day.rest.next}</p> : null}</div>
    {day.isToday ? null : <ChevronUp size={22} aria-hidden />}
  </>;
  const train = day.rest?.train;
  return (
    <article className="wk-open rest" aria-label={`${day.dayLabel} ${day.dayNumber}: ${day.title}`}>
      {day.isToday ? <div className="wk-rest-head">{head}</div> : <button type="button" className="wk-rest-head" aria-expanded onClick={onClose}>{head}</button>}
      {train ? (
        <div className="wk-train">
          <span className="wk-train-art" aria-hidden style={train.photo ? { backgroundImage: `url(${train.photo.src})`, backgroundSize: train.photo.thumb.size, backgroundPosition: train.photo.thumb.position } : undefined} />
          <div><b>{train.title}</b><span>{train.line}</span></div>
          <button type="button" disabled={busy} onClick={() => h.onTrain(day)}><Play size={14} fill="currentColor" aria-hidden />{train.button}</button>
        </div>
      ) : null}
      <MealsBlock meals={day.meals} onMeal={(m) => h.onMeal(day, m)} />
    </article>
  );
}

export function WeekScreen({ header, days, open, error = false, busy = false, prev, next, top, scrollRef, onOpen, onBack, onChangePlan, onWeek, onRetry, handlers }: {
  header: WeekHeader;
  /** Null while the week loads: a skeleton with the same heights shows. */
  days: WeekDayView[] | null;
  open: string | null;
  error?: boolean;
  busy?: boolean;
  /** The week before and after; null at a limit (the arrow is dimmed, not hidden). */
  prev: string | null;
  next: string | null;
  /** Above the header (the sample's chips). */
  top?: ReactNode;
  scrollRef?: React.Ref<HTMLDivElement>;
  onOpen: (date: string | null) => void;
  onBack: () => void;
  onChangePlan: () => void;
  onWeek: (weekStart: string) => void;
  onRetry: () => void;
  handlers: WeekHandlers;
}) {
  return (
    <div ref={scrollRef} data-scroll-root className="wk-root">
      <div className="wk-wrap">
        <header className="wk-head pt-new-top">
          {top}
          <div className="wk-bar">
            <button type="button" className="wk-back" aria-label="Back" onClick={onBack}><ChevronLeft size={26} aria-hidden /></button>
            <h1>Your week</h1>
            <button type="button" className="wk-change" onClick={onChangePlan}>Change plan</button>
          </div>
          <div className="wk-range">
            <div><p className="wk-dates">{header.range}</p>{header.count ? <p className="wk-count">{header.count}</p> : null}</div>
            <div className="wk-arrows">
              <button type="button" className="wk-arrow" aria-label="Previous week" disabled={!prev} onClick={() => prev && onWeek(prev)}><ChevronLeft size={22} aria-hidden /></button>
              <button type="button" className="wk-arrow" aria-label="Next week" disabled={!next} onClick={() => next && onWeek(next)}><ChevronRight size={22} aria-hidden /></button>
            </div>
          </div>
          {header.segments.length ? <div className="wk-segs" role="img" aria-label={header.count ?? "Workouts this week"}>{header.segments.map((done, i) => <span key={i} data-done={done ? "" : undefined} />)}</div> : null}
        </header>
        {error ? (
          <div className="wk-error" role="alert"><p>{WEEK_ERROR.line}</p><button type="button" onClick={onRetry}>{WEEK_ERROR.button}</button></div>
        ) : days ? (
          <ol className="wk-days">
            {days.map((day) => (
              <li key={day.date}>
                <Grow open={open === day.date}>
                  {open === day.date && day.expandable
                    ? <OpenDay day={day} busy={busy} onClose={() => onOpen(null)} h={handlers} />
                    : <ClosedDay day={day} busy={busy} onOpen={() => onOpen(day.date)} onStart={() => handlers.onStart(day)} />}
                </Grow>
              </li>
            ))}
          </ol>
        ) : (
          <div className="wk-days" aria-busy aria-label="Loading your week">
            {[96, 96, 72, 96, 96, 72, 72].map((height, i) => <div key={i} className="wk-skel" style={{ height }} aria-hidden />)}
          </div>
        )}
      </div>
    </div>
  );
}
