import { afterEach, describe, expect, it, vi } from "vitest";
import { streamChatCompletion } from "@lovable.dev/ai-gateway";
import { withStreamedVideo } from "../gateway-video-body.server";

/**
 * The real Gateway SDK, with only the network replaced: the video must leave
 * as a stream inside the SDK's own request, and nothing else may be touched.
 * If an SDK update stops sending its request this way, this fails.
 */
const sse = () => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } });
const video = Uint8Array.from({ length: 100_001 }, (_, i) => (i * 7) % 256);
const chunks = () => new ReadableStream<Uint8Array>({ start(c) { for (let at = 0; at < video.length; at += 30_000) c.enqueue(video.subarray(at, at + 30_000)); c.close(); } });
const read = async (dataUrl: string) => {
  const stream = await streamChatCompletion({ model: "google/gemini-3.8-flash", messages: [{ role: "user", content: [{ type: "text", text: "What is shown?" }, { type: "video_url", video_url: { url: dataUrl } }] }] });
  let out = "";
  for await (const event of stream) if ("choices" in event) out += event.choices[0]?.delta?.content ?? "";
  return out;
};

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("sending a video to the gateway as it downloads", () => {
  it("puts the base64 into the SDK's request as a stream", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    const sent: { body: unknown; text: string; duplex: unknown }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: unknown, init?: RequestInit) => {
      sent.push({ body: init?.body, duplex: (init as { duplex?: string } | undefined)?.duplex, text: await new Response(init?.body as BodyInit).text() });
      return sse();
    }));
    let opened = 0;
    const answer = await withStreamedVideo("video/mp4", async () => { opened++; return chunks(); }, read);
    expect(answer).toBe("ok");
    expect(opened).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toBeInstanceOf(ReadableStream);
    expect(sent[0]?.duplex).toBe("half");
    const request = JSON.parse(sent[0]?.text ?? "") as { messages: { content: { video_url?: { url: string } }[] }[] };
    expect(request.messages[0]?.content[1]?.video_url?.url).toBe(`data:video/mp4;base64,${Buffer.from(video).toString("base64")}`);
  });

  it("leaves every other request alone, also while a video is being sent", async () => {
    vi.stubEnv("LOVABLE_API_KEY", "test-key");
    const bodies: unknown[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_input: unknown, init?: RequestInit) => { bodies.push(init?.body); return sse(); }));
    await withStreamedVideo("video/mp4", async () => chunks(), async () => {
      await fetch("https://example.com/other", { method: "POST", body: '{"hello":"there"}' });
      await fetch("https://example.com/plain");
    });
    await read("data:video/mp4;base64,AAAA");
    expect(bodies[0]).toBe('{"hello":"there"}');
    expect(bodies[1]).toBeUndefined();
    expect(typeof bodies[2]).toBe("string");
    expect(String(bodies[2])).toContain("data:video/mp4;base64,AAAA");
  });
});
