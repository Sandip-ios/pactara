import { Repeat } from "lucide-react";
import { ExerciseThumb } from "@/components/workout/WorkoutBits";
import type { LibraryExercise } from "@/lib/exercise-library";
import "./circuit.css";

/** The purple tile in front of a circuit's name. */
export function CircuitIcon() {
  return <span className="cir-icon" aria-hidden><Repeat size={20} strokeWidth={2.25} /></span>;
}

/** An exercise's drawing, or its initials when it has none. */
export function CircuitThumb({ name, image, ex }: { name: string; image: string | null; ex: LibraryExercise | null | undefined }) {
  const src = ex?.imageStart ?? image;
  if (!src) return <ExerciseThumb name={name} primary={ex?.primary ?? []} image={null} size={48} radius={12} />;
  return <span className="cir-thumb" style={ex?.imageBg ? { background: ex.imageBg } : undefined} aria-hidden><img src={src} alt="" loading="lazy" /></span>;
}
