import { createFileRoute } from "@tanstack/react-router";
import { QuizPage } from "@/components/quiz/QuizPage";
import { photoUrl } from "@/lib/plan-setup-photo";
import { SHARE_ORIGIN } from "@/lib/workout-share";

const TITLE = "Get a workout and meal plan that fits you";
const DESCRIPTION = "Answer a few quick questions and see your first week free.";
// The plain address, which keeps working in links people already shared.
const IMAGE = `${SHARE_ORIGIN}/plan-setup/hero.webp`;

export const Route = createFileRoute("/quiz")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SHARE_ORIGIN}/quiz` },
      { property: "og:image", content: IMAGE },
      { property: "og:image:width", content: "1000" },
      { property: "og:image:height", content: "1778" },
      { property: "og:image:alt", content: "Two people ready to train" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESCRIPTION },
      { name: "twitter:image", content: IMAGE },
    ],
    links: [{ rel: "preload", as: "image", href: photoUrl("hero"), fetchPriority: "high" }],
  }),
  component: QuizPage,
});
