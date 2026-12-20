"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import MapView from "@/components/MapView";
import PinDetailModal, { type PinEditPatch } from "@/components/PinDetailModal";
import { GemTipsSelector } from "@/components/GemTipsSelector";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { usePinMutations } from "@/lib/usePinMutations";
import { reverseGeocode, searchPlace, type GeocodeResult } from "@/lib/geocode";
import {
  importPhotoFromUrl,
  isManagedPhotoUrl,
  uploadPinPhoto,
  validatePhotoFile,
} from "@/lib/uploadPinPhoto";
import type { MapPin } from "@/lib/pin";

export default function AddPinMap({
  existingPins,
  initialHiddenGem = false,
  locale = "en",
}: {
  existingPins: MapPin[];
  initialHiddenGem?: boolean;
  locale?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const supabase = createClient();
  const { user, loading: authLoading } = useAuth();
  const { updatePin: updatePinMut, deletePin: deletePinMut } = usePinMutations();

  const [pins, setPins] = useState<MapPin[]>(existingPins);
  const [draft, setDraft] = useState<{
    lat: number;
    lng: number;
    city: string;
    country: string;
  } | null>(null);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoMode, setPhotoMode] = useState<"upload" | "link">("upload");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [visitedAt, setVisitedAt] = useState("");
  const [tags, setTags] = useState("");
  const [notes, setNotes] = useState("");
  const [isHiddenGem, setIsHiddenGem] = useState(initialHiddenGem);
  const [gemTips, setGemTips] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState<MapPin | null>(null);
  const [relocating, setRelocating] = useState(false);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const [flyTo, setFlyTo] = useState<{
    center: [number, number];
    zoom?: number;
    nonce: number;
  } | null>(null);
  const flyNonceRef = useRef(0);

  useEffect(() => {
    const q = query.trim();
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (q.length < 3) {
      timer = setTimeout(() => {
        if (cancelled) return;
        setResults([]);
        setShowDropdown(false);
      }, 0);
    } else {
      timer = setTimeout(async () => {
        if (cancelled) return;
        setSearching(true);
        const r = await searchPlace(q);
        if (cancelled) return;
        setResults(r);
        setShowDropdown(true);
        setSearching(false);
      }, 400);
    }
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (!searchBoxRef.current) return;
      if (!searchBoxRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  function handleFileChange(file: File | null) {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }
    const v = validatePhotoFile(file);
    if (!v.ok) {
      setError(v.reason === "size" ? t("Add.photoTooLarge") : t("Add.photoInvalidType"));
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }
    setError(null);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  function switchPhotoMode(mode: "upload" | "link") {
    setPhotoMode(mode);
    setError(null);
    if (mode === "upload") {
      setPhotoUrl("");
    } else {
      handleFileChange(null);
    }
  }

  function pickResult(r: GeocodeResult) {
    setShowDropdown(false);
    setLocationError(null);
    setQuery(r.displayName.split(",")[0]);
    setDraft({ lat: r.lat, lng: r.lng, city: r.city, country: r.country });
    flyNonceRef.current += 1;
    setFlyTo({ center: [r.lng, r.lat], zoom: 14, nonce: flyNonceRef.current });
  }

  function handleDetectLocation() {
    if (locating) return;
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocationError(t("Add.locationUnsupported"));
      return;
    }

    setLocating(true);
    setLocationError(null);
    setError(null);
    setShowDropdown(false);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        setLocating(false);
        setLocationError(null);
        setShowDropdown(false);

        flyNonceRef.current += 1;
        setFlyTo({
          center: [longitude, latitude],
          zoom: 15,
          nonce: flyNonceRef.current,
        });

        if (relocating && active) {
          const targetActive = active;
          setReverseLoading(true);
          const place = await reverseGeocode(latitude, longitude);
          setReverseLoading(false);
          setRelocating(false);
          setActive({
            ...targetActive,
            lat: latitude,
            lng: longitude,
            city: place.city,
            country: place.country,
          });
          return;
        }

        setDraft({ lat: latitude, lng: longitude, city: "", country: "" });
        setReverseLoading(true);
        const place = await reverseGeocode(latitude, longitude);
        setDraft({
          lat: latitude,
          lng: longitude,
          city: place.city,
          country: place.country,
        });
        setReverseLoading(false);
      },
      (err) => {
        setLocating(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setLocationError(t("Add.locationDenied"));
            break;
          case err.POSITION_UNAVAILABLE:
            setLocationError(t("Add.locationUnavailable"));
            break;
          case err.TIMEOUT:
            setLocationError(t("Add.locationTimeout"));
            break;
          default:
            setLocationError(t("Add.locationError"));
            break;
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 60000,
      },
    );
  }

  async function handleMapClick(lng: number, lat: number) {
    setError(null);
    setLocationError(null);
    if (relocating && active) {
      setReverseLoading(true);
      const place = await reverseGeocode(lat, lng);
      setReverseLoading(false);
      setRelocating(false);
      setActive({
        ...active,
        lat,
        lng,
        city: place.city,
        country: place.country,
      });
      flyNonceRef.current += 1;
      setFlyTo({ center: [lng, lat], zoom: 14, nonce: flyNonceRef.current });
      return;
    }
    setDraft({ lat, lng, city: "", country: "" });
    setReverseLoading(true);
    const place = await reverseGeocode(lat, lng);
    setDraft({ lat, lng, city: place.city, country: place.country });
    setReverseLoading(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) {
      setError(t("Add.emptyDraft"));
      return;
    }

    let finalPhotoUrl = photoUrl.trim();
    if (photoMode === "upload") {
      if (!photoFile) {
        setError(t("Add.choosePhotoFirst"));
        return;
      }
      const v = validatePhotoFile(photoFile);
      if (!v.ok) {
        setError(v.reason === "size" ? t("Add.photoTooLarge") : t("Add.photoInvalidType"));
        return;
      }
      setSaving(true);
      setError(null);
      try {
        finalPhotoUrl = await uploadPinPhoto(photoFile);
      } catch {
        setSaving(false);
        setError(t("Errors.couldNotUploadPhoto"));
        return;
      }
    } else {
      if (!finalPhotoUrl) {
        setError(t("Add.choosePhotoFirst"));
        return;
      }
      if (!isManagedPhotoUrl(finalPhotoUrl)) {
        setSaving(true);
        setError(null);
        try {
          finalPhotoUrl = await importPhotoFromUrl(finalPhotoUrl);
        } catch {
          setSaving(false);
          setError(t("Errors.linkImportFailed"));
          return;
        }
      }
    }

    setSaving(true);
    setError(null);

    const {
      data: { user: currentUser },
    } = await supabase.auth.getUser();
    if (!currentUser) {
      setError(t("Auth.signInFirst"));
      setSaving(false);
      return;
    }

    let insertRes = await supabase
      .from("pins")
      .insert({
        user_id: currentUser.id,
        photo_url: finalPhotoUrl,
        lat: draft.lat,
        lng: draft.lng,
        city: draft.city,
        country: draft.country,
        notes: notes.trim(),
        title: title.trim() || null,
        visited_at: visitedAt || null,
        tags: tags.trim() || null,
        is_hidden_gem: isHiddenGem,
        gem_tips: isHiddenGem ? gemTips : [],
      })
      .select(
        "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags, is_hidden_gem, gem_tips",
      )
      .single();

    // Fallback for pre-migration DB
    if (
      insertRes.error &&
      (insertRes.error.code === "42703" ||
        insertRes.error.code === "PGRST204" ||
        insertRes.error.message.includes("is_hidden_gem") ||
        insertRes.error.message.includes("gem_tips"))
    ) {
      const legacy = await supabase
        .from("pins")
        .insert({
          user_id: currentUser.id,
          photo_url: finalPhotoUrl,
          lat: draft.lat,
          lng: draft.lng,
          city: draft.city,
          country: draft.country,
          notes: notes.trim(),
          title: title.trim() || null,
          visited_at: visitedAt || null,
          tags: tags.trim() || null,
        })
        .select(
          "id, photo_url, lat, lng, city, country, notes, created_at, user_id, title, visited_at, tags",
        )
        .single();
      insertRes = {
        ...legacy,
        data: legacy.data
          ? { ...legacy.data, is_hidden_gem: isHiddenGem, gem_tips: gemTips }
          : null,
      } as typeof insertRes;
    }

    setSaving(false);

    if (insertRes.error || !insertRes.data) {
      setError(insertRes.error?.message ?? t("Errors.couldNotSavePin"));
      return;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", currentUser.id)
      .single();

    const data = insertRes.data;
    const newPin: MapPin = {
      ...data,
      owner_id: data.user_id,
      owner_display_name: profile?.display_name ?? t("Fallback.pinner"),
      owner_avatar_url: profile?.avatar_url ?? "",
      title: data.title,
      visited_at: data.visited_at,
      tags: data.tags,
      is_hidden_gem: Boolean(data.is_hidden_gem),
      gem_tips: Array.isArray(data.gem_tips) ? data.gem_tips : [],
    };

    setPins((prev) => [newPin, ...prev]);
    setDraft(null);
    handleFileChange(null);
    setPhotoMode("upload");
    setPhotoUrl("");
    setTitle("");
    setVisitedAt("");
    setTags("");
    setNotes("");
    setGemTips([]);
    router.refresh();
  }

  async function updatePin(id: string, patch: PinEditPatch) {
    const { ok } = await updatePinMut(id, patch, { setPins, setActive });
    if (!ok) setError(t("Errors.couldNotUpdatePin"));
    setRelocating(false);
  }

  async function deletePin(id: string) {
    const { ok } = await deletePinMut(id, { setPins, setActive });
    if (!ok) setError(t("Errors.couldNotDeletePin"));
    setRelocating(false);
  }

  const isActiveMine =
    !authLoading && Boolean(user && active && active.owner_id === user.id);

  const inputClass =
    "mt-1.5 w-full rounded-lg border border-border bg-surface-2/80 px-3.5 py-2 text-sm text-ink outline-none focus:border-magenta focus:bg-surface focus:ring-2 focus:ring-magenta/15";
  const labelClass =
    "font-typewriter block text-[11px] font-bold uppercase tracking-wider text-ink";

  return (
    <div className="space-y-6">
      {/* Full-width Taped Field Map with overlaid search & floating location bar (exact new-pin.png layout) */}
      <div className="relative rounded-md border-2 border-ink/55 bg-surface-2 p-1.5 shadow-xs">
        {/* 4 Corner diagonal tape strips matching new-pin.png */}
        <div
          aria-hidden
          className="scotch-tape absolute -left-4 -top-2 z-20 h-4 w-16 -rotate-45"
        />
        <div
          aria-hidden
          className="scotch-tape absolute -right-4 -top-2 z-20 h-4 w-16 rotate-45"
        />
        <div
          aria-hidden
          className="scotch-tape absolute -bottom-2 -left-4 z-20 h-4 w-16 rotate-45"
        />
        <div
          aria-hidden
          className="scotch-tape absolute -bottom-2 -right-4 z-20 h-4 w-16 -rotate-45"
        />

        {/* Overlaid Place-name search & current location button inside top of map */}
        <div
          ref={searchBoxRef}
          className="absolute inset-x-4 top-4 z-30 mx-auto max-w-3xl"
        >
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <svg
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => results.length && setShowDropdown(true)}
                placeholder={t("Add.searchPlaceholder")}
                className="w-full rounded-lg border border-border bg-surface/95 py-2 pl-10 pr-4 text-sm text-ink shadow-sm backdrop-blur-xs outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/20"
              />
              {searching && (
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2">
                  <span className="inline-block h-2 w-2 animate-ping rounded-full bg-magenta" />
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={locating}
              aria-label={locating ? t("Add.locating") : t("Add.useCurrentLocation")}
              title={locating ? t("Add.locating") : t("Add.useCurrentLocation")}
              className="font-typewriter inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface/95 px-3 py-2 text-xs font-bold text-ink shadow-sm backdrop-blur-xs transition hover:border-magenta hover:text-magenta focus-visible:border-magenta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-magenta/20 disabled:cursor-wait disabled:opacity-75"
            >
              {locating ? (
                <span className="relative flex h-4 w-4 items-center justify-center" aria-hidden="true">
                  <span className="absolute inline-flex h-3 w-3 animate-ping rounded-full bg-magenta/60" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-magenta" />
                </span>
              ) : (
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="7" />
                  <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
                  <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
              )}
              <span className="hidden sm:inline">
                {locating ? t("Add.locating") : t("Add.useCurrentLocation")}
              </span>
            </button>
          </div>

          {locationError && (
            <div
              role="alert"
              className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-danger/45 bg-surface/95 px-3 py-1.5 text-xs text-danger shadow-sm backdrop-blur-xs"
            >
              <span className="font-typewriter">{locationError}</span>
              <button
                type="button"
                onClick={() => setLocationError(null)}
                aria-label={t("Modal.close")}
                className="shrink-0 rounded px-1 text-sm leading-none text-danger/80 transition hover:bg-danger/10 hover:text-danger"
              >
                ×
              </button>
            </div>
          )}

          {showDropdown && results.length > 0 && (
            <ul className="mt-1 w-full overflow-hidden rounded-lg border border-border bg-surface py-1 shadow-lg">
              {results.map((r, i) => (
                <li key={`${r.lat},${r.lng}-${i}`}>
                  <button
                    type="button"
                    onClick={() => pickResult(r)}
                    className="flex w-full items-start gap-2 px-4 py-2 text-left text-sm hover:bg-surface-2"
                  >
                    <span className="text-magenta">📍</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-ink">
                        {r.displayName.split(",")[0]}
                      </span>
                      <span className="font-typewriter block truncate text-xs text-ink-muted">
                        {r.displayName}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Map Canvas */}
        <div className="overflow-hidden border border-border/70">
          <MapView
            pins={pins}
            draftMarker={
              draft
                ? {
                    lat: draft.lat,
                    lng: draft.lng,
                    variant: isHiddenGem ? "gem" : "pin",
                  }
                : null
            }
            locale={locale}
            initialZoom={5}
            onMapClick={handleMapClick}
            onPinClick={(pin) => setActive(pin)}
            flyTo={flyTo ?? undefined}
            className="h-[46vh] min-h-[320px] w-full"
          />
        </div>

        {/* Floating bottom-left Pin location archival bar matching new-pin.png */}
        <div className="absolute -bottom-3.5 left-5 z-20 flex max-w-[calc(100%-2.5rem)] flex-wrap items-center gap-2 rounded border border-border bg-surface px-3 py-1.5 text-xs shadow-sm">
          <span className="rounded bg-kraft px-2 py-0.5 font-semibold text-ink">
            • {t("Add.pinLocation")}
          </span>
          {draft ? (
            <>
              <span className="font-typewriter font-bold text-ink">
                {draft.lat.toFixed(4)}, {draft.lng.toFixed(4)}
              </span>
              <span className="truncate text-ink-muted">
                {reverseLoading
                  ? t("Add.lookingUp")
                  : [draft.city, draft.country].filter(Boolean).join(", ") ||
                    t("Add.unknownSpot")}
              </span>
            </>
          ) : (
            <span className="text-ink-muted">{t("Add.emptyDraft")}</span>
          )}
        </div>
      </div>

      {/* Entry Form matching new-pin.png 3-column layout + Hidden Gem Selector */}
      <form onSubmit={handleSave} className="space-y-5 pt-3">
        {/* Hidden Gem Toggle + Know-Before-You-Go Tag Picker */}
        <GemTipsSelector
          isHiddenGem={isHiddenGem}
          onToggleHiddenGem={setIsHiddenGem}
          gemTips={gemTips}
          onChangeGemTips={setGemTips}
          locale={locale}
        />

        <div className="grid gap-5 lg:grid-cols-[1fr_1.15fr_1.1fr]">
          {/* Col 1: Upload Photo Polaroid Box */}
          <div>
            <span className={labelClass}>{t("Add.uploadPhoto")}</span>
            {photoMode === "upload" ? (
              <div className="mt-1.5 flex min-h-[218px] flex-col items-center justify-center rounded-lg border border-dashed border-kraft-line bg-surface-2/40 p-4 text-center">
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                  />
                  <div className="polaroid relative mx-auto w-36 -rotate-1 p-1.5">
                    <div
                      aria-hidden
                      className="scotch-tape absolute -top-2.5 left-1/2 z-10 h-4 w-12 -translate-x-1/2"
                    />
                    {photoPreview ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={photoPreview}
                        alt="preview"
                        className="aspect-square w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 bg-surface-2 px-2 text-ink-muted">
                        <span className="text-2xl text-magenta" aria-hidden>
                          📷
                        </span>
                        <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider">
                          {t("Add.chooseFile")}
                        </span>
                      </div>
                    )}
                  </div>
                </label>

                <button
                  type="button"
                  onClick={() => switchPhotoMode("link")}
                  className="mt-3 text-xs text-ink-muted underline hover:text-magenta"
                >
                  ({t("Add.orPasteLink")})
                </button>
              </div>
            ) : (
              <div className="mt-1.5 flex min-h-[218px] flex-col justify-between rounded-lg border border-dashed border-kraft-line bg-surface-2/40 p-4">
                <div>
                  <input
                    type="url"
                    required
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    placeholder={t("Add.photoPlaceholder")}
                    className={inputClass}
                  />
                  {photoUrl && (
                    <div className="polaroid mt-3 overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photoUrl}
                        alt="preview"
                        className="max-h-32 w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
                        }}
                      />
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => switchPhotoMode("upload")}
                  className="mt-3 text-xs text-ink-muted underline hover:text-magenta"
                >
                  ({t("Add.useUploadInstead")})
                </button>
              </div>
            )}
          </div>

          {/* Col 2: Title, Date Visited, Tags */}
          <div className="space-y-3.5">
            <label className={labelClass}>
              {t("Add.title")} <span className="text-ink-muted">{t("Common.optional")}</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("Add.titlePlaceholder")}
                className={inputClass}
              />
            </label>

            <label className={labelClass}>
              {t("Add.dateVisited")}{" "}
              <span className="text-ink-muted">{t("Common.optional")}</span>
              <input
                type="date"
                value={visitedAt}
                onChange={(e) => setVisitedAt(e.target.value)}
                className={inputClass}
              />
            </label>

            <label className={labelClass}>
              {t("Add.tags")} <span className="text-ink-muted">{t("Add.commaSeparated")}</span>
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder={t("Add.tagsPlaceholder")}
                className={inputClass}
              />
            </label>
          </div>

          {/* Col 3: Ruled Memo + Save / Cancel buttons */}
          <div className="flex flex-col justify-between gap-3.5">
            <label className={labelClass}>
              {t("Add.memo")} <span className="text-ink-muted">{t("Common.optional")}</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                placeholder={t("Add.memoPlaceholder")}
                className={`${inputClass} journal-lined min-h-[112px]`}
              />
            </label>

            {error && (
              <p className="font-typewriter rounded-lg border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger">
                {error}
              </p>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={saving}
                className={`font-typewriter w-full rounded-lg px-4 py-2.5 text-xs font-bold uppercase tracking-widest text-white shadow-xs transition hover:opacity-92 disabled:opacity-55 ${
                  isHiddenGem ? "bg-sun" : "bg-magenta"
                }`}
              >
                {saving
                  ? photoMode === "link" && !isManagedPhotoUrl(photoUrl.trim())
                    ? t("Add.importing")
                    : t("Add.saving")
                  : isHiddenGem
                    ? `💎 ${t("HiddenGem.pinGemCta").replace("+ ", "")}`
                    : t("Add.save")}
              </button>

              <button
                type="button"
                onClick={() => {
                  setDraft(null);
                  setError(null);
                  setLocationError(null);
                  router.push("/");
                }}
                className="font-typewriter w-full rounded-lg border border-border bg-surface-2 px-4 py-2 text-xs font-bold uppercase tracking-widest text-ink transition hover:bg-kraft"
              >
                {t("Add.cancel")}
              </button>
            </div>
          </div>
        </div>
      </form>

      {active && (
        <PinDetailModal
          key={active.id}
          pin={active}
          onClose={() => {
            setActive(null);
            setRelocating(false);
          }}
          canEdit={Boolean(isActiveMine)}
          onSave={isActiveMine ? (patch) => updatePin(active.id, patch) : undefined}
          onDelete={isActiveMine ? (id) => deletePin(id) : undefined}
          onRelocate={isActiveMine ? () => setRelocating((v) => !v) : undefined}
          relocating={relocating}
        />
      )}
    </div>
  );
}
