import { useLayoutEffect, useState, type RefObject } from "react";

export function crewChatViewport(height: number, offsetTop: number, layoutHeight: number) {
  return { height, top: offsetTop, keyboardOpen: layoutHeight - height > 150 };
}

/** Chat owns the visible viewport; only its message list may scroll. */
export function useCrewChatViewport(active: boolean, ref: RefObject<HTMLDivElement | null>) {
  const [viewport, setViewport] = useState<ReturnType<typeof crewChatViewport> | null>(null);
  useLayoutEffect(() => {
    if (!active) return;
    const vv = window.visualViewport;
    const root = ref.current;
    let raf = 0;
    const resetScroll = () => { if (root) root.scrollTop = 0; };
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        setViewport(crewChatViewport(vv?.height ?? window.innerHeight, vv?.offsetTop ?? 0, window.innerHeight));
        resetScroll();
      });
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
      cancelAnimationFrame(raf);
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