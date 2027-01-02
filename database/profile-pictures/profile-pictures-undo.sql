-- Undo RoomFolk profile pictures.
-- This forgets which picture each person chose. The picture files stay in Storage,
-- where only their owners can open them. Merge the app change back out first,
-- because the app reads this column.
BEGIN;
DROP POLICY "RoomFolk users view profile pictures" ON storage.objects;
ALTER TABLE public.profiles DROP COLUMN avatar_path;
COMMIT;
