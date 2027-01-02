import { useEffect, useState } from "react";

import { supabase } from "../lib/supabase";
import "./safety.css";

type BlockedCreator = { id: string; username: string };

export default function BlockedCreators() {
  const [blocked, setBlocked] = useState<BlockedCreator[] | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadBlocked() {
      const { data: blocks, error: blocksError } = await supabase
        .from("user_blocks")
        .select("blocked_id")
        .order("created_at", { ascending: false });

      if (!active) return;

      if (blocksError) {
        setError(`Unable to load blocked creators: ${blocksError.message}`);
        return;
      }

      const ids = blocks.map((block) => block.blocked_id as string);
      const names = new Map<string, string>();

      if (ids.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, username")
          .in("id", ids);

        if (!active) return;

        profiles?.forEach((profile) => names.set(profile.id, profile.username));
      }

      setBlocked(
        ids.map((id) => ({ id, username: names.get(id) ?? "RoomFolk Creator" }))
      );
    }

    void loadBlocked();

    return () => {
      active = false;
    };
  }, []);

  async function unblock(id: string) {
    setSavingId(id);
    setError("");

    const { error: unblockError } = await supabase
      .from("user_blocks")
      .delete()
      .eq("blocked_id", id);

    setSavingId(null);

    if (unblockError) {
      setError(`Unable to unblock: ${unblockError.message}`);
      return;
    }

    setBlocked((current) => current?.filter((item) => item.id !== id) ?? null);
  }

  return (
    <section className="rf-safety-section">
      <h2>Blocked creators</h2>

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      {!blocked && !error && <p>Loading...</p>}

      {blocked?.length === 0 && <p>You haven't blocked anyone.</p>}

      {blocked && blocked.length > 0 && (
        <ul className="rf-block-list">
          {blocked.map((creator) => (
            <li key={creator.id}>
              <strong>{creator.username}</strong>

              <button
                type="button"
                className="rf-secondary-button"
                onClick={() => void unblock(creator.id)}
                disabled={savingId === creator.id}
                aria-label={`Unblock ${creator.username}`}
              >
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
