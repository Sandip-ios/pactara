import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, Check, Loader2, X } from "lucide-react";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { NewSheet, NewSheetButton } from "../NewSheet";
import { newToast } from "../new-toast";
import { ImportBody, ImportCreatorLine, ImportHero, ImportServings, ImportStats, ReelThumb } from "./ImportCards";
import { reelPreviewKey } from "./ImportSheet";
import { clampServings, foundSoFar, importServings, isMealIdeas, scaleImportResult, isMultiDay, needsHelpCopy, parseInstagramUrl, revealRows, savedFromInstagram, type ImportView, type RevealRow } from "@/lib/instagram-import";
import { IMPORT_LIMITED } from "@/lib/import-rate-limit";
import { getMyInstagramImport, importInstagramReel, importInstagramScreenshots, previewInstagramReel, saveImport } from "@/lib/instagram-import.functions";
import { removeMeal } from "@/lib/meals.functions";
import { deleteSavedWorkout } from "@/lib/lifts.functions";
import "./import.css";

const ERRORS: Record<string, { title: string; body: string }> = {
  invalid_link: { title: "That isn't a reel link", body: "Copy the link from an Instagram reel or post and try again." },
  not_configured: { title: "Importing isn't ready yet", body: "We couldn't reach Instagram right now. Try again in a little while." },
  not_found: { title: "Instagram won't share this reel", body: "This happens when a reel is age-restricted, private or deleted. Try a different reel." },
  unclear: { title: "No workout or meal found", body: "We watched the reel but couldn't find exercises or foods in it. Try a different reel." },
  limited: IMPORT_LIMITED,
  failed: { title: "Something went wrong", body: "We couldn't finish reading the reel. Try again." },
};
const errorCopy = (code: string) => ERRORS[code] ?? ERRORS["failed"]!;

function TopBar({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <header className="imp-top">
      <button type="button" className="imp-x" aria-label="Close" onClick={onClose}><X size={20} /></button>
      <h1>{title}</h1>
      <span />
    </header>
  );
}

