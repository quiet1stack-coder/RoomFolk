-- RoomFolk 7.2: make comments and follows respect blocks
-- Run this only after BOTH of these have been run:
--   1. 7.2-saves-follows-comments.sql
--   2. the blocking script (creates user_blocks and private.is_blocked_between)
-- It adds rules only. Adding it also removes follows between people who have
-- already blocked each other.
-- Undo: 7.2-blocks-join-undo.sql
BEGIN;

-- Restrictive policies are an extra condition on top of the normal ones.
-- People who blocked each other don't see each other's comments. A room owner
-- still sees every comment on their own room, so they can delete it.
CREATE POLICY "hide comments between blocked people" ON public.comments
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (
    NOT private.is_blocked_between(author_id)
    OR EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id AND r.owner_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "no comments on rooms of blocked people" ON public.comments
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id
        AND NOT private.is_blocked_between(r.owner_id)
    )
  );

CREATE POLICY "no follows between blocked people" ON public.follows
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (NOT private.is_blocked_between(creator_id));

-- Blocking someone ends any follow in either direction.
CREATE FUNCTION private.remove_follows_on_block() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.follows f
  WHERE (f.follower_id = NEW.blocker_id AND f.creator_id = NEW.blocked_id)
     OR (f.follower_id = NEW.blocked_id AND f.creator_id = NEW.blocker_id);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.remove_follows_on_block() FROM PUBLIC;

CREATE TRIGGER remove_follows_on_block
  AFTER INSERT ON public.user_blocks
  FOR EACH ROW EXECUTE FUNCTION private.remove_follows_on_block();

DELETE FROM public.follows f
USING public.user_blocks b
WHERE (f.follower_id = b.blocker_id AND f.creator_id = b.blocked_id)
   OR (f.follower_id = b.blocked_id AND f.creator_id = b.blocker_id);

COMMIT;
