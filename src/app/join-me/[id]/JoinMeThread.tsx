"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import MapView from "@/components/MapView";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { JoinMeThreadPanel } from "@/components/JoinMeThreadPanel";
import { JoinMeComposer } from "@/app/join-me/JoinMeComposer";
import { JoinShareMeetupModal } from "@/components/JoinShareMeetupModal";
import { countryFlag } from "@/lib/pin";
import {
  calculateCostPerPerson,
  calculateSpotsFilled,
  calculateSpotsRemaining,
  formatBillStyle,
  formatCategory,
  formatCostTag,
  formatCurrencyAmount,
  formatMeetupVibe,
  formatRelativeTimestamp,
  formatScheduleRange,
  formatWelcomeTag,
  isPostFull,
  type JoinMePost,
  type JoinMeReply,
  type JoinMeStatus,
} from "@/lib/joinMe";

function recalculatePostCounts(post: JoinMePost, replies: JoinMeReply[]): JoinMePost {
  const joinerSpotsByUser = new Map<string, number>();
  for (const r of replies) {
    if (r.intent === "join" && r.author_id !== post.owner_id) {
      const spots = Math.max(1, Number(r.spots_requested ?? 1) || 1);
      const prev = joinerSpotsByUser.get(r.author_id) ?? 0;
      if (spots > prev) {
        joinerSpotsByUser.set(r.author_id, spots);
      }
    }
  }
  let joinerSpotsTotal = 0;
  for (const s of joinerSpotsByUser.values()) {
    joinerSpotsTotal += s;
  }
  return {
    ...post,
    reply_count: replies.length,
    joiner_count: joinerSpotsByUser.size,
    joiner_spots: joinerSpotsTotal,
  };
}

