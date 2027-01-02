import { useEffect, useState } from "react";

import { explain } from "./lib/errors";
import { supabase } from "./lib/supabase";
import type { Creator } from "./lib/rooms";
import type { Links } from "./lib/useLinks";
import Avatar from "./Avatar";
import LinkButton from "./LinkButton";
import LoadError from "./LoadError";

type FollowedCreatorsProps = {
  follows: Links;
  onOpenCreator: (creatorId: string) => void;
};

type FollowedCreator = Pick<Creator, "id" | "username" | "avatar_path">;

// Lists everyone you follow, including creators with no published rooms,
// so you can always unfollow them.
export default function FollowedCreators({
  follows,
  onOpenCreator,
}: FollowedCreatorsProps) {
  const [creators, setCreators] = useState<FollowedCreator[]>([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  const { ids } = follows;

  useEffect(() => {
    if (ids.size === 0) return;

    let active = true;

    supabase
      .from("profiles")
      .select("id, username, avatar_path")
      .in("id", [...ids])
      .order("username")
      .then(({ data, error: loadError }) => {
        if (!active) return;

        if (loadError) {
          setError(
            explain("The creators you follow could not be loaded.", loadError)
          );
          return;
        }

        setError("");
        setCreators(data);
      });

    return () => {
      active = false;
    };
  }, [ids, attempt]);

  if (error) {
    return (
      <LoadError
        text={error}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    );
  }

  return (
    <ul
      aria-label="Creators you follow"
      style={{
        listStyle: "none",
        display: "flex",
        flexWrap: "wrap",
        gap: "12px",
        margin: "0 0 20px",
        padding: 0,
      }}
    >
      {creators
        .filter((creator) => ids.has(creator.id))
        .map((creator) => (
          <li
            key={creator.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              padding: "8px 12px",
              background: "#f1f5f9",
              borderRadius: "10px",
            }}
          >
            <Avatar path={creator.avatar_path} name={creator.username} />

            <button
              type="button"
              onClick={() => onOpenCreator(creator.id)}
              style={{
                border: "none",
                background: "transparent",
                color: "#1d4ed8",
                fontWeight: 700,
                fontSize: "15px",
                cursor: "pointer",
                textDecoration: "underline",
                overflowWrap: "anywhere",
              }}
            >
              {creator.username}
            </button>

            <LinkButton
              links={follows}
              id={creator.id}
              kind="follow"
              name={creator.username}
            />
          </li>
        ))}
    </ul>
  );
}
