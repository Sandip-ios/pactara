import { useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { ImagePlus, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdmin } from '@/lib/admin/context';
import { CARNIVAL_COVERS, type CarnivalCoverResult } from '@/lib/admin/carnival-covers';
import { applyCarnivalCover } from '@/lib/admin/carnival-covers.functions';

// Bundled originals intentionally stay out of migrations, example data and public/.
const images = import.meta.glob<string>('/src/assets/carnival-covers/*.jpg', { eager: true, query: '?url', import: 'default' });

export function ApplyCarnivalCovers() {
  const { dashboardKey } = useAdmin();
  const apply = useServerFn(applyCarnivalCover);
  const qc = useQueryClient();
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<CarnivalCoverResult[]>([]);

  async function run() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setResults([]);
    try {
      for (const cover of CARNIVAL_COVERS) {
        let result: CarnivalCoverResult;
        try {
          const url = images[`/src/assets/carnival-covers/carnival-ready-${cover.key}-cover.jpg`];
          if (!url) throw new Error('Bundled cover not found.');
          const response = await fetch(url);
          if (!response.ok) throw new Error('Could not load the bundled cover.');
          const bytes = await response.arrayBuffer();
          const form = new FormData();
          form.set('key', dashboardKey);
          form.set('coverKey', cover.key);
          form.set('file', new Blob([bytes], { type: 'image/jpeg' }), `carnival-ready-${cover.key}-cover.jpg`);
          result = await apply({ data: form });
        } catch (error) {
          result = { name: cover.name, status: 'error', detail: error instanceof Error ? error.message : 'Could not apply this cover.' };
        }
        setResults(previous => [...previous, result]);
        if (result.status === 'applied') {
          await Promise.all(['crew-cover', 'find-crews', 'signup-crews', 'crew-join-overview', 'crew-preview', 'founder-analytics']
            .map(key => qc.invalidateQueries({ queryKey: [key] })));
        }
      }
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return <section className="space-y-3 border-y border-border py-5">
    <Button disabled={busy} onClick={() => void run()}>
      {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
      Apply carnival covers
    </Button>
    {busy && <p role="status" className="text-sm text-muted-foreground">{results.length} of 17 checked</p>}
    {!!results.length && <ul aria-live="polite" className="space-y-2 text-sm">{results.map(result => <li key={result.name} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
      <span className="font-semibold">{result.name}</span>
      <span className="text-muted-foreground">{result.status}{result.detail ? `: ${result.detail}` : ''}</span>
    </li>)}</ul>}
  </section>;
}