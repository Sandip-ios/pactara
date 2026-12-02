import { resolveAppVersion } from './app-version';

export const WORKOUT_MATCH_ANNOUNCEMENT = {
  id: 'workout-match-2026-12',
  title: 'Not sure what to train today?',
  body: 'Try Workout Match. Swipe through workouts made for your gym, your time and your level.',
  url: '/match',
  startsAt: '2026-12-02T13:04:00Z',
  endsAt: '2026-12-09T13:04:00Z',
} as const;

export function announcementActive(now: Date): boolean {
  return now.getTime() >= Date.parse(WORKOUT_MATCH_ANNOUNCEMENT.startsAt)
    && now.getTime() < Date.parse(WORKOUT_MATCH_ANNOUNCEMENT.endsAt);
}

export function announcementLocalWindow(timezone: string | null, now: Date): boolean {
  let hour: number;
  try {
    hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone || 'UTC', hour: 'numeric', hourCycle: 'h23' }).format(now));
  } catch {
    hour = now.getUTCHours();
  }
  return hour >= 8 && hour < 21;
}

export type AnnouncementMember = {
  newVersionEnabled: boolean; appVersion: string; pushEnabled: boolean;
  hasDevice: boolean; usedMatch: boolean; alreadyClaimed: boolean;
  accountUnavailable: boolean; timezone: string | null;
};

export function announcementEligible(member: AnnouncementMember, now: Date): boolean {
  return announcementActive(now) && announcementLocalWindow(member.timezone, now)
    && resolveAppVersion(member.newVersionEnabled, member.appVersion) === 'new'
    && member.pushEnabled && member.hasDevice && !member.usedMatch
    && !member.alreadyClaimed && !member.accountUnavailable;
}

/** Only the published host may deliver, never a draft, local server or preview. */
export function announcementDeliveryAllowed(url: string, dev: boolean, draftId: string | undefined, backend: string | undefined): boolean {
  if (dev || draftId || !backend) return false;
  try {
    const db = new URL(backend);
    return new URL(url).origin === 'https://pactara.lovable.app'
      && db.protocol === 'https:' && !['localhost', '127.0.0.1', '::1'].includes(db.hostname)
      && !db.pathname.includes('_port_8001');
  } catch { return false; }
}

export type AnnouncementDeps = {
  candidates: (now: Date) => Promise<Array<{ user_id: string; timezone: string }>>;
  claim: (userId: string, announcement: string) => Promise<boolean>;
  finish: (userId: string, announcement: string, status: 'sent' | 'failed') => Promise<void>;
  push: (userId: string, message: { title: string; body: string; url: string }) => Promise<number>;
};

/** Claims never retry, including failed or uncertain deliveries: at most once ever. */
export async function runAnnouncement(deps: AnnouncementDeps, now: Date, clock: () => Date = () => now) {
  const counts = { eligible: 0, claimed: 0, delivered: 0, failed: 0 };
  if (!announcementActive(now)) return counts;
  const candidates = await deps.candidates(now);
  const eligible = candidates.filter(m => announcementLocalWindow(m.timezone, now)).slice(0, 500);
  counts.eligible = eligible.length;
  const { id, title, body, url } = WORKOUT_MATCH_ANNOUNCEMENT;
  // Modest parallel batches keep provider requests bounded.
  for (let offset = 0; offset < eligible.length; offset += 10) {
    await Promise.all(eligible.slice(offset, offset + 10).map(async member => {
      if (!announcementActive(clock()) || !announcementLocalWindow(member.timezone, clock())) return;
      if (!await deps.claim(member.user_id, id)) return;
      counts.claimed++;
      let delivered = 0;
      try {
        if (announcementActive(clock()) && announcementLocalWindow(member.timezone, clock())) {
          delivered = await deps.push(member.user_id, { title, body, url });
        }
      } catch { /* Retain the claim even on an uncertain provider result. */ }
      if (delivered > 0) counts.delivered++; else counts.failed++;
      await deps.finish(member.user_id, id, delivered > 0 ? 'sent' : 'failed');
    }));
  }
  return counts;
}