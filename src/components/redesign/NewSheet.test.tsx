import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { sheetKeyboardLayout } from "./use-sheet-keyboard";

const state = vi.hoisted(() => ({ layout: { keyboardOpen: false, bottom: 0, visibleHeight: 844 } }));
vi.mock("./use-sheet-keyboard", async (original) => ({
  ...await original<typeof import("./use-sheet-keyboard")>(),
  useSheetKeyboard: () => ({ ref: undefined, layout: state.layout }),
}));
vi.mock("vaul", () => ({ Drawer: { Content: (props: ComponentProps<"div">) => <div {...props} /> } }));
vi.mock("@/components/ui/drawer", () => {
  const Container = ({ children }: ComponentProps<"div">) => <div>{children}</div>;
  return { Drawer: Container, DrawerPortal: Container, DrawerOverlay: () => null, DrawerTitle: Container, DrawerDescription: Container };
});

import { NewSheet } from "./NewSheet";

function render(open = true, scrollBody = false) {
  return renderToStaticMarkup(<NewSheet open={open} onOpenChange={() => {}} title="Your word" scrollBody={scrollBody}><input aria-label="Your word" /><button>Done</button></NewSheet>);
}

describe("NewSheet keyboard background", () => {
  it.each([0, 180])("fills from the unchanged sheet bottom through the layout viewport (pan %s)", (offsetTop) => {
    state.layout = sheetKeyboardLayout(844, { height: 508, offsetTop });
    const html = render();
    const fill = html.match(/<div[^>]*data-new-sheet-keyboard-fill[^>]*>/)?.[0];
    expect(fill).toContain(`height:${state.layout.bottom}px`);
    expect(fill).toContain("bottom-0");
    expect(fill).toContain("bg-[var(--new-white)]");
    expect(fill).toContain("pointer-events-none");
    expect(fill).toContain('aria-hidden="true"');
    expect(html).toContain(`bottom:${state.layout.bottom}px`);
    // The fill is a portal sibling before the surface, not part of its scroll/content layout.
    expect(html.indexOf("data-new-sheet-keyboard-fill")).toBeLessThan(html.indexOf("max-height:"));
  });
  it("adds no fill when the keyboard or sheet is closed", () => {
    state.layout = sheetKeyboardLayout(844, { height: 844, offsetTop: 0 });
    expect(render()).not.toContain("data-new-sheet-keyboard-fill");
    state.layout = sheetKeyboardLayout(844, { height: 508, offsetTop: 0 });
    expect(render(false)).not.toContain("data-new-sheet-keyboard-fill");
  });
});