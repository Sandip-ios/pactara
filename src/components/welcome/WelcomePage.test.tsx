import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { existsSync, statSync } from "node:fs";
import { APP_STORE_URL } from "@/lib/quiz/saved-plan-copy";
import { WELCOME_COLUMNS } from "@/lib/welcome-photos";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => <a href={to} className={className}>{children}</a>,
}));

import { WelcomePage } from "./WelcomePage";

/** Every link and button on the page: its words and where it goes. */
function actions(html: string) {
  const links = [...html.matchAll(/<a href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[2], m[1]]);
  const buttons = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => [m[1], "button"]);
  return Object.fromEntries([...buttons, ...links]);
}

describe("welcome page", () => {
  it("app: Get started, Log in and the legal links", () => {
    const html = renderToStaticMarkup(<WelcomePage variant="app" onStart={() => undefined} />);
    expect(actions(html)).toEqual({ "Get started": "button", "Log in": "/login", Terms: "/terms", "Privacy Policy": "/privacy" });
    expect(html).toContain("Already a member?");
  });

  it("website: the quiz, the App Store, Log in and the legal links", () => {
    const html = renderToStaticMarkup(<WelcomePage variant="website" />);
    expect(actions(html)).toEqual({ "Get my free plan": "/quiz", "Get the iPhone app": APP_STORE_URL, "Log in": "/login", Terms: "/terms", "Privacy Policy": "/privacy" });
  });

  it("every photo exists and the first view stays under 250 KB", () => {
    const files = [...new Set(WELCOME_COLUMNS.flatMap((c) => c.tiles.map((t) => `public${t.src}`)))];
    expect(files).toHaveLength(12);
    expect(files.filter((f) => !existsSync(f))).toEqual([]);
    expect(files.reduce((sum, f) => sum + statSync(f).size, 0)).toBeLessThan(250 * 1024);
  });
});

describe("computer welcome", () => {
  it("shows the quiz, login, legal and support links, and one accessible App Store QR link", () => {
    const html = renderToStaticMarkup(<WelcomePage variant="computer" />);
    expect(html).toContain('href="/quiz"');
    expect(html).toContain('href="/login"');
    expect(html).toContain('href="/support"');
    expect(html).toContain('href="/terms"');
    expect(html).toContain('href="/privacy"');
    expect(html).toContain(`href="${APP_STORE_URL}" target="_blank" rel="noopener noreferrer" aria-label="Get the iPhone app on the App Store, opens in a new tab"`);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain('Stop guessing<br/>what to train<br/>and eat');
    expect(html).not.toContain("—");
  });
  it("the static QR is a fresh encoding of the shared App Store URL", async () => {
    const { default: QR } = await import("qrcode");
    const { APP_STORE_QR } = await import("./app-store-qr");
    expect(APP_STORE_QR).toBe(await QR.toString(APP_STORE_URL, { type: "svg", margin: 4, errorCorrectionLevel: "M", color: { dark: "#130c22", light: "#ffffff" } }));
  });
  it("uses 12 sharper photos below 700 KB, without selecting them on phones", async () => {
    const { COMPUTER_COLUMNS, computerPhoto } = await import("@/lib/welcome-photos");
    const paths = [...new Set(COMPUTER_COLUMNS.flatMap(c => c.tiles.map(computerPhoto)))];
    expect(paths).toHaveLength(12);
    const { readFileSync, readdirSync } = await import("node:fs");
    const pointers = readdirSync("src/assets").filter(f => /^welcome-.*-medium\.webp\.asset\.json$/.test(f)).map(f => JSON.parse(readFileSync(`src/assets/${f}`, "utf8")) as { url: string; size: number });
    const bytes = paths.reduce((sum, path) => sum + (pointers.find(p => p.url === path)?.size ?? statSync(`public${path}`).size), 0);
    expect(bytes).toBeLessThan(700 * 1024);
    const html = renderToStaticMarkup(<WelcomePage variant="website" />);
    expect(html).not.toContain("/meal-photos-m/");
    for (const pointer of pointers) expect(html).not.toContain(pointer.url);
  });
  it("retired testimonials appear nowhere in src", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const names = ["Marcus" + " T.", "Priya" + " K.", "Jamie" + " R."];
    function scan(dir: string): string[] {
      return readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? scan(`${dir}/${e.name}`) : /\.(tsx?|json|css)$/.test(e.name) && names.some(n => readFileSync(`${dir}/${e.name}`, "utf8").includes(n)) ? [`${dir}/${e.name}`] : []);
    }
    expect(scan("src")).toEqual([]);
  });
});
