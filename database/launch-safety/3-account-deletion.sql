-- RoomFolk launch safety, script 3: let account deletion remove a person's furniture tags.
-- profiles and rooms already follow the account; product_tags.owner_id did not.
-- Undo: 3-undo.sql
BEGIN;
ALTER TABLE public.product_tags DROP CONSTRAINT product_tags_owner_id_fkey;
ALTER TABLE public.product_tags ADD CONSTRAINT product_tags_owner_id_fkey
  FOREIGN KEY (owner_id) REFERENCES auth.users (id) ON DELETE CASCADE;
COMMIT;
