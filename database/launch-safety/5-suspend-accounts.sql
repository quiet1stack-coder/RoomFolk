-- RoomFolk launch safety, script 5: suspend an account, and lift the suspension
-- Run after scripts 1 and 4 and database/social/7.2-followers-and-edits.sql.
-- It deletes nothing. Undo: 5-undo.sql
BEGIN;

-- One row per suspension. Lifting one fills in lifted_at, so the history stays.
CREATE TABLE public.account_suspensions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reason text NOT NULL CONSTRAINT account_suspensions_reason_length
    CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  suspended_at timestamptz NOT NULL DEFAULT now(),
  suspended_by uuid REFERENCES auth.users (id) ON DELETE SET NULL,
  lifted_at timestamptz,
  lifted_by uuid REFERENCES auth.users (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX account_suspensions_one_active ON public.account_suspensions (user_id) WHERE lifted_at IS NULL;
ALTER TABLE public.account_suspensions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_suspensions FROM PUBLIC, anon, authenticated;

-- People can read why they are suspended, but not which admin did it.
GRANT SELECT (user_id, reason, suspended_at, lifted_at) ON public.account_suspensions TO authenticated;
CREATE POLICY "read own suspensions" ON public.account_suspensions
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION private.is_suspended(target_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.account_suspensions s
    WHERE s.user_id = target_user AND s.lifted_at IS NULL
  );
$$;
REVOKE ALL ON FUNCTION private.is_suspended(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_suspended(uuid) TO authenticated;

-- ---------------------------------------------------------------- No posting while suspended
-- Deleting is still allowed. The app recognises the code RF001.
CREATE FUNCTION private.refuse_when_suspended() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF private.is_suspended(auth.uid()) THEN
    RAISE EXCEPTION 'Your account is suspended.' USING ERRCODE = 'RF001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.refuse_when_suspended() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.rooms
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();
CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.product_tags
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();
CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.comments
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();
CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.follows
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();
CREATE TRIGGER refuse_when_suspended BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();

-- Covers every storage bucket, including ones added later.
CREATE POLICY "no uploads while suspended" ON storage.objects
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT private.is_suspended((SELECT auth.uid())));
CREATE POLICY "no file changes while suspended" ON storage.objects
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (NOT private.is_suspended((SELECT auth.uid())));

-- ---------------------------------------------------------------- Hidden while suspended
-- The person still sees their own things. Photos and furniture tags follow the room.
CREATE POLICY "hide rooms of suspended people" ON public.rooms
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()) OR NOT private.is_suspended(owner_id));
CREATE POLICY "hide comments of suspended people" ON public.comments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (author_id = (SELECT auth.uid()) OR NOT private.is_suspended(author_id));
CREATE POLICY "hide profiles of suspended people" ON public.profiles
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR NOT private.is_suspended(id));

-- ---------------------------------------------------------------- Admin controls
-- Works from a room report or a comment report.
CREATE FUNCTION public.admin_suspend_reported(report_id uuid, suspend_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  target uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  SELECT coalesce(
    (SELECT r.reported_user_id FROM public.room_reports r WHERE r.id = report_id),
    (SELECT c.reported_user_id FROM public.comment_reports c WHERE c.id = report_id)
  ) INTO target;

  IF target IS NULL THEN
    RAISE EXCEPTION 'This account no longer exists.';
  END IF;
  -- Covers the admin's own account too, so nobody can lock the admins out.
  IF EXISTS (SELECT 1 FROM public.app_admins a WHERE a.user_id = target) THEN
    RAISE EXCEPTION 'An admin account can''t be suspended.';
  END IF;
  IF char_length(btrim(coalesce(suspend_reason, ''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Please give a reason of 3 to 500 characters.';
  END IF;

  INSERT INTO public.account_suspensions (user_id, reason, suspended_by)
  VALUES (target, btrim(suspend_reason), auth.uid())
  ON CONFLICT (user_id) WHERE lifted_at IS NULL DO NOTHING;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This account is already suspended.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_suspend_reported(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_suspend_reported(uuid, text) TO authenticated;

CREATE FUNCTION public.admin_list_suspensions()
RETURNS TABLE (id uuid, username text, reason text, suspended_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT s.id, p.username, s.reason, s.suspended_at
    FROM public.account_suspensions s
    LEFT JOIN public.profiles p ON p.id = s.user_id
    WHERE s.lifted_at IS NULL
    ORDER BY s.suspended_at DESC;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_list_suspensions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_suspensions() TO authenticated;

CREATE FUNCTION public.admin_lift_suspension(suspension_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
  END IF;
  UPDATE public.account_suspensions s
  SET lifted_at = now(), lifted_by = auth.uid()
  WHERE s.id = suspension_id AND s.lifted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This suspension has already been lifted.';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_lift_suspension(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_lift_suspension(uuid) TO authenticated;

COMMIT;
