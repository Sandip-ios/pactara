import { createServerFn } from '@tanstack/react-start';
import { CARNIVAL_COVERS, matchCarnivalCrew, type CarnivalCoverResult } from './carnival-covers';

export const applyCarnivalCover = createServerFn({ method: 'POST' })
  .inputValidator((value: FormData) => {
    if (!(value instanceof FormData)) throw new Error('Invalid cover upload.');
    const key = value.get('key');
    const cover = CARNIVAL_COVERS.find(c => c.key === value.get('coverKey'));
    const file = value.get('file');
    if (typeof key !== 'string' || !cover) throw new Error('Invalid cover upload.');
    if (!(file instanceof Blob) || file.type !== 'image/jpeg' || !file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose a JPEG photo under 5 MB.');
    return { key, cover, file };
  })
  .handler(async ({ data }): Promise<CarnivalCoverResult> => {
    // Same founder gate as admin/reports. No Pactara-account session required.
    const expected = process.env['FOUNDER_DASHBOARD_KEY'];
    if (!expected || data.key !== expected) throw new Error('Unauthorized');
    const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
    const { data: owners, error: ownerError } = await db.from('profiles').select('id').eq('name', 'Pactara');
    if (ownerError) throw new Error('Could not find the Pactara account.');
    const { data: crews, error } = await db.from('groups').select('id,name,owner_id,is_public,ended_at,cover_path')
      .eq('name', data.cover.name).eq('is_public', true).is('ended_at', null);
    if (error) throw new Error('Could not load this crew.');
    const match = matchCarnivalCrew(data.cover.name, owners?.map(o => o.id) ?? [], crews ?? []);
    if (match.status !== 'ready') return { name: data.cover.name, status: match.status };
    const bytes = new Uint8Array(await data.file.arrayBuffer());
    if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Choose a JPEG photo.');
    const { ensureCrewCoverBucket } = await import('../crew-cover.server');
    await ensureCrewCoverBucket(db);
    const storage = db.storage.from('crew-covers');
    const path = `${match.crew.id}/${crypto.randomUUID()}.jpg`;
    const { error: upload } = await storage.upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
    if (upload) throw new Error('Could not upload the cover. Try again.');
    // Atomic null-only write: repeat/overlapping taps never replace a cover.
    const { data: saved, error: update } = await db.from('groups').update({ cover_path: path })
      .eq('id', match.crew.id).eq('name', data.cover.name).eq('owner_id', match.crew.owner_id)
      .eq('is_public', true).is('ended_at', null).is('cover_path', null).select('id').maybeSingle();
    if (update || !saved) {
      const { error: cleanup } = await storage.remove([path]);
      if (cleanup) throw new Error('Could not clean up the unused cover.');
      if (update) throw new Error('Could not save the cover. Try again.');
      const { data: current, error: rereadError } = await db.from('groups').select('id,name,owner_id,is_public,ended_at,cover_path').eq('id', match.crew.id);
      if (rereadError) throw new Error('Could not recheck this crew.');
      const recheck = matchCarnivalCrew(data.cover.name, [match.crew.owner_id], current ?? []);
      return { name: data.cover.name, status: recheck.status === 'ready' ? 'error' : recheck.status };
    }
    return { name: data.cover.name, status: 'applied' };
  });