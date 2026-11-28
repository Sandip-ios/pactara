import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { loadMealDiscover } from './meal-discover.server';

export const getMealDiscover = createServerFn({ method: 'GET' })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMealDiscover(context));