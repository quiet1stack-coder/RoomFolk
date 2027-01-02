import { createContext } from "react";

import type { Links } from "./useLinks";

// The rooms you like, shared with every room card on the browsing pages.
export const LikesContext = createContext<Links | null>(null);
