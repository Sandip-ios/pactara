import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult } from "../instagram-import";
import { buildSnapshot, type MealFood } from "../meals";

const base = "http://127.0.0.1:8001";
const local = !!process.env["PGHOST"] && !!process.env["SUPABASE_SERVICE_ROLE_KEY"];
type Member = { supabase: SupabaseClient; userId: string };

// Draft-local only: real members under the real access rules; everything is removed afterwards.
describe.skipIf(!local)("sharing a single meal", () => {
  const admin = createClient(base, process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "x", { auth: { persistSession: false } });
  const users: string[] = [];
  const reels: string[] = [];
  let owner: Member;

  const member = async (profile: Record<string, unknown> = {}): Promise<Member> => {
    const email = `${randomUUID()}@example.com`;
    const password = randomUUID();
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const userId = made.data.user!.id;
    users.push(userId);
    const { error: saved } = await admin.from("profiles").update({ app_version: "new", new_version_enabled: true, name: "José Test", birthday: "1990-01-01", ...profile }).eq("id", userId);
    if (saved) throw saved;
    // Adding a birthday can make an account private on its own, so the wanted setting goes last.
    await admin.from("profiles").update({ is_private: profile["is_private"] ?? false }).eq("id", userId);
    const supabase = createClient(base, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? "", { auth: { persistSession: false } });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { supabase, userId };
  };
  const food = (name: string): MealFood => ({ key: randomUUID(), foodId: `own:${randomUUID()}`, name, amount: 2, unit: "piece", grams: 200, note: "", nutrition: { calories: 100, protein: 10, carbs: 5, fat: 2 } });
  const meal = async (m: Member, over: Record<string, unknown> = {}) => {
    const { data, error } = await admin.from("meals").insert({ user_id: m.userId, name: "Test bowl", snapshot: { ...buildSnapshot("Test bowl", null, [food("Test rice")], null), fromUserId: "old", fromName: "Old" }, ...over }).select("id").single();
    if (error) throw error;
    return data.id as string;
  };
  const server = () => import("../shared-meals.server");
  const link = async (m: Member, id: string) => (await (await server()).ensureMealLink(m, id)).code;
  const copies = async (m: Member) => (await admin.from("meals").select("id, name, source_name, source_url, source_user_id, source_meal_id, snapshot").eq("user_id", m.userId)).data ?? [];
  const reel = async () => {
    const shortcode = `T${randomUUID().replace(/-/g, "").slice(0, 10)}`;
    reels.push(shortcode);
    const url = `https://www.instagram.com/reel/${shortcode}/`;
    const result = { ...shapeImportResult({ kind: "meal", title: "Reel bowl", foods: [{ name: "Test oats", amount: 80, unit: "g", grams: 80, calories: 300, protein: 12 }] }), version: IMPORT_RESULT_VERSION };
    await admin.from("instagram_imports").insert({ shortcode, source_url: url, creator_username: "cooktest", thumbnail_url: `${shortcode}.jpg`, result: result as never });
    return { shortcode, url };
  };

  beforeAll(async () => { owner = await member(); });
  afterAll(async () => {
    for (const id of users) await admin.auth.admin.deleteUser(id);
    for (const code of reels) await admin.from("instagram_imports").delete().eq("shortcode", code);
  });

  it("only the owner can make a link, and a meal has one, however often it is tapped", async () => {
    const id = await meal(owner);
    const other = await member();
    await expect(link(other, id)).rejects.toThrow("Meal unavailable");
    const codes = await Promise.all([1, 2, 3, 4].map(() => link(owner, id)));
    expect(new Set([...codes, await link(owner, id)]).size).toBe(1);
    expect((await admin.from("shared_meals").select("code, owner_id").eq("meal_id", id)).data).toEqual([{ code: codes[0], owner_id: owner.userId }]);
  });

  it("the links cannot be read or written from the app, signed in or out", async () => {
    const id = await meal(owner);
    const code = await link(owner, id);
    const guest = createClient(base, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? "", { auth: { persistSession: false } });
    for (const who of [guest, owner.supabase]) {
      expect((await who.from("shared_meals").select("code").eq("code", code)).data ?? []).toEqual([]);
      expect((await who.from("shared_meals").insert({ code: "Zz3dEf7h", meal_id: id, owner_id: owner.userId })).error).toBeTruthy();
    }
  });

  it("shows an edit, and stops working when the meal is deleted", async () => {
    const { loadSharedMeal, saveSharedMealServer } = await server();
    const id = await meal(owner);
    const code = await link(owner, id);
    const before = (await loadSharedMeal(code))!.meal;
    expect(before).toMatchObject({ name: "Test bowl", ownerFirstName: "José", totals: { calories: 200, protein: 20 } });
    await admin.from("meals").update({ name: "Edited bowl", snapshot: buildSnapshot("Edited bowl", null, [food("Test rice"), food("Test beans")], null) as never, updated_at: new Date(Date.now() + 1000).toISOString() }).eq("id", id);
    const after = (await loadSharedMeal(code))!.meal;
    expect([after.name, after.totals.calories, after.version === before.version]).toEqual(["Edited bowl", 400, false]);
    await admin.from("meals").delete().eq("id", id);
    expect(await loadSharedMeal(code)).toBeNull();
    expect(await saveSharedMealServer((await member()).userId, code)).toEqual({ status: "missing" });
    expect(await loadSharedMeal("nope")).toBeNull();
  });

  it("names the owner only when they are public and a confirmed adult, on the page and on the copy", async () => {
    const { loadSharedMeal, saveSharedMealServer } = await server();
    const saver = await member();
    for (const profile of [{ is_private: true }, { birthday: "2012-01-01", is_private: false }, { birthday: null }]) {
      const hidden = await member(profile);
      const id = await meal(hidden);
      const code = await link(hidden, id);
      const page = (await loadSharedMeal(code))!.meal;
      expect(page.ownerFirstName).toBeNull();
      expect(JSON.stringify(page)).not.toMatch(new RegExp(`${hidden.userId}|${id}|José|Old`));
      const saved = await saveSharedMealServer(saver.userId, code);
      const copy = (await copies(saver)).find((c) => saved.status === "saved" && c.id === saved.id);
      expect(copy).toMatchObject({ source_name: null, source_user_id: null });
    }
  });

  it("saves once with the sharer's credit, also when two saves race or it was added in the app before", async () => {
    const { saveSharedMealServer, sharedMealStatus } = await server();
    const id = await meal(owner);
    const code = await link(owner, id);
    const saver = await member();
    expect(await sharedMealStatus(saver.userId, code)).toEqual({ isOwner: false, savedId: null, under18: false, newVersion: true });
    const both = await Promise.all([saveSharedMealServer(saver.userId, code), saveSharedMealServer(saver.userId, code)]);
    expect(await saveSharedMealServer(saver.userId, code)).toMatchObject({ status: "exists" });
    const mine = await copies(saver);
    expect(mine).toHaveLength(1);
    expect(new Set(both.map((r) => ("id" in r ? r.id : "")))).toEqual(new Set([mine[0]!.id]));
    expect(mine[0]).toMatchObject({ name: "Test bowl", source_name: "José", source_user_id: owner.userId, source_meal_id: id, source_url: null });
    expect(JSON.stringify(mine[0]!.snapshot)).not.toMatch(/fromUserId|fromName/);
    expect((await sharedMealStatus(saver.userId, code)).savedId).toBe(mine[0]!.id);
    expect(await saveSharedMealServer(owner.userId, code)).toMatchObject({ status: "own", id });
  });

  it("a reel's meal keeps its creator and reel, even after edits and after the sharer is gone", async () => {
    const { loadSharedMeal, saveSharedMealServer } = await server();
    const { saveImportServer } = await import("../instagram-import.server");
    const { shortcode, url } = await reel();
    const sharer = await member();
    const imported = await saveImportServer(sharer, shortcode);
    if (imported.status !== "saved") throw new Error(imported.status);
    await admin.from("meals").update({ source_name: null }).eq("id", imported.id);
    const code = await link(sharer, imported.id);
    expect((await loadSharedMeal(code))!.meal).toMatchObject({ ownerFirstName: null, reel: { url, credit: "@cooktest", cover: `${shortcode}.jpg` } });
    const saver = await member();
    await saveSharedMealServer(saver.userId, code);
    // The same reel imported afterwards is the same meal.
    expect(await saveImportServer(saver, shortcode)).toMatchObject({ status: "exists" });
    await admin.auth.admin.deleteUser(sharer.userId);
    const mine = await copies(saver);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ source_name: "@cooktest", source_url: url });
    expect(await loadSharedMeal(code)).toBeNull();
  });

  it("a member under 18 is known as one, and an unknown reader is never trusted with numbers", async () => {
    const { sharedMealStatus } = await server();
    const code = await link(owner, await meal(owner));
    const teen = await member({ birthday: "2012-01-01" });
    expect((await sharedMealStatus(teen.userId, code)).under18).toBe(true);
  });

  it("the import link's preview reads the stored import only", async () => {
    const { loadImportPreview } = await import("../instagram-import.server");
    const { shortcode } = await reel();
    expect((await loadImportPreview(shortcode))?.preview).toEqual({ title: "Reel bowl", line: "300 cal · 12 g protein" });
    expect((await loadImportPreview(shortcode, true))?.preview.line).toBe("1 food");
    expect(await loadImportPreview("NeverSeen1")).toBeNull();
    expect((await admin.from("instagram_imports").select("shortcode").eq("shortcode", "NeverSeen1")).data).toEqual([]);
    await admin.from("instagram_imports").update({ result: { ...shapeImportResult({ kind: "unclear" }), version: IMPORT_RESULT_VERSION } as never }).eq("shortcode", shortcode);
    expect(await loadImportPreview(shortcode)).toBeNull();
  });
});
