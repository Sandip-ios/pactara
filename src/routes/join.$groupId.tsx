import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { crewRuleLabel } from "@/lib/streak-rules";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Users, CalendarDays, CheckCircle2, ChevronRight, CheckSquare, Flame } from "lucide-react";
import { getGroupPreview, joinGroupById } from "@/lib/groups.functions";
import { getInviteContext, getInviteGroup } from "@/lib/invite.functions";
import { decideInviteResolution, type InviteResolution } from "@/lib/invite-resolver";
import { trackInvite } from "@/lib/invite-analytics";
import { supabase } from "@/integrations/supabase/client";
import { isNative } from "@/lib/native";
import { setPendingInvite, clearPendingInvite, rememberSavedInvite } from "@/lib/pending-invite";
import { recordDeferredInvite } from "@/lib/deferred-invite";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { getCrewPreview } from "@/lib/crew-join.functions";
import { inviteCrewRow } from "@/lib/invite-copy";
import { afterInviteJoin, inviteDestination, markInviteJoined, type InviteDestination } from "@/lib/invite-route";



const PURPLE = "#7C3AED";
const PURPLE_DEEP = "#5B21B6";
const PURPLE_SOFT = "#EFE6FF";
const BG = "#F5F2EE";
const TEXT_MUTED = "#6B6660";

