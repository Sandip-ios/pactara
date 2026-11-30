import { useEffect, useState } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { NewSheet, NewSheetButton } from "@/components/redesign/NewSheet";
import { anyOverlayOnScreen, getLayoutOverlayState } from "@/lib/app-overlays";
import { launchScreenUp } from "@/lib/launch-screen";
import { widgetSupported } from "@/lib/widget-bridge";
import { WIDGET_STEPS, markWidgetPromptSeen, shouldShowWidgetPrompt, widgetPromptState } from "@/lib/widget-prompt";

/** New Home: the one-time add-widget sheet after a check-in, once nothing else is on screen. */
export function WidgetPromptSheet() {
  const userId = useRouteContext({ from: "/_authenticated" }).user.id;
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { due, seen } = widgetPromptState(userId);
    if (!due || seen) return;
    void widgetSupported().then((supported) => {
      if (cancelled || !shouldShowWidgetPrompt({ due, seen, supported })) return;
      const tick = (tries: number) => {
        if (cancelled) return;
        const busy = launchScreenUp() || getLayoutOverlayState().pending || getLayoutOverlayState().blocking || anyOverlayOnScreen();
        if (busy) {
          // Wait out the posted screen, Health or review prompts; try again on the next Home visit after ~20s.
          if (tries < 20) timer = setTimeout(() => tick(tries + 1), 1000);
          return;
        }
        markWidgetPromptSeen(userId);
        setOpen(true);
      };
      timer = setTimeout(() => tick(0), 900);
    });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [userId]);

  return (
    <NewSheet
      open={open}
      onOpenChange={setOpen}
      title={steps ? "Add the Pactara widget" : "Keep your streak on your home screen"}
      subtitle={steps ? "Three quick steps." : "See today's workout, your crew and your streak without opening the app."}
    >
      {steps ? (
        <>
          <ol className="m-0 flex list-none flex-col gap-3 p-0">
            {WIDGET_STEPS.map((text, i) => (
              <li key={text} className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--new-soft)] text-[14px] font-extrabold text-[var(--new-purple-text)]">{i + 1}</span>
                <span className="pt-[3px] text-[15px] font-semibold leading-[1.35] text-[var(--new-ink)]">{text}</span>
              </li>
            ))}
          </ol>
          <NewSheetButton onClick={() => setOpen(false)}>Got it</NewSheetButton>
        </>
      ) : (
        <>
          <NewSheetButton onClick={() => setSteps(true)}>Show me how</NewSheetButton>
          <NewSheetButton secondary onClick={() => setOpen(false)}>Not now</NewSheetButton>
        </>
      )}
    </NewSheet>
  );
}
