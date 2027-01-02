# Launch safety

Tested on a local copy of the RoomFolk database. Run each script in the Supabase SQL editor.

| Order | File | What it does | Undo |
| --- | --- | --- | --- |
| 1 | `1-reports-blocks-review.sql` | Report a room, block a user, admin review queue. Needs the `security-audit` scripts first. | `1-undo.sql` (deletes all reports and blocks) |
| 2 | `2-add-admin.sql` | Makes one account an admin. Put the username in first. | The last line of the file |
| 3 | `3-account-deletion.sql` | Lets a deleted account take its furniture tags with it. | `3-undo.sql` |
| 4 | `4-comment-reports.sql` | Report a comment, and review those reports. Needs `database/social/7.2-saves-follows-comments.sql` first. | `4-undo.sql` (deletes all comment reports) |
| 5 | `5-suspend-accounts.sql` | Suspend an account from a report, and lift the suspension. Needs `database/social/7.2-followers-and-edits.sql` first. | `5-undo.sql` (ends all suspensions and deletes their history) |

If `database/social/7.2-blocks-join.sql` was run, run its undo before `1-undo.sql`.

## Turn on account deletion

Until this is done, **Delete my account** shows an error and deletes nothing.

1. In Supabase, open **RoomFolk Dev > Edge Functions**.
2. Choose **Deploy a new function > Via Editor**.
3. Name it exactly `delete-account`.
4. Replace the sample code with all of `supabase/functions/delete-account/index.ts`, then deploy.

Supabase gives the function its keys, so there is nothing secret to paste.
Test it with a new throwaway account, because deletion can't be undone.

## Suspension and new features

- A new table for content or social actions needs the `refuse_when_suspended` trigger, as in script 5.
- A new `SECURITY DEFINER` function that shows people's content must check `private.is_suspended(owner)`.
- Admin accounts can't be suspended. To suspend an admin, remove them from `app_admins` first.
