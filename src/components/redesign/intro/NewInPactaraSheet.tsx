import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { NewSheet } from "@/components/redesign/NewSheet";
import { ImportSheet } from "@/components/redesign/import/ImportSheet";
import { NEW_IN_PACTARA_INTRO, introVideoAllowed, newInPactaraButtonBlocked, newInPactaraPress, type NewInPactaraButton } from "@/lib/feature-intro";
import { useMarkFeatureIntroSeen } from "./FeatureIntro";

const PAGES = [
  {
    title: "Find your next meal or workout",
    text: "Browse meals, exercises and plans in one place. Tap one you like to see more like it.",
    video: "/intro/discover-intro.mp4",
    poster: "/intro/discover-intro-poster.webp",
    main: "Next",
    second: "Skip",
    secondColor: "#78716C",
  },
  {
    title: "Turn any reel into a workout or meal",
    text: "Paste an Instagram link and we'll find the exercises or ingredients in it for you to save.",
    video: "/intro/reel-import-intro.mp4",
    poster: "/intro/reel-import-intro-poster.webp",
    main: "Import a reel",
    second: "Open Discover",
    secondColor: "#6D28D9",
  },
] as const;

type PageIndex = 0 | 1;
type Connection = { saveData?: boolean; effectiveType?: string };

const SLIDE = "transition-transform duration-300 ease-in-out motion-reduce:transition-none";

/**
 * The still is always there; the video sits on top, invisible until it really plays. So a slow
 * connection, a failed or missing file or iPhone Low Power Mode shows the still (or the phone's
 * dark background), never a play button, a broken image or a black box.
 */
function PhoneScreen({ video, poster, load, active, restart }: { video: string; poster: string; load: boolean; active: boolean; restart: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [posterOk, setPosterOk] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!load || !el) return;
    if (!active) {
      el.pause();
      return;
    }
    if (restart) {
      try {
        el.currentTime = 0;
      } catch {
        /* not loaded yet: it starts at the beginning anyway */
      }
    }
    // Autoplay can be refused (Low Power Mode): the still stays.
    void el.play().catch(() => undefined);
  }, [load, active, restart]);
  return (
    <div className="relative h-full overflow-hidden rounded-[21px] bg-[#141218]" style={{ aspectRatio: "590 / 1110" }}>
      {posterOk && <img src={poster} alt="" draggable={false} decoding="async" onError={() => setPosterOk(false)} className="absolute inset-0 h-full w-full object-cover" />}
      {load && (
        <video
          ref={ref}
          src={video}
          muted
          playsInline
          loop
          autoPlay={active}
          controls={false}
          disablePictureInPicture
          preload="auto"
          aria-hidden
          tabIndex={-1}
          onPlaying={() => setPlaying(true)}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-300"
          style={{ opacity: playing ? 1 : 0 }}
        />
      )}
    </div>
  );
}

