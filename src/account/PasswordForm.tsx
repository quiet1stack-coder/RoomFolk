import { useId, useState } from "react";
import type { FormEvent } from "react";

import { explainSignIn } from "../lib/errors";
import { supabase } from "../lib/supabase";

type PasswordFormProps = {
  email: string;
  // Someone who followed a reset link doesn't know their current password.
  askCurrent: boolean;
  onSaved: () => void;
};

// Saves a new password, and signs the account out everywhere else.
export default function PasswordForm({
  email,
  askCurrent,
  onSaved,
}: PasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [repeated, setRepeated] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const id = useId();

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setError("");

    if (password !== repeated) {
      setError("The two new passwords don't match. Please type them again.");
      return;
    }

    setSaving(true);

    try {
      if (askCurrent) {
        const { error: checkError } = await supabase.auth.signInWithPassword({
          email,
          password: currentPassword,
        });

        if (checkError?.code === "invalid_credentials") {
          setError("Your current password isn't right. Please try again.");
          return;
        }

        if (checkError) throw checkError;
      }

      const { error: saveError } = await supabase.auth.updateUser({
        password,
        ...(askCurrent && { current_password: currentPassword }),
      });

      if (saveError) throw saveError;

      await supabase.auth.signOut({ scope: "others" });

      setCurrentPassword("");
      setPassword("");
      setRepeated("");
      onSaved();
    } catch (err) {
      setError(explainSignIn("Your password could not be changed.", err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(event) => void savePassword(event)}>
      {/* Tells password managers which account this is. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />

      {askCurrent && (
        <>
          <label htmlFor={`${id}-current`}>Current password</label>

          <input
            id={`${id}-current`}
            className="rf-input"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            required
          />
        </>
      )}

      <label htmlFor={`${id}-new`}>New password (at least 6 characters)</label>

      <input
        id={`${id}-new`}
        className="rf-input"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
        minLength={6}
      />

      <label htmlFor={`${id}-repeat`}>New password again</label>

      <input
        id={`${id}-repeat`}
        className="rf-input"
        type="password"
        autoComplete="new-password"
        value={repeated}
        onChange={(event) => setRepeated(event.target.value)}
        required
      />

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      <button type="submit" className="rf-primary-button" disabled={saving}>
        {saving ? "Saving..." : "Save new password"}
      </button>
    </form>
  );
}
