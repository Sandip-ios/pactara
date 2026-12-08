CREATE POLICY "Shared solo check-ins" ON public.check_ins
FOR SELECT TO authenticated
USING (group_id IS NULL AND public.can_view_new_shared_checkin(id));