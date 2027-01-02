-- RoomFolk rooms, script 1: clean up photos after a room is edited or deleted
-- Run after database/launch-safety and database/social.
-- It deletes no data and changes no room. If any line fails, nothing is applied.
-- Undo: 1-undo.sql
BEGIN;

-- ---------------------------------------------------------------- Photos waiting to be removed
-- When a room is deleted, or its photo is replaced, the old photo is listed here.
-- The app then removes the file. If that fails, it stays listed and the app tries
-- again the next time its owner opens My Rooms.
CREATE TABLE private.old_photos (
  photo_path text PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX old_photos_owner_id_idx ON private.old_photos (owner_id);
ALTER TABLE private.old_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.old_photos FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.list_old_photo() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  -- Only ever list a photo from the room owner's own folder. When a whole account is
  -- being deleted its owner is already gone, and delete-account removes the photos.
  INSERT INTO private.old_photos (photo_path, owner_id)
  SELECT OLD.photo_path, u.id
  FROM auth.users u
  WHERE u.id = OLD.owner_id
    AND split_part(OLD.photo_path, '/', 1) = OLD.owner_id::text
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.list_old_photo() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER list_photo_of_deleted_room
  AFTER DELETE ON public.rooms
  FOR EACH ROW WHEN (OLD.photo_path IS NOT NULL)
  EXECUTE FUNCTION private.list_old_photo();

CREATE TRIGGER list_replaced_photo
  AFTER UPDATE OF photo_path ON public.rooms
  FOR EACH ROW WHEN (OLD.photo_path IS NOT NULL AND OLD.photo_path IS DISTINCT FROM NEW.photo_path)
  EXECUTE FUNCTION private.list_old_photo();

-- ---------------------------------------------------------------- Photos under review
-- True while an admin still has to look at a report about this photo.
CREATE FUNCTION private.photo_under_review(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE q.photo_path = object_name AND q.status = 'open'
  );
$$;
REVOKE ALL ON FUNCTION private.photo_under_review(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.photo_under_review(text) TO authenticated;

-- A restrictive policy can only narrow what the existing policies allow.
CREATE POLICY "RoomFolk keeps photos under review" ON storage.objects
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (bucket_id <> 'room-photos' OR NOT private.photo_under_review(name));

-- The signed-in person's old photos that can be removed now.
CREATE FUNCTION public.my_old_photos() RETURNS SETOF text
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
REVOKE ALL ON FUNCTION public.my_old_photos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_old_photos() TO authenticated;

-- ---------------------------------------------------------------- Admin review
-- A report keeps the title and photo as they were. Admins now also see what changed since.
-- The result has two new columns, so the function has to be made again.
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

COMMIT;
