# Rooms

Tested on a local copy of the RoomFolk database. Run after `launch-safety` (1 to 5) and `social`.

| Order | File | What it does | Undo |
| --- | --- | --- | --- |
| 1 | `1-edit-delete-rooms.sql` | Lists the photos of deleted rooms and replaced photos so the app can remove the files, keeps a reported photo until the report is reviewed, and shows admins what changed since a report. Applied to RoomFolk Dev 2027-01-02. | `1-undo.sql` |
| 2 | `2-several-photos.sql` | Several photos in one room, each with its own furniture markers. Extends photo access, clean-up and reports to every photo. Applied to RoomFolk Dev 2027-01-02. | `2-undo.sql` (drops the extra photos and their markers, so run it first and ask before using it) |
| 3 | `3-create-room.sql` | Saves a new room with its photos and furniture tags in one step, or not at all. Applied to RoomFolk Dev 2027-01-02. | `3-undo.sql` (Create Room stops working) |
| 4 | `4-update-room.sql` | Saves every change to a room, including the photo order, in one step, or not at all. Applied to RoomFolk Dev 2027-01-02. | `4-undo.sql` (Edit Room stops working) |

A room's first photo is in `rooms.photo_path`. `room_photos` holds the second photo onwards, and
`product_tags.photo_id` is empty for markers on the first photo.
