import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { pendingTabRoot, TAB_PENDING_DELAY_MS, type PendingTabRoot } from "@/lib/tab-pending";
import { CrewsScreenSkeleton } from "./CrewsShell";
import { OwnProfileSkeleton } from "./ProfileShell";

/**
 * New version: a tapped Crews or Profile tab shows its own loading state while
 * its code or data is still arriving, instead of leaving the old screen up.
 * Lives in the app layout, so it needs nothing from the tab's own code.
 */
export function PendingTabScreen() {
  const target = useRouterState({
    select: (s) => pendingTabRoot({ target: s.location.pathname, shown: s.resolvedLocation?.pathname, version: "new" }),
  });
  const [shown, setShown] = useState<PendingTabRoot | null>(null);
  useEffect(() => {
    if (!target) { setShown(null); return; }
    const timer = window.setTimeout(() => setShown(target), TAB_PENDING_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [target]);
  if (!target || shown !== target) return null;
  return target === "/crews" ? <CrewsScreenSkeleton /> : <OwnProfileSkeleton />;
}
