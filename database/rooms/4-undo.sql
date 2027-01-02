-- Undo rooms script 4. It deletes no data, but Edit Room stops saving in the app.
BEGIN;
DROP FUNCTION public.update_room(uuid, text, text, text[], text[], jsonb);
COMMIT;
