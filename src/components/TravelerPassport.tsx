"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import MapView from "@/components/MapView";
import PinDetailModal, { type PinEditPatch } from "@/components/PinDetailModal";
import JoinMeDetailModal from "@/components/JoinMeDetailModal";
import ProfileEditor, {
  PassportFlagSvg,
  TravelInterestIcon,
  useMergedPassportProfile,
} from "@/app/profile/ProfileEditor";
import { JoinMeCard } from "@/components/JoinMeCard";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { GemIcon } from "@/components/GemTipsSelector";
import {
  ApprovalIcon,
  CloseIcon,
  EditIcon,
  FlagIcon,
  LockIcon,
  MilitaryTechIcon,
  PublicIcon,
  PushPinIcon,
  SettingsIcon,
} from "@/components/FieldIcons";
import { RankIcon } from "@/components/RankStampEmblem";
import RankUnlockedModal from "@/components/RankUnlockedModal";
import { useAuth } from "@/components/AuthProvider";
import { usePinMutations } from "@/lib/usePinMutations";
import { reverseGeocode } from "@/lib/geocode";
import {
  NATIONALITIES,
  TRAVEL_INTERESTS,
  formatDefaultPassportNo,
  getNationalityByNameOrCode,
  resolvePassportAvatar,
  type NationalityOption,
  type ProfilePassportData,
  type RawProfileRow,
} from "@/lib/profilePassport";
import {
  countryFlag,
  filterPins,
  formatGemTip,
  summarizePins,
  type MapPin,
  type PinFilter,
} from "@/lib/pin";
import { pointsBounds, type JoinMePost } from "@/lib/joinMe";
import {
  EMPTY_STAMPED_RANKS,
  TRAVELER_RANK_TIERS,
  deriveCountryStamps,
  evaluateTravelerRank,
  markRankStamped,
  readStampedRanks,
  subscribeStampedRanks,
  type TravelerRankTierDef,
  type TravelerRankTierId,
} from "@/lib/travelerRanks";

type PassportTab = "journals" | "gems" | "join-me";

const RANK_STAMP_TILTS = [
  "-rotate-3",
  "rotate-2",
  "-rotate-1",
  "rotate-2",
  "-rotate-2",
] as const;

const EXTRA_COUNTRY_FLAGS: readonly NationalityOption[] = [
  {
    code: "LA",
    name: "Lao",
    countryName: "Laos",
    nameTh: "ลาว",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#CE1126" },
      { tag: "rect", x: 0, y: 6, width: 36, height: 12, fill: "#002868" },
      { tag: "circle", cx: 18, cy: 12, r: 4.5, fill: "#FFFFFF" },
    ],
  },
  {
    code: "KH",
    name: "Cambodian",
    countryName: "Cambodia",
    nameTh: "กัมพูชา",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#032EA1" },
      { tag: "rect", x: 0, y: 6, width: 36, height: 12, fill: "#E00025" },
      { tag: "rect", x: 11.5, y: 12.5, width: 13, height: 3.5, fill: "#FFFFFF" },
      { tag: "polygon", points: "18,7.5 19.6,12.5 16.4,12.5", fill: "#FFFFFF" },
      { tag: "polygon", points: "14,9.5 15.3,12.5 12.7,12.5", fill: "#FFFFFF" },
      { tag: "polygon", points: "22,9.5 23.3,12.5 20.7,12.5", fill: "#FFFFFF" },
    ],
  },
  {
    code: "TW",
    name: "Taiwanese",
    countryName: "Taiwan",
    nameTh: "ไต้หวัน",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#FE0000" },
      { tag: "rect", x: 0, y: 0, width: 18, height: 12, fill: "#000095" },
      { tag: "circle", cx: 9, cy: 6, r: 3.2, fill: "#FFFFFF" },
    ],
  },
  {
    code: "MM",
    name: "Myanmar",
    countryName: "Myanmar",
    nameTh: "เมียนมา",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 8, fill: "#FECB00" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 8, fill: "#34B233" },
      { tag: "rect", x: 0, y: 16, width: 36, height: 8, fill: "#EA2839" },
      {
        tag: "polygon",
        points:
          "18,6 19.5,10.4 24.2,10.4 20.4,13.1 21.8,17.5 18,14.8 14.2,17.5 15.6,13.1 11.8,10.4 16.5,10.4",
        fill: "#FFFFFF",
      },
    ],
  },
  {
    code: "TR",
    name: "Turkish",
    countryName: "Turkey",
    nameTh: "ตุรกี",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#E30A17" },
      { tag: "circle", cx: 14.5, cy: 12, r: 5.5, fill: "#FFFFFF" },
      { tag: "circle", cx: 16.2, cy: 12, r: 4.4, fill: "#E30A17" },
      {
        tag: "polygon",
        points: "22,9.2 22.8,11.2 24.9,11.2 23.2,12.5 23.8,14.5 22,13.3 20.2,14.5 20.8,12.5 19.1,11.2 21.2,11.2",
        fill: "#FFFFFF",
      },
    ],
  },
  {
    code: "NO",
    name: "Norwegian",
    countryName: "Norway",
    nameTh: "นอร์เวย์",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#BA0C2F" },
      { tag: "rect", x: 9.5, y: 0, width: 6, height: 24, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 9, width: 36, height: 6, fill: "#FFFFFF" },
      { tag: "rect", x: 11, y: 0, width: 3, height: 24, fill: "#00205B" },
      { tag: "rect", x: 0, y: 10.5, width: 36, height: 3, fill: "#00205B" },
    ],
  },
  {
    code: "GR",
    name: "Greek",
    countryName: "Greece",
    nameTh: "กรีซ",
    flagElements: [
      { tag: "rect", x: 0, y: 0, width: 36, height: 24, fill: "#0D5EAF" },
      { tag: "rect", x: 0, y: 2.67, width: 36, height: 2.67, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 8, width: 36, height: 2.67, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 13.33, width: 36, height: 2.67, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 18.67, width: 36, height: 2.67, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 0, width: 13.33, height: 13.33, fill: "#0D5EAF" },
      { tag: "rect", x: 5.33, y: 0, width: 2.67, height: 13.33, fill: "#FFFFFF" },
      { tag: "rect", x: 0, y: 5.33, width: 13.33, height: 2.67, fill: "#FFFFFF" },
    ],
  },
];

