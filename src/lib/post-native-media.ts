import { Capacitor } from "@capacitor/core";
import { PactaraPhotoLibrary } from "@pactara/photo-library";
import type { LibraryAsset, LibraryPermission, NativeMediaFile } from "@pactara/photo-library";

export type { LibraryAsset, LibraryPermission };
const PLUGIN = "PactaraPhotoLibrary";

/** Availability is about this installed build, never just iOS vs web. */
export function postMediaCapabilities() {
  const available = Capacitor.isNativePlatform() && Capacitor.isPluginAvailable(PLUGIN);
  // Headers describe actual installed methods, not the JS proxy (which invents methods).
  const headers = typeof window === "undefined" ? undefined : (window as unknown as {
    Capacitor?: { PluginHeaders?: { name: string; methods: { name: string }[] }[] };
  }).Capacitor?.PluginHeaders;
  const header = headers?.find((h) => h.name === PLUGIN);
  const supports = (method: string) => available && (!header || header.methods.some((m) => m.name === method));
  return {
    library: supports("requestPermissions") && supports("getRecents") && supports("getMedia"),
    camera: supports("capture"),
    settings: supports("openSettings"),
    // Only a build whose header lists readFile (1.6+) can hand file bytes to the page.
    nativeRead: available && Boolean(header?.methods.some((m) => m.name === "readFile")),
  };
}

/**
 * What the picker does on this build. Without nativeRead (build 1.5 and older) picked files
 * cannot reach the page, so Recents taps and Camera go to the file inputs instead.
 */
export function postPickerPlan(caps: ReturnType<typeof postMediaCapabilities> = postMediaCapabilities()) {
  const recents = caps.library && caps.nativeRead;
  return {
    recentTap: recents ? "native" : "library",
    autoPick: recents,
    camera: caps.camera && caps.nativeRead ? "native" : "input",
  } as const;
}

export function showLibraryFallback(available: boolean, permission: LibraryPermission | null, failed = false) {
  return !available || permission === "denied" || permission === "limited" || failed;
}

export async function loadPostRecents(): Promise<{ permission: LibraryPermission; assets: LibraryAsset[] } | null> {
  if (!postMediaCapabilities().library) return null;
  const { photos } = await PactaraPhotoLibrary.requestPermissions();
  if (photos === "denied") return { permission: photos, assets: [] };
  const { assets } = await PactaraPhotoLibrary.getRecents({ limit: 60 });
  return { permission: photos, assets: [...assets].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
}

const READ_CHUNK = 1024 * 1024;

function decodeBase64(data: string): Uint8Array<ArrayBuffer> {
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Bytes cross the bridge in chunks. The page is served from the remote site, so a local file
 * address (convertFileSrc) points at the web server, not the phone: never fetch it.
 */
async function readNativeFile(file: NativeMediaFile) {
  if (!postMediaCapabilities().nativeRead) throw new Error("Could not load this photo or video");
  const parts: Blob[] = [];
  let offset = 0;
  for (;;) {
    const chunk = await PactaraPhotoLibrary.readFile({ path: file.path, offset, length: READ_CHUNK });
    const bytes = decodeBase64(chunk.data);
    parts.push(new Blob([bytes]));
    offset += bytes.length;
    if (chunk.done || offset >= chunk.size) break;
    if (!bytes.length) throw new Error("Could not load this photo or video");
  }
  return { blob: new Blob(parts, { type: file.mimeType }), name: file.name };
}

export async function readPostAsset(id: string) {
  const caps = postMediaCapabilities();
  if (!caps.library || !caps.nativeRead) return null;
  return readNativeFile(await PactaraPhotoLibrary.getMedia({ id }));
}

export async function capturePostMedia() {
  const caps = postMediaCapabilities();
  if (!caps.camera || !caps.nativeRead) return null;
  const result = await PactaraPhotoLibrary.capture();
  return result.cancelled || !result.file ? [] : [await readNativeFile(result.file)];
}

export async function openPostPhotoSettings() {
  if (postMediaCapabilities().settings) {
    try { await PactaraPhotoLibrary.openSettings(); return; } catch { /* older bridge */ }
  }
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios") window.location.href = "app-settings:";
}
