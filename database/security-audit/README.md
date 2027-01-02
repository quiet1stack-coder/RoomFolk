# Security audit SQL

Each `fix` file changes the RoomFolk Supabase project, and the matching `undo` file reverses it.

| Step | What it does | Status |
| --- | --- | --- |
| 6.11.3.2 | Rooms: signed-in users only, least-privilege access | Applied to RoomFolk Dev 2027-01-02 |
| 6.11.3.3 | Furniture tags: same, plus name, retailer and link rules | Applied to RoomFolk Dev 2027-01-02 |
| 6.11.3.4 | Profiles: same, plus username, biography and room title rules | Applied to RoomFolk Dev 2027-01-02 |
| 6.11.3.5 | Storage: allow PNG photos (fixes the `image/pnp` typo) | Applied to RoomFolk Dev 2027-01-02 |

After these fixes, a new column on `rooms`, `product_tags` or `profiles` needs its own
`GRANT INSERT (column)` or `GRANT UPDATE (column)` to `authenticated` before the app can write to it.
