export type LibraryPermission = "granted" | "limited" | "denied";
export type LibraryAsset = { id: string; thumbnail: string; kind: "photo" | "video"; createdAt: string; duration: number | null };
export type NativeMediaFile = { path: string; name: string; mimeType: string };
export interface PhotoLibraryPlugin {
  requestPermissions(): Promise<{ photos: LibraryPermission }>;
  getRecents(options: { limit: number }): Promise<{ assets: LibraryAsset[] }>;
  getMedia(options: { id: string }): Promise<NativeMediaFile>;
  capture(): Promise<{ cancelled: boolean; file?: NativeMediaFile }>;
  /**
   * Build 1.6+. Reads one piece of a file returned by getMedia or capture. `data` is base64,
   * `size` the whole file in bytes, `done` true on the last piece (the file is then deleted).
   * `length` is capped at 2 MB. Only files in the app's temporary folder can be read.
   */
  readFile(options: { path: string; offset: number; length: number }): Promise<{ data: string; size: number; done: boolean }>;
  openSettings(): Promise<void>;
}
