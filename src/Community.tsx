import { useEffect, useRef, useState } from "react";

import { useLinks } from "./lib/useLinks";
import CommunityFeed from "./CommunityFeed";
import CreatorProfilePage from "./CreatorProfilePage";
import LoadError from "./LoadError";
import SearchPage from "./SearchPage";
import "./community.css";

// The feed and search pages. Both can open a creator's page on top, and go
// back to exactly where you were.
// Another page can also open a creator directly, and get its own page back after.
export default function Community({
  page,
  startCreatorId,
  onLeave,
}: {
  page: "home" | "search";
  startCreatorId?: string;
  onLeave?: () => void;
}) {
  const [creatorId, setCreatorId] = useState<string | null>(
    startCreatorId ?? null
  );
  const [blocks, setBlocks] = useState(0);

  const saves = useLinks("saved_rooms", "saved rooms");
  const follows = useLinks("follows", "follows");

  const scrollPosition = useRef(0);

  function openCreator(id: string) {
    // Opening another creator from a creator's page keeps the first position.
    if (!creatorId) scrollPosition.current = window.scrollY;
    setCreatorId(id);
  }

  useEffect(() => {
    window.scrollTo(0, creatorId ? 0 : scrollPosition.current);
  }, [creatorId]);

  function handleBlocked() {
    if (onLeave) {
      onLeave();
      return;
    }

    // Load everything again, without the blocked person.
    scrollPosition.current = 0;
    setCreatorId(null);
    setBlocks((current) => current + 1);
  }

  const shared = {
    saves,
    onOpenCreator: openCreator,
    onBlocked: handleBlocked,
  };

  return (
    <div className="rf-community">
      {[saves, follows].map(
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

      {creatorId && (
        <CreatorProfilePage
          key={creatorId}
          creatorId={creatorId}
          follows={follows}
          onBack={onLeave ?? (() => setCreatorId(null))}
          {...shared}
        />
      )}

      {!startCreatorId && (
        <div key={blocks} hidden={creatorId !== null}>
          {page === "home" ? (
            <CommunityFeed follows={follows} {...shared} />
          ) : (
            <SearchPage {...shared} />
          )}
        </div>
      )}
    </div>
  );
}
