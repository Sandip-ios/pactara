import { exercisesText } from "@/lib/discover-workouts";
import { isPactaraArt } from "@/lib/pactara-art";
import { DiscoverMealSearch } from "./DiscoverMeals";
import { useMealDiscover } from "./DiscoverMealPlans";
import { useMealPlansEnabled } from "@/hooks/use-meal-plans";
import { searchMealPlans } from "@/lib/meal-discover";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Clock, Lock, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchDiscover } from "@/lib/discover-page.functions";
import {
  readRecentSearches,
  recentSearches,
  searchGroups,
  writeRecentSearches,
  type SearchPerson,
  type SearchResults,
} from "@/lib/discover-page";
import { followUser, unfollowUser } from "@/lib/follows.functions";
import { searchPlans, type Plan } from "@/lib/workout-plans";
import { minutesLabel, MEAL_CODE_LABEL, searchWallMeals, type WallMeal } from "@/lib/explore/explore-meals";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import { planKey, type WallPlan } from "@/lib/explore/explore-plans";
import { exploreMemory } from "@/lib/explore/explore-state";
import { dailyKey, dailyNeedsText, dailySearchFocus, mealKey, searchDaily, toWallWorkout, workoutKey, type WallDaily, type WallExercise } from "@/lib/explore/explore-wall";
import { PlanArt, WorkoutArt } from "./explore/ExploreTile";
import type { DiscoverCard } from "@/lib/discover-workouts";
import { DiscoverError, DiscoverImage, DiscoverListSkeleton } from "./DiscoverBits";
import { NewAvatarFallback } from "./NewAvatarFallback";
import { NewConfirmSheet } from "./NewConfirmSheet";
import { AddPicksSheet, ExerciseSheet, MuscleResults, PickTray, PlainExerciseResults } from "./DiscoverExercises";
import { useExerciseLibrary, type LibraryExercise } from "@/lib/exercise-library";
import { searchExercises, searchLayout, understandQuery } from "@/lib/exercise-search";
import { togglePick } from "@/lib/search-selection";

