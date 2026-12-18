import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Crop, Image as ImageIcon, Pause, Play, Plus, Scissors, Volume2, VolumeX, X } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { activeIndexAfterMove, activeIndexAfterRemoval, EVERYONE_MAX_VIDEO_S, formatClock, itemsStripLabel, moveItem, trimmedLength, type DraftItem } from "@/lib/post-composer";
import { pickedItems, setDraft, usePostDraft, type PickedItem } from "@/lib/post-draft";
import { PostTopBar, TextAction } from "./PostBits";
import { trimFrames } from "@/lib/post-video-layout";

type Tool = "trim" | "cover" | "crop";
const DARK = "#141218";
const YELLOW = "#FBBF24";
const PURPLE = "#7C3AED";

/** Edit screen: dark preview and trim, white tools and reorder strip. */
export function NewPostEdit() {
  useHideBottomTabs(true);
  const navigate = useNavigate();
  const draft = usePostDraft();
  const picked = pickedItems(draft);
  const [activeId, setActiveId] = useState(picked[0]?.media.id ?? null);
  const active = picked.find((p) => p.media.id === activeId) ?? picked[0] ?? null;
  const activeIndex = Math.max(0, picked.findIndex((p) => p.media.id === active?.media.id));
  const [tool, setTool] = useState<Tool>(active?.media.kind === "video" ? "trim" : "crop");
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => { if (!picked.length) void navigate({ to: "/post/new", replace: true }); }, [picked.length, navigate]);
  useEffect(() => {
    if (active?.media.kind === "photo" && tool !== "crop") setTool("crop");
    if (active?.media.kind === "video" && tool === "crop") setTool("trim");
  }, [active?.media.kind, tool]);

  if (!active) return null;
  const edit = active.edit;
  const update = (patch: Partial<DraftItem>) => setDraft((d) => ({ edits: { ...d.edits, [active.media.id]: { ...edit, ...patch } } }));
  const isVideo = active.media.kind === "video";
  const dur = active.media.duration ?? 0;
  const removeActive = () => {
    const remaining = picked.filter((p) => p.media.id !== active.media.id);
    const nextIndex = activeIndexAfterRemoval(activeIndex, activeIndex, remaining.length);
    setActiveId(remaining[nextIndex]?.media.id ?? null);
    setDraft((d) => ({ selected: d.selected.filter((id) => id !== active.media.id) }));
  };

  return (
    <div className="redesign-step3 fixed inset-0 flex flex-col overflow-y-auto bg-[var(--new-white)] text-[var(--new-ink-deep)]">
      <section className="shrink-0" style={{ background: DARK }}>
        <PostTopBar dark title="Edit" left={<TextAction dark onClick={() => navigate({ to: "/post/new" })}>Back</TextAction>} right={<TextAction dark tone="purple" onClick={() => navigate({ to: "/post/compose" })}>Next</TextAction>} />
        {picked.length > 1 ? (
          <MultiEditCarousel items={picked} activeIndex={activeIndex} onSelect={setActiveId} onRemove={removeActive} videoRef={video} />
        ) : (
          <div className={`relative w-full overflow-hidden ${isVideo ? "h-[min(42vh,360px)] min-h-[220px] bg-[var(--new-library-video)]" : "aspect-[3/4]"}`}>
            {isVideo ? (
              <video
                key={active.media.id}
                ref={video}
                src={active.media.url}
                muted={edit.muted}
                playsInline
                autoPlay
                onTimeUpdate={(e) => { const v = e.currentTarget; const end = edit.trimEnd ?? dur; if (end && v.currentTime >= end) v.currentTime = edit.trimStart; }}
                className="h-full w-full object-contain object-center"
              />
            ) : (
              <img src={active.media.url} alt="" className="h-full w-full object-cover object-center" />
            )}
          </div>
        )}
        {isVideo && (
          <div className="px-4 pb-3 pt-3">
            <TrimBar url={active.media.url} duration={dur} start={edit.trimStart} end={edit.trimEnd ?? dur} onChange={(s, e) => { update({ trimStart: s, trimEnd: e }); if (video.current) video.current.currentTime = s; }} />
            <div className="flex items-center justify-between pt-2 text-[12px]" style={{ color: "#A8A29E" }}>
              <span>Trimmed to {formatClock(trimmedLength(edit))}</span>
              <span>of {formatClock(dur)}</span>
            </div>
            {trimmedLength(edit) > EVERYONE_MAX_VIDEO_S + 0.5 && <p className="pt-1 text-center text-[13px] font-semibold" style={{ color: "#FCA5A5" }}>Trim to 10:00 or less to post. Crew-only posts take up to 3:00.</p>}
          </div>
        )}
      </section>

      <section className="shrink-0 bg-[var(--new-white)] px-4 py-3">
        <div className={`flex items-start ${isVideo ? "justify-between" : "justify-center"}`}>
          {isVideo && <ToolButton label="Trim" active={tool === "trim"} onClick={() => setTool("trim")}><Scissors size={20} /></ToolButton>}
          {isVideo && <ToolButton label="Cover" active={tool === "cover"} onClick={() => setTool("cover")}><ImageIcon size={20} /></ToolButton>}
          {isVideo && <ToolButton label="Sound" active={edit.muted} onClick={() => update({ muted: !edit.muted })}>{edit.muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</ToolButton>}
          {!isVideo && <ToolButton label="3:4" active={tool === "crop"} onClick={() => setTool("crop")}><Crop size={20} /></ToolButton>}
        </div>
        {isVideo && tool === "cover" && (
          <label className="mt-3 block">
            <span className="text-[12px] font-semibold text-[var(--new-muted)]">Pick the frame people see first</span>
            <input type="range" min={0} max={Math.max(0.1, dur)} step={0.1} value={edit.cover} aria-label="Cover frame"
              onChange={(e) => { const t = Number(e.target.value); update({ cover: t }); if (video.current) { video.current.pause(); video.current.currentTime = t; } }}
              className="mt-2 w-full accent-[var(--new-purple)]" />
          </label>
        )}
      </section>

      <ReorderStrip
        items={picked.map((p) => ({ id: p.media.id, url: p.media.url, kind: p.media.kind, duration: p.media.duration }))}
        activeId={active.media.id}
        onSelect={setActiveId}
        onReorder={(from, to) => {
          const reordered = moveItem(picked, from, to);
          setActiveId(reordered[activeIndexAfterMove(activeIndex, from, to)]?.media.id ?? null);
        }}
        onAdd={() => navigate({ to: "/post/new" })}
      />
    </div>
  );
}

