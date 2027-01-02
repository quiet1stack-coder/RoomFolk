-- Undo rooms script 1. No rooms, photos or reports are deleted.
-- It forgets which old photos were still waiting to be removed, so those files stay in storage.
BEGIN;
DROP POLICY "RoomFolk keeps photos under review" ON storage.objects;
DROP FUNCTION public.my_old_photos();
DROP FUNCTION private.photo_under_review(text);
DROP TRIGGER list_photo_of_deleted_room ON public.rooms;
DROP TRIGGER list_replaced_photo ON public.rooms;
DROP FUNCTION private.list_old_photo();
DROP TABLE private.old_photos;

-- The report list as it was in database/launch-safety/1-reports-blocks-review.sql.
DROP FUNCTION public.admin_list_reports(boolean);
CREATE FUNCTION public.admin_list_reports(show_resolved boolean DEFAULT false)
RETURNS TABLE (
  id uuid, room_id uuid, room_title text, photo_path text, reason text, details text,
  status text, created_at timestamptz, resolved_at timestamptz,
  room_is_public boolean, room_hidden boolean,
  reported_username text, reporter_username text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT q.id, q.room_id, q.room_title, q.photo_path, q.reason, q.details,
           q.status, q.created_at, q.resolved_at,
           r.is_public, r.hidden_by_admin, owner.username, reporter.username
    FROM public.room_reports q
    LEFT JOIN public.rooms r ON r.id = q.room_id
    LEFT JOIN public.profiles owner ON owner.id = q.reported_user_id
    LEFT JOIN public.profiles reporter ON reporter.id = q.reporter_id
    WHERE (q.status <> 'open') = show_resolved
    ORDER BY CASE WHEN show_resolved THEN q.resolved_at END DESC, q.created_at
    LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_reports(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_reports(boolean) TO authenticated;

COMMIT;
