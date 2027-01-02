import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import { explain } from "../lib/errors";
import { supabase } from "../lib/supabase";
import { reportReasons } from "./reportReasons";
import "./safety.css";

type SafetyActionsProps = {
  ownerId: string;
  ownerName?: string;
  // What can be reported. Leave both out to offer blocking only.
  roomId?: string;
  commentId?: string;
  onBlocked: () => void;
};

// Report and Block links for a room, a comment or a creator. Shows nothing on the signed-in person's own content.
export default function SafetyActions({
  ownerId,
  ownerName = "this creator",
  roomId,
  commentId,
  onBlocked,
}: SafetyActionsProps) {
  const [myId, setMyId] = useState<string | null>(null);
  const [openForm, setOpenForm] = useState<"report" | "block" | null>(null);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let active = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (active) setMyId(data.session?.user.id ?? null);
    });

    return () => {
      active = false;
    };
  }, []);

  if (!myId || myId === ownerId) return null;

  const kind = commentId ? "comment" : "room";

  function open(form: "report" | "block") {
    setOpenForm(form);
    setError("");
    setNotice("");
    dialog.current?.showModal();
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError("");

    const report = { report_reason: reason, report_details: details };
    const { error: reportError } = commentId
      ? await supabase.rpc("report_comment", {
          target_comment_id: commentId,
          ...report,
        })
      : await supabase.rpc("report_room", {
          target_room_id: roomId,
          ...report,
        });

    setSaving(false);

    if (reportError) {
      setError(explain("Your report could not be sent.", reportError));
      return;
    }

    setReason("");
    setDetails("");
    setNotice("Thank you. Your report was sent to RoomFolk for review.");
    dialog.current?.close();
  }

  async function confirmBlock() {
    if (saving) return;

    setSaving(true);
    setError("");

    const { error: blockError } = await supabase
      .from("user_blocks")
      .insert({ blocker_id: myId, blocked_id: ownerId });

    setSaving(false);

    // 23505 means this person is already blocked.
    if (blockError && blockError.code !== "23505") {
      setError(explain(`${ownerName} could not be blocked.`, blockError));
      return;
    }

    dialog.current?.close();
    onBlocked();
  }

  return (
    <div>
      <div className="rf-safety-actions">
        {(roomId || commentId) && (
          <button
            type="button"
            className="rf-link-button"
            onClick={() => open("report")}
          >
            Report {kind}
          </button>
        )}

        <button
          type="button"
          className="rf-link-button"
          onClick={() => open("block")}
        >
          Block {ownerName}
        </button>
      </div>

      {notice && <p role="status">{notice}</p>}

      <dialog
        ref={dialog}
        className="rf-dialog"
        aria-label={openForm === "report" ? `Report ${kind}` : "Block creator"}
      >
        {openForm === "report" && (
          <form onSubmit={(event) => void submitReport(event)}>
            <h2>Report this {kind}</h2>

            <p>Only RoomFolk admins see your report and who sent it.</p>

            <label>
              What is wrong?
              <select
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              >
                <option value="">Choose a reason</option>
                {Object.entries(reportReasons)
                  .filter(([id]) => !commentId || id !== "not_their_photo")
                  .map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>

            <label>
              Anything else we should know? (optional)
              <textarea
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                maxLength={1000}
                rows={4}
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
                className="rf-primary-button"
                disabled={saving}
              >
                {saving ? "Sending..." : "Send report"}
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
        )}

        {openForm === "block" && (
          <>
            <h2>Block {ownerName}?</h2>

            <p>
              You won't see each other's rooms or comments, except comments on
              your own rooms. RoomFolk doesn't tell them. You
              can unblock them in My Profile.
            </p>

            {error && (
              <p role="alert" className="rf-error">
                {error}
              </p>
            )}

            <div className="rf-dialog-buttons">
              <button
                type="button"
                className="rf-danger-button"
                onClick={() => void confirmBlock()}
                disabled={saving}
              >
                {saving ? "Blocking..." : "Block"}
              </button>

              <button
                type="button"
                className="rf-secondary-button"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
