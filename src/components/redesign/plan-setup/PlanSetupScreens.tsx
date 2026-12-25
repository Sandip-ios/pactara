import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { visibleFoods } from '@/lib/meal-quiz';
import {
  AVOID_CHIPS, AVOID_TILES, DAY_LETTERS, DAY_NAMES, EQUIPMENT_OPTIONS, EXPERIENCE_OPTIONS, GOAL_PHOTO, WANT_OPTIONS, chosenSplit, daysCountLine, dietOptions,
  goalOptions, photoUrl, photoX, previewSplitCards, rhythmArc, rhythmOptions, setupSplitOffers, splitCardsFor, toggleItem, toggleSetupDay, toggleSetupEquipment,
  type SetupAnswers, type SetupOptions,
} from '@/lib/plan-setup-flow';
import type { Experience } from '@/lib/plan-quiz';
import type { SetupWant } from '@/lib/plan-setup';
import { splitCounts, type SplitKey } from '@/lib/training-split';
import type { EquipmentKey, PlanGoal } from '@/lib/workout-plans';
import { NewAvatarFallback } from '../NewAvatarFallback';
import { NewSheet, NewSheetButton, NewSheetChip } from '../NewSheet';

const rise = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);
export function Title({ lines, sub, i = 0 }: { lines: string[]; sub?: string | null; i?: number }) {
  return <>
    <h1 className="ps-h1 ps-rise" style={rise(i)}>{lines.length > 1 ? lines.map(l => <span key={l}>{l}</span>) : lines[0]}</h1>
    {sub ? <p className="ps-sub ps-rise" style={rise(i + 1)}>{sub}</p> : null}
  </>;
}
export function Screen({ className = '', body, foot, behind }: { className?: string; body: ReactNode; foot?: ReactNode; behind?: ReactNode }) {
  return <>
    {behind}
    <div className={`ps-body ${className}`}>{body}</div>
    {foot ? <div className="ps-foot">{foot}</div> : null}
  </>;
}
/** Runs `then` once after `ms`; a new pick restarts it and leaving the screen cancels it. */
function useAutoAdvance() {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return (ms: number, then: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(then, ms);
  };
}

