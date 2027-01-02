-- Undo launch safety script 1. This permanently deletes all reports, blocks and the admin list.
-- Rooms an admin had hidden become visible again if they are still published.
-- If the comments and follows blocking rules were added, undo those first.
BEGIN;
DROP POLICY "RoomFolk admins view reported photos" ON storage.objects;
DROP POLICY "hide blocked and removed rooms" ON public.rooms;
DROP FUNCTION private.is_reported_photo(text);
DROP FUNCTION public.admin_review_report(uuid, text);
DROP FUNCTION public.admin_list_reports(boolean);
DROP FUNCTION public.report_room(uuid, text, text);
DROP FUNCTION private.is_blocked_between(uuid);
DROP FUNCTION public.is_admin();
DROP TABLE public.room_reports;
DROP TABLE public.user_blocks;
DROP TABLE public.app_admins;
ALTER TABLE public.rooms DROP COLUMN hidden_by_admin;
DROP SCHEMA private;
COMMIT;
