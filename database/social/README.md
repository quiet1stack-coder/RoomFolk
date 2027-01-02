# Saved rooms, follows and comments SQL (guide step 7.2)

Run these in the Supabase SQL Editor, in this order. Each one applies completely or not at all.

| File | What it does | Status |
| --- | --- | --- |
| `7.2-saves-follows-comments.sql` | Adds the `saved_rooms`, `follows` and `comments` tables with their access rules | Applied to RoomFolk Dev 2027-01-02 |
| `7.2-blocks-join.sql` | Makes comments and follows respect blocks. Needs `launch-safety/1-reports-blocks-review.sql` first | Applied to RoomFolk Dev 2027-01-02 |
| `7.2-followers-and-edits.sql` | Lets creators see their followers, and people edit their comments. Needs `launch-safety/4-comment-reports.sql` first | Applied to RoomFolk Dev 2027-01-02 |
| `7.2-likes-and-notifications.sql` | Adds likes on rooms, and the functions behind the Notifications page. Needs `launch-safety/5-suspend-accounts.sql` first | Applied to RoomFolk Dev 2027-01-02 |

Each has a matching `undo` file. Undoing the first one permanently deletes every save, follow and comment.
Undo them in reverse order, and undo `7.2-likes-and-notifications.sql` and `7.2-followers-and-edits.sql` before any `launch-safety` script they need. Undoing likes deletes every like. Undoing edits deletes the earlier wording of edited comments.
