/**
 * True for a picture of our own exercise characters ("pactara-..." file name).
 * They fill the frame, so they are never zoomed or cropped the way RepDB's drawings are.
 */
export function isPactaraArt(image: string | null | undefined): boolean {
  const path = image?.split(/[?#]/)[0] ?? "";
  return path.slice(path.lastIndexOf("/") + 1).startsWith("pactara-");
}
