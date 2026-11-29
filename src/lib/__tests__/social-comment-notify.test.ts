import { describe, expect, it } from "vitest";
import { socialCommentRecipients, socialCommentUrl } from "../social-comment-notify";

const none = new Set<string>();
describe("library post comment notifications", () => {
  it("notifies the post owner when someone else comments", () => {
    expect(socialCommentRecipients({ actorId: "chris", ownerId: "jamie", parentAuthorId: null, blocked: none })).toEqual([{ userId: "jamie", kind: "comment" }]);
  });
  it("does not notify the owner about their own comment", () => {
    expect(socialCommentRecipients({ actorId: "jamie", ownerId: "jamie", parentAuthorId: null, blocked: none })).toEqual([]);
  });
  it("does not notify across a block in either direction", () => {
    expect(socialCommentRecipients({ actorId: "chris", ownerId: "jamie", parentAuthorId: "prim", blocked: new Set(["jamie", "prim"]) })).toEqual([]);
  });
  it("tells the parent comment's author about a reply, once", () => {
    expect(socialCommentRecipients({ actorId: "chris", ownerId: "jamie", parentAuthorId: "prim", blocked: none })).toEqual([{ userId: "prim", kind: "reply" }, { userId: "jamie", kind: "comment" }]);
    expect(socialCommentRecipients({ actorId: "chris", ownerId: "jamie", parentAuthorId: "jamie", blocked: none })).toEqual([{ userId: "jamie", kind: "reply" }]);
  });
  it("opens the post with comments", () => {
    expect(socialCommentUrl("p1", "c1")).toBe("/post/p1?comments=1&comment=c1");
  });
});
