import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Storage URL signing for feed/profile media.
 *
 * Original uploads are large (phone photos up to ~12 MB, avatars included),
 * so images are signed through the storage image transformer at the size they
 * are displayed. Videos can't be transformed, so they are batch-signed as-is.
 */
const TTL = 60 * 60;
const VIDEO_RE = /\.(mp4|mov|webm|m4v|ogg)$/i;

export const isVideoPath = (path: string) => VIDEO_RE.test(path);

async function signImages(
  supabase: SupabaseClient,
  bucket: string,
  paths: string[],
  width: number,
  height?: number,
  format?: "origin",
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  await Promise.all(
    paths.map(async (path) => {
      const { data } = await supabase.storage.from(bucket).createSignedUrl(path, TTL, {
        transform: height
          ? { width, height, resize: "cover", quality: 75, ...(format ? { format } : {}) }
          : { width, resize: "contain", quality: 75, ...(format ? { format } : {}) },
      });
      if (data?.signedUrl) out.set(path, data.signedUrl);
    }),
  );
  return out;
}

/** Small square avatar thumbnails (default 192px — enough for 3x screens at 64px). */
export async function signAvatarThumbs(
  supabase: SupabaseClient,
  paths: (string | null | undefined)[],
  size = 192,
  format?: "origin",
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => !!p && !p.startsWith("http"))));
  return signImages(supabase, "avatars", unique, size, size, format);
}

/** Check-in / comment media: images resized for phone screens, videos signed in one batch. */
export async function signFeedMedia(
  supabase: SupabaseClient,
  paths: (string | null | undefined)[],
  bucket = "chat-photos",
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => !!p && !p.startsWith("http"))));
  const videos = unique.filter(isVideoPath);
  const images = unique.filter((p) => !isVideoPath(p));
  const [imageMap, videoRes] = await Promise.all([
    signImages(supabase, bucket, images, 1080),
    videos.length
      ? supabase.storage.from(bucket).createSignedUrls(videos, TTL)
      : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
  ]);
  for (const v of videoRes.data ?? []) {
    if (v.path && v.signedUrl) imageMap.set(v.path, v.signedUrl);
  }
  return imageMap;
}

/** Poster frame stored next to each check-in video (`<video path>.poster.jpg`). */
export const posterPathFor = (videoPath: string) => `${videoPath}.poster.jpg`;

/** Signed poster URLs for videos that have one; videos without a poster are skipped. */
export async function signVideoPosters(
  supabase: SupabaseClient,
  paths: (string | null | undefined)[],
  bucket = "chat-photos",
): Promise<Map<string, string>> {
  const videos = Array.from(
    new Set(paths.filter((p): p is string => !!p && !p.startsWith("http") && isVideoPath(p))),
  );
  const out = new Map<string, string>();
  if (!videos.length) return out;
  const { data } = await supabase.storage
    .from(bucket)
    .createSignedUrls(videos.map(posterPathFor), TTL);
  (data ?? []).forEach((row, i) => {
    if (row?.signedUrl && !row.error) out.set(videos[i], row.signedUrl);
  });
  return out;
}

/** Activity thumbnails never download full videos; legacy videos can use a play placeholder. */
export async function signActivityThumbs(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path) && !path?.startsWith('http')))];
  const [images, posters] = await Promise.all([
    signImages(supabase, 'chat-photos', unique.filter(path => !isVideoPath(path)), 132, 132),
    signVideoPosters(supabase, unique),
  ]);
  return new Map([...images, ...posters]);
}

/** Profile/Saved grid tiles: images cropped to 4:5 at 3x tile size, videos use their poster frame. */
export async function signGridThumbs(supabase: SupabaseClient, paths: (string | null | undefined)[]) {
  const unique = [...new Set(paths.filter((path): path is string => Boolean(path) && !path?.startsWith('http')))];
  const [images, posters] = await Promise.all([
    signImages(supabase, 'chat-photos', unique.filter(path => !isVideoPath(path)), 360, 450),
    signVideoPosters(supabase, unique),
  ]);
  return new Map([...images, ...posters]);
}
