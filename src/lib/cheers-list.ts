/** Rules for the new-version "Cheers" list (who cheered a post or check-in). */
export type CheerKind = "post" | "checkin" | "day";
export type CheerTarget = { kind: CheerKind; id: string };

export type CheerPerson = {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  avatarColor: string | null;
  isSelf: boolean;
  relationship: string;
  canFollow: boolean;
  at: string;
};

/** The server never returns more than this many people for one list. */
export const CHEER_LIST_LIMIT = 200;

/** Screen-reader label of the count next to the flame. */
export function cheerCountLabel(count: number): string {
  return `See who cheered, ${count}`;
}

/** The count opens the list only when someone cheered and the card knows its target. */
export function canOpenCheers(count: number, target: CheerTarget | null | undefined): target is CheerTarget {
  return count > 0 && !!target?.id;
}

/** Your own row reads "You" with your full name under it and never has a button. */
export function cheerRow(person: Pick<CheerPerson, "name" | "username" | "isSelf">): { title: string; subtitle: string | null; showFollow: boolean } {
  if (person.isSelf) return { title: "You", subtitle: person.name.trim() || null, showFollow: false };
  return { title: person.name, subtitle: person.username ? `@${person.username}` : null, showFollow: true };
}

/** Search matches the name or the username, with or without the leading @. */
export function filterCheerPeople<T extends Pick<CheerPerson, "name" | "username">>(people: T[], search: string): T[] {
  const query = search.trim().toLocaleLowerCase().replace(/^@/, "");
  if (!query) return people;
  return people.filter((p) => p.name.toLocaleLowerCase().includes(query) || (p.username ?? "").toLocaleLowerCase().includes(query));
}
