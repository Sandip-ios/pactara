import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ChevronRight, Flame, Globe, Lock, UserPlus, Users, Video } from "lucide-react";
import { joinGroupById } from "@/lib/groups.functions";
import { getCrewInvitePage } from "@/lib/crew-invite-page.functions";
import { clipLength, daysToGoLabel, inviteJoinTile, inviteMode, inviteShareText, inviteSteps, type CrewInvitePage } from "@/lib/crew-invite-page";
import { getInviteContext, getInviteGroup } from "@/lib/invite.functions";
import { decideInviteResolution, type InviteResolution } from "@/lib/invite-resolver";
import { trackInvite } from "@/lib/invite-analytics";
import { supabase } from "@/integrations/supabase/client";
import { isNative } from "@/lib/native";
import { setPendingInvite, clearPendingInvite, rememberSavedInvite } from "@/lib/pending-invite";
import { recordDeferredInvite } from "@/lib/deferred-invite";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { getCrewPreview } from "@/lib/crew-join.functions";
import { afterInviteJoin, inviteDestination, markInviteJoined, type InviteDestination } from "@/lib/invite-route";



const PURPLE = "#6D28D9";
const PURPLE_SOFT = "#EDE7FB";
const BG = "#F3F1ED";
const TEXT = "#1C1917";
const TEXT_MUTED = "#6B6660";
const FONT = "Inter, system-ui, sans-serif";
const BRAND_GRADIENT = "linear-gradient(135deg, #6D28D9 0%, #A21CAF 55%, #EC4899 100%)";

