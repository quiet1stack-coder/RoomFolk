-- RoomFolk rooms, script 4: save every change to a room in one step
-- Run after 3-create-room.sql. It only adds one function and changes no data.
-- If any line fails, nothing is applied.
-- Undo: 4-undo.sql
BEGIN;

-- Everything is saved, or nothing is. SECURITY INVOKER means the function can only do what
-- the signed-in person may already do, so every existing rule and limit still applies.
--
-- previous_paths: the room's photos when editing began. If they have changed since, in
--   another tab for example, nothing is saved, because a listed file may be gone.
-- photo_paths and tags: as in create_room. They replace the room's photos and tags.
-- Whether the room is published doesn't change.
CREATE FUNCTION public.update_room(
  target_room_id uuid, title text, category text,
  previous_paths text[], photo_paths text[], tags jsonb
) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  me uuid := auth.uid();
  current_paths text[];
  photo_ids uuid[] := ARRAY[NULL::uuid];  -- The first photo has no row of its own.
  new_photo uuid;
  tag record;
BEGIN
  IF coalesce(cardinality(photo_paths), 0) = 0 OR array_position(photo_paths, NULL) IS NOT NULL THEN
    RAISE EXCEPTION 'A room needs a photo.' USING ERRCODE = '22023';
  END IF;

  -- Two saves at once wait for each other.
  SELECT ARRAY[r.photo_path] INTO current_paths
  FROM public.rooms r WHERE r.id = target_room_id AND r.owner_id = me FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This room is no longer there.' USING ERRCODE = 'RF002';
  END IF;
  current_paths := current_paths || ARRAY(
    SELECT p.photo_path FROM public.room_photos p
    WHERE p.room_id = target_room_id ORDER BY p.added_order
  );
  IF current_paths IS DISTINCT FROM previous_paths THEN
    RAISE EXCEPTION 'This room was changed somewhere else.' USING ERRCODE = 'RF003';
  END IF;

  UPDATE public.rooms r
  SET title = update_room.title, category = update_room.category, photo_path = photo_paths[1]
  WHERE r.id = target_room_id;

  -- Files that are no longer used are listed for clean-up by the triggers in scripts 1 and 2.
  DELETE FROM public.product_tags t WHERE t.room_id = target_room_id;
  DELETE FROM public.room_photos p WHERE p.room_id = target_room_id;

  FOR i IN 2 .. cardinality(photo_paths) LOOP
    INSERT INTO public.room_photos (room_id, photo_path) VALUES (target_room_id, photo_paths[i])
    RETURNING id INTO new_photo;
    photo_ids := photo_ids || new_photo;
  END LOOP;

  FOR tag IN
    SELECT * FROM jsonb_to_recordset(tags)
      AS t (photo integer, x_pct numeric, y_pct numeric, name text, retailer text, product_url text)
  LOOP
    IF tag.photo IS NULL OR tag.photo NOT BETWEEN 1 AND cardinality(photo_paths) THEN
      RAISE EXCEPTION 'A furniture tag has no photo.' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.product_tags (room_id, owner_id, photo_id, x_pct, y_pct, name, retailer, product_url)
    VALUES (target_room_id, me, photo_ids[tag.photo], tag.x_pct, tag.y_pct, tag.name, tag.retailer, tag.product_url);
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.update_room(uuid, text, text, text[], text[], jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_room(uuid, text, text, text[], text[], jsonb) TO authenticated;

COMMIT;
