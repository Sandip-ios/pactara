import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { ProfileWorkoutRow } from './profile-state';
import { distinctPlanStarters, profilePlanPriority, profilePlanStatus, type ProfilePlanStatus } from './profile-plans';

const input = (i: unknown) => z.object({ target: z.string().uuid().nullable() }).parse(i);

type Ctx = { supabase: any; userId: string };

/** Someone else's workouts/plans are readable only when their profile content is unlocked for you. */
async function canSeeContent({ supabase, userId }: Ctx, target: string): Promise<boolean> {
  if (target === userId) return true;
  const { data } = await supabase.rpc('get_profile', { target });
  const p = data as { relationship?: string; is_private?: boolean } | null;
  if (!p || p.relationship === 'blocked') return false;
  return !p.is_private || p.relationship === 'following';
}

/** Profile Workouts tab: own saved workouts, or someone else's listed workouts. */
export const getProfileWorkouts = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(input)
  .handler(async ({ context, data }): Promise<ProfileWorkoutRow[]> => {
    const { supabase, userId } = context;
    const target = data.target ?? userId;
    if (!(await canSeeContent(context, target))) return [];
    const { supabaseAdmin: admin } = await import('@/integrations/supabase/client.server');
    const { workoutMinutes } = await import('./workout-dose');
    const { circuitNote, cleanCircuits } = await import('./workout-circuit');
    const { withDoseTargets, withSourceCircuits, withSourceRest } = await import('./workout-share');
    const { musclesOf, MUSCLE_CHIPS } = await import('./discover-workouts');
    type Item = import('./workout-share').TemplateItem;
    let rows: { id: string; code: string | null; name: string; items: Item[]; sourceUser: string | null; sourceName?: string | null }[];
    if (target === userId) {
      const { data: mine, error } = await supabase.from('workouts').select('id, name, exercises, source_user_id, source_name, created_at').eq('user_id', userId).order('created_at', { ascending: false });
      if (error) throw new Error('Could not load workouts');
      const ids = (mine ?? []).map((w: any) => w.id);
      const { data: shares } = ids.length ? await admin.from('shared_workouts').select('code, workout_id').in('workout_id', ids) : { data: [] };
      const codeOf = new Map<string, string>();
      for (const s of shares ?? []) if (s.workout_id && !codeOf.has(s.workout_id)) codeOf.set(s.workout_id, s.code);
      rows = (mine ?? []).map((w: any) => ({ id: w.id, code: codeOf.get(w.id) ?? null, name: w.name, items: Array.isArray(w.exercises) ? w.exercises : [], sourceUser: w.source_user_id, sourceName: w.source_name }));
    } else {
      const { data: shares, error } = await admin.from('shared_workouts').select('code, name, exercises, workout_id, created_at').eq('owner_id', target).eq('discover', true).not('workout_id', 'is', null).order('created_at', { ascending: false });
      if (error) throw new Error('Could not load workouts');
      rows = (shares ?? []).map((s: any) => ({ id: s.workout_id, code: s.code, name: s.name, items: (Array.isArray(s.exercises) ? s.exercises : []).map((i: any) => { const d = withDoseTargets(i); return { ...i, ...(d.secondsTarget ? { seconds: d.secondsTarget } : {}) }; }), sourceUser: null }));
      // The listing is written without rest and circuits, which the length and the card need.
      const ids = rows.map(r => r.id);
      const { data: sources } = ids.length ? await admin.from('workouts').select('id, exercises').eq('user_id', target).in('id', ids) : { data: [] };
      const source = new Map((sources ?? []).map((w: any) => [w.id, Array.isArray(w.exercises) ? w.exercises : []]));
      rows = rows.map(r => ({ ...r, items: withSourceRest(withSourceCircuits(r.items, source.get(r.id) ?? []), source.get(r.id) ?? []) }));
    }
    rows = rows.map(r => ({ ...r, items: cleanCircuits(r.items) }));
    const codes = rows.map(r => r.code).filter((c): c is string => !!c);
    const [copies, mineCopies, facts, sources] = await Promise.all([
      codes.length ? admin.from('workouts').select('source_share_code').in('source_share_code', codes) : Promise.resolve({ data: [] as any[] }),
      codes.length && target !== userId ? supabase.from('workouts').select('id, source_share_code').eq('user_id', userId).in('source_share_code', codes) : Promise.resolve({ data: [] as any[] }),
      (async () => { const ids = [...new Set(rows.flatMap(r => r.items.map(i => i.exerciseId)))]; return ids.length ? admin.from('exercises').select('id, primary_muscles').in('id', ids) : { data: [] as any[] }; })(),
      (async () => { const ids = [...new Set(rows.map(r => r.sourceUser).filter((x): x is string => !!x && x !== userId))]; return ids.length ? admin.from('profiles').select('id, name').in('id', ids) : { data: [] as any[] }; })(),
    ]);
    const saves = new Map<string, number>();
    for (const c of copies.data ?? []) saves.set(c.source_share_code, (saves.get(c.source_share_code) ?? 0) + 1);
    const myCopy = new Map<string, string>((mineCopies.data ?? []).map((c: any) => [c.source_share_code, c.id]));
    const prim = new Map<string, string[]>((facts.data ?? []).map((e: any) => [e.id, e.primary_muscles ?? []]));
    const names = new Map<string, string>((sources.data ?? []).map((p: any) => [p.id, (p.name ?? '').trim()]));
    const label = (k: string) => MUSCLE_CHIPS.find(m => m.key === k)?.label ?? 'Full body';
    return rows.map(r => {
      const muscles = musclesOf(r.items.flatMap(i => prim.get(i.exerciseId) ?? []));
      const circuit = circuitNote(r.items);
      return {
        id: r.id, code: r.code, name: r.name, exercises: r.items.length, ...(circuit ? { circuit } : {}), minutes: workoutMinutes(r.items),
        fromName: r.sourceUser ? names.get(r.sourceUser) || null : r.sourceName || null,
        saves: r.code ? saves.get(r.code) ?? 0 : 0,
        muscle: muscles.length === 1 || muscles.length === 2 ? label(muscles[0] ?? "") : 'Full body',
        myCopyId: r.code ? myCopy.get(r.code) ?? null : null,
      };
    });
  });

