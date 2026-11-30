import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const base = "http://127.0.0.1:8001";
type Account = { id: string; token: string };
const key = () => process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";
async function req<T>(path: string, token: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!r.ok) throw Error(((await r.json()) as { message?: string; msg?: string }).message ?? "Draft request failed");
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
const admin = <T>(path: string, method = "GET", body?: unknown) => req<T>(path, key(), method, body);
type Page = { items: { id: string }[]; months: { month: string; count: number }[]; sharedCrews: { name: string }[]; hasMore: boolean };

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("profile Check-ins visibility", () => {
  const users: Account[] = [];
  const groups: string[] = [];
  let owner: Account, mate: Account, follower: Account, stranger: Account, blocked: Account;
  let shared = "", other = "", ended = "";
  const ids: Record<string, string> = {};
  const list = (viewer: Account, target: Account) => req<Page>("/rest/v1/rpc/get_profile_checkins", viewer.token, "POST", { _target: target.id });

  beforeAll(async () => {
    async function make(name: string): Promise<Account> {
      const email = randomUUID() + "@example.com"; const password = randomUUID();
      const u = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email, password, email_confirm: true, user_metadata: { name } });
      await admin("/rest/v1/profiles?id=eq." + u.id, "PATCH", { name, app_version: "new", new_version_enabled: true, is_private: false, birthday: "1990-01-01" });
      const s = await req<{ access_token: string }>("/auth/v1/token?grant_type=password", key(), "POST", { email, password });
      const a = { id: u.id, token: s.access_token }; users.push(a); return a;
    }
    owner = await make("Owner"); mate = await make("Mate"); follower = await make("Follower"); stranger = await make("Stranger"); blocked = await make("Blocked");
    for (const [name, members] of [["Shared crew", [owner, mate, blocked]], ["Other crew", [owner]], ["Ended crew", [owner, mate]]] as const) {
      const g = (await admin<{ id: string }[]>("/rest/v1/groups", "POST", { name, owner_id: owner.id, frequency: "weekly", days_per_week: 3 }))[0]!.id;
      groups.push(g);
      for (const m of members) await admin("/rest/v1/group_members", "POST", { group_id: g, user_id: m.id });
      if (!shared) shared = g; else if (!other) other = g; else ended = g;
    }
    const add = async (k: string, group: string, date: string, share: boolean) => { ids[k] = (await admin<{ id: string }[]>("/rest/v1/check_ins", "POST", { user_id: owner.id, group_id: group, checkin_date: date, created_at: date + "T10:00:00Z", share_with_followers: share }))[0]!.id; };
    await add("sharedPrivate", shared, "2026-11-20", false);
    await add("otherShared", other, "2026-11-10", true);
    await add("otherPrivate", other, "2026-10-05", false);
    await add("endedPrivate", ended, "2026-09-01", false);
    await admin("/rest/v1/groups?id=eq." + ended, "PATCH", { ended_at: new Date().toISOString() });
    await admin("/rest/v1/follows", "POST", { follower_id: follower.id, following_id: owner.id, status: "accepted", accepted_at: new Date().toISOString() });
    await admin("/rest/v1/user_blocks", "POST", { blocker_id: owner.id, blocked_id: blocked.id });
  });
  afterAll(async () => {
    await admin("/rest/v1/follows?follower_id=eq." + (follower?.id ?? ""), "DELETE");
    await admin("/rest/v1/user_blocks?blocker_id=eq." + (owner?.id ?? ""), "DELETE");
    for (const g of groups) await admin("/rest/v1/groups?id=eq." + g, "DELETE");
    for (const u of users) { await admin("/rest/v1/subscriptions?user_id=eq." + u.id, "DELETE"); await admin("/auth/v1/admin/users/" + u.id, "DELETE"); }
  });

  it("own profile sees every check-in across crews, grouped by month", async () => {
    const p = await list(owner, owner);
    expect(p.items.map(i => i.id)).toEqual([ids["sharedPrivate"], ids["otherShared"], ids["otherPrivate"], ids["endedPrivate"]]);
    expect(p.months).toEqual([{ month: "2026-11", count: 2 }, { month: "2026-10", count: 1 }, { month: "2026-09", count: 1 }]);
    expect(p.sharedCrews).toEqual([]);
  });
  it("crewmate sees only shared-crew check-ins plus the crew name", async () => {
    const p = await list(mate, owner);
    expect(p.items.map(i => i.id)).toEqual([ids["sharedPrivate"], ids["endedPrivate"]]);
    expect(p.sharedCrews.map(c => c.name)).toEqual(["Ended crew", "Shared crew"]);
  });
  it("follower sees only check-ins shared with followers", async () => {
    expect((await list(follower, owner)).items.map(i => i.id)).toEqual([ids["otherShared"]]);
  });
  it("ended crews: own and crewmate see the check-in, stranger does not", async () => {
    expect((await list(owner, owner)).items.map(i => i.id)).toContain(ids["endedPrivate"]);
    expect((await list(mate, owner)).items.map(i => i.id)).toContain(ids["endedPrivate"]);
    expect((await list(stranger, owner)).items.map(i => i.id)).not.toContain(ids["endedPrivate"]);
  });
  it("stranger and blocked members see none", async () => {
    expect((await list(stranger, owner)).items).toEqual([]);
    expect((await list(blocked, owner)).items).toEqual([]);
  });
});
