import { useEffect, useState } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Instagram, Link as LinkIcon } from "lucide-react";
import { NewSheet, NewSheetButton } from "../NewSheet";
import { newToast } from "../new-toast";
import { ReelThumb } from "./ImportCards";
import { creatorCredit, findInstagramLink, parseInstagramUrl, shortReelUrl, type ReelLink } from "@/lib/instagram-import";
import { previewInstagramReel } from "@/lib/instagram-import.functions";
import { onImportSheetRequest, takeImportSheetRequest } from "@/lib/import-sheet-request";
import "./import.css";

export const reelPreviewKey = (shortcode: string) => ["reel-preview", shortcode] as const;

const canReadClipboard = () => typeof navigator !== "undefined" && !!navigator.clipboard?.readText;

/**
 * Create › Import from Instagram: the copied reel (when the clipboard may be read) or a pasted link.
 * `skipShortcode` is a reel that just failed: it is not offered again from the clipboard.
 */
export function ImportSheet({ open, onOpenChange, skipShortcode }: { open: boolean; onOpenChange: (open: boolean) => void; skipShortcode?: string | undefined }) {
  const navigate = useNavigate();
  const previewFn = useServerFn(previewInstagramReel);
  const [clip, setClip] = useState<ReelLink | null>(null);
  const [text, setText] = useState("");
  const typed = parseInstagramUrl(text);

  // Read the clipboard on open only where it is already allowed; elsewhere (iOS) the Paste button asks.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setText("");
    void (async () => {
      try {
        const permission = await navigator.permissions?.query({ name: "clipboard-read" as PermissionName });
        if (permission?.state !== "granted") return;
        const link = findInstagramLink(await navigator.clipboard.readText());
        if (alive && link && link.shortcode !== skipShortcode) setClip(link);
      } catch {
        /* no clipboard access: the field and Paste button remain */
      }
    })();
    return () => { alive = false; };
  }, [open, skipShortcode]);

  const preview = useQuery({
    queryKey: reelPreviewKey(clip?.shortcode ?? ""),
    queryFn: () => previewFn({ data: { url: clip?.url ?? "" } }),
    enabled: open && !!clip,
    staleTime: Infinity,
    retry: false,
  });
  const found = preview.data?.ok ? preview.data.preview : null;

  const paste = async () => {
    try {
      const copied = await navigator.clipboard.readText();
      const link = findInstagramLink(copied);
      if (link) { setClip(link); setText(""); }
      else newToast("No Instagram link copied yet");
    } catch {
      newToast("Couldn't read what you copied. Paste the link in the field.");
    }
  };
  const start = (link: ReelLink | null) => {
    if (!link) return;
    onOpenChange(false);
    void navigate({ to: "/import-reel", search: { url: link.url } });
  };

  return (
    <NewSheet open={open} onOpenChange={onOpenChange} title="Import from Instagram" subtitle="We'll turn the reel into a workout or meals you can save.">
      {clip && (
        <>
          <div className="imp-clip">
            {/* Imported before: the saved thumbnail, caption and creator. Otherwise the link alone; the reel is only fetched on Import. */}
            {found ? <ReelThumb path={found.thumbnailUrl} width={84} height={120} radius={14} play /> : <span className="imp-ig-tile" aria-hidden><Instagram size={24} /></span>}
            <div className="min-w-0 flex-1">
              <span className="imp-pill">Copied link</span>
              <strong>{found?.caption || shortReelUrl(clip)}</strong>
              {creatorCredit(found?.creator) && <small>{creatorCredit(found?.creator)}</small>}
            </div>
          </div>
          <NewSheetButton onClick={() => start(clip)}>Import this reel</NewSheetButton>
        </>
      )}
      <label htmlFor="imp-link" className="imp-field-label" style={clip ? undefined : { marginTop: 4 }}>{clip ? "Or paste a different link" : "Reel link"}</label>
      <div className="imp-field">
        <LinkIcon size={18} aria-hidden />
        <input
          id="imp-link"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="instagram.com/reel/…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") start(typed); }}
        />
        {clip
          ? <button type="button" disabled={!typed} onClick={() => start(typed)}>Import</button>
          : !text && canReadClipboard() && <button type="button" onClick={() => void paste()}>Paste</button>}
      </div>
      {!clip && <NewSheetButton disabled={!typed} onClick={() => start(typed)}>Import</NewSheetButton>}
      <p className="imp-hint">On Instagram, tap Share, then Copy link.</p>
    </NewSheet>
  );
}

/**
 * Opens the sheet for "Try a different reel" on whichever signed-in page the
 * member lands on after leaving the scanning screen. Lives in the signed-in
 * layout, so it is there whether or not that page shows the tab bar.
 */
export function ImportSheetOnRequest() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [open, setOpen] = useState(false);
  const [skip, setSkip] = useState<string | undefined>(undefined);
  useEffect(() => {
    const check = () => {
      // Still on the scanning screen: wait until the page under it is back.
      if (pathname === "/import-reel") return;
      const request = takeImportSheetRequest();
      if (!request) return;
      setSkip(request.skipShortcode ?? undefined);
      setOpen(true);
    };
    check();
    return onImportSheetRequest(check);
  }, [pathname]);
  return <ImportSheet open={open} onOpenChange={setOpen} skipShortcode={skip} />;
}
