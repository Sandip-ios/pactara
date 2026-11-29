import "@/components/shared-link-page.css";
import { createFileRoute, redirect, useNavigate, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Lock, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { FONT, W } from "@/components/workout/WorkoutBits";
import { getPublicProfile } from "@/lib/public-profile.functions";
import { publicProfileHead, type PublicProfile } from "@/lib/public-profile";
import { setPendingFollow, setPendingProfileReturn } from "@/lib/pending-follow";

// The shared profile link. Signed-out visitors (and link-preview crawlers) get
// this server-rendered page; signed-in members are sent to the in-app profile
// at /m/<handle>, unchanged.
export const Route = createFileRoute("/u/$handle")({
  validateSearch: (search: Record<string, unknown>): { tab?: string } => (typeof search["tab"] === "string" ? { tab: search["tab"] } : {}),
  beforeLoad: async ({ params, search }) => {
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/m/$userId", params: { userId: params.handle }, search: search.tab ? { tab: search.tab as never } : {}, replace: true });
  },
  loader: ({ params }) => getPublicProfile({ data: { handle: params.handle } }),
  head: ({ params, loaderData }) => publicProfileHead(params.handle, loaderData),
  component: PublicProfilePage,
  errorComponent: PublicProfileError,
  notFoundComponent: () => <Frame profile={{ state: "unavailable" }} handle="" />,
});

const SHADOW_CTA = "0 8px 20px rgba(109,40,217,.3)";

function PublicProfilePage() {
  const { handle } = Route.useParams();
  const search = Route.useSearch();
  const profile = Route.useLoaderData();
  const navigate = useNavigate();
  const [checked, setChecked] = useState(false);

  // First load is server-rendered, so beforeLoad didn't run in the browser:
  // check the session here and hide the page until we know.
  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      if (data.session) void navigate({ to: "/m/$userId", params: { userId: handle }, search: search.tab ? { tab: search.tab as never } : {}, replace: true });
      else setChecked(true);
    });
    return () => { alive = false; };
  }, [handle, navigate, search.tab]);

  if (!checked) return <Frame profile={profile} handle={handle} headerOnly />;
  return <Frame profile={profile} handle={handle} />;
}

function PublicProfileError(_props: ErrorComponentProps) {
  return <Frame profile={{ state: "unavailable" }} handle="" />;
}

