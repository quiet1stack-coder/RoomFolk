-- RoomFolk 7.2 undo: stop comments and follows from respecting blocks
-- Follows that were removed by a block are not restored.
-- Run this before undoing either of the scripts it joins.
BEGIN;
DROP TRIGGER remove_follows_on_block ON public.user_blocks;
DROP FUNCTION private.remove_follows_on_block();
DROP POLICY "no follows between blocked people" ON public.follows;
DROP POLICY "no comments on rooms of blocked people" ON public.comments;
DROP POLICY "hide comments between blocked people" ON public.comments;
COMMIT;
