import { describe, expect, it } from "vitest";
import { postSubline } from "../social-post-subline";

describe("post header subline", () => {
  it("one crew of the viewer: just the time", () => expect(postSubline("crews", [{ name: "FitFam" }], "2h")).toBe("2h"));
  it("several crews: no +n, just the time", () => expect(postSubline("crews", [{ name: "FitFam" }, { name: "Dawn" }], "2h")).toBe("2h"));
  it("everyone linked to crews: just the time", () => expect(postSubline("everyone", [{ name: "FitFam" }], "2h")).toBe("2h"));
  it("only me", () => expect(postSubline("only_me", [], "2h")).toBe("Only me · 2h"));
});
