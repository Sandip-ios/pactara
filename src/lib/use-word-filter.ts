import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { buildWordFilter } from "./word-filter";

/** Instant client-side check; the database triggers still decide. */
export function useWordFilter() {
  const { data } = useQuery({
    queryKey: ["blocked-terms"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_blocked_terms");
      if (error) return [] as string[];
      return (data ?? []) as string[];
    },
    staleTime: Infinity,
    gcTime: Infinity,
  });
  return useMemo(() => buildWordFilter(data ?? []), [data]);
}
