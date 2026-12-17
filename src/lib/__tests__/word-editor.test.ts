import { describe, expect, it } from "vitest";
import { WORD_CHIPS, WORD_MAX, wordColors } from "@/lib/day-filter";
import { EDITOR_FONT_MAX, EDITOR_FONT_MIN, closeWordEditor, editorFrame, pickDraftColor, pickDraftWord, startDraft, typeDraft, wordFontSize } from "@/lib/word-editor";

const start = { word: "BACK DAY", color: "#EADABD" };
const colors = wordColors(["#123456", "#654321"]);

describe("full-screen word editor", () => {
  it("Cancel restores the previous word and color after typing, a pick and a color", () => {
    let draft = startDraft(start.word, start.color);
    draft = typeDraft(draft, "beach");
    draft = pickDraftWord(draft, "LEGS DAY");
    draft = pickDraftColor(draft, "#A3241C");
    expect(closeWordEditor("cancel", start, draft, "GYM DAY")).toEqual({ word: "BACK DAY", color: "#EADABD", colorPicked: false });
  });

  it("Done applies the typed word, uppercase and within the limit", () => {
    const draft = typeDraft(startDraft(start.word, start.color), "  summer   shred ");
    expect(draft.word).toBe("SUMMER SHRED ");
    expect(closeWordEditor("done", start, draft, "GYM DAY")).toEqual({ word: "SUMMER SHRED", color: "#EADABD", colorPicked: false });
    expect(typeDraft(draft, "a".repeat(40)).word).toHaveLength(WORD_MAX);
  });

  it("Done with an empty word keeps the previous word, or the default when there was none", () => {
    const draft = typeDraft(startDraft(start.word, start.color), "   ");
    expect(closeWordEditor("done", start, draft, "GYM DAY").word).toBe("BACK DAY");
    expect(closeWordEditor("done", { word: "", color: start.color }, draft, "GYM DAY").word).toBe("GYM DAY");
  });

  it("every word pick sets the word", () => {
    expect(WORD_CHIPS.map((c) => c.label)).toEqual(["Push", "Pull", "Legs", "Full body", "Chest", "Back", "Shoulders", "Arms", "Biceps", "Triceps", "Glutes", "Core"]);
    for (const chip of WORD_CHIPS) {
      const draft = pickDraftWord(typeDraft(startDraft(start.word, start.color), "typed"), chip.word);
      expect(closeWordEditor("done", start, draft, "GYM DAY").word).toBe(chip.word);
    }
  });

  it("a tapped color is applied and marked as chosen, for every color in the sheet's list", () => {
    for (const { color } of colors) {
      const result = closeWordEditor("done", start, pickDraftColor(startDraft(start.word, start.color), color), "GYM DAY");
      expect(result).toEqual({ word: "BACK DAY", color, colorPicked: true });
    }
  });

  it("leaves the color unchosen when no circle was tapped", () => {
    const draft = pickDraftWord(startDraft(start.word, start.color), "CORE DAY");
    expect(closeWordEditor("done", start, draft, "GYM DAY")).toEqual({ word: "CORE DAY", color: "#EADABD", colorPicked: false });
  });
});

describe("word size", () => {
  // 40px per letter at full size.
  const measure = (text: string) => text.length * 40;
  it("stays full size when the word fits on one line", () => {
    expect(wordFontSize("LEGS DAY", 350, measure)).toBe(EDITOR_FONT_MAX);
    expect(wordFontSize("", 350, measure)).toBe(EDITOR_FONT_MAX);
  });
  it("stays full size when it fits on two lines", () => {
    expect(wordFontSize("SHOULDERS DAY", 400, measure)).toBe(EDITOR_FONT_MAX);
  });
  it("shrinks to the widest of the two best lines", () => {
    // "FULL" over "BODY DAY" (320 wide) beats "FULL BODY" over "DAY" (360 wide).
    expect(wordFontSize("FULL BODY DAY", 300, measure)).toBe(Math.floor((96 * 300 * 0.94) / 320));
  });
  it("shrinks a long single word and never goes under the minimum", () => {
    const size = wordFontSize("A".repeat(18), 350, measure);
    expect(size).toBe(Math.floor((96 * 350 * 0.94) / 720));
    expect(wordFontSize("A".repeat(18), 100, measure)).toBe(EDITOR_FONT_MIN);
  });
});

describe("editor frame", () => {
  it("covers the visible area above the keyboard", () => {
    expect(editorFrame(844, { height: 508, offsetTop: 0 })).toEqual({ top: 0, height: 508, keyboardOpen: true });
  });
  it("follows the visible area when iOS has panned the page", () => {
    expect(editorFrame(844, { height: 508, offsetTop: 180 })).toEqual({ top: 180, height: 508, keyboardOpen: true });
  });
  it("fills the screen with the keyboard closed", () => {
    expect(editorFrame(844, { height: 844, offsetTop: 0 })).toEqual({ top: 0, height: 844, keyboardOpen: false });
  });
  it("has no frame without visualViewport", () => {
    expect(editorFrame(844)).toBeNull();
    expect(editorFrame(844, null)).toBeNull();
  });
});