export const Route = createFileRoute("/join/$groupId")({
  component: JoinPage,
  // `via` = partner link slug (/r/<slug>), `from` = the member who shared the link.
  validateSearch: (search: Record<string, unknown>): { via?: string; from?: string } => {
    const via = typeof search["via"] === "string" ? search["via"].slice(0, 40) : "";
    const from = typeof search["from"] === "string" ? search["from"].slice(0, 40) : "";
    return { ...(via ? { via } : {}), ...(from ? { from } : {}) };
  },
  loaderDeps: ({ search }) => ({ via: search.via, from: search.from }),
  // Never throws: a missing crew or a failed read falls through to the invite
  // resolver below, which owns the "no longer available" screens.
  loader: async ({ params, deps }): Promise<CrewInvitePage | null> => {
    try {
      return await getCrewInvitePage({
        data: { groupId: params.groupId, ...(deps.via ? { via: deps.via } : {}), ...(deps.from ? { from: deps.from } : {}) },
      });
    } catch {
      return null;
    }
  },
  head: ({ params, loaderData }) => {
    const ogImage = `https://pactara.lovable.app/api/public/og/invite/${params.groupId}`;
    const url = `https://pactara.lovable.app/join/${params.groupId}`;
    const { title, description } = inviteShareText(loaderData?.name, loaderData?.about);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { property: "og:image", content: ogImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },

  errorComponent: ({ error }) => (
    <div className="min-h-[100dvh] flex items-center justify-center px-6 text-center" style={{ background: BG }}>
      <div>
        <div className="text-[18px] font-bold mb-2">This invite isn't available</div>
        <div className="text-[14px] text-neutral-500">{(error as Error).message}</div>
      </div>
    </div>
  ),
  notFoundComponent: () => (
    <div className="min-h-[100dvh] flex items-center justify-center" style={{ background: BG }}>
      <div className="text-[16px]">Invite not found.</div>
    </div>
  ),
});

const APP_STORE_URL = "https://apps.apple.com/us/app/pactara/id6779681656";

function JoinPage() {
  const { groupId } = Route.useParams();
  const page = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // "native" = inside the Pactara app, "ios"/"android" = mobile browser
  // (the app may or may not be installed), "web" = desktop browser.
  const [surface, setSurface] = useState<"native" | "ios" | "android" | "web">("web");
  const [surfaceReady, setSurfaceReady] = useState(false);

  useEffect(() => {
    setSurfaceReady(true);
    if (isNative()) {
      setSurface("native");
      return;
    }
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    if (/iPhone|iPad|iPod/i.test(ua)) setSurface("ios");
    else if (/Android/i.test(ua)) setSurface("android");
    else setSurface("web");
  }, []);

  const join = useServerFn(joinGroupById);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data: s }) => {
      if (!mounted) return;
      setIsSignedIn(!!s.session);
      setAuthReady(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const isMobileWeb = surface === "ios" || surface === "android";

  // ---- Central invite resolution -------------------------------------------
  const fetchInviteContext = useServerFn(getInviteContext);
  const fetchInviteGroup = useServerFn(getInviteGroup);

  const { data: ctx, isError: ctxError } = useQuery({
    queryKey: ["invite-context", groupId, isSignedIn],
    enabled: authReady,
    // A flaky network call must never be mistaken for "group no longer active".
    retry: 3,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    queryFn: async () => {
      if (isSignedIn) return await fetchInviteContext({ data: { groupId } });
      const { group } = await fetchInviteGroup({ data: { groupId } });
      return { group, isMember: false, membershipId: null, profileComplete: false };
    },
  });

  const resolution: InviteResolution | null = ctx && !ctxError
    ? decideInviteResolution({
        groupId,
        group: ctx.group,
        isAuthenticated: isSignedIn,
        isMember: ctx.isMember,
        profileComplete: ctx.profileComplete,
      })
    : null;

  // ---- Classic or new screens ------------------------------------------------
  // Same version check as the rest of the app; only asked once signed in.
  const prefs = useAppPrefs(authReady && isSignedIn);
  const version = useAppVersion(authReady && isSignedIn);
  const versionKnown = authReady && (!isSignedIn || prefs.isSuccess || prefs.isError);
  const needsJoin = resolution === "JOIN_REQUIRED" || resolution === "GROUP_FULL";
  const isPublicCrew = ctx?.group?.isPublic === true;
  // Can the new not-joined view show this private crew to this person?
  const fetchCrewPreview = useServerFn(getCrewPreview);
  const findableQuery = useQuery({
    queryKey: ["crew-preview", groupId],
    enabled: versionKnown && version === "new" && isSignedIn && needsJoin && !isPublicCrew && surfaceReady && !isMobileWeb,
    queryFn: () => fetchCrewPreview({ data: { groupId } }),
    staleTime: 15_000,
  });
  const findable = findableQuery.isSuccess ? !!findableQuery.data.crew : findableQuery.isError ? false : null;
  const dest: InviteDestination | null = resolution && versionKnown && surfaceReady
    ? inviteDestination({ version, resolution, isSignedIn, isMobileWeb, isPublic: isPublicCrew, findable })
    : null;

  useEffect(() => {
    if (!dest) return;
    if (resolution === "ALREADY_MEMBER") {
      trackInvite("invite_redirected_to_existing_group", { group_id: groupId });
      navigate({ to: dest === "crew" ? "/crews/$groupId" : "/groups/$groupId", params: { groupId }, replace: true });
    } else if (dest === "preview") {
      // Delivered to the new not-joined view; don't replay the invite on later launches.
      clearPendingInvite();
      navigate({ to: "/crews/$groupId/preview", params: { groupId }, replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dest, resolution, groupId]);

  useEffect(() => {
    trackInvite("invite_link_opened", { group_id: groupId, app_install_state: surface });
  }, [groupId, surface]);

  // Already a member (e.g. a replayed deferred deep link after a reinstall):
  // never show a join CTA — go straight to the group.
  useEffect(() => {
    if (!resolution) return;
    trackInvite("invite_resolved", {
      group_id: groupId,
      invite_status: resolution,
      membership_exists: !!ctx?.isMember,
      auth_state: isSignedIn ? "authenticated" : "anonymous",
      app_install_state: surface,
    });
    if (resolution === "ALREADY_MEMBER") {
      trackInvite("invite_resolution_already_member", { group_id: groupId });
      clearPendingInvite();
      if (typeof localStorage !== "undefined") localStorage.setItem("active-group-id", groupId);
    } else if (resolution === "PROFILE_SETUP_REQUIRED") {
      setPendingInvite(groupId);
      navigate({ to: "/signup", replace: true });
    } else if (resolution === "GROUP_UNAVAILABLE" || resolution === "INVITE_INVALID") {
      // Dead invite: forget it so it can never be replayed on a later launch.
      clearPendingInvite();
      if (isSignedIn) navigate({ to: "/home", replace: true });
    } else if (resolution === "JOIN_REQUIRED") {
      trackInvite("invite_resolution_join_required", { group_id: groupId });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolution, groupId]);

  const handOffToApp = (fallbackToStore: boolean, viaGesture = false) => {
    setPendingInvite(groupId);
    const scheme = `pactara://join/${groupId}`;

    let fallbackTimer: number | undefined;

    const cleanup = () => {
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      window.removeEventListener("pagehide", cleanup);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
    const onVisibilityChange = () => {
      if (document.hidden) cleanup();
    };

    window.addEventListener("pagehide", cleanup, { once: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (viaGesture) {
      // Inside a user gesture, a top-level navigation to the custom scheme is
      // the most reliable way to reach the installed app (iframes are blocked
      // in several in-app browsers). If the app isn't installed, iOS shows
      // nothing and the timer below sends them to the App Store.
      window.location.href = scheme;
    } else {
      // On load, Safari (iOS 14+) ignores custom-scheme navigations made from a
      // hidden iframe, so the only handoff that actually fires is a top-level
      // one. The `pactara` URL scheme is registered in the shipped app, so this
      // opens the app when installed and is a silent no-op otherwise.
      window.location.href = scheme;
    }


    if (fallbackToStore) {
      fallbackTimer = window.setTimeout(() => {
        cleanup();
        window.location.assign(APP_STORE_URL);
      }, 1600);
    } else {
      window.setTimeout(cleanup, 2000);
    }
  };

  const openInApp = () => {
    handOffToApp(true, true);
  };

  // Universal Links can silently fail (link opened from an in-app browser, a
  // wrapped/redirected URL, or Safari already sitting on this domain). When we
  // land in a mobile browser, immediately try to hand the invite to the
  // installed app. No App Store fallback here — that stays on the button so we
  // never yank someone off the page who doesn't have the app.
  useEffect(() => {
    if (surface !== "ios" && surface !== "android") return;
    // Record the invite server-side against this device's network fingerprint
    // so a fresh install can open the join screen without tapping the link
    // again (deferred deep link).
    void recordDeferredInvite(groupId);
    const t = window.setTimeout(() => handOffToApp(false), 250);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface, groupId]);

  const handleJoin = async () => {
    if (joining) return;
    setError(null);
    // Mobile browser: the invite belongs in the app. Try to hand off to the
    // installed app first; if nothing takes over, remember the invite (server
    // side + clipboard) and send them to the App Store so a fresh install can
    // pick it up automatically.
    if (isMobileWeb) {
      setPendingInvite(groupId);
      void recordDeferredInvite(groupId);
      try {
        await navigator.clipboard?.writeText(`https://pactara.lovable.app/join/${groupId}`);
      } catch {
        // clipboard unavailable — the user can tap the link again after install
      }
      handOffToApp(true, true);
      return;
    }


    if (!isSignedIn) {
      setPendingInvite(groupId);
      navigate({ to: "/signup" });
      return;
    }

    // Already a member — the resolver redirect handles it, but make the CTA
    // safe too (never a dead button).
    if (resolution === "ALREADY_MEMBER" || (ctx?.group?.active && ctx.isMember)) {
      clearPendingInvite();
      navigate({ to: version === "new" ? "/crews/$groupId" : "/groups/$groupId", params: { groupId }, replace: true });
      return;
    }

    try {
      setJoining(true);
      trackInvite("invite_join_started", { group_id: groupId });
      const res = await join({ data: { groupId } });
      clearPendingInvite();
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("active-group-id", groupId);
      }
      if (res?.status === "already_member") {
        trackInvite("invite_join_already_member", { group_id: groupId });
      } else {
        trackInvite("invite_join_completed", { group_id: groupId });
      }

      router.invalidate();
      // "joined" and "already_member" are both success — both open the group.
      const next = afterInviteJoin({
        version,
        alreadyMember: res?.status === "already_member",
        isPublic: res?.isPublic === true,
      });
      // New version, private crew: goal and pact first, then the new crew page.
      if (next === "goal" && version === "new") markInviteJoined(groupId);
      navigate(
        next === "crew"
          ? { to: "/crews/$groupId", params: { groupId }, replace: true }
          : next === "classic-crew"
            ? { to: "/groups/$groupId", params: { groupId }, replace: true }
            : { to: "/goal/$groupId", params: { groupId } },
      );
    } catch (e) {
      const message = e instanceof Error ? e.message : "Couldn't join the crew";
      trackInvite("invite_join_failed", { group_id: groupId, error_code: message });
      setError(message);
      setJoining(false);
    }
  };

  const groupName = page?.name ?? ctx?.group?.name ?? "this crew";
  const isMember = resolution === "ALREADY_MEMBER" || !!(ctx?.group?.active && ctx.isMember);

  // Signed in, in the app or on desktop: show nothing until we know which
  // version's screen to open, so new-version members never see the classic page.
  const holding = isSignedIn && !isMobileWeb && !ctxError && (
    !versionKnown || (version === "new" && (!dest || dest === "wait" || dest === "preview" || dest === "crew"))
  );
  if (holding) return <div className="min-h-[100dvh] w-full" style={{ background: BG }} aria-busy="true" />;

  if (resolution === "ALREADY_MEMBER") {
    return (
      <StatusScreen
        title="You're already in"
        text={`You're already a member of ${groupName}.`}
        ctaLabel="Open the crew"
        onCta={() => navigate({ to: version === "new" ? "/crews/$groupId" : "/groups/$groupId", params: { groupId }, replace: true })}
      />
    );
  }

  if (resolution === "INVITE_INVALID") {
    return (
      <StatusScreen
        title="This invite is no longer available"
        text="The link may have expired or been revoked."
        ctaLabel="Go to Pactara"
        onCta={() => navigate({ to: "/" })}
      />
    );
  }

  if (resolution === "GROUP_UNAVAILABLE") {
    return (
      <StatusScreen
        title="This crew is no longer active"
        text="Ask whoever invited you for a new invite."
        ctaLabel="Go to Home"
        onCta={() => navigate({ to: isSignedIn ? "/home" : "/" })}
      />
    );
  }

  if (resolution === "GROUP_FULL" && !isMobileWeb) {
    return (
      <StatusScreen
        title="This crew is full"
        text={`${groupName} has reached its member limit of 8 people, so no one else can join right now.`}
        ctaLabel={isSignedIn ? "Go to Home" : "Go to Pactara"}
        onCta={() => navigate({ to: isSignedIn ? "/home" : "/" })}
      />
    );
  }

  const mode = page?.mode ?? inviteMode(ctx?.group?.isPublic ? "Public" : "Invite only");
  const access = page?.access ?? (ctx?.group?.isPublic ? { label: "Public crew", icon: "globe" as const } : null);
  const AccessIcon = access?.icon === "globe" ? Globe : access?.icon === "user-plus" ? UserPlus : Lock;
  const joinTile = inviteJoinTile(mode);
  const steps = inviteSteps(mode);
  const memberCount = page?.memberCount ?? ctx?.group?.memberCount ?? null;
  const stepIcons = [
    { bg: PURPLE_SOFT, icon: <Users size={17} color={PURPLE} strokeWidth={2.4} /> },
    { bg: "#DCFCE7", icon: <Video size={17} color="#15803D" strokeWidth={2.4} /> },
    { bg: "#FFEDD5", icon: <Flame size={17} color="#EA580C" strokeWidth={2.4} /> },
  ];

  return (
    <div className="min-h-[100dvh] w-full" style={{ background: BG, fontFamily: FONT, color: TEXT }}>
      <div className="mx-auto w-full max-w-[520px] pb-[152px]">
        {/* Hero */}
        <header className="relative h-[430px] overflow-hidden" style={{ background: BRAND_GRADIENT }}>
          {page?.coverUrl && (
            <img
              src={page.coverUrl}
              alt=""
              fetchPriority="high"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          {page?.coverUrl && (
            <div className="absolute inset-x-0 top-0 h-[110px]" style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 100%)" }} />
          )}
          <div
            className="absolute inset-x-0 bottom-0 h-[60%]"
            style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.86) 0%, rgba(0,0,0,0.55) 45%, rgba(0,0,0,0) 100%)" }}
          />

          <div className="absolute inset-x-0 top-0 px-4 pt-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="h-9 w-9 shrink-0 rounded-[11px] bg-white flex items-center justify-center text-[20px] font-black"
                style={{ color: PURPLE }}
                aria-hidden="true"
              >
                P
              </div>
              <div className="text-[20px] font-black tracking-tight text-white">Pactara</div>
            </div>
            {access && (
              <div
                className="shrink-0 flex items-center gap-1.5 rounded-full px-3 h-8 text-[13px] font-bold text-white backdrop-blur-md"
                style={{ background: "rgba(255,255,255,0.22)", border: "1px solid rgba(255,255,255,0.3)" }}
              >
                <AccessIcon size={14} strokeWidth={2.5} />
                {access.label}
              </div>
            )}
          </div>

          <div className={`absolute inset-x-0 bottom-0 px-5 ${page?.inviter ? "pb-14" : "pb-6"}`}>
            {page?.daysToGo != null && (
              <div
                className="inline-flex items-center rounded-full px-3 h-7 text-[13px] font-extrabold mb-3"
                style={{ background: "#FACC15", color: TEXT }}
              >
                {daysToGoLabel(page.daysToGo)}
              </div>
            )}
            <h1 className="text-[34px] font-black leading-[1.05] tracking-tight text-white break-words">{groupName}</h1>
            {page?.about && (
              <p className="mt-2.5 text-[15px] leading-snug text-white/90 line-clamp-3">{page.about}</p>
            )}
          </div>
        </header>

        <main className="px-4">
          {/* Inviter */}
          {page?.inviter && (
            <section
              className="relative z-10 -mt-9 rounded-[20px] bg-white p-3.5 flex items-center gap-3"
              style={{ boxShadow: "0 12px 30px -14px rgba(28, 25, 23, 0.28)" }}
            >
              <Face url={page.inviter.avatarUrl} name={page.inviter.firstName} size={46} gradient />
              <div className="min-w-0">
                <div className="text-[16px] font-extrabold leading-tight break-words">{page.inviter.firstName} invited you</div>
                <div className="text-[13px] leading-snug mt-0.5" style={{ color: TEXT_MUTED }}>
                  Train with them and the crew all the way to the finish
                </div>
              </div>
            </section>
          )}

          {/* Stats */}
          <section className="mt-4 grid grid-cols-3 gap-2.5" aria-label="Crew at a glance">
            <StatTile value={memberCount == null ? "" : memberCount.toLocaleString("en-US")} label="Members" />
            <StatTile value={page ? page.checkInsThisWeek.toLocaleString("en-US") : ""} label="Check-ins this week" />
            <StatTile value={joinTile.value} label={joinTile.label} accent />
          </section>

          {/* Inside the crew */}
          {page && page.mode === "public" && page.clips.length > 0 && (
            <section className="mt-7">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[18px] font-extrabold tracking-tight shrink-0">Inside the crew</h2>
                {page.faces.length > 0 && (
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="flex shrink-0">
                      {page.faces.map((f, i) => (
                        <div key={i} className={`rounded-full ring-2 ring-[#F3F1ED] ${i ? "-ml-2" : ""}`}>
                          <Face url={f.avatarUrl} name={f.firstName} size={26} color={f.color} />
                        </div>
                      ))}
                    </div>
                    <div className="text-[13px] font-semibold truncate" style={{ color: TEXT_MUTED }}>
                      {page.faces.map((f) => f.firstName).join(", ")}
                    </div>
                  </div>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {page.clips.map((clip) => (
                  <ClipCard key={clip.id} clip={clip} />
                ))}
              </div>
            </section>
          )}

          {/* How it works */}
          <section className="mt-7">
            <h2 className="text-[18px] font-extrabold tracking-tight">How it works</h2>
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              {steps.map((step, i) => (
                <div key={step.title} className="rounded-[18px] bg-white p-3 min-w-0">
                  <div className="h-8 w-8 rounded-[10px] flex items-center justify-center" style={{ background: stepIcons[i]?.bg }}>
                    {stepIcons[i]?.icon}
                  </div>
                  <div className="mt-2.5 text-[13px] font-extrabold leading-[1.2] break-words">{step.title}</div>
                  <div className="mt-1 text-[12px] leading-[1.3]" style={{ color: TEXT_MUTED }}>{step.text}</div>
                </div>
              ))}
            </div>
          </section>

          {error && (
            <div className="mt-4 rounded-xl bg-red-50 text-red-700 px-4 py-3 text-[14px]" role="alert">{error}</div>
          )}
        </main>
      </div>

      {/* Sticky join bar */}
      <div
        className="fixed z-20 inset-x-0 bottom-0 pointer-events-none"
        style={{ background: "linear-gradient(180deg, rgba(243,241,237,0) 0%, #F3F1ED 34%)" }}
      >
        <div className="pointer-events-auto mx-auto w-full max-w-[520px] px-4 pt-9 pb-[max(16px,env(safe-area-inset-bottom))]">
          <button
            onClick={handleJoin}
            disabled={joining || (!isMobileWeb && (!authReady || !resolution))}
            className="w-full h-14 rounded-[18px] flex items-center justify-center text-[17px] font-extrabold text-white transition-transform active:scale-[0.99] disabled:opacity-60"
            style={{ background: PURPLE, boxShadow: "0 14px 30px -12px rgba(109, 40, 217, 0.6)" }}
          >
            {isMember ? "Open the crew" : joining ? "Joining…" : "Join the crew"}
          </button>
          {!surfaceReady || !authReady ? (
            <div className="mt-2.5 h-[18px]" aria-hidden="true" />
          ) : isMobileWeb ? (
            <div className="mt-2.5 text-center text-[12px] leading-snug" style={{ color: TEXT_MUTED }}>
              Opens Pactara, or the App Store if you don't have it yet
            </div>
          ) : !isSignedIn && authReady ? (
            <div className="mt-2.5 text-center text-[12px] leading-snug" style={{ color: TEXT_MUTED }}>
              Already have an account?{" "}
              <button
                onClick={() => {
                  setPendingInvite(groupId);
                  navigate({ to: "/login" });
                }}
                className="font-bold inline-flex items-center gap-0.5 min-h-8"
                style={{ color: PURPLE }}
              >
                Sign in <ChevronRight size={13} />
              </button>
            </div>
          ) : isSignedIn && !joining ? (
            <button
              onClick={() => {
                trackInvite("invite_declined", { group_id: groupId });
                // Keep it around so Your crews can offer a way back in.
                rememberSavedInvite(groupId);
                clearPendingInvite();
                navigate({ href: "/home?crews=1", replace: true });
              }}
              className="w-full mt-1 py-2.5 text-[14px] font-semibold"
              style={{ color: TEXT_MUTED }}
            >
              Not now
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function StatusScreen({
  title,
  text,
  ctaLabel,
  onCta,
}: {
  title: string;
  text: string;
  ctaLabel: string;
  onCta: () => void;
}) {
  return (
    <div
      className="min-h-[100dvh] w-full flex flex-col items-center justify-center px-6 text-center"
      style={{ background: BG, fontFamily: FONT }}
    >
      <div
        className="h-16 w-16 rounded-2xl flex items-center justify-center text-[30px] font-black mb-5"
        style={{ background: PURPLE_SOFT, color: PURPLE }}
        aria-hidden="true"
      >
        P
      </div>
      <div className="text-[22px] font-extrabold leading-tight">{title}</div>
      <p className="mt-2 text-[15px] max-w-[320px]" style={{ color: TEXT_MUTED }}>
        {text}
      </p>
      <button
        onClick={onCta}
        className="mt-7 w-full max-w-[320px] rounded-[18px] py-4 text-[17px] font-extrabold text-white active:scale-[0.99] transition-transform"
        style={{ background: PURPLE, boxShadow: "0 14px 30px -12px rgba(109, 40, 217, 0.6)" }}
      >
        {ctaLabel}
      </button>
    </div>
  );
}

function StatTile({ value, label, accent }: { value: string; label: string; accent?: boolean }) {
  return (
    <div className="rounded-[18px] bg-white px-3 py-3.5 min-w-0">
      <div className="text-[24px] font-black leading-none tracking-tight min-h-6" style={accent ? { color: PURPLE } : undefined}>
        {value}
      </div>
      <div className="mt-1.5 text-[12px] font-medium leading-[1.25]" style={{ color: TEXT_MUTED }}>{label}</div>
    </div>
  );
}

/** A member photo, or a colored circle with their initial. */
function Face({ url, name, size, color, gradient }: { url: string | null; name: string; size: number; color?: string; gradient?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div
      className="rounded-full overflow-hidden shrink-0 flex items-center justify-center text-white font-extrabold"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.42), background: gradient ? BRAND_GRADIENT : color || PURPLE }}
    >
      {url && !failed ? (
        <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      ) : (
        (name || "P").slice(0, 1).toUpperCase()
      )}
    </div>
  );
}

type Clip = CrewInvitePage["clips"][number];

/**
 * One recent check-in. Videos fetch nothing until the card is near the screen,
 * then only enough to read the length; a tap plays it in place, muted.
 */
function ClipCard({ clip }: { clip: Clip }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [length, setLength] = useState<string | null>(null);

  useEffect(() => {
    const el = frame.current;
    if (!el || clip.kind !== "video") return;
    if (typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [clip.kind]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => setPlaying(false));
    else v.pause();
  };

  const media = (
    <>
      {clip.kind === "video" && clip.videoUrl ? (
        <video
          ref={video}
          src={near ? clip.videoUrl : undefined}
          {...(clip.imageUrl ? { poster: clip.imageUrl } : {})}
          preload={near ? "metadata" : "none"}
          muted
          loop
          playsInline
          controls={false}
          controlsList="nodownload noplaybackrate noremoteplayback"
          disablePictureInPicture
          disableRemotePlayback
          onContextMenu={(e) => e.preventDefault()}
          onLoadedMetadata={(e) => setLength(clipLength(e.currentTarget.duration))}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : clip.imageUrl ? (
        <img
          src={clip.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : null}
      {length && (
        <div className="absolute left-2 top-2 rounded-full px-1.5 h-5 flex items-center text-[11px] font-bold text-white" style={{ background: "rgba(0,0,0,0.6)" }}>
          {length}
        </div>
      )}
      <div
        className="absolute inset-x-0 bottom-0 h-[46%] flex items-end gap-1.5 p-2"
        style={{ background: "linear-gradient(0deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0) 100%)" }}
      >
        <div className="rounded-full ring-1 ring-white/70">
          <Face url={clip.avatarUrl} name={clip.firstName} size={20} color={clip.color} />
        </div>
        <div className="text-[12px] font-bold text-white truncate">{clip.firstName}</div>
      </div>
    </>
  );

  const shape = "relative block w-full aspect-[3/4] overflow-hidden rounded-[16px] bg-[#1C1917] text-left";
  return (
    <div ref={frame} className="min-w-0">
      {clip.kind === "video" ? (
        <button type="button" onClick={toggle} className={shape} aria-label={`${playing ? "Pause" : "Play"} ${clip.firstName}'s check-in`}>
          {media}
        </button>
      ) : (
        <div className={shape} role="img" aria-label={`${clip.firstName}'s check-in`}>
          {media}
        </div>
      )}
    </div>
  );
}