/* 0 Handoff */
export function HandoffScreen({ avatarUrl, fromRect, onGo, onSkip }: { avatarUrl: string | null; fromRect: DOMRect | null; onGo: () => void; onSkip: () => void }) {
  const me = useRef<HTMLDivElement>(null);
  const travel = !!fromRect;
  useLayoutEffect(() => {
    const el = me.current;
    if (!el || !fromRect || typeof el.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // One element, moved from where the big photo was to its small spot.
    const to = el.getBoundingClientRect();
    const scale = fromRect.width / to.width;
    el.animate(
      [{ transform: `translate(${fromRect.left - to.left}px, ${fromRect.top - to.top}px) scale(${scale})` }, { transform: 'none' }],
      { duration: 850, easing: 'cubic-bezier(.5,0,.15,1)', fill: 'backwards' },
    );
  }, [fromRect]);
  return <Screen className="ps-handoff"
    behind={<div className="ps-hero" aria-hidden="true"><img src={photoUrl('hero')} alt="" fetchPriority="high" /></div>}
    body={<>
      <div ref={me} className={`ps-me${travel ? '' : ' ps-rise'}`} style={{ ...rise(0), zIndex: 6, position: 'relative' }}>{avatarUrl ? <img src={avatarUrl} alt="" /> : <NewAvatarFallback />}</div>
      <h1 className="ps-rise" style={rise(1)}>Now let's plan your<br />workouts and meals</h1>
      <p className="ps-rise" style={rise(2)}>So you don't have to guess what to train and eat.</p>
    </>}
    foot={<>
      <button type="button" className="ps-primary ps-rise" style={rise(3)} onClick={onGo}>Let's go</button>
      <button type="button" className="ps-text ps-rise" style={rise(4)} onClick={onSkip}>Skip for now</button>
    </>} />;
}

/* 1 What do you want help with */
export function WantScreen({ title, value, onPick }: { title: string[]; value: SetupWant | null; onPick: (v: SetupWant, done: boolean) => void }) {
  const later = useAutoAdvance();
  const art: Record<SetupWant, ReactNode> = {
    work: <span className="ps-want-art full"><img src={photoUrl('strong')} alt="" style={{ objectPosition: '50% 14%' }} /></span>,
    meals: <span className="ps-want-art right"><img src={photoUrl('p_pesc')} alt="" /></span>,
    both: <span className="ps-want-art right"><img src={photoUrl('muscle')} alt="" style={{ objectPosition: `${photoX('muscle')}% 50%` }} /><img src={photoUrl('p_classic')} alt="" /></span>,
  };
  return <Screen body={<>
    <Title lines={title} />
    <div className={`ps-wants${value ? ' picked' : ''}`} role="radiogroup" aria-label="What you want help with">
      {WANT_OPTIONS.map((o, i) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="ps-want ps-rise" style={rise(i + 1)}
        onClick={() => { onPick(o.value, false); later(650, () => onPick(o.value, true)); }}>
        {art[o.value]}
        <span className="ps-want-copy"><strong>{o.label}</strong><small>{o.hint}</small></span>
      </button>)}
    </div>
  </>} />;
}

/* 2 Goal */
export function GoalScreen({ title, value, teen, onPick }: { title: string[]; value: PlanGoal | null; teen: boolean; onPick: (v: PlanGoal, done: boolean) => void }) {
  const later = useAutoAdvance();
  return <Screen body={<>
    <Title lines={title} />
    <div className={`ps-goals${value ? ' picked' : ''}`} role="radiogroup" aria-label="Your main goal">
      {goalOptions(teen).map((g, i) => <button key={g.value} type="button" role="radio" aria-checked={value === g.value} className="ps-goal ps-rise" style={rise(i + 1)}
        onClick={() => { onPick(g.value, false); later(1050, () => onPick(g.value, true)); }}>
        <img src={photoUrl(g.photo)} alt="" style={{ objectPosition: `${photoX(g.photo)}% ${g.y}%` }} />
        <span className="ps-goal-copy"><strong>{g.label}</strong><small>{g.hint}</small></span>
      </button>)}
    </div>
  </>} />;
}

/* 3 Experience */
export function ExperienceScreen({ title, value, onPick }: { title: string[]; value: Experience | null; onPick: (v: Experience, done: boolean) => void }) {
  const later = useAutoAdvance();
  const shown = value ?? 'new';
  return <Screen className="ps-exp"
    behind={<div className="ps-bar" aria-hidden="true">{EXPERIENCE_OPTIONS.map(o => <img key={o.value} src={photoUrl(o.photo)} alt="" className={o.value === shown ? 'on' : ''} />)}</div>}
    body={<>
      <Title lines={title} />
      <div className="ps-options" role="radiogroup" aria-label="How much you train now">
        {EXPERIENCE_OPTIONS.map((o, i) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="ps-option ps-rise" style={rise(i + 1)}
          onClick={() => { onPick(o.value, false); later(1250, () => onPick(o.value, true)); }}>
          <strong>{o.label}</strong><small>{o.hint}</small>
        </button>)}
      </div>
    </>} />;
}

/* 4 Equipment */
export function EquipmentScreen({ title, sub, value, button, onChange, onContinue }: { title: string[]; sub: string | null; value: EquipmentKey[]; button: string; onChange: (v: EquipmentKey[]) => void; onContinue: () => void }) {
  return <Screen
    body={<>
      <Title lines={title} sub={sub} />
      <div className="ps-gear" role="group" aria-label="What you can train with">
        {EQUIPMENT_OPTIONS.map((o, i) => <button key={o.value} type="button" aria-pressed={value.includes(o.value)} className="ps-gear-tile ps-rise" style={rise(i + 2)} onClick={() => onChange(toggleSetupEquipment(value, o.value))}>
          <img src={photoUrl(o.photo)} alt="" />
          <span className="ps-check" aria-hidden="true"><Check /></span>
          <strong>{o.label}</strong>
        </button>)}
      </div>
    </>}
    foot={<button type="button" className="ps-primary" disabled={value.length === 0} onClick={onContinue}>{button}</button>} />;
}

/* 5 Days */
export function DaysScreen({ title, sub, goal, value, button, onChange, onContinue }: { title: string[]; sub: string | null; goal: PlanGoal; value: number[]; button: string; onChange: (v: number[]) => void; onContinue: () => void }) {
  const photo = GOAL_PHOTO[goal];
  return <Screen
    body={<>
      <Title lines={title} sub={sub} />
      <div className="ps-days ps-rise" style={rise(2)} role="group" aria-label="Days you can train">
        {DAY_LETTERS.map((letter, d) => <button key={d} type="button" aria-pressed={value.includes(d)} aria-label={DAY_NAMES[d]} className="ps-day" onClick={() => onChange(toggleSetupDay(value, d))}>
          <span className="ps-day-clip"><img src={photoUrl(photo)} alt="" style={{ left: `calc(${d} * (-100% - 5px))`, objectPosition: `${DAY_PHOTO_X[photo] ?? 50}% 30%` }} /></span>
          <b aria-hidden="true">{letter}</b>
        </button>)}
      </div>
      <p className="ps-days-count" aria-live="polite">{daysCountLine(value.length)}</p>
    </>}
    foot={<button type="button" className="ps-primary" disabled={value.length === 0} onClick={onContinue}>{button}</button>} />;
}
/** Where each goal photo is centered across the seven strips, so the face sits in the middle ones. */
const DAY_PHOTO_X: Record<string, number> = { muscle: 78, fat: 80, glutes: 68, strong: 78, move: 78, mob: 80, run: 82 };

/* 6 Split */
export function SplitScreen({ title, sub, answers, today, button, onPick, onContinue }: { title: string[]; sub: string | null; answers: SetupAnswers; today: string; button: string; onPick: (k: SplitKey) => void; onContinue: () => void }) {
  const offers = setupSplitOffers(answers);
  const chosen = chosenSplit(answers);
  const n = answers.days.length;
  return <Screen
    body={<>
      <Title lines={title} sub={sub} />
      <div className="ps-splits" role="radiogroup" aria-label="Your split">
        {offers.map((o, i) => {
          const on = o.key === chosen;
          const twice = (splitCounts(o.key, n)?.low ?? 0) >= 2;
          const cards = (on ? previewSplitCards({ ...answers, split: o.key }, today) : splitCardsFor(o.key, answers.days, today)).filter(c => !c.rest);
          return <div key={o.key} className={`ps-split ps-rise${on ? ' on' : ''}`} style={rise(i + 2)}>
            <button type="button" role="radio" aria-checked={on} className="ps-split-head" onClick={() => onPick(o.key)}>
              <span className="ps-split-name"><strong>{o.label}</strong>{o.recommended ? <em>Our pick</em> : null}</span>
              <span className="ps-split-pattern">{o.key === 'full' ? 'Your whole body, every workout' : patternText(o.pattern)}</span>
              <span className={`ps-split-freq${twice ? ' twice' : ''}`}>{twice ? <Check aria-hidden="true" /> : null}{o.frequency}</span>
            </button>
            <div className="ps-split-week" aria-hidden={!on}>
              <div><div className="ps-week-row">
                {cards.map(c => <div key={c.offset} className="ps-week-card">
                  {c.photo ? <img src={photoUrl(c.photo)} alt="" loading="lazy" style={{ objectPosition: `${photoX(c.photo)}% 50%` }} /> : null}
                  <span>{c.label}</span>
                  <div><strong>{c.title}</strong>{c.extras ? <small>{c.extras}</small> : null}</div>
                </div>)}
              </div></div>
            </div>
          </div>;
        })}
      </div>
    </>}
    foot={<button type="button" className="ps-primary" disabled={!chosen} onClick={onContinue}>{button}</button>} />;
}
/** A repeating pattern is shown once: "Push · Pull · Legs". */
function patternText(all: string[]): string {
  const pattern = all.filter(p => p !== 'Mobility');
  for (let len = 1; len <= pattern.length; len++) {
    if (pattern.every((p, i) => p === pattern[i % len])) return pattern.slice(0, len).join(' · ');
  }
  return pattern.join(' · ');
}

/* 7 Diet */
export function DietScreen({ title, sub, value, teen, button, onPick, onContinue }: { title: string[]; sub: string | null; value: string | null; teen: boolean; button: string; onPick: (v: string) => void; onContinue: () => void }) {
  const options = dietOptions(teen);
  const picked = options.find(o => o.value === value);
  return <Screen
    body={<>
      <Title lines={title} sub={sub} />
      <div className="ps-plate-wrap ps-rise" style={rise(2)}>
        <div key={picked?.value ?? 'none'} className={`ps-plate${picked ? ' spin' : ''}`}><img src={photoUrl(picked?.photo ?? 'p_classic')} alt="" /></div>
      </div>
      <div className="ps-diet-name" aria-live="polite"><strong>{picked?.label ?? 'Pick what fits you'}</strong><small>{picked?.hint ?? "We'll build your meals around it"}</small></div>
      <div className="ps-chips ps-rise" style={rise(3)} role="radiogroup" aria-label="How you eat">
        {options.map(o => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="ps-chip" onClick={() => onPick(o.value)}>{o.label}</button>)}
      </div>
    </>}
    foot={<button type="button" className="ps-primary" disabled={!value} onClick={onContinue}>{button}</button>} />;
}

/* 8 Avoid */
export function AvoidScreen({ title, sub, avoid, dislikes, button, onChange, onContinue }: { title: string[]; sub: string | null; avoid: string[]; dislikes: string[]; button: string; onChange: (avoid: string[], dislikes: string[]) => void; onContinue: () => void }) {
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState('');
  const foods = visibleFoods(query, avoid);
  return <Screen
    body={<>
      <Title lines={title} sub={sub} />
      <div className="ps-avoid" role="group" aria-label="Foods you don't eat">
        {AVOID_TILES.map((t, i) => <button key={t.value} type="button" aria-pressed={avoid.includes(t.value)} className="ps-avoid-tile ps-rise" style={rise(2 + Math.floor(i / 4))} onClick={() => onChange(toggleItem(avoid, t.value), dislikes)}>
          <span className="ps-avoid-pic"><img src={photoUrl(t.photo)} alt="" /></span><b>{t.value}</b>
        </button>)}
      </div>
      <p className="ps-more ps-rise" style={rise(4)}>Anything else?</p>
      <div className="ps-chips left ps-rise" style={rise(5)} role="group" aria-label="Anything else you don't eat">
        {AVOID_CHIPS.map(c => <button key={c} type="button" aria-pressed={avoid.includes(c)} className="ps-chip" onClick={() => onChange(toggleItem(avoid, c), dislikes)}>{c}</button>)}
        {dislikes.map(d => <button key={d} type="button" aria-pressed="true" aria-label={`${d}, tap to remove`} className="ps-chip" onClick={() => onChange(avoid, dislikes.filter(x => x !== d))}>{d}<X aria-hidden="true" /></button>)}
        <button type="button" className="ps-chip" onClick={() => { setQuery(''); setSheet(true); }}><Plus aria-hidden="true" />Add a food</button>
      </div>
      <NewSheet open={sheet} onOpenChange={setSheet} title="Add a food" subtitle="Pick anything you'd rather skip." contentClassName="ps-food-sheet">
        <div className="ps-food-search"><Search size={18} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search foods" aria-label="Search foods" /></div>
        <div className="ps-food-list" role="group" aria-label="Foods you'd rather skip">
          {foods.map(f => <NewSheetChip key={f} selected={dislikes.includes(f)} aria-pressed={dislikes.includes(f)} onClick={() => onChange(avoid, toggleItem(dislikes, f))}>{f}</NewSheetChip>)}
          {foods.length === 0 ? <p className="w-full py-6 text-center text-[14px] text-[#57534E]">No foods match “{query}”.</p> : null}
        </div>
        <NewSheetButton onClick={() => setSheet(false)}>Done</NewSheetButton>
      </NewSheet>
    </>}
    foot={<button type="button" className="ps-primary" onClick={onContinue}>{button}</button>} />;
}

/* 9 Rhythm */
const ARC = { x0: 22, y0: 152, cx: 160, cy: -62, x1: 298, y1: 152 };
const arcPoint = (t: number) => ({
  x: (1 - t) * (1 - t) * ARC.x0 + 2 * (1 - t) * t * ARC.cx + t * t * ARC.x1,
  y: (1 - t) * (1 - t) * ARC.y0 + 2 * (1 - t) * t * ARC.cy + t * t * ARC.y1,
});
/** The piece of the arc between two points in the day (the eating window). */
function arcSegment(t0: number, t1: number): string {
  const a = arcPoint(t0);
  const b = arcPoint(t1);
  const cx = (1 - t0) * (1 - t1) * ARC.x0 + (t0 + t1 - 2 * t0 * t1) * ARC.cx + t0 * t1 * ARC.x1;
  const cy = (1 - t0) * (1 - t1) * ARC.y0 + (t0 + t1 - 2 * t0 * t1) * ARC.cy + t0 * t1 * ARC.y1;
  return `M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`;
}
export function RhythmScreen({ title, value, diet, teen, button, onPick, onContinue }: { title: string[]; value: string | null; diet: string | null; teen: boolean; button: string; onPick: (v: string) => void; onContinue: () => void }) {
  const arc = rhythmArc(value, diet);
  const path = `M ${ARC.x0} ${ARC.y0} Q ${ARC.cx} ${ARC.cy} ${ARC.x1} ${ARC.y1}`;
  return <Screen
    body={<>
      <Title lines={title} />
      <div className="ps-arc ps-rise" style={rise(1)} aria-hidden="true">
        <svg viewBox="0 0 320 180" preserveAspectRatio="none">
          <path d={path} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="2" strokeDasharray="3 7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          {arc.window ? <path d={arcSegment(arc.window[0], arc.window[1])} fill="none" stroke="#7C3AED" strokeWidth="18" strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity=".9" /> : null}
        </svg>
        {arc.plates.map((p, i) => {
          const at = arcPoint(p.t);
          return <span key={`${value}-${i}`} className="ps-arc-plate" style={{ left: `${(at.x / 320) * 100}%`, top: `${(at.y / 180) * 100}%`, ...rise(i) }}><img src={photoUrl(p.photo)} alt="" /></span>;
        })}
        <span className="ps-arc-label" style={{ left: 0 }}>Morning</span>
        <span className="ps-arc-label" style={{ right: 0 }}>Night</span>
      </div>
      <div className="ps-rhythms" role="radiogroup" aria-label="Meals a day">
        {rhythmOptions(teen).map((o, i) => <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className="ps-option ps-rise" style={rise(i + 2)} onClick={() => onPick(o.value)}>
          <strong>{o.label}</strong><small>{o.hint}</small>
        </button>)}
      </div>
    </>}
    foot={<button type="button" className="ps-primary" disabled={!value} onClick={onContinue}>{button}</button>} />;
}