function Frame({ profile, handle, headerOnly = false }: { profile: PublicProfile; handle: string; headerOnly?: boolean }) {
  const navigate = useNavigate();
  // Only Join stores a follow. Sign in only remembers whose profile to open after login.
  const join = () => {
    if (profile.state !== "unavailable" && handle) setPendingFollow(handle);
    void navigate({ to: "/signup" });
  };
  const signIn = () => {
    if (profile.state !== "unavailable") setPendingProfileReturn(profile.id);
    void navigate({ to: "/login" });
  };
  const cta = profile.state === "public" ? `Join free to follow ${profile.firstName}`
    : profile.state === "private" ? `Join free to ask to follow ${profile.firstName}` : "Join free";
  const help = profile.state === "public" ? `After you sign up, you're already following ${profile.firstName}.`
    : profile.state === "private" ? `After you sign up, your request goes to ${profile.firstName}.` : "Work out with your people on Pactara.";

  return (
    <div className="shared-link-page fixed inset-0 overflow-y-auto" style={{ background: W.bg, color: W.ink, fontFamily: FONT }} data-scroll-root>
      <header className="sticky top-0 z-10 flex items-center justify-between px-4 pb-2 pt-[calc(env(safe-area-inset-top)+10px)]" style={{ background: W.bg }}>
        <span className="text-[22px] font-black tracking-[-0.5px]" aria-label="Pactara">
          <span style={{ color: W.purple }}>P</span>
          <span style={{ color: W.ink }}>actara</span>
        </span>
        <button type="button" onClick={signIn} className="flex h-11 items-center px-2 text-[15px] font-bold" style={{ color: W.violet }}>
          Sign in
        </button>
      </header>

      {!headerOnly && <>
      <main className="pb-[calc(130px+env(safe-area-inset-bottom))]">
        {profile.state === "unavailable" ? (
          <div className="px-[30px] pt-[90px] text-center">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-full" style={{ background: "#EDE4FF", color: W.purple }} aria-hidden><User size={28} /></span>
            <h1 className="mt-4 text-[22px] font-extrabold">This profile isn't available</h1>
            <p className="mt-2 text-[15px] leading-[1.45]" style={{ color: W.stone }}>The link may be wrong, or the account was deleted.</p>
          </div>
        ) : profile.state === "private" ? (
          <section className="mx-3 rounded-[20px] bg-white px-[18px] pb-[26px] pt-[22px]">
            <Identity profile={profile} />
            <div className="mt-[22px] pt-[26px] text-center" style={{ borderTop: `1px solid ${W.divider}` }}>
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-full" style={{ background: "#EDE4FF", color: W.purple }} aria-hidden><Lock size={24} /></span>
              <h2 className="mt-3 text-[17px] font-extrabold">This account is private</h2>
              <p className="mt-1 text-[14px] leading-[1.4]" style={{ color: W.stone }}>Follow {profile.firstName} to see their posts,<br />workouts and plans.</p>
            </div>
          </section>
        ) : (
          <section className="mx-3 overflow-hidden rounded-[20px] bg-white">
            <div className="px-[18px] pb-[14px] pt-[18px]">
              <Identity profile={profile} />
              {profile.bio && <p className="mt-3 whitespace-pre-line text-[14px] leading-[1.4]" style={{ color: W.stoneDark }}>{profile.bio}</p>}
              {profile.plan && (
                <div className="mt-3 flex items-center gap-2.5 rounded-[14px] px-3 py-2.5" style={{ background: "#F7F3FF" }}>
                  {profile.plan.coverUrl ? <img src={profile.plan.coverUrl} alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-[10px] object-cover" /> : <span className="h-10 w-10 shrink-0 rounded-[10px]" style={{ background: W.lilacSoft }} />}
                  <div className="min-w-0 text-[13px]">
                    <b className="block truncate">On {profile.plan.name}</b>
                    <div style={{ color: "#6B6660" }}>Week {profile.plan.week} of {profile.plan.weeks}</div>
                  </div>
                </div>
              )}
            </div>
            {profile.posts.length > 0 && (
              <div className="grid grid-cols-3 gap-[2px]">
                {profile.posts.map((p, i) => (
                  <img key={p.id} src={p.imageUrl} alt="" loading={i < 6 ? "eager" : "lazy"} decoding="async" className="block aspect-[4/5] w-full object-cover" style={{ background: W.chip }} />
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 px-4 pb-[calc(30px+env(safe-area-inset-bottom))] pt-[14px]" style={{ background: "linear-gradient(180deg,rgba(245,242,238,0),#F5F2EE 28%)" }}>
        <button type="button" onClick={join} className="flex h-[52px] w-full items-center justify-center rounded-[26px] text-[16px] font-bold text-white" style={{ background: W.purple, boxShadow: SHADOW_CTA }}>
          {cta}
        </button>
        <p className="mt-2 text-center text-[12px]" style={{ color: W.muted }}>{help}</p>
      </div>
      </>}
    </div>
  );
}

function Identity({ profile }: { profile: Exclude<PublicProfile, { state: "unavailable" }> }) {
  return (
    <div className="flex items-center gap-4">
      {profile.avatarUrl ? (
        <img src={profile.avatarUrl} alt="" width={80} height={80} fetchPriority="high" className="h-20 w-20 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-[30px] font-extrabold text-white" style={{ background: W.purple }} aria-hidden>
          {profile.name.trim().charAt(0).toUpperCase() || "P"}
        </span>
      )}
      <div className="min-w-0">
        <h1 className="truncate text-[20px] font-extrabold">{profile.name}</h1>
        {profile.username && <div className="mt-0.5 truncate text-[14px]" style={{ color: W.stone }}>@{profile.username}</div>}
      </div>
    </div>
  );
}
