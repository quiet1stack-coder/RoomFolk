import { useState } from "react";

import { ROOM_CATEGORIES } from "./lib/roomCategories";
import type { Links } from "./lib/useLinks";
import FollowedCreators from "./FollowedCreators";
import RoomList from "./RoomList";

type View = "all" | "following" | "saved";

const views: { id: View; label: string; empty: string }[] = [
  {
    id: "all",
    label: "Everyone",
    empty: "No published rooms here yet.",
  },
  {
    id: "following",
    label: "Following",
    empty:
      "No rooms from creators you follow. Open a creator's page to follow them.",
  },
  {
    id: "saved",
    label: "Saved",
    empty: "No saved rooms to show here. Choose Save on a room to keep it.",
  },
];

type CommunityFeedProps = {
  saves: Links;
  follows: Links;
  onOpenCreator: (creatorId: string) => void;
  onBlocked: () => void;
};

// The home page: the community's newest rooms.
export default function CommunityFeed({
  saves,
  follows,
  onOpenCreator,
  onBlocked,
}: CommunityFeedProps) {
  const [view, setView] = useState<View>("all");
  const [category, setCategory] = useState("");

  return (
    <section>
      <h2>Community Feed</h2>

      <div className="rf-feed-controls">
        <div role="group" aria-label="Choose which rooms to show">
          {views.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rf-nav-button ${view === item.id ? "active" : ""}`}
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="">All categories</option>
          {ROOM_CATEGORIES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>

      {view === "following" && (
        <FollowedCreators follows={follows} onOpenCreator={onOpenCreator} />
      )}

      <RoomList
        source={{ kind: view, category }}
        saves={saves}
        empty={views.find((item) => item.id === view)!.empty}
        layout="feed"
        // Unsaving or unfollowing takes the room off that list straight away.
        isHidden={(room) =>
          (view === "saved" && saves.ready && !saves.ids.has(room.id)) ||
          (view === "following" &&
            follows.ready &&
            !follows.ids.has(room.owner_id))
        }
        onOpenCreator={onOpenCreator}
        onBlocked={onBlocked}
      />
    </section>
  );
}
