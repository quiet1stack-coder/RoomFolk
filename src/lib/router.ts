import { useSyncExternalStore } from "react";

// Every page has its own address after the #, such as /#/room/<id>, so links,
// bookmarks and the browser's Back button work on any web host.
//
// An address only says which page to show. The database still decides, on every
// request, what the signed-in person is allowed to see.

const sectionIds = [
  "create",
  "rooms",
  "profile",
  "notifications",
  "review",
  "developer",
] as const;

const feedViews = ["all", "following", "saved"] as const;

export type FeedView = (typeof feedViews)[number];

export type Route =
  | { page: "home"; view?: FeedView; category?: string }
  | { page: "search"; text?: string }
  | { page: "room"; id: string }
  | { page: "creator"; id: string }
  | { page: "edit"; id: string }
  | { page: (typeof sectionIds)[number] }
  | { page: "missing" };

// One step in the browser's history. Going Back returns to the same key.
export type Entry = { key: string; index: number; route: Route };

const idPattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function withQuery(path: string, values: Record<string, string | undefined>) {
  const query = new URLSearchParams();

  Object.entries(values).forEach(([name, value]) => {
    if (value) query.set(name, value);
  });

  return query.size > 0 ? `${path}?${query}` : path;
}

// The address of a page, for <a href={linkTo({ page: "room", id })}>.
export function linkTo(route: Route): string {
  switch (route.page) {
    case "home":
      return withQuery("#/", {
        view: route.view === "all" ? undefined : route.view,
        category: route.category,
      });

    case "search":
      return withQuery("#/search", { q: route.text });

    case "room":
    case "creator":
    case "edit":
      return `#/${route.page}/${route.id}`;

    default:
      return `#/${route.page}`;
  }
}

function readRoute(hash: string): Route {
  const [path, search = ""] = hash.replace(/^#?\/?/, "").split(/\?(.*)/s);
  const [page, id, ...rest] = path.split("/").filter(Boolean);
  const query = new URLSearchParams(search);

  if (!page) {
    return {
      page: "home",
      view: feedViews.find((view) => view === query.get("view")),
      category: query.get("category") ?? undefined,
    };
  }

  if (
    (page === "room" || page === "creator" || page === "edit") &&
    id &&
    rest.length === 0
  ) {
    return idPattern.test(id) ? { page, id } : { page: "missing" };
  }

  if (!id) {
    if (page === "search") return { page, text: query.get("q") ?? undefined };

    const section = sectionIds.find((name) => name === page);

    if (section) return { page: section };
  }

  return { page: "missing" };
}

// Other addresses, such as #privacy, open on top of the current page.
const isPageAddress = (hash: string) => hash === "" || hash.startsWith("#/");

// The links in RoomFolk's emails come back with sign-in details in the address.
const isEmailLink = (hash: string) =>
  /[#&](access_token|error_code|error)=/.test(hash);

let made = 0;
const newKey = () => `${Date.now()}-${(made += 1)}`;

const firstHash = window.location.hash;

let current: Entry = {
  key: newKey(),
  index: 0,
  route: isPageAddress(firstHash) ? readRoute(firstHash) : { page: "home" },
};

const listeners = new Set<() => void>();
const scrollPositions = new Map<string, number>();

function show(entry: Entry) {
  if (
    entry.key === current.key &&
    linkTo(entry.route) === linkTo(current.route)
  ) {
    return;
  }

  scrollPositions.set(current.key, window.scrollY);
  current = entry;
  listeners.forEach((listener) => listener());
}

// Remembers which step this is, so Back can recognise it later.
function label({ key, index }: Entry, address?: string) {
  window.history.replaceState({ key, index }, "", address);
}

function readAddress() {
  const { hash } = window.location;

  if (isEmailLink(hash)) {
    // A used link must not stay in the history. A new one needs a fresh start.
    if (hash === firstHash) label(current, linkTo(current.route));
    else window.location.reload();
    return;
  }

  if (!isPageAddress(hash)) return;

  const route = readRoute(hash);
  const saved = window.history.state as Partial<Entry> | null;

  if (saved?.key && typeof saved.index === "number") {
    show({ key: saved.key, index: saved.index, route });
    return;
  }

  // A link was clicked or an address was typed.
  const entry =
    linkTo(route) === linkTo(current.route)
      ? current
      : { key: newKey(), index: current.index + 1, route };

  label(entry);
  show(entry);
}

// The app puts the scroll position back itself, once the page is showing.
window.history.scrollRestoration = "manual";
window.addEventListener("popstate", readAddress);
window.addEventListener("hashchange", readAddress);

if (isPageAddress(firstHash)) {
  const saved = window.history.state as Partial<Entry> | null;

  if (saved?.key && typeof saved.index === "number") {
    current = { ...current, key: saved.key, index: saved.index };
  } else {
    label(current);
  }
}

// Opens a page. Opening the page you are already on starts it afresh.
export function navigate(route: Route) {
  const address = linkTo(route);
  const again = address === linkTo(current.route);

  const entry = {
    key: newKey(),
    index: again ? current.index : current.index + 1,
    route,
  };

  if (again) label(entry, address);
  else {
    const { key, index } = entry;
    window.history.pushState({ key, index }, "", address);
  }

  show(entry);
}

// Changes the address of the page you are on, without adding a step to Back.
export function updateAddress(key: string, route: Route) {
  if (key !== current.key) return;

  const entry = { ...current, route };

  label(entry, linkTo(route));
  show(entry);
}

// Goes back, or to the feed when this page was opened straight from a link.
export function goBack() {
  if (current.index > 0) window.history.back();
  else navigate({ page: "home" });
}

export const currentEntry = () => current;

export const scrollPositionOf = (key: string) => scrollPositions.get(key) ?? 0;

// Takes an address that isn't a page, such as #privacy or a failed email link,
// out of the address bar.
export function restoreAddress() {
  label(current, linkTo(current.route));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useEntry(): Entry {
  return useSyncExternalStore(subscribe, currentEntry);
}
