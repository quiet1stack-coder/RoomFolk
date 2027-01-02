-- RoomFolk 7.1: search, and the Following feed
-- Run once in the Supabase SQL Editor for RoomFolk Dev, after database/security-audit,
-- database/social and database/launch-safety.
-- It only adds five read-only functions. It does not change any table, rule or data.
-- If any line fails, nothing is applied.
-- Undo: 7.1-feed-search-undo.sql
--
-- Why SQL injection can't happen here: the search text arrives as a value, is
-- only ever compared with other text, and is never joined into an SQL command.
-- The functions are SECURITY INVOKER, so every existing access rule (private
-- rooms, hidden rooms, blocks) still applies to the person searching.
BEGIN;

-- True when every word of the search appears somewhere in the text.
-- Only the first 100 characters count. % and _ are ordinary characters here.
CREATE FUNCTION public.matches_search(content text, search_text text) RETURNS boolean
LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT coalesce(left(search_text, 100) ~ '[^[:space:]]', false)
    AND NOT EXISTS (
      SELECT 1
      FROM regexp_split_to_table(lower(left(search_text, 100)), '[[:space:]]+') AS word
      WHERE position(word IN lower(content)) = 0
    );
$$;

-- Published rooms, by title, category, creator, or the furniture in them.
CREATE FUNCTION public.search_rooms(search_text text) RETURNS SETOF public.rooms
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT r.*
  FROM public.rooms r
  LEFT JOIN public.profiles p ON p.id = r.owner_id
  WHERE r.is_public AND NOT r.hidden_by_admin
    AND public.matches_search(
      concat_ws(' ', r.title, r.category, p.username, (
        SELECT string_agg(concat_ws(' ', t.name, t.retailer), ' ')
        FROM public.product_tags t
        WHERE t.room_id = r.id
      )),
      search_text
    );
$$;

-- Furniture tagged in published rooms, by name or retailer.
CREATE FUNCTION public.search_items(search_text text) RETURNS SETOF public.product_tags
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT t.*
  FROM public.product_tags t
  JOIN public.rooms r ON r.id = t.room_id
  WHERE r.is_public AND NOT r.hidden_by_admin
    AND public.matches_search(concat_ws(' ', t.name, t.retailer), search_text);
$$;

-- Creators, by username or biography, leaving out anyone blocked either way.
CREATE FUNCTION public.search_creators(search_text text) RETURNS SETOF public.profiles
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT p.*
  FROM public.profiles p
  WHERE public.matches_search(concat_ws(' ', p.username, p.bio), search_text)
    AND NOT private.is_blocked_between(p.id);
$$;

-- Published rooms from the creators you follow.
CREATE FUNCTION public.followed_rooms() RETURNS SETOF public.rooms
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT r.*
  FROM public.rooms r
  JOIN public.follows f ON f.creator_id = r.owner_id
  WHERE f.follower_id = (SELECT auth.uid())
    AND r.is_public AND NOT r.hidden_by_admin;
$$;

-- Signed-in people only.
REVOKE ALL ON FUNCTION
  public.matches_search(text, text), public.search_rooms(text), public.search_items(text),
  public.search_creators(text), public.followed_rooms()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.matches_search(text, text), public.search_rooms(text), public.search_items(text),
  public.search_creators(text), public.followed_rooms()
  TO authenticated;

COMMIT;
