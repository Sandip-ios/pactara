import { MealPicker } from "@/components/redesign/MealViews";
import { getMeal } from "@/lib/meals.functions";
import { makeVideoPoster } from "@/lib/video-poster";
import { createFileRoute, useBlocker, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getCheckInCelebrationData, recordCheckIn, type CelebrationData } from "@/lib/daily-posts.functions";
import { supabase } from "@/integrations/supabase/client";

import { clearCheckInPhoto, getCheckInPhoto, setCheckInPhotoBlob } from "@/lib/checkin-photo-store";
import { saveCheckInDraft, loadCheckInDraft, clearCheckInDraft } from "@/lib/checkin-draft-store";
import CheckInCelebrationModal from "@/components/CheckInCelebrationModal";
import ShareWinScreen from "@/components/share/ShareWinScreen";
import type { ShareCardInput } from "@/lib/share-card";
import { requestAppStoreReview } from "@/lib/app-review";
import { listMyGroups } from "@/lib/groups.functions";
import { AllGroupsToggle } from "./check-in.index";
import { usePartnerState } from "@/hooks/use-partner-state";
import { relationForGroup } from "@/lib/group-display";
import { clearPlanCheckIn, getPlanCheckIn, setPlanCheckIn, type PlanCheckIn } from "@/lib/plan-checkin";
import type { PlanDayResult } from "@/lib/workout-plans";
import { clearWorkoutCheckIn, getWorkoutCheckIn, setWorkoutCheckIn, type WorkoutCheckIn } from "@/lib/active-workout";
import { pendingHealthWorkout, attachHealthWorkout, clearHealthWorkout, isAppleHealthPlatform } from '@/lib/apple-health';
import { healthWorkoutSchema, healthWorkoutName, healthStats, type HealthWorkout } from '@/lib/health-workouts';
import { HealthPostedStats } from '@/components/health/HealthUI';
import { HealthPrompt } from '@/components/health/HealthPrompt';
import { useAppVersion } from "@/hooks/use-app-version";
import { NewCheckInPosted } from "@/components/redesign/NewCheckInPosted";
import { SoloCheckInCelebration } from "@/components/redesign/SoloCheckInCelebration";
import { reloadWidgets } from "@/lib/widget-bridge";
import { markWidgetPromptDue } from "@/lib/widget-prompt";
import { postedCrew } from "@/lib/new-posted";
import { clearNewCheckIn, readNewCheckIn, writeNewCheckIn } from "@/lib/redesign-checkin";
import { NewCheckInCompose, type ComposeCrewChip } from "@/components/redesign/NewCheckInCompose";
import { restoreCrewSelection, shouldConfirmClipDiscard } from "@/lib/new-checkin-form";
import { NewSheet, NewSheetButton, NewSheetRow } from "@/components/redesign/NewSheet";
import { getGroupsToday, type GroupToday } from "@/lib/group-today.functions";
import { crewsStillCounting } from "@/lib/pact-cycle";
import { checkInUploadError, checkInUploadPath } from "@/lib/checkin-upload";
import { composeBackRoute } from "@/lib/native-camera-flow";

const SHARE_HIDE_KEY = "checkin-share-hide";
const PURPLE = "#7C3AED";
const MEDIA_UPLOAD_TIMEOUT_MS = 45_000;
const POST_TIMEOUT_MS = 30_000;
const ATTEMPT_KEY = "pactara:checkin-attempt";
type CheckInAttempt = { id: string; mediaKey: string | null; mediaPath: string | null };
function mediaKeyOf(blob: Blob | null) { return blob ? `${blob.type}:${blob.size}` : null; }
function saveCheckInAttempt(a: CheckInAttempt) { try { sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(a)); } catch { /* private mode */ } }
function clearCheckInAttempt() { try { sessionStorage.removeItem(ATTEMPT_KEY); } catch { /* private mode */ } }
/** The current check-in attempt, kept until a save succeeds; new media starts a new attempt. */
function checkInAttempt(blob: Blob | null): CheckInAttempt {
  const key = mediaKeyOf(blob);
  try {
    const saved = JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? "null") as CheckInAttempt | null;
    if (saved?.id && saved.mediaKey === key) return saved;
  } catch { /* fall through */ }
  const fresh = { id: crypto.randomUUID(), mediaKey: key, mediaPath: null };
  saveCheckInAttempt(fresh);
  return fresh;
}
const CELEBRATION_TIMEOUT_MS = 8_000;