export default function JoinMeThread({
  initialPost,
  initialReplies,
  locale = "en",
}: {
  initialPost: JoinMePost;
  initialReplies: JoinMeReply[];
  locale?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  const [post, setPost] = useState<JoinMePost>(initialPost);
  const [replies, setReplies] = useState<JoinMeReply[]>(initialReplies);
  const [editing, setEditing] = useState(false);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [showLedger, setShowLedger] = useState(true);
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const ledgerRef = useRef<HTMLElement | null>(null);

  const isOwner = !authLoading && Boolean(user && user.id === post.owner_id);
  const isOpen = post.status === "open";
  const isFull = isPostFull(post);
  const isShareCost = post.post_type === "share_cost";

  const location = [post.city, post.country].filter(Boolean).join(", ");
  const schedule = formatScheduleRange(post.start_date, post.end_date, locale);
  const spotsFilled = calculateSpotsFilled(post);
  const spotsRemaining = calculateSpotsRemaining(post);
  const perPerson = calculateCostPerPerson(post.total_cost, post.max_spots);

  const categoryInfo = post.category
    ? formatCategory(post.category, locale)
    : null;
  const vibeInfo = post.vibe ? formatMeetupVibe(post.vibe, locale) : null;
  const billInfo = post.bill_style
    ? formatBillStyle(post.bill_style, locale)
    : null;

  const hasJoined = useMemo(
    () =>
      Boolean(
        user &&
          !isOwner &&
          replies.some((r) => r.author_id === user.id && r.intent === "join"),
      ),
    [user, isOwner, replies],
  );

  const spotsProgressPct =
    post.max_spots && post.max_spots > 0
      ? Math.min(100, Math.round((spotsFilled / post.max_spots) * 100))
      : 0;

  function handleRepliesChange(next: JoinMeReply[]) {
    setReplies(next);
    setPost((prev) => recalculatePostCounts(prev, next));
  }

  function handleRevealLedger() {
    setShowLedger(true);
    requestAnimationFrame(() => {
      ledgerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function toggleStatus() {
    if (!isOwner) return;
    setStatusBusy(true);
    const nextStatus: JoinMeStatus = isOpen ? "closed" : "open";
    const { error } = await supabase
      .from("join_me_posts")
      .update({ status: nextStatus })
      .eq("id", post.id);
    setStatusBusy(false);
    if (!error) {
      setPost((prev) => ({ ...prev, status: nextStatus }));
      router.refresh();
    }
  }

  async function handleDelete() {
    if (!isOwner) return;
    setDeleting(true);
    const { error } = await supabase
      .from("join_me_posts")
      .delete()
      .eq("id", post.id);
    setDeleting(false);
    if (!error) {
      router.push("/join-me");
      router.refresh();
    }
  }

  if (editing) {
    return (
      <div className="space-y-4">
        <Link
          href="/join-me"
          className="font-typewriter inline-block text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink hover:underline"
        >
          {t("JoinMe.backToBoard")}
        </Link>
        <JoinMeComposer
          initialPost={post}
          locale={locale}
          onSaved={(updated) => {
            setPost(updated);
            setEditing(false);
            router.refresh();
          }}
          onCancel={() => setEditing(false)}
        />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-5">
        {/* Top Sticky Live Group Chrome (Stitch pinsnap_live_trip_group_chat) */}
        <div className="sticky top-14 z-20 overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
          {/* Header Row */}
          <header className="flex items-center justify-between gap-2 border-b border-border/80 px-3 py-2.5 sm:px-5">
            <Link
              href="/join-me"
              className="inline-flex min-w-0 shrink-0 items-center gap-1 rounded-md px-2 py-1 font-typewriter text-xs font-bold text-ink-muted transition hover:bg-surface-2 hover:text-ink"
            >
              <span aria-hidden="true">←</span>
              <span className="hidden whitespace-nowrap sm:inline">
                {t("JoinMe.backToBoard").replace(/^←\s*/, "")}
              </span>
              <span className="whitespace-nowrap sm:hidden">
                {t("JoinMe.backToInbox")}
              </span>
            </Link>

            <div className="flex min-w-0 flex-1 flex-col items-center text-center">
              <div className="inline-flex max-w-full items-center justify-center gap-1.5">
                <span aria-hidden="true" className="shrink-0 text-base">
                  {categoryInfo?.icon ?? vibeInfo?.icon ?? (isShareCost ? "⛵" : "🧭")}
                </span>
                <h1 className="font-display truncate text-sm font-bold text-ink sm:text-base">
                  {post.title}
                </h1>
              </div>
              <span className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {post.max_spots
                  ? `${t("JoinMe.spotsFilled", { filled: spotsFilled, max: post.max_spots })} • ${t("JoinMe.liveGroupLabel")}`
                  : `${t("JoinMe.joinerCount", { count: post.joiner_count })} • ${
                      isOpen ? t("JoinMe.statusOpen") : t("JoinMe.statusClosed")
                    }`}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLedger((v) => !v)}
                aria-expanded={showLedger}
                aria-label={t("JoinMe.groupInfo")}
                title={t("JoinMe.groupInfo")}
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition ${
                  showLedger
                    ? "border-magenta bg-magenta/10 text-magenta"
                    : "border-border bg-surface-2 text-ink hover:bg-kraft"
                }`}
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="16" x2="12" y2="12" />
                  <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
              </button>

              <Link
                href="/?tab=map&layer=join-me#community-map"
                className="inline-flex items-center gap-1 rounded-full bg-magenta px-2.5 py-1.5 font-typewriter text-[10px] font-bold uppercase tracking-wider text-white shadow-xs transition hover:opacity-95 sm:px-3"
              >
                <span aria-hidden="true">📍</span>
                <span className="hidden whitespace-nowrap sm:inline">
                  {t("JoinMe.liveMap")}
                </span>
              </Link>
            </div>
          </header>

          {/* Pinned Airmail Ticket Strip */}
          <div className="airmail-stripe" aria-hidden="true" />
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3.5 py-2 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-typewriter text-xs font-bold tabular-nums text-ink">
                <span aria-hidden="true" className="text-magenta">
                  📅
                </span>
                <span>
                  {schedule}
                  {post.schedule_note ? ` • ${post.schedule_note}` : ""}
                </span>
              </span>

              {perPerson !== null && (
                <>
                  <span aria-hidden="true" className="hidden text-border sm:inline">
                    |
                  </span>
                  <span className="inline-flex items-center gap-1 font-typewriter text-xs font-bold tabular-nums text-navy">
                    <span aria-hidden="true">💰</span>
                    <span>
                      {t("JoinMe.estSplit", {
                        amount: formatCurrencyAmount(
                          perPerson,
                          post.currency,
                          locale,
                        ),
                      })}
                    </span>
                  </span>
                </>
              )}

              {perPerson === null && billInfo && (
                <>
                  <span aria-hidden="true" className="hidden text-border sm:inline">
                    |
                  </span>
                  <span className="inline-flex items-center gap-1 font-typewriter text-xs font-bold text-navy">
                    <span aria-hidden="true">{billInfo.icon}</span>
                    <span>{billInfo.label}</span>
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRevealLedger}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-2 px-2.5 py-1 font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink transition hover:bg-kraft"
              >
                <span aria-hidden="true" className="text-magenta">
                  🗺️
                </span>
                <span>{t("JoinMe.meetingPin")}</span>
              </button>

              {!isOwner && isOpen && !isFull && !hasJoined && (
                <button
                  type="button"
                  onClick={() => setJoinModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-verde px-3 py-1 font-typewriter text-[10px] font-bold uppercase tracking-wider text-white shadow-xs transition hover:opacity-95"
                >
                  <span aria-hidden="true">🙋</span>
                  <span>
                    {isShareCost
                      ? t("JoinMe.joinThisTrip")
                      : t("JoinMe.joinMeetupCta")}
                  </span>
                </button>
              )}

              {!isOwner && hasJoined && (
                <span className="inline-flex items-center gap-1 rounded-md border border-verde/45 bg-verde/15 px-2.5 py-1 font-typewriter text-[10px] font-bold uppercase tracking-wider text-verde">
                  ✓ {t("JoinMe.alreadyJoinedBadge")}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Trip Header & Share Cost Split Ledger Card */}
        {showLedger && (
          <article
            ref={ledgerRef}
            className="relative overflow-hidden rounded-xl border-2 border-border bg-surface shadow-sm"
          >
            <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1.25fr_0.95fr]">
              {/* Left: Trip Ledger & Host Controls */}
              <div className="space-y-4">
                {/* Stamps & Location Row */}
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rubber-stamp text-[10px] ${
                      !isOpen
                        ? "text-ink-muted"
                        : isShareCost
                          ? "text-magenta"
                          : "text-verde"
                    }`}
                  >
                    <JoinMeIcon className="h-3.5 w-3.5" />
                    {isShareCost
                      ? t("JoinMe.typeShareCost")
                      : t("JoinMe.typeMeetup")}{" "}
                    · {isOpen ? t("JoinMe.statusOpen") : t("JoinMe.statusClosed")}
                  </span>

                  {categoryInfo && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-border bg-surface-2 px-2 py-0.5 font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink">
                      <span aria-hidden="true">{categoryInfo.icon}</span>
                      <span>{categoryInfo.label}</span>
                    </span>
                  )}

                  {vibeInfo && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-verde/50 bg-verde/10 px-2 py-0.5 font-typewriter text-[10px] font-bold uppercase tracking-wider text-verde">
                      <span aria-hidden="true">{vibeInfo.icon}</span>
                      <span>{vibeInfo.label}</span>
                    </span>
                  )}

                  {post.is_live_now && isOpen && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-verde/45 bg-verde/15 px-2.5 py-0.5 font-typewriter text-[10px] font-bold uppercase tracking-wider text-verde">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-verde"
                      />
                      <span>{t("JoinMe.liveNowBadge")}</span>
                    </span>
                  )}

                  {location && (
                    <span className="luggage-tag">
                      {post.country && (
                        <span aria-hidden="true">{countryFlag(post.country)}</span>
                      )}
                      <span>{location}</span>
                    </span>
                  )}
                </div>

                {/* Title */}
                <h2 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                  {post.title}
                </h2>

                {/* Share Cost Split Ledger Box */}
                {(isShareCost || post.total_cost != null || post.max_spots != null) && (
                  <div className="rounded-lg border-2 border-dashed border-border bg-surface-2/75 p-4">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border pb-2">
                      <span className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-ink-muted">
                        🧾 {t("JoinMe.costSummaryHeading")}
                      </span>
                      <span className="font-typewriter rounded-xs border border-border bg-surface px-2 py-0.5 text-[10px] font-bold uppercase text-ink-muted">
                        {post.instant_join
                          ? `⚡ ${t("JoinMe.instantJoinBadge")}`
                          : `🛡️ ${t("JoinMe.approvalRequiredBadge")}`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {/* Per Person */}
                      <div className="rounded-md border border-border bg-surface p-3">
                        <p className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {t("JoinMe.estimatedShareLabel")}
                        </p>
                        <p className="font-display mt-1 text-xl font-bold tabular-nums text-magenta">
                          {perPerson !== null
                            ? formatCurrencyAmount(perPerson, post.currency, locale)
                            : billInfo
                              ? `${billInfo.icon} ${billInfo.label}`
                              : "—"}
                        </p>
                        {perPerson !== null && (
                          <p className="font-typewriter text-[10px] text-ink-muted">
                            {t("JoinMe.perPerson", {
                              amount: formatCurrencyAmount(
                                perPerson,
                                post.currency,
                                locale,
                              ),
                            })}
                          </p>
                        )}
                      </div>

                      {/* Total Cost */}
                      <div className="rounded-md border border-border bg-surface p-3">
                        <p className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {t("JoinMe.fieldTotalCost")}
                        </p>
                        <p className="font-display mt-1 text-xl font-bold tabular-nums text-ink">
                          {post.total_cost != null && post.total_cost > 0
                            ? formatCurrencyAmount(
                                post.total_cost,
                                post.currency,
                                locale,
                              )
                            : "—"}
                        </p>
                        {post.total_cost != null && post.total_cost > 0 && (
                          <p className="font-typewriter text-[10px] text-ink-muted">
                            {t("JoinMe.totalEstCost", {
                              amount: formatCurrencyAmount(
                                post.total_cost,
                                post.currency,
                                locale,
                              ),
                            })}
                          </p>
                        )}
                      </div>

                      {/* Spots Filled / Remaining */}
                      <div className="rounded-md border border-border bg-surface p-3">
                        <p className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {t("JoinMe.participantsHeading")}
                        </p>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <p className="font-display text-xl font-bold tabular-nums text-verde">
                            {post.max_spots
                              ? `${spotsFilled}/${post.max_spots}`
                              : `${spotsFilled}`}
                          </p>
                          <span
                            className={`font-typewriter text-[10px] font-bold uppercase ${
                              isFull ? "text-danger" : "text-verde"
                            }`}
                          >
                            {isFull
                              ? t("JoinMe.fullBadge")
                              : spotsRemaining !== null
                                ? t("JoinMe.spotsLeft", { count: spotsRemaining })
                                : t("JoinMe.statusOpen")}
                          </span>
                        </div>
                        {post.max_spots && post.max_spots > 0 && (
                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isFull ? "bg-danger" : "bg-verde"
                              }`}
                              style={{ width: `${spotsProgressPct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Cost Tags & Welcome / Safety Tags */}
                    {(post.cost_tags.length > 0 || post.welcome_tags.length > 0) && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 pt-2">
                        {post.cost_tags.map((tagId) => {
                          const tag = formatCostTag(tagId, locale);
                          return (
                            <span
                              key={`cost-${tagId}`}
                              className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-0.5 font-typewriter text-[10px] font-bold text-ink"
                            >
                              <span aria-hidden="true">{tag.icon}</span>
                              <span>{tag.label}</span>
                            </span>
                          );
                        })}
                        {post.welcome_tags.map((tagId) => {
                          const tag = formatWelcomeTag(tagId, locale);
                          return (
                            <span
                              key={`welcome-${tagId}`}
                              className="inline-flex items-center gap-1 rounded-full border border-verde/35 bg-verde/10 px-2.5 py-0.5 font-typewriter text-[10px] font-bold text-verde"
                            >
                              <span aria-hidden="true">{tag.icon}</span>
                              <span>{tag.label}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Schedule & Meeting Point Block */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-verde/35 bg-verde/8 p-3.5">
                    <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-verde">
                      📅 {t("JoinMe.scheduleLabel")}
                    </p>
                    <p className="font-display mt-1 text-base font-bold text-ink">
                      {schedule}
                    </p>
                    {post.schedule_note && (
                      <p className="font-typewriter mt-1 text-xs text-ink-muted">
                        🕒 {post.schedule_note}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border border-border bg-surface-2/60 p-3.5">
                    <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-magenta">
                      📍 {t("JoinMe.meetingPoint")}
                    </p>
                    <p className="font-display mt-1 text-base font-bold text-ink">
                      {post.meeting_point || location}
                    </p>
                    {post.destination && (
                      <p className="font-typewriter mt-1 text-xs text-ink-muted">
                        🧭 {t("JoinMe.destination")}: {post.destination}
                      </p>
                    )}
                  </div>
                </div>

                {/* Field Details */}
                {post.details && (
                  <div className="journal-lined whitespace-pre-wrap rounded-md border border-border px-4 py-3 text-sm text-ink">
                    {post.details}
                  </div>
                )}

                {/* Host Bar & Action Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-dashed border-border py-3">
                  <Link
                    href={`/users/${post.owner_id}`}
                    className="flex items-center gap-2.5 hover:underline"
                  >
                    <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-border bg-navy text-xs font-bold text-white ring-2 ring-verde/30">
                      {post.owner_avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={post.owner_avatar_url}
                          alt={post.owner_display_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        post.owner_display_name.slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-display text-sm font-bold text-ink">
                          {post.owner_display_name}
                        </p>
                        <span className="font-typewriter rounded-xs border border-verde/40 bg-verde/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-verde">
                          ✓ {t("JoinMe.verifiedHost")}
                        </span>
                      </div>
                      <p className="font-typewriter text-[11px] text-ink-muted">
                        {formatRelativeTimestamp(post.created_at, locale)}
                      </p>
                    </div>
                  </Link>

                  {isOwner ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={toggleStatus}
                        disabled={statusBusy}
                        className="font-typewriter rounded border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-ink hover:border-verde hover:text-verde disabled:opacity-50"
                      >
                        {isOpen ? t("JoinMe.markClosed") : t("JoinMe.markOpen")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(true)}
                        className="font-typewriter rounded border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-ink hover:border-magenta hover:text-magenta"
                      >
                        {t("JoinMe.editPost")}
                      </button>
                    </div>
                  ) : isOpen && !isFull ? (
                    <button
                      type="button"
                      onClick={() => setJoinModalOpen(true)}
                      className="font-typewriter inline-flex items-center gap-1.5 rounded-md bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(80,22,12,0.75)] transition hover:opacity-95 active:translate-y-0.5"
                    >
                      <span aria-hidden="true">🙋</span>
                      <span>
                        {hasJoined
                          ? t("JoinMe.alreadyJoinedBadge")
                          : isShareCost
                            ? t("JoinMe.joinThisTrip")
                            : t("JoinMe.joinMeetupCta")}
                      </span>
                    </button>
                  ) : null}
                </div>

                {/* Delete confirmation row for owner */}
                {isOwner && (
                  <div className="pt-1">
                    {confirmDelete ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-danger/40 bg-danger/5 p-3">
                        <span className="font-typewriter text-xs font-bold text-danger">
                          {t("JoinMe.deletePostConfirm")}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(false)}
                            disabled={deleting}
                            className="font-typewriter rounded border border-border bg-surface px-3 py-1 text-xs font-bold text-ink-muted hover:bg-surface-2"
                          >
                            {t("Modal.keep")}
                          </button>
                          <button
                            type="button"
                            onClick={handleDelete}
                            disabled={deleting}
                            className="font-typewriter rounded border border-danger bg-danger px-3 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60"
                          >
                            {deleting ? t("Modal.deleting") : t("Modal.delete")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="font-typewriter text-xs font-bold uppercase tracking-wider text-danger hover:underline"
                      >
                        {t("JoinMe.deletePost")}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Right: Embedded Polaroid Mini MapView */}
              <div className="flex flex-col">
                <div className="polaroid relative flex-1">
                  <div
                    aria-hidden="true"
                    className="scotch-tape absolute -top-2.5 left-1/2 z-10 h-5 w-20 -translate-x-1/2 -rotate-2"
                  />
                  <div className="overflow-hidden border border-border/60">
                    <MapView
                      pins={[]}
                      joinMePosts={[post]}
                      locale={locale}
                      initialCenter={[post.lng, post.lat]}
                      initialZoom={12}
                      className="h-[250px] w-full lg:h-[320px]"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1.5 pt-2">
                    <span className="font-typewriter truncate text-[11px] font-bold text-ink">
                      📍 {post.meeting_point || location}
                    </span>
                    <span className="font-typewriter shrink-0 text-[10px] tabular-nums text-ink-muted">
                      {post.lat.toFixed(3)}, {post.lng.toFixed(3)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </article>
        )}

        {/* Live Group Chat Stream */}
        <JoinMeThreadPanel
          post={post}
          replies={replies}
          locale={locale}
          onRepliesChange={handleRepliesChange}
          onRequestJoin={
            !isOwner && isOpen && !isFull
              ? () => setJoinModalOpen(true)
              : undefined
          }
        />
      </div>

      {/* Join Share Cost / Companion Meetup Modal */}
      {joinModalOpen && (
        <JoinShareMeetupModal
          post={post}
          locale={locale}
          onClose={() => setJoinModalOpen(false)}
          onJoined={(reply, updatedPost) => {
            const nextReplies = replies.some((r) => r.id === reply.id)
              ? replies
              : [...replies, reply];
            setReplies(nextReplies);
            setPost(recalculatePostCounts(updatedPost, nextReplies));
            setJoinModalOpen(false);
            router.refresh();
          }}
          onMeetupCreated={(meetupPost) => {
            setJoinModalOpen(false);
            router.push(`/join-me/${meetupPost.id}`);
          }}
        />
      )}
    </>
  );
}
