import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';

export const getOpenReportCount = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ key: z.string().min(1) }))
  .handler(async ({ data }) => {
    const expected = process.env['FOUNDER_DASHBOARD_KEY'];
    if (!expected || data.key !== expected) throw new Error('Unauthorized');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { count, error } = await supabaseAdmin.from('content_reports').select('id', { count: 'exact', head: true }).eq('status', 'open');
    if (error) throw new Error('Could not load reports');
    return count ?? 0;
  });

export const getContentReports = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ key: z.string().min(1), before: z.string().datetime().nullable(), status: z.enum(['open', 'all']) }))
  .handler(async ({ data }) => {
    const expected = process.env['FOUNDER_DASHBOARD_KEY'];
    if (!expected || data.key !== expected) throw new Error('Unauthorized');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { signFeedMedia, signVideoPosters, isVideoPath } = await import('@/lib/media-urls');
    let query = supabaseAdmin.from('content_reports').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).limit(51);
    if (data.status === 'open') query = query.eq('status', 'open');
    if (data.before) query = query.lt('created_at', data.before);
    const { data: reports, error } = await query;
    if (error) throw new Error('Could not load reports');
    const page = reports?.slice(0, 50) ?? [];
    const ids = [...new Set(page.flatMap(r => [r.reporter_id, r.reported_user_id]))];
    const { data: people } = ids.length ? await supabaseAdmin.from('profiles').select('id, name').in('id', ids) : { data: [] };
    const { data: groups } = page.length ? await supabaseAdmin.from('groups').select('id, name').in('id', [...new Set(page.flatMap(r => r.group_id ? [r.group_id] : []))]) : { data: [] };
    const previews = await Promise.all(page.map(async report => {
      if (!report.target_id || report.target_type === 'user') return null;
      if (report.target_type === 'crew') {
        const { data: raw } = await supabaseAdmin.from('groups').select('name, about, cover_path').eq('id', report.target_id).maybeSingle();
        const crew = raw as unknown as { name: string; about: string | null; cover_path: string | null } | null;
        return crew ? { text: crew.about ?? '', path: crew.cover_path, bucket: 'crew-covers', crew: { name: crew.name } } : null;
      }
      if (report.target_type === 'comment') {
        const [{ data: comment }, { data: socialComment }] = await Promise.all([
          supabaseAdmin.from('post_comments').select('body, media_url').eq('id', report.target_id).maybeSingle(),
          supabaseAdmin.from('social_post_comments').select('body').eq('id', report.target_id).maybeSingle(),
        ]);
        return comment ? { text: comment.body, path: comment.media_url, bucket: 'chat-photos' } : socialComment ? { text: socialComment.body, path: null, bucket: 'posts' } : null;
      }
      const [{ data: checkIn }, { data: thought }, { data: post }, { data: social }, { data: items }] = await Promise.all([
        supabaseAdmin.from('check_ins').select('note, photo_url').eq('id', report.target_id).maybeSingle(),
        supabaseAdmin.from('daily_thoughts').select('text, photo_url').eq('id', report.target_id).maybeSingle(),
        supabaseAdmin.from('daily_posts').select('morning_ritual_text').eq('id', report.target_id).maybeSingle(),
        supabaseAdmin.from('social_posts').select('caption').eq('id', report.target_id).maybeSingle(),
        supabaseAdmin.from('social_post_items').select('kind,path,poster_path').eq('post_id', report.target_id).order('position').limit(1),
      ]);
      if (social) {
        const item = items?.[0];
        return { text: social.caption, path: item?.kind === 'video' ? item.poster_path : item?.path ?? null, bucket: 'posts' };
      }
      return checkIn ? { text: checkIn.note, path: checkIn.photo_url, bucket: 'chat-photos' } : thought ? { text: thought.text, path: thought.photo_url, bucket: 'chat-photos' } : post ? { text: post.morning_ritual_text, path: null, bucket: 'chat-photos' } : null;
    }));
    const paths = previews.flatMap(p => p?.path && p.bucket === 'chat-photos' ? [p.path] : []);
    const socialPaths = previews.flatMap(p => p?.path && p.bucket === 'posts' ? [p.path] : []);
    const coverPaths = previews.flatMap(p => p?.path && p.bucket === 'crew-covers' ? [p.path] : []);
    const [images, posters, socialImages, coverImages] = await Promise.all([
      signFeedMedia(supabaseAdmin, paths.filter(p => !isVideoPath(p))),
      signVideoPosters(supabaseAdmin, paths.filter(isVideoPath)),
      signFeedMedia(supabaseAdmin, socialPaths, 'posts'),
      signFeedMedia(supabaseAdmin, coverPaths, 'crew-covers'),
    ]);
    const { data: memberships } = ids.length ? await supabaseAdmin.from('group_members').select('group_id,user_id').in('user_id', ids) : { data: [] };
    return {
      reports: page.map((r, i) => {
        const preview = previews[i];
        const path = preview?.path;
        const image = !path ? null : preview?.bucket === 'crew-covers' ? coverImages.get(path) ?? null : preview?.bucket === 'posts' ? socialImages.get(path) ?? null : isVideoPath(path) ? posters.get(path) ?? null : path.startsWith('http') ? path : images.get(path) ?? null;
        return { ...r, canRemoveContent: r.target_type !== 'user' && !!preview && (r.target_type !== 'crew' || !!path), canRemoveMember: r.target_type !== 'crew' && !!r.group_id && !!memberships?.some(m => m.group_id === r.group_id && m.user_id === r.reported_user_id), reporter: people?.find(p => p.id === r.reporter_id)?.name ?? 'Deleted member', reportedMember: people?.find(p => p.id === r.reported_user_id)?.name ?? 'Deleted member', crewName: r.group_id ? groups?.find(g => g.id === r.group_id)?.name ?? 'Crew' : 'No shared crew', preview: preview ? { text: preview.text, image, crew: 'crew' in preview ? preview.crew ?? null : null } : null };
      }),
      nextBefore: (reports?.length ?? 0) > 50 ? page.at(-1)?.created_at ?? null : null,
    };
  });

export const reviewContentReport = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ key: z.string().min(1), reportId: z.string().uuid(), action: z.enum(['remove_content', 'remove_member', 'dismiss']) }))
  .handler(async ({ data }) => {
    const expected = process.env['FOUNDER_DASHBOARD_KEY'];
    if (!expected || data.key !== expected) throw new Error('Unauthorized');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    if (data.action !== 'dismiss') {
      const { data: report } = await supabaseAdmin.from('content_reports').select('group_id,target_type').eq('id', data.reportId).maybeSingle();
      if (report?.target_type === 'crew') {
        if (data.action === 'remove_member') throw new Error('Crew reports cannot remove the owner.');
        const { removeReportedCrewCover } = await import('./crew-cover-review.server');
        await removeReportedCrewCover(supabaseAdmin, data.reportId);
        return { ok: true };
      }
      if (data.action === 'remove_member' && report && !report.group_id) throw new Error('This report has no shared crew.');
    }
    const { error } = await supabaseAdmin.rpc('review_content_report', { _id: data.reportId, _action: data.action });
    if (error) throw new Error('Could not review report. Please try again.');
    return { ok: true };
  });