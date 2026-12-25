import { capturePosthog } from "@/lib/posthog-client";

/**
 * Analytics for the Start workout loop. Kept in one place so every event
 * carries the same property shape and the funnel stays answerable:
 * start rate, completion rate with vs. without a start, notification opens,
 * cheer rate, and time from start → proof → complete.
 */
export type WorkoutEvent =
  | "workout_start_viewed"
  | "workout_started"
  | "workout_start_notification_sent"
  | "workout_start_notification_opened"
  | "workout_cheer_sent"
  | "workout_proof_started"
  | "workout_proof_completed"
  | "workout_finish_started"
  | "workout_completed"
  | "workout_ended_without_completion"
  | "workout_restarted";

export type WorkoutEventProps = {
  group_id?: string | null;
  commitment_id?: string | null;
  session_id?: string | null;
  group_size?: number | null;
  active_group_size?: number | null;
  current_streak?: number | null;
  session_duration?: number | null;
  proof_completed?: boolean | null;
  notification_sent?: boolean | null;
  notification_opened?: boolean | null;
  emoji?: string | null;
};

export function trackWorkout(event: WorkoutEvent, props: WorkoutEventProps = {}) {
  try {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) {
      if (value !== undefined && value !== null) clean[key] = value;
    }
    capturePosthog(event, clean);
  } catch {
    // Analytics must never break the workout flow.
  }
}

export type MatchEvent =
  | "match_setup_completed"
  | "match_focus_picked"
  | "match_time_picked"
  | "match_deck_shown"
  | "match_swipe"
  | "match_undo"
  | "match_start_now"
  | "match_saved"
  | "match_deck_end"
  | "match_not_enough_shown"
  | "match_equipment_added"
  | "match_swap_in";

/** Workout Match analytics; never throws. */
export function trackMatch(event: MatchEvent, props: Record<string, string | number | boolean | string[] | null | undefined> = {}) {
  try {
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(props)) if (value !== undefined && value !== null) clean[key] = value;
    capturePosthog(event, clean);
  } catch {
    // Analytics must never break the flow.
  }
}

/** Plan setup funnel: the step key and how they came in only, never an answer; never throws. */
export function trackPlanSetup(event: "plan_setup_step_viewed" | "plan_setup_skipped" | "plan_setup_finished", props: { step: string; entry: "signup" | "page" }) {
  try {
    capturePosthog(event, { step: props.step, entry: props.entry });
  } catch {
    // Analytics must never break the flow.
  }
}
