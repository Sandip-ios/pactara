import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { signAvatarThumbs } from "./media-urls";
import type { CheerPerson } from "./cheers-list";

/** Who cheered one post, check-in or crew update; the database decides who may ask and who is listed. */
export const getCheerPeople = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ kind: z.enum(["post", "checkin", "day"]), id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ people: CheerPerson[] }> => {
    const { data: result, error } = await context.supabase.rpc("get_cheer_people", { _kind: data.kind, _id: data.id });
    if (error) throw new Error("Could not load cheers");
    const people = (result ?? []) as unknown as CheerPerson[];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // Only the photos of people the database already returned to this viewer are signed.
    const avatars = await signAvatarThumbs(supabaseAdmin, people.map((p) => p.avatar));
    return { people: people.map((p) => ({ ...p, avatar: p.avatar?.startsWith("https://") ? p.avatar : avatars.get(p.avatar ?? "") ?? null })) };
  });
