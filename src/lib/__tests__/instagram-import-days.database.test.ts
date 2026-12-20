import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult, type ImportResult } from "../instagram-import";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
async function admin<T>(path: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const r = await fetch(`${base}${path}`, { method, headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json", Prefer: "return=representation" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const t = await r.text();
  return { ok: r.ok, status: r.status, data: (t ? JSON.parse(t) : null) as T };
}

const ex = (day: number, name: string) => ({ day, name, equipment: "", sets: 3, reps: "8-10", notes: "" });
const twoDays: ImportResult = {
  ...shapeImportResult({
    kind: "workout", title: "Optimal legs", complete: true, missing: "", muscles: ["Legs"],
    days: [{ number: 1, focus: "Quads" }, { number: 2, focus: "Hamstrings & Glutes" }],
    exercises: [ex(1, "Test Quad Move A"), ex(1, "Test Quad Move B"), ex(2, "Test Ham Move A")],
  }),
  version: IMPORT_RESULT_VERSION,
};
const oneDay: ImportResult = { ...shapeImportResult({ kind: "workout", title: "Quick arms", exercises: [ex(1, "Test Arm Move A")] }), version: IMPORT_RESULT_VERSION };

// Draft-local only: runs the real save against this draft's own database.
describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("saving a reel split into days", () => {
  const users: string[] = [];
  const codes: string[] = [];
  afterAll(async () => {
    for (const id of users) await admin(`/auth/v1/admin/users/${id}`, "DELETE");
    for (const code of codes) await admin(`/rest/v1/instagram_imports?shortcode=eq.${code}`, "DELETE");
  });
  const member = async () => {
    const u = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email: `${randomUUID()}@example.com`, password: randomUUID(), email_confirm: true });
    users.push(u.data.id);
    return u.data.id;
  };
  const reel = async (result: ImportResult) => {
    const shortcode = `T${randomUUID().replace(/-/g, "").slice(0, 10)}`;
    codes.push(shortcode);
    const made = await admin("/rest/v1/instagram_imports", "POST", { shortcode, source_url: `https://www.instagram.com/reel/${shortcode}/`, creator_username: "coachtest", result });
    expect(made.ok).toBe(true);
    return shortcode;
  };
  const ctx = async (userId: string) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return { supabase: supabaseAdmin as never, userId };
  };
  const saved = async (userId: string, shortcode: string) =>
    (await admin<{ id: string; name: string; source_day: number | null; source_name: string; source_url: string; exercises: unknown[] }[]>(`/rest/v1/workouts?user_id=eq.${userId}&source_url=eq.https://www.instagram.com/reel/${shortcode}/&select=id,name,source_day,source_name,source_url,exercises&order=source_day`)).data;

  it("creates one workout per day in day order with the credit and reel link, once; Undo removes them all", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const userId = await member();
    const shortcode = await reel(twoDays);
    const first = await saveImportServer(await ctx(userId), shortcode);
    expect(first).toMatchObject({ status: "saved", kind: "workout" });
    if (first.status !== "saved") return;
    expect(first.ids).toHaveLength(2);
    const rows = await saved(userId, shortcode);
    expect(rows.map((w) => [w.name, w.source_day, w.source_name, w.exercises.length])).toEqual([
      ["Optimal legs: Day 1", 1, "@coachtest", 2],
      ["Optimal legs: Day 2", 2, "@coachtest", 1],
    ]);
    expect(rows.map((w) => w.id)).toEqual(first.ids);

    const again = await saveImportServer(await ctx(userId), shortcode);
    expect(again).toMatchObject({ status: "exists", ids: first.ids });
    expect(await saved(userId, shortcode)).toHaveLength(2);

    // Undo: the toast deletes every id the save returned.
    for (const id of first.ids) await admin(`/rest/v1/workouts?id=eq.${id}&user_id=eq.${userId}`, "DELETE");
    expect(await saved(userId, shortcode)).toHaveLength(0);
  });

  it("saves only the missing day when one was saved before", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const userId = await member();
    const shortcode = await reel(twoDays);
    const first = await saveImportServer(await ctx(userId), shortcode);
    if (first.status !== "saved") throw new Error("not saved");
    await admin(`/rest/v1/workouts?id=eq.${first.ids[1]}`, "DELETE");
    const second = await saveImportServer(await ctx(userId), shortcode);
    expect(second).toMatchObject({ status: "saved" });
    if (second.status === "saved") expect(second.ids).toHaveLength(1);
    expect((await saved(userId, shortcode)).map((w) => w.source_day)).toEqual([1, 2]);
  });

  it("keeps a one-day reel as one workout with no day number", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const userId = await member();
    const shortcode = await reel(oneDay);
    const first = await saveImportServer(await ctx(userId), shortcode);
    expect(first).toMatchObject({ status: "saved" });
    expect((await saved(userId, shortcode)).map((w) => [w.name, w.source_day])).toEqual([["Quick arms", null]]);
    expect(await saveImportServer(await ctx(userId), shortcode)).toMatchObject({ status: "exists" });
  });

  it("allows each day of a reel once per member and refuses a second copy of the same day", async () => {
    const userId = await member();
    const other = await member();
    const source_url = `https://www.instagram.com/reel/U${randomUUID().slice(0, 8)}/`;
    const add = (user_id: string, source_day: number | null) => admin("/rest/v1/workouts", "POST", { user_id, name: "Legs", source_url, source_day });
    expect((await add(userId, 1)).ok).toBe(true);
    expect((await add(userId, 2)).ok).toBe(true);
    expect((await add(userId, 1)).status).toBe(409);
    expect((await add(other, 1)).ok).toBe(true);
    const single = `${source_url}x/`;
    const one = (user_id: string) => admin("/rest/v1/workouts", "POST", { user_id, name: "Arms", source_url: single });
    expect((await one(userId)).ok).toBe(true);
    expect((await one(userId)).status).toBe(409);
  });
});
