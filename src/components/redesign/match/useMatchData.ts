import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getMatchHistory, getMatchSetup } from "@/lib/match.functions";

export const MATCH_SETUP_KEY = ["match-setup"] as const;
export const MATCH_HISTORY_KEY = ["match-history"] as const;

export function useMatchSetup() {
  const fn = useServerFn(getMatchSetup);
  return useQuery({ queryKey: MATCH_SETUP_KEY, queryFn: () => fn(), staleTime: 5 * 60_000 });
}
export function useMatchHistory() {
  const fn = useServerFn(getMatchHistory);
  return useQuery({ queryKey: MATCH_HISTORY_KEY, queryFn: () => fn(), staleTime: 60_000 });
}
export function useUserId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setId(data.session?.user.id ?? null));
  }, []);
  return id;
}
/** The member's local yyyy-mm-dd. */
export function localDay(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
