-- RoomFolk rooms, script 3: save a new room with its photos and furniture tags in one step
-- Run after 2-several-photos.sql. It only adds one function and changes no data.
-- If any line fails, nothing is applied.
-- Undo: 3-undo.sql
BEGIN;

-- Everything is saved, or nothing is. SECURITY INVOKER means the function can only do what
-- the signed-in person may already do, so every existing rule and limit still applies.
--
-- photo_paths: the uploaded files, in order. The first is the one people see first.
-- tags: a JSON list of {photo, x_pct, y_pct, name, retailer, product_url}, where photo is
-- the photo's place in photo_paths, counted from 1.
CREATE FUNCTION public.create_room(
  title text, category text, photo_paths text[], tags jsonb DEFAULT '[]', publish boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  new_room uuid;
  photo_ids uuid[] := ARRAY[NULL::uuid];  -- The first photo has no row of its own.
  new_photo uuid;
  tag record;
BEGIN
  IF coalesce(cardinality(photo_paths), 0) = 0 OR array_position(photo_paths, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'A room needs a photo.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.rooms (owner_id, title, category, photo_path)
  VALUES (me, create_room.title, create_room.category, photo_paths[1])
  RETURNING id INTO new_room;

  FOR i IN 2 .. cardinality(photo_paths) LOOP
    INSERT INTO public.room_photos (room_id, photo_path) VALUES (new_room, photo_paths[i])
    RETURNING id INTO new_photo;
    photo_ids := photo_ids || new_photo;
  END LOOP;

  FOR tag IN
    SELECT * FROM jsonb_to_recordset(tags)
      AS t (photo integer, x_pct numeric, y_pct numeric, name text, retailer text, product_url text)
  LOOP
    -- A wrong number must not quietly put the marker on the first photo.
    IF tag.photo IS NULL OR tag.photo NOT BETWEEN 1 AND cardinality(photo_paths) THEN
      RAISE EXCEPTION 'A furniture tag has no photo.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.product_tags (room_id, owner_id, photo_id, x_pct, y_pct, name, retailer, product_url)
    VALUES (new_room, me, photo_ids[tag.photo], tag.x_pct, tag.y_pct, tag.name, tag.retailer, tag.product_url);
  END LOOP;

  IF publish THEN
    UPDATE public.rooms r SET is_public = true WHERE r.id = new_room;
  END IF;

  RETURN new_room;
END;
$$;
REVOKE ALL ON FUNCTION public.create_room(text, text, text[], jsonb, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_room(text, text, text[], jsonb, boolean) TO authenticated;

COMMIT;
