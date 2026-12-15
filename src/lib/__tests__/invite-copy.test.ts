import { describe, it, expect } from "vitest";
import { inviteCrewRow } from "../invite-copy";

describe("inviteCrewRow", () => {
  it("public crew: no small-crew or member-limit wording", () => {
    expect(inviteCrewRow(true)).toEqual({
      title: "Join the crew",
      text: "Train together and keep each other going.",
    });
  });

  it("private crew: small crew of up to 8", () => {
    expect(inviteCrewRow(false)).toEqual({
      title: "Join a small crew",
      text: "Up to 8 people keeping each other on track.",
    });
  });
});
