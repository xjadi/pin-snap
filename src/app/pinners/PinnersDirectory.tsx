"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { resolvePassportAvatar } from "@/lib/profilePassport";
import { PassportFlagSvg } from "@/app/profile/ProfileEditor";
import {
  EMPTY_LOCAL_CONNECTIONS,
  computeTravelerRank,
  findCountryFlagOption,
  getCountryDisplayName,
  getCountryFlagOption,
  mergeConnectionMaps,
  readLocalPinnerConnections,
  respondToPinnerRequest,
  sendPinnerRequest,
  subscribeLocalPinnerConnections,
  type ConnectionMap,
  type DirectoryPinner,
  type IncomingPinnerRequest,
  type PinnersDirectoryPayload,
} from "@/lib/pinnerConnections";
import { RankIcon } from "@/components/RankStampEmblem";
import {
  ChatIcon,
  CheckCircleIcon,
  CheckIcon,
  CloseIcon,
  HandshakeIcon,
  LocationOnIcon,
  MailNavIcon,
  MapIcon,
  MarkEmailUnreadIcon,
  NearMeIcon,
  PersonSearchIcon,
  PublicIcon,
  ScheduleIcon,
  TravelExploreIcon,
} from "@/components/FieldIcons";

export type DirectoryTab = "connected" | "discover";

interface AcceptedNotice {
  id: string;
  name: string;
}

const NAME_SENTINEL = "__PINNER_NAME_TOKEN__";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatPlace(pinner: DirectoryPinner, locale: string): string {
  const city = pinner.latestCity.trim();
  const country = pinner.latestCountry.trim();
  const localizedCountry = country ? getCountryDisplayName(country, locale) : "";
  if (city && localizedCountry) return `${city}, ${localizedCountry}`;
  if (city) return city;
  if (localizedCountry) return localizedCountry;
  return "";
}

function PinnerAvatar({ pinner }: { pinner: DirectoryPinner }) {
  const avatarSrc = resolvePassportAvatar(pinner.avatarUrl, pinner.gender);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = Boolean(avatarSrc) && failedSrc !== avatarSrc;
  const flagOption = getCountryFlagOption(
    pinner.nationalityCode || pinner.nationality,
  );

  return (
    <div className="relative h-12 w-12 shrink-0">
      <Link
        href={`/users/${pinner.id}`}
        className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full border border-outline bg-surface-container text-on-surface transition-opacity hover:opacity-90"
        aria-label={pinner.displayName}
      >
        {showImage ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={avatarSrc}
            alt={pinner.displayName}
            className="h-full w-full object-cover"
            onError={() => setFailedSrc(avatarSrc)}
          />
        ) : (
          <span className="font-headline text-title-sm font-bold text-on-surface">
            {getInitials(pinner.displayName)}
          </span>
        )}
      </Link>
      <span
        className="pointer-events-none absolute -bottom-0.5 -right-0.5 inline-flex overflow-hidden rounded-[2px] border border-outline bg-surface-card p-0.5 shadow-xs"
        title={flagOption.countryName}
      >
        <PassportFlagSvg
          nationality={flagOption}
          className="h-2.5 w-3.5 rounded-[1px]"
        />
      </span>
    </div>
  );
}

