"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  driveFileIdFromUrl,
  storagePathFromUrl,
} from "@/lib/uploadPinPhoto";
import { MAX_PIN_PHOTOS, type MapPin } from "@/lib/pin";
import type { PinEditPatch } from "@/components/PinDetailModal";

const SELECT =
  "id, photo_url, photo_urls, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, is_hidden_gem, gem_tips";
const GEM_SELECT =
  "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, is_hidden_gem, gem_tips";
const LEGACY_SELECT =
  "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags";

function normalizeUrls(primary: string, list?: string[] | null): string[] {
  const raw = Array.isArray(list) && list.length > 0 ? list : primary ? [primary] : [];
  const out: string[] = [];
  for (const item of raw) {
    const clean = (item ?? "").trim();
    if (!clean || out.includes(clean)) continue;
    out.push(clean);
    if (out.length >= MAX_PIN_PHOTOS) break;
  }
  return out;
}

/** Best-effort removal of a stored photo (Supabase Storage or legacy Drive). */
function cleanupStoredPhoto(url: string | null | undefined) {
  if (!url) return;
  const storagePath = storagePathFromUrl(url);
  if (storagePath) {
    fetch("/api/storage", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: storagePath }),
    }).catch(() => {});
    return;
  }
  const fileId = driveFileIdFromUrl(url);
  if (fileId) {
    fetch(`/api/photo/${fileId}`, { method: "DELETE" }).catch(() => {});
  }
}

/**
 * Shared client-side pin mutation + local-state sync helpers.
 * Used by HomeMap, UserMap and AddPinMap to keep behavior consistent.
 * RLS on the `pins` table enforces auth.uid() = user_id for update/delete.
 */
