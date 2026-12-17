import { describe, expect, it } from "vitest";
import { canOpenCheers, cheerCountLabel, cheerRow, filterCheerPeople } from "../cheers-list";

const maya = { name: "Maya Lopez", username: "maya.l", isSelf: false };
const me = { name: "Jose Togbe", username: "jose", isSelf: true };

describe("Cheers list rows", () => {
  it("shows your own row as You with your full name and no button", () => {
    expect(cheerRow(me)).toEqual({ title: "You", subtitle: "Jose Togbe", showFollow: false });
  });
  it("shows other people by name and @username with the follow button slot", () => {
    expect(cheerRow(maya)).toEqual({ title: "Maya Lopez", subtitle: "@maya.l", showFollow: true });
    expect(cheerRow({ ...maya, username: null }).subtitle).toBeNull();
  });
  it("filters by name or username, with or without the @", () => {
    const people = [maya, me, { name: "Chris Park", username: null, isSelf: false }];
    expect(filterCheerPeople(people, "")).toEqual(people);
    expect(filterCheerPeople(people, "  LOP ")).toEqual([maya]);
    expect(filterCheerPeople(people, "@jos")).toEqual([me]);
    expect(filterCheerPeople(people, "park")).toHaveLength(1);
    expect(filterCheerPeople(people, "zzz")).toEqual([]);
  });
  it("opens only with at least one cheer and a known target", () => {
    const target = { kind: "post" as const, id: "p1" };
    expect(canOpenCheers(0, target)).toBe(false);
    expect(canOpenCheers(3, null)).toBe(false);
    expect(canOpenCheers(1, target)).toBe(true);
    expect(cheerCountLabel(12)).toBe("See who cheered, 12");
  });
});
