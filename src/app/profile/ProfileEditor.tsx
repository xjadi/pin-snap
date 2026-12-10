"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import {
  FLAG_VIEWBOX,
  GENDER_OPTIONS,
  NATIONALITIES,
  TRAVEL_INTERESTS,
  formatDefaultPassportNo,
  getDefaultGenderAvatar,
  getNationalityByNameOrCode,
  getNationalityLabel,
  hasCustomPassportAvatar,
  mergeProfileWithLocalExtras,
  normalizeProfilePassport,
  resolvePassportAvatar,
  saveProfilePassport,
  type GenderOption,
  type GenderOptionMeta,
  type NationalityOption,
  type ProfilePassportData,
  type RawProfileRow,
  type TravelInterestMeta,
} from "@/lib/profilePassport";
import { uploadPinPhoto, validatePhotoFile } from "@/lib/uploadPinPhoto";

const PASSPORT_LOCAL_STORAGE_PREFIX = "pinsnap_passport_ext_v1_";

function subscribeStorage(onStoreChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
}

function getLocalPassportSnapshot(userId: string): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    return window.localStorage.getItem(`${PASSPORT_LOCAL_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

/** Hydrate a profile with localStorage fallback extras safely across SSR & React 19. */
export function useMergedPassportProfile(
  profile: ProfilePassportData | RawProfileRow | undefined,
): ProfilePassportData {
  const userId = profile?.id ?? "";
  const localSnapshot = useSyncExternalStore(
    subscribeStorage,
    () => getLocalPassportSnapshot(userId),
    () => null,
  );

  return useMemo(() => {
    const base = normalizeProfilePassport(
      profile ?? {
        id: "",
        display_name: "",
        avatar_url: "",
        bio: "",
      },
    );
    if (!localSnapshot || !base.id) return base;
    return mergeProfileWithLocalExtras(base);
  }, [profile, localSnapshot]);
}

/** Crisp inline SVG national flag rendered from profilePassport flag elements. */
export function PassportFlagSvg({
  nationality,
  className = "h-6 w-9",
}: {
  nationality: NationalityOption;
  className?: string;
}) {
  return (
    <svg
      viewBox={FLAG_VIEWBOX}
      className={className}
      role="img"
      aria-label={nationality.countryName}
      overflow="hidden"
    >
      {nationality.flagElements.map((el, idx) => {
        switch (el.tag) {
          case "rect":
            return (
              <rect
                key={idx}
                x={el.x}
                y={el.y}
                width={el.width}
                height={el.height}
                rx={el.rx}
                fill={el.fill}
              />
            );
          case "circle":
            return (
              <circle
                key={idx}
                cx={el.cx}
                cy={el.cy}
                r={el.r}
                fill={el.fill}
                stroke={el.stroke}
                strokeWidth={el.strokeWidth}
              />
            );
          case "polygon":
            return <polygon key={idx} points={el.points} fill={el.fill} />;
          case "path":
            return (
              <path
                key={idx}
                d={el.d}
                fill={el.fill ?? "none"}
                stroke={el.stroke}
                strokeWidth={el.strokeWidth}
                strokeLinecap={el.strokeLinecap}
              />
            );
          case "line":
            return (
              <line
                key={idx}
                x1={el.x1}
                y1={el.y1}
                x2={el.x2}
                y2={el.y2}
                stroke={el.stroke}
                strokeWidth={el.strokeWidth}
              />
            );
        }
      })}
    </svg>
  );
}

function GenderIcon({
  icon,
  className = "h-4 w-4 shrink-0",
}: {
  icon: GenderOptionMeta["icon"];
  className?: string;
}) {
  switch (icon) {
    case "male":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="10" cy="14" r="5" />
          <path d="M13.6 10.4 19 5" />
          <path d="M14 5h5v5" />
        </svg>
      );
    case "female":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="9" r="5" />
          <path d="M12 14v7" />
          <path d="M9 18h6" />
        </svg>
      );
    case "transgender":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 16v6" />
          <path d="M9.5 19.5h5" />
          <path d="M14.8 9.2 19.5 4.5" />
          <path d="M15.5 4.5h4v4" />
          <path d="M9.2 9.2 4.5 4.5" />
          <path d="M8.5 4.5h-4v4" />
          <path d="M5.5 8.5 8.5 5.5" />
        </svg>
      );
    case "help_outline":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9.5a2.5 2.5 0 0 1 4.6 1.3c0 1.7-2.1 2-2.1 3.4" />
          <circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}

export function TravelInterestIcon({
  icon,
  className = "h-4 w-4 shrink-0",
}: {
  icon: TravelInterestMeta["icon"];
  className?: string;
}) {
  switch (icon) {
    case "photo_camera":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.2-2h5.4l1.2 2h1.6A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      );
    case "ramen_dining":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M4 12h16a8 8 0 0 1-16 0Z" />
          <path d="M8 20h8" />
          <path d="M7 12V5l13-1.5" />
          <path d="M10.5 12V6.8" />
          <path d="M7 7.5 20 6" />
        </svg>
      );
    case "scuba_diving":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <rect x="4" y="8" width="13" height="7" rx="3" />
          <path d="M10.5 15v-2.2a1.5 1.5 0 0 1 3 0V15" />
          <path d="M20 5v10a4 4 0 0 1-4 4h-2" />
        </svg>
      );
    case "hiking":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <circle cx="13" cy="5" r="1.8" />
          <path d="M9.5 20 11.5 13.5 14 15.5V20" />
          <path d="M8.5 13 11 9.5l3 1.5 2.5 1" />
          <path d="M17.5 10.5v9.5" />
          <path d="M7.5 9.5 6 12.5" />
        </svg>
      );
    case "local_cafe":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M5 7h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V7Z" />
          <path d="M16 8h2a2.5 2.5 0 0 1 0 5h-2" />
          <path d="M4 20h14" />
        </svg>
      );
    case "nightlife":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M4 6h10l-5 6.5L4 6Z" />
          <path d="M9 12.5V19" />
          <path d="M6.5 19h5" />
          <path d="M17 16V7l4-1v2.5" />
          <circle cx="15.5" cy="16.5" r="1.5" />
        </svg>
      );
  }
}

function EditNoteIcon({ className = "h-4 w-4 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4 7h11" />
      <path d="M4 11h11" />
      <path d="M4 15h6" />
      <path d="m14.5 18.5 5-5 1.8 1.8-5 5-2.3.5.5-2.3Z" />
    </svg>
  );
}

function UploadIcon({ className = "h-3.5 w-3.5 shrink-0" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M4 17v2a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}

/** Resize an image file into a compact client-side data URL if remote upload is unavailable. */
function fileToCompactDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_failed"));
    reader.onload = () => {
      const rawUrl = typeof reader.result === "string" ? reader.result : "";
      if (!rawUrl) {
        reject(new Error("empty_result"));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

interface PassportFormDraft {
  display_name?: string;
  avatar_url?: string;
  bio?: string;
  custom_traveler_id?: string;
  date_of_birth?: string;
  nationality?: string;
  gender?: GenderOption;
  travel_interests?: string[];
  other_interests?: string;
}

export default function ProfileEditor({
  initial,
  email,
  locale: localeProp,
  onSaved,
  onClose,
}: {
  initial: ProfilePassportData | RawProfileRow | undefined;
  email: string;
  locale?: string;
  onSaved?: (profile: ProfilePassportData) => void;
  onClose?: () => void;
}) {
  const t = useTranslations("Profile");
  const tCommon = useTranslations("Onboarding");
  const tFallback = useTranslations("Fallback");
  const activeLocale = useLocale();
  const locale = localeProp ?? activeLocale;
  const router = useRouter();
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hydratedInitial = useMergedPassportProfile(initial);
  const [draft, setDraft] = useState<PassportFormDraft>({});

  const displayName = draft.display_name ?? hydratedInitial.display_name;
  const avatarUrl = draft.avatar_url ?? hydratedInitial.avatar_url;
  const bio = draft.bio ?? hydratedInitial.bio;
  const customTravelerId =
    draft.custom_traveler_id ?? hydratedInitial.custom_traveler_id;
  const dateOfBirth = draft.date_of_birth ?? hydratedInitial.date_of_birth;
  const nationality = draft.nationality ?? hydratedInitial.nationality;
  const gender = draft.gender ?? hydratedInitial.gender;
  const travelInterests =
    draft.travel_interests ?? hydratedInitial.travel_interests;
  const otherInterests =
    draft.other_interests ?? hydratedInitial.other_interests;

  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [failedPortraitUrl, setFailedPortraitUrl] = useState<string | null>(
    null,
  );

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [savedWithLegacySchema, setSavedWithLegacySchema] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCustomPhoto = hasCustomPassportAvatar(avatarUrl);
  const displayedPortraitUrl = resolvePassportAvatar(avatarUrl, gender);
  const portraitError = failedPortraitUrl === displayedPortraitUrl;
  const selectedNationality = getNationalityByNameOrCode(nationality);
  const defaultPassportNo = hydratedInitial.id
    ? formatDefaultPassportNo(hydratedInitial.id)
    : "PS-2026-0001";

  function updateDraft(patch: PassportFormDraft) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setSaved(false);
  }

  function handleSelectGender(nextGender: GenderOption) {
    const nextPatch: PassportFormDraft = { gender: nextGender };
    // Sync the taped portrait immediately when using a default gender portrait
    if (!hasCustomPassportAvatar(avatarUrl)) {
      nextPatch.avatar_url = getDefaultGenderAvatar(nextGender);
    }
    updateDraft(nextPatch);
  }

  function handleResetPortrait() {
    updateDraft({ avatar_url: getDefaultGenderAvatar(gender) });
    setUploadNotice(null);
  }

  function toggleInterest(id: string) {
    const nextInterests = travelInterests.includes(id)
      ? travelInterests.filter((item) => item !== id)
      : [...travelInterests, id];
    updateDraft({ travel_interests: nextInterests });
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Reset input value so re-selecting the same file still fires onChange
    e.target.value = "";
    if (!file) return;

    setUploadNotice(null);
    setError(null);
    setSaved(false);

    const check = validatePhotoFile(file);
    if (!check.ok) {
      setUploadNotice(
        check.reason === "size" ? t("photoTooLarge") : t("photoInvalidType"),
      );
      return;
    }

    setUploading(true);
    try {
      const uploadedUrl = await uploadPinPhoto(file);
      updateDraft({ avatar_url: uploadedUrl });
    } catch {
      try {
        const previewDataUrl = await fileToCompactDataUrl(file);
        updateDraft({ avatar_url: previewDataUrl });
        setUploadNotice(t("uploadFailed"));
      } catch {
        setUploadNotice(t("uploadFailed"));
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    setSavedWithLegacySchema(false);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setError(tCommon("notLoggedIn"));
      setSaving(false);
      return;
    }

    const resolvedDisplayName =
      displayName.trim() || email.split("@")[0] || tFallback("pinner");
    const avatarToSave = isCustomPhoto
      ? avatarUrl.trim()
      : getDefaultGenderAvatar(gender);

    const result = await saveProfilePassport(supabase, user.id, {
      display_name: resolvedDisplayName,
      avatar_url: avatarToSave,
      bio: bio.trim(),
      custom_traveler_id: customTravelerId.trim(),
      date_of_birth: dateOfBirth.trim(),
      nationality: selectedNationality.name,
      gender,
      travel_interests: travelInterests,
      other_interests: otherInterests.trim(),
    });

    setSaving(false);

    if (!result.ok || !result.profile) {
      setError(result.error ?? "Failed to save passport.");
      return;
    }

    setDraft({
      display_name: result.profile.display_name,
      avatar_url: result.profile.avatar_url,
      bio: result.profile.bio,
      custom_traveler_id: result.profile.custom_traveler_id,
      date_of_birth: result.profile.date_of_birth,
      nationality: result.profile.nationality,
      gender: result.profile.gender,
      travel_interests: result.profile.travel_interests,
      other_interests: result.profile.other_interests,
    });
    setSaved(true);
    setSavedWithLegacySchema(result.usedLegacySchema);
    onSaved?.(result.profile);
    router.refresh();
  }

  return (
    <section
      aria-label={t("stampEditProfile")}
      className="relative pt-1 md:pt-8"
    >
      {/* Pinned Top Reminder Slip */}
      <div className="relative z-20 mx-auto mb-gutter-md max-w-sm -rotate-1 border border-outline bg-surface-container-low px-gutter-md py-gutter-sm shadow-md md:absolute md:-top-1 md:left-1/2 md:mb-0 md:-translate-x-1/2">
        <span
          aria-hidden="true"
          className="absolute -top-2 right-4 h-4 w-4 rounded-full border-2 border-surface-card bg-primary shadow-sm"
        />
        <p className="font-typewriter pr-3 text-xs leading-snug font-medium text-on-surface">
          {t("reminderSlip")}
        </p>
      </div>

      {/* Outer Leather / Kraft Passport Cover */}
      <div className="rounded-md border-2 border-outline bg-surface-container-high p-gutter-xs shadow-xl md:p-gutter-sm">
        {/* Inner Cream Passport Pages */}
        <div className="relative grid grid-cols-1 overflow-hidden rounded-sm border border-outline bg-surface-card md:grid-cols-2">
          {/* Center Passport Spine Shadow (md+) */}
          <div
            aria-hidden="true"
            className="passport-spine pointer-events-none absolute inset-y-0 left-1/2 z-10 hidden w-8 -translate-x-1/2 md:block"
          />

          {/* LEFT PASSPORT PAGE */}
          <div className="relative flex flex-col items-center justify-between gap-gutter-md overflow-hidden border-b border-outline p-gutter-md md:border-r md:border-b-0 md:p-gutter-lg">
            {/* Top-left Tilted Navy Passport Stamp */}
            <div className="flex w-full items-start justify-between gap-2">
              <div className="-rotate-6 self-start rounded-sm border-2 border-secondary/75 bg-surface-card/90 px-gutter-md py-gutter-xs font-typewriter text-secondary shadow-2xs">
                <p className="text-[11px] leading-tight font-bold uppercase tracking-[0.14em]">
                  • {t("stampPassport")} /
                </p>
                <p className="pl-3 text-sm leading-tight font-bold tracking-tight">
                  {t("stampEditProfile")}
                </p>
              </div>

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="font-typewriter rounded-sm border border-outline bg-surface-container-low px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant transition hover:border-primary hover:text-primary md:hidden"
                >
                  ✕ {t("closeEditor")}
                </button>
              )}
            </div>

            {/* Center Portrait + Upload Photo + Dynamic Nationality Flag */}
            <div className="my-2 flex w-full flex-col items-center gap-gutter-md">
              {/* Taped Portrait Frame */}
              <div className="relative border border-outline bg-surface-card p-1.5 shadow-md">
                <span
                  aria-hidden="true"
                  className="masking-tape absolute -top-2 -left-3 z-10 h-3 w-8 -rotate-45"
                />
                <span
                  aria-hidden="true"
                  className="masking-tape absolute -top-2 -right-3 z-10 h-3 w-8 rotate-45"
                />
                <span
                  aria-hidden="true"
                  className="masking-tape absolute -bottom-2 -left-3 z-10 h-3 w-8 rotate-45"
                />
                <span
                  aria-hidden="true"
                  className="masking-tape absolute -right-3 -bottom-2 z-10 h-3 w-8 -rotate-45"
                />

                <div className="relative h-44 w-36 overflow-hidden bg-surface-container">
                  {!portraitError ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={displayedPortraitUrl}
                      alt={t("portraitAlt")}
                      onError={() => setFailedPortraitUrl(displayedPortraitUrl)}
                      className="h-full w-full object-cover transition-opacity duration-200"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-container text-on-surface-variant">
                      <svg
                        viewBox="0 0 48 48"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        className="h-14 w-14 opacity-55"
                        aria-hidden="true"
                      >
                        <circle cx="24" cy="18" r="8" />
                        <path d="M10 40c1.8-7.2 7.2-11 14-11s12.2 3.8 14 11" />
                      </svg>
                      <span className="font-typewriter text-[10px] font-bold uppercase tracking-widest opacity-70">
                        {t(
                          GENDER_OPTIONS.find((g) => g.id === gender)?.labelKey ??
                            "genderMen",
                        )}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Upload Photo Button + Optional Revert Action */}
              <div className="flex flex-col items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleFileChange}
                  className="sr-only"
                  aria-label={t("uploadPhoto")}
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="font-typewriter inline-flex cursor-pointer items-center justify-center gap-2 rounded-sm border border-on-surface-variant bg-surface-container px-gutter-lg py-gutter-sm text-xs font-bold uppercase tracking-wider text-on-surface shadow-2xs transition hover:bg-surface-container-high active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <UploadIcon />
                  <span>{uploading ? t("uploadingPhoto") : t("uploadPhoto")}</span>
                </button>

                {isCustomPhoto && (
                  <button
                    type="button"
                    onClick={handleResetPortrait}
                    className="font-typewriter cursor-pointer text-[11px] text-on-surface-variant underline decoration-dashed underline-offset-4 transition hover:text-primary"
                  >
                    {t("resetPortrait")}
                  </button>
                )}

                {uploadNotice && (
                  <p
                    role="status"
                    className="font-typewriter max-w-[230px] text-center text-[11px] leading-snug text-primary"
                  >
                    {uploadNotice}
                  </p>
                )}
              </div>

              {/* Dynamic Nationality Flag Stamp UNDER Upload Photo Button */}
              <div
                data-testid="passport-nationality-flag"
                data-nationality-code={selectedNationality.code}
                className="inline-flex items-center gap-2.5 rounded-sm border border-outline bg-surface-container-low/90 px-3 py-2 shadow-2xs"
              >
                <span className="inline-flex shrink-0 overflow-hidden rounded-[2px] border border-on-surface-variant/35 shadow-2xs">
                  <PassportFlagSvg
                    nationality={selectedNationality}
                    className="h-6 w-9"
                  />
                </span>
                <div className="flex flex-col leading-tight">
                  <span className="font-typewriter text-[9px] font-bold uppercase tracking-[0.14em] text-on-surface-variant">
                    {t("nationalityBadgeLabel")} · {selectedNationality.code}
                  </span>
                  <span className="font-display text-xs font-bold text-on-surface">
                    {getNationalityLabel(selectedNationality, locale)}
                  </span>
                </div>
              </div>
            </div>

            {/* Subtle Diagonal Airmail Watermark Stripes (Bottom Left) */}
            <div
              aria-hidden="true"
              className="passport-airmail-watermark pointer-events-none -mb-6 -ml-14 hidden h-12 w-44 -rotate-12 self-start opacity-20 md:block"
            />
          </div>

          {/* RIGHT PASSPORT PAGE */}
          <div className="flex flex-col justify-between gap-gutter-sm p-gutter-md md:p-gutter-lg">
            {/* Top-right Tilted Terracotta Traveler ID Stamp */}
            <div className="flex justify-end">
              <div className="rotate-3 rounded-xs border-2 border-primary/80 bg-surface-card px-gutter-sm py-gutter-xs shadow-2xs">
                <div className="border border-primary/50 px-gutter-sm py-0.5 text-center font-typewriter text-primary">
                  <p className="text-[10px] leading-tight font-bold uppercase tracking-[0.14em]">
                    {t("stampTravelerId")}
                  </p>
                  <p className="text-[10px] leading-tight font-bold uppercase tracking-[0.16em]">
                    • {t("stampPinsnap")}
                  </p>
                </div>
              </div>
            </div>

            {/* Passport Form */}
            <form onSubmit={handleSubmit} className="mt-1 flex flex-col gap-3">
              {/* Heading + Custom Traveler ID / Passport No */}
              <div>
                <label
                  htmlFor="passport-custom-id"
                  className="font-typewriter text-label-lg block uppercase tracking-[0.12em] text-on-surface-variant"
                >
                  {t("passportHeading")}
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-sm border border-on-surface-variant bg-surface-container-low/50 px-3 py-1.5 focus-within:border-primary focus-within:bg-surface-card">
                  <span className="font-typewriter shrink-0 text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                    NO.
                  </span>
                  <input
                    id="passport-custom-id"
                    type="text"
                    value={customTravelerId}
                    onChange={(e) =>
                      updateDraft({ custom_traveler_id: e.target.value })
                    }
                    placeholder={defaultPassportNo}
                    className="font-typewriter w-full bg-transparent text-xs font-bold tracking-wider text-on-surface outline-none placeholder:text-on-surface-variant/65"
                  />
                </div>
              </div>

              {/* Row 1: DISPLAY NAME + EMAIL */}
              <div className="grid grid-cols-1 divide-y divide-on-surface-variant/40 overflow-hidden rounded-sm border border-on-surface-variant bg-surface-container-low/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <label className="block px-3 py-2 focus-within:bg-surface-card">
                  <span className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                    {t("displayName")}
                  </span>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) =>
                      updateDraft({ display_name: e.target.value })
                    }
                    placeholder={t("displayNamePlaceholder")}
                    className="mt-0.5 w-full bg-transparent text-sm font-semibold text-on-surface outline-none placeholder:text-on-surface-variant/60"
                  />
                </label>

                <label className="block px-3 py-2">
                  <span className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                    {t("email")}
                  </span>
                  <input
                    type="text"
                    value={email}
                    disabled
                    className="mt-0.5 w-full truncate bg-transparent text-sm text-on-surface-variant outline-none"
                  />
                </label>
              </div>

              {/* Row 2: DATE OF BIRTH + NATIONALITY */}
              <div className="grid grid-cols-1 divide-y divide-on-surface-variant/40 overflow-hidden rounded-sm border border-on-surface-variant bg-surface-container-low/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <label className="block px-3 py-2 focus-within:bg-surface-card">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                      {t("dateOfBirth")}
                    </span>
                    <span className="font-typewriter text-[9px] uppercase tracking-wider text-on-surface-variant/75">
                      {t("dateOfBirthHint")}
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={dateOfBirth}
                    onChange={(e) =>
                      updateDraft({ date_of_birth: e.target.value })
                    }
                    placeholder={t("dateOfBirthHint")}
                    className="font-typewriter mt-0.5 w-full bg-transparent text-sm font-semibold text-on-surface outline-none placeholder:text-on-surface-variant/55"
                  />
                </label>

                <label className="block px-3 py-2 focus-within:bg-surface-card">
                  <span className="font-typewriter block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                    {t("nationality")}
                  </span>
                  <select
                    aria-label={t("nationality")}
                    value={selectedNationality.name}
                    onChange={(e) =>
                      updateDraft({ nationality: e.target.value })
                    }
                    className="mt-0.5 w-full cursor-pointer bg-transparent text-sm font-semibold text-on-surface outline-none"
                  >
                    {NATIONALITIES.map((option) => (
                      <option
                        key={option.code}
                        value={option.name}
                        className="bg-surface-card text-on-surface"
                      >
                        {getNationalityLabel(option, locale)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Row 3: GENDER (2x2 radiogroup) */}
              <div>
                <span
                  id="passport-gender-label"
                  className="font-typewriter mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant"
                >
                  {t("gender")}
                </span>
                <div
                  role="radiogroup"
                  aria-labelledby="passport-gender-label"
                  className="grid grid-cols-2 gap-2"
                >
                  {GENDER_OPTIONS.map((option) => {
                    const selected = gender === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => handleSelectGender(option.id)}
                        className={`flex cursor-pointer items-center justify-center gap-2 rounded-sm border px-3 py-2 text-xs font-bold transition ${
                          selected
                            ? "border-primary bg-primary text-on-primary shadow-2xs"
                            : "border-outline bg-surface-card text-on-surface hover:bg-surface-container"
                        }`}
                      >
                        <GenderIcon icon={option.icon} />
                        <span>{t(option.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 4: TRAVEL INTERESTS + Etc. input */}
              <div>
                <span className="font-typewriter mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                  {t("travelInterests")}
                </span>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {TRAVEL_INTERESTS.map((interest) => {
                    const active = travelInterests.includes(interest.id);
                    return (
                      <button
                        key={interest.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleInterest(interest.id)}
                        className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border px-2.5 py-2 text-xs font-semibold transition ${
                          active
                            ? "border-primary bg-primary text-on-primary shadow-2xs"
                            : "border-outline bg-surface-card text-on-surface hover:bg-surface-container"
                        }`}
                      >
                        <TravelInterestIcon
                          icon={interest.icon}
                          className="h-3.5 w-3.5 shrink-0"
                        />
                        <span className="truncate">{t(interest.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Other / Etc. dashed input */}
                <label className="mt-2 flex items-center gap-gutter-xs rounded-sm border border-dashed border-outline bg-surface-card px-gutter-sm py-gutter-xs focus-within:border-primary">
                  <span className="sr-only">{t("otherInterestsLabel")}</span>
                  <EditNoteIcon className="h-4 w-4 shrink-0 text-on-surface-variant" />
                  <input
                    type="text"
                    value={otherInterests}
                    onChange={(e) =>
                      updateDraft({ other_interests: e.target.value })
                    }
                    placeholder={t("otherInterestsPlaceholder")}
                    className="w-full bg-transparent text-xs text-on-surface outline-none placeholder:text-on-surface-variant/70"
                  />
                </label>
              </div>

              {/* Compact Lined Bio Field */}
              <label className="block">
                <span className="font-typewriter mb-1 block text-[10px] font-bold uppercase tracking-[0.12em] text-on-surface-variant">
                  {t("bio")}{" "}
                  <span className="font-normal opacity-75">{tCommon("optional")}</span>
                </span>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => updateDraft({ bio: e.target.value })}
                  placeholder={t("bioPlaceholder")}
                  className="lined-textarea w-full resize-none rounded-sm border border-outline px-3 py-1 text-xs text-on-surface outline-none focus:border-primary placeholder:text-on-surface-variant/65"
                />
              </label>

              {/* Save Passport Primary Button */}
              <button
                type="submit"
                disabled={saving}
                className="font-typewriter mt-1 w-full cursor-pointer rounded-md bg-primary px-gutter-lg py-gutter-sm text-xs font-bold uppercase tracking-[0.14em] text-on-primary shadow-[0_3px_0_#680200] transition hover:brightness-105 active:translate-y-[2px] active:shadow-none disabled:cursor-not-allowed disabled:opacity-60 dark:shadow-[0_3px_0_#6e2115]"
              >
                {saving ? t("saving") : t("savePassport")}
              </button>

              {/* Save Confirmation Banner */}
              {saved && !error && (
                <div
                  role="status"
                  className="rounded-sm border border-verde/50 bg-verde/10 px-3 py-2 text-xs text-verde"
                >
                  <p className="font-typewriter flex items-center gap-1.5 font-bold">
                    <span aria-hidden="true">✓</span>
                    <span>{t("savedBanner")}</span>
                  </p>
                  {savedWithLegacySchema && (
                    <p className="mt-0.5 text-[11px] opacity-85">
                      {t("savedLocalNote")}
                    </p>
                  )}
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="font-typewriter rounded-sm border border-error/40 bg-error/10 px-3 py-2 text-xs font-bold text-error"
                >
                  {error}
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
