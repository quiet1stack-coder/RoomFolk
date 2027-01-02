import { useRef, useState } from "react";

import { listPhotos } from "./lib/roomPhotos";
import type { Room } from "./lib/rooms";
import RoomPhoto from "./RoomPhoto";

type RoomGalleryProps = {
  room: Room;
  selectedTagId: string | null;
  onSelectTag: (tagId: string | null) => void;
};

const percent = (value: number) =>
  `${Math.min(100, Math.max(0, Number(value) || 0))}%`;

// How far a finger must move sideways to change the photo.
const swipeDistance = 50;

// A room's photos, one at a time, each with its own furniture markers.
export default function RoomGallery({
  room,
  selectedTagId,
  onSelectTag,
}: RoomGalleryProps) {
  const [position, setPosition] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const photos = listPhotos(room);
  const index = Math.min(position, photos.length - 1);
  const photo = photos[index];

  function show(next: number) {
    if (next < 0 || next >= photos.length) return;

    setPosition(next);
    onSelectTag(null);
  }

  return (
    <div
      className="rf-gallery"
      onTouchStart={({ touches }) => {
        touchStart.current =
          touches.length === 1
            ? { x: touches[0].clientX, y: touches[0].clientY }
            : null;
      }}
      onTouchEnd={({ changedTouches }) => {
        const start = touchStart.current;

        if (!start) return;

        const x = changedTouches[0].clientX - start.x;
        const y = changedTouches[0].clientY - start.y;

        touchStart.current = null;

        // Mostly up or down means the page is being scrolled.
        if (Math.abs(x) > swipeDistance && Math.abs(x) > 2 * Math.abs(y)) {
          show(index + (x < 0 ? 1 : -1));
        }
      }}
    >
      <RoomPhoto
        path={photo.path}
        title={
          photos.length > 1
            ? `${room.title}, photo ${index + 1} of ${photos.length}`
            : room.title
        }
      >
        {room.product_tags
          .filter((tag) => tag.photo_id === photo.id)
          .map((tag) => (
            <button
              key={tag.id}
              type="button"
              className="rf-marker"
              title={tag.name}
              aria-label={`View ${tag.name}`}
              aria-pressed={tag.id === selectedTagId}
              onClick={() =>
                onSelectTag(tag.id === selectedTagId ? null : tag.id)
              }
              style={{ left: percent(tag.x_pct), top: percent(tag.y_pct) }}
            >
              {tag.id === selectedTagId ? "✓" : "+"}
            </button>
          ))}
      </RoomPhoto>

      {photos.length > 1 && (
        <div className="rf-gallery-bar">
          <button
            type="button"
            className="rf-secondary-button"
            aria-label={`Previous photo of ${room.title}`}
            onClick={() => show(index - 1)}
            disabled={index === 0}
          >
            ‹
          </button>

          <span role="status">
            Photo {index + 1} of {photos.length}
          </span>

          <button
            type="button"
            className="rf-secondary-button"
            aria-label={`Next photo of ${room.title}`}
            onClick={() => show(index + 1)}
            disabled={index === photos.length - 1}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
