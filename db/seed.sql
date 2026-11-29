-- Example data for drafts: one published meal plan (its content lives in the app's meal plan catalog).
INSERT INTO public.meal_plans (slug, name, summary, weeks, days_per_week, goals, diets, published, sort_order)
VALUES ('classic-lean', 'Classic Lean', 'Everyday meals built to help you lean out.', 4, 7, '{lose_fat}', '{omnivore}', true, 0)
ON CONFLICT (slug) DO NOTHING;

-- Example data for the public profile pages (/u/<handle>) and link previews.
INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
VALUES
 ('a0000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','example-jose@example.com','',now(),'{"provider":"email","providers":["email"]}','{"name":"José Togbe"}',now(),now()),
 ('a0000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','example-busi@example.com','',now(),'{"provider":"email","providers":["email"]}','{"name":"Busi Ndlovu"}',now(),now()),
 ('a0000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','example-teen@example.com','',now(),'{"provider":"email","providers":["email"]}','{"name":"Teen Example"}',now(),now())
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles SET app_version='new', new_version_enabled=true, username='josetogbe', is_private=false, birthday='1990-05-01',
  bio='Lifting 4x a week, learning to cook more protein. Houston.',
  avatar_url='https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&h=400&fit=crop&fm=jpg'
WHERE id='a0000000-0000-4000-8000-000000000001';
UPDATE public.profiles SET app_version='new', new_version_enabled=true, username='busi', is_private=true, birthday='1994-02-11',
  avatar_url='https://images.unsplash.com/photo-1531123897727-8f129e1688ce?w=400&h=400&fit=crop&fm=jpg'
WHERE id='a0000000-0000-4000-8000-000000000002';
UPDATE public.profiles SET app_version='new', new_version_enabled=true, username='teenexample', is_private=false, birthday=(current_date - interval '15 years')::date,
  avatar_url='https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=400&fit=crop&fm=jpg'
WHERE id='a0000000-0000-4000-8000-000000000003';

INSERT INTO public.plans (id, slug, name, goal, level, weeks, days_per_week, minutes, summary, progression_rule, safety_note, equipment_key, is_published, cover_url)
VALUES ('b0000000-0000-4000-8000-000000000001','example-build-muscle','Build Muscle','muscle','intermediate',8,4,'45','Example plan.','Add weight when all sets feel easy.','Stop if anything hurts.','gym',true,
  'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?w=200&h=200&fit=crop&fm=jpg')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.user_plans (user_id, plan_id, status, current_week)
SELECT 'a0000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-000000000001','active',3
WHERE NOT EXISTS (SELECT 1 FROM public.user_plans WHERE user_id='a0000000-0000-4000-8000-000000000001');

INSERT INTO public.social_posts (id, user_id, status, audience, created_at)
SELECT ('c0000000-0000-4000-8000-00000000000'||n)::uuid, 'a0000000-0000-4000-8000-000000000001', 'live', 'everyone', now() - (n||' days')::interval
FROM generate_series(1,6) n ON CONFLICT (id) DO NOTHING;
INSERT INTO public.social_post_items (post_id, position, kind, path)
SELECT ('c0000000-0000-4000-8000-00000000000'||n)::uuid, 0, 'photo', 'example/jose/'||n||'.jpg'
FROM generate_series(1,6) n
WHERE NOT EXISTS (SELECT 1 FROM public.social_post_items WHERE post_id=('c0000000-0000-4000-8000-00000000000'||n)::uuid);

INSERT INTO public.exercises (id, name, source, image_start) VALUES
 ('example-barbell-row','Barbell row','custom','https://images.unsplash.com/photo-1603287681836-b174ce5074c2?w=600&h=800&fit=crop&fm=jpg'),
 ('example-lat-pulldown','Lat pulldown','custom',NULL),
 ('example-db-row','Single-arm DB row','custom',NULL)
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.shared_workouts (code, owner_id, name, exercises) VALUES
 ('BackDay2','a0000000-0000-4000-8000-000000000001','Back day',
  '[{"exerciseId":"example-barbell-row","sets":4,"repsTarget":"8","secondsTarget":null},{"exerciseId":"example-lat-pulldown","sets":3,"repsTarget":"12","secondsTarget":null},{"exerciseId":"example-db-row","sets":3,"repsTarget":"10","secondsTarget":null}]')
ON CONFLICT DO NOTHING;
