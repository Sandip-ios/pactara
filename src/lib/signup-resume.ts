const KEY = "signup-resume";

export type SignupResume = {
  step: string;
  firstName?: string;
  groupId?: string;
  /** New signup: they skipped planning their workouts and meals (the crew step's heading changes). */
  planSkipped?: boolean;
  /** An account made on the public quiz doing its first steps in the app: no name, birthday or plan questions. */
  quiz?: { adult: boolean; username: string | null };
  // Older saves may still carry `method` / `onPartner` from the retired
  // partner signup; they are ignored.
};

/**
 * Remembers where someone was in signup once their account already exists, so
 * closing the app on (say) the invite screen brings them back to it instead of
 * dropping them on Home.
 */
export function saveSignupResume(state: SignupResume) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage unavailable
  }
}

export function getSignupResume(): SignupResume | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SignupResume;
    return parsed && typeof parsed.step === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearSignupResume() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}
