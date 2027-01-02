import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { supabase } from "./lib/supabase";
import SafetyActions from "./safety/SafetyActions";

type CreatorProfile = {
  id: string;
  username: string;
  bio: string | null;
};

type CreatorRoom = {
  id: string;
  owner_id: string;
  title: string;
  category: string;
  photo_path: string | null;
  is_public: boolean;
  created_at: string;
};

type CreatorProfilePageProps = {
  creatorId: string;
  onBlocked?: () => void;
  onBack?: () => void;
  actions?: ReactNode;
};

export default function CreatorProfilePage({
  creatorId,
  onBlocked,
  onBack,
  actions,
}: CreatorProfilePageProps) {
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [rooms, setRooms] = useState<CreatorRoom[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const activeUrls = useRef<string[]>([]);

  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];

    async function loadCreator() {
      setLoading(true);
      setError(null);
      setProfile(null);
      setRooms([]);
      setPhotoUrls({});

      try {
        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id, username, bio")
            .eq("id", creatorId)
            .maybeSingle();

        if (!active) return;

        if (profileError) throw profileError;

        if (!profileData) {
          setError("Creator profile not found.");
          return;
        }

        const { data: roomData, error: roomError } =
          await supabase
            .from("rooms")
            .select(
              "id, owner_id, title, category, photo_path, is_public, created_at"
            )
            .eq("owner_id", creatorId)
            .eq("is_public", true)
            .order("created_at", { ascending: false });

        if (!active) return;

        if (roomError) throw roomError;

        const publishedRooms: CreatorRoom[] = roomData ?? [];
        const urls: Record<string, string> = {};

        for (const room of publishedRooms) {
          if (!active) return;
          if (!room.photo_path) continue;

          const { data: photo, error: photoError } =
            await supabase.storage
              .from("room-photos")
              .download(room.photo_path);

          if (!active) return;

          if (photoError || !photo) {
            console.warn(
              "Creator photograph unavailable:",
              room.title
            );
            continue;
          }

          const objectUrl = URL.createObjectURL(photo);

          createdUrls.push(objectUrl);
          urls[room.id] = objectUrl;
        }

        if (!active) return;

        activeUrls.current = createdUrls;
        setProfile(profileData);
        setRooms(publishedRooms);
        setPhotoUrls(urls);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load creator profile."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadCreator();

    return () => {
      active = false;

      createdUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      activeUrls.current = [];
    };
  }, [creatorId]);

  return (
    <section
      style={{
        maxWidth: "1100px",
        margin: "0 auto",
        padding: "24px",
        color: "#0f172a",
      }}
    >
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          style={{
            padding: "10px 16px",
            marginBottom: "24px",
            borderRadius: "8px",
            border: "1px solid #cbd5e1",
            background: "#ffffff",
            cursor: "pointer",
          }}
        >
          ← Back to Discover Rooms
        </button>
      )}

      {loading && <p>Loading creator profile...</p>}

      {error && (
        <p role="alert" style={{ color: "#b91c1c" }}>
          {error}
        </p>
      )}

      {!loading && !error && profile && (
        <>
          <header
            style={{
              padding: "24px",
              background: "#f1f5f9",
              borderRadius: "16px",
              marginBottom: "28px",
            }}
          >
            <p
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: "#475569",
              }}
            >
              ROOMFOLK CREATOR
            </p>

            <h1 style={{ margin: "8px 0" }}>
              {profile.username}
            </h1>

            {actions}

            <p style={{ color: "#475569" }}>
              {profile.bio || "This creator has not added a biography yet."}
            </p>

            <p style={{ fontWeight: 600 }}>
              {rooms.length} published{" "}
              {rooms.length === 1 ? "room" : "rooms"}
            </p>

            {onBlocked && (
              <SafetyActions
                ownerId={creatorId}
                ownerName={profile.username}
                onBlocked={onBlocked}
              />
            )}
          </header>

          <h2>Published Rooms</h2>

          {rooms.length === 0 && (
            <p>This creator has no published rooms yet.</p>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: "22px",
            }}
          >
            {rooms.map((room) => (
              <article
                key={room.id}
                style={{
                  background: "#ffffff",
                  border: "1px solid #e2e8f0",
                  borderRadius: "14px",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "220px",
                    background: "#e2e8f0",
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
                    <div
                      style={{
                        height: "100%",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      {room.photo_path
                        ? "Photograph unavailable"
                        : "No photograph"}
                    </div>
                  )}
                </div>

                <div style={{ padding: "18px" }}>
                  <h3>{room.title}</h3>

                  <p>
                    <strong>Category:</strong> {room.category}
                  </p>

                  <p style={{ color: "#2563eb" }}>
                    Published Room
                  </p>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}