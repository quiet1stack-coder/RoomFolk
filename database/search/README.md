# Feed and search SQL (guide step 7.1)

Run this in the Supabase SQL Editor after `security-audit`, `launch-safety` and `social`.

| File | What it does | Status |
| --- | --- | --- |
| `7.1-feed-search.sql` | Adds five read-only functions for the Search tab and the Following feed | Applied to RoomFolk Dev 2027-01-02 |

Undo with `7.1-feed-search-undo.sql`. It deletes no data, but Search and Following stop working.

Search text only ever reaches the database as a value that is compared with other text.
Keep it that way: never build an SQL command, or a Supabase `.or()` filter, out of what someone typed.
