import { useBack } from "@/lib/use-back";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { crewRuleLabel } from "@/lib/streak-rules";
import { useEffect, useMemo, useState } from "react";
import { isNative } from "@/lib/native";
import { canContinueInviteStep } from "@/lib/new-signup";
import { ChevronLeft } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getProfileOverview } from "@/lib/profile.functions";
import {
  PURPLE,
  PrimaryButton,
  GroupStep,
  CommitmentStep,
  InviteStep,
  NotifyStep,
  GreetingStep,
  PersonalGoalStep,
} from "@/components/signup/ClassicSignup";
import { createGroupForUser } from "@/lib/groups.functions";
import { setMemberGoal } from "@/lib/member-goal.functions";
import { useAppVersion } from "@/hooks/use-app-version";
import { useWordFilter } from "@/lib/use-word-filter";
import { BLOCKED_WORDS_MESSAGE, writeErrorMessage } from "@/lib/word-filter";
import { PactEndDateCard, PactEndDateSheet } from "@/components/redesign/PactEndDate";
import { deviceToday, pactDaysThrough } from "@/lib/pact-end-date";

export const Route = createFileRoute("/_authenticated/new-pactara")({
  head: () => ({ meta: [{ title: 'Create a crew · Pactara' }, { name: 'description', content: 'Create a Pactara crew and choose its weekly goal.' }, { property: 'og:title', content: 'Create a crew · Pactara' }, { property: 'og:description', content: 'Create a Pactara crew and choose its weekly goal.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: NewPactaraFlow,
});

const TRACK = "#EAE4F5";
const TEXT_MUTED = "#6B6660";
const TEXT = "#0A0A0A";

type StepKey =
  | "company"
  | "group"
  | "commitment"
  | "goal"
  | "invite"
  | "notify"
  | "greeting";

const ALL_STEPS: StepKey[] = [
  "group",
  "commitment",
  "notify",
  "goal",
  "greeting",
  "invite",
];


// Skip the notification opt-in screen if the user has already responded
// to the notification prompt (granted or denied) in the browser OR the
// native iOS/Android app.
function skipNotifySync(): boolean {
  if (typeof window !== "undefined" && "Notification" in window) {
    if (Notification.permission !== "default") return true;
  }
  return false;
}

async function skipNotifyNative(): Promise<boolean> {
  if (!isNative()) return false;
  try {
    const { FirebaseMessaging } = await import("@capacitor-firebase/messaging");
    const perm = await FirebaseMessaging.checkPermissions();
    return perm.receive === "granted" || perm.receive === "denied";
  } catch {
    return false;
  }
}

function NewPactaraFlow() {
  const version = useAppVersion();
  const navigate = useNavigate();
  // Leaving from the first step: back to where the member came from.
  const leave = useBack({ to: "/home" });
  const queryClient = useQueryClient();
  const getProfile = useServerFn(getProfileOverview);
  const { data: profile } = useQuery({
    queryKey: ["profile-overview"],
    queryFn: () => getProfile(),
    staleTime: 60_000,
  });
  const firstName = (profile?.name ?? "").trim().split(/\s+/)[0] ?? "";
  const [stepIdx, setStepIdx] = useState(0);

  // Goals are per-challenge, so the goal step always starts empty.
  const [personalGoal, setPersonalGoal] = useState("");

  const [groupName, setGroupName] = useState("");
  const [duration, setDuration] = useState<30 | 60 | 90 | "custom">(30);
  const [customDays, setCustomDays] = useState("");
  const [about, setAbout] = useState("");
  const [today] = useState(() => deviceToday());
  const [endDate, setEndDate] = useState<string | null>(null);
  const [endSheet, setEndSheet] = useState(false);
  const [invitedFriends, setInvitedFriends] = useState<string[]>([]);
  // Reserved up-front so invite links point at the group's join screen.
  const [pendingGroupId] = useState(() =>
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : undefined,
  );

  const [skipNotify, setSkipNotify] = useState<boolean>(() => skipNotifySync());
  useEffect(() => {
    let cancelled = false;
    skipNotifyNative().then((v) => {
      if (!cancelled && v) setSkipNotify(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const STEPS = useMemo<StepKey[]>(
    () => (skipNotify ? ALL_STEPS.filter((s) => s !== "notify") : ALL_STEPS),
    [skipNotify],
  );

  const step = STEPS[stepIdx];
  const progress = ((stepIdx + 1) / STEPS.length) * 100;

  // Goals are personal to each member now, so the group is named neutrally.
  const goalLabel = "Accountability";
  const goalEmoji = "🔥";

  const ensureGroupName = () => {
    if (!groupName && firstName.trim()) setGroupName(`${firstName.trim()}'s Crew`);
  };


  // The new crew is created by now: Home opens on it.
  const openNewCrewOnHome = () => {
    if (pendingGroupId && typeof localStorage !== "undefined") localStorage.setItem("active-group-id", pendingGroupId);
    // Replace: Back from Home must never reopen this finished form.
    navigate({ to: "/home", replace: true });
  };

  const hasBlocked = useWordFilter();
  const next = () => {
    if ((step === "group" && (hasBlocked(groupName) || hasBlocked(about))) || (step === "goal" && hasBlocked(personalGoal))) { setFinishError(BLOCKED_WORDS_MESSAGE); return; }
    if (step === "group") ensureGroupName();
    if (step === "invite") {
      openNewCrewOnHome();
      return;
    }
    setStepIdx((i) => Math.min(i + 1, STEPS.length - 1));
  };
  const back = () => {
    if (step === "invite") {
      // Group already exists at this point — don't step back into creation.
      openNewCrewOnHome();
      return;
    }
    if (stepIdx === 0) leave();
    else setStepIdx((i) => i - 1);
  };


  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<string | null>(null);

  const finish = async () => {
    if (finishing) return;
    setFinishError(null);
    setFinishing(true);
    try {
      const finalGroupName = groupName.trim() || `${goalLabel} Crew`;
      const durationDays = duration === "custom" && endDate ? pactDaysThrough(today, endDate) : duration === "custom" ? 30 : duration;
      await createGroupForUser({
        data: {
          id: pendingGroupId,
          name: finalGroupName,
          emoji: goalEmoji,
          durationDays,
          ...(duration === "custom" && endDate ? { endDate } : {}),
          ...(about.trim() ? { about: about.trim() } : {}),
          frequency: "daily",
          daysPerWeek: 7,
          discoverable: true,

        },
      });
      const goal = personalGoal.trim();
      if (pendingGroupId && goal) {
        await setMemberGoal({ data: { groupId: pendingGroupId, goal } });
      }
      await queryClient.invalidateQueries({ queryKey: ["my-groups"] });
      // Group now exists — move on to inviting people into it.
      setStepIdx(STEPS.indexOf("invite"));
      setFinishing(false);
    } catch (e) {
      const msg = writeErrorMessage(e, e instanceof Error ? e.message : "Something went wrong");
      setFinishError(msg);
      setFinishing(false);
    }

  };

  const canContinue = (() => {
    switch (step) {
      case "group":
        return groupName.trim().length > 0;
      case "commitment":
        return duration !== "custom" || endDate !== null;
      case "goal":
        return personalGoal.trim().length > 0;
      case "invite":
        return canContinueInviteStep(invitedFriends.length);
      default:
        return true;
    }
  })();

  if (step === "greeting") {
    const days = duration === "custom" ? (endDate ? pactDaysThrough(today, endDate) : 30) : duration;
    const frequencyLabel = crewRuleLabel({ frequency: "daily", days_per_week: 7 });
    return (
      <>
        <GreetingStep
          firstName={firstName}
          days={days}
          goalLabel={goalLabel}
          goalEmoji={version === "new" ? "" : goalEmoji}
          personalGoal={personalGoal.trim()}
          frequencyLabel={frequencyLabel}
          onContinue={finish}
          onBack={back}
        />

        {finishing && (
          <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl px-6 py-5 text-[15px] font-medium">
              Creating your group…
            </div>
          </div>
        )}
        {finishError && (
          <div
            className="fixed bottom-6 inset-x-6 z-50 rounded-xl bg-red-600 text-white px-4 py-3 text-[14px]"
            role="alert"
          >
            {finishError}
          </div>
        )}
      </>
    );
  }


  return (
    <div
      className="h-[100dvh] w-full flex flex-col px-6 pb-8 overflow-hidden"
      style={{
        background: "#FFFFFF",
        fontFamily: "Inter, system-ui, sans-serif",
        color: TEXT,
        paddingTop: 32,
      }}
    >
      <div className="flex items-center gap-3">
        <button onClick={back} aria-label="Back" className="-ml-1 p-1 shrink-0">
          <ChevronLeft size={22} />
        </button>
        <div
          className="flex-1 h-[5px] rounded-full overflow-hidden"
          style={{ background: TRACK }}
        >
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${progress}%`, background: PURPLE }}
          />
        </div>
      </div>

      <div className="mt-10 flex-1 flex flex-col min-h-0 overflow-y-auto">
        {step === "group" && (
          <GroupStep
            groupName={groupName}
            setGroupName={(v: string) => { setGroupName(v); setFinishError(null); }}
            firstName={firstName}
            goalLabel={goalLabel}
            goalEmoji={version === "new" ? "" : goalEmoji}
            about={about}
            setAbout={(v: string) => { setAbout(v); setFinishError(null); }}
          />
        )}
        {step === "commitment" && (
          <CommitmentStep
            goalLabel={goalLabel.toLowerCase()}
            goalId={null}
            duration={duration}
            setDuration={(v) => { setDuration(v); if (v !== "custom") setEndDate(null); }}
            customDays={customDays}
            setCustomDays={setCustomDays}
            endDatePicker={<PactEndDateCard today={today} endDate={duration === "custom" ? endDate : null} onOpen={() => setEndSheet(true)} />}

          />
        )}
        {step === "invite" && (
          <InviteStep
            firstName={firstName}
            friends={invitedFriends}
            setFriends={setInvitedFriends}
            groupId={pendingGroupId}
          />
        )}
        <PactEndDateSheet open={endSheet} onOpenChange={setEndSheet} today={today} endDate={duration === "custom" ? endDate : null} onSet={(iso) => { setEndDate(iso); setDuration("custom"); }} />
        {step === "notify" && <NotifyStep onAllow={next} />}
        {step === "goal" && (
          <PersonalGoalStep goal={personalGoal} setGoal={(v: string) => { setPersonalGoal(v); setFinishError(null); }} />
        )}
      </div>

      <div className="flex flex-col items-center gap-3 pt-6">
        {finishError && <p role="alert" className="w-full text-[14px] font-semibold" style={{ color: "#DC2626" }}>{finishError}</p>}
        {step === "notify" ? null : (
          <PrimaryButton disabled={!canContinue} onClick={next} label="Continue" withArrow />
        )}
      </div>
    </div>
  );
}
