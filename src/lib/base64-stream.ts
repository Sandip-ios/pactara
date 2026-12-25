/**
 * Base64 without holding the whole file: bytes go in as they arrive and come
 * out as base64 text bytes, so a large video can be passed on while it is
 * still downloading. Up to 2 bytes wait for the next chunk, because base64
 * turns every 3 bytes into 4 characters.
 */
const ALPHABET = new TextEncoder().encode("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/");
const PAD = 61; // "="
const letter = (six: number) => ALPHABET[six & 63] ?? PAD;

export type Base64Encoder = {
  /** The base64 for every whole group of 3 bytes seen so far; the remainder waits. */
  push(chunk: Uint8Array): Uint8Array;
  /** The last 0, 2 or 3 characters with their padding. */
  end(): Uint8Array;
};

export function base64Encoder(): Base64Encoder {
  const held = new Uint8Array(3);
  let holding = 0;
  return {
    push(chunk) {
      const out = new Uint8Array(Math.floor((holding + chunk.length) / 3) * 4);
      let at = 0;
      let o = 0;
      const group = (a: number, b: number, c: number) => {
        out[o++] = letter(a >> 2);
        out[o++] = letter((a << 4) | (b >> 4));
        out[o++] = letter((b << 2) | (c >> 6));
        out[o++] = letter(c);
      };
      if (holding) {
        while (holding < 3 && at < chunk.length) held[holding++] = chunk[at++] ?? 0;
        if (holding < 3) return out;
        group(held[0] ?? 0, held[1] ?? 0, held[2] ?? 0);
        holding = 0;
      }
      const whole = at + Math.floor((chunk.length - at) / 3) * 3;
      for (; at < whole; at += 3) group(chunk[at] ?? 0, chunk[at + 1] ?? 0, chunk[at + 2] ?? 0);
      while (at < chunk.length) held[holding++] = chunk[at++] ?? 0;
      return out;
    },
    end() {
      if (!holding) return new Uint8Array(0);
      const a = held[0] ?? 0;
      const b = holding > 1 ? held[1] ?? 0 : 0;
      const out = new Uint8Array([letter(a >> 2), letter((a << 4) | (b >> 4)), holding > 1 ? letter(b << 2) : PAD, PAD]);
      holding = 0;
      return out;
    },
  };
}

/** The whole base64 text of some chunks; what the stream below sends, in one string (tests and small inputs). */
export function base64OfChunks(chunks: readonly Uint8Array[]): string {
  const encoder = base64Encoder();
  const text = new TextDecoder();
  return chunks.map((c) => text.decode(encoder.push(c))).join("") + text.decode(encoder.end());
}

/**
 * `before`, then the base64 of the bytes `open` gives, then `after`, as one
 * stream of text bytes. The bytes are read only as fast as the stream is
 * consumed, and each chunk is let go once it is encoded.
 */
export function base64Between(before: string, open: () => Promise<ReadableStream<Uint8Array>>, after: string): ReadableStream<Uint8Array> {
  const text = new TextEncoder();
  const encoder = base64Encoder();
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (!reader) {
        controller.enqueue(text.encode(before));
        reader = (await open()).getReader();
        return;
      }
      for (;;) {
        const { done, value } = await reader.read();
        if (done) {
          const tail = encoder.end();
          if (tail.length) controller.enqueue(tail);
          controller.enqueue(text.encode(after));
          controller.close();
          return;
        }
        const out = encoder.push(value);
        if (out.length) {
          controller.enqueue(out);
          return;
        }
      }
    },
    cancel(reason) {
      return reader?.cancel(reason);
    },
  });
}
