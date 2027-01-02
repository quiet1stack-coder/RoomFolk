import { useCallback, useEffect, useRef, useState } from "react";

import { loadRooms } from "./lib/rooms";
import type { Room, RoomSource } from "./lib/rooms";
import { useWhenVisible } from "./lib/useWhenVisible";
import type { Links } from "./lib/useLinks";
import RoomCard from "./RoomCard";

type RoomListProps = {
  source: RoomSource;
  saves: Links;
  empty: string;
  // "feed" is one wide column of posts; "grid" fits several side by side.
  layout: "feed" | "grid";
  isHidden?: (room: Room) => boolean;
  onOpenCreator: (creatorId: string) => void;
  onBlocked: () => void;
};

// Shows rooms newest first and loads more as you scroll.
export default function RoomList(props: RoomListProps) {
  // A different source is a different list, so it starts from the top.
  return <List key={JSON.stringify(props.source)} {...props} />;
}

function List({
  source,
  saves,
  empty,
  layout,
  isHidden,
  onOpenCreator,
  onBlocked,
}: RoomListProps) {
  const [fixedSource] = useState(source);

  const [rooms, setRooms] = useState<Room[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(
    "loading"
  );

  const requestId = useRef(0);

  const load = useCallback(
    async (from: string | null) => {
      const request = ++requestId.current;

      setStatus("loading");

      try {
        const page = await loadRooms(fixedSource, from);

        if (request !== requestId.current) return;

        setRooms((current) => {
          const shown = new Set(current.map((room) => room.id));

          return [
            ...current,
            ...page.rooms.filter((room) => !shown.has(room.id)),
          ];
        });
        setNext(page.next);
        setStatus("ready");
      } catch (err) {
        if (request !== requestId.current) return;

        console.error("Unable to load rooms:", err);
        setStatus("failed");
      }
    },
    [fixedSource]
  );

  useEffect(() => {
    void load(null);

    return () => {
      requestId.current += 1;
    };
  }, [load]);

  const shownRooms = isHidden
    ? rooms.filter((room) => !isHidden(room))
    : rooms;

  return (
    <>
      <div className={`rf-room-${layout}`}>
        {shownRooms.map((room) => (
          <RoomCard
            key={room.id}
            room={room}
            saves={saves}
            onOpenCreator={onOpenCreator}
            onBlocked={onBlocked}
          />
        ))}
      </div>

      <div className="rf-list-end" role="status">
        {status === "loading" && <p>Loading rooms...</p>}

        {status === "ready" && !next && shownRooms.length === 0 && (
          <p>{empty}</p>
        )}

        {status === "ready" && !next && shownRooms.length > 0 && (
          <p className="rf-muted">You're all caught up.</p>
        )}
      </div>

      {status === "failed" && (
        <div className="rf-list-end" role="alert">
          <p>Rooms could not be loaded.</p>

          <button
            type="button"
            className="rf-secondary-button"
            onClick={() => void load(next)}
          >
            Try again
          </button>
        </div>
      )}

      {status === "ready" && next && (
        <LoadMore key={next} onLoad={() => void load(next)} />
      )}
    </>
  );
}

// Loads the next page on its own when it scrolls into view.
function LoadMore({ onLoad }: { onLoad: () => void }) {
  const button = useWhenVisible<HTMLButtonElement>(onLoad);

  return (
    <div className="rf-list-end">
      <button
        ref={button}
        type="button"
        className="rf-secondary-button"
        onClick={onLoad}
      >
        Show more rooms
      </button>
    </div>
  );
}
