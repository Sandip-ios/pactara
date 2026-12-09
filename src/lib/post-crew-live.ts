/** A row is live when it has no crew (a solo "Just me" post) or its crew has not ended. */
export function postCrewIsLive(row: { group_id: string | null; groups?: { ended_at: string | null } | null } | null): boolean {
  if (!row) return false;
  if (row.group_id === null) return true;
  return !!row.groups && row.groups.ended_at === null;
}