function Row({ row }: { row: RevealRow }) {
  return (
    <div className="imp-row">
      {row.type === "section" ? <span className="imp-emoji" aria-hidden>{row.emoji}</span> : <ExerciseThumb name={row.name} primary={row.primary} image={row.image} size={40} radius={12} loading="eager" />}
      <span className="imp-text"><strong>{row.type === "exercise" ? row.name : row.title}</strong><small>{row.subtitle}</small></span>
      <span className="imp-check" aria-hidden><Check size={14} strokeWidth={3.5} /></span>
    </div>
  );
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * "Importing": fetches the reel, has it read, then reveals what was found one
 * row at a time. Works signed out too (the public /import page uses it).
 */
export function ImportingScreen({ url, onDone, onClose }: { url: string; onDone: (view: ImportView) => void; onClose: () => void }) {
  const qc = useQueryClient();
  const link = parseInstagramUrl(url);
  const code = link?.shortcode ?? "";
  const previewFn = useServerFn(previewInstagramReel);
  const importFn = useServerFn(importInstagramReel);
  const preview = useQuery({ queryKey: reelPreviewKey(code), queryFn: () => previewFn({ data: { url: link?.url ?? "" } }), enabled: !!link, staleTime: Infinity, retry: false });
  // The preview is only the cached thumbnail (free); the import itself fetches the reel.
  const imported = useQuery({ queryKey: ["reel-import", code], queryFn: () => importFn({ data: { url: link?.url ?? "" } }), enabled: !!link, staleTime: Infinity, retry: false });

  const view = imported.data?.ok ? imported.data.view : null;
  const usable = view && view.result.kind !== "unclear" ? view : null;
  const rows = usable ? revealRows(usable.result) : [];
  const [shown, setShown] = useState(0);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!usable) return;
    if (reducedMotion()) { setShown(rows.length); return; }
    if (shown >= rows.length) return;
    const t = window.setTimeout(() => setShown((n) => n + 1), 450);
    return () => window.clearTimeout(t);
  }, [usable, rows.length, shown]);
  useEffect(() => {
    if (!usable || shown < rows.length) return;
    const t = window.setTimeout(() => done.current(usable), 700);
    return () => window.clearTimeout(t);
  }, [usable, rows.length, shown]);

  const failure = !link ? "invalid_link"
    : imported.isError ? "failed"
    : imported.data && !imported.data.ok ? imported.data.error
    : view && view.result.kind === "unclear" ? "unclear"
    : null;
  const retry = () => {
    setShown(0);
    void qc.resetQueries({ queryKey: ["reel-import", code] });
  };
  const thumb = (preview.data?.ok ? preview.data.preview?.thumbnailUrl : null) ?? view?.thumbnailUrl;
  const finished = !!usable && shown >= rows.length;

  return (
    <div className="redesign-step3 imp-page" data-scroll-root>
      <TopBar title="Importing" onClose={onClose} />
      <div className="imp-body">
        <div className="flex justify-center">
          <ReelThumb path={thumb} width={170} height={260} radius={18} className={`imp-scan${failure || finished ? " is-done" : ""}`} />
        </div>
        {failure ? (
          <div className="imp-error" role="alert">
            <h2>{errorCopy(failure).title}</h2>
            <p>{errorCopy(failure).body}</p>
            {failure !== "invalid_link" && failure !== "unclear" && failure !== "limited" && <button type="button" className="imp-primary mt-4" onClick={retry}>Try again</button>}
            <button type="button" className="imp-secondary" onClick={onClose}>Close</button>
          </div>
        ) : (
          <>
            <h2 className="imp-title">Watching the reel…</h2>
            <p className="imp-sub" aria-live="polite">{foundSoFar(usable?.result ?? null, shown)}</p>
            <div className="imp-rows">
              {rows.slice(0, shown).map((row, i) => <Row key={i} row={row} />)}
              {!finished && (
                <div className="imp-row is-placeholder" aria-hidden>
                  <span style={{ width: 40, height: 40, borderRadius: 12 }} />
                  <span className="imp-text"><span style={{ width: "55%", height: 12 }} /><span style={{ width: "80%", height: 10, marginTop: 8 }} /></span>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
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

/** "Almost there": what was found, plus up to 3 screenshots of the part the reel only showed on screen. */
function NeedsHelpSheet({ view, open, onFinished, onPartial }: { view: ImportView; open: boolean; onFinished: (view: ImportView) => void; onPartial: () => void }) {
  const fillFn = useServerFn(importInstagramScreenshots);
  const copy = needsHelpCopy(view.result);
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
      else newToast("Couldn't read the screenshots. Try again, or save what we found.");
    } catch {
      newToast("Couldn't read the screenshots. Try again, or save what we found.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <NewSheet open={open} onOpenChange={(v) => { if (!v && !busy) onPartial(); }} title="Almost there" subtitle={copy.subtitle}>
      <div className="imp-found">
        {copy.found.map((line, i) => <div key={i}><span>{line}</span><span className="imp-check" aria-hidden><Check size={14} strokeWidth={3.5} /></span></div>)}
      </div>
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
            <button key={i} type="button" className="imp-slot" aria-label="Add a screenshot" disabled={busy} onClick={() => input.current?.click()}><Camera size={22} /></button>
          );
        })}
      </div>
      <NewSheetButton disabled={!images.length || busy} onClick={() => void finish()}>{busy ? <><Loader2 className="animate-spin" />Reading screenshots…</> : "Finish import"}</NewSheetButton>
      <NewSheetButton secondary disabled={busy} onClick={onPartial}>Save what we found</NewSheetButton>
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

/** "Review import": hero, stats, the full list and Save. No editing here; the saved copy is edited from the profile. */
function ReviewScreen({ shortcode, onClose }: { shortcode: string; onClose: () => void }) {
  const loadFn = useServerFn(getMyInstagramImport);
  const saveFn = useServerFn(saveImport);
  const afterSave = useImportSaved();
  const [busy, setBusy] = useState(false);
  // How many servings of a batch recipe to save; a single meal is always 1.
  const [servings, setServings] = useState(1);
  const mine = useQuery({ queryKey: myImportKey(shortcode), queryFn: () => loadFn({ data: { shortcode } }), staleTime: 60_000 });
  const view = mine.data?.view ?? null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await saveFn({ data: { shortcode, servings: view ? clampServings(servings, importServings(view.result)) : 1 } });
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
              <h2>{errorCopy("failed").title}</h2>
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
  const shown = scaleImportResult(view.result, chosen);
  const copy = savedFromInstagram(view.result.kind, isMultiDay(view.result) ? view.result.days.length : isMealIdeas(view.result) ? view.result.mealIdeas.length : 1, chosen);
  return (
    <div className="redesign-step3 imp-page has-footer" data-scroll-root>
      <TopBar title="Review import" onClose={onClose} />
      <div className="imp-body">
        <ImportHero view={view} />
        <ImportServings result={view.result} chosen={chosen} onChange={setServings} />
        <ImportStats result={shown} />
        <ImportCreatorLine result={view.result} />
        <ImportBody result={shown} />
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

/** The signed-in import: Importing, then "Almost there" when part is missing, then Review and Save. */
export function ImportFlow({ url }: { url: string }) {
  useHideBottomTabs(true, false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [stage, setStage] = useState<{ step: "importing" } | { step: "help"; view: ImportView } | { step: "review"; shortcode: string }>({ step: "importing" });
  const close = () => {
    if (typeof window !== "undefined" && window.history.length > 1) window.history.back();
    else void navigate({ to: "/home" });
  };
  if (stage.step === "review") return <ReviewScreen shortcode={stage.shortcode} onClose={close} />;
  return (
    <>
      <ImportingScreen url={url} onClose={close} onDone={(view) => setStage(view.result.complete ? { step: "review", shortcode: view.shortcode } : { step: "help", view })} />
      {stage.step === "help" && (
        <NeedsHelpSheet
          open
          view={stage.view}
          onPartial={() => setStage({ step: "review", shortcode: stage.view.shortcode })}
          onFinished={(view) => {
            void qc.invalidateQueries({ queryKey: myImportKey(view.shortcode) });
            setStage({ step: "review", shortcode: view.shortcode });
          }}
        />
      )}
    </>
  );
}
