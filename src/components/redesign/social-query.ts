import { queryOptions } from '@tanstack/react-query';
import { getNotifications } from '@/lib/notifications.functions';
import { getFollowNotifications } from '@/lib/follows.functions';
import { getActivityExtras, getSocialList } from '@/lib/profile-social.functions';
import { stabilizeSignedUrls } from '@/lib/stable-urls';
import { getSocialCommentActivity, getTagActivity } from '@/lib/posts.functions';

export const activityOptions = queryOptions({ queryKey: ['new-activity'], queryFn: async () => {
  const [crew, follows, extras, tags, postComments] = await Promise.all([getNotifications({ data: { groupId: 'all', previewMedia: true } }), getFollowNotifications(), getActivityExtras(), getTagActivity().catch(() => []), getSocialCommentActivity().catch(() => [])]);
  return stabilizeSignedUrls({ crew: crew.items, follows: follows.items, ...extras, tags, postComments });
}, staleTime: 30_000 });

export { newActivityUnreadOptions } from "@/lib/new-home-queries";

export const socialListOptions = (target: string, direction: 'followers' | 'following' | 'requests', search = '') => queryOptions({
  queryKey: ['social-list', target, direction, search],
  queryFn: () => getSocialList({ data: { target, direction, search, offset: 0 } }).then(stabilizeSignedUrls), staleTime: 30_000,
});