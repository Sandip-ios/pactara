import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronRight, Dumbbell, Info, Utensils, X } from "lucide-react";
import { getGetStarted, setGetStarted } from "@/lib/get-started.functions";
import type { GetStartedRow } from "@/lib/get-started";
import { getLayoutOverlayState } from "@/lib/app-overlays";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { newToast } from "../new-toast";
import { HowPactaraWorksSheet } from "./HowPactaraWorksSheet";

/** True once the layout's trial offer (or trial-ended paywall) is settled and closed. */
function useLayoutOverlayClear() {
  const [clear, setClear] = useState(false);
  useEffect(() => {
    const check = () => { const s = getLayoutOverlayState(); if (!s.pending && !s.blocking) setClear(true); else setClear(false); };
    check();
    const id = window.setInterval(check, 400);
    return () => window.clearInterval(id);
  }, []);
  return clear;
}

const ICON = { workout: Dumbbell, meal: Utensils, how: Info } as const;

/** Get started card on new-version Home: new-signup accounts only. Renders nothing while loading or on error. */
export function GetStartedCard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const meals = useMealPlansFlag();
  const clear = useLayoutOverlayClear();
  const fetch = useServerFn(getGetStarted);
  const save = useServerFn(setGetStarted);
  const key = ["get-started", meals.enabled] as const;
  const q = useQuery({ queryKey: key, queryFn: () => fetch({ data: { mealsOn: meals.enabled } }), enabled: meals.ready && clear, staleTime: 15_000, retry: 1 });
  const [sheet, setSheet] = useState(false);
  const [hidden, setHidden] = useState(false);
  const allSetMarked = useRef(false);

  const view = q.data;
  useEffect(() => {
    if (view?.kind === "all-set" && !allSetMarked.current) {
      allSetMarked.current = true;
      void save({ data: { action: "all-done-shown" } }).catch(() => { allSetMarked.current = false; });
    }
  }, [view?.kind, save]);

  if (!clear || !view || q.isError || hidden || view.kind === "none") return null;

  if (view.kind === "all-set") {
    return (
      <section className="new-get-started" aria-label="Get started" style={{ padding: 16 }}>
        <div className="gs-row" style={{ padding: 0 }}>
          <span className="gs-ico gs-ico-done" style={{ borderRadius: 20 }}><Check size={20} strokeWidth={3} /></span>
          <span className="min-w-0"><span className="gs-rt">You're all set</span><span className="gs-rs">Your plans are always on your Today card.</span></span>
        </div>
      </section>
    );
  }

  const hide = () => {
    setHidden(true);
    const p = save({ data: { action: "hide" } }).catch(() => { setHidden(false); newToast("Couldn't hide it. Try again."); throw new Error("hide failed"); });
    newToast("Hidden. Plans are always in Discover.", {
      undo: () => {
        setHidden(false);
        void p.then(() => save({ data: { action: "unhide" } })).then(() => qc.invalidateQueries({ queryKey: ["get-started"] }), () => undefined);
      },
    });
  };
  const open = (row: GetStartedRow) => {
    const l = row.link;
    if (l.to === "how") return setSheet(true);
    if (l.to === "/plans/$slug") return void navigate({ to: "/plans/$slug", params: { slug: l.slug } });
    if (l.to === "/meal-plans/$slug") return void navigate({ to: "/meal-plans/$slug", params: { slug: l.slug } });
    if (l.to === "/plan-setup") return void navigate({ to: "/plan-setup" });
    if (l.to === "/my-week") return void navigate({ to: "/my-week" });
    if (l.to === "/find-plan") return void navigate({ to: "/find-plan", search: l.search as never });
    return void navigate({ to: "/find-meal-plan", search: l.search as never });
  };
  const gotIt = () => {
    setSheet(false);
    void save({ data: { action: "how-done" } }).then(() => qc.invalidateQueries({ queryKey: ["get-started"] }), () => newToast("Couldn't save that. Try again."));
  };

  return (
    <section className="new-get-started" aria-label="Get started">
      <div className="flex items-center">
        <h2 className="m-0 text-[17px] font-extrabold">Get started</h2>
        <span className="ml-2 text-[13px] font-semibold text-[#7C3AED]">{view.done} of {view.total}</span>
        <button type="button" aria-label="Hide Get started" onClick={hide} className="ml-auto -mr-2 flex h-9 w-9 items-center justify-center text-[#A8A29E]"><X size={18} /></button>
      </div>
      <div className="mt-[10px] h-[5px] rounded-[3px] bg-[#EFEAE4]" role="progressbar" aria-valuemin={0} aria-valuemax={view.total} aria-valuenow={view.done}>
        <div className="h-full rounded-[3px] bg-[#7C3AED]" style={{ width: `${view.barPercent}%` }} />
      </div>
      <div className="mt-1">
        {view.rows.map((row, i) => {
          const Icon = ICON[row.key];
          return (
            <button key={row.key} type="button" onClick={() => open(row)} className="gs-row w-full text-left" style={i ? { borderTop: "1px solid #F1EEEA" } : undefined}>
              <span className={`gs-ico${row.done ? " gs-ico-done" : ""}`}>{row.done ? <Check size={20} strokeWidth={3} /> : <Icon size={20} />}</span>
              <span className="min-w-0 flex-1"><span className="gs-rt" style={row.done ? { color: "#57534E" } : undefined}>{row.title}</span><span className="gs-rs">{row.subtitle}</span></span>
              <ChevronRight size={18} className="shrink-0 text-[#A8A29E]" />
            </button>
          );
        })}
      </div>
      <HowPactaraWorksSheet open={sheet} onOpenChange={setSheet} onGotIt={gotIt} />
    </section>
  );
}
