-- Undo launch safety script 3: back to the original rule on product_tags.owner_id
BEGIN;
ALTER TABLE public.product_tags DROP CONSTRAINT product_tags_owner_id_fkey;
ALTER TABLE public.product_tags ADD CONSTRAINT product_tags_owner_id_fkey
  FOREIGN KEY (owner_id) REFERENCES auth.users (id);
COMMIT;
