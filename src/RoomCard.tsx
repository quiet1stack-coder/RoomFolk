import { useState } from "react";

import { linkTo } from "./lib/router";
import { validProductUrl } from "./lib/rooms";
import type { Room } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import LikeButton from "./LikeButton";
import LinkButton from "./LinkButton";
import RoomComments from "./RoomComments";
import RoomPhoto from "./RoomPhoto";
import SafetyActions from "./safety/SafetyActions";

type RoomCardProps = {
  room: Room;
  saves: Links;
  onBlocked: () => void;
};

const percent = (value: number) =>
  `${Math.min(100, Math.max(0, Number(value) || 0))}%`;

// One post: creator, photo with furniture markers, shop links, save, comments.
export default function RoomCard({
  room,
  saves,
  onBlocked,
}: RoomCardProps) {
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null);

  const selectedTag = room.product_tags.find(
    (tag) => tag.id === selectedTagId
  );

  return (
    <article className="rf-card" aria-label={room.title}>
      <header className="rf-card-header">
        <div className="rf-author">
          <span className="rf-avatar" aria-hidden="true">
            {(room.creatorName ?? "R").charAt(0).toUpperCase()}
          </span>

          <span>
            <span className="rf-muted">Posted by </span>
            <a
              className="rf-name-button"
              href={linkTo({ page: "creator", id: room.owner_id })}
            >
              {room.creatorName ?? "RoomFolk Creator"}
            </a>
          </span>
        </div>

        <span className="rf-muted">{room.category}</span>
      </header>

      <RoomPhoto path={room.photo_path} title={room.title}>
        {room.product_tags.map((tag) => (
          <button
            key={tag.id}
            type="button"
            className="rf-marker"
            title={tag.name}
            aria-label={`View ${tag.name}`}
            aria-pressed={tag.id === selectedTagId}
            onClick={() =>
              setSelectedTagId(tag.id === selectedTagId ? null : tag.id)
            }
            style={{ left: percent(tag.x_pct), top: percent(tag.y_pct) }}
          >
            {tag.id === selectedTagId ? "✓" : "+"}
          </button>
        ))}
      </RoomPhoto>

      <div className="rf-card-body">
        <h3>
          <a
            className="rf-title-link"
            href={linkTo({ page: "room", id: room.id })}
          >
            {room.title}
          </a>
        </h3>

        {room.product_tags.length > 0 && (
          <>
            <p className="rf-card-label">SHOP THIS ROOM</p>

            <ul className="rf-shop-list">
              {room.product_tags.map((tag) => (
                <li
                  key={tag.id}
                  className={tag === selectedTag ? "selected" : undefined}
                >
                  <ShopLink
                    name={tag.name}
                    retailer={tag.retailer}
                    url={tag.product_url}
                  />
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="rf-card-actions">
          <LikeButton
            roomId={room.id}
            roomOwnerId={room.owner_id}
            roomTitle={room.title}
            count={room.like_count}
          />

          <LinkButton
            links={saves}
            id={room.id}
            kind="save"
            name={room.title}
          />
        </div>

        <RoomComments
          roomId={room.id}
          roomOwnerId={room.owner_id}
          roomTitle={room.title}
          currentUserId={saves.userId}
        />

        <SafetyActions
          ownerId={room.owner_id}
          ownerName={room.creatorName ?? undefined}
          roomId={room.id}
          onBlocked={onBlocked}
        />
      </div>
    </article>
  );
}

// One click on an item goes straight to the shop's page for it.
export function ShopLink({
  name,
  retailer,
  url,
}: {
  name: string;
  retailer: string | null;
  url: string | null;
}) {
  const link = validProductUrl(url);

  const label = (
    <span>
      <strong>{name}</strong>
      {retailer?.trim() && <span className="rf-muted"> {retailer}</span>}
    </span>
  );

  if (!link) {
    return (
      <span className="rf-shop-item">
        {label}
        <span className="rf-muted">No shop link</span>
      </span>
    );
  }

  return (
    <a
      className="rf-shop-item"
      href={link}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
      <span>Shop ↗</span>
    </a>
  );
}
