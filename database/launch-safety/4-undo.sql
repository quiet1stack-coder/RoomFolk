-- Undo launch safety script 4. This permanently deletes all comment reports.
-- Comments an admin has deleted do not come back.
BEGIN;
DROP FUNCTION public.admin_review_comment_report(uuid, text);
DROP FUNCTION public.admin_list_comment_reports(boolean);
DROP FUNCTION public.report_comment(uuid, text, text);
DROP TABLE public.comment_reports;
COMMIT;
