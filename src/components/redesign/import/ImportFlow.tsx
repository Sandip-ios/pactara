import { useBack } from "@/lib/use-back";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, ImagePlus, Loader2, Share, X } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { NewSheet, NewSheetButton } from "../NewSheet";
import { newToast } from "../new-toast";
import { shareAndTell } from "../use-share-meal";
import { importShareUrl, sharePayload } from "@/lib/meal-share";
import { ImportBody, ImportCreatorLine, ImportHero, ImportServings, ImportStats } from "./ImportCards";
import { ImportingScreen } from "./ImportingScreen";
import { clampServings, importServings, isMealIdeas, scaleImportResult, isMultiDay, needsHelpCopy, parseInstagramUrl, savedFromInstagram, withRounds, type ImportView } from "@/lib/instagram-import";
import { importErrorCopy } from "@/lib/import-reveal";
import { requestImportSheet } from "@/lib/import-sheet-request";
import { getMyInstagramImport, importInstagramScreenshots, saveImport } from "@/lib/instagram-import.functions";
import { removeMeal } from "@/lib/meals.functions";
import { deleteSavedWorkout } from "@/lib/lifts.functions";
import { refreshLibrarySoon } from "@/lib/exercise-library";
import "./import.css";

function TopBar({ title, onClose, onShare }: { title: string; onClose: () => void; onShare?: () => void }) {
  return (
    <header className="imp-top">
      <button type="button" className="imp-x" aria-label="Close" onClick={onClose}><X size={20} /></button>
      <h1>{title}</h1>
      {onShare ? <button type="button" className="imp-x" aria-label="Share" onClick={onShare}><Share size={20} /></button> : <span />}
    </header>
  );
}

/** A phone screenshot shrunk to a JPEG data URL small enough to send. */
async function shrinkImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return canvas.toDataURL("image/jpeg", 0.8);
}

/**
 * "Almost there", over the dark stage: what was found, plus up to 3 screenshots of the part the reel only showed on screen.
 * For a reel that could not be watched and gave nothing real, the same sheet asks for screenshots with nothing found yet,
 * and its second button reads the video again (`onRetry`) instead of saving a partial result.
 */
function NeedsHelpSheet({ view, open, onFinished, onPartial, onRetry, onDismiss }: { view: ImportView; open: boolean; onFinished: (view: ImportView) => void; onPartial: () => void; onRetry: () => void; onDismiss: () => void }) {
  const fillFn = useServerFn(importInstagramScreenshots);
  const copy = needsHelpCopy(view.result);
  const unread = copy.retry ? "Couldn't read the screenshots. Try other ones." : "Couldn't read the screenshots. Try again, or save what we found.";
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const add = async (files: FileList | null) => {
    const picked = [...(files ?? [])].slice(0, 3 - images.length);
    try {
      const next = await Promise.all(picked.map(shrinkImage));
      setImages((cur) => [...cur, ...next].slice(0, 3));
    } catch {
      newToast("Couldn't use that image. Try another screenshot.");
    }
    if (input.current) input.current.value = "";
  };
  const finish = async () => {
    if (!images.length || busy) return;
    setBusy(true);
    try {
      const res = await fillFn({ data: { shortcode: view.shortcode, images } });
      if (res.ok) onFinished(res.view);
      else newToast(unread);
    } catch {
      newToast(unread);
    } finally {
      setBusy(false);
    }
  };

  return (
    <NewSheet open={open} onOpenChange={(v) => { if (!v && !busy) (copy.retry ? onDismiss : onPartial)(); }} title={copy.title} subtitle={copy.subtitle}>
      {copy.found.length > 0 && (
        <div className="imp-found">
          {copy.found.map((line, i) => <div key={i}><span>{line}</span><span className="imp-check" aria-hidden><Check size={14} strokeWidth={3.5} /></span></div>)}
        </div>
      )}
      <p className="imp-slots-label">{copy.slots}</p>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void add(e.target.files)} />
      <div className="imp-slots">
        {[0, 1, 2].map((i) => {
          const img = images[i];
          return img ? (
            <div key={i} className="imp-slot is-filled">
              <img src={img} alt={`Screenshot ${i + 1}`} />
              <button type="button" className="imp-remove" aria-label={`Remove screenshot ${i + 1}`} onClick={() => setImages((cur) => cur.filter((_, at) => at !== i))}><X size={14} /></button>
            </div>
          ) : (
            <button key={i} type="button" className="imp-slot" aria-label="Add a screenshot" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={22} /></button>
          );
        })}
      </div>
      <NewSheetButton disabled={!images.length || busy} onClick={() => void finish()}>{busy ? <><Loader2 className="animate-spin" />Reading screenshots…</> : "Finish import"}</NewSheetButton>
      {copy.retry
        ? <NewSheetButton secondary disabled={busy} onClick={onRetry}>Try again</NewSheetButton>
        : <NewSheetButton secondary disabled={busy} onClick={onPartial}>Save what we found</NewSheetButton>}
    </NewSheet>
  );
}

