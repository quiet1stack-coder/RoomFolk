-- RoomFolk 7.2 undo: remove likes and notifications
-- WARNING: this permanently deletes every like, and the time each person last
-- looked at their notifications. Rooms, follows and comments are not touched.
BEGIN;
DROP FUNCTION public.mark_notifications_seen(timestamptz);
DROP FUNCTION public.new_notification_count();
DROP FUNCTION public.my_notifications();
DROP TABLE public.notification_seen;
DROP TRIGGER remove_likes_on_block ON public.user_blocks;
DROP FUNCTION private.remove_likes_on_block();
DROP FUNCTION public.like_count(public.rooms);
DROP TABLE public.room_likes;
COMMIT;
