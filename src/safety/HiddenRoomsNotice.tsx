import { useEffect, useState } from "react";

import { supabase } from "../lib/supabase";
import "./safety.css";

// Tells an owner which of their rooms an admin has hidden.
export default function HiddenRoomsNotice({ userId }: { userId: string }) {
  const [titles, setTitles] = useState<string[]>([]);

  useEffect(() => {
    let active = true;

    void supabase
      .from("rooms")
      .select("title")
      .eq("owner_id", userId)
      .eq("hidden_by_admin", true)
      .then(({ data }) => {
        if (active) setTitles(data?.map((room) => room.title as string) ?? []);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  if (titles.length === 0) return null;

  return (
    <p className="rf-draft-notice" role="status">
      RoomFolk has hidden {titles.map((title) => `"${title}"`).join(", ")} after
      a report. Other people can't see{" "}
      {titles.length === 1 ? "this room" : "these rooms"}, even if published.
    </p>
  );
}
