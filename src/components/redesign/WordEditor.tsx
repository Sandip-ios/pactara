import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { DAY_FONT, WORD_CHIPS, WORD_MAX, loadDayFont } from "@/lib/day-filter";
import {
  EDITOR_FONT_MAX, closeWordEditor, editorFrame, pickDraftColor, pickDraftWord, startDraft, typeDraft, wordFontSize,
  type WordEditorResult,
} from "@/lib/word-editor";

const SIDE = 20;
let measureCtx: CanvasRenderingContext2D | null | undefined;
/** Width of the word at full size; a rough per-letter guess where a canvas is not available. */
function measureWord(text: string) {
  if (measureCtx === undefined) measureCtx = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * EDITOR_FONT_MAX * 0.42;
  measureCtx.font = `${EDITOR_FONT_MAX}px ${DAY_FONT}, sans-serif`;
  return measureCtx.measureText(text).width;
}

/**
 * Opens the editor and puts the caret in the word inside the same tap, which is what brings
 * the iPhone keyboard up. `before` runs in the same render (closing the sheet that was open).
 */
export function useWordEditor() {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const show = useCallback((before?: () => void) => {
    flushSync(() => { before?.(); setOpen(true); });
    inputRef.current?.focus({ preventScroll: true });
  }, []);
  const hide = useCallback(() => setOpen(false), []);
  return { open, inputRef, show, hide };
}

type Props = {
  open: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  word: string;
  /** The color the word shows right now. */
  color: string;
  /** Used when Done is tapped with nothing typed and there was no word before. */
  fallbackWord: string;
  colors: readonly { color: string; label: string }[];
  onClose: (result: WordEditorResult) => void;
};

/** Full-screen word editor over the check-in clip. It sizes itself to the area above the keyboard and never relies on the page scrolling. */
export function WordEditor(p: Props) {
  if (!p.open || typeof document === "undefined") return null;
  return createPortal(<Editor {...p} />, document.body);
}

