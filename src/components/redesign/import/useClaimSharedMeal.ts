import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { showTopMessage } from "@/components/workout/savedToast";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { saveSharedMeal } from "@/lib/meal-share.functions";
import { clearPendingSharedMeal, getPendingSharedMeal } from "@/lib/pending-shared-meal";

let claiming = false;

/**
 * A shared meal opened while signed out: once the member reaches Home after
 * signing up or logging in, save it. New version: Profile on the Meals tab.
 * Classic has no Meals screen, so the meal is saved and Home stays put.
 */
export function useClaimSharedMeal() {
  const version = useAppVersion();
  const { isLoading } = useAppPrefs();
  const saveFn = useServerFn(saveSharedMeal);
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    // Wait until the member's version is known, so the landing is the right one.
    if (isLoading) return;
    const code = getPendingSharedMeal();
    if (!code || claiming) return;
    claiming = true;
    void (async () => {
      try {
        const res = await saveFn({ data: { code } });
        clearPendingSharedMeal();
        if (res.status === "missing") return;
        for (const key of [["my-meals"], ["profile-meals"]]) void qc.invalidateQueries({ queryKey: key });
        showTopMessage(res.status === "saved" ? "Saved to your meals" : "Already in your meals", version, { success: true });
        if (version === "new") void navigate({ to: "/profile", search: { tab: "meals" } });
      } catch (e) {
        // Offline or a hiccup: keep the code and try again next time Home opens.
        console.warn("[meal-link] saving the pending meal failed", e);
      } finally {
        claiming = false;
      }
    })();
  }, [isLoading, version, saveFn, navigate, qc]);
}
