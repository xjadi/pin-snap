"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import MapView from "@/components/MapView";
import PinDetailModal, { type PinEditPatch } from "@/components/PinDetailModal";
import JoinMeDetailModal from "@/components/JoinMeDetailModal";
import { JoinShareMeetupModal } from "@/components/JoinShareMeetupModal";
import { JoinMeCard } from "@/components/JoinMeCard";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { GemIcon } from "@/components/GemTipsSelector";
import { JournalFeedCard } from "@/components/JournalFeedCard";
import { AddIcon } from "@/components/FieldIcons";
import SummaryPanel from "@/components/SummaryPanel";
import { JoinMeComposer } from "@/app/join-me/JoinMeComposer";
import { useAuth } from "@/components/AuthProvider";
import { usePinMutations } from "@/lib/usePinMutations";
import {
  EMPTY_LOCAL_CONNECTIONS,
  mergeConnectionMaps,
  readLocalPinnerConnections,
  respondToPinnerRequest,
  sendPinnerRequest,
  subscribeLocalPinnerConnections,
  type ConnectionMap,
} from "@/lib/pinnerConnections";
import {
  EMPTY_SAVED_PIN_IDS,
  readLocalSavedPinIds,
  subscribeLocalSavedPins,
  toggleSavedPinRecord,
} from "@/lib/inboxData";
import {
  countryFlag,
  filterPins,
  GEM_TIP_PRESETS,
  type MapPin,
  type PinFilter,
  type PinSummary,
} from "@/lib/pin";
import {
  filterJoinMeByType,
  filterJoinMePosts,
  isUpcomingPost,
  MEETUP_VIBES,
  pointsBounds,
  SHARE_COST_CATEGORIES,
  type JoinMePost,
  type JoinMePostType,
} from "@/lib/joinMe";

export type MapLayer =
  | "all"
  | "pins"
  | "hidden-gems"
  | "share-cost"
  | "meetup"
  | "join-me";
export type HomeTab = "explore" | "join-me" | "hidden-gems" | "map";