const ALL_FLAG_OPTIONS: readonly NationalityOption[] = [
  ...NATIONALITIES,
  ...EXTRA_COUNTRY_FLAGS,
];

function findCountryFlagOption(
  countryName: string | null | undefined,
): NationalityOption | null {
  const normalized = (countryName ?? "").trim().toLowerCase();
  if (!normalized) return null;
  return (
    ALL_FLAG_OPTIONS.find(
      (n) =>
        n.countryName.toLowerCase() === normalized ||
        n.name.toLowerCase() === normalized ||
        n.code.toLowerCase() === normalized ||
        n.nameTh === (countryName ?? "").trim(),
    ) ?? null
  );
}

function fmtCardDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, "0");
  const months = [
    "JAN",
    "FEB",
    "MAR",
    "APR",
    "MAY",
    "JUN",
    "JUL",
    "AUG",
    "SEP",
    "OCT",
    "NOV",
    "DEC",
  ];
  return `${dd} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

function OctagonStampFrame({ dashed = false }: { dashed?: boolean }) {
  return (
    <svg
      viewBox="0 0 100 100"
      className="pointer-events-none absolute inset-0 h-full w-full"
      fill="none"
      aria-hidden="true"
    >
      <polygon
        points="16.5,1.5 83.5,1.5 98.5,16.5 98.5,83.5 83.5,98.5 16.5,98.5 1.5,83.5 1.5,16.5"
        stroke="currentColor"
        strokeWidth="3"
        strokeDasharray={dashed ? "5 4" : undefined}
      />
      <polygon
        points="19.5,6.5 80.5,6.5 93.5,19.5 93.5,80.5 80.5,93.5 19.5,93.5 6.5,80.5 6.5,19.5"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeDasharray="3 2.5"
        opacity="0.55"
      />
    </svg>
  );
}

export default function TravelerPassport({
  profile,
  email,
  pins,
  joinMePosts = [],
  isOwnProfile = false,
  needsOnboarding = false,
  locale = "en",
}: {
  profile: ProfilePassportData | RawProfileRow;
  email?: string;
  pins: MapPin[];
  joinMePosts?: JoinMePost[];
  isOwnProfile?: boolean;
  needsOnboarding?: boolean;
  locale?: string;
}) {
  const t = useTranslations();
  const { user, loading } = useAuth();
  const { updatePin, deletePin } = usePinMutations();

  const hydratedProfile = useMergedPassportProfile(profile);
  const [savedProfile, setSavedProfile] = useState<ProfilePassportData | null>(
    null,
  );
  const localProfile =
    savedProfile && savedProfile.id === hydratedProfile.id
      ? savedProfile
      : hydratedProfile;

  const [failedHeaderAvatarUrl, setFailedHeaderAvatarUrl] = useState<
    string | null
  >(null);
  const [localPins, setLocalPins] = useState<MapPin[]>(pins);
  const [localJoinMe, setLocalJoinMe] = useState<JoinMePost[]>(joinMePosts);
  const [showEditor, setShowEditor] = useState(needsOnboarding);
  const [activeTab, setActiveTab] = useState<PassportTab>("journals");
  const [activePin, setActivePin] = useState<MapPin | null>(null);
  const [activeJoinMe, setActiveJoinMe] = useState<JoinMePost | null>(null);
  const [relocating, setRelocating] = useState(false);
  const [activeCountry, setActiveCountry] = useState<string | null>(null);

  // Rank certificate modal state (automatic on new rank unlock + on-demand inspection)
  const stampedRanks = useSyncExternalStore(
    subscribeStampedRanks,
    () => readStampedRanks(localProfile.id),
    () => EMPTY_STAMPED_RANKS,
  );
  const [inspectedRank, setInspectedRank] = useState<TravelerRankTierDef | null>(
    null,
  );
  const [dismissedAutoRankId, setDismissedAutoRankId] =
    useState<TravelerRankTierId | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const shareToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (shareToastTimerRef.current) {
        clearTimeout(shareToastTimerRef.current);
      }
    };
  }, []);

  const headerAvatarUrl = resolvePassportAvatar(
    localProfile.avatar_url,
    localProfile.gender,
  );
  const headerAvatarError = failedHeaderAvatarUrl === headerAvatarUrl;

  const headerNationality = useMemo(
    () => getNationalityByNameOrCode(localProfile.nationality),
    [localProfile.nationality],
  );
  const passportNo =
    localProfile.custom_traveler_id.trim() ||
    formatDefaultPassportNo(localProfile.id);
  const activeInterests = useMemo(
    () =>
      TRAVEL_INTERESTS.filter((item) =>
        localProfile.travel_interests.includes(item.id),
      ),
    [localProfile.travel_interests],
  );

  const flyNonceRef = useRef(0);
  const fitNonceRef = useRef(0);
  const [flyTo, setFlyTo] = useState<{
    center: [number, number];
    zoom?: number;
    nonce: number;
  } | null>(null);
  const [fitBoundsState, setFitBoundsState] = useState<{
    bounds: [[number, number], [number, number]];
    nonce: number;
  } | null>(null);

  const summary = useMemo(
    () => summarizePins(localPins, locale),
    [localPins, locale],
  );

  const rankEval = useMemo(
    () => evaluateTravelerRank(summary.totalPins, summary.totalCountries),
    [summary.totalPins, summary.totalCountries],
  );

  const unlockedRankIds = useMemo(
    () => new Set<TravelerRankTierId>(rankEval.unlockedTiers.map((tier) => tier.id)),
    [rankEval.unlockedTiers],
  );

  const countryStamps = useMemo(
    () => deriveCountryStamps(localPins),
    [localPins],
  );

  const unlockedStampsCount =
    rankEval.unlockedTiers.length + countryStamps.length;
  const totalStampsCount = TRAVELER_RANK_TIERS.length + countryStamps.length;

  const autoPromptRank =
    isOwnProfile &&
    rankEval.currentRank &&
    !stampedRanks.includes(rankEval.currentRank.id) &&
    dismissedAutoRankId !== rankEval.currentRank.id
      ? rankEval.currentRank
      : null;

  const activeModalRank = inspectedRank ?? autoPromptRank;
  const modalNextRank = activeModalRank
    ? (TRAVELER_RANK_TIERS.find((tier) => tier.level === activeModalRank.level + 1) ??
      null)
    : null;

  const standardPins = useMemo(
    () => localPins.filter((p) => !p.is_hidden_gem),
    [localPins],
  );
  const gemPins = useMemo(
    () => localPins.filter((p) => p.is_hidden_gem),
    [localPins],
  );

  const filteredMapPins = useMemo(() => {
    const countryFilter: PinFilter | null = activeCountry
      ? { type: "country", value: activeCountry }
      : null;
    return filterPins(localPins, countryFilter);
  }, [localPins, activeCountry]);

  const canEditActive =
    !loading && Boolean(user && activePin && activePin.owner_id === user.id);

  const calloutGroup = useMemo(() => {
    if (activeCountry) {
      return (
        summary.byCountry.find((c) => c.name === activeCountry) ??
        summary.byCountry[0] ??
        null
      );
    }
    return summary.byCountry[0] ?? null;
  }, [activeCountry, summary.byCountry]);

  const calloutPlaceLabel = useMemo(() => {
    if (!calloutGroup) return null;
    const topCity = calloutGroup.cities[0]?.name;
    if (topCity && topCity !== "(unnamed city)") {
      return `${calloutGroup.name} • ${topCity}`;
    }
    return calloutGroup.name;
  }, [calloutGroup]);

  const initials =
    (localProfile.display_name || "PS")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "PS";

  const center = localPins.length
    ? ([localPins[0].lng, localPins[0].lat] as [number, number])
    : undefined;

  const clampedMarkerPct = Math.max(6, Math.min(92, rankEval.progressPct));

  function toggleCountry(name: string) {
    if (activeCountry === name) {
      setActiveCountry(null);
      setFitBoundsState(null);
      return;
    }
    setActiveCountry(name);
    const next = filterPins(localPins, { type: "country", value: name });
    const bounds = pointsBounds(next);
    if (bounds) {
      fitNonceRef.current += 1;
      setFitBoundsState({ bounds, nonce: fitNonceRef.current });
    }
  }

  async function handleMapClick(lng: number, lat: number) {
    if (!relocating || !activePin) return;
    setRelocating(false);
    const place = await reverseGeocode(lat, lng);
    setActivePin({
      ...activePin,
      lat,
      lng,
      city: place.city,
      country: place.country,
    });
    flyNonceRef.current += 1;
    setFlyTo({ center: [lng, lat], zoom: 14, nonce: flyNonceRef.current });
  }

  async function handleSave(patch: PinEditPatch) {
    if (!activePin) return;
    await updatePin(activePin.id, patch, {
      setPins: setLocalPins,
      setActive: setActivePin,
    });
  }

  async function handleDelete(id: string) {
    await deletePin(id, { setPins: setLocalPins, setActive: setActivePin });
  }

  async function handleShareRankStamp(rank: TravelerRankTierDef) {
    const rankTitle = t(`Ranks.${rank.labelKey}`);
    const shareText = `${t("Ranks.rankUnlockedBanner", { rank: rankTitle.toUpperCase() })} — ${t("Ranks.certifiedBadge", { level: rank.level })} (${t("Ranks.reachedHeading", { pins: rankEval.pinCount, countries: rankEval.countryCount })})`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(shareText);
      } catch {
        // Ignore clipboard restrictions
      }
    }
    setShareToast(t("Ranks.shareCopied"));
    if (shareToastTimerRef.current) clearTimeout(shareToastTimerRef.current);
    shareToastTimerRef.current = setTimeout(() => {
      setShareToast(null);
      shareToastTimerRef.current = null;
    }, 2800);
  }

  function formatRemainingNeed(needPins: number, needCountries: number): string {
    if (needPins > 0 && needCountries > 0) {
      return t("Ranks.remainingBoth", {
        pins: needPins,
        countries: needCountries,
      });
    }
    if (needPins > 0) {
      return t("Ranks.remainingPinsOnly", { pins: needPins });
    }
    return t("Ranks.remainingCountriesOnly", { countries: needCountries });
  }

  return (
    <div className="space-y-gutter-lg">
      {needsOnboarding && isOwnProfile && !showEditor && (
        <div className="rounded-sm border-2 border-dashed border-sun/60 bg-sun/10 p-gutter-md font-mono text-body-sm font-bold text-on-surface">
          ★ {t("Profile.banner")}
        </div>
      )}

      {shareToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 z-50 rounded-sm border border-primary bg-surface-card px-gutter-md py-gutter-sm font-mono text-label-md font-bold uppercase tracking-wider text-on-surface shadow-md"
        >
          {shareToast}
        </div>
      )}

      {/* =====================================================================
          SECTION 1 — LEATHER-TRIMMED OPEN VINTAGE PASSPORT & RANK PROGRESS CARD
          ===================================================================== */}
      <section className="rounded-md border-2 border-outline bg-surface-container-high p-1.5 shadow-md">
        <div className="passport-guilloche relative overflow-hidden rounded-sm border border-outline bg-surface-card">
          {/* Top Airmail Stripes */}
          <div className="airmail-stripes h-2.5 w-full" aria-hidden="true" />

          <div className="flex flex-col gap-gutter-md p-gutter-md md:p-gutter-lg">
            {/* Identity & Stats Row */}
            <div className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-center">
              {/* Left: Avatar + Home Flag + Passport No + Display Name + Active Rank Stamp */}
              <div className="flex min-w-0 items-center gap-gutter-md">
                <div className="relative shrink-0">
                  <div className="h-20 w-20 rounded-full border-2 border-outline bg-surface-card p-0.5 shadow-sm">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-surface-container-low font-mono text-title-lg font-bold text-on-surface">
                      {headerAvatarUrl && !headerAvatarError ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={headerAvatarUrl}
                          alt={localProfile.display_name}
                          onError={() =>
                            setFailedHeaderAvatarUrl(headerAvatarUrl)
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        initials
                      )}
                    </div>
                  </div>
                  <span
                    className="absolute -bottom-1 -right-1 flex h-5 w-7 items-center justify-center overflow-hidden rounded-xs border border-outline bg-surface-card p-0.5 shadow-sm"
                    title={headerNationality.countryName}
                  >
                    <PassportFlagSvg
                      nationality={headerNationality}
                      className="h-full w-full rounded-[1px]"
                    />
                  </span>
                </div>

                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-mono text-label-sm font-bold uppercase tracking-widest text-on-surface-variant">
                    PASSPORT NO. {passportNo}
                  </span>
                  <h1 className="truncate font-headline text-headline-md text-on-surface">
                    {localProfile.display_name}
                  </h1>

                  {/* Active Rank Rubber-Stamp Badge */}
                  {rankEval.currentRank ? (
                    <button
                      type="button"
                      onClick={() => setInspectedRank(rankEval.currentRank)}
                      className={`mt-0.5 inline-flex w-fit -rotate-1 cursor-pointer items-center gap-1.5 rounded-xs border-[1.5px] px-2.5 py-0.5 font-mono text-label-md font-bold uppercase tracking-wider shadow-xs transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${rankEval.currentRank.inkClass}`}
                      title={t("Ranks.tapToInspect")}
                    >
                      <RankIcon
                        tier={rankEval.currentRank.id}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                      <span>
                        {t(`Ranks.${rankEval.currentRank.labelKey}`).toUpperCase()}{" "}
                        • {t("Ranks.levelTag", { level: rankEval.currentRank.level })}
                      </span>
                    </button>
                  ) : (
                    <span className="ink-stamp-locked mt-0.5 inline-flex w-fit -rotate-1 items-center gap-1.5 rounded-xs border-[1.5px] px-2.5 py-0.5 font-mono text-label-md font-bold uppercase tracking-wider">
                      <RankIcon
                        tier="rookie"
                        className="h-3.5 w-3.5 shrink-0 opacity-75"
                      />
                      <span>
                        {t("Ranks.beginnerUnranked").toUpperCase()} •{" "}
                        {t("Ranks.levelTag", { level: 0 })}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Edit Profile / Settings + 3-Column Dashed Monospace Stats */}
              <div className="flex shrink-0 flex-col items-start gap-gutter-sm md:items-end">
                <div className="flex items-center gap-2">
                  {isOwnProfile ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowEditor((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-outline bg-surface-container-low px-3 py-1.5 font-title text-title-sm text-on-surface transition-colors hover:border-primary"
                      >
                        {showEditor ? (
                          <CloseIcon className="h-4 w-4 shrink-0 text-primary" />
                        ) : (
                          <EditIcon className="h-4 w-4 shrink-0 text-primary" />
                        )}
                        <span>
                          {showEditor
                            ? t("Profile.closeEditor")
                            : t("Profile.editProfile")}
                        </span>
                      </button>
                      <Link
                        href="/settings"
                        aria-label={t("Nav.settings")}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-outline bg-surface-container-low text-on-surface-variant transition-colors hover:border-primary hover:text-on-surface"
                      >
                        <SettingsIcon className="h-4 w-4" />
                      </Link>
                    </>
                  ) : (
                    <Link
                      href="/pinners"
                      className="inline-flex items-center gap-1.5 rounded-sm border border-outline bg-surface-container-low px-3 py-1.5 font-mono text-label-md font-bold uppercase tracking-wider text-on-surface-variant transition-colors hover:border-primary hover:text-on-surface"
                    >
                      {t("People.allPeople")}
                    </Link>
                  )}
                </div>

                {/* 3-Column Dashed Stats Box */}
                <div className="grid w-full min-w-[260px] grid-cols-3 divide-x divide-dashed divide-outline rounded-sm border border-dashed border-outline bg-surface-container-low px-gutter-md py-gutter-sm text-center md:w-auto">
                  <div className="px-2">
                    <p className="font-headline text-headline-sm text-on-surface">
                      {summary.totalPins}
                    </p>
                    <p className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                      {t("Ranks.statPins")}
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="font-headline text-headline-sm text-primary">
                      {unlockedStampsCount}
                    </p>
                    <p className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                      {t("Ranks.statStamps")}
                    </p>
                  </div>
                  <div className="px-2">
                    <p className="font-headline text-headline-sm text-secondary">
                      {summary.totalCountries}
                    </p>
                    <p className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                      {t("Ranks.statCountries")}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Bio & Travel Interest Pills (when present) */}
            {(localProfile.bio ||
              activeInterests.length > 0 ||
              localProfile.other_interests) && (
              <div className="flex flex-col gap-2 border-t border-dashed border-outline pt-gutter-sm">
                {localProfile.bio && (
                  <p className="font-body text-body-md leading-relaxed text-on-surface-variant">
                    {localProfile.bio}
                  </p>
                )}

                {(activeInterests.length > 0 ||
                  localProfile.other_interests) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeInterests.map((interest) => (
                      <span
                        key={interest.id}
                        className="inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-container-low px-2.5 py-0.5 font-mono text-label-md font-bold text-on-surface"
                      >
                        <TravelInterestIcon
                          icon={interest.icon}
                          className="h-3.5 w-3.5 text-primary"
                        />
                        <span>{t(`Profile.${interest.labelKey}`)}</span>
                      </span>
                    ))}
                    {localProfile.other_interests && (
                      <span className="inline-flex items-center rounded-sm border border-dashed border-outline bg-surface-card px-2.5 py-0.5 font-mono text-label-md text-on-surface-variant">
                        {localProfile.other_interests}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Road Trail with Finish Flag Gamification Progress Bar */}
            <div className="flex flex-col gap-gutter-sm rounded-sm border border-outline bg-surface-container-low p-gutter-md">
              {/* Top Row: Progress narrative + Next rank stamp preview pill */}
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <MilitaryTechIcon className="h-5 w-5 shrink-0 text-primary" />
                  <p className="font-mono text-body-sm font-bold text-on-surface">
                    {rankEval.nextRank
                      ? t("Ranks.progressToUnlock", {
                          pins: rankEval.pinCount,
                          targetPins: rankEval.nextRank.minPins,
                          countries: rankEval.countryCount,
                          targetCountries: rankEval.nextRank.minCountries,
                          rank: t(
                            `Ranks.${rankEval.nextRank.labelKey}`,
                          ).toUpperCase(),
                        })
                      : t("Ranks.progressMaxRank", {
                          rank: t("Ranks.cartographer").toUpperCase(),
                        })}
                  </p>
                </div>

                {rankEval.nextRank ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed bg-surface-card px-2.5 py-0.5 font-mono text-label-sm font-bold uppercase tracking-wider ${rankEval.nextRank.inkClass}`}
                  >
                    <RankIcon
                      tier={rankEval.nextRank.id}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>
                      {t("Ranks.nextStampTag", {
                        level: rankEval.nextRank.level,
                      })}
                    </span>
                  </span>
                ) : (
                  <span className="ink-stamp-gold inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-label-sm font-bold uppercase tracking-wider">
                    <RankIcon
                      tier="cartographer"
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>{t("Ranks.levelTag", { level: 5 })}</span>
                  </span>
                )}
              </div>

              {/* Road Progress Track + Traveler Pushpin Marker + Finish Flag */}
              <div
                className="relative py-2"
                role="progressbar"
                aria-valuenow={rankEval.progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={
                  rankEval.nextRank
                    ? t(`Ranks.${rankEval.nextRank.labelKey}`)
                    : t("Ranks.cartographer")
                }
              >
                <div className="relative flex h-6 w-full items-center overflow-hidden rounded-full border border-outline bg-surface-container-high">
                  <div
                    className="h-full rounded-l-full bg-primary transition-all duration-500"
                    style={{ width: `${rankEval.progressPct}%` }}
                  />
                  <div
                    className="pointer-events-none absolute inset-x-3 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-surface-card/85"
                    aria-hidden="true"
                  />
                </div>

                {/* Traveler Pin Marker */}
                <div
                  className="pointer-events-none absolute top-1/2 z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-primary bg-surface-card text-primary shadow-sm transition-all duration-500"
                  style={{ left: `${clampedMarkerPct}%` }}
                  aria-hidden="true"
                >
                  <PushPinIcon filled className="h-4 w-4" />
                </div>

                {/* Finish Flag Goal Marker */}
                <div
                  className="pointer-events-none absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border-2 border-surface-card bg-secondary text-on-secondary shadow-sm"
                  aria-hidden="true"
                >
                  <FlagIcon filled className="h-4 w-4" />
                </div>
              </div>

              {/* Bottom Monospace Milestones Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                <span>
                  {rankEval.currentRank
                    ? `${t("Ranks.levelTag", { level: rankEval.currentRank.level })} • ${t("Ranks.startPinsLabel", { count: rankEval.currentRank.minPins })}`
                    : t("Ranks.startPinsLabel", { count: 0 })}
                </span>

                <span className="text-primary">
                  {rankEval.isMaxRank
                    ? t("Ranks.maxRankAchieved")
                    : formatRemainingNeed(
                        rankEval.pinsRemaining,
                        rankEval.countriesRemaining,
                      )}
                </span>

                <span>
                  {rankEval.nextRank
                    ? t("Ranks.goalLabel", {
                        pins: rankEval.nextRank.minPins,
                        countries: rankEval.nextRank.minCountries,
                        level: rankEval.nextRank.level,
                      })
                    : t("Ranks.levelTag", { level: 5 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Collapsible Profile Editor when editing own profile */}
      {isOwnProfile && showEditor && (
        <ProfileEditor
          initial={localProfile}
          email={email ?? ""}
          locale={locale}
          onSaved={(updated) => setSavedProfile(updated)}
          onClose={() => setShowEditor(false)}
        />
      )}

      {/* =====================================================================
          SECTION 2 — VISITED COUNTRIES MAP
          ===================================================================== */}
      <section className="flex flex-col gap-gutter-sm rounded-md border border-outline bg-surface-card p-gutter-md shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-headline text-headline-sm text-on-surface">
            <PublicIcon className="h-5 w-5 shrink-0 text-primary" />
            <span>{t("Ranks.visitedMapTitle")}</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 font-mono text-label-md font-bold uppercase tracking-wider text-on-surface-variant">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-primary"
              aria-hidden="true"
            />
            <span>
              {t("Ranks.visitedInTerracotta", {
                count: summary.totalCountries,
              })}
            </span>
          </span>
        </div>

        {/* Framed Live MapView + Selected-Country Callout Badge */}
        <div className="relative overflow-hidden rounded-xs border border-outline bg-surface-container-low p-1">
          <div className="overflow-hidden rounded-[2px]">
            <MapView
              pins={filteredMapPins}
              joinMePosts={localJoinMe}
              locale={locale}
              initialCenter={center}
              initialZoom={5}
              onMapClick={relocating ? handleMapClick : undefined}
              onPinClick={(pin) => setActivePin(pin)}
              onJoinMeClick={(post) => setActiveJoinMe(post)}
              flyTo={flyTo ?? undefined}
              fitBounds={fitBoundsState ?? undefined}
              className="h-[44vh] min-h-[300px] w-full"
            />
          </div>

          {calloutGroup && calloutPlaceLabel && (
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-xs border border-primary bg-surface-card/95 px-gutter-sm py-1 shadow-sm">
              <PushPinIcon filled className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="truncate font-mono text-label-md font-bold text-on-surface">
                {t("Ranks.pinsLogged", {
                  place: calloutPlaceLabel,
                  count: calloutGroup.count,
                })}
              </span>
            </div>
          )}
        </div>

        {/* Clickable Country Filter Pills with Inline SVG Flags */}
        {summary.byCountry.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {summary.byCountry.map((c) => {
              const selected = activeCountry === c.name;
              const flagOpt = findCountryFlagOption(c.name);
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => toggleCountry(c.name)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-label-md font-bold transition-colors ${
                    selected
                      ? "border-primary bg-primary text-on-primary shadow-xs"
                      : "border-outline bg-surface-container-low text-on-surface hover:border-primary"
                  }`}
                >
                  {flagOpt ? (
                    <span className="inline-flex h-3.5 w-5 shrink-0 overflow-hidden rounded-[2px] border border-outline/60">
                      <PassportFlagSvg
                        nationality={flagOpt}
                        className="h-full w-full"
                      />
                    </span>
                  ) : (
                    <span aria-hidden="true">{countryFlag(c.name)}</span>
                  )}
                  <span>
                    {c.name} ({c.count})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3 — PASSPORT STAMP COLLECTION (3-COLUMN RUBBER INK STAMPS)
          ===================================================================== */}
      <section className="flex flex-col gap-gutter-md rounded-md border border-outline bg-surface-card p-gutter-md shadow-sm md:p-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-outline pb-gutter-sm">
          <h2 className="flex items-center gap-2 font-headline text-headline-sm text-on-surface">
            <ApprovalIcon className="h-5 w-5 shrink-0 text-primary" />
            <span>{t("Ranks.collectionTitle")}</span>
          </h2>
          <div className="flex items-center gap-3">
            <span className="font-mono text-label-md font-bold uppercase tracking-wider text-on-surface-variant">
              {t("Ranks.unlockedRatio", {
                unlocked: unlockedStampsCount,
                total: totalStampsCount,
              })}
            </span>
            {isOwnProfile && (
              <Link
                href="/stamps"
                className="font-mono text-label-md font-bold uppercase tracking-wider text-primary hover:underline"
              >
                {t("Passport.viewAll")}
              </Link>
            )}
          </div>
        </div>

        {/* 3-Column Collectible Rubber Ink Stamp Grid */}
        <div className="grid grid-cols-1 items-stretch gap-gutter-md sm:grid-cols-3">
          {/* All 5 Rank Stamps */}
          {TRAVELER_RANK_TIERS.map((tier, idx) => {
            const isUnlocked = unlockedRankIds.has(tier.id);
            const rankTitle = t(`Ranks.${tier.labelKey}`);
            const criteriaLabel = t(`Ranks.${tier.criteriaKey}`);
            const tilt = RANK_STAMP_TILTS[idx % RANK_STAMP_TILTS.length];

            const shapeBaseClass =
              tier.shape === "circle"
                ? "relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 p-3 text-center"
                : tier.shape === "oct"
                  ? "oct-stamp relative flex h-32 w-32 flex-col items-center justify-center p-3.5 text-center"
                  : "relative flex min-h-[112px] w-40 max-w-full flex-col items-center justify-center rounded-xs border-2 px-3 py-3 text-center";

            if (isUnlocked) {
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setInspectedRank(tier)}
                  className="group flex cursor-pointer flex-col items-center justify-between gap-gutter-sm rounded-sm border border-outline bg-surface-container-low/65 p-gutter-md text-center transition-all hover:border-primary hover:bg-surface-container-low hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex flex-1 items-center justify-center py-2">
                    <div
                      className={`${shapeBaseClass} ${tier.inkClass} ${tilt} transition-transform duration-150 group-hover:scale-105`}
                    >
                      {tier.shape === "oct" && <OctagonStampFrame />}
                      {tier.shape === "circle" && (
                        <span
                          className="pointer-events-none absolute inset-1.5 rounded-full border border-dashed border-current opacity-55"
                          aria-hidden="true"
                        />
                      )}
                      {tier.shape === "rect" && (
                        <span
                          className="pointer-events-none absolute inset-1.5 rounded-[2px] border border-dashed border-current opacity-55"
                          aria-hidden="true"
                        />
                      )}
                      <RankIcon
                        tier={tier.id}
                        className="mb-1 h-7 w-7 shrink-0"
                      />
                      <span className="font-mono text-[11px] font-bold uppercase leading-tight tracking-wider">
                        {rankTitle.toUpperCase()}
                      </span>
                      <span className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest opacity-85">
                        {t("Ranks.levelTag", { level: tier.level })}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-0.5 border-t border-dashed border-outline/70 pt-gutter-sm w-full">
                    <span className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface">
                      {t("Ranks.unlockedPinsLabel", {
                        criteria: criteriaLabel,
                      })}
                    </span>
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-primary group-hover:underline">
                      {t("Ranks.tapToInspect")}
                    </span>
                  </div>
                </button>
              );
            }

            const needPins = Math.max(0, tier.minPins - rankEval.pinCount);
            const needCountries = Math.max(
              0,
              tier.minCountries - rankEval.countryCount,
            );

            return (
              <div
                key={tier.id}
                className="flex flex-col items-center justify-between gap-gutter-sm rounded-sm border border-dashed border-outline bg-surface-container-low/30 p-gutter-md text-center"
              >
                <div className="flex flex-1 items-center justify-center py-2">
                  <div
                    className={`${shapeBaseClass} ink-stamp-locked ${tilt} opacity-80`}
                  >
                    {tier.shape === "oct" && <OctagonStampFrame dashed />}
                    {tier.shape === "circle" && (
                      <span
                        className="pointer-events-none absolute inset-1.5 rounded-full border border-dashed border-current opacity-45"
                        aria-hidden="true"
                      />
                    )}
                    {tier.shape === "rect" && (
                      <span
                        className="pointer-events-none absolute inset-1.5 rounded-[2px] border border-dashed border-current opacity-45"
                        aria-hidden="true"
                      />
                    )}
                    <LockIcon className="mb-1 h-6 w-6 shrink-0 opacity-80" />
                    <span className="font-mono text-[11px] font-bold uppercase leading-tight tracking-wider">
                      {rankTitle.toUpperCase()}
                    </span>
                    <span className="mt-1 font-mono text-[10px] font-bold uppercase tracking-widest opacity-80">
                      {t("Ranks.lockedLabel")} •{" "}
                      {t("Ranks.levelTag", { level: tier.level })}
                    </span>
                  </div>
                </div>

                <div className="flex w-full flex-col items-center gap-0.5 border-t border-dashed border-outline/60 pt-gutter-sm">
                  <span className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                    {formatRemainingNeed(needPins, needCountries)}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-on-surface-variant/80">
                    {criteriaLabel}
                  </span>
                </div>
              </div>
            );
          })}

          {/* Country Arrival Stamps */}
          {countryStamps.map((stamp, idx) => {
            const flagOpt = findCountryFlagOption(stamp.country);
            const tilt = idx % 2 === 0 ? "rotate-2" : "-rotate-3";
            const isSelectedCountry = activeCountry === stamp.country;
            const shapeClass =
              stamp.shape === "circle"
                ? "relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 p-3 text-center"
                : "oct-stamp relative flex h-32 w-32 flex-col items-center justify-center p-3.5 text-center";

            return (
              <button
                key={stamp.id}
                type="button"
                onClick={() => toggleCountry(stamp.country)}
                className={`group flex cursor-pointer flex-col items-center justify-between gap-gutter-sm rounded-sm border p-gutter-md text-center transition-all hover:border-primary hover:bg-surface-container-low hover:shadow-sm ${
                  isSelectedCountry
                    ? "border-primary bg-surface-container-low shadow-sm"
                    : "border-outline bg-surface-container-low/65"
                }`}
              >
                <div className="flex flex-1 items-center justify-center py-2">
                  <div
                    className={`${shapeClass} ${stamp.inkClass} ${tilt} transition-transform duration-150 group-hover:scale-105`}
                  >
                    {stamp.shape === "oct" && <OctagonStampFrame />}
                    {stamp.shape === "circle" && (
                      <span
                        className="pointer-events-none absolute inset-1.5 rounded-full border border-dashed border-current opacity-55"
                        aria-hidden="true"
                      />
                    )}
                    {flagOpt ? (
                      <span className="mb-1 inline-flex h-4 w-6 overflow-hidden rounded-[2px] border border-current/40 shadow-2xs">
                        <PassportFlagSvg
                          nationality={flagOpt}
                          className="h-full w-full"
                        />
                      </span>
                    ) : (
                      <span className="mb-0.5 text-base" aria-hidden="true">
                        {countryFlag(stamp.country)}
                      </span>
                    )}
                    <span className="font-mono text-[10px] font-bold uppercase leading-tight tracking-wider">
                      {t("Ranks.arrivalIn", {
                        country: stamp.country.toUpperCase(),
                        code: stamp.airportCode,
                      })}
                    </span>
                    <span className="mt-1 font-mono text-[9px] font-bold uppercase tracking-widest opacity-85">
                      {stamp.dateLabel}
                    </span>
                  </div>
                </div>

                <div className="flex w-full flex-col items-center gap-0.5 border-t border-dashed border-outline/70 pt-gutter-sm">
                  <span className="font-mono text-label-sm font-bold uppercase tracking-wider text-on-surface">
                    {t("Ranks.pinsLogged", {
                      place: stamp.city || stamp.country,
                      count: stamp.pinCount,
                    })}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {countryStamps.length === 0 && (
          <p className="rounded-sm border border-dashed border-outline bg-surface-container-low/40 px-gutter-md py-gutter-sm text-center font-mono text-body-sm text-on-surface-variant">
            {t("Ranks.noCountryStampsYet")}
          </p>
        )}
      </section>

      {/* =====================================================================
          SECTION 4 — FOLDER TABS: Field Journals | My Gems | Join Me
          ===================================================================== */}
      <section>
        <div
          role="tablist"
          aria-label="Passport collections"
          className="flex flex-wrap items-end gap-1.5 border-b border-outline"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "journals"}
            onClick={() => setActiveTab("journals")}
            className={`-mb-px inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border px-4 py-2 font-title text-title-sm transition-colors ${
              activeTab === "journals"
                ? "border-primary bg-primary text-on-primary"
                : "border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <PushPinIcon className="h-3.5 w-3.5" />
            <span>
              {t("Passport.tabJournals", { count: standardPins.length })}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "gems"}
            onClick={() => setActiveTab("gems")}
            className={`-mb-px inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border px-4 py-2 font-title text-title-sm transition-colors ${
              activeTab === "gems"
                ? "border-sun bg-sun text-white"
                : "border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <GemIcon className="h-3.5 w-3.5" />
            <span>{t("Passport.tabGems", { count: gemPins.length })}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "join-me"}
            onClick={() => setActiveTab("join-me")}
            className={`-mb-px inline-flex cursor-pointer items-center gap-1.5 rounded-t-md border px-4 py-2 font-title text-title-sm transition-colors ${
              activeTab === "join-me"
                ? "border-verde bg-verde text-white"
                : "border-outline bg-surface-container-low text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <JoinMeIcon className="h-3.5 w-3.5" />
            <span>
              {t("Passport.tabJoinMe", { count: localJoinMe.length })}
            </span>
          </button>
        </div>

        <div className="pt-5">
          {activeTab === "journals" &&
            (standardPins.length === 0 ? (
              <div className="deckle-note rounded-md p-10 text-center">
                <p className="font-mono text-body-md text-on-surface-variant">
                  {t("Profile.emptyState")}
                </p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {standardPins.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePin(p)}
                    className="archival-sheet group cursor-pointer overflow-hidden p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-sm bg-surface-container-low">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.photo_url}
                        alt={p.title ?? p.city}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 px-1">
                      <span className="truncate font-headline text-title-md text-on-surface">
                        {p.title ||
                          [p.city, p.country].filter(Boolean).join(", ")}
                      </span>
                      <span className="shrink-0 font-mono text-label-md text-on-surface-variant">
                        {fmtCardDate(p.visited_at || p.created_at)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ))}

          {activeTab === "gems" &&
            (gemPins.length === 0 ? (
              <div className="deckle-note rounded-md p-10 text-center">
                <p className="font-mono text-body-md text-on-surface-variant">
                  {t("Passport.noGemsYet")}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/add?gem=1"
                    className="mt-4 inline-flex rounded-sm bg-sun px-4 py-2 font-mono text-label-lg font-bold text-white"
                  >
                    {t("HiddenGem.pinGemCta")}
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {gemPins.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePin(p)}
                    className="archival-sheet group cursor-pointer overflow-hidden border-sun/45 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-sm bg-surface-container-low">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.photo_url}
                        alt={p.title ?? p.city}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        <GemIcon className="h-3 w-3" />
                        GEM
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 px-1">
                      <span className="truncate font-headline text-title-md text-on-surface">
                        {p.title ||
                          [p.city, p.country].filter(Boolean).join(", ")}
                      </span>
                      <span className="shrink-0 font-mono text-label-md text-on-surface-variant">
                        {fmtCardDate(p.visited_at || p.created_at)}
                      </span>
                    </div>
                    {p.gem_tips?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 px-1">
                        {p.gem_tips.map((tip) => {
                          const f = formatGemTip(tip, locale);
                          return (
                            <span
                              key={tip}
                              className="rounded-full border border-sun/40 bg-sun/10 px-2 py-0.5 text-[10px] font-semibold text-on-surface"
                            >
                              {f.icon} {f.label}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            ))}

          {activeTab === "join-me" &&
            (localJoinMe.length === 0 ? (
              <div className="deckle-note rounded-md p-10 text-center">
                <p className="font-mono text-body-md text-on-surface-variant">
                  {t("Passport.noJoinMeYet")}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/join-me?compose=1"
                    className="mt-4 inline-flex rounded-sm bg-verde px-4 py-2 font-mono text-label-lg font-bold text-white"
                  >
                    {t("JoinMe.newPostCta")}
                  </Link>
                )}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {localJoinMe.map((post) => (
                  <JoinMeCard key={post.id} post={post} locale={locale} />
                ))}
              </div>
            ))}
        </div>
      </section>

      {/* Celebratory Rank Unlocked Airmail Dispatch Certificate Modal */}
      {activeModalRank && (
        <RankUnlockedModal
          key={activeModalRank.id}
          rank={activeModalRank}
          nextRank={modalNextRank}
          pinCount={rankEval.pinCount}
          countryCount={rankEval.countryCount}
          alreadyStamped={stampedRanks.includes(activeModalRank.id)}
          onStampPassport={() => {
            markRankStamped(localProfile.id, activeModalRank.id);
            setDismissedAutoRankId(activeModalRank.id);
            setInspectedRank(null);
          }}
          onClose={() => {
            if (inspectedRank) {
              setInspectedRank(null);
            } else {
              setDismissedAutoRankId(activeModalRank.id);
            }
          }}
          onShareToFeed={() => {
            void handleShareRankStamp(activeModalRank);
          }}
        />
      )}

      {activePin && (
        <PinDetailModal
          key={activePin.id}
          pin={activePin}
          canEdit={canEditActive}
          onClose={() => {
            setActivePin(null);
            setRelocating(false);
          }}
          onSave={canEditActive ? handleSave : undefined}
          onDelete={canEditActive ? handleDelete : undefined}
          onRelocate={
            canEditActive ? () => setRelocating((v) => !v) : undefined
          }
          relocating={relocating}
        />
      )}

      {activeJoinMe && (
        <JoinMeDetailModal
          key={activeJoinMe.id}
          post={activeJoinMe}
          locale={locale}
          onClose={() => setActiveJoinMe(null)}
          onPostUpdated={(updated) => {
            setLocalJoinMe((prev) =>
              prev.map((p) => (p.id === updated.id ? updated : p)),
            );
            setActiveJoinMe(updated);
          }}
          onPostDeleted={(id) => {
            setLocalJoinMe((prev) => prev.filter((p) => p.id !== id));
            setActiveJoinMe(null);
          }}
        />
      )}
    </div>
  );
}
