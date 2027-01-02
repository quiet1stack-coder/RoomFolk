import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { FunctionsHttpError } from "@supabase/supabase-js";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import "./safety.css";

export default function DeleteAccount({
  onDeleted,
}: {
  onDeleted: () => void;
}) {
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const dialog = useRef<HTMLDialogElement>(null);

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deleting) return;

    setDeleting(true);
    setError("");

    // The server code is in supabase/functions/delete-account.
    const { error: deleteError } = await supabase.functions.invoke(
      "delete-account",
      { body: { password } }
    );

    if (deleteError) {
      let text = explain("Your account could not be deleted.", deleteError);

      if (deleteError instanceof FunctionsHttpError) {
        const body = await deleteError.context.json().catch(() => null);
        if (typeof body?.error === "string") text = body.error;
      }

      setError(text);
      setDeleting(false);
      return;
    }

    onDeleted();

    // The account is gone, so only this browser's saved sign-in is left to clear.
    await supabase.auth.signOut({ scope: "local" });
  }

  return (
    <section className="rf-safety-section">
      <h2>Delete account</h2>

      <p>
        This permanently deletes your profile, rooms, photographs and furniture
        tags.
      </p>

      <div className="rf-dialog-buttons">
        <button
          type="button"
          className="rf-danger-button"
          onClick={() => {
            setPassword("");
            setError("");
            dialog.current?.showModal();
          }}
        >
          Delete my account
        </button>
      </div>

      <dialog
        ref={dialog}
        className="rf-dialog"
        aria-label="Delete account"
        onCancel={(event) => {
          if (deleting) event.preventDefault();
        }}
      >
        <form onSubmit={(event) => void deleteAccount(event)}>
          <h2>Delete your account?</h2>

          <p>This can't be undone. Enter your password to confirm.</p>

          <label>
            Password
            <input
              className="rf-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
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
              disabled={deleting || !password}
            >
              {deleting ? "Deleting..." : "Delete permanently"}
            </button>

            <button
              type="button"
              className="rf-secondary-button"
              onClick={() => dialog.current?.close()}
              disabled={deleting}
            >
              Keep my account
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
