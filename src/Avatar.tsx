import { useNearScreen } from "./lib/useNearScreen";
import { useRoomPhoto } from "./lib/useRoomPhoto";
import "./community.css";

type AvatarProps = {
  path: string | null | undefined;
  name: string | null | undefined;
  size?: number;
};

// A person's profile picture, or their first letter until there is one.
// Hidden from screen readers, because their name is always next to it.
export default function Avatar({ path, name, size = 36 }: AvatarProps) {
  const [box, near] = useNearScreen<HTMLSpanElement>();
  const { url } = useRoomPhoto(path ?? null, near);

  return (
    <span
      ref={box}
      className="rf-avatar"
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.45 }}
    >
      {url ? (
        <img src={url} alt="" />
      ) : (
        (name || "RoomFolk").charAt(0).toUpperCase()
      )}
    </span>
  );
}
