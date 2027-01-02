import { useEffect, useState } from "react";

import { explain } from "./lib/errors";
import { supabase } from "./lib/supabase";
import LoadError from "./LoadError";
import "./community.css";

const limit = 100;

type FollowersProps = {
  userId: string;
  onOpenCreator: (creatorId: string) => void;
};

type Follower = { id: string; username: string | null };

// The people who follow you, newest first. The database shows this list only
// to you, never to other people.
export default function Followers({
  userId,
  onOpenCreator,
}: FollowersProps) {
  const [followers, setFollowers] = useState<Follower[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    async function load() {
      const { data, count, error: loadError } = await supabase
        .from("follows")
        .select("follower_id", { count: "exact" })
        .eq("creator_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (!active) return;

      if (loadError) {
        setError(explain("Your followers could not be loaded.", loadError));
        return;
      }

      const ids = data.map((row) => row.follower_id as string);
      const names = new Map<string, string>();

      if (ids.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, username")
          .in("id", ids);

        if (!active) return;

        profiles?.forEach((profile) =>
          names.set(profile.id, profile.username)
        );
      }

      setError("");
      setTotal(count ?? ids.length);
      setFollowers(
        ids.map((id) => ({ id, username: names.get(id) ?? null }))
      );
    }

    void load();

    return () => {
      active = false;
    };
  }, [userId, attempt]);

  return (
    <section className="rf-followers">
      <h2>Your followers{followers && ` (${total})`}</h2>

      <p className="rf-muted">Only you can see this list.</p>

      {error && (
        <LoadError
          text={error}
          onRetry={() => setAttempt((current) => current + 1)}
        />
      )}

      {!followers && !error && <p>Loading...</p>}

      {followers?.length === 0 && <p>Nobody follows you yet.</p>}

      {followers && followers.length > 0 && (
        <ul>
          {followers.map((follower) => (
            <li key={follower.id}>
              {follower.username ? (
                <button
                  type="button"
                  className="rf-name-button"
                  onClick={() => onOpenCreator(follower.id)}
                >
                  {follower.username}
                </button>
              ) : (
                "RoomFolk member"
              )}
            </li>
          ))}
        </ul>
      )}

      {total > limit && <p>Showing your newest {limit} followers.</p>}
    </section>
  );
}
