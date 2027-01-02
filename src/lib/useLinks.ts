import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "./supabase";

// The signed-in person's own saves and follows. Both tables are a list of
// links from that person to something else, so they share this code.
const sources = {
  saved_rooms: { owner: "user_id", target: "room_id" },
  follows: { owner: "follower_id", target: "creator_id" },
} as const;

export type Links = {
  ids: ReadonlySet<string>;
  userId: string | null;
  ready: boolean;
  error: string | null;
  isBusy: (id: string) => boolean;
  toggle: (id: string) => Promise<void>;
};

async function signedInUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();

  if (!data.session) {
    throw new Error("Please sign in again.");
  }

  return data.session.user.id;
}

export function useLinks(
  table: keyof typeof sources,
  label: string
): Links {
  const { owner, target } = sources[table];

  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [userId, setUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stops a double click from sending the same change twice.
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const currentUserId = await signedInUserId();

        if (!active) return;
        setUserId(currentUserId);

        const { data, error: loadError } = await supabase
          .from(table)
          .select(target)
          .eq(owner, currentUserId);

        if (!active) return;
        if (loadError) throw loadError;

        const rows = (data ?? []) as unknown as Record<string, string>[];

        setIds(new Set(rows.map((row) => row[target])));
        setReady(true);
      } catch (err) {
        if (!active) return;

        console.error(`Unable to load ${table}:`, err);
        setError(`Your ${label} could not be loaded.`);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [table, owner, target, label]);

  const toggle = useCallback(
    async (id: string) => {
      if (inFlight.current.has(id)) return;

      inFlight.current.add(id);
      setBusy(new Set(inFlight.current));
      setError(null);

      const removing = ids.has(id);

      try {
        const currentUserId = await signedInUserId();

        const { error: saveError } = removing
          ? await supabase
              .from(table)
              .delete()
              .eq(owner, currentUserId)
              .eq(target, id)
          : // The database fills in who is saving or following.
            await supabase
              .from(table)
              .insert(
                table === "follows" ? { creator_id: id } : { room_id: id }
              );

        // 23505 means it was already added, for example in another tab.
        if (saveError && saveError.code !== "23505") throw saveError;

        setIds((current) => {
          const next = new Set(current);

          if (removing) next.delete(id);
          else next.add(id);

          return next;
        });
      } catch (err) {
        console.error(`Unable to change ${table}:`, err);
        setError(
          `Your ${label} could not be updated. Please try again.`
        );
      } finally {
        inFlight.current.delete(id);
        setBusy(new Set(inFlight.current));
      }
    },
    [ids, table, owner, target, label]
  );

  return {
    ids,
    userId,
    ready,
    error,
    isBusy: (id) => busy.has(id),
    toggle,
  };
}
