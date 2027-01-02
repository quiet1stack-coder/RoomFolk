-- RoomFolk 6.11.3.4: signed-in only, least-privilege profiles, with the app's rules enforced
BEGIN;
ALTER POLICY "read profiles" ON public.profiles TO authenticated;
REVOKE ALL ON public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;
GRANT INSERT (id, username, bio) ON public.profiles TO authenticated;
GRANT UPDATE (username, bio) ON public.profiles TO authenticated;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_username_format CHECK (username ~ '^[A-Za-z0-9_]{3,30}$'),
  ADD CONSTRAINT profiles_bio_length CHECK (char_length(bio) <= 300);
-- Stops "RoomFolk" and "roomfolk" belonging to two different people
CREATE UNIQUE INDEX profiles_username_lower_key ON public.profiles (lower(username));
-- The room title rule was also only checked in the app
ALTER TABLE public.rooms
  ADD CONSTRAINT rooms_title_length CHECK (char_length(btrim(title)) BETWEEN 3 AND 100),
  ADD CONSTRAINT rooms_category_length CHECK (char_length(btrim(category)) BETWEEN 1 AND 50);
COMMIT;
