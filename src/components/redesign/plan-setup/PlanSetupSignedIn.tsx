import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { previewOverrideAllowed } from '@/lib/app-version';
import { MEAL_FLAG_KEY, MEAL_OVERRIDE_KEY, parseMealPlansParam } from '@/lib/meal-flag';
import type { SetupEntry } from '@/lib/plan-setup-flow';
import { getPlanSetupStart, savePlanSetup } from '@/lib/plan-setup.functions';
import { forgetExploreMeals } from '@/lib/explore/explore-cache';
import { PlanSetupFlow } from './PlanSetupFlow';
import { PlanSetupWeek } from './PlanSetupWeek';
import './plan-setup.css';

/** Same preview-only ?mealplans= switch the meal plan pages use. */
function mealOverride(): boolean | null {
  if (typeof window === 'undefined' || !previewOverrideAllowed(window.location.hostname)) return null;
  const fromUrl = parseMealPlansParam(window.location.search);
  try {
    if (fromUrl !== null) sessionStorage.setItem(MEAL_OVERRIDE_KEY, fromUrl ? '1' : '0');
    const s = sessionStorage.getItem(MEAL_OVERRIDE_KEY);
    return s === '1' ? true : s === '0' ? false : null;
  } catch { return fromUrl; }
}

/**
 * The plan setup for a signed-in member: loads their name, photo and
 * under-18 limits, and saves through savePlanSetup. The meal questions show
 * only while meal plans are switched on.
 */
export function PlanSetupSignedIn({ entry, toFeed, fromRect = null, preview = null, fallbackName = '', fallbackTeen = false, onSkip, onFinish, onExit }: {
  entry: SetupEntry; toFeed: boolean; fromRect?: DOMRect | null;
  /** The photo just picked on the photo step, shown before the saved one loads. */
  preview?: string | null; fallbackName?: string; fallbackTeen?: boolean;
  onSkip: () => void; onFinish: () => void | Promise<void>; onExit?: () => void;
}) {
  const queryClient = useQueryClient();
  const save = useServerFn(savePlanSetup);
  const [account, setAccount] = useState<string | null>(null);
  const [override, setOverride] = useState<boolean | null | undefined>(undefined);
  useEffect(() => {
    setOverride(mealOverride());
    void supabase.auth.getSession().then(({ data }) => setAccount(data.session?.user.id ?? 'me'));
  }, []);
  const start = useQuery({ queryKey: ['plan-setup-start'], queryFn: () => getPlanSetupStart(), staleTime: 60_000, retry: 1 });
  const flag = useQuery({
    queryKey: ['app-flag', MEAL_FLAG_KEY], staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('app_flags').select('enabled').eq('key', MEAL_FLAG_KEY).maybeSingle();
      return !error && data?.enabled === true;
    },
  });
  if (!account || override === undefined || start.isPending || (override === null && flag.isPending)) return <div className="ps-backdrop" style={{ zIndex: 60 }} />;
  return <PlanSetupFlow
    entry={entry}
    account={account}
    firstName={start.data?.firstName || fallbackName.trim().split(/\s+/)[0] || ''}
    avatarUrl={preview ?? start.data?.avatarUrl ?? null}
    options={{ teen: start.data?.teen ?? fallbackTeen, mealsOn: override ?? flag.data === true }}
    toFeed={toFeed}
    fromRect={fromRect}
    save={async input => {
      // New Discover filtered its meals for the old answers.
      const reply = await save({ data: input }).finally(() => forgetExploreMeals(queryClient));
      // Whatever was loaded before the save is about the old plan: the last screen must build from the new one.
      if (!reply.conflict) { queryClient.removeQueries({ queryKey: ['my-week'] }); queryClient.removeQueries({ queryKey: ['daily-workout'] }); }
      return reply;
    }}
    Payoff={PlanSetupWeek}
    onSkip={onSkip}
    onFinish={async () => { await onFinish(); void queryClient.invalidateQueries(); }}
    {...(onExit ? { onExit } : {})}
  />;
}
