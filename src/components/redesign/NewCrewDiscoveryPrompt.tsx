import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { claimCrewDiscoveryPrompt, type CrewDiscoveryPrompt } from '@/lib/crew-onboarding.functions';
import { saveCrewSettings } from '@/lib/crew-management.functions';
import { NewSheet, NewSheetButton } from './NewSheet';
import { newToastApi as toast } from './new-toast';

export function NewCrewDiscoveryPrompt({ groupId }: { groupId: string }) {
  const claim = useServerFn(claimCrewDiscoveryPrompt);
  const save = useServerFn(saveCrewSettings);
  const queryClient = useQueryClient();
  const pending = useRef<Promise<CrewDiscoveryPrompt> | null>(null);
  const [prompt, setPrompt] = useState<CrewDiscoveryPrompt | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    // The atomic claim remembers presentation, including swipe-away. Keep the
    // promise across StrictMode effect replay so the successful claim isn't lost.
    pending.current ??= claim({ data: { groupId } });
    void pending.current.then(result => {
      if (live && result.show) { setPrompt(result); setOpen(true); }
    }).catch(() => { /* No claim was saved; a later visit can retry. */ });
    return () => { live = false; };
  }, [claim, groupId]);
  const enable = async () => {
    if (!prompt?.name || busy) return;
    setBusy(true);
    try {
      await save({ data: { groupId, name: prompt.name, about: prompt.about ?? null, discoverable: true } });
      setOpen(false);
      toast.success(`${prompt.name} can now be found.`);
      await Promise.all([['crew-management', groupId], ['find-crews'], ['signup-crews']].map(queryKey => queryClient.invalidateQueries({ queryKey })));
    } catch (error) { toast.error(error instanceof Error ? error.message : "Couldn't save. Try again."); }
    finally { setBusy(false); }
  };
  return <CrewDiscoveryPromptSheet open={open} onOpenChange={setOpen} name={prompt?.name ?? 'Crew'} busy={busy} onEnable={() => void enable()} />;
}

export function CrewDiscoveryPromptSheet({ open, onOpenChange, name, busy, onEnable }: { open: boolean; onOpenChange: (open: boolean) => void; name: string; busy: boolean; onEnable: () => void }) {
  return <NewSheet open={open} onOpenChange={onOpenChange} title={`Let people find ${name}?`} hideTitle childrenClassName="text-left">
    <span aria-hidden className="mb-5 mt-2 flex h-14 w-14 items-center justify-center rounded-[16px] bg-[var(--new-soft)] text-[30px]">🔎</span>
    <h2 className="text-[24px] font-extrabold leading-[1.2] text-[var(--new-ink)]">Let people find {name}?</h2>
    <p className="mt-4 text-[16px] leading-[1.45] text-[var(--new-muted)]">New members on Pactara are looking for a crew to keep them going.</p>
    <ul className="mb-6 mt-4 list-disc space-y-2 pl-[18px] text-[15px] leading-[1.45] text-[var(--new-muted)]">
      <li>People see its name, what it's about and members' first names.</li>
      <li>They ask to join. You decide who gets in.</li>
      <li>Check-ins, posts and chat stay members only.</li>
    </ul>
    <NewSheetButton disabled={busy} className="h-auto min-h-[52px] whitespace-normal py-3" onClick={onEnable}>Let people find {name}</NewSheetButton>
    <Button variant="ghost" className="mt-[10px] h-12 w-full text-[16px] font-semibold text-[var(--new-muted)] hover:bg-transparent hover:text-[var(--new-muted)]" onClick={() => onOpenChange(false)}>Keep it private</Button>
  </NewSheet>;
}