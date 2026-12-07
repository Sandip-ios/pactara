import { describe, expect, it } from "vitest";
import { OWNER_ONLY_NOTE, askOwnerLabel, crewsPactOver, crewsStillCounting, daysShownUp, pactBounds, pactCompleteCopy, pactPhase } from "@/lib/pact-cycle";
import { localDateIn } from "@/lib/streak-rules";

describe("pact end", () => {
  // Fit Fam: start Aug 30, 90 days, last day Nov 27.
  it("knows running, last day and over", () => {
    expect(pactPhase("2026-11-26", "2026-08-30", 90)).toBe("running");
    expect(pactPhase("2026-11-27", "2026-08-30", 90)).toBe("last_day");
    expect(pactPhase("2026-11-28", "2026-08-30", 90)).toBe("over");
  });
  it("uses the member's local date", () => {
    const when = new Date("2026-11-28T03:00:00Z");
    expect(pactPhase(localDateIn("America/Los_Angeles", when), "2026-08-30", 90)).toBe("last_day");
    expect(pactPhase(localDateIn("UTC", when), "2026-08-30", 90)).toBe("over");
  });
  it("falls back to the creation day and 30 days", () => {
    expect(pactBounds({ start_date: null, created_on: "2026-01-01", duration_days: null })).toEqual({ start: "2026-01-01", duration: 30, lastDay: "2026-01-30" });
  });
  it("counts distinct days inside the pact only", () => {
    expect(daysShownUp(["2026-08-29", "2026-08-30", "2026-08-30", "2026-11-27", "2026-11-28"], "2026-08-30", 90)).toBe(2);
  });
  it("drops over crews and keeps last-day ones", () => {
    const crews = [{ id: "a", pactPhase: "running" as const }, { id: "b", pactPhase: "last_day" as const }, { id: "c", pactPhase: "over" as const }];
    expect(crewsStillCounting(crews).map((c) => c.id)).toEqual(["a", "b"]);
    expect(crewsPactOver(crews).map((c) => c.id)).toEqual(["c"]);
  });
  it("words the card for owners and members", () => {
    const base = { crew: "Fit Fam", duration: 90, start: "2026-08-30", lastDay: "2026-11-27", shownUp: 41 };
    expect(pactCompleteCopy({ ...base, isOwner: true })).toEqual({ title: "Fit Fam finished its 90-day pact", sub: "Aug 30 to Nov 27 · You showed up 41 days. Go again?" });
    expect(pactCompleteCopy({ ...base, shownUp: 1, isOwner: false }).sub).toBe("Aug 30 to Nov 27 · You showed up 1 day.");
    expect(askOwnerLabel("Maya")).toBe("💬 Ask Maya to renew");
    expect(OWNER_ONLY_NOTE).toBe("Only the person who runs this crew can renew or end it.");
  });
});
