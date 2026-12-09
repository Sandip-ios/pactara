/**
 * Signup screens in order. Pure so the order stays testable.
 *
 * Partner matching is retired: there is no "How do you want to stay
 * accountable?" choice any more. Everyone without an invite creates their own
 * crew ("Bring my people"); invite-link arrivals join the existing crew.
 */
export type StepKey =
  | "name"
  | "email"
  | "photo"
  | "goal"
  | "consistency"
  | "commitment"
  | "group"
  | "company"
  | "invite"
  | "notify"
  | "password"
  | "greeting"
  | "paywall"
  | "personalGoal";

// Shared by everyone: who you are and what you're working toward.
export const SHARED_STEPS: StepKey[] = ["name", "email", "photo", "consistency", "personalGoal"];

export function stepsFor(isInvited: boolean, isPublic = false): StepKey[] {
  // Public-crew invitees skip the personal goal; private invitees keep it.
  if (isInvited) return [...SHARED_STEPS.filter((step) => !isPublic || step !== "personalGoal"), "company", "password", "notify", "greeting"];
  return [...SHARED_STEPS, "commitment", "group", "company", "password", "invite", "notify", "greeting"];
}
