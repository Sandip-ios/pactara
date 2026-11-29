import { z } from 'zod';

export const reportReasons = [
  ['inappropriate_media', 'Inappropriate photo or video'],
  ['harassment', 'Harassment or bullying'],
  ['hate_or_threats', 'Hate speech or threats'],
  ['spam_or_fake', 'Spam or fake account'],
  ['other', 'Something else'],
] as const;

export const reportSchema = z.object({
  reportedUserId: z.string().uuid(),
  targetType: z.enum(['user', 'post', 'comment']),
  targetId: z.string().uuid().nullable(),
  /** Null only for new-version profile reports between members who share no crew. */
  groupId: z.string().uuid().nullable(),
  reason: z.enum(['inappropriate_media', 'harassment', 'hate_or_threats', 'spam_or_fake', 'other']),
  details: z.string().max(500),
  alsoBlock: z.boolean(),
}).refine(v => v.targetType === 'user' ? v.targetId === null : v.targetId !== null, { message: 'Invalid report target' })
  .refine(v => v.groupId !== null || v.targetType === 'user', { message: 'Invalid report crew' });
export type SafetyReport = z.infer<typeof reportSchema>;

export function reportConfirmation(blockedName?: string): string {
  return blockedName
    ? `Report sent and ${blockedName} is blocked. We'll review it within 24 hours.`
    : "Report sent. We'll review it within 24 hours.";
}

export function visibleTo<T>(rows: readonly T[], blocked: ReadonlySet<string>, author: (row: T) => string): T[] {
  return rows.filter(row => !blocked.has(author(row)));
}

export function visiblePost(userId: string, postId: string, hidden: readonly { user_id: string; post_id: string }[]): boolean {
  return !hidden.some(row => row.user_id === userId && row.post_id === postId);
}

export function canInteract(actor: string, author: string, blocked: ReadonlySet<string>): boolean {
  return actor === author || !blocked.has(author);
}

/**
 * Founder dashboard title for a report. Crew reports name the crew in the preview
 * and meta line, so the title says "a crew" instead of repeating the owner's name.
 * A reporter or reported member with no name reads "A member" so the title never
 * starts or ends with a blank.
 */
export function reportTitle(targetType: string, reporterName: string | null | undefined, reportedName: string | null | undefined): string {
  const named = (value: string | null | undefined) => (value && value.trim() ? value.trim() : 'A member');
  const reporter = named(reporterName);
  return targetType === 'crew' ? `${reporter} reported a crew` : `${reporter} reported ${named(reportedName)}`;
}

export function reportAge(createdAt: string, now = Date.now()) {
  const hours = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 3_600_000));
  return { hours, overdue: now - Date.parse(createdAt) >= 24 * 3_600_000 };
}