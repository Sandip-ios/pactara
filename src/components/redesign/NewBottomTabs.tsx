import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Home, Compass, Users, Plus, Zap, Camera, Dumbbell, Utensils, Link as LinkIcon } from "lucide-react";
import { getMyGroupStatus, listMyGroups } from "@/lib/groups.functions";
import { createCheckInLabel } from "@/lib/create-check-in-label";
import { checkInSkipsStartScreen, getActiveWorkout, markCameraDirect } from "@/lib/active-workout";
import { useToastAbove } from "@/lib/toast-offset";
import { NewSheet, NewSheetRow, NewSheetIcon, NewSheetChevron } from "./NewSheet";
import { NewAvatarFallback } from "./NewAvatarFallback";
import { useMealBuilderNavigation } from "@/lib/use-meal-builder-navigation";
import { resetDraft } from "@/lib/post-draft";
import { onOpenCreateSheet } from "@/lib/create-sheet";
import { useHideOnScroll } from "@/hooks/use-hide-on-scroll";
import { ImportSheet } from "./import/ImportSheet";
import "./bottom-tabs.css";

const ACTIVE = "#1C1917";
const INACTIVE = "#57534E";
const PURPLE = "#7C3AED";

/** Same low bottom offset as .new-tabbar, including devices without a safe area. */
const BAR_BOTTOM = "max(8px, calc(env(safe-area-inset-bottom) - 14px))";

