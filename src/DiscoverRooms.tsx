import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import SafetyActions from "./safety/SafetyActions";
import { supabase } from "./lib/supabase";
import { useLinks } from "./lib/useLinks";
import CreatorProfilePage from "./CreatorProfilePage";
import FollowedCreators from "./FollowedCreators";
import LinkButton from "./LinkButton";
import RoomComments from "./RoomComments";

type View = "all" | "saved" | "following";

const views: { id: View; label: string; empty: string }[] = [
  {
    id: "all",
    label: "All Rooms",
    empty: "No rooms match the selected category.",
  },
  {
    id: "saved",
    label: "Saved",
    empty: "No saved rooms to show here. Choose Save on a room to keep it.",
  },
  {
    id: "following",
    label: "Following",
    empty:
      "No rooms from creators you follow. Open a creator's page to follow them.",
  },
];

type PublicRoom = {
  id: string;
  owner_id: string;
  title: string;
  category: string;
  photo_path: string | null;
  is_public: boolean;
  created_at: string;
};

type CreatorProfile = {
  id: string;
  username: string;
  bio: string | null;
};

type ProductTag = {
  id: string;
  room_id: string;
  owner_id: string;
  x_pct: number;
  y_pct: number;
  name: string;
  retailer: string | null;
  product_url: string | null;
};

function validProductUrl(url: string | null): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url.trim());

    if (parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return null;
  }

  return null;
}

