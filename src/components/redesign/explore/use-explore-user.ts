import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** The signed-in member, once known, and again whenever the account changes. */
export function useExploreUserId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      setId(session?.user.id ?? null),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return id;
}
