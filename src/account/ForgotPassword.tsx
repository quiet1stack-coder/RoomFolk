import { useState } from "react";
import type { FormEvent } from "react";

import { explainSignIn } from "../lib/errors";
import { supabase } from "../lib/supabase";

// Emails a link for choosing a new password.
export default function ForgotPassword({
  startEmail,
  onBack,
}: {
  startEmail: string;
  onBack: () => void;
}) {
  const [email, setEmail] = useState(startEmail);
  const [sending, setSending] = useState(false);
  const [sentTo, setSentTo] = useState("");
  const [error, setError] = useState("");

  async function sendLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;

    setSending(true);
    setSentTo("");
    setError("");

    try {
      const { error: sendError } = await supabase.auth.resetPasswordForEmail(
        email,
        // The link comes back to wherever RoomFolk is running. Supabase only
        // accepts addresses on its own list (Authentication, URL Configuration).
        { redirectTo: window.location.origin + import.meta.env.BASE_URL }
      );

      if (sendError) throw sendError;

      setSentTo(email);
    } catch (err) {
      setError(explainSignIn("The email could not be sent.", err));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="rf-login">
      <h2>Forgot your password?</h2>

      <p>Enter your email address and we'll send you a link to choose a new one.</p>

      <form onSubmit={(event) => void sendLink(event)}>
        <label htmlFor="reset-email">Email Address</label>

        <input
          id="reset-email"
          className="rf-input"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <div className="rf-dialog-buttons">
          <button
            type="submit"
            className="rf-primary-button"
            disabled={sending}
          >
            {sending ? "Sending..." : "Email me a link"}
          </button>

          <button
            type="button"
            className="rf-secondary-button"
            onClick={onBack}
          >
            Back to sign in
          </button>
        </div>
      </form>

      {/* The same words whether or not the account exists, so nobody can use
          this form to find out who has one. */}
      {sentTo && (
        <p role="status" style={{ marginTop: "16px" }}>
          If {sentTo} has a RoomFolk account, a link is on its way. It works
          once, for one hour. Check your spam folder if you don't see it.
        </p>
      )}

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}
    </div>
  );
}
