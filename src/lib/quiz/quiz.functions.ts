import { createServerFn } from "@tanstack/react-start";
import { quizInputSchema, waitlistSchema } from "./quiz-schemas";
import type { QuizWeek } from "./quiz-types";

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
