import { base64Between } from "./base64-stream";

/**
 * Sends a large video to the AI Gateway without holding it in memory.
 *
 * The Gateway SDK builds its request as one JSON string, so a 40 MB video
 * would sit in memory several times over (the base64 text, the JSON around
 * it and the bytes that are sent). Instead the message carries a short
 * stand-in where the base64 belongs, and when the SDK sends that request the
 * stand-in is replaced by the video's base64, streamed straight from its
 * download. The SDK still does everything else: the address, the key, the
 * retries and reading the answer.
 *
 * Only a request whose body holds a stand-in that is registered right now is
 * touched; every other request goes through unchanged.
 */
type Open = () => Promise<ReadableStream<Uint8Array>>;
type Registry = { waiting: Map<string, Open>; wrapped: typeof fetch | null };
const KEY = Symbol.for("pactara.gateway-video-body");
const registry = (): Registry => {
  const g = globalThis as unknown as Record<symbol, Registry | undefined>;
  return (g[KEY] ??= { waiting: new Map(), wrapped: null });
};

function install(): void {
  const reg = registry();
  if (globalThis.fetch === reg.wrapped) return;
  const send = globalThis.fetch;
  const wrapped: typeof fetch = (input, init) => {
    const body = init?.body;
    if (typeof body === "string" && reg.waiting.size) {
      for (const [standIn, open] of reg.waiting) {
        const at = body.indexOf(standIn);
        if (at < 0) continue;
        // "half" is what lets a request carry a body that is still being produced.
        return send(input, { ...init, body: base64Between(body.slice(0, at), open, body.slice(at + standIn.length)), duplex: "half" } as RequestInit);
      }
    }
    return send(input, init);
  };
  reg.wrapped = wrapped;
  globalThis.fetch = wrapped;
}

/**
 * Runs `call` with a data URL whose base64 is filled in from `open` while the
 * request is sent. `open` is asked again if the request is sent again.
 */
export async function withStreamedVideo<T>(mime: string, open: Open, call: (dataUrl: string) => Promise<T>): Promise<T> {
  install();
  const standIn = `STREAMEDVIDEO${crypto.randomUUID().replace(/-/g, "")}`;
  const reg = registry();
  reg.waiting.set(standIn, open);
  try {
    return await call(`data:${mime};base64,${standIn}`);
  } finally {
    reg.waiting.delete(standIn);
  }
}