export function usePinMutations() {
  const router = useRouter();
  const supabase = createClient();

  const updatePin = useCallback(
    async (
      id: string,
      patch: PinEditPatch,
      opts: {
        setPins: React.Dispatch<React.SetStateAction<MapPin[]>>;
        setActive?: React.Dispatch<React.SetStateAction<MapPin | null>>;
      },
    ): Promise<{ ok: boolean }> => {
      // Grab existing photo URLs so we can clean up any removed stored files.
      let existingUrls: string[] = [];
      const existingFull = await supabase
        .from("pins")
        .select("photo_url, photo_urls")
        .eq("id", id)
        .single();
      if (!existingFull.error && existingFull.data) {
        existingUrls = normalizeUrls(
          existingFull.data.photo_url,
          existingFull.data.photo_urls,
        );
      } else {
        const existingLegacy = await supabase
          .from("pins")
          .select("photo_url")
          .eq("id", id)
          .single();
        if (existingLegacy.data?.photo_url) {
          existingUrls = [existingLegacy.data.photo_url];
        }
      }

      const nextUrls = normalizeUrls(patch.photo_url, patch.photo_urls);
      const coverUrl = nextUrls[0] ?? patch.photo_url;

      let { data, error } = await supabase
        .from("pins")
        .update({
          photo_url: coverUrl,
          photo_urls: nextUrls,
          lat: patch.lat,
          lng: patch.lng,
          city: patch.city,
          country: patch.country,
          notes: patch.notes,
          title: patch.title,
          visited_at: patch.visited_at,
          tags: patch.tags,
          is_hidden_gem: patch.is_hidden_gem ?? false,
          gem_tips: patch.gem_tips ?? [],
        })
        .eq("id", id)
        .select(SELECT)
        .single();

      // Fallback if `photo_urls` migration hasn't run yet.
      if (
        error &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          error.message.includes("photo_urls"))
      ) {
        const gemRes = await supabase
          .from("pins")
          .update({
            photo_url: coverUrl,
            lat: patch.lat,
            lng: patch.lng,
            city: patch.city,
            country: patch.country,
            notes: patch.notes,
            title: patch.title,
            visited_at: patch.visited_at,
            tags: patch.tags,
            is_hidden_gem: patch.is_hidden_gem ?? false,
            gem_tips: patch.gem_tips ?? [],
          })
          .eq("id", id)
          .select(GEM_SELECT)
          .single();
        data = gemRes.data ? { ...gemRes.data, photo_urls: nextUrls } : null;
        error = gemRes.error;
      }

      if (
        error &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          error.message.includes("is_hidden_gem") ||
          error.message.includes("gem_tips"))
      ) {
        const legacyRes = await supabase
          .from("pins")
          .update({
            photo_url: coverUrl,
            lat: patch.lat,
            lng: patch.lng,
            city: patch.city,
            country: patch.country,
            notes: patch.notes,
            title: patch.title,
            visited_at: patch.visited_at,
            tags: patch.tags,
          })
          .eq("id", id)
          .select(LEGACY_SELECT)
          .single();
        data = legacyRes.data
          ? {
              ...legacyRes.data,
              photo_urls: nextUrls,
              is_hidden_gem: patch.is_hidden_gem ?? false,
              gem_tips: patch.gem_tips ?? [],
            }
          : null;
        error = legacyRes.error;
      }

      if (error || !data) {
        return { ok: false };
      }

      const savedUrls = normalizeUrls(data.photo_url, data.photo_urls);
      const updatedFields = {
        photo_url: savedUrls[0] ?? data.photo_url,
        photo_urls: savedUrls,
        lat: data.lat,
        lng: data.lng,
        city: data.city,
        country: data.country,
        notes: data.notes,
        title: data.title,
        visited_at: data.visited_at,
        tags: data.tags,
        is_hidden_gem: Boolean(data.is_hidden_gem),
        gem_tips: Array.isArray(data.gem_tips) ? data.gem_tips : [],
      };

      opts.setPins((prev) =>
        prev.map((p) => (p.id === id ? { ...p, ...updatedFields } : p)),
      );
      opts.setActive?.((prev) =>
        prev && prev.id === id ? { ...prev, ...updatedFields } : prev,
      );

      router.refresh();

      // Remove any old stored files that are no longer referenced (best-effort).
      const savedSet = new Set(savedUrls);
      for (const oldUrl of existingUrls) {
        if (!savedSet.has(oldUrl)) {
          cleanupStoredPhoto(oldUrl);
        }
      }

      return { ok: true };
    },
    [supabase, router],
  );

  const deletePin = useCallback(
    async (
      id: string,
      opts: {
        setPins: React.Dispatch<React.SetStateAction<MapPin[]>>;
        setActive?: React.Dispatch<React.SetStateAction<MapPin | null>>;
      },
    ): Promise<{ ok: boolean }> => {
      // Grab all photo URLs before the row disappears (for file cleanup).
      let urlsToCleanup: string[] = [];
      const existingFull = await supabase
        .from("pins")
        .select("photo_url, photo_urls")
        .eq("id", id)
        .single();
      if (!existingFull.error && existingFull.data) {
        urlsToCleanup = normalizeUrls(
          existingFull.data.photo_url,
          existingFull.data.photo_urls,
        );
      } else {
        const existingLegacy = await supabase
          .from("pins")
          .select("photo_url")
          .eq("id", id)
          .single();
        if (existingLegacy.data?.photo_url) {
          urlsToCleanup = [existingLegacy.data.photo_url];
        }
      }

      const { error } = await supabase.from("pins").delete().eq("id", id);
      if (error) return { ok: false };

      // Best-effort: remove all stored files so nothing orphans.
      for (const url of urlsToCleanup) {
        cleanupStoredPhoto(url);
      }

      opts.setPins((prev) => prev.filter((p) => p.id !== id));
      opts.setActive?.((prev) => (prev?.id === id ? null : prev));
      router.refresh();
      return { ok: true };
    },
    [supabase, router],
  );

  return { updatePin, deletePin };
}