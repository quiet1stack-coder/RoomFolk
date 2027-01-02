-- RoomFolk 6.11.3.3: tighten access to public.product_tags (signed-in only) and enforce the app's input rules
BEGIN;
ALTER POLICY "read own or public room tags" ON public.product_tags TO authenticated;
REVOKE ALL ON public.product_tags FROM PUBLIC, anon, authenticated;
GRANT SELECT, DELETE ON public.product_tags TO authenticated;
GRANT INSERT (room_id, owner_id, x_pct, y_pct, name, retailer, product_url) ON public.product_tags TO authenticated;
GRANT UPDATE (x_pct, y_pct, name, retailer, product_url) ON public.product_tags TO authenticated;
ALTER TABLE public.product_tags
  ADD CONSTRAINT product_tags_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 100),
  ADD CONSTRAINT product_tags_retailer_length CHECK (char_length(retailer) <= 100),
  ADD CONSTRAINT product_tags_url_web_only CHECK (product_url ~* '^https?://' AND char_length(product_url) <= 2048);
COMMIT;
