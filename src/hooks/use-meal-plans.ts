import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { previewOverrideAllowed } from "@/lib/app-version";
import { MEAL_FLAG_KEY, MEAL_OVERRIDE_KEY, parseMealPlansParam, resolveMealPlans } from "@/lib/meal-flag";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { getMealPlans, getMyPlanAnswers, saveMyPlanAnswers } from "@/lib/plan-answers.functions";
import type { PlanAnswersRow } from "@/lib/meal-quiz";

function readOverride(): boolean | null {
  if (typeof window === "undefined" || !previewOverrideAllowed(window.location.hostname)) return null;
  const fromUrl = parseMealPlansParam(window.location.search);
  try {
    if (fromUrl !== null) sessionStorage.setItem(MEAL_OVERRIDE_KEY, fromUrl ? "1" : "0");
    const s = sessionStorage.getItem(MEAL_OVERRIDE_KEY);
    return s === "1" ? true : s === "0" ? false : null;
  } catch {
    return fromUrl;
  }
}

/** enabled: new version with meal_plans_enabled on (or the preview override). ready: everything it depends on loaded. */
export function useMealPlansFlag(): { enabled: boolean; ready: boolean } {
  const version = useAppVersion();
  const prefs = useAppPrefs();
  const [override, setOverride] = useState<boolean | null | undefined>(undefined);
  useEffect(() => { setOverride(readOverride()); }, []);
  const flag = useQuery({
    queryKey: ["app-flag", MEAL_FLAG_KEY],
    enabled: version === "new",
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("app_flags").select("enabled").eq("key", MEAL_FLAG_KEY).maybeSingle();
      if (error) return false;
      return data?.enabled === true;
    },
  });
  const ready = override !== undefined && !prefs.isLoading && (version !== "new" || override !== null || !flag.isLoading);
  return { enabled: resolveMealPlans(version, flag.data, override ?? null), ready };
}

/** True only when the meal plan features may show. False until loaded, so nothing flashes. */
export function useMealPlansEnabled(): boolean {
  return useMealPlansFlag().enabled;
}

export const PLAN_ANSWERS_KEY = ["plan-answers"] as const;

export function usePlanAnswers(enabled = true) {
  const fn = useServerFn(getMyPlanAnswers);
  return useQuery({ queryKey: PLAN_ANSWERS_KEY, queryFn: () => fn(), enabled, staleTime: 60_000 });
}

export function useSavePlanAnswers() {
  const fn = useServerFn(saveMyPlanAnswers);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<PlanAnswersRow>) => fn({ data: patch as never }),
    onSuccess: (res) => qc.setQueryData(PLAN_ANSWERS_KEY, res),
  });
}

export function useMealPlans(enabled = true) {
  const fn = useServerFn(getMealPlans);
  return useQuery({ queryKey: ["meal-plans"], queryFn: () => fn(), enabled, staleTime: 5 * 60_000 });
}