const MUSCLE_CHIPS = ["Chest", "Back", "Shoulders", "Biceps", "Triceps", "Glutes", "Quads", "Hamstrings", "Calves", "Adductors", "Forearms", "Core"];
const POPULAR_CHIPS = ["Hip thrust", "Salmon", "Squat", "Chicken", "Lose fat", "Vegan"];
const GROUP_TITLE: Record<string, string> = { workouts: "Workouts", people: "People", plans: "Plans" };
import type { SearchWorkout } from "@/lib/search-workouts";
import { newToast } from "./new-toast";
export function DiscoverSearch({
  query,
  onQuery,
  plans,
  wallPlans,
  meals,
  wallExercises,
  daily,
  dailyLoading,
  picked,
  onPicked,
  showTray,
  onLike,
  onWorkout,
}: {
  query: string;
  onQuery: (q: string) => void;
  plans: Plan[];
  /** Every plan the member can reach, as the wall shows them (pictures, "Your plan"). */
  wallPlans: readonly WallPlan[];
  /** The wall's recipes, already filtered on the server for this member; null when they may not show (off, loading or failed). */
  meals: readonly WallMeal[] | null;
  /** The exercises More like this can open on. */
  wallExercises: readonly WallExercise[];
  /** Today's workouts by muscle: a muscle's own one leads the Workouts section. */
  daily: readonly WallDaily[];
  dailyLoading: boolean;
  /** The picks are the wall's own, so they stay when the member goes back to it. */
  picked: string[];
  onPicked: (next: string[]) => void;
  /** False while More like this is open on top (it shows the tray itself). */
  showTray: boolean;
  /** Open More like this on an item. */
  onLike: (key: string) => void;
  /** A workout that has no picture of its own opens its sheet, as before. */
  onWorkout: (c: DiscoverCard) => void;
}) {
  const mealsOn = useMealPlansEnabled();
  const mealPlans = useMealDiscover(mealsOn);
  const navigate = useNavigate();
  const [recent, setRecent] = useState<string[]>([]);
  // Coming back to an open search: the words are still there, so the results are too, at once.
  const [debounced, setDebounced] = useState(() => query.trim());
  const [expanded, setExpanded] = useState<string[]>([]);
  const [opened, setOpened] = useState<LibraryExercise | null>(null);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    try {
      setRecent(readRecentSearches(localStorage));
    } catch {
      setRecent([]);
    }
  }, []);
  const save = () => {
    if (query.trim()) {
      const next = recentSearches(recent, query);
      setRecent(next);
      try {
        writeRecentSearches(localStorage, next);
      } catch {
        /* Disabled phone storage. */
      }
    }
  };
  useEffect(() => {
    window.addEventListener("discover-search-submit", save);
    return () => window.removeEventListener("discover-search-submit", save);
  });
  useEffect(() => {
    setExpanded([]);
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  const searchFn = useServerFn(searchDiscover);
  const result = useQuery({
    queryKey: ["discover-search", debounced],
    queryFn: () => searchFn({ data: { q: debounced } }),
    enabled: !!debounced,
    staleTime: 15_000,
    retry: 1,
    // Without a connection it fails at once and shows Try again, instead of loading forever.
    networkMode: "always",
  });
  const values: SearchResults = {
    people: result.data?.people ?? [],
    workouts: result.data?.workouts ?? [],
    plans: plans.filter((p) => result.data?.planIds.includes(p.id)),
    suggestion: result.data?.suggestion ?? null,
  };
  const groupOrder = ["workouts", "people", "plans"];
  const groups = searchGroups(values, expanded).sort((a, b) => groupOrder.indexOf(a.key) - groupOrder.indexOf(b.key));
  const library = useExerciseLibrary();
  const understood = useMemo(() => understandQuery(debounced), [debounced]);
  const exerciseResults = useMemo(
    () => (debounced ? searchExercises(library.data ?? [], debounced, understood) : []),
    [library.data, debounced, understood],
  );
  const layout = useMemo(() => searchLayout(exerciseResults, understood), [exerciseResults, understood]);
  const tabs = layout.kind === "tabs" ? layout : null;
  const byId = useMemo(() => new Map((library.data ?? []).map((e) => [e.id, e])), [library.data]);
  const picks = picked.map((id) => byId.get(id)).filter((e): e is LibraryExercise => !!e);
  const toggle = (id: string) => onPicked(togglePick(picked, id));
  // An exercise the wall has opens More like this; one it leaves out (a stretch, a member's own) opens its sheet as before.
  const openEx = (e: LibraryExercise) => {
    save();
    if (wallExercises.some((x) => x.id === e.id)) onLike(`e.${e.id}`);
    else setOpened(e);
  };
  const openWorkout = (c: DiscoverCard) => {
    save();
    const workout = toWallWorkout(c);
    if (!workout) return onWorkout(c);
    exploreMemory.tapped[workoutKey(c.code)] = workout;
    onLike(workoutKey(c.code));
  };
  const openPlan = (slug: string) => {
    save();
    const plan = wallPlans.find((p) => p.kind === "workout" && p.slug === slug);
    if (plan) onLike(planKey(plan));
    else void navigate({ to: "/plans/$slug", params: { slug } });
  };
  const openMealPlan = (slug: string) => {
    save();
    const plan = wallPlans.find((p) => p.kind === "meal" && p.slug === slug);
    if (plan) onLike(planKey(plan));
    else void navigate({ to: "/meal-plans/$slug", params: { slug } });
  };
  const searchWorkouts = (result.data?.workouts ?? []) as SearchWorkout[];
  const dailyResults = useMemo(() => searchDaily(daily, debounced), [daily, debounced]);
  const dailyRows = dailyResults.map((d) => (
    <div key={d.focus} className="p5-result">
      <Button
        variant="ghost"
        className="p5-result-main"
        onClick={() => {
          save();
          onLike(dailyKey(d));
        }}
      >
        <span className="xs-pic xs-daily">{d.img && <img src={d.img} alt="" decoding="async" style={isPactaraArt(d.img) ? { transform: "translateY(-15%) scale(0.7)" } : undefined} />}</span>
        <span className="min-w-0 flex-1">
          <strong className="line-clamp-2">{d.name}</strong>
          <small>
            <span className="xs-part">Today's workout</span> ·{" "}
            <span className="xs-part">
              {d.exercises} {d.exercises === 1 ? "exercise" : "exercises"}
            </span>{" "}
            · <span className="xs-part">{d.minutes} min</span>
            {dailyNeedsText(d) && (
              <>
                {" "}
                · <span className="xs-part">{dailyNeedsText(d)}</span>
              </>
            )}
          </small>
        </span>
        <ChevronRight />
      </Button>
    </div>
  ));
  const mealResults = mealsOn ? searchMealPlans(mealPlans.data?.plans ?? [], debounced, mealPlans.data?.teen ?? true) : [];
  // Our recipes: only from the list the server filtered for this member.
  const recipeResults = useMemo(() => (mealsOn && meals ? searchWallMeals(meals, debounced) : []), [mealsOn, meals, debounced]);
  // A popular word is offered only when it finds this member something.
  const popular = useMemo(
    () =>
      POPULAR_CHIPS.filter(
        (word) =>
          searchExercises(library.data ?? [], word, understandQuery(word)).length > 0 ||
          (mealsOn && !!meals && searchWallMeals(meals, word).length > 0) ||
          searchPlans(plans, word).length > 0 ||
          (mealsOn && searchMealPlans(mealPlans.data?.plans ?? [], word, mealPlans.data?.teen ?? true).length > 0),
      ),
    [library.data, mealsOn, meals, plans, mealPlans.data],
  );
  const planOf = (slug: string, kind: "workout" | "meal") => wallPlans.find((p) => p.kind === kind && p.slug === slug);
  if (!query.trim())
    return (
      <section className="p5-white p7-empty p7-search-page">
        {recent.length > 0 && (
          <>
            <div className="p7-empty-head">
              <h2>Recent</h2>
              <Button
                variant="ghost"
                className="p5-link text-[15px]"
                onClick={() => {
                  setRecent([]);
                  try {
                    writeRecentSearches(localStorage, []);
                  } catch {
                    /* Disabled phone storage. */
                  }
                }}
              >
                Clear all
              </Button>
            </div>
            {recent.map((text) => (
              <div key={text} className="p7-recent">
                <Clock size={18} className="text-[var(--new-disabled-text)]" />
                <Button variant="ghost" className="p5-result-main text-[16px]" onClick={() => onQuery(text)}>
                  {text}
                </Button>
                <Button
                  variant="ghost"
                  className="p5-icon"
                  aria-label={`Remove ${text}`}
                  onClick={() => {
                    const next = recent.filter((r) => r !== text);
                    setRecent(next);
                    try {
                      writeRecentSearches(localStorage, next);
                    } catch {
                      /* Disabled phone storage. */
                    }
                  }}
                >
                  <X />
                </Button>
              </div>
            ))}
          </>
        )}
        <h2 className="p7-empty-title">Search by muscle</h2>
        <div className="p7-chip-wrap">
          {MUSCLE_CHIPS.map((c) => <Button key={c} variant="ghost" className="p7-qchip" onClick={() => onQuery(c)}>{c}</Button>)}
        </div>
        {popular.length > 0 && (
          <>
            <h2 className="p7-empty-title">Popular</h2>
            <div className="p7-chip-wrap">
              {popular.map((c) => <Button key={c} variant="ghost" className="p7-qchip" onClick={() => onQuery(c)}>{c}</Button>)}
            </div>
          </>
        )}
      </section>
    );
  // A muscle's workout for today is still being built: wait for it, so it does not push the rows down later.
  const dailyWait = dailyLoading && dailySearchFocus(debounced).length > 0;
  if (query.trim() !== debounced || result.isPending || library.isPending || dailyWait || (mealsOn && mealPlans.isPending))
    return (
      <DiscoverListSkeleton n={6} search />
    );
  if (result.isError)
    return (
      <div className="px-4 pt-4">
        <DiscoverError kind="results" retry={() => void result.refetch()} />
      </div>
    );
  if (!groups.length && !mealResults.length && !exerciseResults.length && !recipeResults.length && !dailyResults.length)
    return (
      <>
      <div className="p5-empty">
        <span className="p5-empty-icon">
          <Search size={28} />
        </span>
        <h2>No results for "{query.trim()}"</h2>
        {values.suggestion && (
          <p>
            Did you mean{" "}
            <Button
              variant="ghost"
              className="p5-link h-auto text-[14px]"
              onClick={() => onQuery(values.suggestion ?? "")}
            >
              {values.suggestion}?
            </Button>
          </p>
        )}
        <p>Or try a muscle, a goal like "lose fat", or someone's name.</p>
      </div><DiscoverMealSearch q={debounced} /></>
    );
  const sections = (
    <>
      {dailyRows.length > 0 && !groups.some((g) => g.key === "workouts") && (
        <div>
          <div className="p5-group-heading">
            <h2>Workouts</h2>
          </div>
          {dailyRows}
        </div>
      )}
      {groups.map((group) => (
        <div key={group.key}>
          <div className="p5-group-heading">
            <h2>{GROUP_TITLE[group.key] ?? group.key}</h2>
            {group.seeAll && !expanded.includes(group.key) && (
              <Button
                variant="ghost"
                className="p5-link text-[13px]"
                onClick={() => {
                  save();
                  if (group.key === "workouts")
                    void navigate({ to: "/discover/workouts", search: { q: query.trim() } });
                  else setExpanded((e) => [...e, group.key]);
                }}
              >
                {group.seeAll}
              </Button>
            )}
          </div>
          {group.key === "workouts" && dailyRows}
          {group.key === "people"
            ? values.people.slice(0, expanded.includes("people") ? undefined : 3).map((person) => (
                <PeopleResult
                  key={person.id}
                  person={person}
                  onOpen={() => {
                    save();
                    void navigate({ to: "/m/$userId", params: { userId: person.id } });
                  }}
                />
              ))
            : group.key === "workouts"
              ? searchWorkouts.slice(0, 3).map((c) => (
                  <div key={c.code} className="p5-result">
                    <Button
                      variant="ghost"
                      className="p5-result-main"
                      onClick={() => openWorkout(c)}
                    >
                      {toWallWorkout(c)?.drawings.length ? (
                        <span className="xs-pic xs-draw">
                          <WorkoutArt workout={toWallWorkout(c)!} load />
                        </span>
                      ) : (
                        <DiscoverImage
                          url={c.coverUrl}
                          className="h-[52px] w-[52px] rounded-[12px]"
                        />
                      )}
                      <span className="min-w-0 flex-1">
                        <strong className="line-clamp-2">{c.name}</strong>
                        <small>
                          {c.muscleLine && <span className="p5-muscle">{c.muscleLine} · </span>}
                          {exercisesText(c)} · {c.minutes}{" "}
                          min · by {c.author}
                        </small>
                      </span>
                      <ChevronRight />
                    </Button>
                  </div>
                ))
              : values.plans.slice(0, expanded.includes("plans") ? undefined : 3).map((p) => (
                  <div key={p.id} className="p5-result">
                    <Button
                      variant="ghost"
                      className="p5-result-main"
                      onClick={() => openPlan(p.slug)}
                    >
                      <span className="xs-pic">
                        {planOf(p.slug, "workout") && <PlanArt plan={planOf(p.slug, "workout")!} size="s" load />}
                      </span>
                      <span className="min-w-0 flex-1">
                        {planOf(p.slug, "workout")?.mine && <span className="xs-tag">Your plan</span>}
                        <strong className="line-clamp-2">{p.name}</strong>
                        <small>
                          <span className="xs-part">{p.weeks} weeks</span> ·{" "}
                          <span className="xs-part">{p.daysPerWeek} days a week</span> ·{" "}
                          <span className="xs-part">{p.minutes} min</span>
                        </small>
                      </span>
                      <ChevronRight />
                    </Button>
                  </div>
                ))}
        </div>
      ))}
      {mealResults.length > 0 && (
        <div>
          <div className="p5-group-heading">
            <h2>Meal plans</h2>
            {mealResults.length > 3 && !expanded.includes("mealplans") && (
              <Button variant="ghost" className="p5-link text-[13px]" onClick={() => setExpanded((e) => [...e, "mealplans"])}>
                See all {mealResults.length}
              </Button>
            )}
          </div>
          {mealResults.slice(0, expanded.includes("mealplans") ? undefined : 3).map((p) => {
            const plan = planOf(p.slug, "meal");
            return (
              <div key={p.slug} className="p5-result">
                <Button variant="ghost" className="p5-result-main" onClick={() => openMealPlan(p.slug)}>
                  <span className="xs-pic">{plan && <PlanArt plan={plan} size="s" load />}</span>
                  <span className="min-w-0 flex-1">
                    {plan?.mine && <span className="xs-tag">Your plan</span>}
                    <strong className="line-clamp-2">{p.name}</strong>
                    <small>
                      <span className="xs-part">{p.weeks}-week meal plan</span>
                      {plan?.diet ? <> · <span className="xs-part">{plan.diet}</span></> : null}
                    </small>
                  </span>
                  <ChevronRight />
                </Button>
              </div>
            );
          })}
        </div>
      )}
      {recipeResults.length > 0 && (
        <div>
          <div className="p5-group-heading">
            <h2>Recipes</h2>
            {recipeResults.length > 3 && !expanded.includes("recipes") && (
              <Button variant="ghost" className="p5-link text-[13px]" onClick={() => setExpanded((e) => [...e, "recipes"])}>
                See all {recipeResults.length}
              </Button>
            )}
          </div>
          {recipeResults.slice(0, expanded.includes("recipes") ? 60 : 3).map((m) => (
            <div key={m.s} className="p5-result">
              <Button
                variant="ghost"
                className="p5-result-main"
                onClick={() => {
                  save();
                  onLike(mealKey(m.s));
                }}
              >
                <span className="xs-pic">
                  <img src={explorePhotoUrl(m.s, "s")} alt="" loading="lazy" decoding="async" />
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="line-clamp-2">{m.n}</strong>
                  <small>
                    <span className="xs-part">{MEAL_CODE_LABEL[m.t] === "Snacks" ? "Snack" : MEAL_CODE_LABEL[m.t]}</span> ·{" "}
                    <span className="xs-part">{minutesLabel(m.m)}</span>
                    {m.p != null ? <> · <span className="xs-part">{m.p} g protein</span></> : null}
                  </small>
                </span>
                <ChevronRight />
              </Button>
            </div>
          ))}
        </div>
      )}
      <DiscoverMealSearch q={debounced} />
    </>
  );
  return (
    <section className={`p5-white p7-search-page xs-results${picks.length ? " p7-has-tray" : ""}`}>
      {tabs ? (
        <MuscleResults layout={tabs} picked={picked} onToggle={toggle} onOpen={openEx} after={sections} />
      ) : (
        <>
          <PlainExerciseResults results={exerciseResults} picked={picked} onToggle={toggle} onOpen={openEx} />
          {sections}
        </>
      )}
      {showTray && <PickTray picks={picks} layout={tabs} onToggle={toggle} onClear={() => onPicked([])} onAdd={() => setAdding(true)} />}
      {opened && <ExerciseSheet ex={opened} selected={picked.includes(opened.id)} onToggle={() => toggle(opened.id)} onClose={() => setOpened(null)} />}
      {adding && <AddPicksSheet picks={picks} layout={tabs} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); onPicked([]); }} />}
    </section>
  );
}
function PeopleResult({ person, onOpen }: { person: SearchPerson; onOpen: () => void }) {
  const qc = useQueryClient();
  const follow = useServerFn(followUser);
  const unfollow = useServerFn(unfollowUser);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const state =
    person.relationship === "following"
      ? "Following"
      : person.relationship === "requested"
        ? "Requested"
        : "Follow";
  const run = async (remove: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (remove) await unfollow({ data: { target: person.id } });
      else await follow({ data: { target: person.id } });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["discover-search"] }),
        qc.invalidateQueries({ queryKey: ["new-member-profile"] }),
        qc.invalidateQueries({ queryKey: ["new-own-profile"] }),
      ]);
      setOpen(false);
    } catch {
      newToast("Couldn't update follow. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const first = person.name.split(" ")[0] ?? person.name;
  return (
    <div className="p5-result">
      <Button variant="ghost" className="p5-result-main" onClick={onOpen}>
        <span className="new-social-avatar h-11 w-11">
          {person.avatar ? <img src={person.avatar} alt="" /> : <NewAvatarFallback />}
        </span>
        <span className="min-w-0 flex-1">
          <strong className="flex items-center gap-1">
            <span className="truncate">{person.name}</span>
            {person.isPrivate && <Lock size={12} aria-label="Private account" />}
          </strong>
          <small className="line-clamp-2">
            {person.username ? `@${person.username}` : ""}
            {person.username && person.context ? " · " : ""}
            {person.context}
          </small>
        </span>
      </Button>
      {person.isYou ? (
        <span className="text-[12px] text-[var(--new-disabled-text)]">You</span>
      ) : (
        person.canFollow && (
          <Button
            variant="ghost"
            disabled={busy}
            className={`h-[34px] shrink-0 rounded-full px-3 text-[13px] font-bold ${state === "Follow" ? "p5-purple" : "p5-soft"}`}
            onClick={() => {
              if (state === "Follow") void run(false);
              else setOpen(true);
            }}
          >
            {state}
          </Button>
        )
      )}
      <NewConfirmSheet
        open={open}
        onOpenChange={setOpen}
        title={state === "Requested" ? "Cancel follow request?" : `Following ${first}`}
        {...(state === "Following" && person.isPrivate
          ? { subtitle: "You'll need to ask again to see their profile." }
          : {})}
        action={state === "Requested" ? "Cancel request" : "Unfollow"}
        cancelLabel={state === "Requested" ? "Keep request" : "Keep following"}
        busy={busy}
        onConfirm={() => void run(true)}
      />
    </div>
  );
}
