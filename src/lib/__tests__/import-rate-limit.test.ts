import { describe, expect, it } from "vitest";
import { IMPORT_LIMITED_MESSAGE, IMPORT_LIMIT_PER_HOUR, clientIp, countsTowardLimit, importBucket, underImportLimit } from "../import-rate-limit";

describe("Instagram import hourly limit", () => {
  it("allows 10 new imports an hour and refuses the 11th", () => {
    expect(IMPORT_LIMIT_PER_HOUR).toBe(10);
    expect(underImportLimit(0)).toBe(true);
    expect(underImportLimit(9)).toBe(true);
    expect(underImportLimit(10)).toBe(false);
  });

  it("counts a signed-in member by account and a signed-out visitor by hashed IP", () => {
    expect(importBucket({ userId: "u1", ipHash: "abc" })).toBe("member:u1");
    expect(importBucket({ userId: null, ipHash: "abc" })).toBe("ip:abc");
    expect(importBucket({ userId: null, ipHash: null })).toBe("ip:unknown");
  });

  it("does not count a reel that was already imported", () => {
    expect(countsTowardLimit({ result: { kind: "meal" } })).toBe(false);
    expect(countsTowardLimit({ result: null })).toBe(true);
    expect(countsTowardLimit(null)).toBe(true);
  });

  it("reads the visitor's address from the proxy headers", () => {
    const from = (h: Record<string, string>) => clientIp((n) => h[n] ?? null);
    expect(from({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" })).toBe("1.1.1.1");
    expect(from({ "x-forwarded-for": "2.2.2.2, 10.0.0.1" })).toBe("2.2.2.2");
    expect(from({})).toBeNull();
  });

  it("uses the approved wording", () => {
    expect(IMPORT_LIMITED_MESSAGE).toBe("You've imported a lot this hour. Try again in a bit.");
  });
});
