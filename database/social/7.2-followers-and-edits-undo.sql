-- RoomFolk 7.2 undo: hide followers from creators, and turn off comment editing
-- WARNING: this permanently deletes the earlier wording of edited comments and
-- the dates they were edited. Comments keep their latest text, and no comment,
-- follow or report is deleted.
-- Run this before undoing any script it builds on.
BEGIN;
DROP POLICY "read own followers" ON public.follows;
DROP POLICY "edit own comments on published rooms" ON public.comments;
REVOKE UPDATE (body) ON public.comments FROM authenticated;
DROP TRIGGER keep_comment_version ON public.comments;
DROP FUNCTION private.keep_comment_version();

-- Put back the report functions from 4-comment-reports.sql.
DROP FUNCTION public.admin_list_comment_reports(boolean);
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

  INSERT INTO public.comment_reports (comment_id, reported_user_id, reporter_id, comment_body, room_title, reason, details)
  VALUES (target_comment_id, author, me, body_copy, title_copy, report_reason, nullif(btrim(report_details), ''))
  ON CONFLICT (comment_id, reporter_id) WHERE status = 'open' DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.report_comment(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_comment(uuid, text, text) TO authenticated;

CREATE FUNCTION public.admin_list_comment_reports(show_resolved boolean DEFAULT false)
RETURNS TABLE (
  id uuid, comment_id uuid, comment_body text, room_title text, reason text, details text,
  status text, created_at timestamptz, reported_username text, reporter_username text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT q.id, q.comment_id, q.comment_body, q.room_title, q.reason, q.details,
           q.status, q.created_at, author.username, reporter.username
    FROM public.comment_reports q
    LEFT JOIN public.profiles author ON author.id = q.reported_user_id
    LEFT JOIN public.profiles reporter ON reporter.id = q.reporter_id
    WHERE (q.status <> 'open') = show_resolved
    ORDER BY CASE WHEN show_resolved THEN q.resolved_at END DESC, q.created_at
    LIMIT 100;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_comment_reports(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_comment_reports(boolean) TO authenticated;

DROP FUNCTION private.earlier_comment_versions(uuid);
DROP TABLE private.comment_versions;
ALTER TABLE public.comment_reports DROP COLUMN earlier_versions;
ALTER TABLE public.comments DROP COLUMN edited_at;
COMMIT;
