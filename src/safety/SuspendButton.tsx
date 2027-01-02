import { useRef, useState } from "react";
import type { FormEvent } from "react";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import "./safety.css";

type SuspendButtonProps = {
  reportId: string;
  username: string | null;
  onSuspended: () => void;
};

export default function SuspendButton({
  reportId,
  username,
  onSuspended,
}: SuspendButtonProps) {
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const dialog = useRef<HTMLDialogElement>(null);
  const name = username ?? "this account";

  async function suspend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    const { error: suspendError } = await supabase.rpc(
      "admin_suspend_reported",
      { report_id: reportId, suspend_reason: reason }
    );

    setSaving(false);

    if (suspendError) {
      // P0001 messages are written in the database for the admin to read.
      setError(
        suspendError.code === "P0001"
          ? suspendError.message
          : explain("The account could not be suspended.", suspendError)
      );
      return;
    }

    dialog.current?.close();
    onSuspended();
  }

  return (
    <>
      <button
        type="button"
        className="rf-secondary-button"
        onClick={() => {
          setReason("");
          setError("");
          dialog.current?.showModal();
        }}
      >
        Suspend {name}
      </button>

      <dialog ref={dialog} className="rf-dialog" aria-label={`Suspend ${name}`}>
        <form onSubmit={(event) => void suspend(event)}>
          <h2>Suspend {name}?</h2>

          <p>
            They can't post, comment, like, follow or upload, and other people can't
            see their profile, rooms or comments. Nothing is deleted, and you
            can lift this at any time.
          </p>

          <label>
            Reason (they will see this)
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={3}
              maxLength={500}
              rows={3}
              required
            />
          </label>

          {error && (
            <p role="alert" className="rf-error">
              {error}
            </p>
          )}

          <div className="rf-dialog-buttons">
            <button
              type="submit"
              className="rf-danger-button"
              disabled={saving}
            >
              {saving ? "Suspending..." : "Suspend"}
            </button>

            <button
              type="button"
              className="rf-secondary-button"
              onClick={() => dialog.current?.close()}
            >
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
