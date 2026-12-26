import { useEffect, useRef, useState, type ReactNode } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SocialPostItem } from "@/lib/social-post-types";
import { carouselLoadUpTo, useNearScreen, VIDEO_MARGIN } from "@/lib/near-screen";
import { useVisiblePhotoReport } from "@/lib/home-showing";

export const INK = "#1C1917";
export const MUTED = "#57534E";
export const PURPLE = "#7C3AED";
export const LINE = "#EFEAE4";

/** Full-screen header: left action, centered title, right action. */
export function PostTopBar({ title, left, right, dark = false, compose = false }: { title: string; left: ReactNode; right?: ReactNode; dark?: boolean; compose?: boolean }) {
  if (compose) return (
    <header className="pt-new-top sticky top-0 z-10 grid grid-cols-[70px_1fr_70px] items-center border-b border-[var(--new-profile-track)] bg-[var(--new-white)] px-4 pb-3">
      {left}
      <h1 className="m-0 text-center text-[17px] font-bold text-[var(--new-ink-deep)]">{title}</h1>
      {right}
    </header>
  );
  return (
    <header className="pt-new-top sticky top-0 z-10" style={{ background: dark ? "#0C0A09" : "var(--new-white)" }}>
      <div className="grid h-12 grid-cols-[88px_1fr_88px] items-center px-2">
        <div className="flex justify-start">{left}</div>
        <h1 className="text-center text-[17px] font-extrabold" style={{ color: dark ? "#FFFFFF" : INK }}>{title}</h1>
        <div className="flex justify-end">{right}</div>
      </div>
    </header>
  );
}

export function TextAction({ children, onClick, disabled, tone = "ink", dark = false, className }: { children: ReactNode; onClick: () => void; disabled?: boolean; tone?: "ink" | "purple" | "muted"; dark?: boolean; className?: string }) {
  const color = disabled ? (dark ? "#57534E" : "#A8A29E") : tone === "purple" ? (dark ? "#C4B5FD" : PURPLE) : tone === "muted" ? MUTED : dark ? "#FFFFFF" : INK;
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cn("flex h-11 min-w-11 items-center justify-center px-2 text-[16px] font-bold", className)} style={{ color }}>
      {children}
    </button>
  );
}

/** "Who sees it" chip. */
export function AudienceChip({ label, on, onClick, disabled }: { label: string; on: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      disabled={disabled}
      className="flex h-9 max-w-full items-center rounded-full px-3.5 text-[14px] font-semibold"
      style={on ? { background: "var(--new-soft)", border: `1px solid ${PURPLE}`, color: "var(--new-purple-text)" } : { background: "#FFFFFF", border: "1px solid #E7E3DE", color: INK }}
    >
      <span className="truncate">{label}</span>
    </button>
  );
}

/**
 * Muted loop inside the trim window, with a progress bar and the sound button.
 * The video's address is only given once it is near the screen (`load` false
 * holds even the poster back, for a carousel slide not reached yet).
 */