/** After saving: Profile on the Meals or Workouts tab, with the "saved from Instagram" toast and Undo. */
export function useImportSaved() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const removeMealFn = useServerFn(removeMeal);
  const deleteWorkoutFn = useServerFn(deleteSavedWorkout);
  return useCallback((saved: { status: "saved" | "exists"; kind: "workout" | "meal"; id: string; ids: string[] }) => {
    const copy = savedFromInstagram(saved.kind, saved.ids.length);
    const refresh = () => {
      for (const key of saved.kind === "meal" ? [["my-meals"], ["profile-meals"]] : [["my-workouts"], ["profile-workouts"]]) void qc.invalidateQueries({ queryKey: key });
    };
    refresh();
    // The import may have made exercises of its own.
    if (saved.kind === "workout") void refreshLibrarySoon(qc);
    void navigate({ to: "/profile", search: { tab: copy.tab } });
    if (saved.status === "exists") {
      newToast(saved.kind === "meal" ? "Already in your meals" : "Already in your workouts", { success: true });
      return;
    }
    newToast(copy.toast, {
      success: true,
      undo: () => {
        // Undo takes back everything this save made: every day of a reel split into days, every meal of a set of meal ideas.
        void (saved.kind === "meal" ? Promise.all(saved.ids.map((id) => removeMealFn({ data: { id } }))) : Promise.all(saved.ids.map((workoutId) => deleteWorkoutFn({ data: { workoutId } }))))
          .then(refresh)
          .catch(() => newToast("Couldn't undo. Remove it from your profile instead."));
      },
    });
  }, [navigate, qc, removeMealFn, deleteWorkoutFn]);
}

const myImportKey = (shortcode: string) => ["my-reel-import", shortcode] as const;

