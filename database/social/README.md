# Saved rooms, follows and comments SQL (guide step 7.2)

Run these in the Supabase SQL Editor, in this order. Each one applies completely or not at all.

| File | What it does | Status |
| --- | --- | --- |
| `7.2-saves-follows-comments.sql` | Adds the `saved_rooms`, `follows` and `comments` tables with their access rules | Applied to RoomFolk Dev 2027-01-02 |
| `7.2-blocks-join.sql` | Makes comments and follows respect blocks. Needs the blocking script first | Not applied yet |

Each has a matching `undo` file. Undoing the first one permanently deletes every save, follow and comment.
If both were run, undo `7.2-blocks-join.sql` first.
