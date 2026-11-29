import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

const base = "http://127.0.0.1:8001";
const createdIds: string[] = [];
type Account = { id: string; token: string };
const service = () => {
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!key) throw new Error("Draft auth credentials unavailable");
  return key;
};
async function request<T>(path: string, token: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { apikey: service(), Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    const error = await response.json() as { message?: string; msg?: string };
    throw new Error(error.message ?? error.msg ?? `Draft request failed: ${response.status}`);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}
const admin = <T>(path: string, method = "GET", body?: unknown) => request<T>(path, service(), method, body);
const rpc = <T>(account: Account, fn: string, args: object = {}) => request<T>(`/rest/v1/rpc/${fn}`, account.token, "POST", args);
const profiles = (id: string, select = "*") => admin<Record<string, unknown>[]>(`/rest/v1/profiles?id=eq.${id}&select=${select}`);
async function makeAccount(version: "classic" | "new" = "new"): Promise<Account> {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const user = await admin<{ id: string }>("/auth/v1/admin/users", "POST", { email, password, email_confirm: true });
  createdIds.push(user.id);
  await admin(`/rest/v1/profiles?id=eq.${user.id}`, "PATCH", { app_version: version, new_version_enabled: version === "new" });
  const session = await request<{ access_token: string }>("/auth/v1/token?grant_type=password", service(), "POST", { email, password });
  return { id: user.id, token: session.access_token };
}
function birthday(years: number, extraDays = 0): string {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear() - years, now.getUTCMonth(), now.getUTCDate()) + extraDays * 86_400_000).toISOString().slice(0, 10);
}

// Temporary draft-local accounts only; every one is removed in afterAll.
describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Privacy age and owner quiz database guards", () => {
  afterAll(async () => {
    for (const id of createdIds) {
      if ((await profiles(id)).length) await admin(`/auth/v1/admin/users/${id}`, "DELETE");
    }
  });

  it("rejects under-13 birthdays on the server and allows the exact 13th birthday", async () => {
    const account = await makeAccount();
    await admin(`/rest/v1/profiles?id=eq.${account.id}`, "PATCH", { birthday: birthday(13) });
    expect((await profiles(account.id, "birthday"))[0]?.["birthday"]).toBe(birthday(13));
    await expect(admin(`/rest/v1/profiles?id=eq.${account.id}`, "PATCH", { birthday: birthday(13, 1) })).rejects.toThrow("You need to be at least 13");
    expect((await profiles(account.id, "birthday"))[0]?.["birthday"]).toBe(birthday(13));
  });

  it.each(["new", "classic"] as const)("keeps a %s account without a birthday private and blocks public privacy changes", async version => {
    const account = await makeAccount(version);
    expect((await profiles(account.id, "is_private,birthday"))[0]).toMatchObject({ is_private: true, birthday: null });
    await admin(`/rest/v1/profiles?id=eq.${account.id}`, "PATCH", { is_private: false });
    expect((await profiles(account.id, "is_private"))[0]?.["is_private"]).toBe(true);
    await expect(rpc(account, "set_profile_privacy", { private: false })).rejects.toThrow("Add your birthday before making your profile public");
    await admin(`/rest/v1/profiles?id=eq.${account.id}`, "PATCH", { birthday: birthday(30) });
    await rpc(account, "set_profile_privacy", { private: false });
    expect((await profiles(account.id, "is_private"))[0]?.["is_private"]).toBe(false);
  });

  it("lets only the owner read and save legacy quiz answers through owner-only RPCs", async () => {
    const owner = await makeAccount();
    const other = await makeAccount();
    const answers = { goal: "muscle", exp: "new", gear: ["none"], days: 3, completed_at: "2026-11-29T12:00:00.000Z" };
    await rpc(owner, "save_my_plan_quiz", { answers });
    expect(await rpc(owner, "get_my_plan_quiz")).toEqual(answers);
    expect(await rpc(other, "get_my_plan_quiz")).toBeNull();
    await expect(request(`/rest/v1/profiles?id=eq.${owner.id}&select=plan_quiz`, owner.token)).rejects.toThrow();
    await expect(request(`/rest/v1/profiles?id=eq.${owner.id}&select=plan_quiz`, other.token)).rejects.toThrow();
    // The existing safe profile view still works for other signed-in members.
    const visible = await rpc<Record<string, unknown>>(other, "get_profile", { target: owner.id });
    expect(visible["id"]).toBe(owner.id);
    expect(visible["plan_quiz"]).toBeUndefined();
    await rpc(other, "save_my_plan_quiz", { answers: { ...answers, goal: "run" } });
    expect(await rpc(owner, "get_my_plan_quiz")).toEqual(answers);
  });
});
