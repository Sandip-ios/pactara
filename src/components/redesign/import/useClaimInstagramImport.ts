import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { showTopMessage } from "@/components/workout/savedToast";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { MY_WORKOUTS_KEY, refreshLibrarySoon } from "@/lib/exercise-library";
import { saveImport } from "@/lib/instagram-import.functions";
import { clearPendingInstagramImport, getPendingInstagramImport, getPendingInstagramRounds, keepPendingAfter, pendingImportLanding } from "@/lib/pending-instagram-import";
import { useImportSaved } from "./ImportFlow";

let claiming = false;

/**
 * A reel imported while signed out (/import): once the member reaches Home
 * after signing up or logging in, save it to their account. New version:
 * Profile on the Meals or Workouts tab with the "saved from Instagram" toast
 * and Undo. Classic: the same save and toast, and a workout opens My workouts.
 */
export function useClaimInstagramImport() {
  const version = useAppVersion();
  const { isLoading } = useAppPrefs();
  const saveFn = useServerFn(saveImport);
  const afterSave = useImportSaved();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    // Wait until the member's version is known, so the landing is the right one.
    if (isLoading) return;
    const shortcode = getPendingInstagramImport();
    if (!shortcode || claiming) return;
    claiming = true;
    void (async () => {
      try {
        const res = await saveFn({ data: { shortcode, rounds: getPendingInstagramRounds(shortcode) } });
        if (!keepPendingAfter(res.status)) clearPendingInstagramImport();
        if (res.status !== "saved" && res.status !== "exists") return;
        if (version === "new") { afterSave(res); return; }
        const landing = pendingImportLanding("classic", res.kind, res.ids.length);
        void qc.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
        if (res.kind === "workout") void refreshLibrarySoon(qc);
        showTopMessage(landing.toast, "classic");
        if (landing.to === "/workouts") void navigate({ to: "/workouts" });
      } catch (e) {
        // Offline or a hiccup: keep the code and try again next time Home opens.
        console.warn("[import] saving the pending Instagram import failed", e);
      } finally {
        claiming = false;
      }
    })();
  }, [isLoading, version, saveFn, afterSave, navigate, qc]);
}
