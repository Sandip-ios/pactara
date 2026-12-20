import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";

const base = "http://127.0.0.1:8001/rest/v1/";
async function call(path: string, method: string, body?: unknown, key = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? ""): Promise<Response> {
  return fetch(base + path, { method, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
const claim = async (bucket: string) => (await call("rpc/claim_instagram_import", "POST", { _bucket: bucket, _limit: 10 })).json() as Promise<boolean>;

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("claim_instagram_import", () => {
  const a = `member:test-${randomUUID()}`;
  const b = `ip:test-${randomUUID()}`;
  afterAll(async () => {
    await call(`instagram_import_claims?bucket=in.(${a},${b})`, "DELETE");
  });

  it("lets 10 through in an hour, refuses the 11th, and keeps other callers separate", async () => {
    const results: boolean[] = [];
    for (let i = 0; i < 11; i++) results.push(await claim(a));
    expect(results).toEqual([...Array<boolean>(10).fill(true), false]);
    expect(await claim(b)).toBe(true);
  });

  it("cannot be called or read from the app", async () => {
    const anon = process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!anon) return;
    expect((await call("rpc/claim_instagram_import", "POST", { _bucket: b }, anon)).ok).toBe(false);
    const read = await call("instagram_import_claims?select=bucket", "GET", undefined, anon);
    expect(read.ok ? await read.json() : []).toEqual([]);
  });
});
