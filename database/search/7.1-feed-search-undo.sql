-- Undo RoomFolk 7.1. Deletes no data. The app's Search tab and Following feed stop working.
BEGIN;
DROP FUNCTION public.followed_rooms();
DROP FUNCTION public.search_creators(text);
DROP FUNCTION public.search_items(text);
DROP FUNCTION public.search_rooms(text);
DROP FUNCTION public.matches_search(text, text);
COMMIT;
