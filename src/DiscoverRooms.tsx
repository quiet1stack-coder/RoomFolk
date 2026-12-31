import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { supabase } from "./lib/supabase";

type PublicRoom = {
  id: string;
  title: string;
  category: string;
  photo_path: string | null;
  is_public: boolean;
  created_at: string;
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

export default function DiscoverRooms() {
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [tags, setTags] = useState<ProductTag[]>([]);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState("All Rooms");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const requestId = useRef(0);
  const activeUrls = useRef<string[]>([]);

  const clearPhotos = useCallback(() => {
    activeUrls.current.forEach((url) => {
      URL.revokeObjectURL(url);
    });

    activeUrls.current = [];
    setPhotoUrls({});
  }, []);

  const loadPublicRooms = useCallback(async () => {
    const currentRequest = ++requestId.current;

    setLoading(true);
    setError(null);
    setRooms([]);
    setTags([]);
    setSelectedTag(null);
    clearPhotos();

    const { data, error: roomError } = await supabase
      .from("rooms")
      .select(
        "id, title, category, photo_path, is_public, created_at"
      )
      .eq("is_public", true)
      .order("created_at", { ascending: false });

    if (currentRequest !== requestId.current) return;

    if (roomError) {
      setError(roomError.message);
      setLoading(false);
      return;
    }

    const publicRooms: PublicRoom[] = data ?? [];
    const roomIds = publicRooms.map((room) => room.id);

    if (roomIds.length > 0) {
      const { data: tagData, error: tagError } = await supabase
        .from("product_tags")
        .select(
          "id, room_id, owner_id, x_pct, y_pct, name, retailer, product_url"
        )
        .in("room_id", roomIds);

      if (currentRequest !== requestId.current) return;

      if (tagError) {
        console.error("Furniture tags unavailable:", tagError.message);
      } else {
        setTags(tagData ?? []);
      }
    }

    const urls: Record<string, string> = {};
    const createdUrls: string[] = [];

    for (const room of publicRooms) {
      if (currentRequest !== requestId.current) {
        createdUrls.forEach(URL.revokeObjectURL);
        return;
      }

      if (!room.photo_path) continue;

      const { data: photo, error: photoError } =
        await supabase.storage
          .from("room-photos")
          .download(room.photo_path);

      if (currentRequest !== requestId.current) {
        createdUrls.forEach(URL.revokeObjectURL);
        return;
      }

      if (photoError || !photo) {
        console.error(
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

    if (currentRequest !== requestId.current) {
      createdUrls.forEach(URL.revokeObjectURL);
      return;
    }

    activeUrls.current = createdUrls;

    setPhotoUrls(urls);
    setRooms(publicRooms);
    setLoading(false);
  }, [clearPhotos]);

  useEffect(() => {
    void loadPublicRooms();

    return () => {
      requestId.current += 1;

      activeUrls.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      activeUrls.current = [];
    };
  }, [loadPublicRooms]);

  const categories = useMemo(() => {
    const uniqueCategories = Array.from(
      new Set(
        rooms
          .map((room) => room.category)
          .filter((category) => category.trim() !== "")
      )
    ).sort();

    return ["All Rooms", ...uniqueCategories];
  }, [rooms]);

  const filteredRooms = useMemo(() => {
    if (selectedCategory === "All Rooms") {
      return rooms;
    }

    return rooms.filter(
      (room) => room.category === selectedCategory
    );
  }, [rooms, selectedCategory]);

  useEffect(() => {
    if (!categories.includes(selectedCategory)) {
      setSelectedCategory("All Rooms");
    }
  }, [categories, selectedCategory]);

  function validProductUrl(url: string | null) {
    if (!url) return null;

    try {
      const parsed = new URL(url);

      if (
        parsed.protocol === "https:" ||
        parsed.protocol === "http:"
      ) {
        return parsed.href;
      }
    } catch {
      return null;
    }

    return null;
  }

  return (
    <section
      style={{
        padding: "24px",
        maxWidth: "1100px",
        margin: "auto",
      }}
    >
      <h2>Discover Rooms</h2>

      <p>Explore rooms shared by the RoomFolk community.</p>

      <button
        onClick={() => void loadPublicRooms()}
        disabled={loading}
        style={{
          padding: "10px 18px",
          marginBottom: "20px",
          cursor: "pointer",
        }}
      >
        {loading ? "Loading..." : "Refresh Rooms"}
      </button>

      <div style={{ marginBottom: "20px" }}>
        <label htmlFor="category-filter">
          <strong>Filter by Category:</strong>
        </label>

        <select
          id="category-filter"
          value={selectedCategory}
          onChange={(event) =>
            setSelectedCategory(event.target.value)
          }
          style={{
            display: "block",
            marginTop: "8px",
            padding: "10px",
            minWidth: "220px",
          }}
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p style={{ color: "red" }}>
          Error loading rooms: {error}
        </p>
      )}

      {!loading && !error && (
        <p>
          Showing {filteredRooms.length} of {rooms.length} published rooms
        </p>
      )}

      {!loading && !error && rooms.length === 0 && (
        <p>No public rooms available yet.</p>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "20px",
        }}
      >
        {filteredRooms.map((room) => {
          const roomTags = tags.filter(
            (tag) => tag.room_id === room.id
          );

          return (
            <article
              key={room.id}
              style={{
                border: "1px solid #ddd",
                borderRadius: "12px",
                overflow: "hidden",
                background: "#fff",
              }}
            >
              <div
                style={{
                  height: "220px",
                  position: "relative",
                  background: "#f1f1f1",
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
                    }}
                  />
                ) : (
                  <span>
                    {room.photo_path
                      ? "Photograph unavailable"
                      : "No photograph"}
                  </span>
                )}

                {photoUrls[room.id] &&
                  roomTags.map((tag) => (
                    <button
                      key={tag.id}
                      onClick={() =>
                        setSelectedTag(
                          selectedTag === tag.id ? null : tag.id
                        )
                      }
                      title={tag.name}
                      style={{
                        position: "absolute",
                        left: `${tag.x_pct}%`,
                        top: `${tag.y_pct}%`,
                        transform: "translate(-50%, -50%)",
                        width: "28px",
                        height: "28px",
                        borderRadius: "50%",
                        border: "2px solid white",
                        background: "#2563eb",
                        color: "white",
                        cursor: "pointer",
                        fontWeight: "bold",
                      }}
                    >
                      +
                    </button>
                  ))}
              </div>

              <div style={{ padding: "16px" }}>
                <h3>{room.title}</h3>

                <p>
                  <strong>Category:</strong> {room.category}
                </p>

                <p style={{ color: "#666" }}>
                  Published Room
                </p>

                {roomTags
                  .filter((tag) => tag.id === selectedTag)
                  .map((tag) => {
                    const productLink = validProductUrl(
                      tag.product_url
                    );

                    return (
                      <div
                        key={tag.id}
                        style={{
                          marginTop: "12px",
                          padding: "12px",
                          background: "#f8fafc",
                          borderRadius: "8px",
                          border: "1px solid #ddd",
                        }}
                      >
                        <strong>{tag.name}</strong>

                        {tag.retailer && (
                          <p>Retailer: {tag.retailer}</p>
                        )}

                        {productLink && (
                          <a
                            href={productLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            View Product
                          </a>
                        )}
                      </div>
                    );
                  })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}