export function PostVideo({ src, poster, trimStart, trimEnd, muted: mutedByPoster, className = "h-full w-full", onDimensions, load = true, onPosterIn }: {
  src: string; poster?: string | null; trimStart?: number | null; trimEnd?: number | null; muted?: boolean; className?: string; onDimensions?: (width: number, height: number) => void; load?: boolean; onPosterIn?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const visible = useRef(false);
  const posterNear = useNearScreen(box);
  const videoNear = useNearScreen(box, VIDEO_MARGIN);
  const near = load && videoNear.near;
  const showPoster = load && posterNear.near && !!poster;
  const posterIn = useVisiblePhotoReport(showPoster && posterNear.onScreen);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const start = trimStart ?? 0;
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(([e]) => {
      visible.current = !!e?.isIntersecting;
      if (e?.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={box} className={`relative overflow-hidden bg-[var(--new-post-letterbox)] ${className}`}>
      {showPoster && <img src={poster ?? undefined} alt="" aria-hidden decoding="async" fetchPriority={posterNear.onScreen ? "high" : "auto"} className="pointer-events-none absolute inset-0 h-full w-full object-contain" onLoad={(e) => { posterIn(); onPosterIn?.(); onDimensions?.(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight); }} onError={() => { posterIn(); onPosterIn?.(); }} />}
      <video
        ref={ref}
        src={near ? src : undefined}
        poster={showPoster ? poster ?? undefined : undefined}
        muted={muted || mutedByPoster}
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          onDimensions?.(e.currentTarget.videoWidth, e.currentTarget.videoHeight);
          if (start > 0) e.currentTarget.currentTime = start;
          // The address can arrive after the video is already on the screen.
          if (visible.current) void e.currentTarget.play().catch(() => {});
        }}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          const end = trimEnd ?? v.duration;
          if (end && v.currentTime >= end) { v.currentTime = start; void v.play().catch(() => {}); }
          const len = (end || 0) - start;
          setProgress(len > 0 ? Math.min(1, Math.max(0, (v.currentTime - start) / len)) : 0);
        }}
        onEnded={(e) => { e.currentTarget.currentTime = start; void e.currentTarget.play().catch(() => {}); }}
        className="relative h-full w-full object-contain object-center"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" style={{ background: "rgba(255,255,255,0.3)" }}>
        <div className="h-full" style={{ width: `${progress * 100}%`, background: "#FFFFFF" }} />
      </div>
      {!mutedByPoster && (
        <button
          type="button"
          aria-label={muted ? "Turn sound on" : "Turn sound off"}
          onClick={(e) => { e.stopPropagation(); setMuted((m) => !m); }}
          className="absolute bottom-2 right-2 flex h-11 w-11 items-center justify-center"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full text-white" style={{ background: "rgba(0,0,0,0.55)" }}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </span>
        </button>
      )}
    </div>
  );
}

/** A carousel photo: on the screen first, otherwise when its card comes near. */
function CarouselPhoto({ src, near, onScreen, onIn }: { src: string; near: boolean; onScreen: boolean; onIn?: () => void }) {
  const arrived = useVisiblePhotoReport(near && onScreen);
  if (!near) return <div className="h-full w-full bg-[#EDE9E4]" />;
  return <img src={src} alt="" decoding="async" fetchPriority={onScreen ? "high" : "auto"} onLoad={() => { arrived(); onIn?.(); }} onError={() => { arrived(); onIn?.(); }} className="h-full w-full bg-[#EDE9E4] object-cover object-center" />;
}

/**
 * Swipeable media with a "1/3" counter; the card action row renders its dots.
 * Loads its first photo when the card comes near the screen, then the next
 * one, and keeps one ahead of the photo being looked at.
 */
export function PostCarousel({ items, aspectRatio = "3 / 4", onIndexChange }: { items: SocialPostItem[]; aspectRatio?: "4 / 5" | "3 / 4"; onIndexChange?: (index: number) => void }) {
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const lazy = useNearScreen(box);
  const [firstIn, setFirstIn] = useState(false);
  if (!items.length) return null;
  const upTo = carouselLoadUpTo(index, firstIn);
  return (
    <div ref={box} className="relative w-full">
      <div
        ref={ref}
        onScroll={(e) => {
          const el = e.currentTarget;
          const next = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
          if (next === indexRef.current) return;
          indexRef.current = next;
          setIndex(next);
          onIndexChange?.(next);
        }}
        className="flex w-full snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ aspectRatio }}
      >
        {items.map((m, i) => {
          const load = lazy.near && i <= upTo;
          const first = i === 0 ? () => setFirstIn(true) : undefined;
          return (
            <div key={m.id} className="h-full w-full shrink-0 snap-center">
              {!m.url ? <div className="h-full w-full bg-neutral-200" /> : m.kind === "video" ? (
                <PostVideo src={m.url} poster={m.posterUrl} trimStart={m.trimStart} trimEnd={m.trimEnd} muted={m.muted} load={load} {...(first ? { onPosterIn: first } : {})} />
              ) : (
                <CarouselPhoto src={m.url} near={load} onScreen={lazy.onScreen && i === 0} {...(first ? { onIn: first } : {})} />
              )}
            </div>
          );
        })}
      </div>
      {items.length > 1 && (
        <span className="pointer-events-none absolute right-3 top-3 flex h-6 items-center rounded-[12px] px-2 text-[12px] font-bold text-white" style={{ background: "rgba(0,0,0,0.55)" }}>
          {index + 1}/{items.length}
        </span>
      )}
    </div>
  );
}

export { PostWorkoutCard } from "./PostSections";
