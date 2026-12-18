import { MAX_POST_ITEMS } from "./post-composer";

export const RECENT_LOAD_TIMEOUT_MS = 60_000;

export type RecentAssetKind = "photo" | "video";
export type RecentLoad = {
  assetId: string;
  kind: RecentAssetKind;
  run: number;
  order: number;
};
export type RecentLoadState = {
  sequence: number;
  pending: Record<string, RecentLoad>;
};

export function initialRecentLoads(): RecentLoadState {
  return { sequence: 0, pending: {} };
}

/** Start one independent load in multi-select; single-select replaces its pending asset. */
export function beginRecentLoad(
  state: RecentLoadState,
  asset: { id: string; kind: RecentAssetKind },
  multi: boolean,
): { state: RecentLoadState; load: RecentLoad | null } {
  if (state.pending[asset.id]) return { state, load: null };
  const sequence = state.sequence + 1;
  const load: RecentLoad = { assetId: asset.id, kind: asset.kind, run: sequence, order: sequence };
  return {
    state: {
      sequence,
      pending: multi ? { ...state.pending, [asset.id]: load } : { [asset.id]: load },
    },
    load,
  };
}

export function recentLoadIsCurrent(state: RecentLoadState, assetId: string, run: number): boolean {
  return state.pending[assetId]?.run === run;
}

/** Only the matching request may finish; a replaced single-select request is stale. */
export function finishRecentLoad(
  state: RecentLoadState,
  assetId: string,
  run: number,
): { state: RecentLoadState; finished: boolean } {
  if (!recentLoadIsCurrent(state, assetId, run)) return { state, finished: false };
  const pending = { ...state.pending };
  delete pending[assetId];
  return { state: { ...state, pending }, finished: true };
}

export function clearRecentLoads(state: RecentLoadState): RecentLoadState {
  return Object.keys(state.pending).length ? { ...state, pending: {} } : state;
}

/** Turning multi-select off retains only the newest pending pick. */
export function keepLatestRecentLoad(state: RecentLoadState): RecentLoadState {
  const latest = latestRecentLoad(state);
  if (!latest) return state;
  return { ...state, pending: { [latest.assetId]: latest } };
}

export function latestRecentLoad(state: RecentLoadState): RecentLoad | null {
  let latest: RecentLoad | null = null;
  for (const load of Object.values(state.pending)) {
    if (!latest || load.order > latest.order) latest = load;
  }
  return latest;
}

/**
 * Insert a ready Recents item by its original tap order, even when a later tap finishes first.
 * Items picked outside Recents keep their existing relative positions.
 */
export function insertRecentByTapOrder(
  selected: string[],
  id: string,
  order: number,
  orders: ReadonlyMap<string, number>,
): string[] {
  if (selected.includes(id) || selected.length >= MAX_POST_ITEMS) return selected;
  const index = selected.findIndex((selectedId) => {
    const selectedOrder = orders.get(selectedId);
    return selectedOrder !== undefined && selectedOrder > order;
  });
  if (index < 0) return [...selected, id];
  return [...selected.slice(0, index), id, ...selected.slice(index)];
}

export function recentPickerCanContinue(selectedCount: number, state: RecentLoadState): boolean {
  return selectedCount > 0 && Object.keys(state.pending).length === 0;
}

export function recentLoadingLabel(kind: RecentAssetKind): string {
  return kind === "video" ? "Loading video…" : "Loading photo…";
}

export function recentLoadError(kind: RecentAssetKind): string {
  return `Couldn't load this ${kind}. Try again or choose it with Library.`;
}
