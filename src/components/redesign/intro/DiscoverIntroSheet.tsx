import { useNavigate } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { NewSheet } from "@/components/redesign/NewSheet";
import { DISCOVER_INTRO, introVideoAllowed } from "@/lib/feature-intro";
import { useMarkFeatureIntroSeen } from "./FeatureIntro";

const VIDEO = "/intro/discover-intro.mp4";
const POSTER = "/intro/discover-intro-poster.webp";

type Connection = { saveData?: boolean; effectiveType?: string };

/**
 * The still is always there; the video sits on top, invisible until it really plays. So a slow
 * connection, a failed load or iPhone Low Power Mode shows the still, never a play button or a
 * black box. Only mounted while the sheet is open, so the video never loads otherwise.
 */
function PhoneScreen() {
  const ref = useRef<HTMLVideoElement>(null);
  const [video, setVideo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [posterOk, setPosterOk] = useState(true);
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: Connection }).connection;
    setVideo(introVideoAllowed({
      reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      saveData: connection?.saveData,
      effectiveType: connection?.effectiveType,
    }));
  }, []);
  useEffect(() => {
    if (!video) return;
    // Autoplay can be refused (Low Power Mode): the still stays.
    void ref.current?.play().catch(() => undefined);
  }, [video]);
  return (
    <div className="relative h-full overflow-hidden rounded-[21px] bg-[#141218]" style={{ aspectRatio: "590 / 1110" }}>
      {posterOk && <img src={POSTER} alt="" draggable={false} decoding="async" onError={() => setPosterOk(false)} className="absolute inset-0 h-full w-full object-cover" />}
      {video && (
        <video
          ref={ref}
          src={VIDEO}
          muted
          playsInline
          loop
          autoPlay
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

function Hero({ onClose }: { onClose: () => void }) {
  return (
    <div data-testid="discover-intro-hero" className="relative min-h-0 flex-1 overflow-hidden" style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,255,255,.18), rgba(255,255,255,0) 60%), linear-gradient(160deg, #A855F7 0%, #7C3AED 45%, #4C1D95 100%)" }}>
      <div aria-hidden className="absolute left-1/2 top-[10px] h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-white/55" />
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: "rgba(255,255,255,.2)" }}><X size={18} /></span>
      </button>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[18px] top-[28px] flex justify-center">
        <div data-testid="discover-intro-phone" className="box-border h-full rounded-[26px] bg-[#141218] p-[5px]" style={{ boxShadow: "0 22px 48px rgba(20,6,50,.5)" }}>
          <PhoneScreen />
        </div>
      </div>
    </div>
  );
}

/** The new Discover intro sheet. Closing it any way marks it seen. */
export function DiscoverIntroSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const markSeen = useMarkFeatureIntroSeen();
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) markSeen(DISCOVER_INTRO);
  };
  return (
    <NewSheet
      open={open}
      onOpenChange={close}
      title="Find your next meal or workout"
      hideTitle
      description="The new Discover: browse meals, exercises and plans in one place."
      contentClassName="h-[min(716px,88dvh)] overflow-hidden p-0 pt-0 pb-0 [&>div[aria-hidden]:first-child]:hidden"
      childrenClassName="flex min-h-0 flex-1 flex-col"
    >
      {open && <Hero onClose={() => close(false)} />}
      <div className="shrink-0 px-6 pt-[26px] text-center">
        <div className="text-[12px] font-extrabold tracking-[1px] text-[#7C3AED]">THE NEW DISCOVER</div>
        <p aria-hidden className="mt-1.5 text-[27px] font-black leading-[1.12] tracking-[-0.5px] text-[#1C1917]" style={{ textWrap: "balance" }}>Find your next meal or workout</p>
        <p className="mt-2.5 text-[15px] leading-[1.45] text-[#57534E]" style={{ textWrap: "balance" }}>Browse meals, exercises and plans in one place. Tap one you like to see more like it.</p>
      </div>
      <div className="shrink-0 px-6 pt-4 pb-[calc(max(env(safe-area-inset-bottom),16px)+14px)]">
        <button
          type="button"
          onClick={() => {
            close(false);
            void navigate({ to: "/groups" });
          }}
          className="h-[52px] w-full rounded-full bg-[#7C3AED] text-[17px] font-bold text-white"
        >
          Try the new Discover
        </button>
        <button type="button" onClick={() => close(false)} className="mt-1 h-11 w-full text-[15px] font-bold text-[#78716C]">
          Not now
        </button>
      </div>
    </NewSheet>
  );
}
