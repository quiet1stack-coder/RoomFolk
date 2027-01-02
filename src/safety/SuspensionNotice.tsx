import { useEffect, useState } from "react";

import { supabase } from "../lib/supabase";
import "./safety.css";

// Tells someone that their own account is suspended, and why.
export default function SuspensionNotice({ userId }: { userId: string }) {
  const [reason, setReason] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    void supabase
      .from("account_suspensions")
      .select("reason")
      .eq("user_id", userId)
      .is("lifted_at", null)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setReason(data?.reason ?? null);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  if (!reason) return null;

  return (
    <div
      className="rf-draft-notice"
      role="status"
      style={{ marginBottom: "20px", overflowWrap: "anywhere" }}
    >
      <strong>Your account is suspended.</strong>
      <p>Reason: {reason}</p>
      <p>
        You can't post, comment, like, follow or upload, and other people can't see
        your profile, rooms or comments. Nothing has been deleted. You can still
        delete your account in My Profile.
      </p>
    </div>
  );
}
