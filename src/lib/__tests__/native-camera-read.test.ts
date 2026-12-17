import { beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({ readFile: vi.fn(), isAvailable: vi.fn() }));
const convertFileSrc = vi.hoisted(() => vi.fn((path: string) => path));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios", isPluginAvailable: () => true, convertFileSrc } }));
vi.mock("@pactara/camera", () => ({ PactaraCamera: bridge }));

import { readNativeRecording } from "../native-camera";
import { NATIVE_READ_CHUNK, readNativeFileChunks } from "../native-file-read";

const recording = { path: "file:///tmp/checkin-1.mp4", webPath: "capacitor://localhost/_capacitor_file_/tmp/checkin-1.mp4", duration: 5, width: 1080, height: 1920, mimeType: "video/mp4" };
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

beforeEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("native check-in clip read", () => {
  it("reassembles the clip from chunks and never fetches a file address", async () => {
    const fetchSpy = vi.fn(); vi.stubGlobal("fetch", fetchSpy);
    const bytes = Uint8Array.from({ length: 11 }, (_, i) => 250 - i * 3);
    bridge.readFile.mockImplementation(async ({ offset }: { offset: number }) => {
      const part = bytes.slice(offset, offset + 5);
      return { data: b64(part), size: bytes.length, done: offset + part.length >= bytes.length };
    });
    const clip = await readNativeRecording(recording);
    expect(clip.type).toBe("video/mp4");
    expect(new Uint8Array(await clip.arrayBuffer())).toEqual(bytes);
    expect(bridge.readFile.mock.calls.map(([o]) => o)).toEqual([0, 5, 10].map((offset) => ({ path: recording.path, offset, length: NATIVE_READ_CHUNK })));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(convertFileSrc).not.toHaveBeenCalled();
  });
  it("falls back to video/mp4 when the phone gives no type", async () => {
    bridge.readFile.mockResolvedValue({ data: btoa("x"), size: 1, done: true });
    expect((await readNativeRecording({ ...recording, mimeType: "" })).type).toBe("video/mp4");
  });
  it("an empty clip or a failed read is an error, with no fetch fallback", async () => {
    const fetchSpy = vi.fn(); vi.stubGlobal("fetch", fetchSpy);
    bridge.readFile.mockResolvedValue({ data: "", size: 0, done: true });
    await expect(readNativeRecording(recording)).rejects.toThrow();
    bridge.readFile.mockRejectedValue(new Error("File unavailable"));
    await expect(readNativeRecording(recording)).rejects.toThrow("File unavailable");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
  it("a read that stalls before the end stops instead of looping", async () => {
    const read = vi.fn().mockResolvedValue({ data: "", size: 9, done: false });
    await expect(readNativeFileChunks(read, "file:///tmp/a", "video/mp4")).rejects.toThrow();
    expect(read).toHaveBeenCalledOnce();
  });
});
