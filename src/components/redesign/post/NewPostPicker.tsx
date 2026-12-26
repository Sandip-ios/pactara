import { useBack } from "@/lib/use-back";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Camera, ChevronDown, Image, Images, Layers, LoaderCircle, Play, X, Zap } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { supabase } from "@/integrations/supabase/client";
import { formatClock, MAX_POST_ITEMS, selectionNumber, toggleSelection } from "@/lib/post-composer";
import { addFiles, defaultEdit, getDraft, setDraft, usePostDraft } from "@/lib/post-draft";
import { capturePostMedia, loadPostRecents, openPostPhotoSettings, postMediaCapabilities, postPickerPlan, readPostAsset, showLibraryFallback } from "@/lib/post-native-media";
import type { LibraryAsset, LibraryPermission } from "@/lib/post-native-media";
import {
  RECENT_LOAD_TIMEOUT_MS,
  beginRecentLoad,
  clearRecentLoads,
  finishRecentLoad,
  initialRecentLoads,
  insertRecentByTapOrder,
  keepLatestRecentLoad,
  latestRecentLoad,
  recentLoadError,
  recentLoadIsCurrent,
  recentLoadingLabel,
  recentPickerCanContinue,
  type RecentLoadState,
} from "@/lib/post-recents-loading";
import { Button } from "@/components/ui/button";
import { newToast } from "../new-toast";
import { PostTopBar, TextAction, PURPLE, INK, MUTED } from "./PostBits";

const NOTE_KEY = (uid: string) => `pactara:post-library-note:${uid}`;
// Keep native identity when returning from Edit; resetDraft invalidates the mapped ids.
const nativeImports = new Map<string, string>();