function TravelerRankBadge({
  pinCount,
  countryCount,
}: {
  pinCount: number;
  countryCount: number;
}) {
  const t = useTranslations("Pinners");
  const rank = computeTravelerRank(pinCount, countryCount);

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-typewriter text-[10px] font-bold uppercase leading-none tracking-wider ${rank.badgeClass}`}
    >
      <RankIcon tier={rank.tier} className="h-3 w-3 shrink-0" />
      <span>{t(rank.labelKey)}</span>
      <span aria-hidden="true">•</span>
      <span className="tabular-nums">{rank.count}</span>
    </span>
  );
}

export default function PinnersDirectory({
  initialData,
  locale,
  initialTab,
  initialQuery = "",
  initialCountry = "all",
}: {
  initialData: PinnersDirectoryPayload;
  locale: string;
  initialTab: DirectoryTab;
  initialQuery?: string;
  initialCountry?: string;
}) {
  const t = useTranslations("Pinners");
  const tInbox = useTranslations("Inbox");
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const currentUserId = initialData.currentUserId;

  const [activeTab, setActiveTab] = useState<DirectoryTab>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [countryFilter, setCountryFilter] = useState<string>(() => {
    const clean = initialCountry.trim();
    return clean || "all";
  });
  const [clientOverrides, setClientOverrides] = useState<ConnectionMap>({});
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const [acceptedNotices, setAcceptedNotices] = useState<AcceptedNotice[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // React 19-safe hydration of localStorage fallback connections
  const localRows = useSyncExternalStore(
    subscribeLocalPinnerConnections,
    () => readLocalPinnerConnections(currentUserId),
    () => EMPTY_LOCAL_CONNECTIONS,
  );

  // Effective connection map: server -> localStorage fallback -> in-session overrides
  const effectiveConnectionMap = useMemo<ConnectionMap>(() => {
    const merged = mergeConnectionMaps(
      initialData.connectionMap,
      localRows,
      currentUserId,
    );
    const overrideKeys = Object.keys(clientOverrides);
    if (overrideKeys.length === 0) return merged;
    return {
      ...merged,
      ...clientOverrides,
    };
  }, [initialData.connectionMap, localRows, currentUserId, clientOverrides]);

  // Unified pool of all directory pinners + incoming request metadata
  const { allPinners, incomingMetaById } = useMemo(() => {
    const byId = new Map<string, DirectoryPinner>();
    for (const p of initialData.myPinners) {
      byId.set(p.id, p);
    }
    for (const req of initialData.incomingRequests) {
      if (!byId.has(req.pinner.id)) {
        byId.set(req.pinner.id, req.pinner);
      }
    }
    for (const p of initialData.discoverPinners) {
      if (!byId.has(p.id)) {
        byId.set(p.id, p);
      }
    }

    const meta = new Map<
      string,
      { connectionId: string; note: string; createdAt: string }
    >();
    for (const req of initialData.incomingRequests) {
      meta.set(req.pinner.id, {
        connectionId: req.connectionId,
        note: req.note,
        createdAt: req.createdAt,
      });
    }

    return {
      allPinners: Array.from(byId.values()),
      incomingMetaById: meta,
    };
  }, [initialData]);

  // Derived partitions stay 100% consistent on Accept / Decline / Request
  const { incomingRequests, myPinners, discoverPinners } = useMemo(() => {
    const incoming: IncomingPinnerRequest[] = [];
    const connected: DirectoryPinner[] = [];
    const discover: DirectoryPinner[] = [];

    for (const pinner of allPinners) {
      const entry = effectiveConnectionMap[pinner.id];
      const status = entry?.status ?? "none";

      if (status === "connected") {
        connected.push(pinner);
        continue;
      }

      if (status === "incoming_pending") {
        const fallbackMeta = incomingMetaById.get(pinner.id);
        incoming.push({
          connectionId:
            entry?.connectionId ??
            fallbackMeta?.connectionId ??
            `incoming-${pinner.id}`,
          pinner,
          note: entry?.note ?? fallbackMeta?.note ?? "",
          createdAt: entry?.createdAt ?? fallbackMeta?.createdAt ?? "",
        });
      }

      discover.push(pinner);
    }

    connected.sort((a, b) => {
      if (a.isOnlineRecent !== b.isOnlineRecent) {
        return a.isOnlineRecent ? -1 : 1;
      }
      return b.pinCount - a.pinCount;
    });

    const reasonPriority = (
      k?: DirectoryPinner["recommendationReasonKey"],
    ): number => {
      if (k === "recommendedMutual") return 0;
      if (k === "recommendedSharedInterest") return 1;
      return 2;
    };

    discover.sort((a, b) => {
      const diff =
        reasonPriority(a.recommendationReasonKey) -
        reasonPriority(b.recommendationReasonKey);
      if (diff !== 0) return diff;
      return b.pinCount - a.pinCount;
    });

    return {
      incomingRequests: incoming,
      myPinners: connected,
      discoverPinners: discover,
    };
  }, [allPinners, effectiveConnectionMap, incomingMetaById]);

  const filterMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const countryLower = countryFilter.trim().toLowerCase();
    const nearbyTarget = (initialData.currentUserCountry ?? "")
      .trim()
      .toLowerCase();

    return (pinner: DirectoryPinner): boolean => {
      const homeCountry = getCountryFlagOption(
        pinner.nationalityCode || pinner.nationality,
      ).countryName;

      if (countryLower && countryLower !== "all") {
        if (countryLower === "nearby") {
          if (nearbyTarget) {
            const inNearby =
              pinner.latestCountry.toLowerCase() === nearbyTarget ||
              homeCountry.toLowerCase() === nearbyTarget ||
              pinner.countries.some((c) => c.toLowerCase() === nearbyTarget);
            if (!inNearby) return false;
          } else if (!pinner.isOnlineRecent) {
            return false;
          }
        } else {
          const matchesCountry =
            pinner.latestCountry.toLowerCase() === countryLower ||
            homeCountry.toLowerCase() === countryLower ||
            pinner.countries.some((c) => c.toLowerCase() === countryLower);
          if (!matchesCountry) return false;
        }
      }

      if (!q) return true;

      const localizedCountries = pinner.countries
        .map((c) => getCountryDisplayName(c, locale))
        .join(" ");
      const haystack = [
        pinner.displayName,
        pinner.handle,
        pinner.latestCity,
        pinner.latestCountry,
        pinner.nationality,
        homeCountry,
        getCountryDisplayName(homeCountry, locale),
        pinner.countries.join(" "),
        localizedCountries,
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    };
  }, [query, countryFilter, initialData.currentUserCountry, locale]);

  const filteredMyPinners = useMemo(
    () => myPinners.filter(filterMatches),
    [myPinners, filterMatches],
  );
  const filteredDiscoverPinners = useMemo(
    () => discoverPinners.filter(filterMatches),
    [discoverPinners, filterMatches],
  );

  const hasActiveFilters =
    query.trim().length > 0 || countryFilter.toLowerCase() !== "all";

  function getCountryPillLabel(country: string): string {
    const lower = country.toLowerCase();
    if (lower === "thailand") return t("filterThailand");
    if (lower === "laos") return t("filterLaos");
    if (lower === "japan") return t("filterJapan");
    return getCountryDisplayName(country, locale);
  }

  function formatRecommendation(pinner: DirectoryPinner): string {
    const meta = pinner.recommendationMeta?.trim();
    if (pinner.recommendationReasonKey === "recommendedMutual" && meta) {
      return t("recommendedMutual", {
        meta: getCountryDisplayName(meta, locale),
      });
    }
    if (
      pinner.recommendationReasonKey === "recommendedSharedInterest" &&
      meta
    ) {
      return t("recommendedSharedInterest", { meta });
    }
    if (pinner.recommendationReasonKey === "recommendedExplore" && meta) {
      return t("recommendedExplore", {
        meta: getCountryDisplayName(meta, locale),
      });
    }
    return t("recommendedWorldwide");
  }

  async function handleAccept(pinner: DirectoryPinner, connectionId?: string) {
    if (!currentUserId) {
      router.push("/login?next=/pinners");
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyIds((prev) => ({ ...prev, [pinner.id]: true }));

    const result = await respondToPinnerRequest(supabase, {
      connectionId,
      currentUserId,
      requesterId: pinner.id,
      decision: "accepted",
    });

    setBusyIds((prev) => ({ ...prev, [pinner.id]: false }));

    if (!result.ok) {
      setErrorMessage(t("requestError"));
      return;
    }

    setClientOverrides((prev) => ({
      ...prev,
      [pinner.id]: {
        status: "connected",
        connectionId,
      },
    }));
    setAcceptedNotices((prev) => [
      { id: `${pinner.id}-${Date.now()}`, name: pinner.displayName },
      ...prev.filter((item) => item.name !== pinner.displayName),
    ]);
  }

  async function handleDecline(pinner: DirectoryPinner, connectionId?: string) {
    if (!currentUserId) {
      router.push("/login?next=/pinners");
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyIds((prev) => ({ ...prev, [pinner.id]: true }));

    const result = await respondToPinnerRequest(supabase, {
      connectionId,
      currentUserId,
      requesterId: pinner.id,
      decision: "declined",
    });

    setBusyIds((prev) => ({ ...prev, [pinner.id]: false }));

    if (!result.ok) {
      setErrorMessage(t("requestError"));
      return;
    }

    setClientOverrides((prev) => ({
      ...prev,
      [pinner.id]: {
        status: "none",
      },
    }));
  }

  async function handleSendRequest(pinner: DirectoryPinner) {
    if (!currentUserId) {
      router.push("/login?next=/pinners");
      return;
    }
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyIds((prev) => ({ ...prev, [pinner.id]: true }));

    const result = await sendPinnerRequest(supabase, currentUserId, pinner.id);

    setBusyIds((prev) => ({ ...prev, [pinner.id]: false }));

    if (!result.ok) {
      setErrorMessage(t("requestError"));
      return;
    }

    setClientOverrides((prev) => ({
      ...prev,
      [pinner.id]: {
        status: "outgoing_pending",
        connectionId: result.connection?.id,
        createdAt: result.connection?.created_at,
      },
    }));
    setStatusMessage(t("requestSentToast", { name: pinner.displayName }));
  }

  function renderAddedConfirmationText(name: string) {
    const parts = t("addedConfirmation", { name: NAME_SENTINEL }).split(
      NAME_SENTINEL,
    );
    if (parts.length < 2) {
      return (
        <>
          <strong>{name}</strong> {t("addedConfirmation", { name })}
        </>
      );
    }
    return (
      <>
        {parts[0]}
        <strong className="font-semibold text-on-surface">{name}</strong>
        {parts.slice(1).join(name)}
      </>
    );
  }

  const activeList =
    activeTab === "connected" ? filteredMyPinners : filteredDiscoverPinners;

  return (
    <>
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-gutter-sm border-b border-outline pb-gutter-md sm:flex-row sm:items-end">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {t("title")}
          </h1>
          <p className="font-typewriter mt-gutter-xs text-label-md uppercase tracking-wider text-on-surface-variant">
            {t("subtitle")}
          </p>
        </div>

        <Link
          href="/join-me"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-sm border border-outline bg-surface-card px-gutter-md py-gutter-xs font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container sm:self-auto"
        >
          <MapIcon className="h-[18px] w-[18px] text-primary" />
          <span>{t("meetupMap")}</span>
        </Link>
      </header>

      {/* Search & Quick Country / Proximity Filter Pills */}
      <section className="space-y-gutter-sm">
        <div className="flex items-center gap-gutter-sm rounded-md border border-outline bg-surface-container px-gutter-md py-gutter-sm shadow-sm transition-colors focus-within:border-primary focus-within:ring-1 focus-within:ring-primary">
          <PersonSearchIcon className="h-5 w-5 shrink-0 text-on-surface-variant" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            className="w-full bg-transparent font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:outline-none"
          />
          {query.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={t("clearFilters")}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        </div>

        <div
          className="flex items-center gap-gutter-sm overflow-x-auto pb-1"
          role="group"
          aria-label={t("title")}
        >
          {/* All pill */}
          <button
            type="button"
            onClick={() => setCountryFilter("all")}
            aria-pressed={countryFilter.toLowerCase() === "all"}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-gutter-md py-1.5 font-title text-title-sm transition-colors ${
              countryFilter.toLowerCase() === "all"
                ? "border-primary bg-primary text-on-primary"
                : "border-outline bg-surface-card text-on-surface hover:bg-surface-container"
            }`}
          >
            <PublicIcon className="h-4 w-4 shrink-0" />
            <span>{t("filterAll")}</span>
          </button>

          {/* Country pills with crisp inline SVG flags */}
          {initialData.availableCountries.map((country) => {
            const isActive =
              countryFilter.toLowerCase() === country.toLowerCase();
            const flagOpt = findCountryFlagOption(country);
            return (
              <button
                key={country}
                type="button"
                onClick={() => setCountryFilter(country)}
                aria-pressed={isActive}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-gutter-md py-1.5 font-title text-title-sm transition-colors ${
                  isActive
                    ? "border-primary bg-primary text-on-primary"
                    : "border-outline bg-surface-card text-on-surface hover:bg-surface-container"
                }`}
              >
                {flagOpt ? (
                  <PassportFlagSvg
                    nationality={flagOpt}
                    className="h-3 w-[18px] shrink-0 rounded-[2px] border border-black/15"
                  />
                ) : (
                  <PublicIcon className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{getCountryPillLabel(country)}</span>
              </button>
            );
          })}

          {/* Nearby pill */}
          <button
            type="button"
            onClick={() => setCountryFilter("nearby")}
            aria-pressed={countryFilter.toLowerCase() === "nearby"}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-gutter-md py-1.5 font-title text-title-sm transition-colors ${
              countryFilter.toLowerCase() === "nearby"
                ? "border-primary bg-primary text-on-primary"
                : "border-outline bg-surface-card text-on-surface hover:bg-surface-container"
            }`}
          >
            <NearMeIcon
              className={`h-4 w-4 shrink-0 ${
                countryFilter.toLowerCase() === "nearby"
                  ? "text-on-primary"
                  : "text-primary"
              }`}
            />
            <span>{t("filterNearby")}</span>
          </button>
        </div>
      </section>

      {/* Signed-out soft prompt banner */}
      {!currentUserId && (
        <div className="flex flex-col justify-between gap-gutter-sm rounded-md border border-outline bg-surface-container-low px-gutter-md py-gutter-sm sm:flex-row sm:items-center">
          <p className="font-body text-body-sm text-on-surface-variant">
            {t("signInToConnect")}
          </p>
          <Link
            href="/login?next=/pinners"
            className="inline-flex shrink-0 items-center justify-center self-start rounded-sm bg-primary px-gutter-md py-1.5 font-title text-title-sm text-on-primary transition-opacity hover:opacity-95 sm:self-auto"
          >
            {t("signInCta")}
          </Link>
        </div>
      )}

      {/* Inline error / request feedback banners */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-gutter-sm rounded-md border border-error/40 bg-error/10 px-gutter-md py-gutter-sm font-body text-body-sm text-error"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss"
            className="shrink-0 opacity-80 hover:opacity-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-gutter-sm rounded-md border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface"
        >
          <div className="flex items-center gap-2">
            <CheckCircleIcon
              filled
              className="h-4 w-4 shrink-0 text-primary"
            />
            <span>{statusMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss"
            className="shrink-0 text-on-surface-variant hover:text-on-surface"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Section A: Incoming Dispatch Requests Card */}
      {currentUserId &&
        (incomingRequests.length > 0 || acceptedNotices.length > 0) && (
          <section
            aria-label={t("incomingHeading", {
              count: incomingRequests.length,
            })}
            className="overflow-hidden rounded-md border border-outline bg-surface-card shadow-sm"
          >
            <div
              className="airmail-stripes h-2.5 w-full border-b border-outline"
              aria-hidden="true"
            />
            <div className="space-y-gutter-md p-gutter-md md:p-gutter-lg">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <MarkEmailUnreadIcon className="h-[18px] w-[18px] shrink-0 text-primary" />
                  <h2 className="font-typewriter text-label-lg uppercase tracking-wider text-on-surface">
                    {t("incomingHeading", { count: incomingRequests.length })}
                  </h2>
                </div>
                <span className="rounded-[2px] border border-outline bg-surface-container-low px-2 py-0.5 font-typewriter text-label-sm uppercase text-secondary">
                  {t("airmailPriority")}
                </span>
              </div>

              {/* Inline confirmation messages when requests are accepted */}
              {acceptedNotices.length > 0 && (
                <div className="space-y-gutter-xs" role="status">
                  {acceptedNotices.map((notice) => (
                    <div
                      key={notice.id}
                      className="flex items-center justify-between gap-gutter-sm rounded-md border border-outline bg-surface-container-low px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircleIcon
                          filled
                          className="h-4 w-4 shrink-0 text-[#2E7D32] dark:text-[#4EA884]"
                        />
                        <span>{renderAddedConfirmationText(notice.name)}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAcceptedNotices((prev) =>
                            prev.filter((item) => item.id !== notice.id),
                          )
                        }
                        aria-label="Dismiss"
                        className="shrink-0 text-on-surface-variant hover:text-on-surface"
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Pending incoming request cards */}
              {incomingRequests.length > 0 && (
                <div className="space-y-gutter-sm">
                  {incomingRequests.map((req) => {
                    const pinner = req.pinner;
                    const isBusy = Boolean(busyIds[pinner.id]);
                    const place = formatPlace(pinner, locale);
                    const subtitleText = req.note.trim()
                      ? req.note.trim()
                      : place
                        ? t("currentlyPinningIn", { place })
                        : t("requestNoteDefault");

                    return (
                      <div
                        key={req.connectionId}
                        className="flex flex-col justify-between gap-gutter-md rounded-md border border-outline bg-surface-container-low p-gutter-md sm:flex-row sm:items-center"
                      >
                        <div className="flex min-w-0 items-start gap-gutter-md sm:items-center">
                          <PinnerAvatar pinner={pinner} />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <Link
                                href={`/users/${pinner.id}`}
                                className="truncate font-headline text-title-md text-on-surface transition-colors hover:text-primary hover:underline"
                              >
                                {pinner.displayName}
                              </Link>
                              <span className="font-typewriter text-body-sm text-on-surface-variant">
                                {pinner.handle}
                              </span>
                              <TravelerRankBadge
                                pinCount={pinner.pinCount}
                                countryCount={pinner.countryCount}
                              />
                            </div>
                            <p className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant">
                              <LocationOnIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                              <span className="truncate">{subtitleText}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-gutter-sm">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAccept(pinner, req.connectionId)
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-sm bg-primary px-gutter-md py-1.5 font-title text-title-sm text-on-primary transition-opacity hover:opacity-95 disabled:opacity-60 sm:flex-initial"
                          >
                            <CheckIcon className="h-4 w-4 shrink-0" />
                            <span>{t("accept")}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleDecline(pinner, req.connectionId)
                            }
                            className="inline-flex flex-1 items-center justify-center gap-1 rounded-sm border border-on-surface bg-surface-card px-gutter-md py-1.5 font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60 sm:flex-initial"
                          >
                            <CloseIcon className="h-4 w-4 shrink-0" />
                            <span>{t("decline")}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        )}

      {/* Section B: My Pinners vs Discover Worldwide */}
      <section className="space-y-gutter-md">
        {/* Header Row + Segmented Toggle */}
        <div className="flex flex-col justify-between gap-gutter-sm sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h2 className="font-typewriter text-label-lg uppercase tracking-wider text-on-surface">
              {activeTab === "connected"
                ? t("myPinnersHeading", { count: filteredMyPinners.length })
                : t("recommendedHeading", {
                    count: filteredDiscoverPinners.length,
                  })}
            </h2>
            {activeTab === "discover" && (
              <span className="rounded-[2px] border border-outline bg-surface-container-low px-2 py-0.5 font-typewriter text-label-sm uppercase text-secondary">
                {t("discoverBadge")}
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label={t("title")}
            className="inline-flex self-start rounded-full border border-outline bg-surface-container p-0.5 sm:self-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "connected"}
              onClick={() => setActiveTab("connected")}
              className={`rounded-full px-gutter-md py-1 font-title text-title-sm transition-colors ${
                activeTab === "connected"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface hover:text-primary"
              }`}
            >
              {t("tabMyPinners")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "discover"}
              onClick={() => setActiveTab("discover")}
              className={`rounded-full px-gutter-md py-1 font-title text-title-sm transition-colors ${
                activeTab === "discover"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface hover:text-primary"
              }`}
            >
              {t("tabDiscover")}
            </button>
          </div>
        </div>

        {/* Empty State vs 2-Column Passport Contact Card Grid */}
        {activeTab === "connected" && myPinners.length === 0 ? (
          <div className="space-y-gutter-sm rounded-md border border-dashed border-outline bg-surface-card p-gutter-lg text-center">
            <TravelExploreIcon className="mx-auto h-8 w-8 text-on-surface-variant" />
            <div className="space-y-gutter-xs">
              <h3 className="font-headline text-title-md text-on-surface">
                {t("emptyMyPinnersTitle")}
              </h3>
              <p className="mx-auto max-w-md font-body text-body-sm text-on-surface-variant">
                {t("emptyMyPinnersSubtitle")}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-gutter-sm pt-1">
              <button
                type="button"
                onClick={() => setActiveTab("discover")}
                className="inline-flex items-center gap-1.5 rounded-sm bg-primary px-gutter-md py-2 font-title text-title-sm text-on-primary transition-opacity hover:opacity-95"
              >
                <PublicIcon className="h-4 w-4" />
                <span>{t("discoverCta")}</span>
              </button>
              {!currentUserId && (
                <Link
                  href="/login?next=/pinners"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-outline bg-surface-container-low px-gutter-md py-2 font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container"
                >
                  {t("signInCta")}
                </Link>
              )}
            </div>
          </div>
        ) : activeList.length === 0 ? (
          <div className="space-y-gutter-xs rounded-md border border-dashed border-outline bg-surface-card p-gutter-lg text-center">
            <TravelExploreIcon className="mx-auto h-8 w-8 text-on-surface-variant" />
            <h3 className="font-headline text-title-md text-on-surface">
              {t("emptySearchTitle")}
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {t("emptySearchSubtitle")}
            </p>
            {hasActiveFilters && (
              <div className="pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCountryFilter("all");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-outline bg-surface-container-low px-gutter-md py-1.5 font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container"
                >
                  {t("clearFilters")}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
            {activeList.map((pinner) => {
              const place = formatPlace(pinner, locale);
              const connEntry = effectiveConnectionMap[pinner.id];
              const connStatus = connEntry?.status ?? "none";
              const isBusy = Boolean(busyIds[pinner.id]);

              return (
                <article
                  key={pinner.id}
                  className="flex flex-col justify-between gap-gutter-md rounded-md border border-outline bg-surface-card p-gutter-md shadow-sm transition-colors hover:border-on-surface-variant/60"
                >
                  {/* Card Top Row */}
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex min-w-0 items-start gap-gutter-md">
                      <PinnerAvatar pinner={pinner} />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`/users/${pinner.id}`}
                            className="truncate font-headline text-title-md text-on-surface transition-colors hover:text-primary hover:underline"
                          >
                            {pinner.displayName}
                          </Link>
                          <TravelerRankBadge
                            pinCount={pinner.pinCount}
                            countryCount={pinner.countryCount}
                          />
                        </div>

                        <p className="font-typewriter text-label-sm uppercase tracking-wide text-on-surface-variant tabular-nums">
                          {t("statsLine", {
                            countries: pinner.countryCount,
                            stamps: pinner.stampCount,
                          })}
                        </p>

                        {activeTab === "discover" && (
                          <p className="line-clamp-1 font-body text-body-sm text-on-surface-variant">
                            {formatRecommendation(pinner)}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Top-right Action Controls */}
                    {activeTab === "connected" ? (
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Link
                          href={`/inbox?tab=live-chat&pinner=${pinner.id}`}
                          title={tInbox("openLiveChatWith")}
                          aria-label={tInbox("openLiveChatWith")}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-outline bg-surface-container-low text-on-surface transition-colors hover:border-secondary hover:bg-surface-container hover:text-secondary"
                        >
                          <ChatIcon className="h-[18px] w-[18px]" />
                        </Link>
                        <Link
                          href={`/inbox?tab=all&compose=${pinner.id}`}
                          title={t("openInbox")}
                          aria-label={t("openInbox")}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-outline bg-surface-container-low text-on-surface transition-colors hover:border-primary hover:bg-surface-container hover:text-primary"
                        >
                          <MailNavIcon className="h-[18px] w-[18px]" />
                        </Link>
                      </div>
                    ) : (
                      <div className="shrink-0">
                        {connStatus === "incoming_pending" ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleAccept(pinner, connEntry?.connectionId)
                            }
                            className="inline-flex items-center gap-1 rounded-sm bg-primary px-gutter-sm py-1.5 font-title text-title-sm text-on-primary transition-opacity hover:opacity-95 disabled:opacity-60"
                          >
                            <CheckIcon className="h-4 w-4 shrink-0" />
                            <span>{t("accept")}</span>
                          </button>
                        ) : connStatus === "outgoing_pending" ? (
                          <button
                            type="button"
                            disabled
                            className="inline-flex cursor-default items-center gap-1 rounded-sm border border-outline bg-surface-container px-gutter-sm py-1.5 font-title text-title-sm text-on-surface"
                          >
                            <CheckCircleIcon className="h-4 w-4 shrink-0 text-primary" />
                            <span>{t("requested")}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSendRequest(pinner)}
                            className="inline-flex items-center gap-1 rounded-sm bg-primary px-gutter-sm py-1.5 font-title text-title-sm text-on-primary transition-opacity hover:opacity-95 disabled:opacity-60"
                          >
                            <HandshakeIcon className="h-4 w-4 shrink-0" />
                            <span>
                              {isBusy ? t("requesting") : t("request")}
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Bottom Footer */}
                  <div className="flex items-center justify-between gap-gutter-sm border-t border-outline-variant pt-gutter-sm">
                    <div className="flex min-w-0 items-center gap-2 font-body text-body-sm text-on-surface-variant">
                      {place ? (
                        pinner.isOnlineRecent ? (
                          <>
                            <span
                              className="online-dot shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {t("pinningIn", { place })}
                            </span>
                          </>
                        ) : (
                          <>
                            <ScheduleIcon className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
                            <span className="truncate">
                              {t("lastPinnedIn", { place })}
                            </span>
                          </>
                        )
                      ) : (
                        <>
                          <ScheduleIcon className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
                          <span className="truncate">{t("newTraveler")}</span>
                        </>
                      )}
                    </div>
                    <span className="shrink-0 font-typewriter text-label-sm uppercase text-on-surface-variant">
                      {pinner.handle}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
