/** Crew paths stay byte-for-byte compatible; solo media lives under its owner. */
export function checkInUploadPath(groupId: string | null, userId: string, filename: string): string {
  return groupId ? `${groupId}/${filename}` : `${userId}/solo/${filename}`;
}

/** Only diagnose a connection problem when the failure actually indicates one. */
export function checkInUploadError(error: unknown, isVideo: boolean): string {
  const media = isVideo ? 'video' : 'photo';
  const detail = error && typeof error === 'object' && 'message' in error ? String(error.message) : '';
  if (/signed out|jwt|session.*expired/i.test(detail)) return "You're signed out. Sign in and try again.";
  if (/row.level security|permission|unauthorized|not authorized|access denied/i.test(detail))
    return `Your ${media} couldn't upload because you don't have permission to save it. Try signing in again.`;
  if (/too large|maximum.*size|size.*exceed|payload too large/i.test(detail))
    return `Your ${media} is too large to upload. Record a shorter clip or choose a smaller file.`;
  if (/mime|content.type|unsupported.*type|invalid.*type/i.test(detail))
    return `This ${media} format isn't supported. Try recording again.`;
  if (/network|failed to fetch|fetch failed|timed out|timeout|offline|load failed/i.test(detail))
    return `Your ${media} couldn't upload because the connection failed. Try again, or save it as a draft.`;
  if (detail === "Couldn't find your crew. Try again.") return detail;
  return `Your ${media} couldn't upload. ${detail || 'Please try again, or save it as a draft.'}`;
}