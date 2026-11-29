-- Example data for drafts: one published meal plan (its content lives in the app's meal plan catalog).
INSERT INTO public.meal_plans (slug, name, summary, weeks, days_per_week, goals, diets, published, sort_order)
VALUES ('classic-lean', 'Classic Lean', 'Everyday meals built to help you lean out.', 4, 7, '{lose_fat}', '{omnivore}', true, 0)
ON CONFLICT (slug) DO NOTHING;
