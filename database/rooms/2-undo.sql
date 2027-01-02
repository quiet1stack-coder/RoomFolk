-- Undo rooms script 2. This permanently deletes the record of every photo after a
-- room's first one, and the furniture markers on those photos. The files themselves stay in
-- storage. Each room keeps its first photo and that photo's markers.
-- Ask before running it once people have added photos. Run this before 1-undo.sql.
BEGIN;
-- Earlier versions, from script 1 and database/launch-safety/1-reports-blocks-review.sql.
CREATE OR REPLACE FUNCTION public.my_old_photos() RETURNS SETOF text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Forget the ones whose file is already gone.
  DELETE FROM private.old_photos p
  WHERE p.owner_id = auth.uid()
    AND NOT EXISTS (
      SELECT 1 FROM storage.objects o
      WHERE o.bucket_id = 'room-photos' AND o.name = p.photo_path
    );

  RETURN QUERY
    SELECT p.photo_path FROM private.old_photos p
    WHERE p.owner_id = auth.uid()
      AND NOT private.photo_under_review(p.photo_path)
      AND NOT EXISTS (SELECT 1 FROM public.rooms r WHERE r.photo_path = p.photo_path)
    ORDER BY p.added_at
    LIMIT 100;
END;
$$;

CREATE OR REPLACE FUNCTION private.photo_under_review(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE q.photo_path = object_name AND q.status = 'open'
  );
$$;

CREATE OR REPLACE FUNCTION private.is_reported_photo(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_admin() AND EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE q.photo_path = object_name
      AND split_part(object_name, '/', 1) = q.reported_user_id::text
  );
$$;

CREATE OR REPLACE FUNCTION public.report_room(target_room_id uuid, report_reason text, report_details text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  target public.rooms%ROWTYPE;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Please sign in to report a room.';
  END IF;

  -- Same answer for missing, private and blocked rooms, so this can't be used to probe.
  SELECT * INTO target FROM public.rooms r
  WHERE r.id = target_room_id AND r.is_public AND NOT r.hidden_by_admin
    AND NOT private.is_blocked_between(r.owner_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This room is not available.';
  END IF;
  IF target.owner_id = me THEN
    RAISE EXCEPTION 'You cannot report your own room.';
  END IF;
  IF (SELECT count(*) FROM public.room_reports
      WHERE reporter_id = me AND created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'You have reached the daily report limit. Please try again tomorrow.';
  END IF;

  INSERT INTO public.room_reports (room_id, reported_user_id, reporter_id, room_title, photo_path, reason, details)
  VALUES (target.id, target.owner_id, me, target.title, target.photo_path,
          report_reason, nullif(btrim(report_details), ''))
  ON CONFLICT (room_id, reporter_id) WHERE status = 'open' DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.report_room(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_room(uuid, text, text) TO authenticated;


DROP FUNCTION public.admin_list_reports(boolean);
CREATE FUNCTION public.admin_list_reports(show_resolved boolean DEFAULT false)
RETURNS TABLE (
  id uuid, room_id uuid, room_title text, photo_path text, reason text, details text,
  status text, created_at timestamptz, resolved_at timestamptz,
  room_is_public boolean, room_hidden boolean,
  reported_username text, reporter_username text,
  current_title text, photo_replaced boolean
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
           r.is_public, r.hidden_by_admin, owner.username, reporter.username,
           r.title, r.id IS NOT NULL AND r.photo_path IS DISTINCT FROM q.photo_path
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


DROP FUNCTION private.extra_photo_paths(uuid);
ALTER TABLE public.room_reports DROP COLUMN extra_photo_paths;
-- Without this, markers on extra photos would move to the first photo.
DELETE FROM public.product_tags WHERE photo_id IS NOT NULL;
ALTER TABLE public.product_tags DROP CONSTRAINT product_tags_photo_fkey;
ALTER TABLE public.product_tags DROP COLUMN photo_id;
DROP POLICY "RoomFolk users view extra photos of published rooms" ON storage.objects;
DROP TABLE public.room_photos;
DROP FUNCTION private.limit_room_photos();
COMMIT;
