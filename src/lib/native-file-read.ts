/**
 * Reads a file from the phone's temporary folder across the native bridge, piece by piece.
 * The iPhone app loads the remote site, so a local file address (convertFileSrc, webPath)
 * resolves to the web server instead of the phone: native files are never fetched by URL.
 */
export type NativeFileChunk = { data: string; size: number; done: boolean };
export type NativeFileReader = (options: { path: string; offset: number; length: number }) => Promise<NativeFileChunk>;

export const NATIVE_READ_CHUNK = 1024 * 1024;

function decodeBase64(data: string): Uint8Array<ArrayBuffer> {
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/** The phone deletes the file after the last piece, so each file can be read once. */
export async function readNativeFileChunks(read: NativeFileReader, path: string, mimeType: string): Promise<Blob> {
  const parts: Blob[] = [];
  let offset = 0;
  for (;;) {
    const chunk = await read({ path, offset, length: NATIVE_READ_CHUNK });
    const bytes = decodeBase64(chunk.data);
    parts.push(new Blob([bytes]));
    offset += bytes.length;
    if (chunk.done || offset >= chunk.size) break;
    if (!bytes.length) throw new Error("The file could not be read.");
  }
  return new Blob(parts, { type: mimeType });
}
