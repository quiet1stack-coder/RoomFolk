-- RoomFolk rooms, script 2: several photos in one room, each with its own furniture markers
-- Run after 1-edit-delete-rooms.sql and database/launch-safety/5-suspend-accounts.sql.
-- It deletes no data and changes no room. If any line fails, nothing is applied.
-- Undo: 2-undo.sql
BEGIN;

-- ---------------------------------------------------------------- Extra photos
-- A room's first photo stays in rooms.photo_path, so existing rooms work as they are.
-- This table holds only the second photo onwards.
CREATE TABLE public.room_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms (id) ON DELETE CASCADE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  photo_path text NOT NULL UNIQUE,
  -- Photos are shown in the order they were added.
  added_order bigint GENERATED ALWAYS AS IDENTITY,
  UNIQUE (id, room_id),
  CONSTRAINT room_photos_own_folder CHECK (split_part(photo_path, '/', 1) = owner_id::text)
);
CREATE INDEX room_photos_room_id_idx ON public.room_photos (room_id, added_order);
CREATE INDEX room_photos_owner_id_idx ON public.room_photos (owner_id);
ALTER TABLE public.room_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.room_photos FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.room_photos TO authenticated;
GRANT INSERT (room_id, photo_path) ON public.room_photos TO authenticated;
GRANT UPDATE (photo_path) ON public.room_photos TO authenticated;

-- Whoever can see the room can see its photos, so private, hidden, blocked and
-- suspended rooms are covered by the rules on rooms.
CREATE POLICY "read photos of visible rooms" ON public.room_photos
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_photos.room_id));
CREATE POLICY "add photos to own rooms" ON public.room_photos
  FOR INSERT TO authenticated
  WITH CHECK (
    owner_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = room_photos.room_id AND r.owner_id = (SELECT auth.uid())
    )
  );
CREATE POLICY "replace own room photos" ON public.room_photos
  FOR UPDATE TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY "remove own room photos" ON public.room_photos
  FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

-- At most 10 photos in a room, counting the first.
CREATE FUNCTION private.limit_room_photos() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Locking the room makes two uploads at once wait for each other.
  PERFORM 1 FROM public.rooms r WHERE r.id = NEW.room_id FOR UPDATE;
  IF (SELECT count(*) FROM public.room_photos p WHERE p.room_id = NEW.room_id) >= 9 THEN
    RAISE EXCEPTION 'A room can have at most 10 photos.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.limit_room_photos() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER limit_room_photos BEFORE INSERT ON public.room_photos
  FOR EACH ROW EXECUTE FUNCTION private.limit_room_photos();
CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.room_photos
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();

-- Old files are cleaned up in the same way as a room's first photo.
CREATE TRIGGER list_removed_photo AFTER DELETE ON public.room_photos
  FOR EACH ROW EXECUTE FUNCTION private.list_old_photo();
CREATE TRIGGER list_replaced_photo AFTER UPDATE OF photo_path ON public.room_photos
  FOR EACH ROW WHEN (OLD.photo_path IS DISTINCT FROM NEW.photo_path)
  EXECUTE FUNCTION private.list_old_photo();

CREATE POLICY "RoomFolk users view extra photos of published rooms" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'room-photos'
    AND EXISTS (
      SELECT 1
      FROM public.room_photos p
      JOIN public.rooms r ON r.id = p.room_id
      WHERE p.photo_path = objects.name
        AND r.is_public
        AND r.owner_id::text = (storage.foldername(objects.name))[1]
        AND r.owner_id::text = objects.owner_id
    )
  );

-- ---------------------------------------------------------------- Furniture markers
-- Empty means the room's first photo, so every existing marker stays where it is.
-- A marker's photo must belong to the same room, and removing a photo removes its markers.
ALTER TABLE public.product_tags ADD COLUMN photo_id uuid;
ALTER TABLE public.product_tags ADD CONSTRAINT product_tags_photo_fkey
  FOREIGN KEY (photo_id, room_id) REFERENCES public.room_photos (id, room_id) ON DELETE CASCADE;
CREATE INDEX product_tags_photo_id_idx ON public.product_tags (photo_id, room_id);
GRANT INSERT (photo_id) ON public.product_tags TO authenticated;

-- ---------------------------------------------------------------- Cleaning up old photos
-- Same as in script 1, plus the check that no room uses it as an extra photo.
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
      AND NOT EXISTS (SELECT 1 FROM public.room_photos e WHERE e.photo_path = p.photo_path)
    ORDER BY p.added_at
    LIMIT 100;
END;
$$;

-- ---------------------------------------------------------------- Reports
-- A report copies every photo of the room, as it was when reported.
ALTER TABLE public.room_reports ADD COLUMN extra_photo_paths text[] NOT NULL DEFAULT '{}';

-- A room's second photo onwards, in order.
CREATE FUNCTION private.extra_photo_paths(target_room_id uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(array_agg(p.photo_path ORDER BY p.added_order), '{}')
  FROM public.room_photos p
  WHERE p.room_id = target_room_id;
$$;
REVOKE ALL ON FUNCTION private.extra_photo_paths(uuid) FROM PUBLIC, anon, authenticated;

-- Same as in script 1, plus the extra photos.
CREATE OR REPLACE FUNCTION private.photo_under_review(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE q.status = 'open'
      AND (q.photo_path = object_name OR object_name = ANY (q.extra_photo_paths))
  );
$$;

-- Same as in database/launch-safety/1-reports-blocks-review.sql, plus the extra photos.
CREATE OR REPLACE FUNCTION private.is_reported_photo(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_admin() AND EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE (q.photo_path = object_name OR object_name = ANY (q.extra_photo_paths))
      AND split_part(object_name, '/', 1) = q.reported_user_id::text
  );
$$;

-- Same as in database/launch-safety/1-reports-blocks-review.sql, plus the extra photos.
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

  INSERT INTO public.room_reports (room_id, reported_user_id, reporter_id, room_title, photo_path, extra_photo_paths, reason, details)
  VALUES (target.id, target.owner_id, me, target.title, target.photo_path,
          private.extra_photo_paths(target.id), report_reason, nullif(btrim(report_details), ''))
  ON CONFLICT (room_id, reporter_id) WHERE status = 'open' DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.report_room(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_room(uuid, text, text) TO authenticated;

-- The result has a new column, so the function has to be made again.
DROP FUNCTION public.admin_list_reports(boolean);
CREATE FUNCTION public.admin_list_reports(show_resolved boolean DEFAULT false)
RETURNS TABLE (
  id uuid, room_id uuid, room_title text, photo_path text, reason text, details text,
  status text, created_at timestamptz, resolved_at timestamptz,
  room_is_public boolean, room_hidden boolean,
  reported_username text, reporter_username text,
  current_title text, photo_replaced boolean,
  extra_photo_paths text[]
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
           r.title, r.id IS NOT NULL AND (
             r.photo_path IS DISTINCT FROM q.photo_path
             OR private.extra_photo_paths(r.id) <> q.extra_photo_paths
           ),
           q.extra_photo_paths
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
