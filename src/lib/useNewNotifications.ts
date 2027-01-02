import { useCallback, useEffect, useState } from "react";

import { supabase } from "./supabase";

const checkEvery = 60_000;

// How many notifications you haven't seen. Checks once a minute, and again
// when you come back to the tab.
export function useNewNotifications(userId: string | undefined) {
  const [result, setResult] = useState({ userId, count: 0 });

  const refresh = useCallback(async () => {
    if (!userId) return;

    const { data, error } = await supabase.rpc("new_notification_count");

    // The next check tries again, so a failure only leaves the old number.
    if (error) console.error("Notification count unavailable:", error.message);
    else setResult({ userId, count: data as number });
  }, [userId]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void refresh();
    };

    check();

    const timer = window.setInterval(check, checkEvery);
    document.addEventListener("visibilitychange", check);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [refresh]);

  // Never show one account's number to the next person who signs in.
  return { count: result.userId === userId ? result.count : 0, refresh };
}
