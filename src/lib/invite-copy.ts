// Wording of the invite page's first "How it works" row.
// Public crews have no member limit, so only private crews mention "up to 8".
export type InviteCrewRow = { title: string; text: string };

export function inviteCrewRow(isPublic: boolean): InviteCrewRow {
  return isPublic
    ? { title: "Join the crew", text: "Train together and keep each other going." }
    : { title: "Join a small crew", text: "Up to 8 people keeping each other on track." };
}