/** "Review import": hero, stats, the full list and Save, under a title bar that stays pinned. `day` opens it scrolled to that day's card. No editing here; the saved copy is edited from the profile. */
function ReviewScreen({ shortcode, day, onClose }: { shortcode: string; day?: number; onClose: () => void }) {
  const loadFn = useServerFn(getMyInstagramImport);
  const saveFn = useServerFn(saveImport);
  const afterSave = useImportSaved();
  const [busy, setBusy] = useState(false);
  // How many servings of a batch recipe to save; a single meal is always 1.
  const [servings, setServings] = useState(1);
  // Rounds changed on a circuit's card; the others stay what the reel shows.
  const [rounds, setRounds] = useState<Record<string, number>>({});
  const mine = useQuery({ queryKey: myImportKey(shortcode), queryFn: () => loadFn({ data: { shortcode } }), staleTime: 60_000 });
  const view = mine.data?.view ?? null;
  const page = useRef<HTMLDivElement>(null);
  const placed = useRef(false);
  // Opened from a day card: that day sits at the top under the title bar, or as far as the page scrolls.
  useLayoutEffect(() => {
    const root = page.current;
    if (placed.current || day === undefined || !view || !root) return;
    const card = root.querySelector<HTMLElement>(`[data-import-day="${day}"]`);
    if (!card) return;
    placed.current = true;
    root.scrollTop = Math.max(0, card.offsetTop - (root.querySelector<HTMLElement>(".imp-top")?.offsetHeight ?? 0));
  }, [day, view]);

  const sharing = useRef(false);
  const share = async () => {
    if (sharing.current || !view) return;
    sharing.current = true;
    try {
      await shareAndTell(sharePayload(view.result.title, importShareUrl(shortcode), false));
    } finally {
      sharing.current = false;
    }
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await saveFn({ data: { shortcode, servings: view ? clampServings(servings, importServings(view.result)) : 1, rounds } });
      if (res.status === "saved" || res.status === "exists") afterSave(res);
      else { newToast("This import isn't available anymore. Import the reel again."); setBusy(false); }
    } catch {
      newToast("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  if (!view || view.result.kind === "unclear") {
    return (
      <div className="redesign-step3 imp-page" data-scroll-root>
        <TopBar title="Review import" onClose={onClose} />
        <div className="imp-body">
          {mine.isPending ? <div aria-busy aria-label="Loading import" /> : (
            <div className="imp-error" role="alert">
              <h2>{importErrorCopy("failed").title}</h2>
              <p>We couldn't load this import.</p>
              <button type="button" className="imp-primary mt-4" onClick={() => void mine.refetch()}>Try again</button>
            </div>
          )}
        </div>
      </div>
    );
  }
  const chosen = clampServings(servings, importServings(view.result));
  // Everything on the screen follows the chosen count: tiles, section calories and each amount.
  const shown = withRounds(scaleImportResult(view.result, chosen), rounds);
  const copy = savedFromInstagram(view.result.kind, isMultiDay(view.result) ? view.result.days.length : isMealIdeas(view.result) ? view.result.mealIdeas.length : 1, chosen);
  return (
    <div ref={page} className="redesign-step3 imp-page has-footer" data-scroll-root>
      <TopBar title="Review import" onClose={onClose} {...(mine.data?.shareable ? { onShare: () => void share() } : {})} />
      <div className="imp-body">
        <ImportHero view={view} />
        <ImportServings result={view.result} chosen={chosen} onChange={setServings} />
        <ImportStats result={shown} />
        <ImportCreatorLine result={view.result} />
        <ImportBody result={shown} onRounds={(id, n) => setRounds((r) => ({ ...r, [id]: n }))} />
      </div>
      <div className="imp-footer">
        <div className="imp-footer-inner">
          <button type="button" className="imp-primary" disabled={busy} onClick={() => void save()}>{busy && <Loader2 size={18} className="animate-spin" />}{copy.button}</button>
          <p className="imp-footnote">{copy.note}</p>
        </div>
      </div>
    </div>
  );
}

type Stage = { step: "importing" } | { step: "help"; view: ImportView } | { step: "review"; shortcode: string; day?: number };

/** The signed-in import: the dark scanning screen, then "Almost there" when part is missing, then Review and Save. */
export function ImportFlow({ url }: { url: string }) {
  useHideBottomTabs(true, false);
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const [stage, setStage] = useState<Stage>({ step: "importing" });
  // Raised by "Try again" on a reel that could not be watched: the video is read again.
  const [videoRetry, setVideoRetry] = useState(0);
  const close = useBack({ to: "/home" });
  if (stage.step === "review") return <ReviewScreen shortcode={stage.shortcode} {...(stage.day === undefined ? {} : { day: stage.day })} onClose={close} />;
  // "Try a different reel": back to the page the member came from (Home when there is none), where the
  // paste-a-link sheet opens without the link that just failed.
  const pasteAnother = () => {
    requestImportSheet(parseInstagramUrl(url)?.shortcode ?? null);
    if (router.history.canGoBack()) router.history.back();
    else void navigate({ to: "/home", replace: true });
  };
  return (
    <>
      <ImportingScreen
        url={url}
        onClose={close}
        onPasteAnother={pasteAnother}
        videoRetry={videoRetry}
        onUnwatched={(view) => setStage({ step: "help", view })}
        onDone={(view, at) => setStage(view.result.complete ? { step: "review", shortcode: view.shortcode, ...(at ? { day: at.day } : {}) } : { step: "help", view })}
      />
      {stage.step === "help" && (
        <NeedsHelpSheet
          open
          view={stage.view}
          onPartial={() => setStage({ step: "review", shortcode: stage.view.shortcode })}
          onDismiss={close}
          onRetry={() => {
            setStage({ step: "importing" });
            setVideoRetry((n) => n + 1);
          }}
          onFinished={(view) => {
            void qc.invalidateQueries({ queryKey: myImportKey(view.shortcode) });
            setStage({ step: "review", shortcode: view.shortcode });
          }}
        />
      )}
    </>
  );
}
