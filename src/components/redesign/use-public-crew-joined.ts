import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DiscoveryCrew } from "@/lib/crew-join";
import { joinedPublicGroup, viewerFrom, withJoinedGroup, withoutCrew, type FindCrewsData, type GroupsTodayData } from "@/lib/public-crew-join-cache";

/** After join_public_crew succeeds: update caches optimistically, then refresh in the background (never awaited). */
export function usePublicCrewJoined() {
  const qc = useQueryClient();
  return async (crew: DiscoveryCrew) => {
    qc.setQueryData<FindCrewsData>(["find-crews"], (old) => withoutCrew(old, crew.id));
    const today = qc.getQueryData<GroupsTodayData>(["groups-today"]);
    const known = viewerFrom(today);
    const userId = known?.userId ?? (await supabase.auth.getSession()).data.session?.user.id ?? "me";
    const group = joinedPublicGroup(crew, { userId, firstName: known?.firstName ?? today?.firstName ?? "You", avatarUrl: known?.avatarUrl ?? null, avatarColor: known?.avatarColor ?? "" });
    qc.setQueryData<GroupsTodayData>(["groups-today"], (old) => withJoinedGroup(old, group));
    if (!qc.getQueryData(["crew-cover", crew.id])) {
      qc.setQueryData(["crew-cover", crew.id], { coverUrl: crew.coverUrl ?? null, about: crew.about, kind: "group", access: { label: "Public", icon: "globe" }, isPublic: true, isOwner: false, canManageCover: false });
    }
    for (const key of [["find-crews"], ["signup-crews"], ["crew-preview", crew.id], ["crew-cover", crew.id], ["crew-join-goal", crew.id], ["groups-today"], ["home-crew"], ["partner-state"], ["crew-join-overview"]]) {
      void qc.invalidateQueries({ queryKey: key });
    }
  };
}
