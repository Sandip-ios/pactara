import { describe, expect, it } from "vitest";
import { sheetKeyboardLayout, sheetScrollForField } from "./use-sheet-keyboard";

describe("NewSheet keyboard position", () => {
  it("sits on a 336px keyboard on an 844px screen", () => {
    expect(sheetKeyboardLayout(844, { height: 508, offsetTop: 0 })).toEqual({ keyboardOpen: true, bottom: 336, visibleHeight: 508 });
  });
  it("does not lift the sheet twice when iOS has already panned the page up", () => {
    // Vaul used 844 - 508 = 336 here on top of the 180px pan, which put the sheet off the top.
    const layout = sheetKeyboardLayout(844, { height: 508, offsetTop: 180 });
    expect(layout.bottom).toBe(156);
    // Sheet bottom edge in layout coordinates equals the visible viewport's bottom edge.
    expect(844 - layout.bottom).toBe(180 + 508);
    expect(layout.visibleHeight).toBe(508);
  });
  it("still counts as open when the pan leaves only a small gap to cover", () => {
    expect(sheetKeyboardLayout(667, { height: 407, offsetTop: 180 })).toEqual({ keyboardOpen: true, bottom: 80, visibleHeight: 407 });
    expect(sheetKeyboardLayout(667, { height: 407, offsetTop: 300 }).bottom).toBe(0);
  });
  it("stays at the bottom with no keyboard, a small bar change, or no visualViewport", () => {
    const rest = { keyboardOpen: false, bottom: 0, visibleHeight: 844 };
    expect(sheetKeyboardLayout(844, { height: 844, offsetTop: 0 })).toEqual(rest);
    expect(sheetKeyboardLayout(844, { height: 790, offsetTop: 0 })).toEqual(rest);
    expect(sheetKeyboardLayout(844)).toEqual(rest);
  });
  it("adds nothing when the webview itself was resized for the keyboard", () => {
    expect(sheetKeyboardLayout(508, { height: 508, offsetTop: 0 })).toEqual({ keyboardOpen: false, bottom: 0, visibleHeight: 508 });
  });
});

describe("NewSheet scroll for the focused field", () => {
  it("does not scroll when the whole sheet fits", () => {
    expect(sheetScrollForField({ scrollTop: 0, clientHeight: 440, scrollHeight: 440, fieldTop: 220, fieldBottom: 268 })).toBe(0);
  });
  it("Your word: shows the field, colors and Done when they fit under the field", () => {
    // 500px of content in 440px: field at 250, 250px from field top to the end.
    expect(sheetScrollForField({ scrollTop: 0, clientHeight: 440, scrollHeight: 500, fieldTop: 250, fieldBottom: 298 })).toBe(60);
  });
  it("leaves a top search field alone above a long list", () => {
    expect(sheetScrollForField({ scrollTop: 0, clientHeight: 440, scrollHeight: 1400, fieldTop: 60, fieldBottom: 104 })).toBe(0);
  });
  it("brings a field below or above the visible part just into view", () => {
    expect(sheetScrollForField({ scrollTop: 0, clientHeight: 300, scrollHeight: 1400, fieldTop: 500, fieldBottom: 548 })).toBe(256);
    expect(sheetScrollForField({ scrollTop: 600, clientHeight: 300, scrollHeight: 1400, fieldTop: 500, fieldBottom: 548 })).toBe(492);
  });
});