function MultiEditCarousel({ items, activeIndex, onSelect, onRemove, videoRef }: {
  items: PickedItem[];
  activeIndex: number;
  onSelect: (id: string) => void;
  onRemove: () => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const slides = useRef<(HTMLDivElement | null)[]>([]);
  const visibleIndex = useRef(activeIndex);
  const scrollFrame = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const active = items[activeIndex] ?? items[0] ?? null;

  useEffect(() => {
    if (visibleIndex.current === activeIndex) return;
    const el = viewport.current;
    const slide = slides.current[activeIndex];
    if (!el || !slide) return;
    const left = slide.offsetLeft - (el.clientWidth - slide.clientWidth) / 2;
    visibleIndex.current = activeIndex;
    el.scrollTo({ left, behavior: "auto" });
  }, [activeIndex]);

  useEffect(() => {
    setPlaying(false);
    const videos = Array.from(viewport.current?.querySelectorAll("video") ?? []);
    videos.forEach((v, i) => {
      if (i !== activeIndex) v.pause();
      else if (v.autoplay) void v.play().catch(() => {});
    });
  }, [active?.media.id, activeIndex]);

  useEffect(() => () => {
    if (scrollFrame.current !== null) cancelAnimationFrame(scrollFrame.current);
  }, []);

  if (!active) return null;
  const nearestSlide = (el: HTMLDivElement) => {
    const center = el.scrollLeft + el.clientWidth / 2;
    let nearest = 0;
    let distance = Number.POSITIVE_INFINITY;
    slides.current.forEach((slide, i) => {
      if (!slide) return;
      const d = Math.abs(slide.offsetLeft + slide.clientWidth / 2 - center);
      if (d < distance) { distance = d; nearest = i; }
    });
    return { nearest, distance };
  };

  return (
    <>
      <div
        ref={viewport}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (scrollFrame.current !== null) return;
          scrollFrame.current = requestAnimationFrame(() => {
            scrollFrame.current = null;
            const { nearest } = nearestSlide(el);
            if (nearest === visibleIndex.current) return;
            visibleIndex.current = nearest;
            const item = items[nearest];
            if (item) onSelect(item.media.id);
          });
        }}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[11.5%] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item, i) => {
          const current = i === activeIndex;
          const isVideo = item.media.kind === "video";
          const dur = item.media.duration ?? 0;
          return (
            <div
              key={item.media.id}
              ref={(el) => { slides.current[i] = el; }}
              className="relative aspect-[3/4] w-[77vw] shrink-0 snap-center overflow-hidden rounded-[18px] bg-[var(--new-library-video)] transition-opacity"
              style={{ opacity: current ? 1 : 0.5 }}
            >
              {current ? (
                <div className="h-full w-full">
                  {isVideo ? (
                    <>
                      <video
                        ref={videoRef}
                        src={item.media.url}
                        muted={item.edit.muted}
                        playsInline
                        autoPlay
                        preload="metadata"
                        onPlay={() => setPlaying(true)}
                        onPause={() => setPlaying(false)}
                        onTimeUpdate={(e) => { const v = e.currentTarget; const end = item.edit.trimEnd ?? dur; if (end && v.currentTime >= end) v.currentTime = item.edit.trimStart; }}
                        className="h-full w-full object-contain object-center"
                      />
                      <button
                        type="button"
                        aria-label={playing ? "Pause video" : "Play video"}
                        onClick={() => { const v = videoRef.current; if (!v) return; if (v.paused) void v.play().catch(() => {}); else v.pause(); }}
                        className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white"
                        style={{ background: "rgba(0,0,0,0.55)" }}
                      >
                        {playing ? <Pause size={25} fill="currentColor" /> : <Play size={25} fill="currentColor" className="ml-0.5" />}
                      </button>
                    </>
                  ) : (
                    <img src={item.media.url} alt="" width={900} height={1200} fetchPriority="high" className="h-full w-full object-cover object-center" />
                  )}
                  <button type="button" aria-label="Remove item" onClick={onRemove} className="absolute left-3 top-3 flex h-[30px] w-[30px] items-center justify-center rounded-full text-white" style={{ background: "rgba(0,0,0,0.55)" }}>
                    <X size={16} strokeWidth={2.5} />
                  </button>
                  <span className="pointer-events-none absolute right-3 top-3 flex h-6 items-center rounded-[12px] px-2 text-[12px] font-bold text-white" style={{ background: "rgba(0,0,0,0.55)" }}>
                    {activeIndex + 1}/{items.length}
                  </span>
                </div>
              ) : (
                <button type="button" aria-label={`Show item ${i + 1}`} onClick={() => onSelect(item.media.id)} className="block h-full w-full">
                  {isVideo ? (
                    <video src={`${item.media.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-contain object-center" />
                  ) : (
                    <img src={item.media.url} alt="" width={900} height={1200} fetchPriority="low" className="h-full w-full object-cover object-center" />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex justify-center gap-1.5 pb-3 pt-3" aria-hidden>
        {items.map((item, i) => <span key={item.media.id} className={`h-1.5 rounded-full ${i === activeIndex ? "w-4" : "w-1.5"}`} style={{ background: i === activeIndex ? "#FFFFFF" : "#57534E" }} />)}
      </div>
    </>
  );
}

function ToolButton({ label, active, onClick, children }: { label: string; active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className="flex w-[64px] flex-col items-center gap-1.5 text-[12px] font-semibold" style={{ color: active ? PURPLE : "#57534E" }}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: active ? "#EDE4FF" : "#F4F2EF", color: active ? PURPLE : DARK }}>{children}</span>
      {label}
    </button>
  );
}

function TrimBar({ url, duration, start, end, onChange }: { url: string; duration: number; start: number; end: number; onChange: (s: number, e: number) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const [frames, setFrames] = useState<string[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    setFrames([]);
    void trimFrames(url, duration, controller.signal).then((result) => {
      if (!controller.signal.aborted) setFrames(result);
    }).catch(() => {});
    return () => controller.abort();
  }, [url, duration]);
  const drag = (which: "s" | "e") => (ev: React.PointerEvent) => {
    ev.preventDefault();
    const el = bar.current;
    if (!el || !duration) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * duration;
      if (which === "s") onChange(Math.min(t, end - 1), end);
      else onChange(start, Math.max(t, start + 1));
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const l = duration ? (start / duration) * 100 : 0;
  const r = duration ? (end / duration) * 100 : 100;
  return (
    <div ref={bar} className="relative h-11 rounded-[8px]" aria-label="Trim">
      <div className="flex h-11 gap-[1px] overflow-hidden rounded-[8px] bg-[#292524]">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className="h-11 min-w-0 flex-1 overflow-hidden">{frames[i] && <img src={frames[i]} alt="" className="h-full w-full object-contain" />}</span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-y-0 rounded-[8px] border-2" style={{ left: `${l}%`, right: `${100 - r}%`, borderColor: YELLOW }} />
      <button type="button" aria-label="Trim start" onPointerDown={drag("s")} className="absolute inset-y-0 w-4 -translate-x-1/2 touch-none rounded-l-[8px] border-0 bg-transparent" style={{ left: `${l}%` }} />
      <button type="button" aria-label="Trim end" onPointerDown={drag("e")} className="absolute inset-y-0 w-4 -translate-x-1/2 touch-none rounded-r-[8px] border-0 bg-transparent" style={{ left: `${r}%` }} />
    </div>
  );
}

/** "3 items · hold and drag to reorder": long-press a thumb, then slide it. */
function ReorderStrip({ items, activeId, onSelect, onReorder, onAdd }: { items: { id: string; url: string; kind: "photo" | "video"; duration: number | null }[]; activeId: string; onSelect: (id: string) => void; onReorder: (from: number, to: number) => void; onAdd: () => void }) {
  const [dragging, setDragging] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const THUMB = 64;
  const start = (id: string) => (ev: React.PointerEvent) => {
    const x0 = ev.clientX;
    let from = items.findIndex((i) => i.id === id);
    let armed = false;
    timer.current = window.setTimeout(() => { armed = true; setDragging(id); }, 300);
    const move = (e: PointerEvent) => {
      if (!armed) return;
      const to = Math.max(0, Math.min(items.length - 1, from + Math.round((e.clientX - x0) / (THUMB + 8))));
      if (to !== from) {
        onReorder(from, to);
        setDraft((d) => ({ selected: moveItem(d.selected, from, to) }));
        from = to;
      }
    };
    const up = () => {
      if (timer.current) window.clearTimeout(timer.current);
      if (!armed) onSelect(id);
      setDragging(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  return (
    <section className="shrink-0 bg-[var(--new-white)] px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2">
      <p className="pb-2 text-[12px]" style={{ color: "#57534E" }}>{itemsStripLabel(items.length)}</p>
      <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]">
        {items.map((it, i) => (
          <button key={it.id} type="button" onPointerDown={start(it.id)} aria-label={`Item ${i + 1}`} className="relative shrink-0 touch-none overflow-hidden rounded-[12px]"
            style={{ width: THUMB, height: THUMB, outline: it.id === activeId ? `2px solid ${PURPLE}` : "none", outlineOffset: 0, transform: dragging === it.id ? "scale(1.08)" : undefined, opacity: dragging && dragging !== it.id ? 0.7 : 1 }}>
            {it.kind === "video" ? <video src={`${it.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full bg-[var(--new-library-video)] object-contain" /> : <img src={it.url} alt="" className="h-full w-full object-cover" />}
            <span className="absolute left-1 top-1 flex h-[18px] w-[18px] items-center justify-center rounded-full text-[11px] font-extrabold text-white" style={{ background: PURPLE }}>{i + 1}</span>
            {it.kind === "video" && it.duration !== null && <span className="absolute bottom-1 right-1 rounded-[4px] px-1 py-0.5 text-[10px] font-semibold leading-none text-white" style={{ background: "rgba(0,0,0,0.65)" }}>{formatClock(it.duration)}</span>}
          </button>
        ))}
        {items.length < 10 && (
          <button type="button" aria-label="Add more" onClick={onAdd} className="flex shrink-0 items-center justify-center rounded-[12px]" style={{ width: THUMB, height: THUMB, border: "1.5px dashed #D6D0C9", color: "#8A847E" }}>
            <Plus size={22} />
          </button>
        )}
      </div>
    </section>
  );
}
