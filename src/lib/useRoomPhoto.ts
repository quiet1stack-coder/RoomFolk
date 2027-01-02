import { useCallback, useEffect, useState } from "react";

import { supabase } from "./supabase";

// Downloads a room's photo while it is wanted, and frees its memory after.
export function useRoomPhoto(path: string | null, wanted = true) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!wanted || !path) return;

    const controller = new AbortController();
    const { signal } = controller;
    let createdUrl: string | null = null;

    async function download(photoPath: string) {
      try {
        const { data, error } = await supabase.storage
          .from("room-photos")
          .download(photoPath, {}, { signal });

        if (signal.aborted) return;
        if (error) throw error;

        createdUrl = URL.createObjectURL(data);
        setUrl(createdUrl);
      } catch (err) {
        if (signal.aborted) return;

        console.error("Photograph unavailable:", err);
        setFailed(true);
      }
    }

    void download(path);

    return () => {
      controller.abort();
      if (createdUrl) URL.revokeObjectURL(createdUrl);
      setUrl(null);
      setFailed(false);
    };
  }, [path, wanted, attempt]);

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return { url, failed, retry };
}
