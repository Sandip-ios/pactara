import { createFileRoute, useParams } from "@tanstack/react-router";
import { GroupChatView } from "@/components/chat/GroupChatView";

export const Route = createFileRoute("/_authenticated/chat/$groupId")({
  component: GroupChatPage,
  head: () => ({ meta: [
    { title: "Crew chat · Pactara" },
    { name: "description", content: "Messages, photos and workouts shared with your Pactara crew." },
    { property: "og:title", content: "Crew chat · Pactara" },
    { property: "og:description", content: "Messages, photos and workouts shared with your Pactara crew." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
});

function GroupChatPage() {
  const { groupId } = useParams({ from: "/_authenticated/chat/$groupId" });
  return <GroupChatView groupId={groupId} />;
}
