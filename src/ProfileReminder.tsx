import { useEffect, useState } from "react";

import { supabase } from "./lib/supabase";

// New accounts have no creator profile until they choose a username.
export default function ProfileReminder({
  userId,
  onOpenProfile,
}: {
  userId: string;
  onOpenProfile: () => void;
}) {
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;

    void supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (active) setMissing(!error && !data);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  if (!missing) return null;

  return (
    <div className="rf-reminder" role="status">
      <p>
        You haven't chosen a username yet, so your rooms show "RoomFolk
        Creator" instead of your name.
      </p>

      <button
        type="button"
        className="rf-secondary-button"
        onClick={onOpenProfile}
      >
        Choose a username
      </button>
    </div>
  );
}
