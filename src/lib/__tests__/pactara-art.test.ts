import { describe, expect, it } from "vitest";
import { isPactaraArt } from "@/lib/pactara-art";

describe("isPactaraArt", () => {
  it("knows our own pictures by their file name", () => {
    expect(isPactaraArt("/__l5e/assets-v1/cee353e4-ca97-42ae-9bbd-a0bebc362c43/pactara-butt-kicks-start.webp")).toBe(true);
    expect(isPactaraArt("https://pactara.lovable.app/__l5e/assets-v1/cee353e4/pactara-butt-kicks-start.webp?v=1")).toBe(true);
  });

  it("leaves RepDB pictures alone, whatever the address around the file name", () => {
    expect(isPactaraArt("/__l5e/assets-v1/598a8c2b-ddcd-43a9-8360-9fdd70eab914/90-90-hold-main.webp")).toBe(false);
    expect(isPactaraArt("https://pactara-app.example/pactara-files/90-90-hold-main.webp?from=/pactara-x")).toBe(false);
  });

  it("is false without a picture", () => {
    expect(isPactaraArt(null)).toBe(false);
  });
});
