import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { launchScreenUp } from "@/lib/launch-screen";
import { anyOverlayOnScreen, getLayoutOverlayState } from "@/lib/app-overlays";
import { featureIntroLocalKey, shouldShowFeatureIntro } from "@/lib/feature-intro";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { unfinishedStep } from "@/lib/first-open";

const introsKey = (userId: string) => ["feature-intros-seen", userId] as const;

function readLocal(userId: string, introId: string): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(featureIntroLocalKey(userId, introId)) === "1";
  } catch {
    return false;
  }
}

async function loadSeen(): Promise<string[]> {
  const { data, error } = await supabase.rpc("get_my_feature_intros");
  if (error) throw error;
  return (data as string[] | null) ?? [];
}

/** Marks an intro seen: local copy first, then the profile (works across devices). */
export function useMarkFeatureIntroSeen() {
  const userId = useRouteContext({ from: "/_authenticated" }).user.id;
  const qc = useQueryClient();
  return (introId: string) => {
    try {
      localStorage.setItem(featureIntroLocalKey(userId, introId), "1");
    } catch {
      /* ignore */
    }
    qc.setQueryData(introsKey(userId), (prev: string[] | undefined) => (prev?.includes(introId) ? prev : [...(prev ?? []), introId]));
    void supabase.rpc("mark_feature_intro_seen", { intro_id: introId }).then(() => undefined, () => undefined);
  };
}

/**
 * New Home: open the intro once, after the launch screen and first-open flow,
 * only when nothing else is up (same timing as useWhatsNewOnHome). If
 * something is, skip this visit.
 */
export function useFeatureIntroOnHome(introId: string) {
  const userId = useRouteContext({ from: "/_authenticated" }).user.id;
  const version = useAppVersion();
  const { data: seen } = useQuery({ queryKey: introsKey(userId), queryFn: loadSeen, staleTime: 5 * 60_000, enabled: version === "new" });
  const prefs = useAppPrefs();
  const p = prefs.data;
  // The first-open flow (incl. its What's new screen) must be finished first.
  const firstOpenDone = prefs.isSuccess && !!p && unfinishedStep(p.new_version_seen_at ?? null, p.username ?? null, p.birthday ?? null, p.privacy_chosen_at ?? null) === null;
  const [open, setOpen] = useState(false);
  const decided = useRef(false);
  const candidate = shouldShowFeatureIntro({ version, seenOnProfile: seen, seenLocally: readLocal(userId, introId), overlayUp: !firstOpenDone }, introId);

  useEffect(() => {
    if (decided.current || !candidate) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = (settled: boolean) => {
      if (cancelled) return;
      if (launchScreenUp() || getLayoutOverlayState().pending) {
        timer = setTimeout(() => tick(false), 250);
        return;
      }
      if (!settled) {
        timer = setTimeout(() => tick(true), 900);
        return;
      }
      decided.current = true;
      const overlayUp = getLayoutOverlayState().blocking || anyOverlayOnScreen();
      if (shouldShowFeatureIntro({ version, seenOnProfile: seen, seenLocally: readLocal(userId, introId), overlayUp }, introId)) setOpen(true);
    };
    tick(false);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [candidate, version, seen, userId, introId]);

  return { open, setOpen };
}
