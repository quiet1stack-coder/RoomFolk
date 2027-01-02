-- RoomFolk 6.11.3.2: restore the access found on 2027-01-02
BEGIN;
ALTER POLICY "read own or public rooms" ON public.rooms TO public;
GRANT ALL ON public.rooms TO anon, authenticated;
COMMIT;