/** One purple hero behind both pages; only the phones slide. Mounted only while the sheet is open, so no video loads otherwise. */
function Hero({ page, reachedSecond, onClose }: { page: PageIndex; reachedSecond: boolean; onClose: () => void }) {
  const [videoAllowed, setVideoAllowed] = useState(false);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    setVideoAllowed(introVideoAllowed({
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      saveData: connection?.saveData,
      effectiveType: connection?.effectiveType,
    }));
  }, []);
  return (
    <div data-testid="new-in-pactara-hero" className="relative min-h-0 flex-1 overflow-hidden" style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,255,255,.18), rgba(255,255,255,0) 60%), linear-gradient(160deg, #A855F7 0%, #7C3AED 45%, #4C1D95 100%)" }}>
      <div aria-hidden className="absolute left-1/2 top-[10px] h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-white/55" />
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: "rgba(255,255,255,.2)" }}><X size={18} /></span>
      </button>
      <div aria-hidden className={`pointer-events-none absolute inset-0 flex ${SLIDE}`} style={{ transform: `translateX(${-page * 100}%)` }}>
        {PAGES.map((p, i) => (
          <div key={p.video} className="box-border flex h-full w-full shrink-0 justify-center pb-[18px] pt-[28px]">
            <div data-testid={`new-in-pactara-phone-${i + 1}`} className="box-border h-full rounded-[26px] bg-[#141218] p-[5px]" style={{ boxShadow: "0 22px 48px rgba(20,6,50,.5)" }}>
              <PhoneScreen video={p.video} poster={p.poster} load={videoAllowed && (i === 0 || reachedSecond)} active={page === i} restart={i === 1} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * "New in Pactara": one sheet, two pages (the new Discover, then reel import). Closing it any
 * way, or using one of its buttons other than Next, marks it seen.
 */
export function NewInPactaraSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const markSeen = useMarkFeatureIntroSeen();
  const [page, setPage] = useState<PageIndex>(0);
  const [reachedSecond, setReachedSecond] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const swipe = useRef<{ id: number; x: number; y: number; axis: "x" | "y" | null } | null>(null);
  const pageChangedAt = useRef<number | null>(null);

  // Opening always starts on page 1.
  useEffect(() => {
    if (!open) return;
    setPage(0);
    setReachedSecond(false);
    setAnnounce("");
  }, [open]);

  const goTo = (next: PageIndex) => {
    if (next === page) return;
    pageChangedAt.current = performance.now();
    setPage(next);
    if (next === 1) setReachedSecond(true);
    setAnnounce(PAGES[next].title);
  };
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) markSeen(NEW_IN_PACTARA_INTRO);
  };
  const press = (button: NewInPactaraButton) => {
    if (newInPactaraButtonBlocked(pageChangedAt.current, performance.now())) return;
    const result = newInPactaraPress(page, button);
    if (!result.seen) {
      goTo(1);
      return;
    }
    close(false);
    if (result.then === "import") setImportOpen(true);
    if (result.then === "discover") void navigate({ to: "/groups" });
  };

  // Sideways swipe changes page; the first 10px decide the axis, the same way the sheet's own
  // vertical drag decides, so a swipe never closes the sheet and a drag never changes page.
  const onPointerDown = (e: ReactPointerEvent) => {
    swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    const s = swipe.current;
    if (!s || s.id !== e.pointerId || s.axis) return;
    const dx = Math.abs(e.clientX - s.x);
    const dy = Math.abs(e.clientY - s.y);
    if (Math.max(dx, dy) > 10) s.axis = dx > dy ? "x" : "y";
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId || s.axis !== "x") return;
    const dx = e.clientX - s.x;
    if (dx <= -40) goTo(1);
    else if (dx >= 40) goTo(0);
  };

  const current = PAGES[page];
  return (
    <>
      <NewSheet
        open={open}
        onOpenChange={close}
        title={current.title}
        hideTitle
        description="New in Pactara: the new Discover, and turning an Instagram reel into a workout or meal."
        contentClassName="h-[min(736px,90dvh)] max-h-[90dvh] overflow-clip p-0 pt-0 pb-0 [&>div[aria-hidden]:first-child]:hidden"
        childrenClassName="flex min-h-0 flex-1 flex-col"
      >
        <div
          data-testid="new-in-pactara"
          data-page={page + 1}
          className="flex min-h-0 flex-1 flex-col"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { swipe.current = null; }}
        >
          {open && <Hero page={page} reachedSecond={reachedSecond} onClose={() => close(false)} />}
          <div className="shrink-0 overflow-hidden">
            <div className={`flex ${SLIDE}`} style={{ transform: `translateX(${-page * 100}%)` }}>
              {PAGES.map((p, i) => (
                <div key={p.title} data-testid={`new-in-pactara-text-${i + 1}`} aria-hidden={page !== i} inert={page !== i} className="box-border w-full shrink-0 px-6 pt-5 text-center">
                  <div className="text-[12px] font-extrabold tracking-[1px] text-[#7C3AED]">NEW IN PACTARA</div>
                  <p aria-hidden className="mt-1.5 text-[27px] font-black leading-[1.12] tracking-[-0.5px] text-[#1C1917]" style={{ textWrap: "balance" }}>{p.title}</p>
                  <p className="mt-2.5 text-[15px] leading-[1.45] text-[#57534E]" style={{ textWrap: "balance" }}>{p.text}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="sr-only" aria-live="polite">{announce}</p>
          <div aria-hidden data-testid="new-in-pactara-dots" className="mt-[14px] flex shrink-0 items-center justify-center gap-1.5">
            {PAGES.map((p, i) => (
              <span key={p.title} className="h-1.5 rounded-full transition-[width,background-color] duration-300 ease-in-out motion-reduce:transition-none" style={{ width: page === i ? 20 : 6, background: page === i ? "#7C3AED" : "#D6D3D1" }} />
            ))}
          </div>
          <div className="shrink-0 px-6 pt-[14px] pb-[calc(max(env(safe-area-inset-bottom),16px)+14px)]">
            <button type="button" onClick={() => press("main")} className="block h-[52px] w-full rounded-full bg-[#7C3AED] text-[17px] font-bold text-white">
              {current.main}
            </button>
            <button type="button" onClick={() => press("second")} className="block h-11 w-full text-[15px] font-bold" style={{ color: current.secondColor }}>
              {current.second}
            </button>
          </div>
        </div>
      </NewSheet>
      <ImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </>
  );
}
