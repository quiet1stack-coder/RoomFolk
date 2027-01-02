-- Undo rooms script 3. It deletes no data, but Create Room stops working in the app.
BEGIN;
DROP FUNCTION public.create_room(text, text, text[], jsonb, boolean);
COMMIT;
