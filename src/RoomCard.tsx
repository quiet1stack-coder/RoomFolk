import { useState } from "react";

import { validProductUrl } from "./lib/rooms";
import type { Room } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import LinkButton from "./LinkButton";
import RoomComments from "./RoomComments";
import RoomGallery from "./RoomGallery";
import SafetyActions from "./safety/SafetyActions";

type RoomCardProps = {
  room: Room;
  saves: Links;
  onOpenCreator: (creatorId: string) => void;
  onBlocked: () => void;
};

// One post: creator, photos with furniture markers, shop links, save, comments.
export default function RoomCard({
  room,
  saves,
  onOpenCreator,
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
            <button
              type="button"
              className="rf-name-button"
              onClick={() => onOpenCreator(room.owner_id)}
            >
              {room.creatorName ?? "RoomFolk Creator"}
            </button>
          </span>
        </div>

        <span className="rf-muted">{room.category}</span>
      </header>

      <RoomGallery
        room={room}
        selectedTagId={selectedTagId}
        onSelectTag={setSelectedTagId}
      />

      <div className="rf-card-body">
        <h3>{room.title}</h3>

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

        <LinkButton
          links={saves}
          id={room.id}
          kind="save"
          name={room.title}
        />

        <RoomComments
          roomId={room.id}
          roomOwnerId={room.owner_id}
          roomTitle={room.title}
          currentUserId={saves.userId}
          onOpenCreator={onOpenCreator}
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
