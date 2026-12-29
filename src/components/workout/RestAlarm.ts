import { hapticMedium, isNative } from "@/lib/native";

/** Rest timer end: a short beep and a haptic buzz. */
let ctx: AudioContext | null = null;

/** Call from a tap so iOS lets the beep play later. */
export function primeRestSound() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    // Also "interrupted", which iPhones use after a call.
    if (ctx.state !== "running") void ctx.resume();
  } catch {
    /* no audio */
  }
}

/** Short tones: `at` in seconds from now, `hz` the pitch. */
function play(tones: readonly { at: number; hz: number; length?: number }[]) {
  try {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const { at, hz, length = 0.16 } of tones) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(0.25, now + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + length);
      o.connect(g).connect(ctx.destination);
      o.start(now + at);
      o.stop(now + at + length + 0.02);
    }
  } catch {
    /* ignore */
  }
}

/** Circuit timer: one short beep on each of the last 3 seconds of a period. */
export const countdownBeep = () => play([{ at: 0, hz: 660, length: 0.09 }]);

/** Circuit timer: the next period began. Up for work, down for rest, three rising notes at the end; with a buzz. */
export function periodSwitched(to: "work" | "rest" | "done") {
  play(to === "work" ? [{ at: 0, hz: 988, length: 0.35 }] : to === "rest" ? [{ at: 0, hz: 523, length: 0.35 }] : [{ at: 0, hz: 659 }, { at: 0.16, hz: 784 }, { at: 0.32, hz: 1047, length: 0.4 }]);
  if (isNative()) {
    void hapticMedium();
    return;
  }
  try {
    navigator.vibrate?.(to === "work" ? 150 : [80, 60, 80]);
  } catch {
    /* ignore */
  }
}

/**
 * While a circuit's timer runs, its beeps mix with the member's music instead
 * of stopping it (browsers that have the Audio Session API). Put back to
 * normal right after, because recording a check-in needs its own kind.
 */
export function mixWithMusic(on: boolean) {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = on ? "ambient" : "auto";
  } catch {
    /* ignore */
  }
}

export async function restEnded() {
  play([{ at: 0, hz: 880 }, { at: 0.22, hz: 880 }]);
  if (isNative()) {
    try {
      const { Haptics, NotificationType } = await import("@capacitor/haptics");
      await Haptics.notification({ type: NotificationType.Success });
      return;
    } catch {
      /* fall through */
    }
  }
  try {
    navigator.vibrate?.([120, 80, 120]);
  } catch {
    /* ignore */
  }
}
