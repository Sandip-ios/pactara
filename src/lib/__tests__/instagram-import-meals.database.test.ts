import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult, type ImportResult } from "../instagram-import";

const base = "http://127.0.0.1:8001";
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
async function admin<T>(path: string, method = "GET", body?: unknown): Promise<{ ok: boolean; status: number; data: T }> {
  const r = await fetch(`${base}${path}`, { method, headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json", Prefer: "return=representation" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const t = await r.text();
  return { ok: r.ok, status: r.status, data: (t ? JSON.parse(t) : null) as T };
}

const food = (name: string, grams: number, estimated: boolean) => ({ name, lookup: name.toLowerCase(), amount: grams, unit: "g", grams, estimated, calories: grams * 2, protein: grams / 5, carbs: 0, fat: grams / 10 });
const ideas: ImportResult = {
  ...shapeImportResult({
    kind: "meal", title: "Test food rotation", complete: true, missing: "", foods: [],
    mealIdeas: [
      { title: "Test steak plate", emoji: "🥩", foods: [food("Test steak", 200, true), food("Test potatoes", 150, true)] },
      { title: "Test salmon tacos", emoji: "🌮", foods: [food("Test salmon", 150, true)] },
      { title: "Test beef bowl", emoji: "🍚", foods: [food("Test beef mince", 180, false), food("Test rice", 200, true)] },
    ],
  }),
  version: IMPORT_RESULT_VERSION,
};
const oneMeal: ImportResult = { ...shapeImportResult({ kind: "meal", title: "Test protein oats", foods: [{ name: "Test oats", amount: 80, unit: "g", grams: 80, section: "", calories: 300 }], mealIdeas: [] }), version: IMPORT_RESULT_VERSION };

type MealRow = { id: string; name: string; source_idea: number | null; source_name: string; source_url: string; snapshot: { foods: { name: string; amount: number; unit: string; grams: number }[]; items: { name: string; amount: string }[] } };

// Draft-local only: runs the real save against this draft's own database.
describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("saving a reel of meal ideas", () => {
  const users: string[] = [];
  const codes: string[] = [];
  afterAll(async () => {
    for (const id of users) await admin(`/auth/v1/admin/users/${id}`, "DELETE");
    for (const code of codes) await admin(`/rest/v1/instagram_imports?shortcode=eq.${code}`, "DELETE");
  });
  /** A new-version member, signed in as themselves (the save reads their own settings). */
  const member = async () => {
    const email = `${randomUUID()}@example.com`;
    const password = randomUUID();
    const u = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email, password, email_confirm: true });
    users.push(u.data.id);
    await admin(`/rest/v1/profiles?id=eq.${u.data.id}`, "PATCH", { app_version: "new", new_version_enabled: true });
    const session = await admin<{ access_token: string }>("/auth/v1/token?grant_type=password", "POST", { email, password });
    const supabase = createClient(base, key(), { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${session.data.access_token}` } } });
    return { supabase: supabase as never, userId: u.data.id };
  };
  const reel = async (result: ImportResult) => {
    const shortcode = `M${randomUUID().replace(/-/g, "").slice(0, 10)}`;
    codes.push(shortcode);
    const made = await admin("/rest/v1/instagram_imports", "POST", { shortcode, source_url: `https://www.instagram.com/reel/${shortcode}/`, creator_username: "cooktest", result });
    expect(made.ok).toBe(true);
    return shortcode;
  };
  const saved = async (userId: string, shortcode: string) =>
    (await admin<MealRow[]>(`/rest/v1/meals?user_id=eq.${userId}&source_url=eq.https://www.instagram.com/reel/${shortcode}/&select=id,name,source_idea,source_name,source_url,snapshot&order=source_idea`)).data;
  const ownFoods = async (userId: string) => (await admin<{ id: string }[]>(`/rest/v1/meal_foods?owner_id=eq.${userId}&select=id`)).data.length;

  it("creates one meal per idea in order with the credit and reel link, once; Undo removes them all", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const ctx = await member();
    const shortcode = await reel(ideas);
    const first = await saveImportServer(ctx, shortcode);
    expect(first).toMatchObject({ status: "saved", kind: "meal" });
    if (first.status !== "saved") return;
    expect(first.ids).toHaveLength(3);
    const rows = await saved(ctx.userId, shortcode);
    expect(rows.map((m) => [m.name, m.source_idea, m.source_name, m.source_url, m.snapshot.foods.length])).toEqual([
      ["Test steak plate", 1, "@cooktest", `https://www.instagram.com/reel/${shortcode}/`, 2],
      ["Test salmon tacos", 2, "@cooktest", `https://www.instagram.com/reel/${shortcode}/`, 1],
      ["Test beef bowl", 3, "@cooktest", `https://www.instagram.com/reel/${shortcode}/`, 2],
    ]);
    expect(rows.map((m) => m.id)).toEqual(first.ids);
    // Saved meals are normal meals: the amounts, with no "~" and no estimate marks.
    expect(rows[0]?.snapshot.items).toEqual([{ name: "Test steak", amount: "200 g" }, { name: "Test potatoes", amount: "150 g" }]);
    expect(JSON.stringify(rows.map((m) => m.snapshot))).not.toMatch(/~|estimated/);
    expect(await ownFoods(ctx.userId)).toBe(5);

    const again = await saveImportServer(ctx, shortcode);
    expect(again).toMatchObject({ status: "exists", kind: "meal", ids: first.ids });
    expect(await saved(ctx.userId, shortcode)).toHaveLength(3);
    expect(await ownFoods(ctx.userId)).toBe(5);

    // Undo: the toast removes every id the save returned.
    for (const id of first.ids) await admin(`/rest/v1/meals?id=eq.${id}&user_id=eq.${ctx.userId}`, "DELETE");
    expect(await saved(ctx.userId, shortcode)).toHaveLength(0);
  });

  it("saves only the missing meal when the others were saved before", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const ctx = await member();
    const shortcode = await reel(ideas);
    const first = await saveImportServer(ctx, shortcode);
    if (first.status !== "saved") throw new Error("not saved");
    await admin(`/rest/v1/meals?id=eq.${first.ids[1]}`, "DELETE");
    const second = await saveImportServer(ctx, shortcode);
    expect(second).toMatchObject({ status: "saved" });
    if (second.status === "saved") expect(second.ids).toHaveLength(1);
    expect((await saved(ctx.userId, shortcode)).map((m) => m.source_idea)).toEqual([1, 2, 3]);
  });

  it("keeps a one-meal reel as one meal with no idea number", async () => {
    const { saveImportServer } = await import("../instagram-import.server");
    const ctx = await member();
    const shortcode = await reel(oneMeal);
    expect(await saveImportServer(ctx, shortcode)).toMatchObject({ status: "saved", kind: "meal" });
    expect((await saved(ctx.userId, shortcode)).map((m) => [m.name, m.source_idea])).toEqual([["Test protein oats", null]]);
    expect(await saveImportServer(ctx, shortcode)).toMatchObject({ status: "exists" });
    expect(await saved(ctx.userId, shortcode)).toHaveLength(1);
  });

  it("allows each meal of a reel once per member and refuses a second copy of the same one", async () => {
    const a = await member();
    const b = await member();
    const source_url = `https://www.instagram.com/reel/U${randomUUID().slice(0, 8)}/`;
    const add = (user_id: string, source_idea: number | null, url = source_url) => admin("/rest/v1/meals", "POST", { user_id, name: "Test meal", snapshot: { title: "Test meal", type: null, foods: [], items: [] }, source_url: url, ...(source_idea === null ? {} : { source_idea }) });
    expect((await add(a.userId, 1)).ok).toBe(true);
    expect((await add(a.userId, 2)).ok).toBe(true);
    expect((await add(a.userId, 1)).status).toBe(409);
    expect((await add(b.userId, 1)).ok).toBe(true);
    const single = `${source_url}x/`;
    expect((await add(a.userId, null, single)).ok).toBe(true);
    expect((await add(a.userId, null, single)).status).toBe(409);
  });
});
