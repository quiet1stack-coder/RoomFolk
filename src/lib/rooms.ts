import { supabase } from "./supabase";

export const PAGE_SIZE = 20;

// A room's second photo onwards. Its first photo is in the room's photo_path.
export type ExtraPhoto = {
  id: string;
  photo_path: string;
  added_order: number;
};

export type ProductTag = {
  id: string;
  // Which extra photo the marker is on. Empty means the room's first photo.
  photo_id: string | null;
  x_pct: number;
  y_pct: number;
  name: string;
  retailer: string | null;
  product_url: string | null;
};

export type Room = {
  id: string;
  owner_id: string;
  title: string;
  category: string;
  photo_path: string | null;
  created_at: string;
  room_photos: ExtraPhoto[];
  like_count: number;
  product_tags: ProductTag[];
  creatorName: string | null;
  creatorAvatar: string | null;
};

export type Creator = {
  id: string;
  username: string;
  bio: string | null;
  avatar_path: string | null;
};

export type ItemResult = ProductTag & { room: Room };

type RoomRow = Omit<Room, "creatorName" | "creatorAvatar">;

// Which list of rooms to show. Every list is newest first.
export type RoomSource =
  | { kind: "all" | "saved" | "following"; category?: string }
  | { kind: "creator"; creatorId: string }
  | { kind: "search"; text: string };

const roomColumns =
  "id, owner_id, title, category, photo_path, created_at, like_count, " +
  "room_photos(id, photo_path, added_order), " +
  "product_tags(id, photo_id, x_pct, y_pct, name, retailer, product_url)";

function startQuery(source: RoomSource) {
  switch (source.kind) {
    case "search":
      // The text is sent as a value, never as part of a command or a filter.
      return supabase
        .rpc("search_rooms", { search_text: source.text })
        .select(roomColumns);

    case "following":
      return supabase.rpc("followed_rooms").select(roomColumns);

    case "saved":
      // The database only returns your own saves, so this keeps the rooms you saved.
      return supabase
        .from("rooms")
        .select(`${roomColumns}, saved_rooms!inner()`);

    case "creator":
      return supabase
        .from("rooms")
        .select(roomColumns)
        .eq("owner_id", source.creatorId);

    default:
      return supabase.from("rooms").select(roomColumns);
  }
}

async function addCreators(rows: RoomRow[]): Promise<Room[]> {
  const ownerIds = [...new Set(rows.map((row) => row.owner_id))];
  const creators = new Map<
    string,
    { username: string; avatar_path: string | null }
  >();

  if (ownerIds.length > 0) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, avatar_path")
      .in("id", ownerIds);

    // Rooms are still worth showing without their creators' names.
    if (error) console.error("Creator names unavailable:", error.message);

    data?.forEach((profile) => creators.set(profile.id, profile));
  }

  return rows.map((row) => ({
    ...row,
    creatorName: creators.get(row.owner_id)?.username ?? null,
    creatorAvatar: creators.get(row.owner_id)?.avatar_path ?? null,
  }));
}

// Loads one page of published rooms. Pass the last page's "next" to get more.
export async function loadRooms(
  source: RoomSource,
  from: string | null
): Promise<{ rooms: Room[]; next: string | null }> {
  let query = startQuery(source).eq("is_public", true);

  if ("category" in source && source.category) {
    // Some early rooms say "living room" instead of "Living Room".
    query = query.ilike("category", source.category);
  }

  if (from) query = query.lte("created_at", from);

  // One extra row tells us whether, and from where, there is another page.
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .limit(PAGE_SIZE + 1);

  if (error) throw error;

  const rows = (data ?? []) as unknown as RoomRow[];

  return {
    rooms: await addCreators(rows.slice(0, PAGE_SIZE)),
    next: rows[PAGE_SIZE]?.created_at ?? null,
  };
}

// One published room, or null when it doesn't exist or isn't visible to you.
export async function loadRoom(id: string): Promise<Room | null> {
  const { data, error } = await supabase
    .from("rooms")
    .select(roomColumns)
    .eq("id", id)
    .eq("is_public", true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return (await addCreators([data as unknown as RoomRow]))[0];
}

export async function searchCreators(text: string): Promise<Creator[]> {
  const { data, error } = await supabase
    .rpc("search_creators", { search_text: text })
    .select("id, username, bio, avatar_path")
    .order("username")
    .limit(PAGE_SIZE);

  if (error) throw error;

  return (data ?? []) as Creator[];
}

export async function searchItems(text: string): Promise<ItemResult[]> {
  const { data, error } = await supabase
    .rpc("search_items", { search_text: text })
    .select(
      "id, photo_id, x_pct, y_pct, name, retailer, product_url, " +
        `rooms!inner(${roomColumns})`
    )
    .order("name")
    .limit(PAGE_SIZE);

  if (error) throw error;

  const items = (data ?? []) as unknown as (ProductTag & {
    rooms: RoomRow;
  })[];
  const rooms = await addCreators(items.map((item) => item.rooms));

  return items.map(({ rooms: _room, ...item }, index) => ({
    ...item,
    room: rooms[index],
  }));
}

// Only secure web links are ever opened.
export function validProductUrl(url: string | null): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url.trim());

    return parsed.protocol === "https:" ? parsed.href : null;
  } catch {
    return null;
  }
}
