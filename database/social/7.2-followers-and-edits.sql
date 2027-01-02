-- RoomFolk 7.2: creators see their followers, and people can edit their comments
-- Run once in the Supabase SQL Editor for RoomFolk Dev, after
-- 7.2-blocks-join.sql and database/launch-safety/4-comment-reports.sql.
-- It deletes no data. If any line fails, nothing is applied.
-- Undo: 7.2-followers-and-edits-undo.sql
BEGIN;

-- ---------------------------------------------------------------- Followers
-- You already see who you follow. This adds the people who follow you.
-- Nobody else can see either list. Only the follower can end a follow,
-- except that blocking someone still removes it.
CREATE POLICY "read own followers" ON public.follows
  FOR SELECT TO authenticated
  USING (creator_id = (SELECT auth.uid()));

-- ---------------------------------------------------------------- Editing comments
-- The database sets this date, so the app can't hide that a comment changed.
ALTER TABLE public.comments ADD COLUMN edited_at timestamptz;

-- Only the text can change, only by its author, and only while the room is
-- published and neither person has blocked the other.
GRANT UPDATE (body) ON public.comments TO authenticated;

CREATE POLICY "edit own comments on published rooms" ON public.comments
  FOR UPDATE TO authenticated
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id AND r.is_public
        AND NOT private.is_blocked_between(r.owner_id)
    )
  );

-- Earlier wording is kept so an edit can't hide something from a report.
-- The app can't read this table. Deleting the comment deletes its history.
CREATE TABLE private.comment_versions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  comment_id uuid NOT NULL REFERENCES public.comments (id) ON DELETE CASCADE,
  body text NOT NULL,
  replaced_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX comment_versions_comment_id_idx ON private.comment_versions (comment_id, id);
ALTER TABLE private.comment_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.comment_versions FROM PUBLIC, anon, authenticated;

CREATE FUNCTION private.keep_comment_version() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF (SELECT count(*) FROM private.comment_versions v WHERE v.comment_id = OLD.id) >= 20 THEN
    RAISE EXCEPTION 'This comment has been edited too many times.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO private.comment_versions (comment_id, body) VALUES (OLD.id, OLD.body);
  NEW.edited_at := now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.keep_comment_version() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER keep_comment_version
  BEFORE UPDATE OF body ON public.comments
  FOR EACH ROW WHEN (OLD.body IS DISTINCT FROM NEW.body)
  EXECUTE FUNCTION private.keep_comment_version();

-- ---------------------------------------------------------------- Reports
-- A report already copies the comment as it was when reported. It now also
-- copies any earlier wording, and admins see the comment as it is now.
ALTER TABLE public.comment_reports
  ADD COLUMN earlier_versions text[] NOT NULL DEFAULT '{}';

-- Oldest first.
CREATE FUNCTION private.earlier_comment_versions(target_comment_id uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce(array_agg(v.body ORDER BY v.id), '{}')
  FROM private.comment_versions v
  WHERE v.comment_id = target_comment_id;
$$;
REVOKE ALL ON FUNCTION private.earlier_comment_versions(uuid) FROM PUBLIC, anon, authenticated;

-- Same as in 4-comment-reports.sql, plus the earlier wording.
CREATE OR REPLACE FUNCTION public.report_comment(target_comment_id uuid, report_reason text, report_details text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  author uuid;
  body_copy text;
  title_copy text;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Please sign in to report a comment.';
  END IF;

  -- Only comments this person can see: on their own room, or on a visible published room.
  SELECT c.author_id, c.body, r.title INTO author, body_copy, title_copy
  FROM public.comments c JOIN public.rooms r ON r.id = c.room_id
  WHERE c.id = target_comment_id
    AND (r.owner_id = me
      OR (r.is_public AND NOT r.hidden_by_admin
        AND NOT private.is_blocked_between(r.owner_id)
        AND NOT private.is_blocked_between(c.author_id)));
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This comment is not available.';
  END IF;
  IF author = me THEN
    RAISE EXCEPTION 'You cannot report your own comment.';
  END IF;
  IF (SELECT count(*) FROM public.comment_reports
      WHERE reporter_id = me AND created_at > now() - interval '1 day') >= 20 THEN
    RAISE EXCEPTION 'You have reached the daily report limit. Please try again tomorrow.';
  END IF;

  INSERT INTO public.comment_reports (comment_id, reported_user_id, reporter_id, comment_body, earlier_versions, room_title, reason, details)
  VALUES (target_comment_id, author, me, body_copy, private.earlier_comment_versions(target_comment_id),
          title_copy, report_reason, nullif(btrim(report_details), ''))
  ON CONFLICT (comment_id, reporter_id) WHERE status = 'open' DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.report_comment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_comment(uuid, text, text) TO authenticated;

-- The result has two new columns, so the function has to be made again.
DROP FUNCTION public.admin_list_comment_reports(boolean);
CREATE FUNCTION public.admin_list_comment_reports(show_resolved boolean DEFAULT false)
RETURNS TABLE (
  id uuid, comment_id uuid, comment_body text, room_title text, reason text, details text,
  status text, created_at timestamptz, reported_username text, reporter_username text,
  earlier_versions text[], current_body text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT q.id, q.comment_id, q.comment_body, q.room_title, q.reason, q.details,
           q.status, q.created_at, author.username, reporter.username,
           q.earlier_versions, c.body
    FROM public.comment_reports q
    LEFT JOIN public.comments c ON c.id = q.comment_id
    LEFT JOIN public.profiles author ON author.id = q.reported_user_id
    LEFT JOIN public.profiles reporter ON reporter.id = q.reporter_id
    WHERE (q.status <> 'open') = show_resolved
    ORDER BY CASE WHEN show_resolved THEN q.resolved_at END DESC, q.created_at
    LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_comment_reports(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_comment_reports(boolean) TO authenticated;

COMMIT;
