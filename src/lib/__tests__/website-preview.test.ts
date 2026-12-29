import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import linkPreviewAsset from "@/assets/pactara-link-preview.jpg.asset.json";

type Meta = { title?: string; name?: string; property?: string; content?: string };
/** Execute the actual static meta arrays without importing either route's application graph. */
function meta(path: string): Meta[] {
  const source = readFileSync(path, "utf8");
  const array = source.slice(source.indexOf("head: () =>")).match(/meta:\s*(\[[\s\S]*?\n\s*\]),/);
  if (!array?.[1]) throw new Error(`No static metadata in ${path}`);
  return new Function("linkPreviewAsset", `return ${array[1]}`)(linkPreviewAsset) as Meta[];
}
const TITLE = "Pactara: Stop guessing what to train and eat";
const DESCRIPTION = "Get workout and meal plans that fit you, and a crew to keep you going.";
const IMAGE = `https://pactara.lovable.app${linkPreviewAsset.url}`;

describe("website link preview", () => {
  for (const path of ["src/routes/index.tsx", "src/routes/__root.tsx"]) {
    it(`${path}: approved title and description for search, Open Graph and Twitter`, () => {
      const tags = meta(path);
      expect(tags.find(t => t.title)?.title).toBe(TITLE);
      for (const key of ["og:title", "twitter:title"]) expect(tags.find(t => (t.name ?? t.property) === key)?.content).toBe(TITLE);
      for (const key of ["description", "og:description", "twitter:description"]) expect(tags.find(t => (t.name ?? t.property) === key)?.content).toBe(DESCRIPTION);
      expect(JSON.stringify(tags)).not.toContain("—");
    });
  }
  it("root defaults: full primary-domain image URL, dimensions and alt", () => {
    const tags = meta("src/routes/__root.tsx");
    for (const key of ["og:image", "twitter:image"]) expect(tags.find(t => (t.name ?? t.property) === key)?.content).toBe(IMAGE);
    expect(tags.find(t => t.property === "og:image:width")?.content).toBe("1200");
    expect(tags.find(t => t.property === "og:image:height")?.content).toBe("630");
    expect(tags.find(t => t.property === "og:image:alt")?.content).toBe(TITLE);
    expect(new URL(IMAGE).origin).toBe("https://pactara.lovable.app");
    expect(readFileSync("src/assets/pactara-og.jpg.asset.json", "utf8")).toContain("49f16183-81b1-465b-9903-3de2105de7ba");
  });
  it("home inherits the picture without overriding page-specific image metadata", () => {
    expect(meta("src/routes/index.tsx").some(t => t.property === "og:image" || t.name === "twitter:image")).toBe(false);
  });
});
