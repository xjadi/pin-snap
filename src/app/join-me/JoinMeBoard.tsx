"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/AuthProvider";
import { JoinMeCard } from "@/components/JoinMeCard";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { JoinMeComposer } from "@/app/join-me/JoinMeComposer";
import { JoinShareMeetupModal } from "@/components/JoinShareMeetupModal";
import {
  isUpcomingPost,
  MEETUP_VIBES,
  SHARE_COST_CATEGORIES,
  type JoinMePost,
  type JoinMePostType,
} from "@/lib/joinMe";

type TypeFilter = "all" | JoinMePostType;
type StatusFilter = "all" | "open" | "live" | "upcoming" | "mine";

export default function JoinMeBoard({
  initialPosts,
  locale = "en",
  initialCompose = false,
  initialMode = "share_cost",
  initialType = "all",
}: {
  initialPosts: JoinMePost[];
  locale?: string;
  initialCompose?: boolean;
  initialMode?: JoinMePostType;
  initialType?: TypeFilter;
}) {
  const t = useTranslations("JoinMe");
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  const [posts, setPosts] = useState<JoinMePost[]>(initialPosts);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>(initialType);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [vibeFilter, setVibeFilter] = useState<string>("all");
  const [search, setSearch] = useState("");

  const [showComposer, setShowComposer] = useState(initialCompose);
  const [composerMode, setComposerMode] = useState<JoinMePostType>(initialMode);
  const [joinModal, setJoinModal] = useState<{
    open: boolean;
    post: JoinMePost | null;
    initialTab: "join" | "meetup";
  }>({ open: false, post: null, initialTab: "join" });

  const [toast, setToast] = useState<{
    message: string;
    postId?: string;
  } | null>(null);

  const shareCostCount = useMemo(
    () => posts.filter((p) => p.post_type === "share_cost").length,
    [posts],
  );
  const meetupCount = useMemo(
    () => posts.filter((p) => p.post_type === "meetup").length,
    [posts],
  );
  const liveCount = useMemo(
    () => posts.filter((p) => p.is_live_now && p.status === "open").length,
    [posts],
  );

  const visiblePosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posts.filter((p) => {
      if (typeFilter !== "all" && p.post_type !== typeFilter) return false;
      if (
        typeFilter === "share_cost" &&
        categoryFilter !== "all" &&
        p.category !== categoryFilter
      ) {
        return false;
      }
      if (
        typeFilter === "meetup" &&
        vibeFilter !== "all" &&
        p.vibe !== vibeFilter
      ) {
        return false;
      }
      if (statusFilter === "open" && p.status !== "open") return false;
      if (statusFilter === "live" && !(p.is_live_now && p.status === "open")) {
        return false;
      }
      if (statusFilter === "upcoming" && !isUpcomingPost(p)) return false;
      if (statusFilter === "mine" && (!user || p.owner_id !== user.id)) {
        return false;
      }
      if (q) {
        const hay = `${p.title} ${p.city} ${p.country} ${p.meeting_point} ${p.destination} ${p.details} ${p.owner_display_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, typeFilter, categoryFilter, vibeFilter, statusFilter, search, user]);

  function openShareCostComposer() {
    if (!user) {
      router.push("/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dshare_cost");
      return;
    }
    setComposerMode("share_cost");
    setShowComposer(true);
  }

  function openSocialMeetupModal() {
    if (!user) {
      router.push("/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dmeetup");
      return;
    }
    setShowComposer(false);
    setJoinModal({ open: true, post: null, initialTab: "meetup" });
  }

  function openJoinTripModal(post: JoinMePost) {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/join-me/${post.id}`)}`);
      return;
    }
    setJoinModal({ open: true, post, initialTab: "join" });
  }

  function handleCreated(newPost: JoinMePost) {
    setPosts((prev) => [newPost, ...prev]);
    setShowComposer(false);
    setToast({
      message: t("pinnedSuccessToast", { title: newPost.title }),
      postId: newPost.id,
    });
    router.refresh();
  }

  function handleJoined(_reply: unknown, updatedPost: JoinMePost) {
    setPosts((prev) =>
      prev.map((p) => (p.id === updatedPost.id ? updatedPost : p)),
    );
    setJoinModal({ open: false, post: null, initialTab: "join" });
    setToast({
      message: t("joinRequestSent", { host: updatedPost.owner_display_name }),
      postId: updatedPost.id,
    });
    router.refresh();
  }

  function handleMeetupCreated(meetupPost: JoinMePost) {
    setPosts((prev) => [meetupPost, ...prev]);
    setJoinModal({ open: false, post: null, initialTab: "meetup" });
    setToast({
      message: t("pinnedSuccessToast", { title: meetupPost.title }),
      postId: meetupPost.id,
    });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      {/* Pin / Join Confirmation Banner (matching Stitch template #pin-confirmation) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-verde/45 bg-verde/12 px-4 py-3 text-verde"
        >
          <div className="flex items-center gap-2 text-xs font-bold sm:text-sm">
            <span aria-hidden>✓</span>
            <span>{toast.message}</span>
            {toast.postId && (
              <Link
                href={`/join-me/${toast.postId}`}
                className="font-typewriter ml-1 underline hover:opacity-80"
              >
                {t("openGroupChat")} →
              </Link>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={t("cancel")}
            className="font-typewriter rounded px-2 py-0.5 text-xs font-bold hover:bg-verde/15"
          >
            ✕
          </button>
        </div>
      )}

      {/* Vintage Field-Journal Dispatch Board Header (Template 1 aesthetic) */}
      <div className="archival-sheet relative overflow-hidden">
        <div className="airmail-stripe" />

        {/* Dispatch Kicker Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border bg-surface-2/55 px-5 py-2.5 sm:px-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-typewriter text-[11px] font-bold uppercase tracking-[0.14em] text-magenta">
              {typeFilter === "meetup" ? t("kickerMeetup") : t("kickerShareCost")}
            </span>
            <span className="rubber-stamp -rotate-1 text-[10px] text-verde">
              <JoinMeIcon className="h-3 w-3" />
              {t("boardStamp")}
            </span>
          </div>

          <div className="font-typewriter flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase text-ink-muted">
            {liveCount > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded border border-emerald-600/35 bg-emerald-600/12 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600 dark:bg-emerald-400" />
                {liveCount} {t("liveDispatchTag")}
              </span>
            )}
            <span className="rounded border border-dashed border-border bg-surface px-2 py-0.5">
              💳 {shareCostCount} {t("modeShareCost")}
            </span>
            <span className="rounded border border-dashed border-border bg-surface px-2 py-0.5">
              🧭 {meetupCount} {t("modeMeetup")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 p-5 sm:p-7">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {t("boardTitle")}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {typeFilter === "meetup"
                ? t("subtextMeetup")
                : t("subtextShareCost")}
            </p>
          </div>

          {/* Host Creation CTAs + Community Map Link */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/?tab=map&layer=join-me#community-map"
              className="font-typewriter inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-ink transition hover:border-magenta hover:text-magenta"
            >
              🗺️ {t("viewOnMap")}
            </Link>

            {authLoading ? null : user ? (
              <>
                <button
                  type="button"
                  onClick={openSocialMeetupModal}
                  className="font-typewriter inline-flex items-center gap-1.5 rounded-lg border border-verde/60 bg-verde/12 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-verde transition hover:bg-verde hover:text-white"
                >
                  <span>🧭</span>
                  <span>{t("postMeetupCta")}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    showComposer && composerMode === "share_cost"
                      ? setShowComposer(false)
                      : openShareCostComposer()
                  }
                  className="font-typewriter inline-flex items-center gap-1.5 rounded-lg bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(92,24,12,0.55)] transition hover:opacity-95 active:translate-y-0.5"
                >
                  <span>💳</span>
                  <span>
                    {showComposer && composerMode === "share_cost"
                      ? t("cancel")
                      : t("createShareCostHostCta")}
                  </span>
                </button>
              </>
            ) : (
              <Link
                href="/login?next=%2Fjoin-me%3Fcompose%3D1%26mode%3Dshare_cost"
                className="font-typewriter inline-flex items-center gap-1.5 rounded-lg bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(92,24,12,0.55)] transition hover:opacity-95"
              >
                {t("signInToPost")}
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Inline Share Cost / Meetup Composer (Template 2: pinsnap_create_trip_share_meetup_1) */}
      {showComposer && user && (
        <JoinMeComposer
          existingPosts={posts}
          initialMode={composerMode}
          locale={locale}
          onSaved={handleCreated}
          onCancel={() => setShowComposer(false)}
        />
      )}

      {/* Mode Switcher Tabs (Vintage Folder Tabs) + Status Filter + Search */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Primary Post Type Switcher */}
          <div
            role="tablist"
            aria-label="Dispatch mode filter"
            className="font-typewriter inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-2/85 p-1 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === "all"}
              onClick={() => {
                setTypeFilter("all");
                setCategoryFilter("all");
                setVibeFilter("all");
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-bold uppercase tracking-wider transition ${
                typeFilter === "all"
                  ? "bg-ink text-paper shadow-xs"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              <span>{t("filterAll")}</span>
              <span className="opacity-75">{posts.length}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === "share_cost"}
              onClick={() => {
                setTypeFilter("share_cost");
                setVibeFilter("all");
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-bold uppercase tracking-wider transition ${
                typeFilter === "share_cost"
                  ? "bg-magenta text-white shadow-xs"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              <span aria-hidden>💳</span>
              <span>{t("filterShareCost")}</span>
              <span className="opacity-80">{shareCostCount}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === "meetup"}
              onClick={() => {
                setTypeFilter("meetup");
                setCategoryFilter("all");
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-bold uppercase tracking-wider transition ${
                typeFilter === "meetup"
                  ? "bg-verde text-white shadow-xs"
                  : "text-ink-muted hover:bg-surface hover:text-ink"
              }`}
            >
              <span aria-hidden>🧭</span>
              <span>{t("filterMeetup")}</span>
              <span className="opacity-80">{meetupCount}</span>
            </button>
          </div>

          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-muted">
              🔎
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="font-typewriter w-full rounded-lg border border-border bg-surface py-1.5 pl-8 pr-3 text-xs text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/20"
            />
          </div>
        </div>

        {/* Secondary Status Filter Row */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Board status filters"
            className="font-typewriter inline-flex flex-wrap rounded-lg border border-border bg-surface p-0.5 text-xs"
          >
            {(
              [
                ["all", t("filterAll")],
                ["open", t("filterOpen")],
                ["live", `● ${t("filterLiveNow")}`],
                ["upcoming", t("filterUpcoming")],
                ...(user ? ([["mine", t("filterMine")]] as const) : []),
              ] as Array<[StatusFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                aria-pressed={statusFilter === key}
                className={`rounded-md px-2.5 py-1 font-bold uppercase tracking-wider transition ${
                  statusFilter === key
                    ? key === "live"
                      ? "bg-emerald-700 text-white"
                      : "bg-navy text-white"
                    : "text-ink-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Share Cost Category Stamps (from Template 1) */}
          {typeFilter === "share_cost" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                  categoryFilter === "all"
                    ? "border-sun bg-sun/25 text-ink"
                    : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                {t("filterAll")}
              </button>
              {SHARE_COST_CATEGORIES.map((cat) => {
                const activeCat = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setCategoryFilter(activeCat ? "all" : cat.id)
                    }
                    className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                      activeCat
                        ? "border-sun bg-sun/25 text-ink"
                        : "border-dashed border-border bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    <span aria-hidden>{cat.icon}</span>
                    <span>{locale === "th" ? cat.labelTh : cat.labelEn}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Social Meetup Vibe Stamps */}
          {typeFilter === "meetup" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVibeFilter("all")}
                className={`rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                  vibeFilter === "all"
                    ? "border-verde bg-verde text-white"
                    : "border-dashed border-border bg-surface text-ink-muted hover:text-ink"
                }`}
              >
                {t("filterAll")}
              </button>
              {MEETUP_VIBES.map((v) => {
                const activeVibe = vibeFilter === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVibeFilter(activeVibe ? "all" : v.id)}
                    className={`inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-xs font-semibold transition ${
                      activeVibe
                        ? "border-verde bg-verde text-white"
                        : "border-dashed border-border bg-surface text-ink-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    <span aria-hidden>{v.icon}</span>
                    <span>{locale === "th" ? v.labelTh : v.labelEn}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Topic Board Grid */}
      {posts.length === 0 ? (
        <div className="deckle-note rounded-xl p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-magenta/12 text-magenta">
            <JoinMeIcon className="h-6 w-6" />
          </div>
          <p className="font-typewriter mt-3 text-sm text-ink-muted">
            {t("emptyBoard")}
          </p>
          {user && !showComposer && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={openShareCostComposer}
                className="font-typewriter rounded-lg bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-xs"
              >
                💳 {t("createShareCostHostCta")}
              </button>
              <button
                type="button"
                onClick={openSocialMeetupModal}
                className="font-typewriter rounded-lg border border-verde bg-verde/12 px-4 py-2 text-xs font-bold uppercase tracking-wider text-verde"
              >
                🧭 {t("postMeetupCta")}
              </button>
            </div>
          )}
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="deckle-note rounded-xl p-10 text-center">
          <p className="font-typewriter text-sm text-ink-muted">
            {t("emptyFiltered")}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePosts.map((post) => (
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

      {/* Join Share Cost / Post a Social Meetup Modal (Template 3: pinsnap_post_a_social_meetup) */}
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
    </div>
  );
}
