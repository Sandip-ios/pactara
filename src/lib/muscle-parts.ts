/**
 * Muscles and the parts each one is trained from. A library exercise's
 * `exercises.parts` lists every part key it clearly trains (empty for cardio,
 * stretching or no clear part). Pure data and helpers, no React.
 */
export const MUSCLES = [
  "chest",
  "shoulders",
  "back",
  "biceps",
  "triceps",
  "forearms",
  "quads",
  "hamstrings",
  "glutes",
  "adductors",
  "calves",
  "core",
] as const;
export type Muscle = (typeof MUSCLES)[number];

export type Part = {
  key: string;
  muscle: Muscle;
  /** Tab and heading name ("Long head"). */
  label: string;
  /** Few words next to the heading ("outer · stretch"). */
  tag: string;
  /** Example moves ("incline press, low-to-high flyes"). */
  hint: string;
  /** Part tab line after "<label>: " (starts lowercase). */
  about: string;
  /** One plain line on what training it does, for the details sheet. */
  why: string;
  /** Small line under the heading about a part with no tab of its own. */
  note?: string;
};

type MuscleInfo = { label: string; possessive: string; complete: string };
export const MUSCLE_INFO: Record<Muscle, MuscleInfo> = {
  chest: { label: "Chest", possessive: "chest has", complete: "a complete chest" },
  shoulders: { label: "Shoulders", possessive: "shoulders have", complete: "complete shoulders" },
  back: { label: "Back", possessive: "back has", complete: "a complete back" },
  biceps: { label: "Biceps", possessive: "biceps have", complete: "complete arms" },
  triceps: { label: "Triceps", possessive: "triceps have", complete: "complete arms" },
  forearms: { label: "Forearms", possessive: "forearms have", complete: "complete forearms" },
  quads: { label: "Quads", possessive: "quads have", complete: "complete quads" },
  hamstrings: { label: "Hamstrings", possessive: "hamstrings have", complete: "complete hamstrings" },
  glutes: { label: "Glutes", possessive: "glutes have", complete: "complete glutes" },
  adductors: { label: "Adductors", possessive: "adductors have", complete: "complete inner thighs" },
  calves: { label: "Calves", possessive: "calves have", complete: "complete calves" },
  core: { label: "Core", possessive: "core has", complete: "a complete core" },
};
export const muscleLabel = (m: Muscle) => MUSCLE_INFO[m].label;

const p = (key: string, muscle: Muscle, label: string, tag: string, hint: string, about: string, why: string, note?: string): Part => ({ key, muscle, label, tag, hint, about, why, ...(note ? { note } : {}) });

