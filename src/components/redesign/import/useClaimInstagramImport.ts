import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { saveImport } from "@/lib/instagram-import.functions";
import { clearPendingInstagramImport, getPendingInstagramImport, keepPendingAfter } from "@/lib/pending-instagram-import";
import { useImportSaved } from "./ImportFlow";

let claiming = false;

/**
 * A reel imported while signed out (/import): once the member reaches Home
 * after signing up or logging in, save it to their profile and land on the
 * Meals or Workouts tab with the "saved from Instagram" toast.
 */
export function useClaimInstagramImport() {
  const saveFn = useServerFn(saveImport);
  const afterSave = useImportSaved();
  useEffect(() => {
    const shortcode = getPendingInstagramImport();
    if (!shortcode || claiming) return;
    claiming = true;
    void (async () => {
      try {
        const res = await saveFn({ data: { shortcode } });
        if (!keepPendingAfter(res.status)) clearPendingInstagramImport();
        if (res.status === "saved" || res.status === "exists") afterSave(res);
      } catch (e) {
        // Offline or a hiccup: keep the code and try again next time Home opens.
        console.warn("[import] saving the pending Instagram import failed", e);
      } finally {
        claiming = false;
      }
    })();
  }, [saveFn, afterSave]);
}