export const Route = createFileRoute("/join/$groupId")({
  component: JoinPage,
  head: ({ params }) => {
    const ogImage = `https://pactara.lovable.app/api/public/og/invite/${params.groupId}`;
    const url = `https://pactara.lovable.app/join/${params.groupId}`;
    return {
      meta: [
        { title: "Add me on Pactara 💜" },
        { name: "description", content: "You've been invited to join an accountability crew on Pactara." },
        { property: "og:title", content: "Add me on Pactara 💜" },
        { property: "og:description", content: "Daily check-ins with friends keeping each other accountable." },
        { property: "og:type", content: "website" },
        { property: "og:url", content: url },
        { property: "og:image", content: ogImage },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: "Add me on Pactara 💜" },
        { name: "twitter:description", content: "Daily check-ins with friends keeping each other accountable." },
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
  const fetchPreview = useServerFn(getGroupPreview);

  const { data, isLoading } = useQuery({
    queryKey: ["group-preview", groupId],
    queryFn: () => fetchPreview({ data: { groupId } }),
  });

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

  const inviterName = data?.inviter?.fullName?.trim() || data?.inviter?.name || "Someone";
  const groupName = data?.name ?? ctx?.group?.name ?? "this crew";
  const emoji = data?.emoji ?? ctx?.group?.emoji ?? "🔥";
  // Public or private wording; held back until the crew is known so it never flips.
  const crewIsPublic = data?.isPublic ?? ctx?.group?.isPublic ?? null;
  const crewRowPending = crewIsPublic === null && (isLoading || (!ctx && !ctxError));
  const crewRow = inviteCrewRow(crewIsPublic === true);

  // Signed in, in the app or on desktop: show nothing until we know which
  // version's screen to open, so new-version members never see the classic page.
  const holding = isSignedIn && !isMobileWeb && !ctxError && (
    !versionKnown || (version === "new" && (!dest || dest === "wait" || dest === "preview" || dest === "crew"))
  );
  if (holding) return <div className="min-h-[100dvh] w-full" style={{ background: BG }} aria-busy="true" />;

  if (resolution === "ALREADY_MEMBER") {
    return (
      <StatusScreen
        title="You're already in 🔥"
        text={`You're already a member of ${groupName}.`}
        ctaLabel={`Open ${groupName}`}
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

  return (
    <div className="min-h-[100dvh] w-full pb-32" style={{ background: BG, fontFamily: "Inter, system-ui, sans-serif" }}>
      {/* Header */}
      <header className="bg-white px-6 pt-5 pb-4 flex items-center gap-2">
        <div
          className="h-8 w-8 rounded-lg flex items-center justify-center text-[18px]"
          style={{ background: PURPLE }}
        >
          🔥
        </div>
        <div className="text-[22px] font-black tracking-tight">Pactara</div>
      </header>

      {/* Purple banner */}
      <div className="relative h-[180px] overflow-hidden" style={{ background: PURPLE }}>
        <div className="absolute -right-10 -top-10 h-[220px] w-[220px] rounded-full" style={{ background: "rgba(255,255,255,0.08)" }} />
        <div className="absolute right-20 top-20 h-[140px] w-[140px] rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} />
      </div>

      {/* Card */}
      <section className="px-4 -mt-16 relative z-10">
        <div className="rounded-2xl bg-white p-5" style={{ boxShadow: "0 10px 30px -16px rgba(0,0,0,0.15)" }}>
          <div className="flex items-start gap-3 -mt-12">
            <div
              className="h-20 w-20 rounded-2xl flex items-center justify-center text-[36px] border-4 border-white shrink-0"
              style={{ background: PURPLE }}
            >
              {emoji}
            </div>
            <div className="flex-1 pt-12 min-w-0">
              <div className="text-[20px] font-extrabold leading-tight truncate">
                🥇 {groupName}
              </div>
              <div className="text-[13px] flex items-center gap-1 mt-1" style={{ color: TEXT_MUTED }}>
                <span>🎯</span>
                <span className="truncate">{groupName.replace(/\s*Crew$/i, "")}</span>
              </div>
            </div>
          </div>

          <p className="mt-4 text-[15px] leading-snug">
            <span className="font-bold">{inviterName}</span>{" "}
            <span style={{ color: TEXT_MUTED }}>
              invited you to join this accountability group on Pactara.
            </span>
          </p>

          <div className="mt-4 pt-4 border-t border-neutral-100 grid grid-cols-2">
            <div className="flex flex-col items-center gap-1 border-r border-neutral-100">
              <div className="flex items-center gap-1.5">
                <Users size={16} style={{ color: PURPLE }} />
                <span className="font-bold text-[16px]">{data?.memberCount ?? 0}</span>
              </div>
              <div className="text-[12px]" style={{ color: TEXT_MUTED }}>members</div>
            </div>
            <div className="flex flex-col items-center gap-1">
              <div className="flex items-center gap-1.5">
                <CalendarDays size={16} style={{ color: PURPLE }} />
                <span className="font-bold text-[16px]">
                  {data ? `${data.durationDays}d` : "—"}
                </span>
              </div>
              <div className="text-[12px]" style={{ color: TEXT_MUTED }}>length</div>
            </div>

          </div>

          <div className="mt-5 pt-4 border-t border-neutral-100">
            <div className="text-[11px] font-semibold tracking-wider mb-3" style={{ color: "#9A9690" }}>
              ALREADY IN THIS GROUP
            </div>
            <div className="flex items-start gap-4 overflow-x-auto">
              {(data?.members ?? []).slice(0, 8).map((m) => (
                <div key={m.id} className="flex flex-col items-center gap-1 shrink-0 w-16">
                  <div
                    className="h-14 w-14 rounded-full flex items-center justify-center text-white text-[20px] font-bold overflow-hidden"
                    style={{ background: m.avatarColor || PURPLE }}
                  >
                    {m.avatarUrl ? (
                      <img src={m.avatarUrl} alt={m.name} className="h-full w-full object-cover" />
                    ) : (
                      (m.name || "U").slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div className="text-[12px] text-center truncate w-full">{m.name}</div>
                </div>
              ))}
              {isLoading && <div className="h-14 w-14 rounded-full bg-neutral-100 animate-pulse" />}
            </div>
          </div>
        </div>

        {/* How it works */}
        <div className="rounded-2xl bg-white p-5 mt-4">
          <div className="text-[11px] font-semibold tracking-wider mb-4" style={{ color: "#9A9690" }}>
            HOW IT WORKS
          </div>
          <HowRow
            icon={<Users size={20} className="text-[#7C3AED]" />}
            bg="#F1E9FF"
            title={crewRow.title}
            text={crewRow.text}
            pending={crewRowPending}
          />
          <HowRow
            icon={<CheckSquare size={20} className="text-white" />}
            bg="#22C55E"
            title={data ? crewRuleLabel({ frequency: data.frequency, days_per_week: data.daysPerWeek }) : "Check in with your crew"}
            text="Check in with a quick 5-second video while you work out. Your crew sees you showed up."
          />
          <HowRow
            icon={<Flame size={20} className="text-[#EA580C]" />}
            bg="#FEE2C7"
            title="Build your streak"
            text="Streaks, reactions and real accountability."
          />

        </div>

        {isMobileWeb && (
          <div className="text-center mt-5 text-[13px]" style={{ color: TEXT_MUTED }}>
            Free to join · No credit card required
            <div className="mt-1">
              Already have the app?{" "}
              <button onClick={openInApp} className="font-semibold" style={{ color: PURPLE }}>
                Open it here
              </button>
            </div>

          </div>
        )}

        {!isMobileWeb && !isSignedIn && authReady && (
          <div className="text-center mt-5 text-[13px]" style={{ color: TEXT_MUTED }}>
            Free to join · No credit card required
            <div className="mt-1">
              Already have an account?{" "}
              <button onClick={() => {
                setPendingInvite(groupId);
                navigate({ to: "/login" });

              }} className="font-semibold inline-flex items-center gap-0.5" style={{ color: PURPLE }}>
                Sign in <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl bg-red-50 text-red-700 px-4 py-3 text-[14px]">{error}</div>
        )}
      </section>

      {/* Sticky CTA */}
      <div className="fixed z-20 left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-white border-t border-neutral-100">
        <button
          onClick={handleJoin}
          disabled={joining || (!isMobileWeb && (isLoading || !authReady || !resolution))}
          className="w-full rounded-2xl py-4 flex items-center justify-center gap-2 text-[17px] font-semibold text-white transition-transform active:scale-[0.99] disabled:opacity-60"
          style={{
            background: `linear-gradient(180deg, ${PURPLE} 0%, ${PURPLE_DEEP} 100%)`,
            boxShadow: "0 14px 34px -14px rgba(124, 58, 237, 0.55)",
          }}
        >
          <CheckCircle2 size={18} />
          {isMobileWeb
            ? "Get Pactara to join"
            : joining
              ? "Joining…"
              : `Join ${emoji} ${groupName}`}
        </button>
        {!isMobileWeb && isSignedIn && !joining && (
          <button
            onClick={() => {
              trackInvite("invite_declined", { group_id: groupId });
              // Keep it around so Your crews can offer a way back in.
              rememberSavedInvite(groupId);
              clearPendingInvite();
              navigate({ href: "/home?crews=1", replace: true });
            }}
            className="w-full mt-2 py-3 text-[15px] font-medium"
            style={{ color: TEXT_MUTED }}
          >
            Not now
          </button>
        )}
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
      style={{ background: BG, fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <div
        className="h-16 w-16 rounded-2xl flex items-center justify-center text-[30px] mb-5"
        style={{ background: PURPLE_SOFT }}
      >
        🔥
      </div>
      <div className="text-[22px] font-extrabold leading-tight">{title}</div>
      <p className="mt-2 text-[15px] max-w-[320px]" style={{ color: TEXT_MUTED }}>
        {text}
      </p>
      <button
        onClick={onCta}
        className="mt-7 w-full max-w-[320px] rounded-2xl py-4 text-[17px] font-semibold text-white active:scale-[0.99] transition-transform"
        style={{
          background: `linear-gradient(180deg, ${PURPLE} 0%, ${PURPLE_DEEP} 100%)`,
          boxShadow: "0 14px 34px -14px rgba(124, 58, 237, 0.55)",
        }}
      >
        {ctaLabel}
      </button>
    </div>
  );
}

function HowRow({ icon, bg, title, text, pending }: { icon: React.ReactNode; bg: string; title: string; text: string; pending?: boolean }) {
  return (
    <div className="flex items-start gap-3 py-2">
      <div
        className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ background: bg }}
      >
        {icon}
      </div>
      <div className={`flex-1 min-w-0${pending ? " invisible" : ""}`}>
        <div className="text-[15px] font-bold leading-tight">{title}</div>
        <div className="text-[13px] mt-0.5" style={{ color: TEXT_MUTED }}>{text}</div>
      </div>
    </div>
  );
}
