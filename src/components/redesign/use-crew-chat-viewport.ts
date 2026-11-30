import { useLayoutEffect, useState, type RefObject } from "react";

export function crewChatViewport(height: number, offsetTop: number, layoutHeight: number) {
  return { height, top: offsetTop, keyboardOpen: layoutHeight - height > 150 };
}

/** True when iOS has scrolled the page (or visual viewport) away from the top. */
export function pageScrolledAway(offsetTop: number, scrollY: number, scrollTop: number) {
  return offsetTop > 0 || scrollY > 0 || scrollTop > 0;
}

/** Chat owns the visible viewport; only its message list may scroll. */
export function useCrewChatViewport(active: boolean, ref: RefObject<HTMLDivElement | null>) {
  const [viewport, setViewport] = useState<ReturnType<typeof crewChatViewport> | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const vv = window.visualViewport;
    const root = ref.current;
    const resetScroll = () => { if (root) root.scrollTop = 0; };
    // Synchronous: undo any iOS page scroll in the same frame, then measure.
    const update = () => {
      const se = document.scrollingElement;
      if (pageScrolledAway(vv?.offsetTop ?? 0, window.scrollY, se?.scrollTop ?? 0)) {
        window.scrollTo(0, 0);
        if (se) se.scrollTop = 0;
      }
      setViewport(crewChatViewport(vv?.height ?? window.innerHeight, vv?.offsetTop ?? 0, window.innerHeight));
      resetScroll();
    };
    const html = document.documentElement;
    const previousHtml = html.style.overflow;
    const previousBody = document.body.style.overflow;
    html.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    update();
    root?.addEventListener("scroll", resetScroll, { passive: true });
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      root?.removeEventListener("scroll", resetScroll);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      html.style.overflow = previousHtml;
      document.body.style.overflow = previousBody;
    };
  }, [active, ref]);
  return active ? viewport : null;
}
