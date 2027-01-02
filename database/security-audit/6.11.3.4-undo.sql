BEGIN;
ALTER TABLE public.rooms DROP CONSTRAINT rooms_title_length, DROP CONSTRAINT rooms_category_length;
DROP INDEX public.profiles_username_lower_key;
ALTER TABLE public.profiles DROP CONSTRAINT profiles_username_format, DROP CONSTRAINT profiles_bio_length;
ALTER POLICY "read profiles" ON public.profiles TO public;
GRANT ALL ON public.profiles TO anon, authenticated;
COMMIT;
