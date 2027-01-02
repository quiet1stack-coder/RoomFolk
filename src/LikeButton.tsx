import { useContext, useState } from "react";

import { LikesContext } from "./lib/likes";
import type { Links } from "./lib/useLinks";

type LikeButtonProps = {
  roomId: string;
  roomOwnerId: string;
  roomTitle: string;
  // How many likes the room had when it was loaded, yours included.
  count: number;
};

// The like count, and a button to add yours. You can't like your own room.
export default function LikeButton(props: LikeButtonProps) {
  const likes = useContext(LikesContext);
  const { roomOwnerId, count } = props;

  if (!likes?.ready || roomOwnerId === likes.userId) {
    return (
      <span className="rf-muted">
        {count} {count === 1 ? "like" : "likes"}
      </span>
    );
  }

  return <ReadyLikeButton {...props} likes={likes} />;
}

function ReadyLikeButton({
  likes,
  roomId,
  roomTitle,
  count,
}: LikeButtonProps & { likes: Links }) {
  const isOn = likes.ids.has(roomId);
  const busy = likes.isBusy(roomId);

  // Keeps the count right when you like or unlike, without loading it again.
  const [otherLikes] = useState(() => Math.max(0, count - (isOn ? 1 : 0)));
  const total = otherLikes + (isOn ? 1 : 0);

  return (
    <button
      type="button"
      className="rf-like-button"
      aria-label={`${isOn ? "Unlike" : "Like"} ${roomTitle}`}
      aria-pressed={isOn}
      disabled={busy}
      onClick={() => void likes.toggle(roomId)}
    >
      <span aria-hidden="true">👍</span> {total}{" "}
      {total === 1 ? "like" : "likes"}
    </button>
  );
}
