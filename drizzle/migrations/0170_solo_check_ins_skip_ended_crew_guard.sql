DROP POLICY IF EXISTS "Ended crew check-ins preserve own history" ON public.check_ins;
CREATE POLICY "Ended crew check-ins preserve own history" ON public.check_ins AS RESTRICTIVE FOR SELECT TO public
USING (group_id IS NULL OR public.crew_is_active(group_id) OR user_id = auth.uid());