import { supabase } from "@/integrations/supabase/client";
import { MEAL_FLAG_KEY } from "@/lib/meal-flag";

export const APP_PREFS_KEY = ["app-prefs"] as const;

export async function fetchAppPrefs() {
  const { data, error } = await supabase.rpc("get_my_app_prefs");
  if (error) throw error;
  return (Array.isArray(data) ? data[0] : data) ?? null;
}

/** Shared by useAppPrefs and the launch, so the launch's answer is the one every screen reads. */
export const appPrefsQuery = { queryKey: APP_PREFS_KEY, queryFn: fetchAppPrefs, staleTime: 5 * 60_000 };

export const mealFlagQuery = {
  queryKey: ["app-flag", MEAL_FLAG_KEY] as const,
  staleTime: 5 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("app_flags").select("enabled").eq("key", MEAL_FLAG_KEY).maybeSingle();
    if (error) return false;
    return data?.enabled === true;
  },
};
