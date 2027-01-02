-- RoomFolk 7.2: likes on rooms, and notifications inside the app
-- Run once in the Supabase SQL Editor for RoomFolk Dev, after
-- 7.2-followers-and-edits.sql and database/launch-safety/5-suspend-accounts.sql.
-- It only adds tables, rules and functions, and deletes no data.
-- If any line fails, nothing is applied.
-- Undo: 7.2-likes-and-notifications-undo.sql
BEGIN;

-- ---------------------------------------------------------------- Likes
-- Everyone sees how many likes a room has. Only you can see which rooms you liked.
CREATE TABLE public.room_likes (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users (id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_id)
);
CREATE INDEX room_likes_room_id_idx ON public.room_likes (room_id);
ALTER TABLE public.room_likes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.room_likes FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.room_likes TO authenticated;
GRANT INSERT (room_id) ON public.room_likes TO authenticated;

CREATE POLICY "read own likes" ON public.room_likes
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Not your own rooms, and the rules on rooms already rule out hidden and blocked ones.
CREATE POLICY "like other people's published rooms" ON public.room_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = room_likes.room_id AND r.is_public
        AND r.owner_id <> (SELECT auth.uid())
    )
  );

CREATE POLICY "remove own likes" ON public.room_likes
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- A suspended person can't like anything.
CREATE TRIGGER refuse_when_suspended
  BEFORE INSERT OR UPDATE ON public.room_likes
  FOR EACH ROW EXECUTE FUNCTION private.refuse_when_suspended();

-- The app reads this like a column of rooms: select=title,like_count
-- It looks the room up again, so it can't be used to ask about a private room.
-- Likes from suspended people don't count.
CREATE FUNCTION public.like_count(room public.rooms) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT count(l.user_id)::integer
  FROM public.rooms r
  JOIN public.room_likes l ON l.room_id = r.id
  WHERE r.id = room.id
    AND NOT private.is_suspended(l.user_id)
    AND (r.owner_id = (SELECT auth.uid())
      OR (r.is_public AND NOT r.hidden_by_admin
        AND NOT private.is_blocked_between(r.owner_id)
        AND NOT private.is_suspended(r.owner_id)));
$$;
REVOKE ALL ON FUNCTION public.like_count(public.rooms) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.like_count(public.rooms) TO authenticated;

-- Blocking someone takes back the likes between you.
CREATE FUNCTION private.remove_likes_on_block() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.room_likes l
  USING public.rooms r
  WHERE r.id = l.room_id
    AND ((l.user_id = NEW.blocker_id AND r.owner_id = NEW.blocked_id)
      OR (l.user_id = NEW.blocked_id AND r.owner_id = NEW.blocker_id));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.remove_likes_on_block() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER remove_likes_on_block
  AFTER INSERT ON public.user_blocks
  FOR EACH ROW EXECUTE FUNCTION private.remove_likes_on_block();

-- ---------------------------------------------------------------- Notifications
-- Nothing is copied: notifications are read from follows and comments, so one
-- goes away when the follow or comment does. Only the time you last looked is stored.
CREATE TABLE public.notification_seen (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  seen_at timestamptz NOT NULL
);
ALTER TABLE public.notification_seen ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.notification_seen FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.notification_seen TO authenticated;
CREATE POLICY "read own seen time" ON public.notification_seen
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- The newest 50: who followed you, and who commented on your published rooms.
-- Leaves out your own comments, blocked or suspended people, and hidden or unpublished rooms.
-- SECURITY INVOKER, so every other access rule still applies too.
CREATE FUNCTION public.my_notifications()
RETURNS TABLE (
  kind text, actor_id uuid, actor_name text, room_id uuid, room_title text,
  comment_id uuid, comment_body text, created_at timestamptz, is_new boolean
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT n.kind, n.actor_id, p.username, n.room_id, n.room_title,
         n.comment_id, n.comment_body, n.created_at,
         n.created_at > coalesce(
           (SELECT s.seen_at FROM public.notification_seen s WHERE s.user_id = (SELECT auth.uid())),
           '-infinity')
  FROM (
    SELECT 'follow' AS kind, f.follower_id AS actor_id, NULL::uuid AS room_id,
           NULL::text AS room_title, NULL::uuid AS comment_id,
           NULL::text AS comment_body, f.created_at
    FROM public.follows f
    WHERE f.creator_id = (SELECT auth.uid())
    UNION ALL
    SELECT 'comment', c.author_id, r.id, r.title, c.id, c.body, c.created_at
    FROM public.rooms r
    JOIN public.comments c ON c.room_id = r.id
    WHERE r.owner_id = (SELECT auth.uid())
      AND r.is_public AND NOT r.hidden_by_admin
      AND c.author_id <> (SELECT auth.uid())
  ) n
  LEFT JOIN public.profiles p ON p.id = n.actor_id
  WHERE NOT private.is_blocked_between(n.actor_id)
    AND NOT private.is_suspended(n.actor_id)
  ORDER BY n.created_at DESC, n.comment_id
  LIMIT 50;
$$;

-- At most 50, because that is all the list shows.
CREATE FUNCTION public.new_notification_count() RETURNS integer
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT count(*)::integer FROM public.my_notifications() n WHERE n.is_new;
$$;

-- The app sends the time of the newest notification it showed, so one that
-- arrives in the meantime still counts as new. It never moves backwards.
CREATE FUNCTION public.mark_notifications_seen(up_to timestamptz) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO public.notification_seen AS s (user_id, seen_at)
  SELECT auth.uid(), least(up_to, now())
  WHERE auth.uid() IS NOT NULL AND up_to IS NOT NULL
  ON CONFLICT (user_id) DO UPDATE SET seen_at = greatest(s.seen_at, excluded.seen_at);
$$;

REVOKE ALL ON FUNCTION public.my_notifications(), public.new_notification_count(),
  public.mark_notifications_seen(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_notifications(), public.new_notification_count(),
  public.mark_notifications_seen(timestamptz) TO authenticated;

COMMIT;
