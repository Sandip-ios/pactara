import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pickFromNativeLibrary } from '../media-picker';

const mocks = vi.hoisted(() => ({ pickMedia: vi.fn(), native: vi.fn(), available: vi.fn(), convert: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: mocks.native, isPluginAvailable: mocks.available, convertFileSrc: mocks.convert } }));
vi.mock('@capawesome/capacitor-file-picker', () => ({ FilePicker: { pickMedia: mocks.pickMedia } }));

describe('native library photo reads', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.native.mockReturnValue(true);
    mocks.available.mockReturnValue(true);
    mocks.convert.mockReturnValue('native-photo');
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('reads a single cover as base64 with a JPEG fallback', async () => {
    mocks.pickMedia.mockResolvedValue({ files: [{ name: 'cover', data: btoa('photo') }] });
    const files = await pickFromNativeLibrary(1);
    expect(mocks.pickMedia).toHaveBeenCalledWith({ limit: 1, ordered: true, skipTranscoding: false, readData: true });
    expect(files?.[0]?.blob.type).toBe('image/jpeg');
    expect(await files?.[0]?.blob.text()).toBe('photo');
  });

  it('keeps the supplied MIME type', async () => {
    mocks.pickMedia.mockResolvedValue({ files: [{ name: 'cover.png', data: btoa('png'), mimeType: 'image/png' }] });
    expect((await pickFromNativeLibrary(1))?.[0]?.blob.type).toBe('image/png');
  });

  it('does not request base64 for multi-pick videos and preserves blobs', async () => {
    const blob = new Blob(['video'], { type: 'video/mp4' });
    mocks.pickMedia.mockResolvedValue({ files: [{ name: 'video', blob }] });
    expect((await pickFromNativeLibrary(4))?.[0]?.blob).toBe(blob);
    expect(mocks.pickMedia).toHaveBeenCalledWith({ limit: 4, ordered: true, skipTranscoding: false });
  });

  it('tries the converted path when webPath cannot be read', async () => {
    mocks.pickMedia.mockResolvedValue({ files: [{ name: 'cover', webPath: 'broken', path: '/photo', mimeType: 'image/jpeg' }] });
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('unreadable')).mockResolvedValueOnce(new Response('photo', { headers: { 'Content-Type': 'image/jpeg' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await (await pickFromNativeLibrary(1))?.[0]?.blob.text()).toBe('photo');
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual(['broken', 'native-photo']);
  });

  it('logs the real error message and code before rethrowing', async () => {
    const error = Object.assign(new Error('Photo unavailable'), { code: 'READ_FAILED' });
    mocks.pickMedia.mockRejectedValue(error);
    await expect(pickFromNativeLibrary(1)).rejects.toBe(error);
    expect(console.error).toHaveBeenCalledWith('[media-picker] Failed to read picked media', { message: 'Photo unavailable', code: 'READ_FAILED' });
  });

  it('does nothing on cancellation', async () => {
    mocks.pickMedia.mockRejectedValue(new Error('User cancelled'));
    expect(await pickFromNativeLibrary(1)).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
  });
});