import { useEffect, useState } from "react";

import { explain } from "./lib/errors";
import { ROOM_CATEGORIES } from "./lib/roomCategories";
import { searchCreators, searchItems } from "./lib/rooms";
import type { Creator, ItemResult, Room } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import LoadError from "./LoadError";
import RoomCard, { ShopLink } from "./RoomCard";
import RoomList from "./RoomList";

const maxLength = 100;
const minLength = 2;

type SearchPageProps = {
  saves: Links;
  onOpenCreator: (creatorId: string) => void;
  onBlocked: () => void;
};

// Finds creators, furniture and rooms from one search box.
export default function SearchPage({
  saves,
  onOpenCreator,
  onBlocked,
}: SearchPageProps) {
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [openRoom, setOpenRoom] = useState<Room | null>(null);

  // Search shortly after typing stops, not on every letter.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(cleanSearch(text)), 350);

    return () => window.clearTimeout(timer);
  }, [text]);

  function searchNow(value: string) {
    setText(value);
    setQuery(cleanSearch(value));
  }

  return (
    <section>
      {openRoom && (
        <>
          <button
            type="button"
            className="rf-secondary-button"
            onClick={() => setOpenRoom(null)}
          >
            ← Back to results
          </button>

          <div className="rf-room-feed">
            <RoomCard
              room={openRoom}
              saves={saves}
              onOpenCreator={onOpenCreator}
              onBlocked={onBlocked}
            />
          </div>
        </>
      )}

      <div hidden={openRoom !== null}>
        <h2>Search</h2>

        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            searchNow(text);
          }}
        >
          <input
            className="rf-input"
            type="search"
            aria-label="Search creators, categories, rooms and furniture"
            placeholder="Try a creator, a category, or an idea like green sofa"
            value={text}
            maxLength={maxLength}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
          />
        </form>

        <div
          className="rf-chips"
          role="group"
          aria-label="Search a category"
        >
          {ROOM_CATEGORIES.filter((name) => name !== "Other").map((name) => (
            <button
              key={name}
              type="button"
              className={`rf-nav-button ${query === name ? "active" : ""}`}
              aria-pressed={query === name}
              onClick={() => searchNow(query === name ? "" : name)}
            >
              {name}
            </button>
          ))}
        </div>

        {query.length < minLength ? (
          <p className="rf-muted">
            Search by creator, category, room or furniture.
          </p>
        ) : (
          <>
            <CreatorAndItemResults
              key={query}
              query={query}
              onOpenCreator={onOpenCreator}
              onOpenRoom={setOpenRoom}
            />

            <h3 className="rf-results-title">Rooms</h3>

            <RoomList
              source={{ kind: "search", text: query }}
              saves={saves}
              empty={`No rooms match "${query}".`}
              layout="grid"
              onOpenCreator={onOpenCreator}
              onBlocked={onBlocked}
            />
          </>
        )}
      </div>
    </section>
  );
}

function cleanSearch(text: string): string {
  // The database can't store this invisible character, so it would reject it.
  return text.replaceAll("\0", "").trim().slice(0, maxLength);
}

function CreatorAndItemResults({
  query,
  onOpenCreator,
  onOpenRoom,
}: {
  query: string;
  onOpenCreator: (creatorId: string) => void;
  onOpenRoom: (room: Room) => void;
}) {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [items, setItems] = useState<ItemResult[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    Promise.all([searchCreators(query), searchItems(query)])
      .then(([foundCreators, foundItems]) => {
        if (!active) return;

        setCreators(foundCreators);
        setItems(foundItems);
        setError("");
      })
      .catch((err: unknown) => {
        if (!active) return;

        setError(
          explain("Creators and furniture could not be searched.", err)
        );
      });

    return () => {
      active = false;
    };
  }, [query, attempt]);

  if (error) {
    return (
      <LoadError
        text={error}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    );
  }

  return (
    <>
      {creators.length > 0 && (
        <>
          <h3 className="rf-results-title">Creators</h3>

          <ul className="rf-results">
            {creators.map((creator) => (
              <li key={creator.id}>
                <button
                  type="button"
                  className="rf-name-button"
                  onClick={() => onOpenCreator(creator.id)}
                >
                  <span className="rf-avatar" aria-hidden="true">
                    {creator.username.charAt(0).toUpperCase()}
                  </span>
                  {creator.username}
                </button>

                {creator.bio && <p className="rf-muted">{creator.bio}</p>}
              </li>
            ))}
          </ul>
        </>
      )}

      {items.length > 0 && (
        <>
          <h3 className="rf-results-title">Furniture</h3>

          <ul className="rf-results">
            {items.map((item) => (
              <li key={item.id}>
                <ShopLink
                  name={item.name}
                  retailer={item.retailer}
                  url={item.product_url}
                />

                <button
                  type="button"
                  className="rf-link-button"
                  onClick={() => onOpenRoom(item.room)}
                >
                  See it in {item.room.title}
                </button>

                <p>
                  <span className="rf-muted">Posted by </span>
                  <button
                    type="button"
                    className="rf-name-button"
                    onClick={() => onOpenCreator(item.room.owner_id)}
                  >
                    {item.room.creatorName ?? "RoomFolk Creator"}
                  </button>
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
