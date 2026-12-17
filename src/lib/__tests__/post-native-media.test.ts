import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const bridge = vi.hoisted(() => ({
  requestPermissions: vi.fn(), getRecents: vi.fn(), getMedia: vi.fn(), capture: vi.fn(), openSettings: vi.fn(), readFile: vi.fn(),
}));
const native = vi.hoisted(() => ({ native: true, available: false, convertFileSrc: vi.fn((path: string) => path) }));
vi.mock("@capacitor/core", () => ({ Capacitor: {
  isNativePlatform: () => native.native,
  isPluginAvailable: (name: string) => native.available && name === "PactaraPhotoLibrary",
  getPlatform: () => "ios", convertFileSrc: native.convertFileSrc,
} }));
vi.mock("@pactara/photo-library", () => ({ PactaraPhotoLibrary: bridge }));
import { capturePostMedia, loadPostRecents, postMediaCapabilities, postPickerPlan, readPostAsset, showLibraryFallback } from "../post-native-media";

beforeEach(() => { vi.clearAllMocks(); native.native = true; native.available = false; });
afterEach(() => vi.unstubAllGlobals());
describe("New post installed native capabilities", () => {
  it("native without the plugin exposes Library and calls no native methods", async () => {
    expect(postMediaCapabilities()).toEqual({ library: false, camera: false, settings: false, nativeRead: false });
    expect(showLibraryFallback(false, null)).toBe(true);
    expect(await loadPostRecents()).toBeNull();
    expect(await capturePostMedia()).toBeNull();
    expect(await readPostAsset("missing")).toBeNull();
    for (const method of Object.values(bridge)) expect(method).not.toHaveBeenCalled();
  });
  it("web never calls native even if a JS plugin proxy exists", async () => {
    native.native = false; native.available = true;
    expect(await loadPostRecents()).toBeNull();
    expect(bridge.requestPermissions).not.toHaveBeenCalled();
  });
  it("available plugin requests permission first and sorts newest first", async () => {
    native.available = true;
    const older = { id: "old", createdAt: "2026-11-25T10:00:00Z" };
    const newest = { id: "new", createdAt: "2026-11-27T10:00:00Z" };
    bridge.requestPermissions.mockResolvedValue({ photos: "granted" });
    bridge.getRecents.mockResolvedValue({ assets: [older, newest] });
    expect(await loadPostRecents()).toEqual({ permission: "granted", assets: [newest, older] });
    expect(bridge.requestPermissions.mock.invocationCallOrder[0]).toBeLessThan(bridge.getRecents.mock.invocationCallOrder[0] ?? 0);
    expect(bridge.getRecents).toHaveBeenCalledWith({ limit: 60 });
    expect(showLibraryFallback(true, "granted")).toBe(false);
  });
  it("denied permission shows fallback without loading photos", async () => {
    native.available = true;
    bridge.requestPermissions.mockResolvedValue({ photos: "denied" });
    expect(await loadPostRecents()).toEqual({ permission: "denied", assets: [] });
    expect(bridge.getRecents).not.toHaveBeenCalled();
    expect(showLibraryFallback(true, "denied")).toBe(true);
  });
  it("limited permission loads accessible Recents and keeps Library fallback", async () => {
    native.available = true;
    bridge.requestPermissions.mockResolvedValue({ photos: "limited" });
    bridge.getRecents.mockResolvedValue({ assets: [] });
    expect((await loadPostRecents())?.permission).toBe("limited");
    expect(bridge.getRecents).toHaveBeenCalledOnce();
    expect(showLibraryFallback(true, "limited")).toBe(true);
  });
  it("partial native headers never call methods not present", async () => {
    native.available = true;
    vi.stubGlobal("window", { Capacitor: { PluginHeaders: [{ name: "PactaraPhotoLibrary", methods: [{ name: "capture" }] }] } });
    expect(postMediaCapabilities()).toEqual({ library: false, camera: true, settings: false, nativeRead: false });
    expect(await loadPostRecents()).toBeNull();
    expect(bridge.requestPermissions).not.toHaveBeenCalled();
  });
  it("camera cancel does not trigger a fallback or import", async () => {
    native.available = true; headers(BUILD_16); bridge.capture.mockResolvedValue({ cancelled: true });
    expect(await capturePostMedia()).toEqual([]);
    expect(bridge.capture).toHaveBeenCalledOnce();
  });
  it("native read failure retains a working Library fallback", () => {
    expect(showLibraryFallback(true, "granted", true)).toBe(true);
  });
});

