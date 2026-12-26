/**
 * What the wall remembers for the visit (in memory only): the open tab, the chips, how far the
 * member scrolled, the day's order, the exercises they picked, and where they were in each
 * More like this. Coming back from any screen puts the wall back exactly as it was.
 */
import { useSyncExternalStore } from "react";
import type { ExploreTab } from "./explore-wall";

type LikePlace = { choice: string; current: string };
type State = {
  tab: ExploreTab;
  chips: string[];
  scrollTop: number;
  wanted: number;
  seed: string | null;
  like: Record<string, LikePlace>;
};

export const exploreMemory: State = {
  tab: "explore",
  chips: [],
  scrollTop: 0,
  wanted: 0,
  seed: null,
  like: {},
};

let owner: string | null = null;
/** What is remembered belongs to one member: another account starts with a clean wall. True when it was wiped. */
export function exploreMemoryFor(userId: string): boolean {
  if (owner === userId) return false;
  const changed = owner !== null;
  if (changed) {
    Object.assign(exploreMemory, {
      tab: "explore",
      chips: [],
      scrollTop: 0,
      wanted: 0,
      seed: null,
      like: {},
    });
    setExplorePicks([]);
  }
  owner = userId;
  return changed;
}

/** The order changes once a day for each member, and stays put during a visit (also past midnight). */
export function wallSeed(userId: string, localDate: string): string {
  if (!exploreMemory.seed || !exploreMemory.seed.startsWith(`${userId}:`))
    exploreMemory.seed = `${userId}:${localDate}`;
  return exploreMemory.seed;
}

let picks: string[] = [];
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export function setExplorePicks(next: string[]) {
  picks = next;
  for (const l of listeners) l();
}
/** Exercises collected with +, shared by the swiper and the wall so they stay when going back. */
export function useExplorePicks(): string[] {
  return useSyncExternalStore(
    subscribe,
    () => picks,
    () => picks,
  );
}