function Editor(p: Props) {
  const [start] = useState(() => ({ word: p.word, color: p.color }));
  const [draft, setDraft] = useState(() => startDraft(p.word, p.color));
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(() => ({ framed: !!window.visualViewport, keyboardOpen: false, width: window.innerWidth }));
  const [fontReady, setFontReady] = useState(false);

  // Sit exactly on the visible area: iOS moves and shrinks it for the keyboard.
  useLayoutEffect(() => {
    const el = root.current;
    const vv = window.visualViewport;
    if (!el) return;
    const update = () => {
      const frame = editorFrame(window.innerHeight, vv ? { height: vv.height, offsetTop: vv.offsetTop } : null);
      if (frame) { el.style.top = `${frame.top}px`; el.style.height = `${frame.height}px`; }
      const next = { framed: !!frame, keyboardOpen: frame?.keyboardOpen ?? false, width: el.clientWidth };
      setView((prev) => (prev.framed === next.framed && prev.keyboardOpen === next.keyboardOpen && prev.width === next.width ? prev : next));
    };
    update();
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  // Nothing behind the editor may scroll while it is open.
  useEffect(() => {
    const html = document.documentElement, body = document.body;
    const before = [html.style.overflow, body.style.overflow] as const;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => { html.style.overflow = before[0]; body.style.overflow = before[1]; };
  }, []);

  useEffect(() => {
    let live = true;
    void loadDayFont().then(() => { if (live) setFontReady(true); });
    // Opened outside a tap (or the tap's focus was taken back): try once more.
    const input = p.inputRef.current;
    if (input && document.activeElement !== input) input.focus({ preventScroll: true });
    return () => { live = false; };
  }, [p.inputRef]);

  const size = wordFontSize(draft.word, view.width - SIDE * 2, measureWord);
  // One line tall by default, two when the word wraps.
  useLayoutEffect(() => {
    const input = p.inputRef.current;
    if (!input) return;
    input.style.height = "0px";
    input.style.height = `${input.scrollHeight}px`;
  }, [draft.word, size, view.width, fontReady, p.inputRef]);

  const close = (how: "done" | "cancel") => {
    p.inputRef.current?.blur();
    p.onClose(closeWordEditor(how, start, draft, p.fallbackWord));
  };
  const keepCaret = () => p.inputRef.current?.focus({ preventScroll: true });

  const colorRow = <div role="radiogroup" aria-label="Color" data-testid="word-editor-colors"
    className={`shrink-0 overflow-x-auto px-4 touch-pan-x [scrollbar-width:none] ${view.framed ? `mt-auto pt-3 ${view.keyboardOpen ? "pb-3" : "pb-[max(12px,env(safe-area-inset-bottom))]"}` : "mt-5 py-1"}`}>
    <div className="mx-auto flex w-max gap-3 p-[5px]">
      {p.colors.map(({ color: c, label }, i) => { const on = draft.color.toUpperCase() === c.toUpperCase(); return <button key={`${c}-${i}`} type="button" role="radio" aria-checked={on} aria-label={label}
        onClick={() => { setDraft((d) => pickDraftColor(d, c)); keepCaret(); }}
        className={`h-8 w-8 shrink-0 rounded-full border border-[rgba(255,255,255,.35)] ${on ? "outline-2 outline-offset-2 outline-[#FFFFFF]" : ""}`} style={{ background: c }} />; })}
    </div>
  </div>;

  return <div ref={root} role="dialog" aria-modal="true" aria-label="Edit your word" data-testid="word-editor"
    // Taps on the scrim or a button must not take the caret away or dismiss anything.
    onMouseDown={(e) => { if (e.target !== p.inputRef.current) e.preventDefault(); }}
    className="redesign-step3 pointer-events-auto fixed inset-x-0 top-0 z-[100] flex h-full touch-none flex-col overflow-hidden overscroll-contain bg-[rgba(0,0,0,.55)] text-[#FFFFFF]">
    <div className="flex shrink-0 items-center justify-between px-4 pt-new-top">
      <button type="button" onClick={() => close("cancel")} className="-ml-1 h-11 px-1 text-[16px] font-semibold text-[rgba(255,255,255,.85)]">Cancel</button>
      <button type="button" onClick={() => close("done")} className="h-9 rounded-full bg-[#7C3AED] px-[18px] text-[16px] font-bold text-[#FFFFFF]">Done</button>
    </div>

    <div className="mt-4 shrink-0" style={{ paddingInline: SIDE }}>
      <textarea ref={p.inputRef} rows={1} value={draft.word} maxLength={WORD_MAX} aria-label="Your word" placeholder="YOUR WORD"
        autoCapitalize="characters" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="done"
        onChange={(e) => setDraft((d) => typeDraft(d, e.target.value))}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); close("done"); } else if (e.key === "Escape") { e.preventDefault(); close("cancel"); } }}
        className="block w-full touch-auto resize-none overflow-hidden border-0 bg-transparent p-0 text-center uppercase caret-[#FFFFFF] outline-hidden placeholder:text-[rgba(255,255,255,.35)]"
        style={{ fontFamily: `${DAY_FONT}, sans-serif`, fontSize: size, lineHeight: 1.05, color: draft.color }} />
    </div>

    <div data-testid="word-editor-picks" className="mt-4 flex shrink-0 gap-2 overflow-x-auto px-4 touch-pan-x [scrollbar-width:none]">
      {WORD_CHIPS.map((c) => <button key={c.key} type="button" aria-pressed={draft.word === c.word}
        onClick={() => { setDraft((d) => pickDraftWord(d, c.word)); keepCaret(); }}
        className="h-9 shrink-0 rounded-full bg-[rgba(255,255,255,.16)] px-3.5 text-[14px] font-semibold text-[#FFFFFF]">{c.label}</button>)}
    </div>

    {colorRow}
  </div>;
}