export default function HomeMap({
  pins,
  joinMePosts = [],
  initialIsSignedIn = false,
  initialCurrentUserId = null,
  initialConnections = {},
  initialSavedPinIds = [],
  pinCountByUser = {},
  countryCountByUser = {},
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
  initialCurrentUserId?: string | null;
  initialConnections?: ConnectionMap;
  initialSavedPinIds?: string[];
  pinCountByUser?: Record<string, number>;
  countryCountByUser?: Record<string, number>;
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
  const currentUserId = loading ? initialCurrentUserId : (user?.id ?? null);

  const [connectionOverrides, setConnectionOverrides] =
    useState<ConnectionMap>(initialConnections);
  const [busyPeerIds, setBusyPeerIds] = useState<Record<string, boolean>>({});
  const [savedPinOverrides, setSavedPinOverrides] = useState<
    Record<string, boolean>
  >({});
  const [busySavePinIds, setBusySavePinIds] = useState<Record<string, boolean>>(
    {},
  );

  const localConnectionRows = useSyncExternalStore(
    subscribeLocalPinnerConnections,
    () => readLocalPinnerConnections(currentUserId),
    () => EMPTY_LOCAL_CONNECTIONS,
  );

  const localSavedPinIds = useSyncExternalStore(
    subscribeLocalSavedPins,
    () => readLocalSavedPinIds(currentUserId),
    () => EMPTY_SAVED_PIN_IDS,
  );

  const connections = useMemo(
    () =>
      mergeConnectionMaps(
        connectionOverrides,
        localConnectionRows,
        currentUserId,
      ),
    [connectionOverrides, localConnectionRows, currentUserId],
  );

  const savedPinIdSet = useMemo(() => {
    const set = new Set<string>(initialSavedPinIds);
    for (const id of localSavedPinIds) {
      set.add(id);
    }
    for (const [id, isSaved] of Object.entries(savedPinOverrides)) {
      if (isSaved) set.add(id);
      else set.delete(id);
    }
    return set;
  }, [initialSavedPinIds, localSavedPinIds, savedPinOverrides]);

  const [activeTab, setActiveTab] = useState<HomeTab>(initialTab);
  const [localPins, setLocalPins] = useState<MapPin[]>(pins);
  const [localJoinMe, setLocalJoinMe] = useState<JoinMePost[]>(joinMePosts);
  const [layer, setLayer] = useState<MapLayer>(initialLayer);
  const [active, setActive] = useState<MapPin | null>(null);
  const [activeJoinMe, setActiveJoinMe] = useState<JoinMePost | null>(null);
  const [activeFilter, setActiveFilter] = useState<PinFilter | null>(null);
  const [gemTipFilter, setGemTipFilter] = useState<string>("all");

  // Join Me / Share Cost tab filters
  const [joinMeTypeFilter, setJoinMeTypeFilter] = useState<
    "all" | JoinMePostType
  >("all");
  const [joinMeFilter, setJoinMeFilter] = useState<
    "all" | "open" | "live" | "upcoming"
  >("all");
  const [shareCategoryFilter, setShareCategoryFilter] = useState<string>("all");
  const [meetupVibeFilter, setMeetupVibeFilter] = useState<string>("all");

  // Composer & Join/Meetup modal state
  const [showJoinMeComposer, setShowJoinMeComposer] = useState(false);
  const [composerMode, setComposerMode] = useState<JoinMePostType>("share_cost");
  const [joinModal, setJoinModal] = useState<{
    open: boolean;
    post: JoinMePost | null;
    initialTab: "join" | "meetup";
  }>({ open: false, post: null, initialTab: "join" });
  const [toast, setToast] = useState<{
    message: string;
    postId?: string;
    href?: string;
    linkLabel?: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  function showToast(
    next: {
      message: string;
      postId?: string;
      href?: string;
      linkLabel?: string;
    } | null,
    autoDismissMs = 4500,
  ) {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(next);
    if (next && autoDismissMs > 0) {
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, autoDismissMs);
    }
  }

  const fitNonceRef = useRef(0);
  const contentAnchorRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Record<HomeTab, HTMLButtonElement | null>>({
    explore: null,
    "join-me": null,
    "hidden-gems": null,
    map: null,
  });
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
      const hay = `${p.title} ${p.city} ${p.country} ${p.meeting_point} ${p.destination} ${p.details} ${p.schedule_note} ${p.owner_display_name}`.toLowerCase();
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

  const shareCostPosts = useMemo(
    () => filterJoinMeByType(filteredJoinMe, "share_cost"),
    [filteredJoinMe],
  );

  const meetupPosts = useMemo(
    () => filterJoinMeByType(filteredJoinMe, "meetup"),
    [filteredJoinMe],
  );

  const tabJoinMePosts = useMemo(() => {
    return filteredJoinMe.filter((p) => {
      if (joinMeTypeFilter !== "all" && p.post_type !== joinMeTypeFilter) {
        return false;
      }
      if (
        joinMeTypeFilter === "share_cost" &&
        shareCategoryFilter !== "all" &&
        p.category !== shareCategoryFilter
      ) {
        return false;
      }
      if (
        joinMeTypeFilter === "meetup" &&
        meetupVibeFilter !== "all" &&
        p.vibe !== meetupVibeFilter
      ) {
        return false;
      }
      if (joinMeFilter === "open" && p.status !== "open") return false;
      if (
        joinMeFilter === "live" &&
        !(p.is_live_now && p.status === "open")
      ) {
        return false;
      }
      if (joinMeFilter === "upcoming" && !isUpcomingPost(p)) return false;
      return true;
    });
  }, [
    filteredJoinMe,
    joinMeTypeFilter,
    shareCategoryFilter,
    meetupVibeFilter,
    joinMeFilter,
  ]);

  const visibleMapPins = useMemo(() => {
    if (
      layer === "join-me" ||
      layer === "share-cost" ||
      layer === "meetup"
    ) {
      return [];
    }
    if (layer === "pins") return standardPins;
    if (layer === "hidden-gems") return hiddenGemPins;
    return filteredPins;
  }, [layer, standardPins, hiddenGemPins, filteredPins]);

  const visibleMapJoinMe = useMemo(() => {
    if (layer === "pins" || layer === "hidden-gems") return [];
    if (layer === "share-cost") return shareCostPosts;
    if (layer === "meetup") return meetupPosts;
    return filteredJoinMe;
  }, [layer, shareCostPosts, meetupPosts, filteredJoinMe]);

  const canEditActive =
    !loading && Boolean(user && active && active.owner_id === user.id);

  const resolvedPinCountByUser = useMemo(() => {
    const counts: Record<string, number> = { ...pinCountByUser };
    for (const p of localPins) {
      if (!p.owner_id) continue;
      if (counts[p.owner_id] === undefined) {
        counts[p.owner_id] = localPins.filter(
          (item) => item.owner_id === p.owner_id,
        ).length;
      }
    }
    return counts;
  }, [pinCountByUser, localPins]);

  const resolvedCountryCountByUser = useMemo(() => {
    const counts: Record<string, number> = { ...countryCountByUser };
    const setsByUser = new Map<string, Set<string>>();
    for (const p of localPins) {
      if (!p.owner_id || counts[p.owner_id] !== undefined) continue;
      let set = setsByUser.get(p.owner_id);
      if (!set) {
        set = new Set<string>();
        setsByUser.set(p.owner_id, set);
      }
      const cleanCountry = (p.country ?? "").trim().toLowerCase();
      if (cleanCountry) set.add(cleanCountry);
    }
    for (const [uid, set] of setsByUser.entries()) {
      counts[uid] = set.size;
    }
    return counts;
  }, [countryCountByUser, localPins]);

  async function handleRequestPinner(ownerId: string, ownerName: string) {
    if (!isSignedIn || !currentUserId) {
      router.push("/login?next=%2F");
      return;
    }
    if (!ownerId || ownerId === currentUserId || busyPeerIds[ownerId]) {
      return;
    }

    setBusyPeerIds((prev) => ({ ...prev, [ownerId]: true }));
    try {
      const supabase = createClient();
      const res = await sendPinnerRequest(supabase, currentUserId, ownerId);
      if (res.ok) {
        setConnectionOverrides((prev) => ({
          ...prev,
          [ownerId]: {
            status: "outgoing_pending",
            connectionId: res.connection?.id,
            note: res.connection?.note,
            createdAt: res.connection?.created_at,
          },
        }));
        showToast({
          message: t("Pinners.requestSentToast", { name: ownerName }),
          href: "/pinners?tab=discover",
          linkLabel: t("Pinners.title"),
        });
      } else {
        showToast({
          message: res.error || t("Pinners.requestError"),
        });
      }
    } catch {
      showToast({
        message: t("Pinners.requestError"),
      });
    } finally {
      setBusyPeerIds((prev) => {
        const next = { ...prev };
        delete next[ownerId];
        return next;
      });
    }
  }

  async function handleAcceptPinner(ownerId: string, ownerName: string) {
    if (!isSignedIn || !currentUserId) {
      router.push("/login?next=%2F");
      return;
    }
    if (!ownerId || ownerId === currentUserId || busyPeerIds[ownerId]) {
      return;
    }

    const existing = connections[ownerId];
    setBusyPeerIds((prev) => ({ ...prev, [ownerId]: true }));
    try {
      const supabase = createClient();
      const res = await respondToPinnerRequest(supabase, {
        connectionId: existing?.connectionId,
        currentUserId,
        requesterId: ownerId,
        decision: "accepted",
      });
      if (res.ok) {
        setConnectionOverrides((prev) => ({
          ...prev,
          [ownerId]: {
            ...prev[ownerId],
            status: "connected",
            connectionId: existing?.connectionId ?? prev[ownerId]?.connectionId,
          },
        }));
        showToast({
          message: t("Pinners.addedConfirmation", { name: ownerName }),
          href: "/pinners",
          linkLabel: t("Pinners.tabMyPinners"),
        });
      } else {
        showToast({
          message: res.error || t("Pinners.requestError"),
        });
      }
    } catch {
      showToast({
        message: t("Pinners.requestError"),
      });
    } finally {
      setBusyPeerIds((prev) => {
        const next = { ...prev };
        delete next[ownerId];
        return next;
      });
    }
  }

  async function handleToggleSavePin(pin: MapPin) {
    if (!isSignedIn || !currentUserId) {
      router.push("/login?next=/");
      return;
    }
    if (!pin.id || busySavePinIds[pin.id]) {
      return;
    }

    const previouslySaved = savedPinIdSet.has(pin.id);
    const optimisticNext = !previouslySaved;

    setBusySavePinIds((prev) => ({ ...prev, [pin.id]: true }));
    setSavedPinOverrides((prev) => ({ ...prev, [pin.id]: optimisticNext }));

    try {
      const supabase = createClient();
      const res = await toggleSavedPinRecord(supabase, currentUserId, pin.id);
      if (res.error) {
        setSavedPinOverrides((prev) => ({
          ...prev,
          [pin.id]: previouslySaved,
        }));
        showToast({
          message: res.error,
        });
      } else {
        setSavedPinOverrides((prev) => ({
          ...prev,
          [pin.id]: res.saved,
        }));
        showToast(
          res.saved
            ? {
                message: t("Inbox.savedToInboxToast"),
                href: "/inbox?tab=saved-notes",
                linkLabel: t("Inbox.tabSavedNotes"),
              }
            : {
                message: t("Inbox.removedFromSavedToast"),
              },
        );
      }
    } catch {
      setSavedPinOverrides((prev) => ({
        ...prev,
        [pin.id]: previouslySaved,
      }));
      showToast({
        message: t("Errors.couldNotSavePin"),
      });
    } finally {
      setBusySavePinIds((prev) => {
        const next = { ...prev };
        delete next[pin.id];
        return next;
      });
    }
  }

  async function handleSave(patch: PinEditPatch) {
    if (!active) return;
    await updatePin(active.id, patch, { setPins: setLocalPins, setActive });
  }

  async function handleDelete(id: string) {
    await deletePin(id, { setPins: setLocalPins, setActive });
  }

  function handleJoinMeUpdated(updated: JoinMePost) {
    setLocalJoinMe((prev) =>
      prev.map((p) => (p.id === updated.id ? updated : p)),
    );
    setActiveJoinMe((prev) => (prev && prev.id === updated.id ? updated : prev));
  }

  function handleJoinMeDeleted(id: string) {
    setLocalJoinMe((prev) => prev.filter((p) => p.id !== id));
    setActiveJoinMe((prev) => (prev?.id === id ? null : prev));
  }

  function handleJoinMeCreated(created: JoinMePost) {
    setLocalJoinMe((prev) => [created, ...prev]);
    setShowJoinMeComposer(false);
    showToast({
      message: t("JoinMe.pinnedSuccessToast", { title: created.title }),
      postId: created.id,
    });
    router.refresh();
  }

  function handleJoined(_reply: unknown, updatedPost: JoinMePost) {
    handleJoinMeUpdated(updatedPost);
    setJoinModal({ open: false, post: null, initialTab: "join" });
    showToast({
      message: t("JoinMe.joinRequestSent", {
        host: updatedPost.owner_display_name,
      }),
      postId: updatedPost.id,
    });
    router.refresh();
  }

  function handleMeetupCreated(meetupPost: JoinMePost) {
    setLocalJoinMe((prev) => [meetupPost, ...prev]);
    setJoinModal({ open: false, post: null, initialTab: "meetup" });
    showToast({
      message: t("JoinMe.pinnedSuccessToast", { title: meetupPost.title }),
      postId: meetupPost.id,
    });
    router.refresh();
  }

  function openShareCostComposer(targetTab?: HomeTab) {
    if (!isSignedIn) {
      router.push("/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dshare_cost");
      return;
    }
    if (targetTab) setActiveTab(targetTab);
    setComposerMode("share_cost");
    setShowJoinMeComposer(true);
    setTimeout(() => {
      contentAnchorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  }

  function openSocialMeetupModal() {
    if (!isSignedIn) {
      router.push("/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dmeetup");
      return;
    }
    setShowJoinMeComposer(false);
    setJoinModal({ open: true, post: null, initialTab: "meetup" });
  }

  function openJoinTripModal(post: JoinMePost) {
    if (!isSignedIn) {
      router.push(`/login?next=${encodeURIComponent(`/join-me/${post.id}`)}`);
      return;
    }
    setJoinModal({ open: true, post, initialTab: "join" });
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
    if (nextLayer === "share-cost" && shareCostPosts.length > 0) {
      fitToPoints(shareCostPosts);
    } else if (nextLayer === "meetup" && meetupPosts.length > 0) {
      fitToPoints(meetupPosts);
    } else if (nextLayer === "join-me" && filteredJoinMe.length > 0) {
      fitToPoints(filteredJoinMe);
    } else if (nextLayer === "hidden-gems" && hiddenGemPins.length > 0) {
      fitToPoints(hiddenGemPins);
    } else if (
      nextLayer === "pins" &&
      activeFilter &&
      standardPins.length > 0
    ) {
      fitToPoints(standardPins);
    }
  }

  function applyFilter(f: PinFilter | null) {
    setActiveFilter(f);
    if (f) {
      const nextPins =
        layer === "join-me" || layer === "share-cost" || layer === "meetup"
          ? []
          : filterPins(searchedPins, f);
      const nextJoinMe =
        layer === "pins" || layer === "hidden-gems"
          ? []
          : layer === "share-cost"
            ? filterJoinMeByType(
                filterJoinMePosts(searchedJoinMe, f),
                "share_cost",
              )
            : layer === "meetup"
              ? filterJoinMeByType(
                  filterJoinMePosts(searchedJoinMe, f),
                  "meetup",
                )
              : filterJoinMePosts(searchedJoinMe, f);
      fitToPoints([...nextPins, ...nextJoinMe]);
      contentAnchorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } else {
      setFitBoundsState(null);
    }
  }

  function openMapTab(targetLayer?: MapLayer) {
    setActiveTab("map");
    if (targetLayer) handleLayerChange(targetLayer);
    setTimeout(() => {
      contentAnchorRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 50);
  }

  const tabs: Array<{ id: HomeTab; label: string; count?: number }> = [
    { id: "explore", label: t("HomeTabs.tabExplore") },
    {
      id: "join-me",
      label: t("HomeTabs.tabJoinMe"),
      count: searchedJoinMe.length,
    },
    {
      id: "hidden-gems",
      label: t("HomeTabs.tabHiddenGems"),
      count: isSignedIn ? hiddenGemPins.length : undefined,
    },
    { id: "map", label: t("HomeTabs.tabMap") },
  ];

  function selectTab(nextTab: HomeTab, focusTab = false) {
    setActiveTab(nextTab);
    const el = tabButtonRefs.current[nextTab];
    if (el) {
      if (focusTab) el.focus();
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }

  function handleTabKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    const idx = tabs.findIndex((item) => item.id === activeTab);
    if (idx === -1) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft")
      nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      selectTab(tabs[nextIdx].id, true);
    }
  }

  return (
    <>
      {/* Outer Airmail Sheet Container */}
      <div className="overflow-hidden rounded-[8px] border border-outline bg-surface-card shadow-md">
        {/* Top Airmail Striped Border */}
        <div className="airmail-stripes h-2.5 w-full" aria-hidden="true" />

        {/* Hero Postcard Banner */}
        <section className="p-gutter-md md:p-gutter-lg">
          <div className="rounded-[2px] border-2 border-on-surface-variant bg-surface-container-low p-1">
            <div className="flex flex-col items-center gap-gutter-md border border-on-surface-variant px-gutter-md py-gutter-lg text-center md:py-gutter-xl">
              <div className="flex max-w-xl flex-col gap-gutter-xs">
                <h1 className="font-headline text-display-lg-mobile text-balance text-on-surface md:text-headline-lg">
                  {t("HomeTabs.heroTitle")}
                  <br />
                  <span className="text-secondary">
                    {t("HomeTabs.heroLineLead")}
                  </span>{" "}
                  <span className="text-primary">
                    {t("HomeTabs.heroLineAccent")}
                  </span>
                </h1>
                <p className="font-body text-body-md text-pretty text-on-surface-variant">
                  {t("HomeTabs.heroSubtitle")}
                </p>
              </div>

              {/* Hero CTA Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-gutter-md">
                <Link
                  href={isSignedIn ? "/add" : "/login?next=%2Fadd"}
                  className="inline-flex items-center justify-center gap-gutter-xs rounded-[10px] bg-primary px-gutter-lg py-gutter-sm text-on-primary shadow-[0_3px_0_#680200] transition-transform duration-[120ms] ease-out hover:opacity-95 active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <AddIcon className="h-[15px] w-[15px]" />
                  <span className="font-title text-title-sm">
                    {t("HomeTabs.createJournal")}
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={() => openMapTab("all")}
                  className="inline-flex items-center justify-center gap-gutter-xs rounded-[10px] border border-outline bg-surface-container-low px-gutter-lg py-gutter-sm text-on-surface transition-colors duration-[120ms] ease-out hover:bg-surface-container active:translate-y-[1px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary focus-visible:ring-offset-2"
                >
                  <span className="font-title text-title-sm">
                    {t("HomeTabs.exploreMap")}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Active Search Query Notice */}
          {initialQuery && (
            <div className="mt-gutter-md flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-dashed border-outline bg-surface-container-low px-3.5 py-2 text-xs">
              <span className="font-label text-label-md text-on-surface">
                {t("HomeTabs.emptySearch", { query: initialQuery }).replace(
                  "No entries match",
                  "Filtering by",
                )}
              </span>
              <Link
                href="/"
                className="font-label text-label-md font-bold text-primary hover:underline"
              >
                {t("HomeTabs.clearSearch")} ✕
              </Link>
            </div>
          )}
        </section>

        {/* Manila Folder Tabs Row */}
        <div
          ref={contentAnchorRef}
          id="community-map"
          className="scroll-mt-20"
        >
          <div
            role="tablist"
            aria-label="Feed categories"
            onKeyDown={handleTabKeyDown}
            className="flex items-end gap-gutter-xs overflow-x-auto border-b border-outline px-gutter-md pt-gutter-xs md:px-gutter-lg"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabButtonRefs.current[tab.id] = el;
                  }}
                  id={`home-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  className={`relative inline-flex shrink-0 items-center gap-1.5 rounded-t-[8px] border border-b-0 border-outline px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary md:px-gutter-lg ${
                    selected
                      ? "-mb-px bg-surface-card pb-[9px] after:absolute after:inset-x-0 after:top-0 after:h-[2px] after:rounded-t-[8px] after:bg-primary"
                      : "bg-surface-container hover:bg-surface-container-high"
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && tab.count > 0 && (
                    <span className="rounded-full bg-surface-container-low px-1.5 py-0.5 font-label text-label-sm tabular-nums text-on-surface-variant">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab Panel Container */}
          <div
            role="tabpanel"
            aria-labelledby={`home-tab-${activeTab}`}
            className="bg-surface-card p-gutter-md md:p-gutter-lg"
          >
            {/* TAB 1: EXPLORE FEED */}
            {activeTab === "explore" && (
              <div className="flex flex-col gap-gutter-xl">
                {searchedPins.length === 0 ? (
                  <div className="deckle-note rounded-[8px] p-10 text-center">
                    <p className="font-body text-body-md text-on-surface-variant">
                      {initialQuery
                        ? t("HomeTabs.emptySearch", { query: initialQuery })
                        : t("HomeTabs.emptyFeed")}
                    </p>
                    <Link
                      href="/add"
                      className="mt-4 inline-flex items-center gap-gutter-xs rounded-[10px] bg-primary px-gutter-lg py-gutter-sm font-title text-title-sm text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95"
                    >
                      <AddIcon className="h-[15px] w-[15px]" />
                      <span>{t("HomeTabs.createJournal")}</span>
                    </Link>
                  </div>
                ) : (
                  <section
                    aria-label="Friend and community feed"
                    className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2"
                  >
                    {searchedPins.map((p, i) => (
                      <JournalFeedCard
                        key={p.id}
                        pin={p}
                        index={i}
                        locale={locale}
                        ownerPinCount={resolvedPinCountByUser[p.owner_id] ?? 1}
                        ownerCountryCount={
                          resolvedCountryCountByUser[p.owner_id] ??
                          (p.country?.trim() ? 1 : 0)
                        }
                        connectionStatus={
                          connections[p.owner_id]?.status ?? "none"
                        }
                        isOwnPost={Boolean(
                          currentUserId && p.owner_id === currentUserId,
                        )}
                        isRequestBusy={Boolean(busyPeerIds[p.owner_id])}
                        isSaved={savedPinIdSet.has(p.id)}
                        isSaveBusy={Boolean(busySavePinIds[p.id])}
                        onRequestPinner={handleRequestPinner}
                        onAcceptPinner={handleAcceptPinner}
                        onToggleSave={handleToggleSavePin}
                        onClick={() => setActive(p)}
                      />
                    ))}
                  </section>
                )}

                {/* Quick Share Cost & Join Me Preview Strip at bottom of Explore Feed */}
                {searchedJoinMe.length > 0 && (
                  <section className="border-t border-dashed border-outline pt-gutter-lg">
                    <div className="mb-gutter-md flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <JoinMeIcon className="h-4 w-4 text-verde" />
                        <h2 className="font-headline text-title-lg text-on-surface">
                          {t("JoinMe.boardTitle")}
                        </h2>
                        <span className="rounded bg-primary/10 px-2 py-0.5 font-label text-label-sm uppercase text-primary">
                          {t("HomeTabs.shareCostBracket")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectTab("join-me")}
                        className="font-title text-title-sm text-verde hover:underline"
                      >
                        {t("JoinMe.openBoard")}
                      </button>
                    </div>
                    <div className="grid gap-gutter-md sm:grid-cols-2 lg:grid-cols-3">
                      {searchedJoinMe.slice(0, 3).map((post) => (
                        <JoinMeCard
                          key={post.id}
                          post={post}
                          locale={locale}
                          currentUserId={user?.id}
                          onJoinClick={openJoinTripModal}
                        />
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

              {/* TAB 2: JOIN ME & SHARE COST MODULE */}
              {activeTab === "join-me" && (
                <div className="space-y-5">
                  <div className="overflow-hidden rounded-xl border border-border bg-surface-2/55">
                    <div className="airmail-stripe" aria-hidden />
                    <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                      <div>
                        <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.14em] text-magenta">
                          {joinMeTypeFilter === "meetup"
                            ? t("JoinMe.kickerMeetup")
                            : t("JoinMe.kickerShareCost")}
                        </span>
                        <div className="mt-1 flex items-center gap-2">
                          <JoinMeIcon className="h-4 w-4 text-verde" />
                          <h2 className="font-display text-lg font-bold text-ink">
                            {t("JoinMe.boardTitle")}
                          </h2>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {joinMeTypeFilter === "meetup"
                            ? t("JoinMe.subtextMeetup")
                            : t("JoinMe.subtextShareCost")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            openMapTab(
                              joinMeTypeFilter === "share_cost"
                                ? "share-cost"
                                : joinMeTypeFilter === "meetup"
                                  ? "meetup"
                                  : "join-me",
                            )
                          }
                          className="font-typewriter rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:border-magenta hover:text-magenta"
                        >
                          🗺️ {t("JoinMe.viewOnMap")}
                        </button>

                        {isSignedIn ? (
                          <>
                            <button
                              type="button"
                              onClick={openSocialMeetupModal}
                              className="font-typewriter rounded-lg border border-verde/55 bg-verde/12 px-3 py-1.5 text-xs font-bold text-verde transition hover:bg-verde hover:text-white"
                            >
                              🧭 {t("JoinMe.postMeetupCta")}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                showJoinMeComposer
                                  ? setShowJoinMeComposer(false)
                                  : openShareCostComposer()
                              }
                              className="font-typewriter rounded-lg bg-magenta px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_2px_0_rgba(92,24,12,0.55)] transition hover:opacity-95"
                            >
                              {showJoinMeComposer
                                ? t("JoinMe.cancel")
                                : `💳 ${t("JoinMe.createShareCostHostCta")}`}
                            </button>
                          </>
                        ) : (
                          <Link
                            href="/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dshare_cost"
                            className="font-typewriter rounded-lg bg-magenta px-3.5 py-1.5 text-xs font-bold text-white shadow-xs"
                          >
                            {t("JoinMe.signInToPost")}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  {showJoinMeComposer && isSignedIn && (
                    <JoinMeComposer
                      existingPosts={localJoinMe}
                      initialMode={composerMode}
                      locale={locale}
                      onSaved={handleJoinMeCreated}
                      onCancel={() => setShowJoinMeComposer(false)}
                    />
                  )}

                  {/* Type Switcher + Sub-filters */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Post Type Pills */}
                        <div className="font-typewriter inline-flex rounded-lg border border-border bg-surface-2/80 p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setJoinMeTypeFilter("all");
                              setShareCategoryFilter("all");
                              setMeetupVibeFilter("all");
                            }}
                            className={`rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                              joinMeTypeFilter === "all"
                                ? "bg-ink text-paper"
                                : "text-ink-muted hover:text-ink"
                            }`}
                          >
                            {t("JoinMe.filterAll")} ({filteredJoinMe.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setJoinMeTypeFilter("share_cost");
                              setMeetupVibeFilter("all");
                            }}
                            className={`rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                              joinMeTypeFilter === "share_cost"
                                ? "bg-magenta text-white"
                                : "text-ink-muted hover:text-ink"
                            }`}
                          >
                            💳 {t("JoinMe.filterShareCost")} (
                            {shareCostPosts.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setJoinMeTypeFilter("meetup");
                              setShareCategoryFilter("all");
                            }}
                            className={`rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                              joinMeTypeFilter === "meetup"
                                ? "bg-verde text-white"
                                : "text-ink-muted hover:text-ink"
                            }`}
                          >
                            🧭 {t("JoinMe.filterMeetup")} ({meetupPosts.length})
                          </button>
                        </div>

                        {/* Status Filter Pills */}
                        <div className="font-typewriter inline-flex rounded-lg border border-border bg-surface-2/70 p-0.5 text-xs">
                          {(
                            [
                              ["all", t("JoinMe.filterAll")],
                              ["open", t("JoinMe.filterOpen")],
                              ["live", `● ${t("JoinMe.filterLiveNow")}`],
                              ["upcoming", t("JoinMe.filterUpcoming")],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setJoinMeFilter(key)}
                              className={`rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                                joinMeFilter === key
                                  ? key === "live"
                                    ? "bg-emerald-700 text-white"
                                    : "bg-navy text-white"
                                  : "text-ink-muted hover:text-ink"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <Link
                        href="/join-me"
                        className="font-typewriter text-xs font-bold text-verde hover:underline"
                      >
                        {t("JoinMe.openBoard")}
                      </Link>
                    </div>

                    {/* Category Chips for Share Cost */}
                    {joinMeTypeFilter === "share_cost" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {SHARE_COST_CATEGORIES.map((cat) => {
                          const selected = shareCategoryFilter === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() =>
                                setShareCategoryFilter(
                                  selected ? "all" : cat.id,
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                                selected
                                  ? "border-sun bg-sun/25 text-ink"
                                  : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                              }`}
                            >
                              <span aria-hidden>{cat.icon}</span>
                              <span>
                                {locale === "th" ? cat.labelTh : cat.labelEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Vibe Chips for Social Meetups */}
                    {joinMeTypeFilter === "meetup" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {MEETUP_VIBES.map((v) => {
                          const selected = meetupVibeFilter === v.id;
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() =>
                                setMeetupVibeFilter(selected ? "all" : v.id)
                              }
                              className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                                selected
                                  ? "border-verde bg-verde text-white"
                                  : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                              }`}
                            >
                              <span aria-hidden>{v.icon}</span>
                              <span>
                                {locale === "th" ? v.labelTh : v.labelEn}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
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
                        <JoinMeCard
                          key={post.id}
                          post={post}
                          locale={locale}
                          currentUserId={user?.id}
                          onJoinClick={openJoinTripModal}
                        />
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
                            <span>
                              {locale === "th"
                                ? preset.labelTh
                                : preset.labelEn}
                            </span>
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
                          {t("HiddenGem.filterAllTips")} ({hiddenGemPins.length}
                          )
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
                                {locale === "th"
                                  ? preset.labelTh
                                  : preset.labelEn}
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
                        <div className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2">
                          {filteredHiddenGems.map((p, i) => (
                            <JournalFeedCard
                              key={p.id}
                              pin={p}
                              index={i}
                              locale={locale}
                              ownerPinCount={
                                resolvedPinCountByUser[p.owner_id] ?? 1
                              }
                              ownerCountryCount={
                                resolvedCountryCountByUser[p.owner_id] ??
                                (p.country?.trim() ? 1 : 0)
                              }
                              connectionStatus={
                                connections[p.owner_id]?.status ?? "none"
                              }
                              isOwnPost={Boolean(
                                currentUserId && p.owner_id === currentUserId,
                              )}
                              isRequestBusy={Boolean(busyPeerIds[p.owner_id])}
                              isSaved={savedPinIdSet.has(p.id)}
                              isSaveBusy={Boolean(busySavePinIds[p.id])}
                              onRequestPinner={handleRequestPinner}
                              onAcceptPinner={handleAcceptPinner}
                              onToggleSave={handleToggleSavePin}
                              onClick={() => setActive(p)}
                            />
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 4: COMMUNITY MAP & LIVE SHARE COST DISPATCH */}
              {activeTab === "map" && (
                <div className="space-y-6">
                  {/* Live Traveler Dispatch Action Strip (from Template 1) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-surface-2/65 px-4 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.14em] text-magenta">
                        {t("JoinMe.kickerShareCost")}
                      </span>
                      <p className="text-xs text-ink-muted">
                        {t("JoinMe.subtextShareCost")}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={openSocialMeetupModal}
                        className="font-typewriter inline-flex items-center gap-1.5 rounded-lg border border-verde/55 bg-surface px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-verde transition hover:bg-verde hover:text-white"
                      >
                        <span aria-hidden>🧭</span>
                        <span>{t("JoinMe.postMeetupCta")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          showJoinMeComposer
                            ? setShowJoinMeComposer(false)
                            : openShareCostComposer()
                        }
                        className="font-typewriter inline-flex items-center gap-1.5 rounded-lg bg-magenta px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_2px_0_rgba(92,24,12,0.55)] transition hover:opacity-95"
                      >
                        <span aria-hidden>💳</span>
                        <span>
                          {showJoinMeComposer
                            ? t("JoinMe.cancel")
                            : t("JoinMe.createShareCostHostCta")}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Inline Share Cost Composer when triggered from Community Map */}
                  {showJoinMeComposer && isSignedIn && (
                    <JoinMeComposer
                      existingPosts={localJoinMe}
                      initialMode={composerMode}
                      locale={locale}
                      onSaved={handleJoinMeCreated}
                      onCancel={() => setShowJoinMeComposer(false)}
                    />
                  )}

                  {/* Map Layer Filter Bar: All | Pins | Hidden Gems (members) | Share Cost | Meetups | Join Me */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {activeFilter && (
                        <button
                          type="button"
                          onClick={() => applyFilter(null)}
                          className="luggage-tag cursor-pointer transition hover:opacity-85"
                        >
                          {activeFilter.type === "country" && (
                            <span aria-hidden>
                              {countryFlag(activeFilter.value)}
                            </span>
                          )}
                          <span>{activeFilter.value}</span>
                          <span className="text-magenta">✕</span>
                        </button>
                      )}
                    </div>

                    <div
                      role="group"
                      aria-label="Map filter"
                      className="font-typewriter inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface-2/85 p-1 text-xs"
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
                        <span className="opacity-80">
                          {standardPins.length}
                        </span>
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
                          <span className="opacity-85">
                            {hiddenGemPins.length}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleLayerChange("share-cost")}
                        aria-pressed={layer === "share-cost"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "share-cost"
                            ? "bg-navy text-white"
                            : "text-navy hover:bg-navy/10"
                        }`}
                      >
                        <span aria-hidden>💳</span>
                        <span>{t("Map.filterShareCost")}</span>
                        <span className="opacity-85">
                          {shareCostPosts.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLayerChange("meetup")}
                        aria-pressed={layer === "meetup"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "meetup"
                            ? "bg-verde text-white"
                            : "text-verde hover:bg-verde/10"
                        }`}
                      >
                        <span aria-hidden>🧭</span>
                        <span>{t("Map.filterMeetup")}</span>
                        <span className="opacity-85">{meetupPosts.length}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleLayerChange("join-me")}
                        aria-pressed={layer === "join-me"}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                          layer === "join-me"
                            ? "bg-verde text-white"
                            : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        <JoinMeIcon className="h-3.5 w-3.5" />
                        <span>{t("Map.filterJoinMe")}</span>
                        <span className="opacity-85">
                          {filteredJoinMe.length}
                        </span>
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
                        {isSignedIn &&
                          (layer === "all" || layer === "hidden-gems") && (
                            <span className="inline-flex items-center gap-1.5 text-sun">
                              <GemIcon className="h-3.5 w-3.5" />
                              {t("Map.legendHiddenGems")} ({hiddenGemPins.length}
                              )
                            </span>
                          )}
                        {(layer === "all" ||
                          layer === "share-cost" ||
                          layer === "join-me") && (
                          <span className="inline-flex items-center gap-1.5 text-navy">
                            <span className="inline-block h-3 w-3 rounded-xs bg-navy ring-1 ring-sun" />
                            {t("Map.legendShareCost")} ({shareCostPosts.length})
                          </span>
                        )}
                        {(layer === "all" ||
                          layer === "meetup" ||
                          layer === "join-me") && (
                          <span className="inline-flex items-center gap-1.5 text-verde">
                            <JoinMeIcon className="h-3.5 w-3.5" />
                            {t("Map.legendMeetup")} ({meetupPosts.length})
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

                  {/* Live Share Cost & Meetup Cards Strip under Community Map */}
                  {visibleMapJoinMe.length > 0 && (
                    <section className="space-y-3 border-t border-dashed border-border pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span aria-hidden>
                            {layer === "meetup" ? "🧭" : "💳"}
                          </span>
                          <h3 className="font-display text-base font-bold text-ink">
                            {layer === "share-cost"
                              ? t("Map.filterShareCost")
                              : layer === "meetup"
                                ? t("Map.filterMeetup")
                                : t("JoinMe.boardTitle")}
                          </h3>
                          <span className="font-typewriter rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-bold text-ink-muted">
                            {visibleMapJoinMe.length}
                          </span>
                        </div>

                        <Link
                          href={
                            layer === "share-cost"
                              ? "/join-me?type=share_cost"
                              : layer === "meetup"
                                ? "/join-me?type=meetup"
                                : "/join-me"
                          }
                          className="font-typewriter text-xs font-bold text-magenta hover:underline"
                        >
                          {t("JoinMe.openBoard")}
                        </Link>
                      </div>

                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleMapJoinMe.slice(0, 6).map((post) => (
                          <JoinMeCard
                            key={post.id}
                            post={post}
                            locale={locale}
                            currentUserId={user?.id}
                            onClick={() => setActiveJoinMe(post)}
                            onJoinClick={openJoinTripModal}
                          />
                        ))}
                      </div>
                    </section>
                  )}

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

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 flex-wrap items-center justify-between gap-2 rounded-[8px] border border-verde/55 bg-surface-card px-4 py-2.5 text-verde shadow-lg"
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold sm:text-sm">
            <span aria-hidden="true">✓</span>
            <span>{toast.message}</span>
            {toast.postId && (
              <Link
                href={`/join-me/${toast.postId}`}
                className="font-typewriter underline hover:opacity-80"
              >
                {t("JoinMe.openGroupChat")} →
              </Link>
            )}
            {!toast.postId && toast.href && toast.linkLabel && (
              <Link
                href={toast.href}
                className="font-typewriter underline hover:opacity-80"
              >
                {toast.linkLabel} →
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => showToast(null)}
            aria-label={t("JoinMe.cancel")}
            className="font-typewriter rounded px-2 py-0.5 text-xs font-bold hover:bg-verde/15"
          >
            ✕
          </button>
        </div>
      )}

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

      {joinModal.open && (
        <JoinShareMeetupModal
          post={joinModal.post}
          initialTab={joinModal.initialTab}
          locale={locale}
          onClose={() =>
            setJoinModal({ open: false, post: null, initialTab: "join" })
          }
          onJoined={handleJoined}
          onMeetupCreated={handleMeetupCreated}
        />
      )}
    </>
  );
}