export const PARTS: readonly Part[] = [
  p("chest_upper", "chest", "Upper chest", "incline", "incline press, low-to-high flyes", "the top of your chest, just under your collarbones. Incline presses and low-to-high flyes hit it best.", "Pressing on an incline aims the work at the top of your chest, which flat pressing barely reaches."),
  p("chest_middle", "chest", "Middle chest", "flat", "flat press, push-ups, pec deck", "the biggest part of your chest and where most pressing strength comes from. Flat presses, push-ups and the pec deck hit it best.", "Pressing straight out works the middle of your chest, the biggest part of it."),
  p("chest_lower", "chest", "Lower chest", "decline · dips", "dips, decline, high-to-low flyes", "the lower edge that shapes your chest from the side. Dips, decline presses and high-to-low flyes hit it best.", "Pressing or pulling downward works the lower edge of your chest."),
  p("delts_front", "shoulders", "Front delt", "presses", "overhead press, front raises", "the front of your shoulder that drives every press. Overhead presses and front raises hit it best.", "Pushing up or forward works the front of your shoulders."),
  p("delts_side", "shoulders", "Side delt", "width", "lateral raises, upright rows", "the side of your shoulder that makes your shoulders look wider. Lateral raises and upright rows hit it best.", "Raising your arms out to the side works the side of your shoulders, which makes them look wider."),
  p("delts_rear", "shoulders", "Rear delt", "back of the shoulder", "reverse pec deck, face pulls", "the back of your shoulder that keeps it healthy and balanced. Reverse pec deck and face pulls hit it best.", "Pulling your arms back and out works the back of your shoulders and keeps them balanced."),
  p("back_lats", "back", "Lats", "width", "width, pulldowns, pull-ups, rows to the hip", "the wide muscles down the sides of your back that give it width. Pulldowns, pull-ups and rows to the hip hit them best.", "Pulling your elbows down toward your hips works your lats, which give your back its width."),
  p("back_upper", "back", "Upper back", "thickness", "thickness, chest-supported and cable rows, elbows out (middle traps, rhomboids)", "the middle traps and rhomboids between your shoulder blades that give your back thickness. Chest-supported and cable rows with elbows out hit it best.", "Rowing with your elbows out squeezes your shoulder blades together, which builds the middle of your back."),
  p("traps_upper", "back", "Upper traps", "shrugs · carries", "shrugs, carries, heavy deadlifts", "the top of your traps that holds your shoulders up under load. Shrugs, carries and heavy deadlifts hit them best.", "Holding or lifting heavy weight at your sides works the top of your traps."),
  p("traps_lower", "back", "Lower traps", "Y raises", "Y raises, face pulls", "the lower traps that pull your shoulder blades down and keep your shoulders happy overhead. Y raises and face pulls hit them best.", "Raising your arms up and back works your lower traps, which keep your shoulders healthy overhead."),
  p("back_lower", "back", "Lower back", "spine", "deadlifts, back extensions, good mornings", "the muscles along your spine that protect it when you lift and bend. Deadlifts, back extensions and good mornings hit it best.", "Holding your spine straight while you hinge works your lower back, which protects it when you lift."),
  p("biceps_long", "biceps", "Long head", "outer · stretch", "outer, incline and behind-the-body curls", "the outer part of your biceps that works hardest with your arm behind you. Incline and behind-the-body curls hit it best.", "Curling with your arm by your side or behind you stretches the long head, the outer part of your biceps."),
  p("biceps_short", "biceps", "Short head", "inner · peak", "inner, preacher and spider curls", "the inner part of your biceps that builds the peak. Preacher and spider curls hit it best.", "Curling with your arm in front of you works the short head, the inner part of your biceps."),
  p("biceps_brachialis", "biceps", "Brachialis", "under the biceps", "under the biceps, hammer and reverse curls", "sits under your biceps and pushes it up, so your arms look thicker. Neutral and overhand grips hit it best.", "A neutral or overhand grip shifts the work to the brachialis, which sits under your biceps and pushes it up."),
  p("biceps_brachioradialis", "biceps", "Brachioradialis", "top of the forearm", "top of the forearm, hammer and reverse curls", "the muscle along the top of your forearm that helps every curl. Hammer and reverse curls hit it best.", "A thumbs-up or overhand grip works the brachioradialis along the top of your forearm."),
  p("triceps_long", "triceps", "Long head", "overhead · stretch", "overhead extensions, skull crushers", "the biggest part of your triceps, which only gets a full stretch with your arms overhead. Overhead extensions and skull crushers hit it best.", "Straightening your arm with it overhead or angled back stretches the long head, the biggest part of your triceps."),
  p("triceps_lateral", "triceps", "Lateral head", "outer · horseshoe", "pushdowns, close-grip bench, dips", "the outer part of your triceps that shapes the horseshoe. Pushdowns, close-grip bench and dips hit it best.", "Pushing down or pressing with your arms at your sides works the lateral head, the outer part of your triceps.", "The medial head works in every triceps exercise, especially reverse-grip pushdowns."),
  p("forearms_flexors", "forearms", "Flexors", "inner forearm", "wrist curls, holds", "the inside of your forearm that curls your wrist and closes your hand. Wrist curls and holds hit them best.", "Curling your wrist up works the flexors on the inside of your forearm."),
  p("forearms_extensors", "forearms", "Extensors", "outer forearm", "reverse wrist curls, reverse curls", "the top of your forearm that lifts your wrist back. Reverse wrist curls and reverse curls hit them best.", "Lifting your wrist back works the extensors on the top of your forearm."),
  p("forearms_grip", "forearms", "Grip", "hangs · carries", "dead hangs, farmer's carries", "how long and hard you can hold on. Dead hangs and farmer's carries build it best.", "Holding on to a heavy weight or a bar for time builds your grip."),
  p("quads_rectus", "quads", "Rectus femoris", "front · hip to knee", "leg extensions, sissy squats, reverse Nordics", "the muscle down the middle of the front of your thigh, from hip to knee. Leg extensions, sissy squats and reverse Nordics hit it best.", "Straightening your knee with your hip open works the rectus femoris down the front of your thigh."),
  p("quads_lateralis", "quads", "Vastus lateralis", "outer sweep", "outer sweep, squats, hack squats", "the outer sweep of your thigh, the biggest quad. Squats and hack squats hit it best.", "Squatting and pressing with your legs works the vastus lateralis, the outer sweep of your thigh.", "Vastus intermedius sits deep in the middle and works in every squat and press."),
  p("quads_medialis", "quads", "Vastus medialis", "teardrop", "teardrop, deep squats, split squats", "the teardrop just above the inside of your knee. Deep squats and split squats hit it best.", "Bending your knee deep works the vastus medialis, the teardrop above the inside of your knee."),
  p("hamstrings_hinge", "hamstrings", "Hip hinge", "stretch at the hip", "RDLs, stiff-leg deadlifts, good mornings", "your hamstrings working at the hip, stretched as you bend forward. RDLs, stiff-leg deadlifts and good mornings hit them best.", "Bending forward at the hips with straight-ish legs stretches your hamstrings under load."),
  p("hamstrings_curl", "hamstrings", "Knee curl", "bend the knee", "lying and seated leg curls, Nordic curls", "your hamstrings working at the knee, bending it. Lying and seated leg curls and Nordic curls hit them best.", "Bending your knee against resistance works your hamstrings at the knee."),
  p("glutes_max", "glutes", "Gluteus maximus", "the big one", "hip thrusts, bridges, deep squats, split squats, RDLs", "the biggest muscle in your body that drives your hips forward. Hip thrusts, bridges, deep squats, split squats and RDLs hit it best.", "Driving your hips forward or standing up from a deep bend works your gluteus maximus, the biggest muscle you have."),
  p("glutes_medius", "glutes", "Gluteus medius", "side of the hip", "abduction machine, cable abductions, side-lying raises", "the side of your hip that keeps your hips and knees steady. The abduction machine, cable abductions and side-lying raises hit it best.", "Moving your leg out to the side works the gluteus medius, which keeps your hips and knees steady.", "Gluteus minimus works in the same moves as the medius."),
  p("adductors", "adductors", "Adductors", "inner thighs", "adduction machine, Copenhagen planks, sumo deadlifts, wide-stance squats", "the inner thighs that pull your legs together and steady your knees. The adduction machine, Copenhagen planks, sumo deadlifts and wide-stance squats hit them best.", "Squeezing your legs together or standing wide works your adductors, the inner thighs."),
  p("calves_gastroc", "calves", "Gastrocnemius", "straight knees", "standing calf raises, straight knees", "the big calf muscle you see, which works hardest with straight knees. Standing calf raises hit it best.", "Rising onto your toes with straight knees works the gastrocnemius, the calf muscle you see."),
  p("calves_soleus", "calves", "Soleus", "bent knees", "seated calf raises, bent knees", "the flat calf muscle underneath, which works hardest with bent knees. Seated calf raises hit it best.", "Rising onto your toes with bent knees works the soleus, the flat calf muscle underneath."),
  p("core_rectus", "core", "Rectus abdominis", "six pack", "cable crunches, hanging leg raises, ab wheel", "the six pack down the front that curls your spine. Cable crunches, hanging leg raises and the ab wheel hit it best.", "Curling your spine or lifting your legs works the rectus abdominis, your six pack."),
  p("core_obliques", "core", "Obliques", "sides · twist", "woodchops, side planks, Pallof press", "the sides of your waist that twist you and stop you twisting. Woodchops, side planks and the Pallof press hit them best.", "Twisting, or holding still against a twist, works your obliques along your sides."),
  p("core_transverse", "core", "Transverse abdominis", "deep · brace", "planks, dead bugs, vacuums", "the deep belt around your middle that braces your spine. Planks, dead bugs and vacuums hit it best.", "Holding your middle tight and still works the transverse abdominis, the deep belt that braces your spine."),
];