const ACTIVITIES = [
  { id: "meal", emoji: "🥗", label: "Meal" },
  { id: "workout", emoji: "💪", label: "Workout" },
  { id: "run", emoji: "🏃", label: "Run" },
  { id: "progress", emoji: "📸", label: "Progress" },
  { id: "sleep", emoji: "😴", label: "Sleep" },
  { id: "water", emoji: "💧", label: "Water" },
  { id: "meditation", emoji: "🧘", label: "Meditation" },
];

export const Route = createFileRoute("/_authenticated/check-in/notes")({
  head: () => ({ meta: [
    { title: "Save your check-in · Pactara" },
    { name: "description", content: "Save your video and celebrate showing up with your Pactara crew." },
    { property: "og:title", content: "Save your check-in · Pactara" },
    { property: "og:description", content: "Save your video and celebrate showing up with your Pactara crew." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: NotesPage,
});

function getActiveGroupId(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem("active-group-id");
}

async function resolveGroupId(userId: string): Promise<string | null> {
  const preferred = getActiveGroupId();
  if (preferred) {
    const { data: member } = await supabase
      .from("group_members")
      .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
      .eq("user_id", userId)
      .eq("group_id", preferred)
      .maybeSingle();
    if (member?.group_id) return member.group_id;
  }
  const { data: membership } = await supabase
    .from("group_members")
    .select("group_id, joined_at, groups!inner(ended_at)").is("groups.ended_at", null)
    .eq("user_id", userId)
    .order("joined_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return membership?.group_id ?? null;
}

async function uploadCheckInPhotoOnce(blob: Blob, solo: boolean): Promise<string> {
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;
  if (!userId) throw new Error("You're signed out. Sign in and try again.");
  const groupId = solo ? null : await resolveGroupId(userId);
  if (!solo && !groupId) throw new Error("Couldn't find your crew. Try again.");
  const mime = blob.type || "image/jpeg";
  const ext = mime.startsWith("video/")
    ? (mime.split("/")[1]?.split(";")[0] || "mp4").replace("quicktime", "mov")
    : (mime.split("/")[1]?.split(";")[0] || "jpg").replace("jpeg", "jpg");
  const path = checkInUploadPath(groupId, userId, `${userId}-checkin-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`);
  const { error } = await supabase.storage
    .from("chat-photos")
    .upload(path, blob, { contentType: mime, upsert: false });
  if (error) throw error;
  if (mime.startsWith("video/")) {
    // Best effort: a small preview frame lets the feed paint instantly.
    try {
      const poster = await makeVideoPoster(blob);
      if (poster) {
        await supabase.storage
          .from("chat-photos")
          .upload(`${path}.poster.jpg`, poster, { contentType: "image/jpeg", upsert: false });
      }
    } catch {
      /* the video still posts without a poster */
    }
  }
  return path;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

/** Never post a media-less check-in when a weak connection stalls the upload. */
async function uploadCheckInPhoto(blob: Blob, solo: boolean): Promise<string> {
  return withTimeout(
    uploadCheckInPhotoOnce(blob, solo),
    MEDIA_UPLOAD_TIMEOUT_MS,
    "Media upload timed out",
  );
}

function NotesPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const version = useAppVersion();
  const [selected, setSelectedState] = useState<string[] | null>(null);
  const [followers, setFollowers] = useState(false);
  const [mealId, setMealId] = useState<string | null>(null);
  const [mealPicker, setMealPicker] = useState(false);
  const meal = useQuery({queryKey:["meal",mealId],queryFn:()=>mealId?getMeal({data:{id:mealId}}):Promise.resolve(null),enabled:!!mealId&&version==="new"});
  const draftGroupIds = useRef<string[] | null>(null);
  const [postedExit, setPostedExit] = useState(false);
  const [doneGroups, setDoneGroups] = useState<GroupToday[]>([]);
  const [note, setNote] = useState("");
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [allGroups, setAllGroups] = useState(false);
  // The plan day this check-in finishes (a plan workout's Workout done).
  const [planDay, setPlanDay] = useState<PlanCheckIn | null>(null);
  const [planResult, setPlanResult] = useState<PlanDayResult | null>(null);
  // The logged workout this check-in posts with (from "Workout done").
  const [workout, setWorkout] = useState<WorkoutCheckIn | null>(null);
  const [healthWorkout, setHealthWorkout] = useState<HealthWorkout | null>(null);
  const [healthUserId, setHealthUserId] = useState<string | null>(null);
  const [firstCheckIn, setFirstCheckIn] = useState(false);
  const { data: groupsData } = useQuery({
    queryKey: ["my-groups"],
    queryFn: () => listMyGroups(),
    staleTime: 60_000,
  });
  const myGroups = groupsData?.groups ?? [];
  const { data: partnerState } = usePartnerState();
  const { data: todayData } = useQuery({ queryKey: ["groups-today"], queryFn: () => getGroupsToday(), staleTime: 30_000, enabled: version === "new" });
  const composeCrews: ComposeCrewChip[] = crewsStillCounting(todayData?.groups ?? []).map((g) => {
    const relation = relationForGroup(g.id, partnerState);
    return { id: g.id, name: relation?.name ?? g.name, emoji: relation?.emoji ?? g.emoji ?? null, inToday: g.members.find((m) => m.isYou)?.status === "done" };
  });
  const setSelected = (ids: string[]) => {
    setSelectedState(ids);
    const session = readNewCheckIn();
    writeNewCheckIn({ groupIds: ids, returnCrewId: session?.returnCrewId ?? null, ...(session?.returnToActivity ? { returnToActivity: true } : {}) });
  };
  const picked = selected ?? [];
  // No active crews: the check-in goes to "Just me" (personal streak).
  const solo = version === "new" && !!todayData && composeCrews.length === 0;
  const [soloDone, setSoloDone] = useState<{ streak: number; today: string } | null>(null);
  const activeGroupName = (() => {
    const id = getActiveGroupId();
    const g = myGroups.find((x) => (x.id as string) === id) ?? myGroups[0];
    if (!g) return null;
    const relation = relationForGroup(g.id as string, partnerState);
    const emoji = relation?.emoji ?? g.emoji;
    return `${emoji ? `${emoji} ` : ""}${relation?.name ?? g.name}`;
  })();
  const celebrationGroupName = (() => {
    const id = getActiveGroupId();
    const group = myGroups.find((g) => (g.id as string) === id) ?? myGroups[0];
    if (!group) return null;
    const relation = relationForGroup(group.id as string, partnerState);
    return relation?.name ?? group.name;
  })();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [draftRestored, setDraftRestored] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);

  useEffect(() => {
    const plan = getPlanCheckIn();
    if (plan) {
      setPlanDay(plan);
      setActivity((a) => a ?? plan.activity);
    }
    const logged = getWorkoutCheckIn();
    if (logged) {
      setWorkout(logged);
      setActivity((a) => a ?? "workout");
    }
    void supabase.auth.getUser().then(({ data }) => {
      const userId = data.user?.id;
      if (!userId || !isAppleHealthPlatform()) return;
      setHealthUserId(userId);
      if (plan || logged) { clearHealthWorkout(); return; }
      const health = pendingHealthWorkout(userId);
      if (health) { setHealthWorkout(health); setActivity(/run|walk/i.test(health.type) ? 'run' : 'workout'); }
    });
    const existing = getCheckInPhoto();
    if (existing) {
      setPhotoPreview(existing.previewUrl);
      return;
    }
    // No fresh capture — restore a saved draft (media survives app restarts
    // via IndexedDB, unlike the in-memory photo store).
    let cancelled = false;
    void loadCheckInDraft().then((draft) => {
      if (cancelled || !draft) return;
      if (draft.blob) {
        setCheckInPhotoBlob(draft.blob);
        setPhotoPreview(getCheckInPhoto()?.previewUrl ?? null);
      }
      setNote(draft.note ?? "");
      setActivity(draft.activity ?? null);
      if (draft.planDay) {
        setPlanDay(draft.planDay);
        setPlanCheckIn(draft.planDay, false);
      }
      if (draft.workout) {
        setWorkout(draft.workout);
        setWorkoutCheckIn(draft.workout);
      }
      if (draft.health && isAppleHealthPlatform()) {
        const savedHealth = draft.health;
        void supabase.auth.getUser().then(({ data }) => {
          const userId = data.user?.id;
          if (!userId || userId !== savedHealth.userId) return;
          const parsed = healthWorkoutSchema.safeParse(savedHealth.workout);
          if (parsed.success) { setHealthWorkout(parsed.data); setHealthUserId(userId); attachHealthWorkout(userId, parsed.data); }
        });
      }
      setAllGroups(draft.allGroups ?? false);
      draftGroupIds.current = draft.groupIds ?? null;
      setFollowers(draft.shareWithFollowers === true);
      setMealId(draft.mealId ?? null);
      setDraftRestored(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  type ShareState = {
    photoUrl: string | null;
    media: Blob | null;
    celebration: CelebrationData;
    /** Badges this check-in unlocked in the celebrated group. */
    newBadges: number[];
    /** The one streak number the badge, the card and the share card all show. */
    streak: number;
    activity: string | null;
    countedByGroup: Record<string, boolean>;
    streakByGroup: Record<string, number>;
    badgesByGroup: Record<string, number[]>;
  };
  const [shareData, setShareData] = useState<ShareState | null>(null);
  const [shareScreenOpen, setShareScreenOpen] = useState(false);

  const getCelebrationFn = useServerFn(getCheckInCelebrationData);
  // Warm the celebration data in the background so the modal opens with real numbers.
  useQuery({
    queryKey: ["checkin-celebration-prefetch"],
    queryFn: () => getCelebrationFn({ data: { groupId: getActiveGroupId() } }),
    staleTime: 30_000,
  });

  const finalizeAndExit = (plan: PlanDayResult | null = planResult) => {
    const newSession = version === "new" ? readNewCheckIn() : null;
    if (version === "new") clearNewCheckIn();
    sessionStorage.setItem("checkin-celebrate", "1");
    clearCheckInPhoto();
    queryClient.invalidateQueries({ queryKey: ["pending-checkins"] });
    queryClient.invalidateQueries({ queryKey: ["group-feed"] });
    queryClient.invalidateQueries({ queryKey: ["home-crew"] });
    if (version === "new") {
      queryClient.invalidateQueries({ queryKey: ["groups-today"] });
      // iPhone widget: redraw now, and offer the add-widget sheet once on Home.
      reloadWidgets();
      markWidgetPromptDue();
    }
    // Finishing the last day of a plan lands on the "Plan complete" celebration.
    if (plan?.completed) {
      navigate({ to: "/groups", search: { tab: "plans", complete: plan.slug } });
      return;
    }
    if (newSession?.returnToActivity) {
      navigate({ to: "/activity", replace: true });
      return;
    }
    const returnCrewId = newSession?.returnCrewId;
    if (returnCrewId) navigate({ to: "/crews/$groupId", params: { groupId: returnCrewId } });
    else navigate({ to: "/home" });
  };

  const recordCheckInFn = useServerFn(recordCheckIn);
  const mutation = useMutation({
    mutationFn: async (vars: {
      note?: string;
      activity?: string;
      photoUrl?: string;
      groupId?: string | null;
      groupIds?: string[] | null;
      planDay?: { userPlanId: string; week: number; day: number } | null;
      workoutSessionId?: string | null;
      healthWorkout?: HealthWorkout | null;
      shareWithFollowers?: boolean;
      mealId?: string | null;
      solo?: boolean;
      attemptId?: string | null;
    }) =>
      recordCheckInFn({ data: vars }),
  });

  const submit = async () => {
    if (submitting || mutation.isPending) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      const newSelection = version === "new" ? picked : null;
      if (version === "new" && !solo) {
        if (!picked.length) return;
        try { localStorage.setItem("active-group-id", picked[0]!); } catch { /* private mode */ }
      }
      const activeGroupId = newSelection?.[0] ?? getActiveGroupId();
      let photoUrl: string | undefined;
      const photo = getCheckInPhoto();
      if (healthWorkout && !photo?.blob.type.startsWith('video/')) {
        setSubmitError('Add a video to check in with this Health workout.');
        return;
      }
      // One attempt per check-in: a retry reuses its id and the already-uploaded media.
      const attempt = checkInAttempt(photo?.blob ?? null);
      if (photo && attempt.mediaPath) photoUrl = attempt.mediaPath;
      else if (photo) {
        try {
          photoUrl = await uploadCheckInPhoto(photo.blob, solo);
          saveCheckInAttempt({ ...attempt, mediaPath: photoUrl });
        } catch (error) {
          console.error("check-in media upload failed", error);
          // Never post without the media the user captured — keep it and let
          // them retry once they have a better connection.
          setSubmitError(checkInUploadError(error, photo.blob.type.startsWith("video/")));
          return;
        }
      }
      const vars = {
          note: note || undefined,
          activity: activity || undefined,
          photoUrl,
          groupId: activeGroupId,
          groupIds: version === "new" && newSelection?.length ? newSelection : allGroups && myGroups.length > 1 ? myGroups.map((g) => g.id as string) : null,
          planDay: planDay ? { userPlanId: planDay.userPlanId, week: planDay.week, day: planDay.day } : null,
          workoutSessionId: workout?.sessionId ?? null,
          healthWorkout,
          ...(version === "new" && followers ? { shareWithFollowers: true } : {}),
          ...(version === "new" && mealId ? { mealId } : {}),
          attemptId: attempt.id,
          ...(solo ? { solo: true, groupIds: null } : {}),
        };
      const post = () => withTimeout(mutation.mutateAsync(vars), POST_TIMEOUT_MS, "Posting timed out. Please try again.");
      // On a timeout, ask again with the same attempt: the server returns what it already saved.
      const result = await post().catch(() => post());
      clearCheckInAttempt();
      const newBadges = (result as { newBadges?: number[] } | undefined)?.newBadges ?? [];
      setFirstCheckIn(result.firstCheckIn);
      clearHealthWorkout();
      queryClient.invalidateQueries({ queryKey: ['apple-health'] });
      const plan = (result as { plan?: PlanDayResult | null } | undefined)?.plan ?? null;
      if (workout) {
        clearWorkoutCheckIn();
        queryClient.invalidateQueries({ queryKey: ["lift-history"] });
      }
      if (planDay) {
        clearPlanCheckIn();
        setPlanResult(plan);
        queryClient.invalidateQueries({ queryKey: ["my-plans"] });
      }

      if (result.solo) {
        void clearCheckInDraft();
        queryClient.invalidateQueries({ queryKey: ["personal-streak"] });
        queryClient.invalidateQueries({ queryKey: ["home-social-posts"] });
        setSoloDone({ streak: result.soloStreak, today: result.today });
        return;
      }
      queryClient.invalidateQueries({ queryKey: ["pending-checkins"] });
      queryClient.invalidateQueries({ queryKey: ["group-feed"] });
      queryClient.invalidateQueries({ queryKey: ["rest-day-info"] });
      queryClient.invalidateQueries({ queryKey: ["home-crew"] });
      queryClient.invalidateQueries({ queryKey: ["my-badges"] });
      let postedGroups: GroupToday[] = [];
      if (version === "new") {
        await queryClient.invalidateQueries({ queryKey: ["groups-today"] });
        const fresh = await queryClient.fetchQuery({ queryKey: ["groups-today"], queryFn: () => getGroupsToday(), staleTime: 0 }).catch(() => null);
        const ids = newSelection?.length ? newSelection : activeGroupId ? [activeGroupId] : [];
        if (fresh) postedGroups = ids.flatMap((id) => fresh.groups.filter((g) => g.id === id));
        setDoneGroups(postedGroups);
      }

      const posted = result as { streakByGroup?: Record<string, number>; badgesByGroup?: Record<string, number[]>; countedByGroup?: Record<string, boolean> } | undefined;
      const shownCrew = version === "new" ? postedCrew(postedGroups, posted?.countedByGroup ?? {}) : null;
      const celebrationGroupId = shownCrew?.id ?? activeGroupId;
      const shownBadges = shownCrew ? posted?.badgesByGroup?.[shownCrew.id] ?? [] : [];
      // Home announces only badges the Posted screen did not already show.
      const pendingBadges = version === "new" ? newBadges.filter((badge) => !shownBadges.includes(badge)) : newBadges;
      if (typeof sessionStorage !== "undefined") {
        if (pendingBadges.length > 0) sessionStorage.setItem("pending-badge-announce", JSON.stringify(pendingBadges));
        else if (version === "new") sessionStorage.removeItem("pending-badge-announce");
      }

      // Posted — any saved draft for this check-in is no longer needed.
      void clearCheckInDraft();

      const hide = typeof localStorage !== "undefined" && localStorage.getItem(SHARE_HIDE_KEY) === "1";
      if (version === "classic" && hide && newBadges.length === 0 && !(result.firstCheckIn && isAppleHealthPlatform())) {
        finalizeAndExit(plan);
        return;
      }
      const photoForShare = photo ? URL.createObjectURL(photo.blob) : null;
      const celebration: CelebrationData = await withTimeout(
        getCelebrationFn({ data: { groupId: celebrationGroupId, workoutSessionId: workout?.sessionId ?? null } }),
        CELEBRATION_TIMEOUT_MS,
        "Celebration loading timed out",
      ).catch(() => ({ groupId: celebrationGroupId, streakCount: 1, groupName: "Your crew", teammates: [] }));
      // One streak value everywhere: the number the badges were awarded on
      // for the celebrated group (same rule as the celebration data).
      const celebratedGroup = celebration.groupId ?? celebrationGroupId;
      const streak = (celebratedGroup && posted?.streakByGroup?.[celebratedGroup]) || celebration.streakCount;
      const groupBadges = celebratedGroup ? posted?.badgesByGroup?.[celebratedGroup] : undefined;
      setShareData({
        photoUrl: photoForShare,
        media: photo?.blob ?? null,
        celebration: { ...celebration, streakCount: streak },
        newBadges: groupBadges ?? newBadges,
        streak,
        activity: activity ?? null,
        countedByGroup: posted?.countedByGroup ?? {},
        streakByGroup: posted?.streakByGroup ?? {},
        badgesByGroup: posted?.badgesByGroup ?? {},
      });
    } catch (err) {
      console.error("check-in submit failed", err);
      setSubmitError(
        "Couldn't post your check-in — your connection looks weak. Try again, or save it as a draft and share it later.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  // New version: pick the default crews once (draft, then this session, then not-in-yet crews).
  useEffect(() => {
    if (version !== "new" || selected !== null || !todayData) return;
    setSelected(restoreCrewSelection(draftGroupIds.current ?? readNewCheckIn()?.groupIds, composeCrews));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, todayData, draftRestored]);

  const saveDraft = async () => {
    if (savingDraft) return;
    setSavingDraft(true);
    try {
      const photo = getCheckInPhoto();
      const ok = await saveCheckInDraft({
        note,
        activity,
        groupId: getActiveGroupId(),
        allGroups,
        blob: photo?.blob ?? null,
        isVideo: photo ? photo.blob.type.startsWith("video/") : false,
        planDay,
        workout,
        health: healthWorkout && healthUserId ? { userId: healthUserId, workout: healthWorkout } : null,
        ...(version === "new" ? { groupIds: picked, shareWithFollowers: followers, mealId } : {}),
      });
      if (ok) {
        // The draft now owns the blob; drop the in-memory copy and go home,
        // where a draft card lets them resume when they're back online.
        clearCheckInPhoto();
        clearHealthWorkout();
        navigate({ to: "/home" });
      } else {
        setSubmitError("Couldn't save the draft on this device. Please try sharing again.");
      }
    } finally {
      setSavingDraft(false);
    }
  };

  const handleShareClose = () => {
    if (shareData?.photoUrl) URL.revokeObjectURL(shareData.photoUrl);
    // Keep `pending-badge-announce` in sessionStorage so /home shows the
    // dedicated BadgeUnlockedModal after this share sheet closes.
    setShareData(null);
    finalizeAndExit();
    // Ask for an App Store review shortly after a successful check-in.
    setTimeout(() => {
      void requestAppStoreReview();
    }, 1500);
  };

  // Video or photo, the same Share your win screen as the feed and Home.
  const handleShareWin = () => {
    if (shareData?.media) setShareScreenOpen(true);
  };

  const shareInput: ShareCardInput | null = (() => {
    if (!shareData) return null;
    const c = shareData.celebration;
    const relation = relationForGroup(c.groupId ?? getActiveGroupId(), partnerState);
    return {
      streak: shareData.streak,
      crewName: version === "new" ? c.groupName : celebrationGroupName ?? c.groupName,
      relation: relation?.kind === "partner" ? "partner" : relation?.kind === "solo" ? "solo" : "crew",
      activityLabel: ACTIVITIES.find((a) => a.id === shareData.activity)?.label ?? null,
      week: c.week ?? null,
      workout: c.workout ?? null,
    };
  })();

  const isBusy = submitting || mutation.isPending;
  const discarding = useRef(false);
  const blocker = useBlocker({
    disabled: version !== "new",
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && next.pathname !== "/check-in/review" && !discarding.current && shouldConfirmClipDiscard(version, !!photoPreview, !!shareData || !!soloDone, savingDraft),
    withResolver: true,
    enableBeforeUnload: false,
  });
  const discardClip = async () => {
    if (discarding.current) return;
    discarding.current = true;
    await clearCheckInDraft();
    clearCheckInPhoto();
    blocker.reset?.();
    await navigate({ to: "/check-in/camera", replace: true });
  };

  const finishPosted = () => {
    if (firstCheckIn && isAppleHealthPlatform() && !postedExit) {
      setPostedExit(true);
      return;
    }
    handleShareClose();
  };

  return (
    <div
      className="min-h-[100dvh] w-full bg-white flex flex-col"
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
    >
      {version === "new" && <MealPicker open={mealPicker} onClose={()=>setMealPicker(false)} onPick={setMealId} forPost={false} />}
      {soloDone && <SoloCheckInCelebration streak={soloDone.streak} today={soloDone.today}
        onInvite={() => { clearCheckInPhoto(); void navigate({ to: "/new-pactara" }); }}
        onJoin={() => { clearCheckInPhoto(); void navigate({ to: "/crews" }); }}
        onClose={() => { clearCheckInPhoto(); void navigate({ to: "/home" }); }} />}
      {version === "new" ? (!shareData && !soloDone ? <NewCheckInCompose
        src={photoPreview} isVideo={!!getCheckInPhoto()?.blob.type.startsWith("video/")}
        note={note} onNote={setNote} tags={ACTIVITIES} tag={activity} onTag={setActivity}
        hasHealth={!!healthWorkout}
        meal={meal.data ?? null} onMeal={()=>setMealPicker(true)} onRemoveMeal={()=>setMealId(null)}
        attached={workout ? { title: workout.title, line: workout.line } : planDay ? { title: planDay.planName, line: `Week ${planDay.week} · Day ${planDay.day}` } : healthWorkout ? { title: healthWorkoutName(healthWorkout.type), line: healthStats(healthWorkout) } : null}
        crews={composeCrews} selected={picked} onSelected={setSelected} solo={solo}
        followers={followers} onFollowers={setFollowers}
        posting={isBusy} error={submitError ? submitError.replaceAll(" — your", ". Your").replaceAll("—", ",") : null}
        draftRestored={draftRestored} savingDraft={savingDraft}
        onBack={() => navigate({ to: composeBackRoute(getCheckInPhoto()?.blob) })} onPost={() => void submit()} onDraft={() => void saveDraft()}
      /> : null) : <>
      {/* Header */}
      <div className="relative h-14 flex items-center justify-center border-b border-neutral-200 px-4 shrink-0">
        <button
          onClick={() => navigate({ to: "/check-in/camera" })}
          className="absolute left-3 h-10 w-10 flex items-center justify-center"
          aria-label="Back"
        >
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-[17px] font-semibold tracking-tight">New check-in</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-40">
        {/* Photo or video */}
        {photoPreview && (
          <div className="px-6 pt-5 flex justify-center">
            {getCheckInPhoto()?.blob.type.startsWith("video/") ? (
              <video
                src={photoPreview}
                controls
                muted
                autoPlay
                loop
                playsInline
                preload="auto"
                className="w-full max-w-[224px] aspect-[9/16] object-cover rounded-2xl bg-black"
              />
            ) : (
              <img
                src={photoPreview}
                alt="Check-in"
                className="w-full max-w-[224px] aspect-[9/16] object-cover rounded-2xl"
              />
            )}
          </div>
        )}

        {/* Note */}
        <div className="px-6 pt-5">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note…"
            className="w-full bg-transparent outline-none text-[18px] placeholder:text-neutral-400"
          />
        </div>

        {/* Tag your activity */}
        {!healthWorkout && <div className="pt-8">
          <h2 className="px-6 text-[17px] font-bold tracking-tight">Tag your activity</h2>
          <div
            className="ml-6 mt-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ WebkitOverflowScrolling: "touch", scrollSnapType: "x proximity" }}
          >
            <div className="flex w-max gap-2 pr-6">
            {ACTIVITIES.map((a) => {
              const selected = activity === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => setActivity(selected ? null : a.id)}
                  style={{
                    scrollSnapAlign: "start",
                    borderColor: selected ? PURPLE : undefined,
                    color: selected ? PURPLE : undefined,
                    backgroundColor: selected ? `${PURPLE}10` : undefined,
                  }}
                  className={`shrink-0 rounded-full border px-4 py-2.5 flex items-center gap-2 text-[15px] font-medium transition-colors ${
                    selected ? "" : "border-neutral-300 bg-white text-neutral-900"
                  }`}
                >
                  <span className="text-[16px] leading-none">{a.emoji}</span>
                  <span className="whitespace-nowrap">{a.label}</span>
                </button>
              );
            })}
            </div>
          </div>
        </div>}
        <div className="px-6 pt-6">
          {healthWorkout && <div className="ph-no-capture ph-mask mb-3 rounded-[20px] bg-health-surface px-4 py-3">
            <p className="text-[15px] font-bold text-health-ink">{healthWorkoutName(healthWorkout.type)}</p>
            <HealthPostedStats workout={healthWorkout} />
          </div>}
          {workout && (
            <div className="mb-3 rounded-2xl px-4 py-3 text-[14px]" style={{ background: "#EFE9FB", color: PURPLE }}>
              <span className="font-semibold">{workout.title}</span> · {workout.line}
            </div>
          )}
          {planDay && (
            <div className="mb-3 rounded-2xl px-4 py-3 text-[14px]" style={{ background: "#EFE9FB", color: PURPLE }}>
              <span className="font-semibold">{planDay.planName}</span> · Week {planDay.week} · Day {planDay.day}
            </div>
          )}
          {!allGroups && activeGroupName && (
            <div className="mb-3 text-[14px] text-neutral-500">
              Posting to <span className="font-semibold text-neutral-900">{activeGroupName}</span>
            </div>
          )}
          <AllGroupsToggle
            count={myGroups.length}
            value={allGroups}
            onChange={setAllGroups}
            label="Share to all my crews"
          />
        </div>
      </div>

      {/* Share button */}
      <div
        className="fixed inset-x-0 px-4 z-50"
        style={{ bottom: "24px" }}
      >
        {draftRestored && !submitError && (
          <div className="mb-2 rounded-lg bg-purple-50 px-3 py-2 text-[13px] text-center" style={{ color: PURPLE }}>
            Draft restored — tap Share when you're back online.
          </div>
        )}
        {submitError && (
          <div className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-600 text-center">
            {submitError}
          </div>
        )}
        <button
          onClick={submit}
          disabled={isBusy || savingDraft}
          className="w-full rounded-2xl py-4 text-white text-[16px] font-semibold disabled:opacity-60"
          style={{ background: PURPLE }}
        >
          {isBusy ? "Sharing…" : allGroups && myGroups.length > 1 ? "Share to all crews" : "Share"}
        </button>
        {submitError && (
          <button
            onClick={saveDraft}
            disabled={isBusy || savingDraft}
            className="mt-2 w-full rounded-2xl py-4 text-[16px] font-semibold disabled:opacity-60"
            style={{ background: "#EDE6FE", color: PURPLE }}
          >
            {savingDraft ? "Saving…" : "Save as draft"}
          </button>
        )}
      </div>

      </>}

      {version === "new" && <NewSheet open={blocker.status === "blocked"} onOpenChange={(open) => { if (!open) blocker.reset?.(); }} title="Discard this clip?" subtitle="You'll need to record again.">
        <NewSheetRow title="Discard" destructive simple disabled={isBusy} onClick={() => void discardClip()} />
        <NewSheetButton secondary onClick={() => blocker.reset?.()}>Keep editing</NewSheetButton>
      </NewSheet>}

      {version === "new" && shareData && <NewCheckInPosted
        groups={doneGroups}
        countedByGroup={shareData.countedByGroup}
        streakByGroup={shareData.streakByGroup}
        badgesByGroup={shareData.badgesByGroup}
        streak={shareData.streak}
        mediaUrl={shareData.photoUrl}
        isVideo={!!shareData.media?.type.startsWith("video/")}
        description={note}
        {...(shareData.media ? { onShare: handleShareWin } : {})}
        onDone={finishPosted}
      />}
      {version === "classic" && shareData && (
        <CheckInCelebrationModal
          open
          userPhoto={shareData.photoUrl}
          userPhotoIsVideo={!!shareData.media?.type.startsWith("video/")}
          streakCount={shareData.streak}
          groupName={celebrationGroupName ?? shareData.celebration.groupName}
          teammates={shareData.celebration.teammates}
          isPublic={shareData.celebration.isPublic === true}
          newBadges={shareData.newBadges}
          {...(shareData.media ? { onShare: handleShareWin } : {})}
          onDismiss={handleShareClose}
        />
      )}
      {shareData && shareScreenOpen && shareData.media && shareInput && (
        <ShareWinScreen
          media={{ blob: shareData.media, kind: shareData.media.type.startsWith("video/") ? "video" : "photo" }}
          input={shareInput}
          onClose={() => setShareScreenOpen(false)}
        />
      )}
      {shareData && firstCheckIn && version === "classic" && <HealthPrompt firstCheckIn />}
      {shareData && firstCheckIn && version === "new" && postedExit && <HealthPrompt firstCheckIn onFinish={handleShareClose} />}
    </div>
  );
}
