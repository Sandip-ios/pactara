import { describe, expect, it } from "vitest";
import { shouldSendBadgePush } from "../badge-push-rule";

const now = 1_000_000;
describe("shouldSendBadgePush", () => {
  it("sends when the count changed", () => {
    expect(shouldSendBadgePush({ previous: 1, next: 0, tokenCount: 1, lastSentAt: now - 1000, now })).toBe(true);
    expect(shouldSendBadgePush({ previous: null, next: 3, tokenCount: 1, lastSentAt: null, now })).toBe(true);
  });
  it("does not send when an unchanged count is nonzero", () => {
    expect(shouldSendBadgePush({ previous: 2, next: 2, tokenCount: 1, lastSentAt: null, now })).toBe(false);
  });
  it("sends an unchanged zero unless one was sent under 60s ago", () => {
    expect(shouldSendBadgePush({ previous: 0, next: 0, tokenCount: 1, lastSentAt: null, now })).toBe(true);
    expect(shouldSendBadgePush({ previous: 0, next: 0, tokenCount: 1, lastSentAt: now - 59_000, now })).toBe(false);
    expect(shouldSendBadgePush({ previous: 0, next: 0, tokenCount: 1, lastSentAt: now - 60_000, now })).toBe(true);
  });
  it("never sends without tokens", () => {
    expect(shouldSendBadgePush({ previous: 1, next: 0, tokenCount: 0, lastSentAt: null, now })).toBe(false);
  });
});
