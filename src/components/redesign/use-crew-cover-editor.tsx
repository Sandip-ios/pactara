import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { LoaderCircle } from 'lucide-react';
import { setCrewCover, removeCrewCover } from '@/lib/crew-cover.functions';
import { resizeCrewCover } from '@/lib/crew-cover';
import { pickFromNativeLibrary } from '@/lib/media-picker';
import { NewConfirm } from './NewConfirm';
import { newToastApi as toast } from './new-toast';

/** Pick, upload, retry and remove a crew cover; shared by the crew page and its not-joined preview. */
export function useCrewCoverEditor(groupId: string, canManageCover: boolean) {
  const qc = useQueryClient();
  const save = useServerFn(setCrewCover), remove = useServerFn(removeCrewCover);
  const input = useRef<HTMLInputElement>(null), pendingPhoto = useRef<Blob | null>(null), uploading = useRef(false);
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [error, setError] = useState<string | null>(null);
  const refresh = () => Promise.all(['crew-cover', 'find-crews', 'signup-crews', 'crew-join-overview', 'crew-preview'].map(key => qc.invalidateQueries({ queryKey: [key] })));
  const upload = async (file: Blob) => {
    if (uploading.current || !canManageCover) return;
    pendingPhoto.current = file;
    uploading.current = true; setBusy(true);
    try {
      const jpeg = await resizeCrewCover(file);
      const data = new FormData(); data.set('groupId', groupId); data.set('file', jpeg, 'cover.jpg');
      await save({ data });
      pendingPhoto.current = null;
      await refresh(); toast.success('Crew cover updated');
    } catch {
      toast.error("Couldn't upload your cover. Your old one is still up.", { action: { label: 'Retry', onClick: () => { const photo = pendingPhoto.current; if (photo) void upload(photo); } } });
    } finally { uploading.current = false; setBusy(false); }
  };
  const pick = async () => { if (busy) return; const files = await pickFromNativeLibrary(1).catch(() => null); if (files === null) input.current?.click(); else if (files[0]) await upload(files[0].blob); };
  return {
    busy,
    pick: () => void pick(),
    remove: () => { setError(null); setConfirm(true); },
    overlay: busy && uploading.current ? <div className="new-crew-cover-upload" role="status"><LoaderCircle size={20} className="motion-safe:animate-spin" /><span>Uploading cover…</span></div> : null,
    controls: <>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
      <NewConfirm open={confirm} onOpenChange={setConfirm} title="Remove crew cover?" subtitle="Your crew will use the purple cover instead." action="Remove cover" busy={busy} error={error} onConfirm={async () => { if (!canManageCover) return; setBusy(true); try { await remove({ data: { groupId } }); await refresh(); setConfirm(false); toast.success('Crew cover removed'); } catch { setError("Couldn't remove the cover. Try again."); } finally { setBusy(false); } }} />
    </>,
  };
}
