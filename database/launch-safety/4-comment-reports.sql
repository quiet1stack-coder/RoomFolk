-- RoomFolk launch safety, script 4: report a comment, and let admins review it
-- Run after 1-reports-blocks-review.sql and database/social/7.2-saves-follows-comments.sql.
-- It only adds a new table and functions. Undo: 4-undo.sql
BEGIN;

-- The comment is copied so a report still makes sense if it is deleted.
CREATE TABLE public.comment_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  comment_id uuid REFERENCES public.comments (id) ON DELETE SET NULL,
  reported_user_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  reporter_id uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  comment_body text NOT NULL,
  room_title text NOT NULL,
  reason text NOT NULL CONSTRAINT comment_reports_reason CHECK (
    reason IN ('inappropriate', 'private_information', 'spam_or_bad_link', 'harassment', 'other')
  ),
  details text CONSTRAINT comment_reports_details_length CHECK (char_length(details) <= 1000),
  status text NOT NULL DEFAULT 'open' CONSTRAINT comment_reports_status CHECK (
    status IN ('open', 'dismissed', 'comment_deleted')
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX comment_reports_one_open_each ON public.comment_reports (comment_id, reporter_id) WHERE status = 'open';
CREATE INDEX comment_reports_queue_idx ON public.comment_reports (status, created_at);
CREATE INDEX comment_reports_reporter_idx ON public.comment_reports (reporter_id, created_at);
ALTER TABLE public.comment_reports ENABLE ROW LEVEL SECURITY;
-- No direct access at all: everything goes through the functions below.
REVOKE ALL ON public.comment_reports FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.report_comment(target_comment_id uuid, report_reason text, report_details text DEFAULT NULL)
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

-- decision: 'dismiss' closes this report; 'delete_comment' deletes the comment for good
-- and closes all its open reports. The copy in the report is kept.
CREATE FUNCTION public.admin_review_comment_report(report_id uuid, decision text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  target uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  SELECT q.comment_id INTO target FROM public.comment_reports q WHERE q.id = report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report not found.';
  END IF;

  IF decision = 'dismiss' THEN
    UPDATE public.comment_reports q
    SET status = 'dismissed', resolved_at = now(), resolved_by = auth.uid()
    WHERE q.id = report_id AND q.status = 'open';
  ELSIF decision = 'delete_comment' THEN
    IF target IS NULL THEN
      RAISE EXCEPTION 'This comment has already been deleted.';
    END IF;
    UPDATE public.comment_reports q
    SET status = 'comment_deleted', resolved_at = now(), resolved_by = auth.uid()
    WHERE q.comment_id = target AND (q.status = 'open' OR q.id = report_id);
    DELETE FROM public.comments c WHERE c.id = target;
  ELSE
    RAISE EXCEPTION 'Unknown decision.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_review_comment_report(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_comment_report(uuid, text) TO authenticated;

COMMIT;
