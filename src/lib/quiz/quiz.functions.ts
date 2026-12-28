import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { QuizOpen } from "./quiz-save.server";
import { quizInputSchema, saveQuizSchema, waitlistSchema } from "./quiz-schemas";
import type { QuizSaveResult, QuizWeek } from "./quiz-types";

/** Public, no account. POST on purpose: a GET would put the answers in the address. Nothing is stored. */
export const getQuizWeek = createServerFn({ method: "POST" })
  .inputValidator((d) => quizInputSchema.parse(d))
  .handler(async ({ data }): Promise<QuizWeek> => (await import("./quiz.server")).buildQuizWeek(data));

/** Public: "tell me when it's on Android". The answer never says whether an email was already on the list. */
export const joinAndroidWaitlist = createServerFn({ method: "POST" })
  .inputValidator((d) => waitlistSchema.parse(d))
  .handler(async ({ data }): Promise<{ status: "saved" | "busy" }> => {
    if (data.website) return { status: "saved" };
    const { addToAndroidWaitlist } = await import("./quiz.server");
    return { status: await addToAndroidWaitlist(data.email, data.source || null) };
  });

/**
 * Keeps the quiz plan with an account. The quiz signs in on its own, apart from
 * the app's session, so the token comes with the call and is checked here.
 */
export const saveQuizPlan = createServerFn({ method: "POST" })
  .inputValidator((d) => saveQuizSchema.parse(d))
  .handler(async ({ data }): Promise<QuizSaveResult> => {
    const { quizUser, saveQuizPlanFor } = await import("./quiz-save.server");
    const userId = await quizUser(data.token);
    if (!userId) throw new Error("Please log in again");
    return saveQuizPlanFor(userId, data);
  });

/** The signed-in app, on opening: starts a waiting quiz plan. */
export const openQuizPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ timezone: z.string().max(80).optional() }).parse(d))
  .handler(async ({ context, data }): Promise<QuizOpen> => (await import("./quiz-save.server")).openQuizPlanFor(context.userId, data.timezone));

/** The first steps in the app are done. */
export const finishQuizSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => { await (await import("./quiz-save.server")).finishQuizSetupFor(context.userId); return { ok: true }; });
