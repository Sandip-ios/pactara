import { capturePosthog } from "@/lib/posthog-client";
import type { Device, Utm } from "./quiz-visitor";

export type QuizEvent =
  | { event: "quiz_opened" }
  | { event: "quiz_question_viewed" | "quiz_question_answered"; props: { question: string } }
  | { event: "quiz_result_viewed"; props: { path: "work" | "meals" | "both"; workouts: "ready" | "built" | "none"; meals_found: boolean | null } }
  | { event: "quiz_tab_opened"; props: { tab: "workouts" | "meals" } }
  | { event: "quiz_save_tapped" | "quiz_android_tapped" | "quiz_android_email_saved" | "quiz_started_over"
    | "quiz_save_page_seen" | "quiz_account_created" | "quiz_logged_in" | "quiz_plan_saved" | "quiz_app_store_tapped" | "quiz_first_open" };

/** Which screen and which campaign, never the name, the email or what they answered. Never throws. */
export function trackQuiz(e: QuizEvent, device: Device, utm: Utm): void {
  try { capturePosthog(e.event, { ...("props" in e ? e.props : {}), device, ...utm }); } catch { /* analytics must never break the quiz */ }
}
