import { describe, expect, it } from "vitest";
import { decideLaunch, toAppPath, type LaunchFacts } from "@/lib/launch-route";

const base: LaunchFacts = {
  native: true,
  signedIn: true,
  loggedInBefore: false,
  inviteGroupId: null,
  linkPath: null,
  signupResume: null,
  goalGroupId: null,
  pactGroupId: null,
};

describe("where a cold launch lands", () => {
  it("signed out in the app, logged in here before → login", () => {
    expect(decideLaunch({ ...base, signedIn: false, loggedInBefore: true })).toEqual({ to: "login" });
  });
  it("signed out in the app, never logged in here → signup, which opens on the welcome page", () => {
    expect(decideLaunch({ ...base, signedIn: false })).toEqual({ to: "signup" });
  });
  it("signed out on the web keeps the landing page", () => {
    for (const loggedInBefore of [true, false])
      expect(decideLaunch({ ...base, native: false, signedIn: false, loggedInBefore })).toEqual({ to: "landing" });
  });
  it("signed out with a notification still goes to login first", () => {
    expect(decideLaunch({ ...base, signedIn: false, loggedInBefore: true, linkPath: "/home?post=p1" })).toEqual({ to: "login" });
  });
  it("a notification tap opens its screen, ahead of an unsigned pact", () => {
    expect(decideLaunch({ ...base, linkPath: "/home?group=g1&post=p1&comments=1", pactGroupId: "g2" })).toEqual({
      to: "link",
      href: "/home?group=g1&post=p1&comments=1",
    });
  });
  it("unfinished goal comes before an unsigned pact", () => {
    expect(decideLaunch({ ...base, goalGroupId: "g1", pactGroupId: "g2" })).toEqual({ to: "goal", groupId: "g1" });
  });
  it("unsigned pact opens the pact screen", () => {
    expect(decideLaunch({ ...base, pactGroupId: "g2" })).toEqual({ to: "pact", groupId: "g2" });
  });
  it("partner matching is retired: a resumed signup goes back to signup, never /partner", () => {
    expect(decideLaunch({ ...base, signupResume: { groupId: "solo1" } })).toEqual({ to: "signup" });
  });
  it("otherwise Home (even if you haven't checked in today)", () => {
    expect(decideLaunch(base)).toEqual({ to: "home" });
  });
  it("an invite link wins over everything", () => {
    for (const loggedInBefore of [true, false])
      expect(decideLaunch({ ...base, signedIn: false, loggedInBefore, inviteGroupId: "g9" })).toEqual({ to: "join", groupId: "g9" });
  });
});

describe("notification and link URLs → in-app paths", () => {
  it("keeps app paths", () => {
    expect(toAppPath("/chat/abc")).toBe("/chat/abc");
    expect(toAppPath("/home?group=g&post=p")).toBe("/home?group=g&post=p");
  });
  it("strips our own host", () => {
    expect(toAppPath("https://pactara.lovable.app/plans/build-muscle")).toBe("/plans/build-muscle");
  });
  it("reads the app's own link scheme", () => {
    expect(toAppPath("pactara://groups/g1")).toBe("/groups/g1");
  });
  it("ignores other sites and the bare root", () => {
    expect(toAppPath("https://evil.example.com/home")).toBeNull();
    expect(toAppPath("/")).toBeNull();
    expect(toAppPath("https://pactara.lovable.app/")).toBeNull();
    expect(toAppPath("//evil.example.com/x")).toBeNull();
  });
});

describe("shared-workout links at launch", () => {
  it("signed in: a /w/ link opens the shared workout, ahead of an unsigned pact", () => {
    expect(decideLaunch({ ...base, linkPath: "/w/Ab3dEf7h", pactGroupId: "g2" })).toEqual({ to: "link", href: "/w/Ab3dEf7h" });
  });
  it("signed out in the app: a /w/ link still opens (it works signed out)", () => {
    for (const loggedInBefore of [true, false])
      for (const href of ["/w/Ab3dEf7h", "/p/build-muscle"])
        expect(decideLaunch({ ...base, signedIn: false, loggedInBefore, linkPath: href })).toEqual({ to: "link", href });
  });
  it("the universal link URL becomes the in-app path", () => {
    expect(toAppPath("https://pactara.lovable.app/w/Ab3dEf7h")).toBe("/w/Ab3dEf7h");
  });
});
