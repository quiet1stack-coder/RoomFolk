import { useState } from "react";
import type { ReactNode } from "react";

import { useNearScreen } from "./lib/useNearScreen";
import { useRoomPhoto } from "./lib/useRoomPhoto";
import LoadError from "./LoadError";

type RoomPhotoProps = {
  path: string | null;
  title: string;
  // Crops the photo to a fixed height. Never use it with markers.
  cropped?: boolean;
  // Furniture markers, shown once the photo is.
  children?: ReactNode;
};

// Downloads a room's photo when it is about to scroll into view. The whole
// photo is shown, uncropped, so markers sit where their creator put them.
export default function RoomPhoto({
  path,
  title,
  cropped = false,
  children,
}: RoomPhotoProps) {
  const [box, near] = useNearScreen<HTMLDivElement>();
  const { url, failed, retry } = useRoomPhoto(path, near);

  // Holds the photo's place while it is away, so the page doesn't jump.
  const [shape, setShape] = useState<string>();

  return (
    <div ref={box} className={`rf-photo ${cropped ? "cropped" : ""}`}>
      {url ? (
        <>
          <img
            src={url}
            alt={title}
            onLoad={({ currentTarget: image }) =>
              setShape(`${image.naturalWidth} / ${image.naturalHeight}`)
            }
          />
          {children}
        </>
      ) : (
        <div
          className="rf-photo-empty"
          style={shape && !cropped ? { aspectRatio: shape, minHeight: 0 } : undefined}
        >
          {!path ? (
            "No photograph"
          ) : failed ? (
            <LoadError text="Photograph unavailable" onRetry={retry} />
          ) : (
            "Loading photograph..."
          )}
        </div>
      )}
    </div>
  );
}
