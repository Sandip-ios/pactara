-- Example data for drafts: one published meal plan (its content lives in the app's meal plan catalog).
INSERT INTO public.meal_plans (slug, name, summary, weeks, days_per_week, goals, diets, published, sort_order)
VALUES ('classic-lean', 'Classic Lean', 'Everyday meals built to help you lean out.', 4, 7, '{lose_fat}', '{omnivore}', true, 0)
ON CONFLICT (slug) DO NOTHING;

-- Example workout plan so Discover has a plan to show. 
INSERT INTO public.plans (id, slug, name, goal, level, weeks, days_per_week, minutes, gear, summary, progression_rule, safety_note, sort_order, is_published, equipment_key, cover_url)
VALUES ('00000000-0000-4000-8000-0000000000a1', 'strength-foundations', 'Strength Foundations', 'strength', 'beginner', 6, 3, '40', '{}', 'Build a base of strength.', 'Add a little weight each week.', 'Stop if anything hurts.', 0, true, 'gym', 'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=400')
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.plan_days (plan_id, day_number, week_number, title, minutes, moves)
SELECT '00000000-0000-4000-8000-0000000000a1', 1, NULL, 'Full body A', '40', '[]'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.plan_days WHERE plan_id = '00000000-0000-4000-8000-0000000000a1');
INSERT INTO public.plans (id, slug, name, goal, level, weeks, days_per_week, minutes, gear, summary, progression_rule, safety_note, sort_order, is_published, equipment_key, cover_url)
VALUES ('00000000-0000-4000-8000-0000000000a2', '20-minute-burn', '20-Minute Burn', 'fat_loss', 'beginner', 4, 5, '20', '{}', 'Short sweaty sessions at home.', 'Add a round each week.', 'Stop if anything hurts.', 1, true, 'none', 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400')
ON CONFLICT (slug) DO NOTHING;
INSERT INTO public.plan_days (plan_id, day_number, week_number, title, minutes, moves)
SELECT '00000000-0000-4000-8000-0000000000a2', 1, NULL, 'Burn A', '20', '[]'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM public.plan_days WHERE plan_id = '00000000-0000-4000-8000-0000000000a2');
