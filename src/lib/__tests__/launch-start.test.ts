import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The launch starts Home's data together with the goal and pact checks. These
 * hold the two rules that must survive that: the checks alone pick the first
 * screen, and the device's memory of the version only picks what to warm.
 */
const h = vi.hoisted(() => ({
  session: { user: { id: "member-1" } } as { user: { id: string } } | null,
  goal: null as string | null,
  pact: null as string | null,
  checkDelay: 0,
  prefs: { app_version: "new", new_version_enabled: true } as { app_version: string; new_version_enabled: boolean },
  prefsDelay: 0,
  meals: true,
  calls: [] as string[],
  resume: null as { groupId: string | null } | null,
  native: false,
}));
const { later, fn } = vi.hoisted(() => ({
  later: <T,>(value: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(value), ms)),
  fn: (name: string, answer: () => unknown = () => new Promise(() => undefined)) => () => { h.calls.push(name); return answer(); },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: h.session } }) },
    rpc: (name: string) => { h.calls.push(name); return later({ data: [h.prefs], error: null }, h.prefsDelay); },
    from: (table: string) => {
      h.calls.push(table);
      const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: table === "app_flags" ? { enabled: h.meals } : [], error: null }).then(ok) };
      for (const step of ["select", "eq", "order", "range", "maybeSingle"]) q[step] = () => q;
      return q;
    },
  },
}));
vi.mock("@/lib/native", () => ({ isNative: () => h.native }));
vi.mock("@/lib/signup-resume", () => ({ getSignupResume: () => h.resume }));
vi.mock("@/lib/member-goal.functions", () => ({ getPendingGoal: () => later({ groupId: h.goal }, h.checkDelay) }));
vi.mock("@/lib/pact.functions", () => ({ getPendingPact: () => later({ groupId: h.pact }, h.checkDelay) }));
vi.mock("@/lib/home-chunks", () => ({ loadNewHome: async () => { h.calls.push("code:new"); return {}; }, loadClassicHome: async () => { h.calls.push("code:classic"); return {}; } }));
vi.mock("@/lib/groups.functions", () => ({ listMyGroups: fn("classic:my-groups", async () => ({ groups: [] })) }));
vi.mock("@/lib/home-crew.functions", () => ({ getHomeCrew: fn("classic:home-crew") }));
vi.mock("@/components/feed/use-group-feed", () => ({ groupFeedQuery: (id: string) => ({ queryKey: ["group-feed", id], queryFn: fn("classic:feed"), initialPageParam: null }) }));
vi.mock("@/lib/group-today.functions", () => ({ getGroupsToday: fn("new:groups-today") }));
vi.mock("@/lib/home-today.functions", () => ({ getNewHomePlanStatus: fn("new:plan-status") }));
vi.mock("@/lib/daily-workout.functions", () => ({ getDailyWorkoutInputs: fn("new:daily-workout") }));
vi.mock("@/lib/today-meal.functions", () => ({ getMealTile: fn("new:meal-tile") }));
vi.mock("@/lib/home-feed.functions", () => ({ getNewHomeFeed: fn("new:feed") }));
vi.mock("@/lib/notifications.functions", () => ({ getActivityUnreadCount: fn("new:unread") }));
vi.mock("@/lib/plans.functions", () => ({ listPlans: fn("new:plans"), getMyPlans: fn("new:my-plans") }));
vi.mock("@/lib/lifts.functions", () => ({ getLiftHistory: fn("lifts"), getMyWorkouts: fn("workouts") }));
vi.mock("@/lib/deferred-invite", () => ({ claimDeferredInvite: async () => null }));
vi.mock("@/lib/native-launch", () => ({ getLaunchInviteGroupId: async () => null, getLaunchLinkPath: async () => null }));
vi.mock("@/lib/launch-links", () => ({ noteLaunchLink: () => undefined, takeLaunchLink: async () => null }));

import { resolveLaunch } from "../launch-start";
import { rememberLaunchHint, readLaunchHint } from "../launch-hint";

const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => stored.get(k) ?? null,
  setItem: (k: string, v: string) => void stored.set(k, v),
  removeItem: (k: string) => void stored.delete(k),
});

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const started = (prefix: string) => h.calls.filter((c) => c.startsWith(prefix));
const settle = () => new Promise((r) => setTimeout(r, 30));

beforeEach(() => {
  stored.clear();
  Object.assign(h, { session: { user: { id: "member-1" } }, goal: null, pact: null, checkDelay: 0, prefsDelay: 0, meals: true, calls: [], resume: null, native: false, prefs: { app_version: "new", new_version_enabled: true } });
});

