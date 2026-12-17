import type { PluginListenerHandle } from "@capacitor/core";

export type CameraFacing = "front" | "back";
/** The same keys as the web filters (DAY_LOOKS). */
export type CameraLook = "none" | "solid" | "outline" | "inset" | "stack";

export type CameraFilter = {
  look: CameraLook;
  /** One line, already cleaned and uppercased by the app. */
  word: string;
  /** "#RRGGBB". Inset falls back to cream when empty. */
  color: string;
};

export type CameraRecording = {
  /** file:// URL of the MP4 in the app's temporary folder. */
  path: string;
  /** Kept for older code. The app loads the remote site, so this address cannot be fetched: use `readFile`. */
  webPath: string;
  /** Seconds. */
  duration: number;
  width: number;
  height: number;
  mimeType: string;
};

export type CameraErrorCode = "denied" | "unavailable" | "busy" | "not_recording" | "interrupted" | "recording_failed" | "runtime";

export interface PactaraCameraPlugin {
  /** True in native builds that ship this camera, on a phone with a camera. */
  isAvailable(): Promise<{ available: boolean }>;
  /**
   * Asks for camera and microphone access if needed, starts the camera and shows it behind the web view
   * (which turns see-through until `stop`). Rejects with code "denied" when camera access is refused.
   * `audio` is false when the microphone is refused: the clip is then recorded without sound.
   */
  start(options?: { facing?: CameraFacing }): Promise<{ facing: CameraFacing; audio: boolean }>;
  /** Stops the camera, drops any recording in progress and makes the web view solid again. */
  stop(): Promise<void>;
  flip(): Promise<{ facing: CameraFacing }>;
  /** Applies to the live preview and to the recording from the next frame. */
  setFilter(options: CameraFilter): Promise<void>;
  /**
   * One small JPEG data URL per filter, drawn from the current camera frame with the cutout applied.
   * "round" (default) is a square meant for a round crop; "tall" is a 132:200 card.
   * `insetColor` is the color the Inset filter shows (cream until the member picks one).
   */
  getFilterPreviews(options: { word: string; color: string; insetColor?: string; shape?: "round" | "tall" }): Promise<{ previews: Record<CameraLook, string> }>;
  /**
   * Starts recording exactly what the preview shows, with the microphone. Recording ends by itself at
   * `maxSeconds`; the file is then kept until `stopRecording` collects it.
   * `bitrate` defaults to 10,000,000 (10 Mbps); `codec` defaults to "h264".
   */
  startRecording(options?: { maxSeconds?: number; bitrate?: number; codec?: "h264" | "hevc" }): Promise<void>;
  /** Finishes the file (or collects the one that already ended at `maxSeconds`). */
  stopRecording(): Promise<CameraRecording>;
  /**
   * Reads one piece of a recorded clip. `data` is base64, `size` the whole file in bytes, `done` true
   * on the last piece (the file is then deleted). `length` is capped at 2 MB. Only files in the app's
   * temporary folder can be read.
   */
  readFile(options: { path: string; offset: number; length: number }): Promise<{ data: string; size: number; done: boolean }>;

  addListener(eventName: "recordingProgress", listener: (event: { elapsed: number; finished: boolean }) => void): Promise<PluginListenerHandle>;
  addListener(eventName: "error", listener: (event: { message: string; code: CameraErrorCode }) => void): Promise<PluginListenerHandle>;
  removeAllListeners(): Promise<void>;
}