export type ProfilePlanRow = { slug: string; name: string; coverUrl: string | null; weeks: number; daysPerWeek: number; started: number } & ProfilePlanStatus;

/** Profile Workouts plan section: plans this member has started (newest run per plan). */
export const getProfilePlans = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(input)
  .handler(async ({ context, data }): Promise<ProfilePlanRow[]> => {
    const { userId } = context;
    const target = data.target ?? userId;
    if (!(await canSeeContent(context, target))) return [];
    const { supabaseAdmin: admin } = await import('@/integrations/supabase/client.server');
    const { data: runs, error } = await admin.from('user_plans').select('plan_id, status, current_week, paused_at, completed_at, created_at, updated_at, plans!inner(slug, name, cover_url, weeks, days_per_week, is_published)').eq('user_id', target).eq('plans.is_published', true).order('created_at', { ascending: false });
    if (error) throw new Error('Could not load plans');
    const seen = new Set<string>();
    const list = (runs ?? []).filter((r: any) => !seen.has(r.plan_id) && seen.add(r.plan_id));
    if (!list.length) return [];
    // One batched query across plans, paged to avoid the Data API row cap.
    const starters: { plan_id: string; user_id: string }[] = [];
    for (let offset = 0; ; offset += 1000) {
      const page = await admin.from('user_plans').select('plan_id, user_id').in('plan_id', list.map(r => r.plan_id)).order('id').range(offset, offset + 999);
      if (page.error) throw new Error('Could not load plan counts');
      starters.push(...(page.data ?? []));
      if ((page.data?.length ?? 0) < 1000) break;
    }
    const counts = distinctPlanStarters(starters);
    list.sort((a, b) => profilePlanPriority(profilePlanStatus(a).state) - profilePlanPriority(profilePlanStatus(b).state) || Date.parse(b.updated_at) - Date.parse(a.updated_at));
    return list.map(r => ({
      slug: r.plans.slug, name: r.plans.name, coverUrl: r.plans.cover_url, weeks: r.plans.weeks, daysPerWeek: r.plans.days_per_week,
      started: counts.get(r.plan_id) ?? 0, ...profilePlanStatus(r),
    }));
  });

export type ProfileMealPlanRow = { slug: string; name: string; weeks: number; primaryDiet: string; sortOrder: number; startedOn: string; /** Own profile only: 2 or 3 meals a day. */ meals?: number | null };

/** Return only public plan summary plus the visible member's current schedule. Never expose eating ticks. */
export const getProfileMealPlans = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(input)
  .handler(async ({ context, data }): Promise<ProfileMealPlanRow[]> => {
    const target = data.target ?? context.userId;
    if (!(await canSeeContent(context, target))) return [];
    const { supabaseAdmin: admin } = await import('@/integrations/supabase/client.server');
    const { data: runs, error } = await admin.from('member_meal_plans').select('plan_slug, started_on, updated_at').eq('user_id', target).order('updated_at', { ascending: false });
    if (error) throw new Error('Could not load meal plans');
    const { getMealPlanContent } = await import('./meal-plans/content.server');
    const { memberMealContent } = await import('./quiz/member-meals.server');
    const { mealsADay } = await import('./meal-plans/plan-view');
    const own = target === context.userId ? await memberMealContent(admin, target, runs?.[0] ?? null) : null;
    const seen = new Set<string>();
    return (runs ?? []).flatMap(run => {
      if (seen.has(run.plan_slug)) return [];
      seen.add(run.plan_slug);
      const plan = getMealPlanContent(run.plan_slug);
      return plan ? [{ slug: plan.slug, name: plan.name, weeks: plan.weeks, primaryDiet: plan.primary_diet, sortOrder: plan.sort_order, startedOn: run.started_on, ...(own?.slug === plan.slug ? { meals: mealsADay(own) } : {}) }] : [];
    });
  });
