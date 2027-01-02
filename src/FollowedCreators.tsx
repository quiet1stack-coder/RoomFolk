import { useEffect, useState } from "react";

import { supabase } from "./lib/supabase";
import type { Links } from "./lib/useLinks";
import LinkButton from "./LinkButton";

type FollowedCreatorsProps = {
  follows: Links;
  onOpenCreator: (creatorId: string) => void;
};

type Creator = { id: string; username: string };

// Lists everyone you follow, including creators with no published rooms,
// so you can always unfollow them.
export default function FollowedCreators({
  follows,
  onOpenCreator,
}: FollowedCreatorsProps) {
  const [creators, setCreators] = useState<Creator[]>([]);
  const [error, setError] = useState(false);

  const { ids } = follows;

  useEffect(() => {
    if (ids.size === 0) return;

    let active = true;

    supabase
      .from("profiles")
      .select("id, username")
      .in("id", [...ids])
      .order("username")
      .then(({ data, error: loadError }) => {
        if (!active) return;

        setError(Boolean(loadError));
        setCreators(data ?? []);
      });

    return () => {
      active = false;
    };
  }, [ids]);

  if (error) {
    return (
      <p role="alert" style={{ color: "#b91c1c", marginBottom: "20px" }}>
        The creators you follow could not be loaded.
      </p>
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