const BY_KEY = new Map(PARTS.map((x) => [x.key, x]));
export const partOf = (key: string | null | undefined): Part | null => (key ? (BY_KEY.get(key) ?? null) : null);
export const partsOf = (m: Muscle): Part[] => PARTS.filter((x) => x.muscle === m);

/** primary_muscles values → muscle, for exercises without parts (member-made ones). */
const PRIMARY_MUSCLE: Record<string, Muscle> = {
  chest: "chest",
  shoulders: "shoulders",
  back: "back",
  traps: "back",
  biceps: "biceps",
  triceps: "triceps",
  forearms: "forearms",
  quads: "quads",
  hamstrings: "hamstrings",
  glutes: "glutes",
  adductors: "adductors",
  calves: "calves",
  abs: "core",
};

/** Every muscle an exercise works: its parts' muscles first, then its primary muscles. */
export function musclesOfExercise(e: { parts: readonly string[]; primary: readonly string[] }): Muscle[] {
  const out: Muscle[] = [];
  for (const k of e.parts) {
    const part = partOf(k);
    if (part && !out.includes(part.muscle)) out.push(part.muscle);
  }
  if (!out.length)
    for (const p of e.primary) {
      const m = PRIMARY_MUSCLE[p.trim().toLowerCase()];
      if (m && !out.includes(m)) out.push(m);
    }
  return out;
}

/** Member-facing name of a primary_muscles value ("abs" → "Core"). */
export function muscleName(primary: string): string {
  const v = primary.trim().toLowerCase();
  if (v === "abs") return "Core";
  return v.charAt(0).toUpperCase() + v.slice(1);
}
