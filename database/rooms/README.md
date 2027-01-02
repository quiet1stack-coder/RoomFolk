# Rooms

Tested on a local copy of the RoomFolk database. Run after `launch-safety` and `social`.

| Order | File | What it does | Undo |
| --- | --- | --- | --- |
| 1 | `1-edit-delete-rooms.sql` | Lists the photos of deleted rooms and replaced photos so the app can remove the files, keeps a reported photo until the report is reviewed, and shows admins what changed since a report. | `1-undo.sql` |

Script 1 was applied to RoomFolk Dev on 2027-01-02.
