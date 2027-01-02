-- RoomFolk launch safety, script 1: report a room, block a user, admin review queue
-- Run after the scripts in database/security-audit. Undo: 1-undo.sql
BEGIN;

-- Helpers live in a schema the API does not expose.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated;

-- ---------------------------------------------------------------- Admins
-- No one can read or change this table from the app. Add admins with 2-add-admin.sql.
CREATE TABLE public.app_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.app_admins FROM PUBLIC, anon, authenticated;

-- Tells the app whether the signed-in person is an admin. Says nothing about others.
CREATE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_admins WHERE user_id = (SELECT auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ---------------------------------------------------------------- Blocks
CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);
CREATE INDEX user_blocks_blocked_id_idx ON public.user_blocks (blocked_id, blocker_id);
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_blocks FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.user_blocks TO authenticated;
GRANT INSERT (blocker_id, blocked_id) ON public.user_blocks TO authenticated;

-- People see only the blocks they made, never who blocked them.
CREATE POLICY "read own blocks" ON public.user_blocks
  FOR SELECT TO authenticated USING (blocker_id = (SELECT auth.uid()));
CREATE POLICY "create own block" ON public.user_blocks
  FOR INSERT TO authenticated WITH CHECK (blocker_id = (SELECT auth.uid()));
CREATE POLICY "delete own block" ON public.user_blocks
  FOR DELETE TO authenticated USING (blocker_id = (SELECT auth.uid()));

-- True when either person has blocked the other. For use inside policies.
CREATE FUNCTION private.is_blocked_between(other_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_blocks b
    WHERE (b.blocker_id = (SELECT auth.uid()) AND b.blocked_id = other_user)
       OR (b.blocked_id = (SELECT auth.uid()) AND b.blocker_id = other_user)
  );
$$;
REVOKE ALL ON FUNCTION private.is_blocked_between(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_blocked_between(uuid) TO authenticated;

-- ---------------------------------------------------------------- Rooms hidden by an admin
-- Owners have no permission to write this column, so they can't undo a removal.
ALTER TABLE public.rooms ADD COLUMN hidden_by_admin boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF has_column_privilege('authenticated', 'public.rooms', 'hidden_by_admin', 'INSERT, UPDATE')
     OR has_column_privilege('anon', 'public.rooms', 'hidden_by_admin', 'INSERT, UPDATE') THEN
    RAISE EXCEPTION 'Stop: app users could change hidden_by_admin. Run 6.11.3.2-fix-signed-in-only.sql first. Nothing was changed.';
  END IF;
END;
$$;

-- Restrictive policies can only narrow what the existing policies allow.
-- Photos and furniture tags follow automatically, because their policies look the room up.
CREATE POLICY "hide blocked and removed rooms" ON public.rooms
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    owner_id = (SELECT auth.uid())
    OR (NOT hidden_by_admin AND NOT private.is_blocked_between(owner_id))
  );

-- ---------------------------------------------------------------- Reports
-- Title and photo are copied so a report still makes sense if the room changes or goes.
CREATE TABLE public.room_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid REFERENCES public.rooms (id) ON DELETE SET NULL,
  reported_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  reporter_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  room_title text NOT NULL,
  photo_path text,
  reason text NOT NULL CONSTRAINT room_reports_reason CHECK (
    reason IN ('inappropriate', 'not_their_photo', 'private_information', 'spam_or_bad_link', 'harassment', 'other')
  ),
  details text CONSTRAINT room_reports_details_length CHECK (char_length(details) <= 1000),
  status text NOT NULL DEFAULT 'open' CONSTRAINT room_reports_status CHECK (
    status IN ('open', 'dismissed', 'room_hidden')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX room_reports_one_open_each ON public.room_reports (room_id, reporter_id) WHERE status = 'open';
CREATE INDEX room_reports_queue_idx ON public.room_reports (status, created_at);
CREATE INDEX room_reports_reporter_idx ON public.room_reports (reporter_id, created_at);
ALTER TABLE public.room_reports ENABLE ROW LEVEL SECURITY;
-- No direct access at all: everything goes through the functions below.
REVOKE ALL ON public.room_reports FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.report_room(target_room_id uuid, report_reason text, report_details text DEFAULT NULL)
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

-- ---------------------------------------------------------------- Admin review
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

-- decision: 'dismiss' closes this report; 'hide_room' hides the room and closes all
-- its open reports; 'restore_room' shows a hidden room again.
CREATE FUNCTION public.admin_review_report(report_id uuid, decision text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  target_room uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  SELECT q.room_id INTO target_room FROM public.room_reports q WHERE q.id = report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  IF decision = 'dismiss' THEN
    UPDATE public.room_reports q
    SET status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
    WHERE q.id = report_id AND q.status = 'open';
  ELSIF decision IN ('hide_room', 'restore_room') THEN
    IF target_room IS NULL THEN
      RAISE EXCEPTION 'This room has already been deleted.';
    END IF;
    UPDATE public.rooms SET hidden_by_admin = (decision = 'hide_room') WHERE id = target_room;
    IF decision = 'hide_room' THEN
      UPDATE public.room_reports q
      SET status = 'room_hidden', resolved_at = now(), resolved_by = auth.uid()
      WHERE q.room_id = target_room AND q.status = 'open';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown decision.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_review_report(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_report(uuid, text) TO authenticated;

-- Admins may open a photo only if its room was reported.
CREATE FUNCTION private.is_reported_photo(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.is_admin() AND EXISTS (
    SELECT 1 FROM public.room_reports q
    WHERE q.photo_path = object_name
      AND split_part(object_name, '/', 1) = q.reported_user_id::text
  );
$$;
REVOKE ALL ON FUNCTION private.is_reported_photo(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_reported_photo(text) TO authenticated;

CREATE POLICY "RoomFolk admins view reported photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'room-photos' AND private.is_reported_photo(name));

COMMIT;
