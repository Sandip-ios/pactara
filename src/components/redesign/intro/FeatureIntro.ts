import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouteContext } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { launchScreenUp } from "@/lib/launch-screen";
import { anyOverlayOnScreen, getLayoutOverlayState } from "@/lib/app-overlays";
import { featureIntroLocalKey, firstFeatureIntroToShow, needsMarkSeen } from "@/lib/feature-intro";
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

/** Opening the feature itself: marks its intro seen, with no request when it already is. */
export function useMarkFeatureIntroSeenOnce() {
  const userId = useRouteContext({ from: "/_authenticated" }).user.id;
  const qc = useQueryClient();
  const mark = useMarkFeatureIntroSeen();
  return (introId: string) => {
    if (needsMarkSeen(introId, qc.getQueryData<string[]>(introsKey(userId)), readLocal(userId, introId))) mark(introId);
  };
}

/**
 * New Home: open the intro once, after the launch screen and first-open flow,
 * only when nothing else is up (same timing as useWhatsNewOnHome). If
 * something is, skip this visit.
 */
export function useFeatureIntroOnHome(introId: string | readonly string[]) {
  const userId = useRouteContext({ from: "/_authenticated" }).user.id;
  const version = useAppVersion();
  const introIds = useMemo<readonly string[]>(() => typeof introId === "string" ? [introId] : introId, [introId]);
  const { data: seen } = useQuery({ queryKey: introsKey(userId), queryFn: loadSeen, staleTime: 5 * 60_000, enabled: version === "new" });
  const prefs = useAppPrefs();
  const p = prefs.data;
  // The first-open flow (incl. its What's new screen) must be finished first.
  const firstOpenDone = prefs.isSuccess && !!p && unfinishedStep(p.new_version_seen_at ?? null, p.username ?? null, p.birthday ?? null, p.privacy_chosen_at ?? null) === null;
  const [open, setOpen] = useState(false);
  const [activeIntroId, setActiveIntroId] = useState<string | null>(null);
  const decided = useRef(false);
  const locallySeenIds = introIds.filter((id) => readLocal(userId, id));
  const eligibleIntroId = firstFeatureIntroToShow(introIds, { version, seenOnProfile: seen, overlayUp: !firstOpenDone }, locallySeenIds);
  const candidate = eligibleIntroId !== null;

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
      const nextIntroId = firstFeatureIntroToShow(
        introIds,
        { version, seenOnProfile: seen, overlayUp },
        introIds.filter((id) => readLocal(userId, id)),
      );
      if (nextIntroId) {
        setActiveIntroId(nextIntroId);
        setOpen(true);
      }
    };
    tick(false);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [candidate, version, seen, userId, introIds]);

  return { open, setOpen, introId: activeIntroId ?? eligibleIntroId };
}
