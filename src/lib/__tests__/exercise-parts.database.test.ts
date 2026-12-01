import { describe, expect, it } from 'vitest';
import { PARTS } from '../muscle-parts';

const base = 'http://127.0.0.1:8001';
const key = () => { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft auth credentials unavailable'); return k; };
async function rows<T>(path: string): Promise<T[]> {
  const r = await fetch(`${base}/rest/v1/${path}`, { headers: { apikey: key(), Authorization: `Bearer ${key()}` } });
  if (!r.ok) throw new Error(`Draft request failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as T[];
}

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('Exercise muscle parts', () => {
  it('uses only known part keys', async () => {
    const keys = new Set(PARTS.map((p) => p.key));
    const ex = await rows<{ id: string; parts: string[] }>('exercises?select=id,parts&owner_id=is.null&parts=neq.{}');
    for (const e of ex) for (const k of e.parts) expect(keys.has(k), `${e.id}: ${k}`).toBe(true);
  });
  it('tags the examples with every part they clearly train', async () => {
    const ex = await rows<{ id: string; parts: string[] }>('exercises?select=id,parts&id=in.(hammer-curl,face-pull,deadlift,romanian-deadlift,dumbbell-farmers-walk,prone-y-raise)');
    const by = new Map(ex.map((e) => [e.id, e.parts]));
    if (!by.size) return;
    expect(by.get('hammer-curl')).toEqual(expect.arrayContaining(['biceps_brachialis', 'biceps_brachioradialis']));
    expect(by.get('face-pull')).toEqual(expect.arrayContaining(['delts_rear', 'traps_lower']));
    expect(by.get('deadlift')).toEqual(expect.arrayContaining(['back_lower', 'traps_upper', 'hamstrings_hinge', 'glutes_max']));
    expect(by.get('romanian-deadlift')?.sort()).toEqual(['glutes_max', 'hamstrings_hinge']);
    expect(by.get('dumbbell-farmers-walk')).toEqual(expect.arrayContaining(['traps_upper', 'forearms_grip']));
    expect(by.get('prone-y-raise')).toEqual(['traps_lower']);
  });
});
