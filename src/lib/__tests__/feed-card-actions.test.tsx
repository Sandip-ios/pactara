import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** No DOM here: keep the card's state between renders and capture each button's tap handler. */
const h = vi.hoisted(() => ({
  states: [] as unknown[],
  cursor: 0,
  taps: new Map<string, () => void>(),
  sheets: [] as { open: boolean; target: { kind: string; id: string } }[],
}));

vi.mock("react", async (original) => {
  const actual = await original<typeof import("react")>();
  const useState = (initial: unknown) => {
    const i = h.cursor++;
    if (!(i in h.states)) h.states[i] = initial;
    return [h.states[i], (next: unknown) => { h.states[i] = next; }];
  };
  return { ...actual, default: { ...actual, useState }, useState };
});
vi.mock("@/components/ui/button", () => ({
  Button: ({ children, onClick, variant: _variant, ...rest }: { children?: React.ReactNode; onClick?: () => void; variant?: string; "aria-label"?: string }) => {
    if (rest["aria-label"] && onClick) h.taps.set(rest["aria-label"], onClick);
    return <button {...rest}>{children}</button>;
  },
}));
vi.mock("@/components/feed/CommentsSheet", () => ({ commentsQueryOptions: () => ({}), socialCommentsQueryOptions: () => ({}) }));
vi.mock("@/components/redesign/CheersSheet", () => ({
  CheersSheet: (props: { open: boolean; target: { kind: string; id: string } }) => {
    h.sheets.push({ open: props.open, target: props.target });
    return <div data-cheers-sheet={props.open ? "open" : "closed"} />;
  },
}));

import { FeedCardActions } from "@/components/redesign/FeedCardActions";

const cheer = vi.fn();
function render(cheers: number) {
  h.cursor = 0;
  h.taps.clear();
  h.sheets.length = 0;
  return renderToStaticMarkup(
    <FeedCardActions cheer={cheer} cheered cheers={cheers} comments={0} openComments={() => {}} preview={null}
      cheerList={{ kind: "checkin", id: "c1" }} save={{ saved: false, toggle: () => {} }} />,
  );
}

describe("new feed card actions", () => {
  beforeEach(() => { h.states.length = 0; cheer.mockClear(); });

  it("shows no cheer line, only the flame, the count and the bookmark", () => {
    const html = render(2);
    expect(html).not.toMatch(/cheered<|and you|You cheered/);
    expect(html.replace(/<[^>]+>/g, "")).toBe("2");
    expect(html).toContain('aria-label="Save"');
  });

  it("splits the flame and the count into two tap targets at least 44px tall", () => {
    const html = render(3);
    const flame = /<button[^>]*aria-label="Cheer"[^>]*>/.exec(html)?.[0] ?? "";
    const count = /<button[^>]*aria-label="See who cheered, 3"[^>]*>/.exec(html)?.[0] ?? "";
    // 22px line plus 11px above and below.
    for (const tag of [flame, count]) expect(tag).toMatch(/h-\[22px\].*after:-inset-y-\[11px\]/);
    expect(html.indexOf(flame)).toBeLessThan(html.indexOf(count));
  });

  it("opens the Cheers list from the count while the flame still toggles the cheer", () => {
    render(3);
    expect(h.sheets).toEqual([]);
    h.taps.get("Cheer")?.();
    expect(cheer).toHaveBeenCalledTimes(1);
    expect(render(3)).not.toContain("data-cheers-sheet");

    h.taps.get("See who cheered, 3")?.();
    expect(cheer).toHaveBeenCalledTimes(1);
    expect(render(3)).toContain('data-cheers-sheet="open"');
    expect(h.sheets).toEqual([{ open: true, target: { kind: "checkin", id: "c1" } }]);
  });

  it("has nothing to open with zero cheers", () => {
    const html = render(0);
    expect(html).toContain('aria-label="Cheer"');
    expect(html).not.toContain("See who cheered");
    expect([...h.taps.keys()]).not.toContain("See who cheered, 0");
  });
});
