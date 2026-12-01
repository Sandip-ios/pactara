import { useEffect, useRef } from "react";
import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useVersionToast } from "@/components/redesign/new-toast";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { ACTIVITY_UNAVAILABLE, type ActivityDeepLinkKind } from "@/lib/activity-deeplink";
import { resolveActivityDeepLink } from "@/lib/activity-deeplink.functions";
import { beginNewCheckIn } from "@/lib/redesign-checkin";

export const Route = createFileRoute("/_authenticated/activity/open")({
  validateSearch: (search: Record<string, unknown>) => ({
    kind: typeof search["kind"] === "string" ? search["kind"] : "",
    group: typeof search["group"] === "string" ? search["group"] : undefined,
    post: typeof search["post"] === "string" ? search["post"] : undefined,
    comment: typeof search["comment"] === "string" ? search["comment"] : undefined,
    actor: typeof search["actor"] === "string" ? search["actor"] : undefined,
    request: typeof search["request"] === "string" ? search["request"] : undefined,
    checkin: typeof search["checkin"] === "string" ? search["checkin"] : undefined,
  }),
  head: () => ({ meta: [
    { title: "Open Activity · Pactara" },
    { name: "description", content: "Open the exact Pactara Activity destination." },
    { property: "og:title", content: "Open Activity · Pactara" },
    { property: "og:description", content: "Open the exact Pactara Activity destination." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ActivityOpenRoute,
});

function ActivityOpenRoute() {
  const version = useAppVersion();
  const toast = useVersionToast();
  const prefs = useAppPrefs();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const resolve = useServerFn(resolveActivityDeepLink);
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const handledRef = useRef<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const { kind, group, post, comment, actor, request, checkin } = search;
  const linkKey = JSON.stringify([kind, group, post, comment, actor, request, checkin]);

  useEffect(() => {
    if (!prefs.isSuccess || version !== "new") return;
    if (handledRef.current === linkKey) return;
    handledRef.current = linkKey;
    const fail = () => {
      if (!mountedRef.current) return;
      toastRef.current.error(ACTIVITY_UNAVAILABLE);
      void navigateRef.current({ to: "/activity", replace: true });
    };
    void resolveRef.current({ data: {
      kind: kind as ActivityDeepLinkKind,
      groupId: group,
      postId: post,
      commentId: comment,
      actorId: actor,
      requestId: request,
      checkInId: checkin,
    } }).then(destination => {
      if (!mountedRef.current) return;
      if (destination.checkInGroupId) {
        beginNewCheckIn(destination.checkInGroupId, null, false);
        void navigateRef.current({ href: `/check-in?group=${destination.checkInGroupId}`, replace: true });
        return;
      }
      if (destination.href) {
        void navigateRef.current({ href: destination.href, replace: true });
        return;
      }
      fail();
    }).catch(fail);
    // linkKey captures every id below; the refs hold the latest callbacks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey, prefs.isSuccess, version]);

  if (prefs.isSuccess && version === "classic") return <Navigate to="/notifications" replace />;
  return <div className="redesign-step3 fixed inset-0 bg-[var(--new-bg)]" aria-label="Opening Activity" />;
}
