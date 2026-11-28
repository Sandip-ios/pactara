CREATE TABLE public.member_meal_plans (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_slug text NOT NULL,
  started_on date NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.member_meal_plans TO authenticated;
GRANT ALL ON public.member_meal_plans TO service_role;
ALTER TABLE public.member_meal_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own meal plan" ON public.member_meal_plans FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts own meal plan" ON public.member_meal_plans FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates own meal plan" ON public.member_meal_plans FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes own meal plan" ON public.member_meal_plans FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.meal_plan_eaten (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_slug text NOT NULL,
  eaten_on date NOT NULL,
  slot text NOT NULL CHECK (slot IN ('breakfast','lunch','dinner','snack1','snack2')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, plan_slug, eaten_on, slot)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_plan_eaten TO authenticated;
GRANT ALL ON public.meal_plan_eaten TO service_role;
ALTER TABLE public.meal_plan_eaten ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own eaten meals" ON public.meal_plan_eaten FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts own eaten meals" ON public.meal_plan_eaten FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates own eaten meals" ON public.meal_plan_eaten FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes own eaten meals" ON public.meal_plan_eaten FOR DELETE TO authenticated USING (user_id = auth.uid());