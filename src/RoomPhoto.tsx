import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { supabase } from "./lib/supabase";
import { useWhenVisible } from "./lib/useWhenVisible";

type RoomPhotoProps = {
  path: string | null;
  title: string;
  // Furniture markers, shown once the photo is.
  children?: ReactNode;
};

// Downloads a room's photo when it is about to scroll into view. The whole
// photo is shown, uncropped, so markers sit where their creator put them.
export default function RoomPhoto({ path, title, children }: RoomPhotoProps) {
  const [wanted, setWanted] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const box = useWhenVisible<HTMLDivElement>(() => setWanted(true));

  useEffect(() => {
    if (!wanted || !path) return;

    let active = true;
    let createdUrl: string | null = null;

    void supabase.storage
      .from("room-photos")
      .download(path)
      .then(({ data }) => {
        if (!active) return;

        if (data) {
          createdUrl = URL.createObjectURL(data);
          setUrl(createdUrl);
        } else {
          setFailed(true);
        }
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [wanted, path]);

  return (
    <div ref={box} className="rf-photo">
      {url ? (
        <>
          <img src={url} alt={title} />
          {children}
        </>
      ) : (
        <p className="rf-photo-empty">
          {!path
            ? "No photograph"
            : failed
              ? "Photograph unavailable"
              : "Loading photograph..."}
        </p>
      )}
    </div>
  );
}
