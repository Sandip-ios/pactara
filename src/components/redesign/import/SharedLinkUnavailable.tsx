import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Link2Off } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { UNAVAILABLE_TITLE } from "@/lib/meal-share";
import { Wordmark } from "./PublicImport";
import "@/components/shared-link-page.css";

/** Whether this visitor is signed in; "unknown" until the browser has looked. */
export function useSignedIn(): "unknown" | "in" | "out" {
  const [auth, setAuth] = useState<"unknown" | "in" | "out">("unknown");
  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => alive && setAuth(data.session ? "in" : "out"));
    return () => { alive = false; };
  }, []);
  return auth;
}

/** A shared meal or import link that opens nothing: a wrong address, or a meal that was deleted. */
export function SharedLinkUnavailable() {
  const auth = useSignedIn();
  return (
    <div className="redesign-step3 shared-link-page imp-public fixed inset-0 overflow-y-auto" data-scroll-root>
      <header className="imp-public-head"><Wordmark /></header>
      <div className="flex flex-col items-center gap-4 px-6 pt-24 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[var(--new-orange-soft)] text-[var(--new-orange-icon)]" aria-hidden><Link2Off size={28} /></span>
        <h1 className="text-[22px] font-extrabold leading-tight">{UNAVAILABLE_TITLE}</h1>
        <p className="text-[15px] text-[var(--new-muted)]">Ask whoever sent it for a new link.</p>
        {auth !== "unknown" && <Link to={auth === "in" ? "/home" : "/signup"} className="imp-primary mt-2 max-w-[340px]">{auth === "in" ? "Go to Home" : "Join free"}</Link>}
      </div>
    </div>
  );
}
