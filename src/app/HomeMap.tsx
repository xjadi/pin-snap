"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import MapView from "@/components/MapView";
import PinDetailModal, { type PinEditPatch } from "@/components/PinDetailModal";
import JoinMeDetailModal from "@/components/JoinMeDetailModal";
import { JoinMeCard } from "@/components/JoinMeCard";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { GemIcon } from "@/components/GemTipsSelector";
import { JournalFeedCard } from "@/components/JournalFeedCard";
import SummaryPanel from "@/components/SummaryPanel";
import { JoinMeComposer } from "@/app/join-me/JoinMeComposer";
import { useAuth } from "@/components/AuthProvider";
import { usePinMutations } from "@/lib/usePinMutations";
import {
  countryFlag,
  filterPins,
  GEM_TIP_PRESETS,
  type MapPin,
  type PinFilter,
  type PinSummary,
} from "@/lib/pin";
import {
  filterJoinMePosts,
  isUpcomingPost,
  pointsBounds,
  type JoinMePost,
} from "@/lib/joinMe";

export type MapLayer = "all" | "pins" | "hidden-gems" | "join-me";
export type HomeTab = "explore" | "join-me" | "hidden-gems" | "map";

export default function HomeMap({
  pins,
  joinMePosts = [],
  initialIsSignedIn = false,
  initialTab = "explore",
  initialLayer = "all",
  initialQuery = "",
  summary,
  title,
  locale = "en",
}: {
  pins: MapPin[];
  joinMePosts?: JoinMePost[];
  initialIsSignedIn?: boolean;
  initialTab?: HomeTab;
  initialLayer?: MapLayer;
  initialQuery?: string;
  summary?: PinSummary;
  title?: string;
  locale?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { user, loading } = useAuth();
  const { updatePin, deletePin } = usePinMutations();

  const isSignedIn = loading ? initialIsSignedIn : Boolean(user);

  const [activeTab, setActiveTab] = useState<HomeTab>(initialTab);
  const [localPins, setLocalPins] = useState<MapPin[]>(pins);
  const [localJoinMe, setLocalJoinMe] = useState<JoinMePost[]>(joinMePosts);
  const [layer, setLayer] = useState<MapLayer>(initialLayer);
  const [active, setActive] = useState<MapPin | null>(null);
  const [activeJoinMe, setActiveJoinMe] = useState<JoinMePost | null>(null);
  const [activeFilter, setActiveFilter] = useState<PinFilter | null>(null);
  const [gemTipFilter, setGemTipFilter] = useState<string>("all");
  const [joinMeFilter, setJoinMeFilter] = useState<"all" | "open" | "upcoming">("all");
  const [showJoinMeComposer, setShowJoinMeComposer] = useState(false);

  const fitNonceRef = useRef(0);
  const contentAnchorRef = useRef<HTMLDivElement | null>(null);
  const [fitBoundsState, setFitBoundsState] = useState<{
    bounds: [[number, number], [number, number]];
    nonce: number;
  } | null>(null);

  const q = initialQuery.toLowerCase();

  // Member-only guard on client too (defense in depth alongside RLS + server filter).
  const accessiblePins = useMemo(
    () => localPins.filter((p) => isSignedIn || !p.is_hidden_gem),
    [localPins, isSignedIn],
  );

  const searchedPins = useMemo(() => {
    if (!q) return accessiblePins;
    return accessiblePins.filter((p) => {
      const hay = `${p.title ?? ""} ${p.city} ${p.country} ${p.notes} ${p.tags ?? ""} ${p.gem_tips.join(" ")} ${p.owner_display_name}`.toLowerCase();
      return hay.includes(q);
    });
  }, [accessiblePins, q]);

  const searchedJoinMe = useMemo(() => {
    if (!q) return localJoinMe;
    return localJoinMe.filter((p) => {
      const hay = `${p.title} ${p.city} ${p.country} ${p.details} ${p.schedule_note} ${p.owner_display_name}`.toLowerCase();
      return hay.includes(q);
    });
  }, [localJoinMe, q]);

  const filteredPins = useMemo(
    () => filterPins(searchedPins, activeFilter),
    [searchedPins, activeFilter],
  );

  const standardPins = useMemo(
    () => filteredPins.filter((p) => !p.is_hidden_gem),
    [filteredPins],
  );

  const hiddenGemPins = useMemo(
    () => filteredPins.filter((p) => p.is_hidden_gem),
    [filteredPins],
  );

  const filteredHiddenGems = useMemo(() => {
    if (gemTipFilter === "all") return hiddenGemPins;
    return hiddenGemPins.filter((p) => p.gem_tips.includes(gemTipFilter));
  }, [hiddenGemPins, gemTipFilter]);

  const filteredJoinMe = useMemo(
    () => filterJoinMePosts(searchedJoinMe, activeFilter),
    [searchedJoinMe, activeFilter],
  );

  const tabJoinMePosts = useMemo(() => {
    return filteredJoinMe.filter((p) => {
      if (joinMeFilter === "open" && p.status !== "open") return false;
      if (joinMeFilter === "upcoming" && !isUpcomingPost(p)) return false;
      return true;
    });
  }, [filteredJoinMe, joinMeFilter]);

  const visibleMapPins = useMemo(() => {
    if (layer === "join-me") return [];
    if (layer === "pins") return standardPins;
    if (layer === "hidden-gems") return hiddenGemPins;
    return filteredPins;
  }, [layer, standardPins, hiddenGemPins, filteredPins]);

  const visibleMapJoinMe = layer === "pins" || layer === "hidden-gems" ? [] : filteredJoinMe;

  const canEditActive =
    !loading && Boolean(user && active && active.owner_id === user.id);

  async function handleSave(patch: PinEditPatch) {
    if (!active) return;
    await updatePin(active.id, patch, { setPins: setLocalPins, setActive });
  }

  async function handleDelete(id: string) {
    await deletePin(id, { setPins: setLocalPins, setActive });
  }

  function handleJoinMeUpdated(updated: JoinMePost) {
    setLocalJoinMe((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setActiveJoinMe((prev) => (prev && prev.id === updated.id ? updated : prev));
  }

  function handleJoinMeDeleted(id: string) {
    setLocalJoinMe((prev) => prev.filter((p) => p.id !== id));
    setActiveJoinMe((prev) => (prev?.id === id ? null : prev));
  }

  function handleJoinMeCreated(created: JoinMePost) {
    setLocalJoinMe((prev) => [created, ...prev]);
    setShowJoinMeComposer(false);
    router.refresh();
  }

  function fitToPoints(points: Array<{ lat: number; lng: number }>) {
    const bounds = pointsBounds(points);
    if (bounds) {
      fitNonceRef.current += 1;
      setFitBoundsState({ bounds, nonce: fitNonceRef.current });
    }
  }

  function handleLayerChange(nextLayer: MapLayer) {
    setLayer(nextLayer);
    if (nextLayer === "join-me" && filteredJoinMe.length > 0) {
      fitToPoints(filteredJoinMe);
    } else if (nextLayer === "hidden-gems" && hiddenGemPins.length > 0) {
      fitToPoints(hiddenGemPins);
    } else if (nextLayer === "pins" && activeFilter && standardPins.length > 0) {
      fitToPoints(standardPins);
    }
  }

  function applyFilter(f: PinFilter | null) {
    setActiveFilter(f);
    if (f) {
      const nextPins = layer === "join-me" ? [] : filterPins(searchedPins, f);
      const nextJoinMe =
        layer === "pins" || layer === "hidden-gems"
          ? []
          : filterJoinMePosts(searchedJoinMe, f);
      fitToPoints([...nextPins, ...nextJoinMe]);
      contentAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      setFitBoundsState(null);
    }
  }

  function openMapTab(targetLayer?: MapLayer) {
    setActiveTab("map");
    if (targetLayer) handleLayerChange(targetLayer);
    setTimeout(() => {
      contentAnchorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  }

  const tabs: Array<{ id: HomeTab; label: string; count?: number }> = [
    { id: "explore", label: t("HomeTabs.tabExplore") },
    { id: "join-me", label: t("HomeTabs.tabJoinMe"), count: searchedJoinMe.length },
    {
      id: "hidden-gems",
      label: t("HomeTabs.tabHiddenGems"),
      count: isSignedIn ? hiddenGemPins.length : undefined,
    },
    { id: "map", label: t("HomeTabs.tabMap") },
  ];

  return (
    <>
      {/* Main Archival Sheet matching home.png */}
      <div className="archival-sheet overflow-hidden">
        <div className="airmail-stripe" />

        <div className="p-4 sm:p-6">
          {/* Double-bordered Hero Banner matching home.png */}
          <section className="archival-double-frame rounded-xs px-5 py-7 text-center sm:px-8 sm:py-9">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {t("HomeTabs.heroTitle")}
            </h1>
            <p className="font-display mt-1 text-xl font-bold tracking-tight sm:text-2xl">
              <span className="text-navy">{t("HomeTabs.heroLineLead")}</span>{" "}
              <span className="text-magenta">{t("HomeTabs.heroLineAccent")}</span>
            </p>
            <p className="mx-auto mt-2.5 max-w-xl text-sm text-ink-muted">
              {t("HomeTabs.heroSubtitle")}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <Link
                href={isSignedIn ? "/add" : "/login?next=%2Fadd"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-magenta px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:opacity-92 sm:text-sm"
              >
                {t("HomeTabs.createJournal")}
              </Link>
              <button
                type="button"
                onClick={() => openMapTab("all")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-2 sm:text-sm"
              >
                {t("HomeTabs.exploreMap")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("join-me");
                  if (isSignedIn) setShowJoinMeComposer(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-verde/50 bg-verde/10 px-4 py-2 text-xs font-semibold text-verde transition hover:bg-verde hover:text-white sm:text-sm"
              >
                <JoinMeIcon className="h-3.5 w-3.5" />
                <span>{t("JoinMe.newPostCta")}</span>
              </button>
            </div>
          </section>

          {/* Active Search Query Notice */}
          {initialQuery && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border bg-surface-2/65 px-3.5 py-2 text-xs">
              <span className="font-typewriter text-ink">
                🔎 {t("HomeTabs.emptySearch", { query: initialQuery }).replace("No entries match", "Filtering by")}
              </span>
              <Link
                href="/"
                className="font-typewriter font-bold text-magenta hover:underline"
              >
                {t("HomeTabs.clearSearch")} ✕
              </Link>
            </div>
          )}

          {/* Folder Tabs Bar attached to content panel (exact home.png geometry) */}
          <div
            ref={contentAnchorRef}
            id="community-map"
            className="mt-6 scroll-mt-20"
          >
            <div
              role="tablist"
              aria-label="Journal views"
              className="flex flex-wrap items-end gap-1.5 border-b border-border"
            >
              {tabs.map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`-mb-px inline-flex items-center gap-1.5 rounded-t-lg border px-3.5 py-2 text-xs font-semibold transition sm:px-5 sm:text-sm ${
                      selected
                        ? "border-border border-b-surface bg-surface text-ink"
                        : "border-transparent bg-surface-2/90 text-ink-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    {tab.id === "join-me" && (
                      <JoinMeIcon className="h-3.5 w-3.5 text-verde" />
                    )}
                    {tab.id === "hidden-gems" && (
                      <GemIcon className="h-3.5 w-3.5 text-sun" />
                    )}
                    <span>{tab.label}</span>
                    {typeof tab.count === "number" && tab.count > 0 && (
                      <span className="font-typewriter rounded-full bg-paper px-1.5 py-0.5 text-[10px] font-bold text-ink-muted">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Panel Container */}
            <div className="pt-5">
              {/* TAB 1: EXPLORE FEED */}
              {activeTab === "explore" && (
                <div className="space-y-8">
                  {searchedPins.length === 0 ? (
                    <div className="deckle-note rounded-xl p-10 text-center">
                      <p className="font-typewriter text-sm text-ink-muted">
                        {initialQuery
                          ? t("HomeTabs.emptySearch", { query: initialQuery })
                          : t("HomeTabs.emptyFeed")}
                      </p>
                      <Link
                        href="/add"
                        className="mt-4 inline-flex rounded-lg bg-magenta px-4 py-2 text-xs font-bold text-white"
                      >
                        {t("HomeTabs.createJournal")}
                      </Link>
                    </div>
                  ) : (
                    <div className="grid gap-5 md:grid-cols-2">
                      {searchedPins.map((p, i) => (
                        <JournalFeedCard
                          key={p.id}
                          pin={p}
                          index={i}
                          locale={locale}
                          onClick={() => setActive(p)}
                        />
                      ))}
                    </div>
                  )}

                  {/* Quick Join Me Preview Strip at bottom of Explore Feed */}
                  {searchedJoinMe.length > 0 && (
                    <section className="border-t border-dashed border-border pt-6">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <JoinMeIcon className="h-4 w-4 text-verde" />
                          <h2 className="font-display text-base font-bold text-ink">
                            {t("JoinMe.boardTitle")}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveTab("join-me")}
                          className="font-typewriter text-xs font-bold text-verde hover:underline"
                        >
                          {t("JoinMe.openBoard")}
                        </button>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {searchedJoinMe.slice(0, 3).map((post) => (
                          <JoinMeCard key={post.id} post={post} locale={locale} />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* TAB 2: JOIN ME MODULE */}
              {activeTab === "join-me" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/55 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <JoinMeIcon className="h-4 w-4 text-verde" />
                        <h2 className="font-display text-lg font-bold text-ink">
                          {t("JoinMe.boardTitle")}
                        </h2>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {t("JoinMe.boardSubtitle")}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMapTab("join-me")}
                        className="font-typewriter rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:border-verde hover:text-verde"
                      >
                        🗺️ {t("JoinMe.viewOnMap")}
                      </button>

                      {isSignedIn ? (
                        <button
                          type="button"
                          onClick={() => setShowJoinMeComposer((v) => !v)}
                          className="font-typewriter rounded-lg bg-verde px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                        >
                          {showJoinMeComposer ? t("JoinMe.cancel") : t("JoinMe.newPostCta")}
                        </button>
                      ) : (
                        <Link
                          href="/login?next=%2Fjoin-me%3Fcompose%3D1"
                          className="font-typewriter rounded-lg bg-verde px-3.5 py-1.5 text-xs font-bold text-white shadow-xs"
                        >
                          {t("JoinMe.signInToPost")}
                        </Link>
                      )}
                    </div>
                  </div>

                  {showJoinMeComposer && isSignedIn && (
                    <JoinMeComposer
                      existingPosts={localJoinMe}
                      locale={locale}
                      onSaved={handleJoinMeCreated}
                      onCancel={() => setShowJoinMeComposer(false)}
                    />
                  )}

                  {/* Sub-filters */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-typewriter inline-flex rounded-lg border border-border bg-surface-2/70 p-0.5 text-xs">
                      {(
                        [
                          ["all", t("JoinMe.filterAll")],
                          ["open", t("JoinMe.filterOpen")],
                          ["upcoming", t("JoinMe.filterUpcoming")],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setJoinMeFilter(key)}
                          className={`rounded-md px-3 py-1 font-bold uppercase tracking-wider transition ${
                            joinMeFilter === key
                              ? "bg-verde text-white"
                              : "text-ink-muted hover:text-ink"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <Link
                      href="/join-me"
                      className="font-typewriter text-xs font-bold text-verde hover:underline"
                    >
                      {t("JoinMe.openBoard")}
                    </Link>
                  </div>

                  {tabJoinMePosts.length === 0 ? (
                    <div className="deckle-note rounded-xl p-10 text-center">
                      <p className="font-typewriter text-sm text-ink-muted">
                        {t("JoinMe.emptyBoard")}
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {tabJoinMePosts.map((post) => (
                        <JoinMeCard key={post.id} post={post} locale={locale} />
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: HIDDEN GEMS (MEMBERS ONLY) */}
              {activeTab === "hidden-gems" && (
                <div className="space-y-5">
                  {!isSignedIn ? (
                    <div className="archival-double-frame rounded-lg px-6 py-10 text-center">
                      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-sun/60 bg-sun/15 text-sun">
                        <GemIcon className="h-6 w-6" />
                      </div>
                      <h2 className="font-display mt-3 text-xl font-bold text-ink">
                        {t("HiddenGem.lockedTitle")}
                      </h2>
                      <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
                        {t("HiddenGem.lockedSubtitle")}
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        {GEM_TIP_PRESETS.slice(0, 3).map((preset) => (
                          <span
                            key={preset.id}
                            className="inline-flex items-center gap-1 rounded-full border border-sun/40 bg-surface px-3 py-1 text-xs font-semibold text-ink"
                          >
                            <span>{preset.icon}</span>
                            <span>{locale === "th" ? preset.labelTh : preset.labelEn}</span>
                          </span>
                        ))}
                      </div>
                      <Link
                        href="/login?next=%2F%3Ftab%3Dhidden-gems"
                        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-magenta px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xs transition hover:opacity-92"
                      >
                        🔐 {t("HiddenGem.unlockCta")}
                      </Link>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sun/45 bg-sun/8 p-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <GemIcon className="h-4 w-4 text-sun" />
                            <h2 className="font-display text-lg font-bold text-ink">
                              {t("HiddenGem.sectionTitle")}
                            </h2>
                            <span className="font-typewriter rounded border border-sun/50 bg-surface px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sun">
                              {t("HiddenGem.membersOnlyBadge")}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {t("HiddenGem.sectionSubtitle")}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openMapTab("hidden-gems")}
                            className="font-typewriter rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:border-sun hover:text-sun"
                          >
                            🗺️ {t("JoinMe.viewOnMap")}
                          </button>
                          <Link
                            href="/add?gem=1"
                            className="font-typewriter rounded-lg bg-sun px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95"
                          >
                            {t("HiddenGem.pinGemCta")}
                          </Link>
                        </div>
                      </div>

                      {/* Know-Before-You-Go Tip Filter Chips */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setGemTipFilter("all")}
                          className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                            gemTipFilter === "all"
                              ? "border-sun bg-sun text-white"
                              : "border-border bg-surface-2 text-ink-muted hover:text-ink"
                          }`}
                        >
                          {t("HiddenGem.filterAllTips")} ({hiddenGemPins.length})
                        </button>
                        {GEM_TIP_PRESETS.map((preset) => {
                          const count = hiddenGemPins.filter((p) =>
                            p.gem_tips.includes(preset.id),
                          ).length;
                          const activeTip = gemTipFilter === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                setGemTipFilter(activeTip ? "all" : preset.id)
                              }
                              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                                activeTip
                                  ? "border-sun bg-sun text-white"
                                  : "border-border bg-surface text-ink hover:border-sun/60"
                              }`}
                            >
                              <span aria-hidden>{preset.icon}</span>
                              <span>
                                {locale === "th" ? preset.labelTh : preset.labelEn}
                              </span>
                              {count > 0 && (
                                <span className="font-typewriter text-[10px] opacity-80">
                                  ({count})
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {filteredHiddenGems.length === 0 ? (
                        <div className="deckle-note rounded-xl p-10 text-center">
                          <p className="font-typewriter text-sm text-ink-muted">
                            {t("HiddenGem.emptyGems")}
                          </p>
                          <Link
                            href="/add?gem=1"
                            className="font-typewriter mt-4 inline-flex rounded-lg bg-sun px-4 py-2 text-xs font-bold text-white"
                          >
                            {t("HiddenGem.pinGemCta")}
                          </Link>
                        </div>
                      ) : (
                        <div className="grid gap-5 md:grid-cols-2">
                          {filteredHiddenGems.map((p, i) => (
                            <JournalFeedCard
                              key={p.id}
                              pin={p}
                              index={i}
                              locale={locale}
                              onClick={() => setActive(p)}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: COMMUNITY MAP */}
              {activeTab === "map" && (
                <div className="space-y-6">
                  {/* Map Layer Filter Bar: All | Pins | Hidden Gems (members) | Join Me */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {activeFilter && (
                        <button
                          type="button"
                          onClick={() => applyFilter(null)}
                          className="luggage-tag cursor-pointer transition hover:opacity-85"
                        >
                          {activeFilter.type === "country" && (
                            <span aria-hidden>{countryFlag(activeFilter.value)}</span>
                          )}
                          <span>{activeFilter.value}</span>
                          <span className="text-magenta">✕</span>
                        </button>
                      )}
                    </div>

                    <div
                      role="group"
                      aria-label="Map filter"
                      className="font-typewriter inline-flex flex-wrap items-center rounded-lg border border-border bg-surface-2/85 p-0.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLayerChange("all")}
                        aria-pressed={layer === "all"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "all"
                            ? "bg-ink text-paper"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span>{t("Map.filterAll")}</span>
                        <span className="opacity-75">
                          {filteredPins.length + filteredJoinMe.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLayerChange("pins")}
                        aria-pressed={layer === "pins"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "pins"
                            ? "bg-magenta text-white"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        <span aria-hidden>📌</span>
                        <span>{t("Map.filterPins")}</span>
                        <span className="opacity-80">{standardPins.length}</span>
                      </button>

                      {isSignedIn && (
                        <button
                          type="button"
                          onClick={() => handleLayerChange("hidden-gems")}
                          aria-pressed={layer === "hidden-gems"}
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                            layer === "hidden-gems"
                              ? "bg-sun text-white"
                              : "text-sun hover:bg-sun/10"
                          }`}
                        >
                          <GemIcon className="h-3.5 w-3.5" />
                          <span>{t("Map.filterHiddenGems")}</span>
                          <span className="opacity-85">{hiddenGemPins.length}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleLayerChange("join-me")}
                        aria-pressed={layer === "join-me"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "join-me"
                            ? "bg-verde text-white"
                            : "text-verde hover:bg-verde/10"
                        }`}
                      >
                        <JoinMeIcon className="h-3.5 w-3.5" />
                        <span>{t("Map.filterJoinMe")}</span>
                        <span className="opacity-85">{filteredJoinMe.length}</span>
                      </button>
                    </div>
                  </div>

                  {/* Taped Field Map Frame */}
                  <div className="relative rounded-lg border-2 border-border bg-surface p-2">
                    <div
                      aria-hidden
                      className="scotch-tape absolute -left-3 -top-2.5 z-10 h-5 w-16 -rotate-45"
                    />
                    <div
                      aria-hidden
                      className="scotch-tape absolute -right-3 -top-2.5 z-10 h-5 w-16 rotate-45"
                    />

                    <div className="overflow-hidden rounded border border-border/70">
                      <MapView
                        pins={visibleMapPins}
                        joinMePosts={visibleMapJoinMe}
                        locale={locale}
                        initialZoom={5}
                        onPinClick={(pin) => setActive(pin)}
                        onJoinMeClick={(post) => setActiveJoinMe(post)}
                        fitBounds={fitBoundsState ?? undefined}
                        className="h-[54vh] w-full"
                      />
                    </div>

                    {/* Map Legend Footer */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="font-typewriter flex flex-wrap items-center gap-3 text-xs font-bold text-ink-muted">
                        {(layer === "all" || layer === "pins") && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="inline-block h-3 w-3 rounded-full bg-magenta" />
                            {t("Map.legendPins")} ({standardPins.length})
                          </span>
                        )}
                        {isSignedIn && (layer === "all" || layer === "hidden-gems") && (
                          <span className="inline-flex items-center gap-1.5 text-sun">
                            <GemIcon className="h-3.5 w-3.5" />
                            {t("Map.legendHiddenGems")} ({hiddenGemPins.length})
                          </span>
                        )}
                        {(layer === "all" || layer === "join-me") && (
                          <span className="inline-flex items-center gap-1.5 text-verde">
                            <JoinMeIcon className="h-3.5 w-3.5" />
                            {t("Map.legendJoinMe")} ({filteredJoinMe.length})
                          </span>
                        )}
                      </div>

                      <Link
                        href="/join-me"
                        className="font-typewriter text-[11px] font-bold uppercase tracking-wider text-verde hover:underline"
                      >
                        {t("JoinMe.openBoard")}
                      </Link>
                    </div>
                  </div>

                  {/* Country/City Running Log */}
                  {summary && title && (
                    <SummaryPanel
                      pins={accessiblePins}
                      summary={summary}
                      title={title}
                      locale={locale}
                      activeFilter={activeFilter}
                      onFilter={applyFilter}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {active && (
        <PinDetailModal
          key={active.id}
          pin={active}
          canEdit={canEditActive}
          onClose={() => setActive(null)}
          onSave={canEditActive ? handleSave : undefined}
          onDelete={canEditActive ? handleDelete : undefined}
        />
      )}

      {activeJoinMe && (
        <JoinMeDetailModal
          key={activeJoinMe.id}
          post={activeJoinMe}
          locale={locale}
          onClose={() => setActiveJoinMe(null)}
          onPostUpdated={handleJoinMeUpdated}
          onPostDeleted={handleJoinMeDeleted}
        />
      )}
    </>
  );
}
