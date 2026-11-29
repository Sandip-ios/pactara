import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteAccountArtifacts, ownedStoragePaths, storagePathBelongsToUser } from "../account-deletion.server";

const uid = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const crew = "33333333-3333-4333-8333-333333333333";

describe("account storage ownership", () => {
  it.each([
    [`${uid}/avatar-1.png`, true],
    [`${uid}/post-1.jpg`, true],
    [`${uid}/post-1.mp4.poster.jpg`, true],
    [`${crew}/${uid}-checkin-1.mp4`, true],
    [`${crew}/${uid}-checkin-1.mp4.poster.jpg`, true],
    [`${crew}/${uid}-thought-1.jpg`, true],
    [`${crew}/${uid}-comment-1.gif`, true],
    [`${crew}/${uid}/message-1.jpg`, true],
    [`${crew}/${other}/message-1.jpg`, false],
    [`catalog/exercise-1.png`, false],
  ])("%s belongs to the member: %s", (path, expected) => {
    expect(storagePathBelongsToUser(path, uid)).toBe(expected);
  });

  it("walks nested crew folders and returns only owned files", async () => {
    const list = vi.fn(async (prefix?: string) => {
      const data = prefix === undefined
        ? [{ id: null, name: crew }, { id: "root", name: "catalog.png" }]
        : prefix === crew
          ? [{ id: "clip", name: `${uid}-checkin-1.mp4` }, { id: "other", name: `${other}-checkin-2.mp4` }, { id: null, name: uid }]
          : [{ id: "message", name: "message.jpg" }];
      return { data, error: null };
    });
    const bucket = { list } as never as ReturnType<SupabaseClient["storage"]["from"]>;
    await expect(ownedStoragePaths(bucket, uid)).resolves.toEqual([
      `${crew}/${uid}-checkin-1.mp4`,
      `${crew}/${uid}/message.jpg`,
    ]);
    expect(list).toHaveBeenCalledTimes(3);
  });
});

describe("best-effort account cleanup", () => {
  it("logs a bucket failure, continues with tables and never throws", async () => {
    const remove = vi.fn(async () => ({ error: null }));
    const list = vi.fn(async () => ({ data: [{ id: "one", name: `${uid}-checkin.mp4` }], error: null }));
    const client = {
      storage: {
        listBuckets: async () => ({ data: [{ id: "chat-photos" }, { id: "broken" }], error: null }),
        from: (id: string) => id === "broken"
          ? { list: async () => ({ data: null, error: new Error("offline") }) }
          : { list, remove },
      },
      from: (table: string) => ({ delete: () => ({ eq: (_column: string, value: string) => Promise.resolve({ error: null, value, table }) }) }),
    } as unknown as SupabaseClient;
    const logger = { error: vi.fn() };
    await expect(deleteAccountArtifacts(client, uid, logger)).resolves.toBeUndefined();
    expect(remove).toHaveBeenCalledExactlyOnceWith([`${uid}-checkin.mp4`]);
    expect(logger.error).toHaveBeenCalledOnce();
    expect(logger.error.mock.calls[0]?.[0]).toContain("broken");
  });
});
