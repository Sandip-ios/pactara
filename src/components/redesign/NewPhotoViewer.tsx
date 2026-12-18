import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { useHideBottomTabs } from '@/hooks/use-hide-bottom-tabs';
import { PHOTO_VIEWER_MS, dragOffset, dragOpacity, dragOutcome, openFrom } from '@/lib/photo-viewer';

/**
 * Expanded profile photo (new version): blurred dim overlay with the photo as a large circle.
 * Tap anywhere, swipe down or Escape closes. `role="dialog"` on the body also tells the
 * hide-on-scroll bar logic (`anyOverlayOnScreen`) that an overlay is up.
 */
export function NewPhotoViewer({ thumbUrl, largeUrl, label, origin, onClose }: {
  thumbUrl: string; largeUrl: string | null; label: string; origin: DOMRect | null; onClose: () => void;
}) {
  useHideBottomTabs();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [from] = useState(() => openFrom(origin, { width: window.innerWidth, height: window.innerHeight }));
  const [src, setSrc] = useState(thumbUrl);
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const closing = useRef(false);
  // A pointer release already decided; the click that follows it must not close again.
  const handled = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    setDrag(null);
    setOpen(false);
    timer.current = setTimeout(onClose, PHOTO_VIEWER_MS);
  };
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
    const frame = requestAnimationFrame(() => setOpen(true));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); }
      // The dialog holds nothing else to move to.
      else if (e.key === 'Tab') e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('keydown', onKey);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // The thumbnail shows at once; the larger photo replaces it when it has loaded.
  useEffect(() => {
    if (!largeUrl || largeUrl === thumbUrl) return;
    let live = true;
    const img = new Image();
    img.onload = () => { if (live) setSrc(largeUrl); };
    img.src = largeUrl;
    return () => { live = false; };
  }, [largeUrl, thumbUrl]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (closing.current) return;
    handled.current = false;
    start.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    setDrag(dragOffset(e.clientY - s.y));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    handled.current = true;
    if (dragOutcome(e.clientX - s.x, e.clientY - s.y) === 'close') close();
    else setDrag(null);
  };
  const onCancel = () => { start.current = null; setDrag(null); };

  const vars = {
    '--pv-x': `${from.x}px`, '--pv-y': `${from.y}px`, '--pv-s': String(from.scale), '--pv-drag': `${drag ?? 0}px`,
    ...(drag ? { opacity: dragOpacity(drag) } : {}),
  } as CSSProperties;

  return createPortal(
    <div ref={root} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}
      className={`new-photo-viewer${open ? ' is-open' : ''}${drag ? ' is-dragging' : ''}`} style={vars}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
      // Assistive tech activates without pointer events.
      onClick={() => { if (handled.current) handled.current = false; else close(); }}>
      <img className="new-photo-viewer-img" src={src} alt="" draggable={false} />
    </div>,
    document.body,
  );
}
