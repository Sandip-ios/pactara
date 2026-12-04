import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { RefreshCw } from "lucide-react";
import { pullDirection, pullIconState, shouldStartPull, type PullScroller } from "@/lib/pull-to-refresh";
import { readScrollLock } from "@/lib/status-bar-scroll";

const PURPLE = "#7C3AED";
const THRESHOLD = 70;
const MAX_PULL = 110;

function isAtScrollTop(el: EventTarget | null): boolean {
  let cur = el instanceof HTMLElement ? el : null;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = getComputedStyle(cur);
    if (/(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight) {
      return cur.scrollTop <= 0;
    }
    cur = cur.parentElement;
  }
  const doc = document.scrollingElement || document.documentElement;
  return (doc?.scrollTop ?? 0) <= 0;
}

type Props = {
  onRefresh: () => Promise<unknown> | unknown;
  children: ReactNode;
  /**
   * New-design pages: the page's own scroll container (data-scroll-root).
   * When set, only touches inside this wrapper start a pull, and only when
   * every scroller up to that container is at the top, no overlay is open
   * and the gesture is not horizontal. Classic usages leave it unset.
   */
  scrollRef?: RefObject<HTMLElement | null>;
  className?: string;
  contentClassName?: string;
};

function scrollChain(target: EventTarget | null, root: HTMLElement): PullScroller[] {
  const chain: PullScroller[] = [];
  let cur = target instanceof Element ? (target as HTMLElement) : null;
  while (cur) {
    const style = getComputedStyle(cur);
    chain.push({
      scrollTop: cur.scrollTop,
      scrollsY: /(auto|scroll)/.test(style.overflowY) && cur.scrollHeight > cur.clientHeight,
      scrollsX: /(auto|scroll)/.test(style.overflowX) && cur.scrollWidth > cur.clientWidth,
    });
    if (cur === root) break;
    cur = cur.parentElement;
  }
  return chain;
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Wrap the below-header content in <PullToRefresh>. The header should be
 * OUTSIDE this wrapper so it stays fixed while content pulls down.
 */
export function PullToRefresh({ onRefresh, children, scrollRef, className, contentClassName }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const startX = useRef(0);
  const lockedRef = useRef(false);
  const [reduced] = useState(prefersReducedMotion);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);
  const activeRef = useRef(false);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);

  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    const scoped = !!scrollRef;
    const onStart = (e: TouchEvent) => {
      if (scoped) {
        const root = scrollRef?.current;
        const target = e.target instanceof Node ? e.target : null;
        const ok = !!root && shouldStartPull({
          refreshing: refreshingRef.current,
          touchCount: e.touches.length,
          insideRoot: !!target && root.contains(target),
          overlayOpen: readScrollLock(),
          chain: scrollChain(e.target, root),
        });
        if (!ok) return;
        startY.current = e.touches[0].clientY;
        startX.current = e.touches[0].clientX;
        lockedRef.current = false;
        activeRef.current = true;
        return;
      }
      if (refreshingRef.current) return;
      if (e.touches.length !== 1) return;
      if (!isAtScrollTop(e.target)) return;
      startY.current = e.touches[0].clientY;
      activeRef.current = true;
    };
    const onMove = (e: TouchEvent) => {
      if (!activeRef.current || startY.current === null) return;
      const dy = e.touches[0].clientY - startY.current;
      if (scoped && !lockedRef.current) {
        const dir = pullDirection(e.touches[0].clientX - startX.current, dy);
        if (dir === "pending") return;
        if (dir === "cancel") {
          activeRef.current = false;
          startY.current = null;
          return;
        }
        lockedRef.current = true;
      }
      if (dy <= 0) {
        pullRef.current = 0;
        setPull(0);
        setDragging(false);
        return;
      }
      if (dy < 6) return;
      setDragging(true);
      const damped = Math.min(MAX_PULL, dy * 0.5);
      pullRef.current = damped;
      setPull(damped);
    };
    const onEnd = async () => {
      if (!activeRef.current) return;
      activeRef.current = false;
      startY.current = null;
      const p = pullRef.current;
      setDragging(false);
      if (p >= THRESHOLD && !refreshingRef.current) {
        setRefreshing(true);
        setPull(THRESHOLD);
        try {
          await onRefresh();
        } catch {
          // ignore
        } finally {
          setRefreshing(false);
          pullRef.current = 0;
          setPull(0);
        }
      } else {
        pullRef.current = 0;
        setPull(0);
      }
    };
    const el: HTMLElement | Window | null = scoped ? wrapRef.current : window;
    if (!el) return;
    el.addEventListener("touchstart", onStart as EventListener, { passive: true });
    el.addEventListener("touchmove", onMove as EventListener, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart as EventListener);
      el.removeEventListener("touchmove", onMove as EventListener);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [onRefresh, scrollRef]);

  const offset = refreshing ? THRESHOLD : pull;
  const visible = refreshing || pull > 0;
  const progress = Math.min(1, pull / THRESHOLD);
  const iconOpacity = refreshing ? 1 : Math.max(0.15, progress);
  const still = !!scrollRef && reduced;
  const icon = pullIconState({ still, refreshing, progress });
  const transition = dragging ? "none" : "transform 260ms ease, opacity 200ms ease";

  return (
    <div ref={wrapRef} className={className} style={{ position: "relative" }}>
      {/* Refresh indicator sits in the revealed gap */}
      <div
        aria-hidden={!visible}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: offset,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
          opacity: visible ? 1 : 0,
          transition,
          zIndex: 5,
        }}
      >
        <div
          style={{
            height: 36,
            width: 36,
            borderRadius: 999,
            background: "white",
            boxShadow: "0 4px 12px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.06)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: iconOpacity,
            transform: `rotate(${icon.rotate}deg)`,
            transition,
          }}
        >
          <RefreshCw size={18} color={PURPLE} className={icon.spin ? "animate-spin" : ""} />
        </div>
      </div>

      <div
        className={contentClassName}
        style={{
          // Scoped pages: no transform at rest, so fixed children (bars, sheets) keep the viewport as their box.
          transform: scrollRef && offset === 0 ? undefined : `translateY(${offset}px)`,
          transition,
          willChange: scrollRef ? undefined : "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
}