export default function DiscoverRooms() {
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [profiles, setProfiles] = useState<CreatorProfile[]>([]);
  const [tags, setTags] = useState<ProductTag[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const [selectedCreatorId, setSelectedCreatorId] =
    useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] = useState("All Rooms");

  const [view, setView] = useState<View>("all");

  const saves = useLinks("saved_rooms", "saved rooms");
  const follows = useLinks("follows", "follows");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const requestId = useRef(0);
  const activeUrls = useRef<string[]>([]);
  const mounted = useRef(false);

  const clearPhotos = useCallback(() => {
    activeUrls.current.forEach((url) => {
      URL.revokeObjectURL(url);
    });

    activeUrls.current = [];
    setPhotoUrls({});
  }, []);

  const loadPublicRooms = useCallback(async () => {
    const currentRequest = ++requestId.current;

    const isCurrent = () =>
      mounted.current && currentRequest === requestId.current;

    setLoading(true);
    setError(null);
    setWarning(null);

    setRooms([]);
    setProfiles([]);
    setTags([]);
    setSelectedTag(null);

    clearPhotos();

    try {
      // Load published rooms only.
      const { data: roomData, error: roomError } = await supabase
        .from("rooms")
        .select(
          "id, owner_id, title, category, photo_path, is_public, created_at"
        )
        .eq("is_public", true)
        .order("created_at", { ascending: false });

      if (!isCurrent()) return;

      if (roomError) {
        throw roomError;
      }

      const publicRooms: PublicRoom[] = roomData ?? [];

      const roomIds = publicRooms.map((room) => room.id);

      const ownerIds = Array.from(
        new Set(publicRooms.map((room) => room.owner_id))
      );

      let loadedProfiles: CreatorProfile[] = [];
      let loadedTags: ProductTag[] = [];

      // Load creator profiles.
      if (ownerIds.length > 0) {
        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, username, bio")
            .in("id", ownerIds);

        if (!isCurrent()) return;

        if (profileError) {
          console.error(
            "Creator profiles unavailable:",
            profileError.message
          );

          setWarning(
            "Some creator information could not be loaded."
          );
        } else {
          loadedProfiles = profileData ?? [];
        }
      }

      // Load furniture tags.
      if (roomIds.length > 0) {
        const { data: tagData, error: tagError } =
          await supabase
            .from("product_tags")
            .select(
              "id, room_id, owner_id, x_pct, y_pct, name, retailer, product_url"
            )
            .in("room_id", roomIds);

        if (!isCurrent()) return;

        if (tagError) {
          console.error(
            "Furniture tags unavailable:",
            tagError.message
          );

          setWarning(
            "Some creator or furniture information could not be loaded."
          );
        } else {
          loadedTags = (tagData ?? []) as ProductTag[];
        }
      }

      // Download published room photographs.
      const urls: Record<string, string> = {};
      const createdUrls: string[] = [];

      for (const room of publicRooms) {
        if (!isCurrent()) {
          createdUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }

        if (!room.photo_path) continue;

        const { data: photo, error: photoError } =
          await supabase.storage
            .from("room-photos")
            .download(room.photo_path);

        if (!isCurrent()) {
          createdUrls.forEach((url) => URL.revokeObjectURL(url));
          return;
        }

        if (photoError || !photo) {
          console.warn(
            "Photograph unavailable:",
            room.title,
            photoError?.message
          );

          continue;
        }

        const objectUrl = URL.createObjectURL(photo);

        urls[room.id] = objectUrl;
        createdUrls.push(objectUrl);
      }

      if (!isCurrent()) {
        createdUrls.forEach((url) => URL.revokeObjectURL(url));
        return;
      }

      activeUrls.current = createdUrls;

      setPhotoUrls(urls);
      setProfiles(loadedProfiles);
      setTags(loadedTags);
      setRooms(publicRooms);
    } catch (err) {
      if (isCurrent()) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load published rooms."
        );
      }
    } finally {
      if (isCurrent()) {
        setLoading(false);
      }
    }
  }, [clearPhotos]);

  useEffect(() => {
    mounted.current = true;

    void loadPublicRooms();

    return () => {
      mounted.current = false;
      requestId.current += 1;

      activeUrls.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      activeUrls.current = [];
    };
  }, [loadPublicRooms]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(
        rooms
          .map((room) => room.category)
          .filter((category) => category.trim() !== "")
      )
    ).sort();

    return ["All Rooms", ...unique];
  }, [rooms]);

  const effectiveCategory = categories.includes(selectedCategory)
    ? selectedCategory
    : "All Rooms";

  const filteredRooms = useMemo(() => {
    return rooms.filter(
      (room) =>
        (effectiveCategory === "All Rooms" ||
          room.category === effectiveCategory) &&
        (view !== "saved" || saves.ids.has(room.id)) &&
        (view !== "following" || follows.ids.has(room.owner_id))
    );
  }, [rooms, effectiveCategory, view, saves.ids, follows.ids]);

  // Display the selected creator profile.
  if (selectedCreatorId) {
    return (
      <CreatorProfilePage
        creatorId={selectedCreatorId}
        actions={
          <>
            <LinkButton
              links={follows}
              id={selectedCreatorId}
              kind="follow"
              name="this creator"
            />

            {follows.error && (
              <p role="alert" style={{ color: "#b91c1c" }}>
                {follows.error}
              </p>
            )}
          </>
        }
        onBack={() => setSelectedCreatorId(null)}
        onBlocked={() => {
          setSelectedCreatorId(null);
          void loadPublicRooms();
        }}
      />
    );
  }

  return (
    <section
      style={{
        padding: "clamp(12px, 3vw, 28px)",
        maxWidth: "1200px",
        margin: "0 auto",
        color: "#0f172a",
      }}
    >
      <h2 style={{ fontSize: "28px", marginBottom: "8px" }}>
        Discover Rooms
      </h2>

      <p style={{ color: "#475569" }}>
        Explore inspiring spaces and shop the furniture you love.
      </p>

      <div
        role="group"
        aria-label="Choose which rooms to show"
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          margin: "16px 0",
        }}
      >
        {views.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`rf-nav-button ${
              view === item.id ? "active" : ""
            }`}
            aria-pressed={view === item.id}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {[saves.error, follows.error].map(
        (linkError) =>
          linkError && (
            <p
              key={linkError}
              role="alert"
              style={{ color: "#b91c1c", marginBottom: "12px" }}
            >
              {linkError}
            </p>
          )
      )}

      {view === "following" && (
        <FollowedCreators
          follows={follows}
          onOpenCreator={setSelectedCreatorId}
        />
      )}

      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "end",
          gap: "16px",
          marginBottom: "24px",
        }}
      >
        <button
          type="button"
          onClick={() => void loadPublicRooms()}
          disabled={loading}
          style={{
            padding: "11px 18px",
            borderRadius: "9px",
            border: "none",
            background: "#2563eb",
            color: "#ffffff",
            cursor: loading ? "wait" : "pointer",
            fontWeight: 700,
            opacity: loading ? 0.6 : 1,
          }}
        >
          {loading ? "Loading..." : "Refresh Rooms"}
        </button>

        <div>
          <label
            htmlFor="category-filter"
            style={{
              display: "block",
              fontWeight: 700,
            }}
          >
            Filter by Category
          </label>

          <select
            id="category-filter"
            value={effectiveCategory}
            onChange={(event) =>
              setSelectedCategory(event.target.value)
            }
            style={{
              marginTop: "6px",
              padding: "10px",
              borderRadius: "8px",
              border: "1px solid #94a3b8",
              minWidth: "190px",
              maxWidth: "100%",
              background: "#ffffff",
              color: "#0f172a",
            }}
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          Error loading rooms: {error}
        </p>
      )}

      {warning && (
        <p role="status" style={{ color: "#92400e" }}>
          {warning}
        </p>
      )}

      {!loading && !error && (
        <p style={{ color: "#475569" }}>
          Showing {filteredRooms.length} of {rooms.length} published rooms
        </p>
      )}

      {!loading && !error && rooms.length === 0 && (
        <p>No public rooms available yet.</p>
      )}

      {!loading &&
        !error &&
        rooms.length > 0 &&
        filteredRooms.length === 0 && (
          <p>{views.find((item) => item.id === view)?.empty}</p>
        )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
          gap: "22px",
        }}
      >
        {filteredRooms.map((room) => {
          const creator = profiles.find(
            (profile) => profile.id === room.owner_id
          );

          const roomTags = tags.filter(
            (tag) => tag.room_id === room.id
          );

          const activeTag = roomTags.find(
            (tag) => tag.id === selectedTag
          );

          const productLink = activeTag
            ? validProductUrl(activeTag.product_url)
            : null;

          return (
            <article
              key={room.id}
              style={{
                background: "#ffffff",
                border: "1px solid #e2e8f0",
                borderRadius: "16px",
                overflow: "hidden",
                boxShadow: "0 4px 14px rgba(0,0,0,0.07)",
                minWidth: 0,
              }}
            >
              {/* Room photograph */}
              <div
                style={{
                  height: "250px",
                  position: "relative",
                  background: "#e2e8f0",
                  overflow: "hidden",
                }}
              >
                {photoUrls[room.id] ? (
                  <img
                    src={photoUrls[room.id]}
                    alt={room.title}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      height: "100%",
                      display: "grid",
                      placeItems: "center",
                      color: "#475569",
                    }}
                  >
                    {room.photo_path
                      ? "Photograph unavailable"
                      : "No photograph"}
                  </div>
                )}

                {/* Interactive furniture markers */}
                {photoUrls[room.id] &&
                  roomTags.map((tag) => {
                    const isSelected = selectedTag === tag.id;

                    const x = Math.min(
                      100,
                      Math.max(0, Number(tag.x_pct) || 0)
                    );

                    const y = Math.min(
                      100,
                      Math.max(0, Number(tag.y_pct) || 0)
                    );

                    return (
                      <button
                        key={tag.id}
                        type="button"
                        title={tag.name}
                        aria-label={`View ${tag.name}`}
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelectedTag(
                            isSelected ? null : tag.id
                          )
                        }
                        style={{
                          position: "absolute",
                          left: `${x}%`,
                          top: `${y}%`,
                          transform: "translate(-50%, -50%)",
                          width: isSelected ? "38px" : "32px",
                          height: isSelected ? "38px" : "32px",
                          borderRadius: "50%",
                          border: "3px solid #ffffff",
                          background: isSelected
                            ? "#ea580c"
                            : "#2563eb",
                          color: "#ffffff",
                          fontSize: "20px",
                          fontWeight: 700,
                          cursor: "pointer",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
                        }}
                      >
                        {isSelected ? "✓" : "+"}
                      </button>
                    );
                  })}
              </div>

              {/* Room details */}
              <div style={{ padding: "20px" }}>
                <h3
                  style={{
                    margin: "0 0 8px",
                    fontSize: "21px",
                  }}
                >
                  {room.title}
                </h3>

                <p style={{ color: "#475569" }}>
                  <strong>Category:</strong> {room.category}
                </p>

                {/* Clickable creator information */}
                <div
                  style={{
                    marginTop: "14px",
                    marginBottom: "14px",
                    padding: "12px",
                    background: "#f1f5f9",
                    borderRadius: "10px",
                  }}
                >
                  <p
                    style={{
                      margin: "0 0 5px",
                      fontSize: "12px",
                      color: "#475569",
                      fontWeight: 700,
                    }}
                  >
                    CREATED BY
                  </p>

                  {creator ? (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCreatorId(creator.id)
                      }
                      style={{
                        padding: "8px 0",
                        border: "none",
                        background: "transparent",
                        color: "#1d4ed8",
                        fontWeight: 700,
                        cursor: "pointer",
                        textDecoration: "underline",
                        fontSize: "16px",
                      }}
                    >
                      {creator.username}
                    </button>
                  ) : (
                    <strong style={{ color: "#64748b" }}>
                      RoomFolk Creator
                    </strong>
                  )}

                  {creator?.bio && (
                    <p
                      style={{
                        margin: "8px 0 0",
                        fontSize: "14px",
                        color: "#475569",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {creator.bio}
                    </p>
                  )}
                </div>

                <p
                  style={{
                    color: "#2563eb",
                    fontWeight: 600,
                    fontSize: "14px",
                  }}
                >
                  {roomTags.length} furniture{" "}
                  {roomTags.length === 1 ? "tag" : "tags"}
                </p>

                <SafetyActions
                  ownerId={room.owner_id}
                  ownerName={creator?.username}
                  roomId={room.id}
                  onBlocked={() => void loadPublicRooms()}
                />

                {/* Product shopping card */}
                {activeTag && (
                  <div
                    style={{
                      marginTop: "16px",
                      padding: "18px",
                      background: "#f8fafc",
                      border: "1px solid #cbd5e1",
                      borderRadius: "12px",
                    }}
                  >
                    <p
                      style={{
                        fontSize: "12px",
                        color: "#475569",
                        fontWeight: 700,
                        letterSpacing: "1px",
                        margin: "0 0 8px",
                      }}
                    >
                      FEATURED PRODUCT
                    </p>

                    <h4
                      style={{
                        fontSize: "20px",
                        margin: "0 0 10px",
                      }}
                    >
                      {activeTag.name}
                    </h4>

                    <p style={{ color: "#334155" }}>
                      <strong>Retailer:</strong>{" "}
                      {activeTag.retailer?.trim() || "Not specified"}
                    </p>

                    {productLink ? (
                      <a
                        href={productLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "block",
                          padding: "12px",
                          marginTop: "14px",
                          borderRadius: "9px",
                          background: "#2563eb",
                          color: "#ffffff",
                          textAlign: "center",
                          textDecoration: "none",
                          fontWeight: 700,
                        }}
                      >
                        View Product ↗
                      </a>
                    ) : (
                      <p
                        style={{
                          color: "#64748b",
                          fontSize: "14px",
                        }}
                      >
                        No secure shopping link is available.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      style={{
                        marginTop: "12px",
                        padding: "8px 0",
                        background: "transparent",
                        border: "none",
                        color: "#334155",
                        cursor: "pointer",
                        textDecoration: "underline",
                      }}
                    >
                      Close product details
                    </button>
                  </div>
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
                />
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}