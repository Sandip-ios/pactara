import { describe, it, expect } from "vitest";
import { afterInviteJoin, inviteDestination, type InviteDestinationInput } from "../invite-route";

const base: InviteDestinationInput = {
  version: "new",
  resolution: "JOIN_REQUIRED",
  isSignedIn: true,
  isMobileWeb: false,
  isPublic: false,
  findable: true,
};

describe("inviteDestination", () => {
  it("member on the new version opens the new crew page", () => {
    expect(inviteDestination({ ...base, resolution: "ALREADY_MEMBER" })).toBe("crew");
    expect(inviteDestination({ ...base, resolution: "ALREADY_MEMBER", isPublic: true, findable: null })).toBe("crew");
  });

  it("non-member of a public crew opens the new not-joined view", () => {
    expect(inviteDestination({ ...base, isPublic: true, findable: null })).toBe("preview");
  });

  it("non-member of a findable private crew opens the new not-joined view, full or not", () => {
    expect(inviteDestination({ ...base, findable: true })).toBe("preview");
    expect(inviteDestination({ ...base, findable: true, resolution: "GROUP_FULL" })).toBe("preview");
  });

  it("invited to a private crew that can't be found: the invite still lets them in", () => {
    expect(inviteDestination({ ...base, findable: false })).toBe("invite-join");
    expect(inviteDestination({ ...base, findable: null })).toBe("wait");
    expect(inviteDestination({ ...base, findable: false, resolution: "GROUP_FULL" })).toBe("stay");
  });

  it("classic members keep the classic screens in every case", () => {
    for (const resolution of ["ALREADY_MEMBER", "JOIN_REQUIRED", "GROUP_FULL"] as const) {
      for (const isPublic of [true, false]) {
        expect(inviteDestination({ ...base, version: "classic", resolution, isPublic })).toBe("classic");
      }
    }
  });

  it("leaves the phone-browser page, signed-out visitors and dead invites alone", () => {
    expect(inviteDestination({ ...base, isMobileWeb: true, isPublic: true })).toBe("stay");
    expect(inviteDestination({ ...base, isSignedIn: false, resolution: "AUTH_REQUIRED" })).toBe("stay");
    expect(inviteDestination({ ...base, resolution: "GROUP_UNAVAILABLE" })).toBe("stay");
    expect(inviteDestination({ ...base, resolution: "PROFILE_SETUP_REQUIRED" })).toBe("stay");
  });
});

describe("afterInviteJoin", () => {
  it("new version never opens the classic crew page", () => {
    expect(afterInviteJoin({ version: "new", alreadyMember: true, isPublic: false })).toBe("crew");
    expect(afterInviteJoin({ version: "new", alreadyMember: false, isPublic: true })).toBe("crew");
    expect(afterInviteJoin({ version: "new", alreadyMember: false, isPublic: false })).toBe("goal");
  });

  it("classic is unchanged", () => {
    expect(afterInviteJoin({ version: "classic", alreadyMember: true, isPublic: false })).toBe("classic-crew");
    expect(afterInviteJoin({ version: "classic", alreadyMember: false, isPublic: true })).toBe("classic-crew");
    expect(afterInviteJoin({ version: "classic", alreadyMember: false, isPublic: false })).toBe("goal");
  });
});
