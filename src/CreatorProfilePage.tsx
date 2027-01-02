import { useEffect, useState } from "react";

import { supabase } from "./lib/supabase";
import type { Creator } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import LinkButton from "./LinkButton";
import RoomList from "./RoomList";
import SafetyActions from "./safety/SafetyActions";

type CreatorProfilePageProps = {
  creatorId: string;
  saves: Links;
  follows: Links;
  onBack: () => void;
  onOpenCreator: (creatorId: string) => void;
  onBlocked: () => void;
};

// A creator and every room they have published.
export default function CreatorProfilePage({
  creatorId,
  saves,
  follows,
  onBack,
  onOpenCreator,
  onBlocked,
}: CreatorProfilePageProps) {
  const [profile, setProfile] = useState<Creator | null>(null);
  const [roomCount, setRoomCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadCreator() {
      const [profileResult, countResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, bio")
          .eq("id", creatorId)
          .maybeSingle(),
        supabase
          .from("rooms")
          .select("id", { count: "exact", head: true })
          .eq("owner_id", creatorId)
          .eq("is_public", true),
      ]);

      if (!active) return;

      if (profileResult.error) {
        setError("This creator's profile could not be loaded.");
      } else if (!profileResult.data) {
        setError("This creator hasn't set up a profile yet.");
      }

      setProfile(profileResult.data);
      setRoomCount(countResult.count);
    }

    void loadCreator();

    return () => {
      active = false;
    };
  }, [creatorId]);

  return (
    <section>
      <button type="button" className="rf-secondary-button" onClick={onBack}>
        ← Back
      </button>

      <header className="rf-creator-header">
        {error && <p role="alert">{error}</p>}

        {!profile && !error && <p>Loading creator profile...</p>}

        {profile && (
          <>
            <p className="rf-card-label">ROOMFOLK CREATOR</p>

            <h2>{profile.username}</h2>

            <LinkButton
              links={follows}
              id={creatorId}
              kind="follow"
              name={profile.username}
            />

            <p>
              {profile.bio || "This creator has not added a biography yet."}
            </p>

            {roomCount !== null && (
              <p>
                <strong>
                  {roomCount} published {roomCount === 1 ? "room" : "rooms"}
                </strong>
              </p>
            )}

            <SafetyActions
              ownerId={creatorId}
              ownerName={profile.username}
              onBlocked={onBlocked}
            />
          </>
        )}
      </header>

      <RoomList
        source={{ kind: "creator", creatorId }}
        saves={saves}
        empty="This creator has no published rooms yet."
        layout="grid"
        onOpenCreator={onOpenCreator}
        onBlocked={onBlocked}
      />
    </section>
  );
}
