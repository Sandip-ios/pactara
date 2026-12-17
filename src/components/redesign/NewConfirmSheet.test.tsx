import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./use-sheet-keyboard", () => ({ useSheetKeyboard: () => ({ ref: undefined, layout: { keyboardOpen: false, bottom: 0, visibleHeight: 844 } }) }));
vi.mock("vaul", () => ({ Drawer: { Content: (props: ComponentProps<"div">) => <div {...props} /> } }));
vi.mock("@/components/ui/drawer", () => {
  const Container = ({ children }: ComponentProps<"div">) => <div>{children}</div>;
  return { Drawer: Container, DrawerPortal: Container, DrawerOverlay: () => null, DrawerTitle: Container, DrawerDescription: Container };
});

import { NewConfirmSheet } from "./NewConfirmSheet";

function render(props: Partial<ComponentProps<typeof NewConfirmSheet>> = {}) {
  return renderToStaticMarkup(<NewConfirmSheet open onOpenChange={() => {}} title="Discard this clip?" subtitle="You'll need to record again." action="Discard" cancelLabel="Keep editing" onConfirm={() => {}} {...props} />);
}
const tag = (html: string, which: "cancel" | "action") => html.match(new RegExp(`<button[^>]*data-confirm-sheet="${which}"[^>]*>`))?.[0] ?? "";

describe("NewConfirmSheet", () => {
  it("puts the safe pill first and the destructive action under it", () => {
    const html = render();
    const title = html.indexOf("Discard this clip?");
    const cancel = html.indexOf("Keep editing");
    const action = html.indexOf(">Discard<");
    expect(title).toBeGreaterThan(-1);
    expect(cancel).toBeGreaterThan(title);
    expect(action).toBeGreaterThan(cancel);
  });
  it("styles the safe action as the soft pill and the destructive one as centered red text, with no divider", () => {
    const html = render();
    expect(tag(html, "cancel")).toContain("h-[52px]");
    expect(tag(html, "cancel")).toContain("bg-[var(--new-soft)]");
    const action = tag(html, "action");
    expect(action).toContain("text-[var(--new-destructive)]");
    expect(action).toContain("min-h-[44px]");
    expect(action).toContain("text-[16px]");
    expect(action).toContain("font-bold");
    expect(action).toContain("mt-2");
    expect(action).not.toContain("justify-start");
    expect(html).not.toContain("border-b");
  });
  it("disables only the destructive action while busy and shows the error above the buttons", () => {
    const html = render({ busy: true, error: "Couldn't do that. Try again." });
    expect(tag(html, "action")).toContain("disabled");
    expect(tag(html, "action")).toContain('aria-busy="true"');
    expect(tag(html, "cancel")).not.toContain("disabled=");
    expect(html).toContain("animate-spin");
    expect(html.indexOf('role="alert"')).toBeLessThan(html.indexOf("Keep editing"));
  });
});
