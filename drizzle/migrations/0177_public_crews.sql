ALTER TABLE public.groups ADD COLUMN is_public boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.guard_crew_public() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$ BEGIN
 IF (TG_OP='INSERT' AND NEW.is_public) OR (TG_OP='UPDATE' AND NEW.is_public IS DISTINCT FROM OLD.is_public) THEN
  IF auth.role() IS DISTINCT FROM 'service_role' AND current_user NOT IN ('postgres','supabase_admin') THEN RAISE EXCEPTION 'Only Pactara can change whether a crew is public' USING ERRCODE='42501'; END IF;
 END IF;
 RETURN NEW; END $$;
CREATE TRIGGER guard_crew_public BEFORE INSERT OR UPDATE OF is_public ON public.groups FOR EACH ROW EXECUTE FUNCTION public.guard_crew_public();

CREATE OR REPLACE FUNCTION public.join_public_crew(_group_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE g public.groups; u uuid:=auth.uid(); m uuid; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in to join a crew'; END IF;
 IF EXISTS(SELECT 1 FROM auth.users au WHERE au.id=u AND au.banned_until IS NOT NULL AND au.banned_until>now()) THEN RAISE EXCEPTION 'This crew is not available'; END IF;
 SELECT * INTO g FROM public.groups WHERE id=_group_id FOR UPDATE;
 IF NOT FOUND OR NOT g.is_public OR g.ended_at IS NOT NULL OR g.kind<>'group' OR EXISTS(SELECT 1 FROM public.user_blocks WHERE (blocker_id=g.owner_id AND blocked_id=u) OR (blocker_id=u AND blocked_id=g.owner_id)) THEN RAISE EXCEPTION 'This crew is not available'; END IF;
 SELECT id INTO m FROM public.group_members WHERE group_id=g.id AND user_id=u;
 IF FOUND THEN RETURN jsonb_build_object('group_id',g.id,'changed',false); END IF;
 INSERT INTO public.group_members(group_id,user_id,pact_signed_at) VALUES(g.id,u,now()) ON CONFLICT(group_id,user_id) DO NOTHING;
 RETURN jsonb_build_object('group_id',g.id,'changed',true); END $$;
REVOKE ALL ON FUNCTION public.join_public_crew(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_public_crew(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_crew_join(_group_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE g public.groups; r public.crew_join_requests; u uuid:=auth.uid(); BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in to request a crew'; END IF;
 SELECT * INTO g FROM public.groups WHERE id=_group_id FOR UPDATE;
 IF NOT FOUND OR g.ended_at IS NOT NULL OR NOT g.discoverable OR NOT public.is_new_version_user(g.owner_id) OR EXISTS(SELECT 1 FROM public.user_blocks WHERE (blocker_id=g.owner_id AND blocked_id=u) OR (blocker_id=u AND blocked_id=g.owner_id)) THEN RAISE EXCEPTION 'This crew is not available'; END IF;
 IF EXISTS(SELECT 1 FROM public.group_members WHERE group_id=g.id AND user_id=u) THEN RAISE EXCEPTION 'You are already in this crew'; END IF;
 UPDATE public.crew_join_requests SET status='expired',decided_at=now() WHERE group_id=g.id AND requester_id=u AND status='pending' AND created_at<=now()-interval '14 days';
 SELECT * INTO r FROM public.crew_join_requests WHERE group_id=g.id AND requester_id=u AND status='pending';
 IF FOUND THEN RETURN jsonb_build_object('id',r.id,'changed',false,'owner_id',g.owner_id); END IF;
 IF NOT g.is_public AND (SELECT count(*) FROM public.group_members WHERE group_id=g.id)>=8 THEN RAISE EXCEPTION 'Crew is full'; END IF;
 INSERT INTO public.crew_join_requests(group_id,requester_id) VALUES(g.id,u) RETURNING * INTO r;
 RETURN jsonb_build_object('id',r.id,'changed',true,'owner_id',g.owner_id); END $$;

CREATE OR REPLACE FUNCTION public.decide_crew_join_request(_request_id uuid,_decision text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE g public.groups; r public.crew_join_requests; gid uuid; u uuid:=auth.uid(); BEGIN
 IF u IS NULL OR _decision NOT IN ('approved','declined') THEN RAISE EXCEPTION 'Invalid request decision'; END IF;
 SELECT group_id INTO gid FROM public.crew_join_requests WHERE id=_request_id;
 SELECT * INTO g FROM public.groups WHERE id=gid FOR UPDATE;
 IF NOT FOUND OR g.owner_id IS DISTINCT FROM u THEN RAISE EXCEPTION 'Only the person who runs this crew can decide'; END IF;
 SELECT * INTO r FROM public.crew_join_requests WHERE id=_request_id FOR UPDATE;
 IF r.status=_decision THEN RETURN jsonb_build_object('status',r.status,'changed',false,'group_id',g.id,'requester_id',r.requester_id); END IF;
 IF r.status<>'pending' THEN RAISE EXCEPTION 'This request is no longer pending'; END IF;
 IF r.created_at<=now()-interval '14 days' THEN UPDATE public.crew_join_requests SET status='expired',decided_at=now() WHERE id=r.id; RETURN jsonb_build_object('status','expired','changed',false); END IF;
 IF g.ended_at IS NOT NULL THEN RAISE EXCEPTION 'This crew has ended'; END IF;
 IF _decision='approved' THEN
  IF EXISTS(SELECT 1 FROM public.user_blocks WHERE (blocker_id=g.owner_id AND blocked_id=r.requester_id) OR (blocker_id=r.requester_id AND blocked_id=g.owner_id)) THEN RAISE EXCEPTION 'This request is no longer available'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.group_members WHERE group_id=g.id AND user_id=r.requester_id) THEN
   IF NOT g.is_public AND (SELECT count(*) FROM public.group_members WHERE group_id=g.id)>=8 THEN RAISE EXCEPTION 'Crew is full'; END IF;
   INSERT INTO public.group_members(group_id,user_id) VALUES(g.id,r.requester_id) ON CONFLICT(group_id,user_id) DO NOTHING;
  END IF;
 END IF;
 UPDATE public.crew_join_requests SET status=_decision,decided_at=now(),decided_by=u WHERE id=r.id;
 RETURN jsonb_build_object('status',_decision,'changed',true,'group_id',g.id,'requester_id',r.requester_id);
END $$;