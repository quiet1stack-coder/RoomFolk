-- Make one RoomFolk account an admin. Replace the username, then run.
-- It should return one row. No rows means the username was not found (or is already an admin).
INSERT INTO public.app_admins (user_id)
SELECT id FROM public.profiles WHERE username = 'REPLACE_WITH_USERNAME'
ON CONFLICT DO NOTHING
RETURNING user_id;

-- To remove an admin later:
-- DELETE FROM public.app_admins WHERE user_id = (SELECT id FROM public.profiles WHERE username = 'REPLACE_WITH_USERNAME');
