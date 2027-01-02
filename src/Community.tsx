import { useState } from "react";

import { LikesContext } from "./lib/likes";
import { goBack } from "./lib/router";
import type { Entry } from "./lib/router";
import { useLinks } from "./lib/useLinks";
import CommunityFeed from "./CommunityFeed";
import CreatorProfilePage from "./CreatorProfilePage";
import ErrorBoundary from "./ErrorBoundary";
import LoadError from "./LoadError";
import RoomPage from "./RoomPage";
import SearchPage from "./SearchPage";
import "./community.css";

// How many recent pages stay loaded, so Back returns to exactly where you were.
const maxKept = 8;

function keepPage(kept: Entry[], entry: Entry): Entry[] {
  if (kept.includes(entry)) return kept;

  return kept.some((page) => page.key === entry.key)
    ? kept.map((page) => (page.key === entry.key ? entry : page))
    : [...kept, entry].slice(-maxKept);
}

// The pages for browsing: the feed, search, a single room, and a creator.
export default function Community({ entry }: { entry: Entry }) {
  const [kept, setKept] = useState([entry]);
  const [blocks, setBlocks] = useState(0);

  const saves = useLinks("saved_rooms", "saved rooms");
  const likes = useLinks("room_likes", "likes");
  const follows = useLinks("follows", "follows");

  const pages = keepPage(kept, entry);
  if (pages !== kept) setKept(pages);

  function handleBlocked() {
    // Load everything again, without the blocked person.
    setKept([entry]);
    setBlocks((current) => current + 1);

    const { page } = entry.route;
    if (page === "room" || page === "creator") goBack();
  }

  const shared = { saves, onBlocked: handleBlocked };

  function renderPage({ key, route }: Entry) {
    switch (route.page) {
      case "home":
        return (
          <CommunityFeed
            pageKey={key}
            view={route.view ?? "all"}
            category={route.category ?? ""}
            follows={follows}
            {...shared}
          />
        );

      case "search":
        return (
          <SearchPage
            pageKey={key}
            startText={route.text ?? ""}
            {...shared}
          />
        );

      case "room":
        return <RoomPage roomId={route.id} {...shared} />;

      case "creator":
        return (
          <CreatorProfilePage
            creatorId={route.id}
            follows={follows}
            {...shared}
          />
        );

      default:
        return null;
    }
  }

  return (
    <div className="rf-community">
      {[saves, likes, follows].map(
        ({ error, ready, reload }) =>
          error &&
          (ready ? (
            <p key={error} role="alert" className="rf-error">
              {error}
            </p>
          ) : (
            <LoadError key={error} text={error} onRetry={reload} />
          ))
      )}

      {pages.map((page) => (
        <div key={`${blocks}-${page.key}`} hidden={page.key !== entry.key}>
          <ErrorBoundary>
            <LikesContext value={likes}>{renderPage(page)}</LikesContext>
          </ErrorBoundary>
        </div>
      ))}
    </div>
  );
}
