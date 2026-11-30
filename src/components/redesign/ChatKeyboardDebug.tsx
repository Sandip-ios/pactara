// TODO: temporary chat keyboard diagnostic, remove in the next update.
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const DEBUG_USER_ID = "5f368c58-3517-4dae-98e3-05c649f97f70";
const r = (n: number | undefined | null) => (n == null || Number.isNaN(n) ? "-" : String(Math.round(n)));
const box = (el: Element | null | undefined) => {
  if (!el) return "none";
  const b = el.getBoundingClientRect();
  return `${r(b.top)}/${r(b.bottom)}`;
};

export function ChatKeyboardDebug({ keyboardOpen }: { keyboardOpen: boolean }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [bottom, setBottom] = useState(0);
  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => { if (alive) setUserId(data.session?.user.id ?? null); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null));
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, []);
  const enabled = userId === DEBUG_USER_ID;
  useEffect(() => {
    if (!enabled) return;
    const vv = window.visualViewport;
    const update = () => {
      const root = document.querySelector<HTMLElement>("[data-scroll-root]");
      const rb = root?.getBoundingClientRect();
      const cs = root ? getComputedStyle(root) : null;
      setBottom(Math.round(window.innerHeight * 0.5));
      setLines([
        `innerH ${r(window.innerHeight)} outerH ${r(window.outerHeight)} docH ${r(document.documentElement.clientHeight)}`,
        `vvH ${r(vv?.height)} vvTop ${r(vv?.offsetTop)} vvPageTop ${r(vv?.pageTop)} vvScale ${vv ? vv.scale.toFixed(2) : "-"}`,
        `scrollY ${r(window.scrollY)} docScroll ${r(document.scrollingElement?.scrollTop)} bodyScroll ${r(document.body.scrollTop)}`,
        `root rect ${r(rb?.top)}/${r(rb?.height)} st ${r(root?.scrollTop)} css ${cs ? `${r(parseFloat(cs.top))}/${r(parseFloat(cs.height))}` : "-"}`,
        `header ${box(root?.querySelector("header"))} list ${box(root?.querySelector("main .overflow-y-auto"))}`,
        `form ${box(root?.querySelector("main form"))} focus ${document.activeElement?.tagName ?? "-"}`,
        `kbOpen ${String(keyboardOpen)}`,
      ]);
    };
    update();
    const id = window.setInterval(update, 250);
    const winEvents = ["resize", "scroll", "focusin", "focusout"] as const;
    winEvents.forEach((e) => window.addEventListener(e, update, true));
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    return () => {
      window.clearInterval(id);
      winEvents.forEach((e) => window.removeEventListener(e, update, true));
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
    };
  }, [enabled, keyboardOpen]);
  if (!enabled) return null;
  return (
    <div data-testid="chat-kb-debug" style={{ position: "fixed", left: 8, bottom, zIndex: 9999, pointerEvents: "none", background: "rgba(0,0,0,0.8)", color: "#fff", font: "11px/1.35 monospace", padding: "4px 6px", borderRadius: 4, whiteSpace: "pre" }}>
      {lines.join("\n")}
    </div>
  );
}
