UPDATE public.exercises
SET parts = '{}'::text[]
WHERE owner_id IS NULL
  AND cardinality(parts) > 0
  AND (
    category IN ('cardio', 'stretching', 'yoga')
    OR id IN ('running','walking','wall-sit','inchworm','heel-flicks','head-to-knee-pose','chin-tuck-hold','isometric-neck-side',
      'boat-pose','bow-pose','chair-pose','crow-pose','dancer-pose','dolphin-pose','eagle-pose','half-moon-pose','locust-pose','revolved-chair-pose','supported-shoulderstand','tree-pose','warrior-one','warrior-two','warrior-three','crescent-lunge','revolved-crescent-lunge','extended-side-angle','three-legged-dog','downward-dog-knee-tuck','downward-dog-to-knee-drive','downward-dog-to-plank','downward-dog-to-upward-dog')
    OR name ~* '(^|[^a-z])(yoga|neck|pose|shoulderstand)([^a-z]|$)' AND name !~* 'behind.the.neck'
  );