import { useState } from "react";

import PasswordForm from "./PasswordForm";
import "../safety/safety.css";

// The part of My Profile for changing a password you still know.
export default function ChangePassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <section className="rf-safety-section">
      <h2>Password</h2>

      {open ? (
        <PasswordForm
          email={email}
          askCurrent
          onSaved={() => {
            setOpen(false);
            setSaved(true);
          }}
        />
      ) : (
        <div className="rf-dialog-buttons">
          <button
            type="button"
            className="rf-secondary-button"
            onClick={() => {
              setOpen(true);
              setSaved(false);
            }}
          >
            Change my password
          </button>
        </div>
      )}

      {saved && (
        <p role="status">
          Your password is changed. Other devices will need to sign in again.
        </p>
      )}
    </section>
  );
}
