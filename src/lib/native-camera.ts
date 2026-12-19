/**
 * Web side of the native iPhone check-in camera (`native-plugins/pactara-camera`). Every call is safe
 * in a browser, on Android and in App Store builds from before the camera shipped: there the camera
 * reports unavailable and the check-in keeps its web camera.
 */
import { Capacitor } from "@capacitor/core";
import { PactaraCamera } from "@pactara/camera";
import type { CameraFacing, CameraRecording } from "@pactara/camera";
import { isNative, nativePlatform } from "./native";
import { nativeCameraVersionOk, probeNativeCamera } from "./native-camera-flow";
import { readNativeFileChunks } from "./native-file-read";

const PLUGIN = "PactaraCamera";

/** True only inside an iPhone build that ships the camera plugin. */
export function nativeCameraPossible(): boolean {
  try {
    return isNative() && nativePlatform() === "ios" && Capacitor.isPluginAvailable(PLUGIN);
  } catch {
    return false;
  }
}

export function nativeCameraAvailable(): Promise<boolean> {
  return probeNativeCamera({
    possible: nativeCameraPossible,
    isAvailable: async () => {
      const { App } = await import("@capacitor/app");
      const info = await App.getInfo();
      if (!nativeCameraVersionOk(info.version)) return { available: false };
      return PactaraCamera.isAvailable();
    },
  });
}

export const nativeCamera = PactaraCamera;

// Starting and stopping go to the phone one at a time, so a stop sent while the camera is still
// starting always lands after that start and the web view never stays see-through.
let line: Promise<unknown> = Promise.resolve();
function inLine<T>(task: () => Promise<T>): Promise<T> {
  const next = line.then(task, task);
  line = next.catch(() => undefined);
  return next;
}

export function startNativeCamera(facing: CameraFacing = "front") {
  return inLine(() => PactaraCamera.start({ facing }));
}

export function stopNativeCamera(): Promise<void> {
  return inLine(() => PactaraCamera.stop()).catch(() => undefined);
}

/** The error code the phone attached to a refused call ("denied", "unavailable", ...). */
export function nativeCameraErrorCode(error: unknown): string | null {
  if (error && typeof error === "object" && "code" in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

/**
 * Reads the recorded file into memory, so it can be posted like any other clip. The bytes come
 * through the plugin's readFile in pieces: the clip's file address is never fetched.
 */
export async function readNativeRecording(recording: CameraRecording): Promise<Blob> {
  const clip = await readNativeFileChunks((options) => PactaraCamera.readFile(options), recording.path, recording.mimeType || "video/mp4");
  if (clip.size === 0) throw new Error("The recorded video could not be read.");
  return clip;
}
