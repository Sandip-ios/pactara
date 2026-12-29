import { useCallback, useRef } from "react";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { showTopMessage } from "@/components/workout/savedToast";
import { shareMeal } from "@/lib/meal-share.functions";
import { mealShareUrl, sharePayload } from "@/lib/meal-share";
import { shareLink } from "@/lib/share-link";

/** Opens the share menu (or copies the link) and says how it went. Closing the menu says nothing. */
export async function shareAndTell(payload: { title: string; text: string; url: string }) {
  const outcome = await shareLink(payload);
  if (outcome === "copied") showTopMessage("Link copied", "new", { success: true });
  else if (outcome === "failed") showTopMessage("Couldn't share. Try again.", "new");
}

/**
 * Shares one of the member's own meals. The link is made ready while the
 * meal's sheet or menu is open (`ready`), because iPhones refuse a share menu
 * that opens long after the tap. One tap at a time; the server keeps one link
 * per meal whatever happens.
 */
export function useShareMeal(ready: { id: string } | null) {
  const qc = useQueryClient();
  const linkFn = useServerFn(shareMeal);
  const busy = useRef(false);
  const link = useCallback((mealId: string) => queryOptions({ queryKey: ["meal-link", mealId], queryFn: () => linkFn({ data: { mealId } }), staleTime: Infinity, retry: false }), [linkFn]);
  useQuery({ ...link(ready?.id ?? ""), enabled: !!ready });
  return useCallback(async (meal: { id: string; name: string; sourceUrl?: string | null }) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const { code } = await qc.fetchQuery(link(meal.id));
      await shareAndTell(sharePayload(meal.name, mealShareUrl(code), !meal.sourceUrl));
    } catch (e) {
      console.error("[meal] share failed", e);
      showTopMessage("Couldn't share. Try again.", "new");
    } finally {
      busy.current = false;
    }
  }, [qc, link]);
}
