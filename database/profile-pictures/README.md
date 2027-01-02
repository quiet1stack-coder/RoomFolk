# Profile pictures SQL

Run this in the Supabase SQL Editor before using a version of the app that shows profile pictures.

| File | What it does | Status |
| --- | --- | --- |
| `profile-pictures.sql` | Adds `profiles.avatar_path` and lets signed-in people open the pictures in use | Applied to RoomFolk Dev 2027-01-02 |

Undo with `profile-pictures-undo.sql`. People would have to choose their pictures again.

Pictures are kept in the `room-photos` bucket at `{user id}/avatar/{random id}.jpg`, so that bucket's
upload and delete rules, and the `delete-account` function, already cover them.
