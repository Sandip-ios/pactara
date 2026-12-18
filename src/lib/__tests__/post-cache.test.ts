import { describe, expect, it } from "vitest";
import { cachedPost, findPostIn } from "../post-cache";

const post = (id: string) => ({ id, caption: "hi", items: [], author: { id: "u1", name: "Maya", avatarUrl: null, avatarColor: "#000" } });

describe("findPostIn", () => {
  it("finds a post in a plain list (crew feed, profile grids)", () => {
    expect(findPostIn([post("a"), post("b")], "b")?.id).toBe("b");
  });
  it("finds a post in paged Home entries", () => {
    const data = { pages: [{ entries: [{ kind: "checkin", key: "k" }, { kind: "post", key: "p", post: post("a") }], next: null }] };
    expect(findPostIn(data, "a")?.id).toBe("a");
  });
  it("ignores other ids and things that only share the id", () => {
    expect(findPostIn([post("a")], "z")).toBeNull();
    expect(findPostIn([{ id: "a", name: "a crew" }], "a")).toBeNull();
    expect(findPostIn(undefined, "a")).toBeNull();
  });
});

describe("cachedPost", () => {
  it("looks through the post lists in order and stops at the first hit", () => {
    const asked: string[] = [];
    const get = (f: { queryKey: readonly unknown[] }): [unknown, unknown][] => {
      asked.push(String(f.queryKey[0]));
      return f.queryKey[0] === "crew-social-posts" ? [[["crew-social-posts", "g1"], [post("a")]]] : [];
    };
    expect(cachedPost(get, "a")?.id).toBe("a");
    expect(asked).toEqual(["home-social-posts", "crew-social-posts"]);
  });
  it("is undefined when no list holds the post, so the skeleton shows", () => {
    expect(cachedPost(() => [], "a")).toBeUndefined();
  });
});
