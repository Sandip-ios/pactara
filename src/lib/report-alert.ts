import { reportReasons } from './safety-rules';
/** Deliberately accepts neither reporter identity nor content. */
export function reportAlertMessage(type: string, handle: string | null, reason: string) {
  const target = type === 'user' ? 'Person' : type === 'comment' ? 'Comment' : 'Post';
  const member = handle?.trim().replace(/^@/, '') || 'deleted-member';
  const label = reportReasons.find(([key]) => key === reason)?.[1] ?? 'Something else';
  return { title: 'New report', body: `${target} by @${member} · ${label}`, url: '/admin/reports' };
}
export async function deliverReportAlerts(push: () => Promise<boolean>, email: () => Promise<boolean>, log: (channel: string) => void) {
  const send = async (channel: string, action: () => Promise<boolean>) => {
    try { if (await action()) return 'sent'; } catch { /* Never log private report contents. */ }
    log(channel); return 'failed';
  };
  const [pushStatus, emailStatus] = await Promise.all([send('push', push), send('email', email)]);
  return { pushStatus, emailStatus };
}
