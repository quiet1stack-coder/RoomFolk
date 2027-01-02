import { useEffect, useState } from "react";

import { explain } from "./lib/errors";
import { supabase } from "./lib/supabase";
import type { Creator } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import Avatar from "./Avatar";
import LinkButton from "./LinkButton";
import LoadError from "./LoadError";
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
  // Undefined until loaded, and null when the creator has no profile.
  const [profile, setProfile] = useState<Creator | null>();
  const [roomCount, setRoomCount] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function loadCreator() {
      const [profileResult, countResult] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, username, bio, avatar_path")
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
        setError(
          explain(
            "This creator's profile could not be loaded.",
            profileResult.error
          )
        );
        return;
      }

      setError(null);
      setProfile(profileResult.data);
      setRoomCount(countResult.count);
    }

    void loadCreator();

    return () => {
      active = false;
    };
  }, [creatorId, attempt]);

  return (
    <section>
      <button type="button" className="rf-secondary-button" onClick={onBack}>
        ← Back
      </button>

      <header className="rf-creator-header">
        {error && (
          <LoadError
            text={error}
            onRetry={() => setAttempt((current) => current + 1)}
          />
        )}

        {profile === undefined && !error && <p>Loading creator profile...</p>}

        {profile === null && (
          <>
            <p>This creator hasn't set up a profile yet.</p>

            <SafetyActions ownerId={creatorId} onBlocked={onBlocked} />
          </>
        )}

        {profile && (
          <>
            <p className="rf-card-label">ROOMFOLK CREATOR</p>

            <Avatar
              path={profile.avatar_path}
              name={profile.username}
              size={96}
            />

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
