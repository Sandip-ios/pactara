import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { IMPORT_RESULT_VERSION, shapeImportResult } from "../instagram-import";
import { itemsFromSnapshot, type TemplateItem } from "../workout-share";

const base = "http://127.0.0.1:8001";
const local = !!process.env["PGHOST"] && !!process.env["SUPABASE_SERVICE_ROLE_KEY"];
type Member = { supabase: SupabaseClient; userId: string };

// Draft-local only: real members under the real access rules; everything is removed afterwards.
describe.skipIf(!local)("copying a workout with its author's own exercises", () => {
  const admin = createClient(base, process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "x", { auth: { persistSession: false } });
  const users: string[] = [];
  const codes: string[] = [];
  const groups: string[] = [];
  const library = `test-lib-${randomUUID()}`;
  let author: Member;

  const member = async (): Promise<Member> => {
    const email = `${randomUUID()}@example.com`;
    const password = randomUUID();
    const made = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const userId = made.data.user!.id;
    users.push(userId);
    const supabase = createClient(base, process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"] ?? "", { auth: { persistSession: false } });
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { supabase, userId };
  };
  const mine = async (m: Member) => (await admin.from("exercises").select("id, name, log_type, owner_id, equipment, primary_muscles").eq("owner_id", m.userId).order("name")).data ?? [];
  const exercisesOf = async (id: string) => (await admin.from("workouts").select("exercises").eq("id", id).single()).data!.exercises as TemplateItem[];
  const importReel = async (m: Member) => {
    const shortcode = `S${randomUUID().replace(/-/g, "").slice(0, 10)}`;
    codes.push(shortcode);
    const result = { ...shapeImportResult({ kind: "workout", title: "Six rounds", muscles: ["Legs"], exercises: ["Library Move", "Own A", "Own B", "Own C", "Own D"].map((name, i) => ({ name, sets: 1, reps: i === 4 ? "10-12" : "20 sec", restSeconds: 10, notes: `Tip ${i}` })) }), version: IMPORT_RESULT_VERSION };
    result.exercises[0]!.exerciseId = library;
    await admin.from("instagram_imports").insert({ shortcode, source_url: `https://www.instagram.com/reel/${shortcode}/`, creator_username: "coach", result: result as never });
    const { saveImportServer } = await import("../instagram-import.server");
    const saved = await saveImportServer(m, shortcode);
    if (saved.status !== "saved") throw new Error(saved.status);
    return saved.id;
  };
  let workoutId = "";
  let code = "";

  beforeAll(async () => {
    await admin.from("exercises").insert({ id: library, name: "Library Move", source: "repdb", equipment: "bodyweight", primary_muscles: ["quads"] });
    author = await member();
    workoutId = await importReel(author);
    const { ensureSnapshot } = await import("../shared-workouts.server");
    code = (await ensureSnapshot(author.supabase, author.userId, workoutId)).code;
  });
  afterAll(async () => {
    for (const id of groups) await admin.from("groups").delete().eq("id", id);
    for (const id of users) {
      await admin.from("workouts").delete().eq("user_id", id);
      await admin.from("exercises").delete().eq("owner_id", id);
      await admin.auth.admin.deleteUser(id);
    }
    for (const c of codes) await admin.from("instagram_imports").delete().eq("shortcode", c);
    await admin.from("exercises").delete().eq("id", library);
  });
  const copy = async (m: Member, share = code) => {
    const { insertWorkoutCopy, loadSharedWorkout } = await import("../shared-workouts.server");
    const found = await loadSharedWorkout(share);
    return insertWorkoutCopy(m.supabase, m.userId, { name: found!.workout.name, items: itemsFromSnapshot(found!.workout.exercises), source: { shareCode: share, userId: found!.ownerId } });
  };

  it("an import names every exercise on its page and makes timed ones timed", async () => {
    const { ownPage } = await import("../new-workout.server");
    const page = await ownPage(author.supabase, author.userId, workoutId);
    expect(page?.exercises.map((e) => [e.name, e.restSeconds])).toEqual([["Library Move", 10], ["Own A", 10], ["Own B", 10], ["Own C", 10], ["Own D", 10]]);
    expect((await mine(author)).map((e) => [e.name, e.log_type])).toEqual([["Own A", "timed"], ["Own B", "timed"], ["Own C", "timed"], ["Own D", "reps"]]);
  });

  it("keeps every exercise with its order, dose, rest and tip, as the saver's own", async () => {
    const saver = await member();
    const res = await copy(saver);
    const theirs = await exercisesOf(workoutId);
    const own = await exercisesOf(res.workoutId);
    expect(own.map(({ exerciseId: _id, ...rest }) => rest)).toEqual(theirs.map(({ exerciseId: _id, ...rest }) => rest));
    const rows = await mine(saver);
    expect(rows).toHaveLength(4);
    expect(own[0]?.exerciseId).toBe(library);
    expect(own.slice(1).map((i) => rows.find((r) => r.id === i.exerciseId)?.name)).toEqual(["Own A", "Own B", "Own C", "Own D"]);
    // Readable under the saver's own access, so the page shows all names.
    const { ownPage } = await import("../new-workout.server");
    expect((await ownPage(saver.supabase, saver.userId, res.workoutId))?.exercises.every((e) => !!e.name)).toBe(true);
  });

  it("reuses the saver's exercise of the same name and type, and two quick saves make one workout", async () => {
    const saver = await member();
    const has = await saver.supabase.from("exercises").insert([{ name: "own a", log_type: "timed", owner_id: saver.userId, source: "custom" }, { name: "OWN B", log_type: "reps", owner_id: saver.userId, source: "custom" }]).select("id, name");
    const [one, two] = await Promise.all([copy(saver), copy(saver)]);
    expect(one.workoutId).toBe(two.workoutId);
    expect((await copy(saver)).already).toBe(true);
    const own = await exercisesOf(one.workoutId);
    expect(own[1]?.exerciseId).toBe(has.data?.find((e) => e.name === "own a")?.id);
    // "OWN B" is logged in reps, so the timed one is a separate exercise.
    expect((await mine(saver)).map((e) => `${e.name}|${e.log_type}`).sort()).toEqual(["OWN B|reps", "Own B|timed", "Own C|timed", "Own D|reps", "own a|timed"]);
  });

  it("refuses an exercise that belongs to anyone but the author, and leaves nothing behind", async () => {
    const [stranger, saver] = [await member(), await member()];
    const secret = await stranger.supabase.from("exercises").insert({ name: "Private move", owner_id: stranger.userId, source: "custom" }).select("id").single();
    const { insertWorkoutCopy } = await import("../shared-workouts.server");
    const items = [...(await exercisesOf(workoutId)), { exerciseId: secret.data!.id as string, sets: 1 }];
    await expect(insertWorkoutCopy(saver.supabase, saver.userId, { name: "Mixed", items, source: { shareCode: "Zz3dEf7h", userId: author.userId } })).rejects.toThrow(/copied/);
    await expect(insertWorkoutCopy(saver.supabase, saver.userId, { name: "Gone", items: [{ exerciseId: "custom-gone", sets: 1 }], source: { shareCode: "Yz3dEf7h", userId: author.userId } })).rejects.toThrow(/copied/);
    expect(await mine(saver)).toEqual([]);
    expect((await admin.from("workouts").select("id").eq("user_id", saver.userId)).data).toEqual([]);
  });

  it("takes its new exercises back when the workout can't be saved", async () => {
    const saver = await member();
    const { insertWorkoutCopy } = await import("../shared-workouts.server");
    // The source is not a valid id, so the database refuses the workout itself, after the exercises were made.
    await expect(insertWorkoutCopy(saver.supabase, saver.userId, { name: "Six rounds", items: await exercisesOf(workoutId), source: { sessionId: "not-a-session", userId: author.userId } })).rejects.toThrow(/uuid/);
    expect(await mine(saver)).toEqual([]);
  });

  it("a crew check-in copy keeps time and the rest of the author's workout", async () => {
    const saver = await member();
    const items = await exercisesOf(workoutId);
    const group = await admin.from("groups").insert({ name: "Copy crew", owner_id: author.userId }).select("id").single();
    expect(group.error).toBeNull();
    groups.push(group.data!.id as string);
    const session = await admin.from("workout_sessions").insert({ group_id: group.data!.id, user_id: author.userId, local_date: "2026-12-29", status: "completed", title: "Six rounds", workout_id: workoutId, logged_at: new Date().toISOString() }).select("id").single();
    expect(session.error).toBeNull();
    const { insertWorkoutCopy } = await import("../shared-workouts.server");
    const res = await insertWorkoutCopy(saver.supabase, saver.userId, { name: "Six rounds", items: items.slice(0, 2).map((i) => ({ exerciseId: i.exerciseId, sets: 1, seconds: 20 })), source: { sessionId: session.data!.id as string, userId: author.userId } });
    expect((await exercisesOf(res.workoutId)).map(({ sets, seconds, restSeconds }) => ({ sets, seconds, restSeconds }))).toEqual([{ sets: 1, seconds: 20, restSeconds: 10 }, { sets: 1, seconds: 20, restSeconds: 10 }]);
  });

  it("a workout added from a post gets the member's own exercises too", async () => {
    const saver = await member();
    for (const u of [author, saver]) await admin.from("profiles").update({ app_version: "new", new_version_enabled: true, is_private: false, birthday: "1990-01-01" }).eq("id", u.userId);
    const items = await exercisesOf(workoutId);
    const post = await admin.from("social_posts").insert({ user_id: author.userId, caption: "x", audience: "everyone", status: "live", workout: { source: "saved", title: "Six rounds", minutes: 0, sets: 2, prCount: 0, moves: items.slice(0, 2).map((i) => ({ exerciseId: i.exerciseId, name: "x", imageStart: null, logType: "timed", restSeconds: 10, sets: [{ reps: null, seconds: 20, isPr: false }] })) } as never }).select("id").single();
    expect(post.error).toBeNull();
    const { data: id, error } = await saver.supabase.rpc("toggle_post_attachment", { _post_id: post.data!.id, _kind: "workout", _on: true });
    expect(error).toBeNull();
    const { adoptPostExercises } = await import("../own-exercises.server");
    const own = await adoptPostExercises(saver.supabase, saver.userId, id as string);
    const rows = await mine(saver);
    expect(own?.map((i) => [i.exerciseId, i.seconds, i.restSeconds])).toEqual([[library, 20, 10], [rows[0]?.id, 20, 10]]);
    expect(await exercisesOf(id as string)).toEqual(own);
  });
});
