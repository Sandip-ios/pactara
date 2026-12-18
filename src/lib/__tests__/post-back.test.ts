import { describe, expect, it } from "vitest";
import { POST_BACK_FALLBACK, postBackTarget, postOrigin, safePostOrigin, withPostFrom } from "../post-back";

describe("safePostOrigin", () => {
  it("keeps internal paths, with their search", () => {
    expect(safePostOrigin("/home")).toBe("/home");
    expect(safePostOrigin("/crews/abc?crewTab=posts")).toBe("/crews/abc?crewTab=posts");
    expect(safePostOrigin("/profile")).toBe("/profile");
  });
  it("rejects anything that is not a plain internal path", () => {
    for (const bad of ["", "home", "//evil.com", "https://evil.com", "/\\evil.com", "/home\nx", null, undefined, 5, "/" + "a".repeat(600)]) {
      expect(safePostOrigin(bad)).toBeNull();
    }
  });
  it("rejects post pages, so Back never loops between posts", () => {
    for (const bad of ["/post/p1", "/post/p1?from=/home", "/post", "/post/new"]) expect(safePostOrigin(bad)).toBeNull();
    expect(safePostOrigin("/posts-archive")).toBe("/posts-archive");
  });
});

describe("postBackTarget", () => {
  it("uses history when there is an in-app entry to go back to", () => {
    expect(postBackTarget({ canGoBack: true, from: "/crews/abc" })).toEqual({ kind: "history" });
    expect(postBackTarget({ canGoBack: true, from: null })).toEqual({ kind: "history" });
  });
  it("without history, goes to the screen the post was opened on", () => {
    expect(postBackTarget({ canGoBack: false, from: "/crews/abc" })).toEqual({ kind: "go", href: "/crews/abc" });
    expect(postBackTarget({ canGoBack: false, from: "/profile" })).toEqual({ kind: "go", href: "/profile" });
  });
  it("without history or a safe origin, goes Home, not Profile", () => {
    expect(POST_BACK_FALLBACK).toBe("/home");
    for (const from of [null, undefined, "", "//evil.com", "https://evil.com", "/post/p2"]) {
      expect(postBackTarget({ canGoBack: false, from })).toEqual({ kind: "go", href: "/home" });
    }
  });
});

describe("postOrigin", () => {
  it("is the current screen with its search", () => {
    expect(postOrigin("/home", "")).toBe("/home");
    expect(postOrigin("/crews/abc", "?crewTab=posts")).toBe("/crews/abc?crewTab=posts");
    expect(postOrigin("/profile", "tab=posts")).toBe("/profile?tab=posts");
  });
  it("on a post page hands on the origin that page was given", () => {
    expect(postOrigin("/post/p1", "?from=%2Fhome")).toBe("/home");
    expect(postOrigin("/post/p1", "")).toBeNull();
  });
});

describe("withPostFrom", () => {
  it("adds the origin to a link that opens a post", () => {
    expect(withPostFrom("/post/p1", "/profile")).toBe("/post/p1?from=%2Fprofile");
    expect(withPostFrom("/post/p1?comments=1&comment=c1", "/activity")).toBe("/post/p1?comments=1&comment=c1&from=%2Factivity");
  });
  it("round-trips through the address", () => {
    const href = withPostFrom("/post/p1", "/crews/abc?crewTab=posts");
    expect(new URLSearchParams(href.split("?")[1]).get("from")).toBe("/crews/abc?crewTab=posts");
  });
  it("leaves other links, composer pages and unsafe origins alone", () => {
    expect(withPostFrom("/check-ins/c1", "/profile")).toBe("/check-ins/c1");
    expect(withPostFrom("/post/new", "/home")).toBe("/post/new");
    expect(withPostFrom("/post/p1", "//evil.com")).toBe("/post/p1");
    expect(withPostFrom("/post/p1", null)).toBe("/post/p1");
    expect(withPostFrom("/post/p1?from=%2Fhome", "/profile")).toBe("/post/p1?from=%2Fhome");
  });
});
