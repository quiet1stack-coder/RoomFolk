import { ROOM_CATEGORIES } from "./lib/roomCategories";
import { navigate, updateAddress } from "./lib/router";
import type { FeedView } from "./lib/router";
import type { Links } from "./lib/useLinks";
import FollowedCreators from "./FollowedCreators";
import RoomList from "./RoomList";

const views: { id: FeedView; label: string; empty: string }[] = [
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
  pageKey: string;
  view: FeedView;
  category: string;
  saves: Links;
  follows: Links;
  onBlocked: () => void;
};

// The home page: the community's newest rooms.
export default function CommunityFeed({
  pageKey,
  view,
  category,
  saves,
  follows,
  onBlocked,
}: CommunityFeedProps) {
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
              onClick={() => navigate({ page: "home", view: item.id, category })}
            >
              {item.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(event) =>
            updateAddress(pageKey, {
              page: "home",
              view,
              category: event.target.value,
            })
          }
        >
          <option value="">All categories</option>
          {ROOM_CATEGORIES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>

      {view === "following" && (
        <FollowedCreators follows={follows} />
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
        onBlocked={onBlocked}
      />
    </section>
  );
}