const BUILD_15 = ["requestPermissions", "getRecents", "getMedia", "capture", "openSettings"];
const BUILD_16 = [...BUILD_15, "readFile"];
function headers(methods: string[] | null) {
  vi.stubGlobal("window", { Capacitor: { PluginHeaders: methods ? [{ name: "PactaraPhotoLibrary", methods: methods.map((name) => ({ name })) }] : [] } });
}

describe("New post native file reading", () => {
  it("nativeRead is on only when the installed plugin lists readFile", () => {
    native.available = true;
    headers(BUILD_15);
    expect(postMediaCapabilities()).toEqual({ library: true, camera: true, settings: true, nativeRead: false });
    headers(BUILD_16);
    expect(postMediaCapabilities().nativeRead).toBe(true);
    headers(null); // no header to prove it: never assume
    expect(postMediaCapabilities().nativeRead).toBe(false);
    native.native = false; headers(BUILD_16);
    expect(postMediaCapabilities().nativeRead).toBe(false);
  });
  it("build 1.5: a Recents tap opens Library, nothing is auto-picked and Camera uses the file input", () => {
    native.available = true; headers(BUILD_15);
    expect(postPickerPlan()).toEqual({ recentTap: "library", autoPick: false, camera: "input" });
  });
  it("build 1.6: Recents, the first pick and Camera stay native", () => {
    native.available = true; headers(BUILD_16);
    expect(postPickerPlan()).toEqual({ recentTap: "native", autoPick: true, camera: "native" });
  });
  it("build 1.5 never exports a file or fetches a local file address", async () => {
    native.available = true; headers(BUILD_15);
    const fetchSpy = vi.fn(); vi.stubGlobal("fetch", fetchSpy);
    expect(await readPostAsset("a")).toBeNull();
    expect(await capturePostMedia()).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(native.convertFileSrc).not.toHaveBeenCalled();
    expect(bridge.getMedia).not.toHaveBeenCalled();
    expect(bridge.capture).not.toHaveBeenCalled();
    expect(bridge.readFile).not.toHaveBeenCalled();
  });
  it("build 1.6 reassembles the chunks into one file of the right type without fetching", async () => {
    native.available = true; headers(BUILD_16);
    const fetchSpy = vi.fn(); vi.stubGlobal("fetch", fetchSpy);
    const bytes = Uint8Array.from({ length: 10 }, (_, i) => i * 20);
    bridge.getMedia.mockResolvedValue({ path: "file:///tmp/a.mp4", name: "a.mp4", mimeType: "video/mp4" });
    bridge.readFile.mockImplementation(async ({ offset }: { offset: number }) => {
      const part = bytes.slice(offset, offset + 4);
      return { data: btoa(String.fromCharCode(...part)), size: bytes.length, done: offset + part.length >= bytes.length };
    });
    const file = await readPostAsset("a");
    expect(file?.name).toBe("a.mp4");
    expect(file?.blob.type).toBe("video/mp4");
    expect(new Uint8Array(await file!.blob.arrayBuffer())).toEqual(bytes);
    expect(bridge.readFile.mock.calls.map(([o]) => (o as { offset: number }).offset)).toEqual([0, 4, 8]);
    expect(bridge.readFile).toHaveBeenCalledWith({ path: "file:///tmp/a.mp4", offset: 0, length: 1024 * 1024 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(native.convertFileSrc).not.toHaveBeenCalled();
  });
  it("build 1.6 camera capture is read through the same chunks", async () => {
    native.available = true; headers(BUILD_16);
    bridge.capture.mockResolvedValue({ cancelled: false, file: { path: "file:///tmp/c.jpg", name: "c.jpg", mimeType: "image/jpeg" } });
    bridge.readFile.mockResolvedValue({ data: btoa("abc"), size: 3, done: true });
    const files = await capturePostMedia();
    expect(files).toHaveLength(1);
    expect(await files?.[0]?.blob.text()).toBe("abc");
  });
  it("a read that stalls before the end fails instead of looping", async () => {
    native.available = true; headers(BUILD_16);
    bridge.getMedia.mockResolvedValue({ path: "file:///tmp/a.jpg", name: "a.jpg", mimeType: "image/jpeg" });
    bridge.readFile.mockResolvedValue({ data: "", size: 5, done: false });
    await expect(readPostAsset("a")).rejects.toThrow();
    expect(bridge.readFile).toHaveBeenCalledOnce();
  });
});
