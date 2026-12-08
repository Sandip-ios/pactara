import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const scalar = (query: string) => execFileSync('psql', ['-X', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' }).trim();

/** Read-only checks: no fixture users, crews, requests or visibility writes. */
describe.skipIf(!process.env['PGHOST'])('crew discovery prompt persistence', () => {
  it('has nullable, default-free per-crew prompt memory', () => {
    expect(scalar("SELECT is_nullable || ':' || coalesce(column_default, 'none') FROM information_schema.columns WHERE table_schema='public' AND table_name='groups' AND column_name='discovery_prompt_seen_at'")).toBe('YES:none');
  });
  it('allows authenticated claims but not anonymous claims', () => {
    expect(scalar("SELECT has_function_privilege('authenticated','public.claim_crew_discovery_prompt(uuid)','execute') AND NOT has_function_privilege('anon','public.claim_crew_discovery_prompt(uuid)','execute')")).toBe('t');
  });
  it('checks the current new-version owner and all crew eligibility rules under a lock', () => {
    const source = scalar("SELECT prosrc FROM pg_proc WHERE oid='public.claim_crew_discovery_prompt(uuid)'::regprocedure");
    for (const rule of ['FOR UPDATE', 'g.owner_id IS DISTINCT FROM u', 'g.ended_at IS NOT NULL', "g.kind <> 'group'", 'g.discoverable', 'g.discovery_prompt_seen_at IS NOT NULL', 'public.is_new_version_user(u)', 'count(*) FROM public.group_members', '<= 1']) expect(source).toContain(rule);
  });
  it('claims only seen state and never changes discoverable', () => {
    const source = scalar("SELECT prosrc FROM pg_proc WHERE oid='public.claim_crew_discovery_prompt(uuid)'::regprocedure");
    expect(source.match(/UPDATE public\.groups[\s\S]*?;/)?.[0]).toBe('UPDATE public.groups SET discovery_prompt_seen_at = now() WHERE id = g.id;');
  });
});