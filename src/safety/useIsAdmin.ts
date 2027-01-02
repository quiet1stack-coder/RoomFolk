import { useEffect, useState } from "react";

import { supabase } from "../lib/supabase";

// Only decides whether to show the Review Reports page.
// The database checks admin access itself on every request.
export function useIsAdmin(userId: string | undefined) {
  const [adminId, setAdminId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;

    let active = true;

    void supabase.rpc("is_admin").then(({ data }) => {
      if (active) setAdminId(data === true ? userId : null);
    });

    return () => {
      active = false;
    };
  }, [userId]);

  return userId !== undefined && adminId === userId;
}
