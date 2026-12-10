"use client";

import { useMemo, useRef, useState } from "react";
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
import { useAuth } from "@/components/AuthProvider";
import { usePinMutations } from "@/lib/usePinMutations";
import { reverseGeocode } from "@/lib/geocode";
import {
  TRAVEL_INTERESTS,
  formatDefaultPassportNo,
  getNationalityByNameOrCode,
  getNationalityLabel,
  resolvePassportAvatar,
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
import { computePassportStamps } from "@/lib/stamps";

type PassportTab = "journals" | "gems" | "join-me";

function fmtCardDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, "0");
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  return `${dd} ${months[d.getMonth()]} ${d.getFullYear()}`;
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

  const summary = useMemo(() => summarizePins(localPins, locale), [localPins, locale]);
  const stamps = useMemo(
    () => computePassportStamps(localPins, localJoinMe),
    [localPins, localJoinMe],
  );
  const earnedStamps = stamps.filter((s) => s.unlocked);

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

  const latestPlace = useMemo(() => {
    const first = localPins[0];
    if (!first) return null;
    return [first.city, first.country].filter(Boolean).join(", ") || null;
  }, [localPins]);

  const worldPct = ((summary.totalCountries / 195) * 100).toFixed(1);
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

  return (
    <div className="space-y-7">
      {needsOnboarding && isOwnProfile && !showEditor && (
        <div className="font-typewriter rounded-lg border-2 border-dashed border-sun/60 bg-sun/10 p-4 text-xs font-bold text-ink">
          ★ {t("Profile.banner")}
        </div>
      )}

      {/* TRAVELER PASSPORT HEADER CARD (matching Profile.png) */}
      <section className="archival-sheet passport-watermark relative overflow-hidden">
        <div className="airmail-stripe" />

        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border pb-3">
            <span className="font-typewriter text-[11px] font-bold uppercase tracking-[0.18em] text-magenta">
              {t("Passport.header")} · NO. {passportNo}
            </span>

            {isOwnProfile ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditor((v) => !v)}
                  className="font-typewriter inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-ink transition hover:border-magenta hover:text-magenta"
                >
                  {showEditor
                    ? `✕ ${t("Profile.closeEditor")}`
                    : `✎ ${t("Profile.editProfile")}`}
                </button>
                <Link
                  href="/settings"
                  className="font-typewriter rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink-muted hover:text-ink"
                  aria-label={t("Nav.settings")}
                >
                  ⚙
                </Link>
              </div>
            ) : (
              <Link
                href="/users"
                className="font-typewriter rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink"
              >
                {t("People.allPeople")}
              </Link>
            )}
          </div>

          <div className="mt-5 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-kraft-line bg-surface-2 font-typewriter text-xl font-bold text-ink shadow-xs">
              {headerAvatarUrl && !headerAvatarError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={headerAvatarUrl}
                  alt={localProfile.display_name}
                  onError={() => setFailedHeaderAvatarUrl(headerAvatarUrl)}
                  className="h-full w-full object-cover"
                />
              ) : (
                initials
              )}
            </span>

            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {localProfile.display_name}
                </h1>
                <span className="font-typewriter inline-flex items-center gap-1 rounded-full border border-dashed border-verde bg-verde/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-verde">
                  ✓ {t("Passport.verified")}
                </span>
                <span className="font-typewriter inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-[11px] font-bold text-ink">
                  <span className="inline-flex overflow-hidden rounded-[2px] border border-on-surface-variant/30">
                    <PassportFlagSvg
                      nationality={headerNationality}
                      className="h-3.5 w-5"
                    />
                  </span>
                  <span>{getNationalityLabel(headerNationality, locale)}</span>
                </span>
              </div>

              {latestPlace && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-ink">
                  <span aria-hidden className="text-magenta">
                    📍
                  </span>
                  <span>{t("Passport.currentlyIn", { place: latestPlace })}</span>
                </span>
              )}
            </div>
          </div>

          {(localProfile.bio ||
            activeInterests.length > 0 ||
            localProfile.other_interests) && (
            <div className="mt-4 space-y-3 border-b border-dashed border-border pb-4">
              {localProfile.bio && (
                <p className="text-sm leading-relaxed text-ink-muted">
                  {localProfile.bio}
                </p>
              )}

              {(activeInterests.length > 0 || localProfile.other_interests) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeInterests.map((interest) => (
                    <span
                      key={interest.id}
                      className="font-typewriter inline-flex items-center gap-1 rounded-sm border border-outline bg-surface-container-low px-2.5 py-0.5 text-[11px] font-bold text-on-surface"
                    >
                      <TravelInterestIcon
                        icon={interest.icon}
                        className="h-3.5 w-3.5 text-primary"
                      />
                      <span>{t(`Profile.${interest.labelKey}`)}</span>
                    </span>
                  ))}
                  {localProfile.other_interests && (
                    <span className="font-typewriter inline-flex items-center rounded-sm border border-dashed border-outline bg-surface-card px-2.5 py-0.5 text-[11px] text-on-surface-variant">
                      {localProfile.other_interests}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4-column Passport Stats */}
          <div className="mt-5 grid grid-cols-2 gap-4 text-center sm:grid-cols-4 sm:divide-x sm:divide-dashed sm:divide-border">
            <div>
              <p className="font-display text-2xl font-bold text-ink">
                {summary.totalCountries}
              </p>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t("Passport.statCountries")}
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-ink">
                {summary.totalCities}
              </p>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t("Passport.statCities")}
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-magenta">
                {gemPins.length}
              </p>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t("Passport.statGems")}
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-bold text-navy">
                {localJoinMe.length}
              </p>
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t("Passport.statJoinMe")}
              </p>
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

      {/* PASSPORT STAMPS STRIP (matching Profile.png) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-ink">
            <span aria-hidden className="text-magenta">
              🛂
            </span>
            <span>{t("Passport.stampsHeading", { count: earnedStamps.length })}</span>
          </h2>
          {isOwnProfile && (
            <Link
              href="/stamps"
              className="font-typewriter text-xs font-bold text-magenta hover:underline"
            >
              {t("Passport.viewAll")}
            </Link>
          )}
        </div>

        <div className="archival-sheet overflow-x-auto p-5">
          <div className="flex min-w-max items-center justify-around gap-5">
            {stamps.slice(0, 4).map((stamp, idx) => {
              const toneClass = !stamp.unlocked
                ? "border-dashed border-ink-muted/40 text-ink-muted/60"
                : stamp.tone === "terracotta"
                  ? "border-magenta text-magenta"
                  : stamp.tone === "navy"
                    ? "border-navy text-navy"
                    : stamp.tone === "verde"
                      ? "border-verde text-verde"
                      : "border-sun text-sun";

              const shapeClass =
                stamp.shape === "circle"
                  ? "h-28 w-28 rounded-full"
                  : stamp.shape === "pill"
                    ? "rounded-full px-6 py-4"
                    : stamp.shape === "hex"
                      ? "rounded-xl border-y-2 border-x-0 px-6 py-3"
                      : "rounded-xs px-5 py-3";

              const tilt = idx % 2 === 0 ? "-rotate-2" : "rotate-2";

              return (
                <div
                  key={stamp.id}
                  className={`flex shrink-0 flex-col items-center justify-center border-2 text-center font-typewriter transition ${toneClass} ${shapeClass} ${tilt}`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-widest">
                    {stamp.icon} {stamp.code}
                  </span>
                  <span className="mt-1 text-xs font-bold">
                    {locale === "th" ? stamp.titleTh : stamp.titleEn}
                  </span>
                  <span className="mt-0.5 text-[9px] uppercase tracking-wider opacity-85">
                    {stamp.unlocked ? stamp.earnedDate : stamp.progressText}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* TRAVEL HISTORY MAP (matching Profile.png) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display flex items-center gap-2 text-lg font-bold text-ink">
            <span aria-hidden className="text-navy">
              🌍
            </span>
            <span>{t("Passport.historyMap")}</span>
          </h2>
          <span className="font-typewriter rounded-full bg-kraft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">
            {t("Passport.worldCoverage", {
              count: summary.totalCountries,
              pct: worldPct,
            })}
          </span>
        </div>

        <div className="archival-sheet overflow-hidden p-2">
          <div className="overflow-hidden rounded-lg border border-border/70">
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
        </div>

        {/* Country filter pills directly underneath the map like Profile.png */}
        {summary.byCountry.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {summary.byCountry.map((c) => {
              const selected = activeCountry === c.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => toggleCountry(c.name)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-semibold transition ${
                    selected
                      ? "border-magenta bg-magenta text-white"
                      : "border-border bg-surface text-ink hover:border-magenta/50"
                  }`}
                >
                  <span aria-hidden>{countryFlag(c.name)}</span>
                  <span>
                    {c.name} ({c.count})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* FOLDER TABS: Field Journals | My Gems | Join Me (matching Profile.png) */}
      <section>
        <div
          role="tablist"
          aria-label="Passport collections"
          className="flex flex-wrap items-end gap-1.5 border-b border-border"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "journals"}
            onClick={() => setActiveTab("journals")}
            className={`-mb-px inline-flex items-center gap-1.5 rounded-t-lg border px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "journals"
                ? "border-magenta bg-magenta text-white"
                : "border-border bg-surface-2 text-ink-muted hover:text-ink"
            }`}
          >
            <span aria-hidden>📷</span>
            <span>{t("Passport.tabJournals", { count: standardPins.length })}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "gems"}
            onClick={() => setActiveTab("gems")}
            className={`-mb-px inline-flex items-center gap-1.5 rounded-t-lg border px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "gems"
                ? "border-sun bg-sun text-white"
                : "border-border bg-surface-2 text-ink-muted hover:text-ink"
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
            className={`-mb-px inline-flex items-center gap-1.5 rounded-t-lg border px-4 py-2 text-xs font-bold transition sm:text-sm ${
              activeTab === "join-me"
                ? "border-verde bg-verde text-white"
                : "border-border bg-surface-2 text-ink-muted hover:text-ink"
            }`}
          >
            <JoinMeIcon className="h-3.5 w-3.5" />
            <span>{t("Passport.tabJoinMe", { count: localJoinMe.length })}</span>
          </button>
        </div>

        <div className="pt-5">
          {activeTab === "journals" &&
            (standardPins.length === 0 ? (
              <div className="deckle-note rounded-xl p-10 text-center">
                <p className="font-typewriter text-sm text-ink-muted">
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
                    className="archival-sheet group overflow-hidden p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden rounded-lg bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.photo_url}
                        alt={p.title ?? p.city}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 px-1">
                      <span className="font-display truncate text-sm font-bold text-ink">
                        {p.title || [p.city, p.country].filter(Boolean).join(", ")}
                      </span>
                      <span className="font-typewriter shrink-0 text-[11px] text-ink-muted">
                        {fmtCardDate(p.visited_at || p.created_at)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            ))}

          {activeTab === "gems" &&
            (gemPins.length === 0 ? (
              <div className="deckle-note rounded-xl p-10 text-center">
                <p className="font-typewriter text-sm text-ink-muted">
                  {t("Passport.noGemsYet")}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/add?gem=1"
                    className="font-typewriter mt-4 inline-flex rounded-lg bg-sun px-4 py-2 text-xs font-bold text-white"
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
                    className="archival-sheet group overflow-hidden border-sun/45 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.photo_url}
                        alt={p.title ?? p.city}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                      />
                      <span className="font-typewriter absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold text-white">
                        <GemIcon className="h-3 w-3" />
                        GEM
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2 px-1">
                      <span className="font-display truncate text-sm font-bold text-ink">
                        {p.title || [p.city, p.country].filter(Boolean).join(", ")}
                      </span>
                      <span className="font-typewriter shrink-0 text-[11px] text-ink-muted">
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
                              className="rounded-full border border-sun/40 bg-sun/10 px-2 py-0.5 text-[10px] font-semibold text-ink"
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
              <div className="deckle-note rounded-xl p-10 text-center">
                <p className="font-typewriter text-sm text-ink-muted">
                  {t("Passport.noJoinMeYet")}
                </p>
                {isOwnProfile && (
                  <Link
                    href="/join-me?compose=1"
                    className="font-typewriter mt-4 inline-flex rounded-lg bg-verde px-4 py-2 text-xs font-bold text-white"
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
          onRelocate={canEditActive ? () => setRelocating((v) => !v) : undefined}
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
