-- RoomFolk: profile pictures
-- Run once in the Supabase SQL Editor for RoomFolk Dev, after database/security-audit
-- and database/launch-safety/1-reports-blocks-review.sql.
-- It deletes no data. If any line fails, nothing is applied.
-- Undo: profile-pictures-undo.sql
--
-- Pictures live in the existing private room-photos bucket, at
--   {user id}/avatar/{random id}.jpg
-- so the existing rules already let people upload and delete only their own, and
-- account deletion already removes them with the rest of that person's folder.
BEGIN;

-- Which picture each person is using now. It must be in their own avatar folder.
ALTER TABLE public.profiles
  ADD COLUMN avatar_path text UNIQUE,
  ADD CONSTRAINT profiles_avatar_path_own CHECK (
    avatar_path ~ ('^' || id::text || '/avatar/[0-9a-f-]{36}\.jpg$')
  );

-- Which rows people may change is unchanged: only their own profile.
GRANT UPDATE (avatar_path) ON public.profiles TO authenticated;

-- Signed-in people can open a picture only while someone is using it, and not
-- when either person has blocked the other.
CREATE POLICY "RoomFolk users view profile pictures" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'room-photos'
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.avatar_path = storage.objects.name
        AND p.id::text = storage.objects.owner_id
        AND NOT private.is_blocked_between(p.id)
    )
  );

COMMIT;
