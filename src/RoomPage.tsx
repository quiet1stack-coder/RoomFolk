import { useEffect, useState } from "react";

import { explain } from "./lib/errors";
import { loadRoom } from "./lib/rooms";
import type { Room } from "./lib/rooms";
import { goBack } from "./lib/router";
import type { Links } from "./lib/useLinks";
import LoadError from "./LoadError";
import RoomCard from "./RoomCard";

type RoomPageProps = {
  roomId: string;
  saves: Links;
  onBlocked: () => void;
};

// One room on its own page, so it can be linked to.
export default function RoomPage({ roomId, saves, onBlocked }: RoomPageProps) {
  // Undefined until loaded, and null when this person can't see the room.
  const [room, setRoom] = useState<Room | null>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    loadRoom(roomId)
      .then((found) => {
        if (!active) return;

        setError("");
        setRoom(found);
      })
      .catch((err: unknown) => {
        if (active) setError(explain("This room could not be loaded.", err));
      });

    return () => {
      active = false;
    };
  }, [roomId, attempt]);

  return (
    <section>
      <button type="button" className="rf-secondary-button" onClick={goBack}>
        ← Back
      </button>

      {error ? (
        <LoadError
          text={error}
          onRetry={() => setAttempt((current) => current + 1)}
        />
      ) : room ? (
        <div className="rf-room-feed">
          <RoomCard room={room} saves={saves} onBlocked={onBlocked} />
        </div>
      ) : (
        <div className="rf-list-end" role="status">
          {room === undefined ? (
            <p>Loading room...</p>
          ) : (
            // The same words whatever the reason, so nothing private leaks.
            <p>
              This room isn't available. It may be private or deleted, or the
              link may be wrong.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
