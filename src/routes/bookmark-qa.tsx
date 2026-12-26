import { createFileRoute } from "@tanstack/react-router";
import { MoreLikeThis } from "@/components/redesign/explore/MoreLikeThis";
import { ExploreRecipeSaveButton } from "@/components/redesign/explore/ExploreRecipe";
import { RecipeView } from "@/components/redesign/RecipeView";
import type { WallMeal } from "@/lib/explore/explore-meals";
import type { WallWorkout } from "@/lib/explore/explore-wall";
import type { MealRecipe } from "@/lib/meal-plans/types";
import "@/components/redesign/explore/explore.css";

type QaSearch = { view?: string; saved?: number };

export const Route = createFileRoute("/bookmark-qa")({
  validateSearch: (search: Record<string, unknown>): QaSearch => ({
    view: typeof search["view"] === "string" ? search["view"] : undefined,
    saved: search["saved"] === 1 || search["saved"] === "1" ? 1 : 0,
  }),
  head: () => ({ meta: [{ title: "Discover bookmark QA" }] }),
  component: BookmarkQa,
});

const meal: WallMeal = {
  s: "cottage-cheese-with-pineapple",
  n: "Cottage cheese with pineapple",
  t: "b",
  m: 5,
  k: 250,
  p: 20,
  i: "Cottage cheese",
  f: "v",
  c: "F59E0B",
};
const otherMeal: WallMeal = {
  ...meal,
  s: "apple-cinnamon-protein-oats",
  n: "Apple cinnamon protein oats",
  i: "Oats",
};
const workout: WallWorkout = {
  code: "qa-workout",
  name: "Maya's lower body",
  pactara: false,
  author: "Maya",
  coverUrl: "/plan-photos-m/glutes.webp",
  drawing: null,
  drawings: [],
  exercises: 4,
  minutes: 25,
  equipment: "dumbbells",
  muscles: ["glutes"],
  exerciseNames: ["Goblet squat"],
  saves: 12,
  savesWeek: 2,
  didIt: 4,
  createdAt: "2026-12-26T00:00:00Z",
  myCopyId: null,
  myCopyEdited: false,
};
const recipe: MealRecipe = {
  slug: meal.s,
  name: meal.n,
  sort_order: 1,
  meal: "breakfast",
  servings: 1,
  servings_note: null,
  time: "5 min",
  kcal: 250,
  protein_g: 20,
  carbs_g: 20,
  fat_g: 5,
  net_carbs_g: null,
  per_serving: true,
  ingredients: ["1 cup cottage cheese", "1/2 cup pineapple"],
  steps: ["Stir everything together."],
  notes: [],
};

function BookmarkQa() {
  const { view = "meal", saved = 0 } = Route.useSearch();
  if (view === "recipe") {
    return (
      <RecipeView
        recipe={recipe}
        canSeeNutrition
        onBack={() => undefined}
        photoUrl="/meal-photos-m/cottage-cheese-with-pineapple.webp"
        bottom={
          <ExploreRecipeSaveButton
            saved={saved === 1}
            disabled={false}
            onClick={() => undefined}
          />
        }
      />
    );
  }
  const isWorkout = view === "workout";
  return (
    <MoreLikeThis
      key={`${view}-${saved}`}
      likeKey={isWorkout ? "w.qa-workout" : `m.${meal.s}`}
      meals={isWorkout ? [] : [saved === 1 ? { ...meal, h: 1 as const } : meal, otherMeal]}
      mealsState="ok"
      exercises={[]}
      exercisesLoading={false}
      plans={[]}
      plansLoading={false}
      workouts={isWorkout ? [{ ...workout, myCopyId: saved === 1 ? "saved-copy" : null }] : []}
      workoutsLoading={false}
      daily={{ wall: null, cards: [], userId: null, today: "2026-12-26", done: true }}
      wallChips={[]}
      picked={[]}
      onTogglePick={() => undefined}
      onLeave={() => undefined}
    />
  );
}
