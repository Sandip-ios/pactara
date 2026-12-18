import { useCallback } from "react";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { postBackTarget, postOrigin } from "@/lib/post-back";

/** The current screen, as the `from` a link into a post carries. */
export function usePostOrigin(): string | null {
  return useRouterState({ select: (s) => postOrigin(s.location.pathname, s.location.searchStr) });
}

/** Back on a post page: history when there is one, else where it was opened, else Home. */
export function usePostBack(): () => void {
  const router = useRouter();
  const navigate = useNavigate();
  const from = useRouterState({ select: (s) => new URLSearchParams(s.location.searchStr).get("from") });
  return useCallback(() => {
    const target = postBackTarget({ canGoBack: router.history.canGoBack(), from });
    if (target.kind === "history") router.history.back();
    else void navigate({ href: target.href, replace: true });
  }, [router, navigate, from]);
}
