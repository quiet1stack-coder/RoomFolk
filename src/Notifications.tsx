import { useEffect, useRef, useState } from "react";

import { explain } from "./lib/errors";
import { linkTo } from "./lib/router";
import { supabase } from "./lib/supabase";
import LoadError from "./LoadError";
import "./community.css";

type Notification = {
  kind: "follow" | "comment";
  actor_id: string;
  actor_name: string | null;
  room_id: string | null;
  room_title: string | null;
  comment_id: string | null;
  comment_body: string | null;
  created_at: string;
  is_new: boolean;
};

// Who followed you and who commented on your rooms, newest first.
export default function Notifications({ onSeen }: { onSeen: () => void }) {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const latestOnSeen = useRef(onSeen);

  useEffect(() => {
    latestOnSeen.current = onSeen;
  });

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, error: loadError } =
        await supabase.rpc("my_notifications");

      if (!active) return;

      if (loadError) {
        setError(explain("Your notifications could not be loaded.", loadError));
        return;
      }

      const loaded = data as Notification[];

      setError("");
      setItems(loaded);

      if (!loaded.some((item) => item.is_new)) return;

      // Only what is on screen counts as seen, up to the newest one.
      const { error: seenError } = await supabase.rpc(
        "mark_notifications_seen",
        { up_to: loaded[0].created_at }
      );

      if (seenError) {
        console.error("Could not mark as seen:", seenError.message);
      }

      latestOnSeen.current();
    }

    void load();

    return () => {
      active = false;
    };
  }, [attempt]);

  return (
    <section className="rf-notifications">
      <h2>Notifications</h2>

      {error && (
        <LoadError
          text={error}
          onRetry={() => setAttempt((current) => current + 1)}
        />
      )}

      {!items && !error && <p>Loading notifications...</p>}

      {items?.length === 0 && (
        <p>
          Nothing yet. You'll hear here when someone follows you or comments on
          your rooms.
        </p>
      )}

      {items && items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li
              key={item.comment_id ?? `follow-${item.actor_id}`}
              className={item.is_new ? "new" : undefined}
            >
              <p>
                {item.is_new && <span className="rf-new-label">New</span>}

                {item.actor_name ? (
                  <a href={linkTo({ page: "creator", id: item.actor_id })}>
                    {item.actor_name}
                  </a>
                ) : (
                  <strong>RoomFolk member</strong>
                )}

                {item.kind === "follow" ? (
                  " started following you."
                ) : (
                  <>
                    {" commented on "}
                    <a href={linkTo({ page: "room", id: item.room_id! })}>
                      {item.room_title}
                    </a>
                  </>
                )}
              </p>

              {item.comment_body && (
                <p className="rf-notification-text">{item.comment_body}</p>
              )}

              <time className="rf-muted" dateTime={item.created_at}>
                {new Date(item.created_at).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
