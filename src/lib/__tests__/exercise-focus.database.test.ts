import { describe, expect, it } from 'vitest';
import { ANGLES } from '../muscle-angles';

const base = 'http://127.0.0.1:8001';
const key = () => { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft auth credentials unavailable'); return k; };
async function rows<T>(path: string): Promise<T[]> {
  const r = await fetch(`${base}/rest/v1/${path}`, { headers: { apikey: key(), Authorization: `Bearer ${key()}` } });
  if (!r.ok) throw new Error(`Draft request failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as T[];
}
/** Pactara workout moves that are full-body on purpose: no single angle. */
const NO_CLEAR_ANGLE = new Set(['bear-crawl', 'thruster']);

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('Exercise focus tags', () => {
  it('tags every strength exercise in a Pactara workout with a known angle', async () => {
    const feed = await rows<{ exercises: { exerciseId: string }[] }>('shared_workouts?select=exercises&pactara_key=not.is.null');
    const ids = [...new Set(feed.flatMap((w) => (Array.isArray(w.exercises) ? w.exercises : []).map((i) => i.exerciseId)))];
    const keys = new Set(ANGLES.map((a) => a.key));
    for (let i = 0; i < ids.length; i += 100) {
      const ex = await rows<{ id: string; focus: string | null; category: string }>(`exercises?select=id,focus,category&owner_id=is.null&id=in.(${ids.slice(i, i + 100).join(',')})`);
      for (const e of ex) {
        if (e.category !== 'strength' || NO_CLEAR_ANGLE.has(e.id)) continue;
        expect(e.focus, e.id).not.toBeNull();
        expect(keys.has(e.focus!), e.id).toBe(true);
      }
    }
  });

  it('has the three lower-trap Y raises with start and finish images', async () => {
    const ex = await rows<{ id: string; focus: string; image_start: string; image_peak: string }>('exercises?select=id,focus,image_start,image_peak&id=in.(prone-y-raise,incline-dumbbell-y-raise,cable-y-raise)');
    expect(ex).toHaveLength(3);
    for (const e of ex) {
      expect(e.focus).toBe('traps_lower');
      expect(e.image_start && e.image_peak).toBeTruthy();
    }
  });
});
