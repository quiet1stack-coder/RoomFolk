-- RoomFolk 6.11.3.2: tighten access to public.rooms (signed-in browsing only)
BEGIN;
ALTER POLICY "read own or public rooms" ON public.rooms TO authenticated;
REVOKE ALL ON public.rooms FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.rooms TO authenticated;
GRANT INSERT (owner_id, title, category, photo_path) ON public.rooms TO authenticated;
GRANT UPDATE (title, category, photo_path, is_public) ON public.rooms TO authenticated;
COMMIT;
