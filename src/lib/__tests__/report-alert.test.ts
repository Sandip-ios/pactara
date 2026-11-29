import { describe, expect, it, vi } from 'vitest';
import { deliverReportAlerts, reportAlertMessage } from '../report-alert';
describe('owner report alerts', () => {
  it('only includes target type, reported handle and reason and links to the queue', () => {
    expect(reportAlertMessage('post', '@maya', 'harassment')).toEqual({ title: 'New report', body: 'Post by @maya · Harassment or bullying', url: '/admin/reports' });
    expect(reportAlertMessage('user', null, 'other').body).toBe('Person by @deleted-member · Something else');
    expect(reportAlertMessage('crew', '@owner', 'spam_or_fake', 'Morning Crew').body).toBe("Crew 'Morning Crew' · Spam or fake account");
  });
  it('email failure cannot prevent push or reject delivery', async () => {
    const log = vi.fn();
    expect(await deliverReportAlerts(async () => true, async () => { throw Error('offline'); }, log)).toEqual({ pushStatus: 'sent', emailStatus: 'failed' });
    expect(log).toHaveBeenCalledWith('email');
  });
  it('push failure cannot prevent email or reject delivery', async () => {
    const log = vi.fn();
    expect(await deliverReportAlerts(async () => { throw Error('offline'); }, async () => true, log)).toEqual({ pushStatus: 'failed', emailStatus: 'sent' });
    expect(log).toHaveBeenCalledWith('push');
  });
});
