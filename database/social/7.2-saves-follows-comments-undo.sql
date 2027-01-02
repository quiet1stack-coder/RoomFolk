-- RoomFolk 7.2 undo: remove saved rooms, follows and comments
-- WARNING: this permanently deletes every save, follow and comment.
-- Rooms, photos, furniture tags and profiles are not touched.
BEGIN;
DROP TABLE public.comments;
DROP TABLE public.follows;
DROP TABLE public.saved_rooms;
COMMIT;
