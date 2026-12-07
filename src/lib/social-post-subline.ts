import type { AudienceKind } from "./post-audience";

/** Where a post went, shown before the time: only "Only me" (author-only). Posts never name crews: they don't count for crews, and crew names must not leak to outsiders. */
export function postPlaceLabel(audience: AudienceKind, _viewerCrews: { name: string }[]): string | null {
  return audience === "only_me" ? "Only me" : null;
}

export function postSubline(audience: AudienceKind, viewerCrews: { name: string }[], time: string): string {
  const place = postPlaceLabel(audience, viewerCrews);
  return place ? `${place} · ${time}` : time;
}