describe("pending goal or pact wins over Home", () => {
  it("goes to the goal screen even though Home's data is already loading", async () => {
    rememberLaunchHint("member-1", { version: "new", meals: true });
    Object.assign(h, { goal: "crew-9", checkDelay: 20 });
    const dest = await resolveLaunch(client());
    expect(dest).toEqual({ to: "goal", groupId: "crew-9" });
    expect(started("new:").length).toBeGreaterThan(0);
  });

  it("goes to the pact screen when only the pact is unsigned", async () => {
    rememberLaunchHint("member-1", { version: "new", meals: true });
    Object.assign(h, { pact: "crew-4", checkDelay: 20 });
    expect(await resolveLaunch(client())).toEqual({ to: "pact", groupId: "crew-4" });
  });

  it("waits for slow checks: fast Home data never sends the member Home early", async () => {
    rememberLaunchHint("member-1", { version: "classic" });
    Object.assign(h, { goal: "crew-9", checkDelay: 60 });
    let done = false;
    const launch = resolveLaunch(client()).then((d) => { done = true; return d; });
    await settle();
    expect(done).toBe(false);
    expect(await launch).toEqual({ to: "goal", groupId: "crew-9" });
  });

  it("opens Home when nothing is pending", async () => {
    expect(await resolveLaunch(client())).toEqual({ to: "home" });
  });
});

describe("what the launch warms", () => {
  it("a remembered new-version member: the new Home's data at once, none of the classic Home's", async () => {
    rememberLaunchHint("member-1", { version: "new", meals: true });
    h.prefsDelay = 50;
    await resolveLaunch(client());
    expect(started("new:").sort()).toEqual(["new:daily-workout", "new:feed", "new:groups-today", "new:meal-tile", "new:my-plans", "new:plan-status", "new:plans", "new:unread"]);
    expect(started("classic:")).toEqual([]);
    expect(h.calls).toContain("code:new");
    expect(h.calls).not.toContain("code:classic");
  });

  it("a remembered classic member keeps the classic prefetch", async () => {
    rememberLaunchHint("member-1", { version: "classic" });
    h.prefs = { app_version: "classic", new_version_enabled: false };
    await resolveLaunch(client());
    await settle();
    expect(started("classic:")).toContain("classic:my-groups");
    expect(started("new:")).toEqual([]);
    expect(h.calls).toContain("code:classic");
  });

  it("unknown version: preferences first, and nothing for either Home until they answer", async () => {
    h.prefsDelay = 40;
    await resolveLaunch(client());
    expect(h.calls).toContain("get_my_app_prefs");
    expect(started("new:")).toEqual([]);
    expect(started("classic:")).toEqual([]);
    await new Promise((r) => setTimeout(r, 80));
    expect(started("new:").length).toBeGreaterThan(0);
    expect(started("classic:")).toEqual([]);
    expect(readLaunchHint("member-1")).toEqual({ version: "new", meals: true });
  });

  it("a member who changed version elsewhere gets the right Home warmed and the memory corrected", async () => {
    rememberLaunchHint("member-1", { version: "classic" });
    await resolveLaunch(client());
    await settle();
    expect(started("new:").length).toBeGreaterThan(0);
    expect(readLaunchHint("member-1")?.version).toBe("new");
  });

  it("the memory is per account: another member's version is not used", async () => {
    rememberLaunchHint("someone-else", { version: "classic" });
    h.prefsDelay = 40;
    await resolveLaunch(client());
    expect(started("classic:")).toEqual([]);
  });

  it("signed out or resuming signup: nothing is warmed", async () => {
    h.session = null;
    expect(await resolveLaunch(client())).toEqual({ to: "landing" });
    h.session = { user: { id: "member-1" } };
    h.resume = { groupId: null };
    expect(await resolveLaunch(client())).toEqual({ to: "signup" });
    expect(h.calls.filter((c) => c.includes(":"))).toEqual([]);
  });
});

describe("signed out in the app", () => {
  it("someone new gets signup, someone who logged in here before gets login", async () => {
    Object.assign(h, { native: true, session: null });
    expect(await resolveLaunch(client())).toEqual({ to: "signup" });
    stored.set("last-email", "sam@example.com");
    expect(await resolveLaunch(client())).toEqual({ to: "login" });
  });

  it("goes to signup when storage can't be read", async () => {
    Object.assign(h, { native: true, session: null });
    const read = vi.spyOn(localStorage, "getItem").mockImplementation(() => { throw new Error("blocked"); });
    expect(await resolveLaunch(client())).toEqual({ to: "signup" });
    read.mockRestore();
  });
});
