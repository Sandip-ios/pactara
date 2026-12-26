import type { LibraryExercise } from "../exercise-library";
import type { WallExercise } from "./explore-wall";

export const EXPLORE_MEALS_KEY = ["explore-meals"] as const;

/** Exercises with a drawing that are worth browsing: strength moves, not stretches, cardio or a member's own. */
const WALL_CATEGORIES = ["strength", "olympic", "plyometrics"];

/** A library exercise as the wall shows it, or null when it does not belong there. */
export function toWallExercise(e: LibraryExercise): WallExercise | null {
  if (e.custom || !e.imageStart || !e.primary.length || !WALL_CATEGORIES.includes(e.category))
    return null;
  return {
    id: e.id,
    name: e.name,
    muscles: e.primary,
    equipment: e.equipment,
    level: e.difficulty,
    img: e.imageStart,
    img2: e.imagePeak,
  };
}
