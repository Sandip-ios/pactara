/**
 * Muscle groups and the angles (parts) each one is trained from. An exercise's
 * `exercises.focus` holds one angle key, or null when it has no clear angle
 * (cardio, mobility, full-body). Pure data and helpers, no React.
 */
export const ANGLE_GROUPS = [
  "chest",
  "shoulders",
  "back",
  "traps",
  "glutes",
  "biceps",
  "triceps",
  "legs",
  "core",
] as const;
export type AngleGroup = (typeof ANGLE_GROUPS)[number];

export type Angle = {
  key: string;
  group: AngleGroup;
  /** Label inside its muscle ("Upper", "Side"). */
  label: string;
  /** Short example moves ("incline"). */
  hint: string;
  /** Standalone name for rows ("Upper chest"). */
  short: string;
  /** One plain line on why this part matters. */
  why: string;
};

export const GROUP_LABEL: Record<AngleGroup, string> = {
  chest: "Chest",
  shoulders: "Shoulders",
  back: "Back",
  traps: "Traps",
  glutes: "Glutes",
  biceps: "Biceps",
  triceps: "Triceps",
  legs: "Legs",
  core: "Core",
};

const a = (key: string, group: AngleGroup, label: string, hint: string, short: string, why: string): Angle => ({ key, group, label, hint, short, why });

export const ANGLES: readonly Angle[] = [
  a("chest_upper", "chest", "Upper", "incline", "Upper chest", "The top of your chest fills out the area under your collarbones, and flat pressing barely reaches it."),
  a("chest_middle", "chest", "Middle", "flat press, push-ups", "Middle chest", "This is the biggest part of your chest, so it is where most of your pressing strength comes from."),
  a("chest_lower", "chest", "Lower", "dips, decline", "Lower chest", "The lower edge gives your chest its shape from the side and gets the most from pressing at a downward angle."),
  a("delts_front", "shoulders", "Front", "presses, front raises", "Front delts", "Your front shoulders drive every overhead press and push, so they get strong quickly."),
  a("delts_side", "shoulders", "Side", "lateral raises, upright rows", "Side delts", "The side of your shoulder is what makes your shoulders look wider, and presses hardly train it."),
  a("delts_rear", "shoulders", "Rear", "reverse flys, face pulls", "Rear delts", "The back of your shoulders keeps them healthy and balanced when you do a lot of pressing."),
  a("back_width", "back", "Width", "pull-ups, pulldowns", "Back width", "Your lats run down the sides of your back and give it width when you pull from overhead."),
  a("back_thickness", "back", "Thickness", "rows", "Back thickness", "Rowing builds the middle of your back, which helps your posture and every pull you do."),
  a("back_lower", "back", "Lower back", "hyperextensions, good mornings", "Lower back", "A strong lower back protects your spine when you lift, bend and carry things."),
  a("traps_upper", "traps", "Upper", "shrugs, carries, rack pulls", "Upper traps", "The top of your traps holds your shoulders up and carries heavy loads."),
  a("traps_middle", "traps", "Middle", "squeeze rows, pull-aparts", "Middle traps", "The middle of your traps pulls your shoulder blades together and keeps you from rounding forward."),
  a("traps_lower", "traps", "Lower", "Y-raises, scap pull-ups", "Lower traps", "The lower traps pull your shoulder blades down, which keeps your shoulders happy when you reach overhead."),
  a("glutes_thrust", "glutes", "Thrust & bridge", "hip thrusts, bridges", "Glute thrust", "Thrusts and bridges load your glutes hardest right at the top, where they do most of the work."),
  a("glutes_side", "glutes", "Side", "abductions, clamshells, lateral walks", "Side glutes", "The side of your glutes keeps your hips and knees steady on every step and squat."),
  a("glutes_hinge", "glutes", "Hinge", "RDLs, good mornings, kickbacks", "Glute hinge", "Hinging stretches your glutes under load, which builds them from a different angle than thrusting."),
  a("biceps_long", "biceps", "Long head", "incline curls, drag curls", "Biceps long head", "The long head makes the peak of your biceps and works hardest with your arm behind your body."),
  a("biceps_short", "biceps", "Short head", "preacher, spider, concentration", "Biceps short head", "The short head gives your biceps thickness and works hardest with your arm in front of you."),
  a("biceps_brachialis", "biceps", "Brachialis", "hammer, reverse curls", "Brachialis", "The brachialis sits under your biceps and pushes it up, so your arms look fuller."),
  a("triceps_long", "triceps", "Long head", "overhead extensions, skull crushers", "Triceps long head", "The long head is the biggest part of your triceps and only gets a full stretch with your arms overhead."),
  a("triceps_outer", "triceps", "Outer head", "pushdowns, dips, close-grip press, kickbacks", "Triceps outer head", "The outer heads give the back of your arm its shape and help you finish every push."),
  a("legs_quads", "legs", "Quads", "squats, lunges, leg press", "Quads", "Your quads straighten your knees, so they power squats, stairs and getting up from a chair."),
  a("legs_hamstrings", "legs", "Hamstrings", "leg curls, nordics", "Hamstrings", "Strong hamstrings balance your quads and help protect your knees."),
  a("legs_calves", "legs", "Calves", "calf raises", "Calves", "Your calves push you off the ground on every step, run and jump."),
  a("legs_inner", "legs", "Inner thighs", "adductions, Copenhagen planks", "Inner thighs", "Your inner thighs keep your knees steady and help you move side to side."),
  a("core_upper", "core", "Upper abs", "crunches", "Upper abs", "Crunching moves curl your spine and hit the top of your abs most."),
  a("core_lower", "core", "Lower abs", "leg raises, reverse crunches", "Lower abs", "Lifting your legs makes the lower part of your abs do the work."),
  a("core_obliques", "core", "Obliques", "twists, side planks", "Obliques", "Your obliques twist and bend your body and keep it steady from the side."),
  a("core_stability", "core", "Stability", "planks, dead bugs, carries", "Core stability", "Holding still under load teaches your core to protect your back in every other lift."),
];

const BY_KEY = new Map(ANGLES.map((x) => [x.key, x]));
export const angleOf = (key: string | null | undefined): Angle | null => (key ? (BY_KEY.get(key) ?? null) : null);
export const anglesOf = (group: AngleGroup): Angle[] => ANGLES.filter((x) => x.group === group);

/** primary_muscles values → the group they belong to (forearms has none). */
const PRIMARY_GROUP: Record<string, AngleGroup> = {
  chest: "chest",
  shoulders: "shoulders",
  back: "back",
  traps: "traps",
  glutes: "glutes",
  biceps: "biceps",
  triceps: "triceps",
  quads: "legs",
  hamstrings: "legs",
  calves: "legs",
  abs: "core",
};

/** Every group an exercise works: its focus group first, then its primary muscles. */
export function groupsOfExercise(e: { focus: string | null; primary: readonly string[] }): AngleGroup[] {
  const out: AngleGroup[] = [];
  const f = angleOf(e.focus);
  if (f) out.push(f.group);
  for (const p of e.primary) {
    const g = PRIMARY_GROUP[p.trim().toLowerCase()];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

/** Member-facing name of a primary_muscles value ("abs" → "Core"). */
export function muscleName(primary: string): string {
  const p = primary.trim().toLowerCase();
  if (p === "abs") return "Core";
  return p.charAt(0).toUpperCase() + p.slice(1);
}
