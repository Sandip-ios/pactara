import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PNG } from 'pngjs';
import { signAvatarThumbs } from '../media-urls';
import { loadImage } from '../og-card.server';

afterEach(() => vi.restoreAllMocks());

describe('OG storage avatars', () => {
  it('signs the production bare-path shape in avatars with original PNG format and decodes it', async () => {
    const path = '5f368c58-3517-4dae-98e3-05c649f97f70/avatar-1790000581191.png';
    const signedUrl = 'https://storage.example/storage/v1/render/image/sign/avatars/' + path + '?token=test';
    const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl } });
    const from = vi.fn().mockReturnValue({ createSignedUrl });
    const client = { storage: { from } } as unknown as SupabaseClient;
    const urls = await signAvatarThumbs(client, [path], 400, 'origin');
    expect(from).toHaveBeenCalledWith('avatars');
    expect(createSignedUrl).toHaveBeenCalledWith(path, 3600, { transform: { width: 400, height: 400, resize: 'cover', quality: 75, format: 'origin' } });
    const png = new PNG({ width: 2, height: 2 });
    png.data.fill(255);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(new Uint8Array(PNG.sync.write(png)), { headers: { 'Content-Type': 'image/png' } }));
    for (const context of ['profile', 'workout']) {
      const image = await loadImage(urls.get(path), context);
      expect(image?.width).toBe(2);
      expect(image?.height).toBe(2);
    }
  });
  it('leaves normal page thumbnail transforms unchanged', async () => {
    const createSignedUrl = vi.fn().mockResolvedValue({ data: { signedUrl: 'https://storage.example/photo' } });
    const client = { storage: { from: () => ({ createSignedUrl }) } } as unknown as SupabaseClient;
    await signAvatarThumbs(client, ['member/avatar.png']);
    expect(createSignedUrl).toHaveBeenCalledWith('member/avatar.png', 3600, { transform: { width: 192, height: 192, resize: 'cover', quality: 75 } });
  });
  it('logs format and HTTP failures without leaking signed URLs', async () => {
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, 'fetch');
    fetch.mockResolvedValueOnce(new Response('RIFFxxxxWEBP', { headers: { 'Content-Type': 'image/webp' } }));
    expect(await loadImage('https://storage.example/photo?token=private', 'profile')).toBeNull();
    expect(log).toHaveBeenCalledWith('[og/profile] image fallback: unsupported format or decoder failure', { contentType: 'image/webp', bytes: 12 });
    fetch.mockResolvedValueOnce(new Response('', { status: 404 }));
    expect(await loadImage('https://storage.example/missing', 'workout')).toBeNull();
    expect(log).toHaveBeenCalledWith('[og/workout] image fallback: fetch failed', { status: 404 });
    expect(JSON.stringify(log.mock.calls)).not.toContain('private');
  });
});
const { storageDownload, profileLookup } = vi.hoisted(() => ({ storageDownload: vi.fn(), profileLookup: vi.fn() }));
vi.mock('@/integrations/supabase/client.server', () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ ilike: () => ({ limit: () => ({ maybeSingle: profileLookup }) }) }) }),
    storage: { from: (bucket: string) => { expect(bucket).toBe('avatars'); return { download: storageDownload }; } },
  },
}));

it('recovers the original PNG from the bare path without depending on the image transformer', async () => {
  const path = '5f368c58-3517-4dae-98e3-05c649f97f70/avatar-1790000581191.png';
  profileLookup.mockResolvedValue({ data: { avatar_url: path, app_version: 'new', new_version_enabled: true, birthday: '1990-01-01' } });
  const png = new PNG({ width: 3, height: 3 });
  png.data.fill(255);
  storageDownload.mockResolvedValue({ data: new Blob([new Uint8Array(PNG.sync.write(png))]), error: null });
  const { originalPublicAvatar } = await import('../public-profile.server');
  const bytes = await originalPublicAvatar('josetogbe');
  expect(storageDownload).toHaveBeenCalledWith(path);
  expect(bytes?.[0]).toBe(0x89);
  expect(bytes?.[1]).toBe(0x50);
});
