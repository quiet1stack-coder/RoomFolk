-- Undo launch safety script 5. Every suspended account works again, and the
-- suspension history is permanently deleted. Nothing else is deleted.
-- First run the undo of any newer script whose functions check for suspension,
-- such as database/social/7.2-likes-and-notifications-undo.sql.
BEGIN;
DROP FUNCTION public.admin_lift_suspension(uuid);
DROP FUNCTION public.admin_list_suspensions();
DROP FUNCTION public.admin_suspend_reported(uuid, text);
DROP POLICY "hide profiles of suspended people" ON public.profiles;
DROP POLICY "hide comments of suspended people" ON public.comments;
DROP POLICY "hide rooms of suspended people" ON public.rooms;
DROP POLICY "no file changes while suspended" ON storage.objects;
DROP POLICY "no uploads while suspended" ON storage.objects;
-- CASCADE removes the trigger from every table that uses it, including newer ones.
DROP FUNCTION private.refuse_when_suspended() CASCADE;
DROP FUNCTION private.is_suspended(uuid);
DROP TABLE public.account_suspensions;
COMMIT;
