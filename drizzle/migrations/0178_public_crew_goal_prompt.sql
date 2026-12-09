CREATE OR REPLACE FUNCTION public.join_public_crew(_group_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE g public.groups; u uuid:=auth.uid(); m uuid; BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in to join a crew'; END IF;
 IF EXISTS(SELECT 1 FROM auth.users au WHERE au.id=u AND au.banned_until IS NOT NULL AND au.banned_until>now()) THEN RAISE EXCEPTION 'This crew is not available'; END IF;
 SELECT * INTO g FROM public.groups WHERE id=_group_id FOR UPDATE;
 IF NOT FOUND OR NOT g.is_public OR g.ended_at IS NOT NULL OR g.kind<>'group' OR EXISTS(SELECT 1 FROM public.user_blocks WHERE (blocker_id=g.owner_id AND blocked_id=u) OR (blocker_id=u AND blocked_id=g.owner_id)) THEN RAISE EXCEPTION 'This crew is not available'; END IF;
 SELECT id INTO m FROM public.group_members WHERE group_id=g.id AND user_id=u;
 IF FOUND THEN RETURN jsonb_build_object('group_id',g.id,'changed',false); END IF;
 INSERT INTO public.group_members(group_id,user_id,pact_signed_at) VALUES(g.id,u,now()) ON CONFLICT(group_id,user_id) DO NOTHING;
 UPDATE public.crew_join_requests SET status='cancelled',decided_at=now(),decided_by=u WHERE group_id=g.id AND requester_id=u AND status='pending';
 -- Same goal sheet as approved joiners: an approved record with the prompt unseen.
 INSERT INTO public.crew_join_requests(group_id,requester_id,status,decided_at,decided_by) VALUES(g.id,u,'approved',now(),u);
 RETURN jsonb_build_object('group_id',g.id,'changed',true); END $$;