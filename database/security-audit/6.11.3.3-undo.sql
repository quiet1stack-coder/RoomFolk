-- RoomFolk 6.11.3.3: restore the furniture-tag access found on 2027-01-02
BEGIN;
ALTER TABLE public.product_tags
  DROP CONSTRAINT product_tags_name_length,
  DROP CONSTRAINT product_tags_retailer_length,
  DROP CONSTRAINT product_tags_url_web_only;
ALTER POLICY "read own or public room tags" ON public.product_tags TO public;
GRANT ALL ON public.product_tags TO anon, authenticated;
COMMIT;
