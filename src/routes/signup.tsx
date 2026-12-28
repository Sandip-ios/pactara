import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getSignupResume } from "@/lib/signup-resume";
import { isNewSignupResume } from "@/lib/new-signup";
import { getNewSignupEnabled } from "@/lib/new-signup.functions";
import { NewSignupFlow } from "@/components/redesign/signup/NewSignupFlow";
import { SignupFlow } from "@/components/signup/ClassicSignup";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Create your Pactara account" },
      { name: "description", content: "Set up your group and start your commitment." },
      { property: "og:title", content: "Create your Pactara account" },
      { property: "og:description", content: "Set up your group and start your commitment." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: () => getNewSignupEnabled(),
  component: SignupRoute,
});

/** new_signup_enabled off: classic signup, unchanged. On (or a new-signup resume): the new signup. */
function SignupRoute() {
  const { enabled } = Route.useLoaderData();
  const [newResume, setNewResume] = useState(false);
  useEffect(() => { const resume = getSignupResume(); if (resume?.quiz || isNewSignupResume(resume?.step)) setNewResume(true); }, []);
  return enabled || newResume ? <NewSignupFlow /> : <SignupFlow />;
}
