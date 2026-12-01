import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { HomeRef } from "../home-feed";
const base = "http://127.0.0.1:8001";
const key = () => {
  const v = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!v) throw Error("Draft credentials missing");
  return v;
};
async function req<T>(path: string, token: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(base + path, {
    method,
    headers: { apikey: key(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!r.ok) throw Error(((await r.json()) as { message?: string }).message ?? "Draft request failed");
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
const admin = <T>(p: string, m = "GET", b?: unknown) => req<T>(p, key(), m, b);
const users: string[] = [];
const groups: string[] = [];
async function make() {
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  const u = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email, password, email_confirm: true });
  users.push(u.id);
  await admin("/rest/v1/profiles?id=eq." + u.id, "PATCH", { app_version: "new", new_version_enabled: true, birthday: "1990-01-01" });
  const s = await req<{ access_token: string }>("/auth/v1/token?grant_type=password", key(), "POST", { email, password });
  return { id: u.id, token: s.access_token };
}
const refs = (token: string) => req<HomeRef[]>("/rest/v1/rpc/get_new_home_refs", token, "POST", { _tab: "following" });

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Home multi-crew check-ins", () => {
  let viewer: { id: string; token: string };
  let lone: { id: string; token: string };
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    const author = await make();
    viewer = await make();
    lone = await make();
    const extra = [await make(), await make()];
    // Small (3), Big (5), Mid (4); the lone viewer is only in Small.
    const plan: [string, string[]][] = [
      ["Small crew", [author.id, viewer.id, lone.id]],
      ["Big crew", []],
      ["Mid crew", [author.id, viewer.id, extra[0]!.id, extra[1]!.id]],
    ];
    plan[1]![1] = [author.id, viewer.id, extra[0]!.id, extra[1]!.id];
    const big = await make();
    plan[1]![1].push(big.id);
    const photo = "test/" + randomUUID() + ".mp4";
    for (const [name, members] of plan) {
      const g = (await admin<{ id: string }[]>("/rest/v1/groups", "POST", { name, owner_id: author.id, frequency: "weekly", days_per_week: 3 }))[0]!.id;
      groups.push(g);
      for (const m of members) await admin("/rest/v1/group_members", "POST", { group_id: g, user_id: m });
      const c = await admin<{ id: string }[]>("/rest/v1/check_ins", "POST", { user_id: author.id, group_id: g, checkin_date: "2026-11-30", photo_url: photo, created_at: "2102-01-01T00:00:00Z" });
      ids[name] = c[0]!.id;
    }
  });
  afterAll(async () => {
    for (const g of groups) await admin("/rest/v1/groups?id=eq." + g, "DELETE");
    for (const id of users) {
      await admin("/rest/v1/subscriptions?user_id=eq." + id, "DELETE");
      await admin("/auth/v1/admin/users/" + id, "DELETE");
    }
  });
  it("lists every shared crew biggest first and keeps the biggest crew's copy", async () => {
    const mine = (await refs(viewer.token)).filter((r) => Object.values(ids).includes(r.id));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.crews!.map((c) => c.name)).toEqual(["Big crew", "Mid crew", "Small crew"]);
    expect(mine[0]!.crews!.map((c) => c.members)).toEqual([5, 4, 3]);
    expect(mine[0]!.id).toBe(ids["Big crew"]);
    expect(mine[0]!.crew_name).toBe("Big crew");
  });
  it("names only crews the viewer is in", async () => {
    const mine = (await refs(lone.token)).filter((r) => Object.values(ids).includes(r.id));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.crews!.map((c) => c.name)).toEqual(["Small crew"]);
    expect(mine[0]!.id).toBe(ids["Small crew"]);
  });
});