/** Redesign bottom nav: a floating bar that hides while scrolling down. Classic members keep BottomTabs untouched. */
export function NewBottomTabs() {
  const navigate = useNavigate();
  const { openMealBuilder } = useMealBuilderNavigation();
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // Home's "What's on your mind?" row opens this same sheet.
  useEffect(() => onOpenCreateSheet(() => setCreateOpen(true)), []);
  const { data: status } = useQuery({ queryKey: ["my-group-status"], queryFn: () => getMyGroupStatus(), staleTime: 60_000 });
  const { data: crews } = useQuery({ queryKey: ["my-groups"], queryFn: () => listMyGroups(), staleTime: 60_000 });
  const navRef = useRef<HTMLElement>(null);
  useToastAbove(navRef);
  const isProfile = pathname === "/profile";
  const onHome = pathname === "/home" || pathname.startsWith("/home/");
  const onGroups = pathname.startsWith("/groups") || pathname.startsWith("/discover") || pathname.startsWith("/plans") || pathname.startsWith("/find-plan");
  const onCrews = pathname === "/crews" || pathname.startsWith("/crews/");
  const scrollHidden = useHideOnScroll(pathname);
  // The Resume bar rides 8px above this bar, and drops to the bottom edge with it.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty("--floating-tabs-clear", scrollHidden ? BAR_BOTTOM : `calc(${BAR_BOTTOM} + 68px + 8px)`);
    return () => { root.removeProperty("--floating-tabs-clear"); };
  }, [scrollHidden]);
  const preload = (to: string) => () => { router.preloadRoute({ to }).catch(() => {}); };

  const checkIn = () => {
    setCreateOpen(false);
    // Same as the classic Check In tab.
    if (getActiveWorkout()) return navigate({ to: "/workout/log" });
    const direct = checkInSkipsStartScreen();
    markCameraDirect(direct);
    navigate({ to: direct ? "/check-in" : "/workout" });
  };
  const crewName = status?.group?.name ?? "your crew";

  return (
    <>
      <nav
        ref={navRef}
        data-bottom-tabs
        data-floating-tabs
        data-scroll-hidden={scrollHidden ? "true" : "false"}
        inert={scrollHidden}
        className="new-tabbar"
      >
        <Tab icon={<Home size={23} fill={onHome ? "currentColor" : "none"} />} label="Home" active={onHome} onPointerDown={preload("/home")} onClick={() => navigate({ to: "/home" })} />
        {/* Discover gets its own screen in phase 4. */}
        <Tab icon={<Compass size={23} />} label="Discover" active={onGroups} onPointerDown={preload("/groups")} onClick={() => navigate({ to: "/groups" })} />
        <button aria-label="Create" onClick={() => setCreateOpen(true)} className="new-tabbar-item">
          <span className="flex items-center justify-center" style={{ width: 40, height: 40, borderRadius: 14, background: PURPLE }}>
            <Plus size={22} color="#FFFFFF" />
          </span>
        </button>
        <Tab icon={<Users size={23} />} label="Crews" active={onCrews} onPointerDown={preload("/crews")} onClick={() => navigate({ to: "/crews" })} />
        <button onPointerDown={preload("/profile")} onClick={() => navigate({ to: "/profile" })} aria-label="Profile" aria-current={isProfile ? "page" : undefined} className="new-tabbar-item">
          <span className="new-tabbar-pill" style={{ color: isProfile ? ACTIVE : INACTIVE }}>
            <span className="flex items-center justify-center overflow-hidden rounded-full" style={{ width: 23, height: 23, background: "#E4DAFB", color: "#F8F5FF", boxShadow: isProfile ? `0 0 0 2px ${ACTIVE}` : undefined }}>
              {status?.avatarUrl ? <img src={status.avatarUrl} alt="" className="h-full w-full object-cover" /> : <NewAvatarFallback />}
            </span>
            <span>Profile</span>
          </span>
        </button>
      </nav>
      <NewSheet open={createOpen} onOpenChange={setCreateOpen} title="Create" description="Pick what to create">
        <div>
          <CreateRow icon={<Zap size={20} />} title={createCheckInLabel(crews?.groups.length, crewName)} subtitle="5 seconds, live camera. Keeps your streak." onClick={checkIn} tone="primary" />
          <CreateRow icon={<Camera size={20} />} title="New post" subtitle="Photo or video, with a workout or meal if you want" onClick={() => { setCreateOpen(false); resetDraft(); navigate({ to: "/post/new" }); }} />
          <CreateRow icon={<Dumbbell size={20} />} title="Build a workout" subtitle="One session people can save and do" onClick={() => { setCreateOpen(false); navigate({ to: "/workouts/new" }); }} />
          <CreateRow icon={<Utensils size={20} />} title="Build a meal" subtitle="One meal people can save and eat" tone="meal" onClick={() => { setCreateOpen(false); void openMealBuilder(); }} />
          <CreateRow icon={<LinkIcon size={20} />} title={<>Import from Instagram<span className="imp-new">New</span></>} subtitle="Paste a reel link. We turn it into a workout or meal." onClick={() => { setCreateOpen(false); setImportOpen(true); }} />
        </div>
      </NewSheet>
      <ImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </>
  );
}

function Tab({ icon, label, active, onClick, onPointerDown }: { icon: ReactNode; label: string; active: boolean; onClick: () => void; onPointerDown: () => void }) {
  return (
    <button onPointerDown={onPointerDown} onClick={onClick} aria-current={active ? "page" : undefined} className="new-tabbar-item">
      <span className="new-tabbar-pill" style={{ color: active ? ACTIVE : INACTIVE }}>
        {icon}
        <span>{label}</span>
      </span>
    </button>
  );
}

function CreateRow({ icon, title, subtitle, onClick, soon, tone = "soft" }: { icon: ReactNode; title: ReactNode; subtitle: string; onClick?: () => void; soon?: boolean; tone?: "soft" | "primary" | "meal" }) {
  return <NewSheetRow disabled={soon} onClick={onClick} title={title} subtitle={subtitle}
    leading={<NewSheetIcon tone={tone}>{icon}</NewSheetIcon>}
    trailing={soon ? <span className="shrink-0 rounded-full bg-[var(--new-control)] px-2 py-0.5 text-[11px] font-semibold text-[var(--new-muted)]">Soon</span> : <NewSheetChevron />} />;
}
