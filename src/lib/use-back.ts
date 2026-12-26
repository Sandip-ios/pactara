import { useCallback, useRef } from "react";
import { useNavigate, useRouter, type NavigateOptions } from "@tanstack/react-router";
import { backStep } from "@/lib/back-target";

/**
 * Back for a full screen: the screen the member came from, or `fallback`
 * (the screen's parent, always with replace) when the app has no previous
 * screen. Never pushes a page, so the arrow and the iPhone swipe back land on
 * the same screen. Also the way to leave a finished form: it steps back over
 * the form instead of stacking a new page on top of it.
 */
export function useBack(fallback: NavigateOptions): () => void {
  const router = useRouter();
  const navigate = useNavigate();
  const latest = useRef(fallback);
  latest.current = fallback;
  return useCallback(() => {
    if (backStep(router.history.canGoBack()) === "history") router.history.back();
    else void navigate({ ...latest.current, replace: true });
  }, [router, navigate]);
}
