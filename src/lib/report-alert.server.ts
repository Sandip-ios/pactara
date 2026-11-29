import { z } from 'zod';
import { reportAlertMessage, deliverReportAlerts } from './report-alert';
export async function handleReportAlert(request: Request): Promise<Response> {
  const token = z.string().uuid().safeParse(request.headers.get('authorization')?.replace(/^Bearer /, ''));
  const input = z.object({ reportId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
  if (!token.success || !input.success) return Response.json({ ok: false }, { status: 401 });
  const { supabaseAdmin: admin } = await import('@/integrations/supabase/client.server');
  // Per-report tokens are private to the insertion trigger and service role.
  const { data: delivery, error } = await admin.from('report_alert_deliveries').select('completed_at').eq('report_id', input.data.reportId).eq('token', token.data).maybeSingle();
  if (error || !delivery) return Response.json({ ok: false }, { status: 401 });
  if (delivery.completed_at) return Response.json({ ok: true });
  const claim = await admin.rpc('claim_report_alert', { _id: input.data.reportId, _token: token.data });
  if (claim.error) return Response.json({ ok: false }, { status: 503 });
  if (!claim.data) return Response.json({ ok: true });
  try {
    const report = await admin.from('content_reports').select('target_type,target_id,reported_user_id,reason').eq('id', input.data.reportId).single();
    if (report.error || !report.data) throw Error('Report unavailable');
    const person = await admin.from('profiles').select('username').eq('id', report.data.reported_user_id).maybeSingle();
    if (person.error) throw Error('Member unavailable');
    const crew = report.data.target_type === 'crew' && report.data.target_id ? await admin.from('groups').select('name').eq('id', report.data.target_id).maybeSingle() : null;
    if (crew?.error) throw Error('Crew unavailable');
    const message = reportAlertMessage(report.data.target_type, person.data?.username ?? null, report.data.reason, crew?.data?.name ?? null);
    const result = await deliverReportAlerts(async () => {
      const recipient = z.string().uuid().safeParse(process.env['REPORT_ALERT_USER_ID']);
      if (!recipient.success) return false;
      const { pushToUsers } = await import('./notify.server');
      const sent = await pushToUsers([recipient.data], message);
      return sent.webSent + sent.fcmSent > 0;
    }, async () => {
      // Owner must configure an email sender first. Never add a provider here.
      return false;
    }, channel => console.warn(`[report-alert] ${channel} unavailable or failed`));
    const saved = await admin.from('report_alert_deliveries').update({ push_status: result.pushStatus, email_status: result.emailStatus, completed_at: new Date().toISOString() }).eq('report_id', input.data.reportId);
    if (saved.error) throw Error('Delivery logging unavailable');
    return Response.json({ ok: true });
  } catch {
    console.warn('[report-alert] delivery failed; report remains saved');
    await admin.from('report_alert_deliveries').update({ claimed_at: null }).eq('report_id', input.data.reportId);
    return Response.json({ ok: false }, { status: 503 });
  }
}
