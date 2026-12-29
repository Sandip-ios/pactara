import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { WelcomePage } from "@/components/welcome/WelcomePage";
import { resolveLaunch } from "@/lib/launch-start";
import { markEntryIsDestination } from "@/lib/launch-screen";

export const Route = createFileRoute("/")({
  ssr: false,
  // The cold-launch entry: everything runs in parallel while the launch screen
  // is up, then this sends the member straight to their first screen.
  beforeLoad: async ({ context }) => {
    const dest = await resolveLaunch(context.queryClient);
    switch (dest.to) {
      case "join":
        throw redirect({ to: "/join/$groupId", params: { groupId: dest.groupId } });
      case "login":
        throw redirect({ to: "/login" });
      case "link":
        throw redirect({ href: dest.href });
      case "signup":
        throw redirect({ to: "/signup" });
      case "goal":
        throw redirect({ to: "/goal/$groupId", params: { groupId: dest.groupId } });
      case "pact":
        throw redirect({ to: "/pact/$groupId", params: { groupId: dest.groupId } });
      case "home":
        throw redirect({ to: "/home" });
      case "landing":
        markEntryIsDestination();
        return;
    }
  },

  head: () => ({
    meta: [
      {
        title:
          "Pactara: Stop guessing what to train and eat",
      },
      {
        name: "description",
        content:
          "Get workout and meal plans that fit you, and a crew to keep you going.",
      },
      {
        property: "og:title",
        content: "Pactara: Stop guessing what to train and eat",
      },
      {
        property: "og:description",
        content:
          "Get workout and meal plans that fit you, and a crew to keep you going.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://pactara.lovable.app" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Pactara: Stop guessing what to train and eat" },
      { name: "twitter:description", content: "Get workout and meal plans that fit you, and a crew to keep you going." },
    ],
  }),
  component: Index,
});

function Index() {
  // This page only renders in the browser (ssr: false), so the right layout is known from the first frame.
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return <WelcomePage variant={isDesktop ? "computer" : "website"} />;
}
