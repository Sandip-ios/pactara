import type { QueryClient, QueryKey } from "@tanstack/react-query";

/** One scroll container between the touched element and the page's scroll root. */
export type PullScroller = {
  scrollTop: number;
  /** Has vertical overflow it can scroll (overflow-y auto/scroll and taller content). */
  scrollsY: boolean;
  /** Has horizontal overflow it can scroll (a carousel, chip rail, card swiper). */
  scrollsX: boolean;
};

export type PullStartInput = {
  refreshing: boolean;
  touchCount: number;
  /** The touch began inside the page's own scroll container. */
  insideRoot: boolean;
  /** A sheet, dialog, drawer or menu is open (scroll lock or overlay in the DOM). */
  overlayOpen: boolean;
  /** Scrollers from the touched element up to and including the page's scroll root. */
  chain: PullScroller[];
};

/** Whether a touch may begin a pull to refresh on a new-design page. */
export function shouldStartPull(input: PullStartInput): boolean {
  if (input.refreshing || input.touchCount !== 1) return false;
  if (!input.insideRoot || input.overlayOpen) return false;
  for (const s of input.chain) {
    if (s.scrollsX) return false;
    if (s.scrollsY && s.scrollTop > 0) return false;
  }
  return true;
}

export const PULL_LOCK_PX = 6;

/** Decide the gesture after the finger moves: keep waiting, pull, or let it go (horizontal / upward). */
export function pullDirection(dx: number, dy: number): "pending" | "pull" | "cancel" {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < PULL_LOCK_PX && ay < PULL_LOCK_PX) return "pending";
  if (ax >= ay || dy < 0) return "cancel";
  return "pull";
}

export type PullIconInput = {
  /** Reduced motion is on, on a new-design (scoped) page. */
  still: boolean;
  refreshing: boolean;
  /** 0..1 pull progress while the finger is down. */
  progress: number;
};

/**
 * Indicator icon state. Under reduced motion the icon never follows the
 * finger, but it still spins while the refresh is running so people can
 * see that loading is happening.
 */
export function pullIconState(input: PullIconInput): { rotate: number; spin: boolean } {
  if (input.refreshing) return { rotate: 0, spin: true };
  if (input.still) return { rotate: 0, spin: false };
  return { rotate: Math.min(1, Math.max(0, input.progress)) * 270, spin: false };
}

/** Refetch exactly these keys (prefix match) and wait until the data is back. */
export function refetchKeys(qc: QueryClient, keys: QueryKey[]): Promise<unknown> {
  return Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}