/** "New post" picker: big preview, Recents, Select multiple, 3-column grid with Camera first. */
export function NewPostPicker() {
  useHideBottomTabs(true);
  const navigate = useNavigate();
  const close = useBack({ to: "/home" });
  const draft = usePostDraft();
  const [multi, setMulti] = useState(draft.selected.length > 1);
  const [current, setCurrent] = useState<string | null>(draft.selected[draft.selected.length - 1] ?? draft.library[0]?.id ?? null);
  const [note, setNote] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const libraryInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [recents, setRecents] = useState<LibraryAsset[]>([]);
  const [permission, setPermission] = useState<LibraryPermission | null>(null);
  const [hasLibrary, setHasLibrary] = useState(false);
  const [libraryFailed, setLibraryFailed] = useState(false);
  const [recentLoads, setRecentLoads] = useState<RecentLoadState>(initialRecentLoads);
  const recentLoadsRef = useRef(recentLoads);
  const recentOrders = useRef(new Map<string, number>());
  const previewOrder = useRef<number | null>(null);
  const multiRef = useRef(multi);
  const interactionRun = useRef(0);
  const mounted = useRef(true);
  const imported = useRef(nativeImports);
  const updateRecentLoads = (next: RecentLoadState) => {
    recentLoadsRef.current = next;
    if (mounted.current) setRecentLoads(next);
  };

  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    const initialInteraction = interactionRun.current;
    const plan = postPickerPlan();
    // Builds that cannot read picked files keep the Library tile next to Recents.
    setHasLibrary(postMediaCapabilities().library && plan.autoPick);
    void loadPostRecents().then(async (result) => {
      if (cancelled || !result) return;
      setPermission(result.permission);
      setRecents(result.assets);
      const first = result.assets[0];
      if (plan.autoPick && first && !getDraft().selected.length && initialInteraction === interactionRun.current) await pickRecent(first, true);
    }).catch(() => {
      if (!cancelled) { setLibraryFailed(true); newToast("Couldn't load your photos. Use Library to pick a photo or video."); }
    });
    return () => {
      cancelled = true;
      mounted.current = false;
      recentLoadsRef.current = clearRecentLoads(recentLoadsRef.current);
    };
  }, []);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      const id = data.user?.id ?? null;
      setUid(id);
      try { if (id && !localStorage.getItem(NOTE_KEY(id))) setNote(true); } catch { /* private mode */ }
    });
  }, []);

  const dismissNote = () => {
    setNote(false);
    try { if (uid) localStorage.setItem(NOTE_KEY(uid), "1"); } catch { /* private mode */ }
  };

  const pick = (id: string) => {
    interactionRun.current++;
    if (!multiRef.current) {
      updateRecentLoads(clearRecentLoads(recentLoadsRef.current));
      previewOrder.current = null;
    }
    setCurrent(id);
    setDraft((d) => {
      const selected = multiRef.current ? toggleSelection(d.selected, id) : [id];
      const media = d.library.find((m) => m.id === id);
      return { selected, edits: media && !d.edits[id] ? { ...d.edits, [id]: defaultEdit(media) } : d.edits };
    });
  };

  const added = async (
    files: { blob: Blob; name: string }[],
    single = false,
    recent?: { order: number; shouldApply: () => boolean; previewIf: () => boolean },
  ) => {
    const ids = await addFiles(files, (m) => newToast(m));
    if (recent && !recent.shouldApply()) return null;
    const first = ids[0];
    if (!first) return null;
    if (!recent && !multiRef.current) {
      updateRecentLoads(clearRecentLoads(recentLoadsRef.current));
      previewOrder.current = null;
    }
    if (recent) recentOrders.current.set(first, recent.order);
    setDraft((d) => {
      const lib = d.library;
      const edits = { ...d.edits };
      for (const id of ids) { const m = lib.find((x) => x.id === id); if (m && !edits[id]) edits[id] = defaultEdit(m); }
      const useMulti = !single && multiRef.current;
      const selected = useMulti
        ? recent
          ? insertRecentByTapOrder(d.selected, first, recent.order, recentOrders.current)
          : [...d.selected, ...ids].slice(0, MAX_POST_ITEMS)
        : [first];
      return { selected, edits };
    });
    if (single) { multiRef.current = false; setMulti(false); }
    if (!recent || recent.previewIf()) setCurrent(first);
    return first;
  };

  const pickRecent = async (asset: LibraryAsset, single = false) => {
    const existing = imported.current.get(asset.id);
    if (existing && getDraft().library.some((m) => m.id === existing)) { pick(existing); return; }
    interactionRun.current++;
    const started = beginRecentLoad(recentLoadsRef.current, asset, !single && multiRef.current);
    const load = started.load;
    if (!load) return;
    updateRecentLoads(started.state);
    previewOrder.current = load.order;
    const isCurrent = () => mounted.current && recentLoadIsCurrent(recentLoadsRef.current, asset.id, load.run);
    let timer: number | undefined;
    try {
      const work = (async () => {
        const file = await readPostAsset(asset.id);
        if (!file) throw new Error("Recent asset unavailable");
        if (!isCurrent()) return;
        const id = await added([file], single, {
          order: load.order,
          shouldApply: isCurrent,
          previewIf: () => previewOrder.current === load.order,
        });
        if (!id) {
          if (isCurrent()) throw new Error("Recent asset could not be added");
          return;
        }
        if (isCurrent()) imported.current.set(asset.id, id);
      })();
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error("Recent asset timed out")), RECENT_LOAD_TIMEOUT_MS);
      });
      await Promise.race([work, timeout]);
    } catch {
      if (isCurrent()) {
        setLibraryFailed(true);
        newToast(recentLoadError(asset.kind));
      }
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
      if (mounted.current) {
        const finished = finishRecentLoad(recentLoadsRef.current, asset.id, load.run);
        if (finished.finished) updateRecentLoads(finished.state);
        if (finished.finished && previewOrder.current === load.order) {
          previewOrder.current = null;
            }
      }
    }
  };

  const openLibrary = () => {
    // Synchronous tap preserves the user gesture for WKWebView's file picker.
    libraryInput.current?.click();
  };

  const openCamera = () => {
    if (postPickerPlan().camera === "input") { cameraInput.current?.click(); return; }
    void capturePostMedia().then(async (files) => {
      if (files === null) { cameraInput.current?.click(); return; }
      if (files.length) await added(files);
    }).catch(() => {
      newToast("Camera unavailable. Tap Camera again to use your phone's camera.");
      cameraFallback.current = true;
    });
  };
  const cameraFallback = useRef(false);

  const toggleMulti = () => {
    const next = !multiRef.current;
    multiRef.current = next;
    setMulti(next);
    if (!next) {
      updateRecentLoads(keepLatestRecentLoad(recentLoadsRef.current));
      setDraft((d) => ({ selected: d.selected.slice(-1) }));
    }
  };

  const preview = draft.library.find((m) => m.id === current) ?? null;
  const loadingPreview = latestRecentLoad(recentLoads);
  const previewKind = loadingPreview?.kind ?? preview?.kind;
  const canNext = recentPickerCanContinue(draft.selected.length, recentLoads);
  const libraryFallback = showLibraryFallback(hasLibrary, permission, libraryFailed);
  const pickedMultiple = multi && draft.selected.length > 0;

  return (
    <div className="redesign-step3 fixed inset-0 flex flex-col overflow-hidden bg-white" style={{ color: INK }}>
      <PostTopBar
        title="New post"
        left={<button type="button" aria-label="Close" onClick={close} className="flex h-11 w-11 items-center justify-center"><X size={24} /></button>}
        right={<TextAction tone="purple" disabled={!canNext} onClick={() => navigate({ to: "/post/edit" })}>Next</TextAction>}
      />
      <div className={`relative shrink-0 bg-[var(--new-library-video)] ${previewKind === "photo" ? "aspect-[3/4] w-full" : "h-[min(46vh,390px)]"}`}>
        {loadingPreview ? (
          <div role="status" aria-live="polite" className="flex h-full w-full flex-col items-center justify-center gap-3 text-white">
            <LoaderCircle size={30} className="animate-spin motion-reduce:animate-none" aria-hidden />
            <span className="text-[15px] font-bold">{recentLoadingLabel(loadingPreview.kind)}</span>
          </div>
        ) : preview ? (
          preview.kind === "video" ? (
            <>
              <video key={preview.id} src={preview.url} muted playsInline autoPlay loop className="h-full w-full object-contain" />
              {preview.duration != null && (
                <span className="absolute bottom-3 left-3 flex h-6 items-center gap-1 rounded-[12px] px-2 text-[12px] font-bold text-white" style={{ background: "rgba(0,0,0,0.55)" }}>
                  <Play size={10} fill="currentColor" aria-hidden /> {formatClock(preview.duration)}
                </span>
              )}
            </>
          ) : <img src={preview.url} alt="" className="h-full w-full object-cover object-center" />
        ) : (
          <button type="button" onClick={() => void openLibrary()} className="flex h-full w-full flex-col items-center justify-center gap-2 text-white">
            <Images size={30} aria-hidden />
            <span className="text-[15px] font-bold">Pick a photo or video</span>
          </button>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between px-4 py-2.5">
        <button type="button" onClick={() => void openLibrary()} className="flex h-10 items-center gap-1 text-[16px] font-extrabold">
          Recents <ChevronDown size={18} aria-hidden />
        </button>
        <button
          type="button"
          aria-pressed={multi}
          onClick={toggleMulti}
          className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold"
          style={pickedMultiple ? { background: PURPLE, color: "#FFFFFF", border: `1px solid ${PURPLE}` } : multi ? { background: "var(--new-soft)", color: "var(--new-purple-text)", border: `1px solid ${PURPLE}` } : { background: "var(--new-control)", color: INK, border: "1px solid transparent" }}
        >
          {pickedMultiple ? <Layers size={15} aria-hidden /> : <Image size={15} aria-hidden />} {pickedMultiple ? `${draft.selected.length} selected` : "Select multiple"}
        </button>
      </div>
      {(permission === "denied" || permission === "limited") && (
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2 text-[13px] font-semibold text-[var(--new-muted)]">
          <span>Allow access to your photos</span>
          <Button variant="ghost" className="h-10 text-[var(--new-purple-text)]" onClick={() => void openPostPhotoSettings()}>Settings</Button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto pb-[calc(16px+env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-3 gap-[2px]">
          <button type="button" aria-label="Camera" onClick={() => cameraFallback.current ? cameraInput.current?.click() : openCamera()} className="flex aspect-square flex-col items-center justify-center gap-1.5" style={{ background: "var(--new-control)", color: INK }}>
            <Camera size={26} aria-hidden />
            <span className="text-[13px] font-semibold">Camera</span>
          </button>
          {libraryFallback && <button type="button" aria-label="Open your library" onClick={openLibrary} className="flex aspect-square flex-col items-center justify-center gap-1.5" style={{ background: "var(--new-control)", color: INK }}>
            <Images size={26} aria-hidden />
            <span className="text-[13px] font-semibold">Library</span>
          </button>}
          {recents.map((asset) => {
            const id = imported.current.get(asset.id);
            const n = id ? selectionNumber(draft.selected, id) : null;
            const loading = Boolean(recentLoads.pending[asset.id]);
            return <button key={asset.id} type="button" aria-busy={loading} onClick={() => { if (postPickerPlan().recentTap === "library") openLibrary(); else void pickRecent(asset); }} aria-label={`${asset.kind === "video" ? "Video" : "Photo"}${loading ? ", loading" : n ? `, selected ${n}` : ""}`} className="relative aspect-square overflow-hidden bg-[var(--new-control)]">
              {asset.thumbnail ? <img src={asset.thumbnail} alt="" className={`h-full w-full ${asset.kind === "video" ? "bg-[var(--new-library-video)] object-contain" : "object-cover"}`} /> : <Images className="mx-auto text-[var(--new-muted)]" aria-hidden />}
              {asset.kind === "video" && <span className="absolute bottom-1 right-1.5 text-[12px] font-bold text-[var(--new-white)]">{formatClock(asset.duration ?? 0)}</span>}
              <span className={`absolute right-1.5 top-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-[var(--new-white)] text-[12px] font-extrabold text-[var(--new-white)] ${n ? "bg-[var(--new-purple)]" : "bg-transparent"}`}>{n ?? ""}</span>
              {loading && <span role="status" aria-label={recentLoadingLabel(asset.kind)} className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.45)" }}>
                <LoaderCircle size={28} className="animate-spin text-white motion-reduce:animate-none" aria-hidden />
              </span>}
            </button>;
          })}
          {draft.library.filter((m) => ![...imported.current.values()].includes(m.id)).map((m) => {
            const n = selectionNumber(draft.selected, m.id);
            return (
              <button key={m.id} type="button" onClick={() => pick(m.id)} aria-label={`${m.kind === "video" ? "Video" : "Photo"}${n ? `, selected ${n}` : ""}`} className="relative aspect-square overflow-hidden bg-neutral-200">
                {m.kind === "video" ? <video src={`${m.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full bg-[var(--new-library-video)] object-contain" /> : <img src={m.url} alt="" className="h-full w-full object-cover" />}
                {m.kind === "video" && m.duration != null && <span className="absolute bottom-1 right-1.5 text-[12px] font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.6)]">{formatClock(m.duration)}</span>}
                {current === m.id && <span className="absolute inset-0" style={{ background: "rgba(255,255,255,0.35)" }} />}
                <span className="absolute right-1.5 top-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full text-[12px] font-extrabold text-white shadow-[0_1px_4px_rgba(0,0,0,0.28)]" style={n ? { background: PURPLE, border: "2px solid #FFFFFF" } : { border: "2px solid #FFFFFF", background: "transparent" }}>
                  {n ?? ""}
                </span>
              </button>
            );
          })}
        </div>
        {multi && <p className="px-4 pt-2 text-[12px]" style={{ color: MUTED }}>Up to {MAX_POST_ITEMS} photos and videos</p>}
      </div>
      {note && (
        <div className="absolute inset-x-3 flex items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-white" style={{ bottom: "calc(16px + env(safe-area-inset-bottom))", background: "#1C1917" }} role="status">
          <Zap size={16} className="mt-0.5 shrink-0 text-[var(--new-library-note-icon)]" aria-hidden />
          <p className="min-w-0 flex-1 text-[13px] leading-[1.4]">Posts from your library don't count as check-ins. To check in, use the live camera.</p>
          <button type="button" aria-label="Got it" onClick={dismissNote} className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center"><X size={16} /></button>
        </div>
      )}
      <input ref={libraryInput} type="file" accept="image/*,video/*" multiple={multi} hidden onChange={(e) => { interactionRun.current++; const fs = [...(e.target.files ?? [])]; e.target.value = ""; void added(fs.map((f) => ({ blob: f, name: f.name }))); }} />
      <input ref={cameraInput} type="file" accept="image/*,video/*" capture="environment" hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; void added(fs.map((f) => ({ blob: f, name: f.name }))); }} />
    </div>
  );
}
