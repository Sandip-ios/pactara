-- Example data for drafts: one published meal plan so meal-plan states show a real name.
INSERT INTO public.meal_plans (slug, name, summary, weeks, days_per_week, goals, diets, published, sort_order)
VALUES ('lean-and-simple', 'Lean & Simple', 'Easy high-protein meals for busy weeks.', 4, 7, '{lose_fat}', '{omnivore}', true, 0)
ON CONFLICT (slug) DO NOTHING;
