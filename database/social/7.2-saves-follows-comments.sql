-- RoomFolk 7.2: saved rooms, follows and comments
-- Run once in the Supabase SQL Editor for RoomFolk Dev.
-- It only adds three new tables. It does not change existing tables or data.
-- If any line fails, nothing is applied.
-- Undo: 7.2-saves-follows-comments-undo.sql
BEGIN;

-- Saved rooms: only you can see what you saved.
CREATE TABLE public.saved_rooms (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, room_id)
);
CREATE INDEX saved_rooms_room_id_idx ON public.saved_rooms (room_id);
ALTER TABLE public.saved_rooms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read own saves" ON public.saved_rooms
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "save published rooms" ON public.saved_rooms
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = saved_rooms.room_id AND r.is_public
    )
  );

CREATE POLICY "remove own saves" ON public.saved_rooms
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- Follows: only you can see who you follow.
CREATE TABLE public.follows (
  follower_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  creator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, creator_id),
  CONSTRAINT follows_not_yourself CHECK (follower_id <> creator_id)
);
CREATE INDEX follows_creator_id_idx ON public.follows (creator_id);
ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read own follows" ON public.follows
  FOR SELECT TO authenticated
  USING (follower_id = (SELECT auth.uid()));

CREATE POLICY "follow creators" ON public.follows
  FOR INSERT TO authenticated
  WITH CHECK (
    follower_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = follows.creator_id
    )
  );

CREATE POLICY "unfollow creators" ON public.follows
  FOR DELETE TO authenticated
  USING (follower_id = (SELECT auth.uid()));

-- Comments: readable while the room is published. When a room is unpublished,
-- only the room's owner sees all of them, and authors still see their own.
CREATE TABLE public.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  author_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT comments_body_length
    CHECK (body ~ '[^[:space:]]' AND char_length(body) <= 1000)
);
CREATE INDEX comments_room_id_created_at_idx ON public.comments (room_id, created_at DESC);
CREATE INDEX comments_author_id_idx ON public.comments (author_id);
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "read comments on visible rooms" ON public.comments
  FOR SELECT TO authenticated
  USING (
    author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id
        AND (r.is_public OR r.owner_id = (SELECT auth.uid()))
    )
  );

CREATE POLICY "comment on published rooms" ON public.comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id AND r.is_public
    )
  );

CREATE POLICY "delete own comments or comments on own rooms" ON public.comments
  FOR DELETE TO authenticated
  USING (
    author_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.rooms r
      WHERE r.id = comments.room_id AND r.owner_id = (SELECT auth.uid())
    )
  );

-- Signed-out visitors get nothing. Signed-in users can add, read and delete.
-- User, id and date columns are filled in by the database and can't be sent.
REVOKE ALL ON public.saved_rooms, public.follows, public.comments
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.saved_rooms, public.follows, public.comments
  TO authenticated;
GRANT INSERT (room_id) ON public.saved_rooms TO authenticated;
GRANT INSERT (creator_id) ON public.follows TO authenticated;
GRANT INSERT (room_id, body) ON public.comments TO authenticated;

COMMIT;
