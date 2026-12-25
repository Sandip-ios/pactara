import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../components/redesign/week/week.css", import.meta.url), "utf8");

describe("Your week header safe area", () => {
  it("leaves top padding to pt-new-top", () => {
    const rule = css.match(/\.wk-head\s*\{([^}]*)\}/)?.[1];
    expect(rule).toBeDefined();
    expect(rule).not.toMatch(/(?:^|;)\s*padding\s*:/);
    expect(rule).not.toMatch(/(?:^|;)\s*padding-top\s*:/);
    expect(rule).toContain("padding-left: 16px");
    expect(rule).toContain("padding-right: 16px");
    expect(rule).toContain("padding-bottom: 18px");
  });
});
