import { describe, expect, it } from "vitest";
import { showsBottomNav } from "../bottom-nav-visibility";

describe("showsBottomNav (new version)", () => {
  it("shows on the four tab roots", () => {
    for (const path of ["/home", "/discover", "/groups", "/crews", "/profile"]) {
      expect(showsBottomNav(path), path).toBe(true);
    }
  });

  it("shows on the Discover wall with More like this or search in the address, not on its recipe page", () => {
    expect(showsBottomNav("/groups?like=m.berry-protein-oats")).toBe(true);
    expect(showsBottomNav("/groups?search=1")).toBe(true);
    expect(showsBottomNav("/discover/explore")).toBe(false);
    expect(showsBottomNav("/discover/explore/recipe/berry-protein-oats")).toBe(false);
  });

  it("tolerates a trailing slash", () => {
    for (const path of ["/home/", "/discover/", "/groups/", "/crews/", "/profile/"]) {
      expect(showsBottomNav(path), path).toBe(true);
    }
  });

  it("keeps the nav when a tab root carries search params", () => {
    expect(showsBottomNav("/groups?tab=plans")).toBe(true);
    expect(showsBottomNav("/crews?tab=find")).toBe(true);
    expect(showsBottomNav("/profile?tab=workouts")).toBe(true);
    expect(showsBottomNav("/home?group=abc&post=def#top")).toBe(true);
  });

  it("hides on Discover sub-pages", () => {
    for (const path of [
      "/discover/plans",
      "/discover/meal-plans",
      "/discover/meals",
      "/discover/workouts",
      "/discover/anything",
      "/groups/abc",
    ]) {
      expect(showsBottomNav(path), path).toBe(false);
    }
  });

  it("hides on crew pages and crew lists", () => {
    for (const path of ["/crews/abc", "/crews/abc/settings", "/crews/private", "/crews/public"]) {
      expect(showsBottomNav(path), path).toBe(false);
    }
  });

  it("hides on profile sub-pages", () => {
    for (const path of [
      "/profile/edit",
      "/profile/preferences",
      "/profile/privacy",
      "/profile/progress",
    ]) {
      expect(showsBottomNav(path), path).toBe(false);
    }
  });

  it("hides on every other screen", () => {
    for (const path of [
      "/activity",
      "/m/abc",
      "/m/abc/follows",
      "/follow-requests",
      "/workouts",
      "/workouts/abc",
      "/saved",
      "/plans/x",
      "/chat",
      "/check-in/camera",
      "/",
      "",
      "/homepage",
      "/profiles",
    ]) {
      expect(showsBottomNav(path), path).toBe(false);
    }
  });
});
