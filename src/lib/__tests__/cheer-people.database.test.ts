import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cheerRow, type CheerPerson } from "../cheers-list";

const base = "http://127.0.0.1:8001";
type Account = { id: string; token: string; name: string };

const key = () => {
  const value = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!value) throw Error("Draft credentials missing");
  return value;
};
async function req<T>(path: string, token: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(base + path, {
    method,
    headers: { apikey: key(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const error = await response.json() as { message?: string; msg?: string };
    throw Error(error.message ?? error.msg ?? "Draft request failed");
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}
const admin = <T>(path: string, method = "GET", body?: unknown) => req<T>(path, key(), method, body);
const list = (account: Account, kind: string, id: string) => req<CheerPerson[]>("/rest/v1/rpc/get_cheer_people", account.token, "POST", { _kind: kind, _id: id });
const ids = (people: CheerPerson[]) => people.map((p) => p.id);

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Cheers list visibility", () => {
  const users: Account[] = [];
  let owner: Account;
  let mate: Account;
  let fan: Account;
  let outsider: Account;
  let crew = "";
  let checkIn = "";
  let laterCheckIn = "";
  let daily = "";
  let post = "";

  beforeAll(async () => {
    async function make(name: string, username: string): Promise<Account> {
      const email = randomUUID() + "@example.com";
      const password = randomUUID();
      const user = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email, password, email_confirm: true, user_metadata: { name } });
      await admin("/rest/v1/profiles?id=eq." + user.id, "PATCH", { name, username, app_version: "new", new_version_enabled: true, is_private: false, birthday: "1990-01-01" });
      const session = await req<{ access_token: string }>("/auth/v1/token?grant_type=password", key(), "POST", { email, password });
      const account = { id: user.id, token: session.access_token, name };
      users.push(account);
      return account;
    }
    const tag = randomUUID().slice(0, 8);
    owner = await make("Cheer Owner", `owner_${tag}`);
    mate = await make("Cheer Mate", `mate_${tag}`);
    fan = await make("Cheer Fan", `fan_${tag}`);
    outsider = await make("Cheer Outsider", `out_${tag}`);
    crew = (await admin<{ id: string }[]>("/rest/v1/groups", "POST", { name: "Cheers list crew", owner_id: owner.id, frequency: "weekly", days_per_week: 3 }))[0]?.id ?? "";
    for (const account of [owner, mate, fan]) await admin("/rest/v1/group_members", "POST", { group_id: crew, user_id: account.id });
    const checkIns = await admin<{ id: string; created_at: string }[]>("/rest/v1/check_ins", "POST", [
      { user_id: owner.id, group_id: crew, checkin_date: "2026-12-10", created_at: "2026-12-10T10:00:00Z" },
      { user_id: owner.id, group_id: crew, checkin_date: "2026-12-10", created_at: "2026-12-10T11:00:00Z" },
    ]);
    checkIn = checkIns.find((row) => row.created_at.startsWith("2026-12-10T10"))?.id ?? "";
    laterCheckIn = checkIns.find((row) => row.created_at.startsWith("2026-12-10T11"))?.id ?? "";
    daily = (await admin<{ id: string }[]>("/rest/v1/daily_posts", "POST", { user_id: owner.id, group_id: crew, local_date: "2026-12-10", check_in_id: checkIn }))[0]?.id ?? "";
    await admin("/rest/v1/post_reactions", "POST", [
      { post_id: daily, user_id: mate.id, emoji: "🔥", check_in_id: null, created_at: "2026-12-10T12:00:00Z" },
      { post_id: daily, user_id: fan.id, emoji: "🔥", check_in_id: checkIn, created_at: "2026-12-10T13:00:00Z" },
      { post_id: daily, user_id: owner.id, emoji: "🔥", check_in_id: checkIn, created_at: "2026-12-10T14:00:00Z" },
      { post_id: daily, user_id: mate.id, emoji: "🔥", check_in_id: laterCheckIn, created_at: "2026-12-10T15:00:00Z" },
    ]);
    post = (await admin<{ id: string }[]>("/rest/v1/social_posts", "POST", { user_id: owner.id, status: "live", audience: "crews" }))[0]?.id ?? "";
    await admin("/rest/v1/social_post_crews", "POST", { post_id: post, group_id: crew });
    await admin("/rest/v1/social_post_cheers", "POST", [
      { post_id: post, user_id: mate.id, created_at: "2026-12-10T12:00:00Z" },
      { post_id: post, user_id: fan.id, created_at: "2026-12-10T13:00:00Z" },
    ]);
  });

  afterAll(async () => {
    if (post) await admin("/rest/v1/social_posts?id=eq." + post, "DELETE");
    if (crew) await admin("/rest/v1/groups?id=eq." + crew, "DELETE");
    for (const account of users) {
      await admin("/rest/v1/subscriptions?user_id=eq." + account.id, "DELETE");
      await admin("/auth/v1/admin/users/" + account.id, "DELETE");
    }
    expect(await admin<unknown[]>("/rest/v1/profiles?id=in.(" + users.map((account) => account.id).join(",") + ")")).toEqual([]);
  });

  it("lists who cheered a check-in newest first, older unscoped cheers on the day's first check-in only", async () => {
    expect(ids(await list(mate, "checkin", checkIn))).toEqual([owner.id, fan.id, mate.id]);
    expect(ids(await list(mate, "checkin", laterCheckIn))).toEqual([mate.id]);
    expect(ids(await list(mate, "day", daily))).toEqual([mate.id, owner.id, fan.id]);
  });

  it("marks the viewer's own row, which reads You with no button", async () => {
    const people = await list(mate, "checkin", checkIn);
    const mine = people.find((p) => p.id === mate.id);
    if (!mine) throw Error("Own row missing");
    expect(mine.isSelf).toBe(true);
    expect(cheerRow(mine)).toEqual({ title: "You", subtitle: "Cheer Mate", showFollow: false });
    const other = people.find((p) => p.id === fan.id);
    expect(other?.isSelf).toBe(false);
    expect(other?.canFollow).toBe(true);
    expect(other?.relationship).toBe("none");
    expect(other?.username).toMatch(/^fan_/);
  });

  it("lists who cheered a camera-roll post to anyone who can see it", async () => {
    expect(ids(await list(mate, "post", post))).toEqual([fan.id, mate.id]);
    expect(ids(await list(owner, "post", post))).toEqual([fan.id, mate.id]);
  });

  it("refuses someone who cannot see the post or check-in", async () => {
    await expect(list(outsider, "checkin", checkIn)).rejects.toThrow("Check-in unavailable");
    await expect(list(outsider, "day", daily)).rejects.toThrow("Post unavailable");
    await expect(list(outsider, "post", post)).rejects.toThrow("Post unavailable");
    await expect(list(mate, "checkin", randomUUID())).rejects.toThrow("Check-in unavailable");
    await expect(req("/rest/v1/rpc/get_cheer_people", key(), "POST", { _kind: "post", _id: post })).rejects.toThrow();
  });

  it("leaves out people the viewer blocked and people who blocked the viewer", async () => {
    await req("/rest/v1/user_blocks", mate.token, "POST", { blocker_id: mate.id, blocked_id: fan.id });
    expect(ids(await list(mate, "checkin", checkIn))).toEqual([owner.id, mate.id]);
    expect(ids(await list(mate, "post", post))).toEqual([mate.id]);
    // The blocked side sees the same gap.
    expect(ids(await list(fan, "checkin", checkIn))).toEqual([owner.id, fan.id]);
    expect(ids(await list(fan, "post", post))).toEqual([fan.id]);
    // A third person still sees both.
    expect(ids(await list(owner, "post", post))).toEqual([fan.id, mate.id]);
  });

  it("refuses the list once the author and the viewer block each other", async () => {
    await req("/rest/v1/user_blocks", owner.token, "POST", { blocker_id: owner.id, blocked_id: fan.id });
    await expect(list(fan, "checkin", checkIn)).rejects.toThrow("Check-in unavailable");
    await expect(list(fan, "post", post)).rejects.toThrow("Post unavailable");
  });
});
