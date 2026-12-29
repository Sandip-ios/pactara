/**
 * Meal and workout photos kept on the phone.
 *
 * The hosting only gives files under /assets/ a one-year lifetime (checked on
 * the live site: /assets/* answers "max-age=31536000, immutable", while
 * /meal-photos/* and /plan-setup/* answer with no lifetime at all). So the
 * build copies both folders under /assets/, inside a folder named after a
 * fingerprint of every photo in it:
 *
 *   /assets/meal-photos-3fa91c2e/<slug>.webp
 *
 * The app only needs that one folder name (no list, no imports), and changing,
 * adding or removing any photo gives the folder a new name. The original
 * files stay in public/, so every old address keeps working.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

export const PHOTO_FOLDERS = [
  { folder: "meal-photos", constant: "__MEAL_PHOTOS_BASE__" },
  { folder: "plan-setup", constant: "__PLAN_SETUP_PHOTOS_BASE__" },
  // Small versions of the meal photos for the Discover wall (scripts/make-small-photos.ts).
  { folder: "meal-photos-s", constant: "__MEAL_PHOTOS_S_BASE__" },
  { folder: "meal-photos-m", constant: "__MEAL_PHOTOS_M_BASE__" },
  // Small versions of the plan photos the Discover wall uses (same script).
  { folder: "plan-photos-s", constant: "__PLAN_PHOTOS_S_BASE__" },
  { folder: "plan-photos-m", constant: "__PLAN_PHOTOS_M_BASE__" },
  // 400px versions of the diet photos in plan-setup, for the welcome page (same script).
  { folder: "diet-photos-s", constant: "__DIET_PHOTOS_S_BASE__" },
] as const;

function photosIn(root: string, folder: string): { name: string; path: string }[] {
  const dir = join(root, "public", folder);
  return readdirSync(dir).filter((f) => f.endsWith(".webp")).sort().map((name) => ({ name, path: join(dir, name) }));
}

/** The folder's fingerprint: every file name and every byte. */
export function folderFingerprint(root: string, folder: string): string {
  const hash = createHash("sha256");
  for (const f of photosIn(root, folder)) { hash.update(f.name); hash.update("\0"); hash.update(readFileSync(f.path)); }
  return hash.digest("hex").slice(0, 10);
}

export function photoAddresses(root: string = process.cwd()): { define: Record<string, string>; plugin: Plugin } {
  const bases = PHOTO_FOLDERS.map((f) => ({ ...f, base: `assets/${f.folder}-${folderFingerprint(root, f.folder)}` }));
  return {
    // The same folder names for the browser and the server, so both write the same addresses.
    define: Object.fromEntries(bases.map((b) => [b.constant, JSON.stringify(`/${b.base}`)])),
    plugin: {
      name: "pactara-photo-addresses",
      apply: "build",
      applyToEnvironment: (env) => env.name === "client",
      generateBundle() {
        for (const b of bases) for (const f of photosIn(root, b.folder)) this.emitFile({ type: "asset", fileName: `${b.base}/${f.name}`, source: readFileSync(f.path) });
      },
    },
  };
}
