import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";
import type { MapPin } from "@/lib/pin";

type RawPinRow = {
  id: string;
  photo_url: string;
  photo_urls?: string[] | null;
  lat: number;
  lng: number;
  city: string;
  country: string;
  notes: string;
  created_at: string;
  user_id: string;
  title: string | null;
  visited_at: string | null;
  tags: string | null;
  is_hidden_gem?: boolean | null;
  gem_tips?: string[] | null;
  profiles: { display_name: string; avatar_url: string } | null;
};

const FULL_SELECT =
  "id, photo_url, photo_urls, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, is_hidden_gem, gem_tips, profiles!inner ( display_name, avatar_url )";

const GEM_SELECT =
  "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, is_hidden_gem, gem_tips, profiles!inner ( display_name, avatar_url )";

const LEGACY_SELECT =
  "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, profiles!inner ( display_name, avatar_url )";

export function mapPinRow(
  row: RawPinRow,
  fallbackName: string,
  fallbackAvatar = "",
): MapPin {
  const normalizedPhotos =
    Array.isArray(row.photo_urls) && row.photo_urls.length > 0
      ? row.photo_urls.filter(Boolean)
      : row.photo_url
        ? [row.photo_url]
        : [];
  return {
    id: row.id,
    photo_url: normalizedPhotos[0] ?? row.photo_url,
    photo_urls: normalizedPhotos,
    lat: row.lat,
    lng: row.lng,
    city: row.city ?? "",
    country: row.country ?? "",
    notes: row.notes ?? "",
    created_at: row.created_at,
    owner_id: row.user_id,
    owner_display_name: row.profiles?.display_name ?? fallbackName,
    owner_avatar_url: row.profiles?.avatar_url ?? fallbackAvatar,
    title: row.title,
    visited_at: row.visited_at,
    tags: row.tags,
    is_hidden_gem: Boolean(row.is_hidden_gem),
    gem_tips: Array.isArray(row.gem_tips) ? row.gem_tips : [],
  };
}

/**
 * Fetch pins with graceful fallback if optional migration columns
 * (`photo_urls`, `is_hidden_gem`, `gem_tips`) haven't been applied in Supabase yet.
 * Also strips hidden gems for guests on the app layer as defense-in-depth.
 */
export async function fetchPins(
  supabase: SupabaseClient<Database>,
  opts: {
    userId?: string;
    isSignedIn: boolean;
    fallbackName: string;
    fallbackAvatar?: string;
  },
): Promise<{ pins: MapPin[]; error: Error | null }> {
  let q = supabase
    .from("pins")
    .select(FULL_SELECT)
    .order("created_at", { ascending: false });
  if (opts.userId) q = q.eq("user_id", opts.userId);

  let res = await q;

  // Fallback if `photo_urls` migration hasn't run yet.
  if (
    res.error &&
    (res.error.code === "42703" ||
      res.error.code === "PGRST204" ||
      res.error.message.includes("photo_urls"))
  ) {
    let gemQ = supabase
      .from("pins")
      .select(GEM_SELECT)
      .order("created_at", { ascending: false });
    if (opts.userId) gemQ = gemQ.eq("user_id", opts.userId);
    res = (await gemQ) as unknown as typeof res;
  }

  // Fallback for pre-migration DB where is_hidden_gem/gem_tips don't exist yet.
  if (
    res.error &&
    (res.error.code === "42703" ||
      res.error.code === "PGRST204" ||
      res.error.message.includes("is_hidden_gem") ||
      res.error.message.includes("gem_tips"))
  ) {
    let legacyQ = supabase
      .from("pins")
      .select(LEGACY_SELECT)
      .order("created_at", { ascending: false });
    if (opts.userId) legacyQ = legacyQ.eq("user_id", opts.userId);
    res = (await legacyQ) as unknown as typeof res;
  }

  if (res.error) {
    return { pins: [], error: new Error(res.error.message) };
  }

  const rows = (res.data ?? []) as unknown as RawPinRow[];
  const mapped = rows
    .map((r) => mapPinRow(r, opts.fallbackName, opts.fallbackAvatar))
    .filter((p) => opts.isSignedIn || !p.is_hidden_gem);

  return { pins: mapped, error: null };
}
