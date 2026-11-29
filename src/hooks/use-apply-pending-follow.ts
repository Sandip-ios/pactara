import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { followUser } from '@/lib/follows.functions';
import { resolvePendingFollow } from '@/lib/public-profile.functions';
import { useNavigate } from '@tanstack/react-router';
import { takePendingFollow, takePendingProfileReturn } from '@/lib/pending-follow';

let applying = false;

/**
 * Applies a "Join free to follow" intent once the member is signed in (after
 * signup, the new signup flow or login). Uses the same followUser as the
 * in-app Follow button; the database turns it into a request for private
 * profiles. Failures are logged and never block anything.
 */
export function useApplyPendingFollow(enabled: boolean) {
  const resolveFn = useServerFn(resolvePendingFollow);
  const followFn = useServerFn(followUser);
  const qc = useQueryClient();
  const navigate = useNavigate();
  // "Sign in" from a profile link: open that profile in the app; the member taps Follow themselves.
  useEffect(() => {
    if (!enabled) return;
    const id = takePendingProfileReturn();
    if (id) void navigate({ to: '/m/$userId', params: { userId: id } });
  }, [enabled, navigate]);
  useEffect(() => {
    if (!enabled || applying) return;
    const handle = takePendingFollow();
    if (!handle) return;
    applying = true;
    void (async () => {
      try {
        const { target } = await resolveFn({ data: { handle } });
        if (!target) return;
        await followFn({ data: { target } });
        void qc.invalidateQueries({ queryKey: ['new-member-profile'] });
        void qc.invalidateQueries({ queryKey: ['new-own-profile'] });
      } catch (e) {
        console.warn('[pending-follow] could not apply', e);
      } finally {
        applying = false;
      }
    })();
  }, [enabled, resolveFn, followFn, qc]);
}
