CREATE TABLE public.announcement_sends (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 announcement text NOT NULL,
 status text NOT NULL DEFAULT 'sending' CHECK (status IN ('sending','sent','failed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, announcement)
);
GRANT ALL ON public.announcement_sends TO service_role;
ALTER TABLE public.announcement_sends ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.claim_announcement(_user_id uuid, _announcement text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
 WITH claimed AS (
 INSERT INTO public.announcement_sends(user_id,announcement) VALUES (_user_id,_announcement)
 ON CONFLICT DO NOTHING RETURNING 1
 ) SELECT EXISTS(SELECT 1 FROM claimed);
$$;
REVOKE ALL ON FUNCTION public.claim_announcement(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_announcement(uuid,text) TO service_role;

CREATE TABLE public.announcement_hook_tickets (
 token uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes'
);
GRANT ALL ON public.announcement_hook_tickets TO service_role;
ALTER TABLE public.announcement_hook_tickets ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.consume_announcement_ticket(_token uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = public AS $$
 WITH consumed AS (DELETE FROM public.announcement_hook_tickets WHERE token=_token AND expires_at>now() RETURNING 1)
 SELECT EXISTS(SELECT 1 FROM consumed);
$$;
REVOKE ALL ON FUNCTION public.consume_announcement_ticket(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.consume_announcement_ticket(uuid) TO service_role;

CREATE FUNCTION public.workout_match_announcement_candidates(_announcement text, _now timestamptz, _limit integer DEFAULT 500)
RETURNS TABLE(user_id uuid, timezone text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT p.id, COALESCE(NULLIF(p.timezone,''),'UTC')
 FROM public.profiles p JOIN auth.users u ON u.id=p.id
 JOIN public.notification_preferences n ON n.user_id=p.id AND n.push_enabled=true
 WHERE p.new_version_enabled=true AND p.app_version='new'
 AND (to_jsonb(u)->>'deleted_at') IS NULL
 AND ((to_jsonb(u)->>'banned_until') IS NULL OR (to_jsonb(u)->>'banned_until')::timestamptz<=_now)
 AND NOT EXISTS(SELECT 1 FROM public.match_history h WHERE h.user_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM public.match_setups s WHERE s.user_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM public.announcement_sends a WHERE a.user_id=p.id AND a.announcement=_announcement)
 AND (EXISTS(SELECT 1 FROM public.fcm_tokens f WHERE f.user_id=p.id) OR EXISTS(SELECT 1 FROM public.push_subscriptions w WHERE w.user_id=p.id))
 AND EXTRACT(hour FROM _now AT TIME ZONE (CASE WHEN EXISTS(SELECT 1 FROM pg_timezone_names t WHERE t.name=p.timezone) THEN p.timezone ELSE 'UTC' END)) BETWEEN 8 AND 20
 ORDER BY p.id LIMIT LEAST(GREATEST(_limit,0),500);
$$;
REVOKE ALL ON FUNCTION public.workout_match_announcement_candidates(text,timestamptz,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workout_match_announcement_candidates(text,timestamptz,integer) TO service_role;