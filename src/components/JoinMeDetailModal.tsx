"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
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
  formatScheduleRange,
  formatWelcomeTag,
  isPostFull,
  type JoinMePost,
  type JoinMeReply,
  type JoinMeStatus,
} from "@/lib/joinMe";
import { fetchJoinMeReplies } from "@/lib/joinMeQueries";
import { JoinMeIcon } from "@/components/JoinMeIcon";
import { JoinMeThreadPanel } from "@/components/JoinMeThreadPanel";
import { JoinShareMeetupModal } from "@/components/JoinShareMeetupModal";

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

export default function JoinMeDetailModal({
  post,
  locale = "en",
  onClose,
  onPostUpdated,
  onPostDeleted,
}: {
  post: JoinMePost;
  locale?: string;
  onClose: () => void;
  onPostUpdated?: (updated: JoinMePost) => void;
  onPostDeleted?: (id: string) => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const onCloseRef = useRef(onClose);
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const [replies, setReplies] = useState<JoinMeReply[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(true);
  const [joinModalOpen, setJoinModalOpen] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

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

  // Open native modal dialog via showModal() + light-dismiss fallback for browsers without closedby.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    const handleClose = () => {
      dialog.returnValue = "";
      onCloseRef.current();
    };
    dialog.addEventListener("close", handleClose);

    // Fallback light-dismiss for browsers without native `closedby="any"` (e.g. Safari).
    let cleanupFallback: (() => void) | undefined;
    if (
      typeof HTMLDialogElement !== "undefined" &&
      !("closedBy" in HTMLDialogElement.prototype)
    ) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        );
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) dialog.close();
      };
      dialog.addEventListener("pointerdown", onPointerDown);
      dialog.addEventListener("pointerup", onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener("pointerdown", onPointerDown);
        dialog.removeEventListener("pointerup", onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      cleanupFallback?.();
      if (dialog.open) dialog.close();
    };
  }, []);

  // Fetch thread replies for this topic (resilient to legacy schema).
  useEffect(() => {
    let cancelled = false;
    fetchJoinMeReplies(supabase, post.id, t("Fallback.pinner")).then(
      ({ replies: fetched }) => {
        if (cancelled) return;
        setReplies(fetched);
        setLoadingReplies(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [post.id, supabase, t]);

  function handleRepliesChange(next: JoinMeReply[]) {
    setReplies(next);
    onPostUpdated?.(recalculatePostCounts(post, next));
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
      onPostUpdated?.({ ...post, status: nextStatus });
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
      onPostDeleted?.(post.id);
      dialogRef.current?.close();
    }
  }

  return (
    <>
      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto max-h-[92vh] w-[calc(100%-1.5rem)] max-w-2xl overflow-y-auto rounded-xl border-2 border-border bg-surface p-0 text-ink shadow-2xl"
      >
        {/* Top Sticky Airmail Dispatch Stripe */}
        <div className="sticky top-0 z-20 bg-surface">
          <div className="airmail-stripe" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3 border-b border-dashed border-border px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5">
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
                <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-border bg-surface-2 px-2 py-0.5 font-typewriter text-[10px] font-bold uppercase text-ink">
                  <span aria-hidden="true">{categoryInfo.icon}</span>
                  <span>{categoryInfo.label}</span>
                </span>
              )}

              {vibeInfo && (
                <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-verde/50 bg-verde/10 px-2 py-0.5 font-typewriter text-[10px] font-bold uppercase text-verde">
                  <span aria-hidden="true">{vibeInfo.icon}</span>
                  <span>{vibeInfo.label}</span>
                </span>
              )}

              {post.is_live_now && isOpen && (
                <span className="inline-flex items-center gap-1 rounded-full border border-verde/45 bg-verde/15 px-2 py-0.5 font-typewriter text-[10px] font-bold uppercase text-verde">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-verde"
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

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={t("Modal.close")}
              className="font-typewriter shrink-0 rounded border border-border bg-surface-2 px-2.5 py-1 text-xs font-bold text-ink hover:bg-kraft/40"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          {/* Title & Host Bar */}
          <div>
            <h2
              id={titleId}
              className="font-display text-xl font-bold text-ink sm:text-2xl"
            >
              {post.title}
            </h2>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-border pb-3">
              <Link
                href={`/users/${post.owner_id}`}
                className="flex items-center gap-2 hover:underline"
              >
                <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-border bg-navy text-[11px] font-bold text-white">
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
                <div className="flex items-center gap-1.5">
                  <span className="font-typewriter text-xs font-bold text-ink">
                    {t("JoinMe.hostedBy")} {post.owner_display_name}
                  </span>
                  <span className="font-typewriter rounded-xs border border-verde/40 bg-verde/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-verde">
                    ✓ {t("JoinMe.verifiedHost")}
                  </span>
                </div>
              </Link>

              <Link
                href={`/join-me/${post.id}`}
                className="font-typewriter text-xs font-bold text-magenta hover:underline"
              >
                {t("JoinMe.openFullThread")}
              </Link>
            </div>
          </div>

          {/* Share Cost / Spots Compact Ledger */}
          {(isShareCost || post.total_cost != null || post.max_spots != null) && (
            <div className="rounded-lg border border-dashed border-border bg-surface-2/70 p-3.5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                <div className="rounded border border-border bg-surface px-3 py-2">
                  <p className="font-typewriter text-[9px] font-bold uppercase tracking-wider text-ink-muted">
                    {t("JoinMe.estimatedShareLabel")}
                  </p>
                  <p className="font-display mt-0.5 text-base font-bold tabular-nums text-magenta">
                    {perPerson !== null
                      ? formatCurrencyAmount(perPerson, post.currency, locale)
                      : billInfo
                        ? `${billInfo.icon} ${billInfo.label}`
                        : "—"}
                  </p>
                </div>

                {post.total_cost != null && post.total_cost > 0 && (
                  <div className="rounded border border-border bg-surface px-3 py-2">
                    <p className="font-typewriter text-[9px] font-bold uppercase tracking-wider text-ink-muted">
                      {t("JoinMe.fieldTotalCost")}
                    </p>
                    <p className="font-display mt-0.5 text-base font-bold tabular-nums text-ink">
                      {formatCurrencyAmount(post.total_cost, post.currency, locale)}
                    </p>
                  </div>
                )}

                <div className="col-span-2 rounded border border-border bg-surface px-3 py-2 sm:col-span-1">
                  <p className="font-typewriter text-[9px] font-bold uppercase tracking-wider text-ink-muted">
                    {t("JoinMe.participantsHeading")}
                  </p>
                  <div className="mt-0.5 flex items-baseline justify-between gap-1.5">
                    <p className="font-display text-base font-bold tabular-nums text-verde">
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
                </div>
              </div>

              {(post.cost_tags.length > 0 || post.welcome_tags.length > 0) && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {post.cost_tags.map((tagId) => {
                    const tag = formatCostTag(tagId, locale);
                    return (
                      <span
                        key={`c-${tagId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2 py-0.5 font-typewriter text-[10px] font-bold text-ink"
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
                        key={`w-${tagId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-verde/35 bg-verde/10 px-2 py-0.5 font-typewriter text-[10px] font-bold text-verde"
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

          {/* Schedule & Meeting Point Strip */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-lg border border-verde/35 bg-verde/8 p-3">
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-verde">
                📅 {t("JoinMe.scheduleLabel")}
              </p>
              <p className="font-display mt-0.5 text-sm font-bold text-ink">
                {schedule}
              </p>
              {post.schedule_note && (
                <p className="font-typewriter mt-0.5 text-xs text-ink-muted">
                  🕒 {post.schedule_note}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-border bg-surface-2/60 p-3">
              <p className="font-typewriter text-[10px] font-bold uppercase tracking-[0.16em] text-magenta">
                📍 {t("JoinMe.meetingPoint")}
              </p>
              <p className="font-display mt-0.5 text-sm font-bold text-ink">
                {post.meeting_point || location}
              </p>
              {post.destination && (
                <p className="font-typewriter mt-0.5 text-xs text-ink-muted">
                  🧭 {post.destination}
                </p>
              )}
            </div>
          </div>

          {/* Details */}
          {post.details && (
            <p className="journal-lined whitespace-pre-wrap rounded-md border border-border px-3.5 py-2 text-sm text-ink">
              {post.details}
            </p>
          )}

          {/* Primary Pinner CTA Row (Join This Share Cost / Meetup) */}
          {!isOwner && isOpen && !isFull && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-magenta/30 bg-magenta/8 px-3.5 py-2.5">
              <span className="font-typewriter text-xs font-bold text-ink">
                {hasJoined
                  ? `✓ ${t("JoinMe.alreadyJoinedBadge")}`
                  : spotsRemaining !== null
                    ? t("JoinMe.spotsOpen", { count: spotsRemaining })
                    : post.instant_join
                      ? `⚡ ${t("JoinMe.instantJoinBadge")}`
                      : `🛡️ ${t("JoinMe.approvalRequiredBadge")}`}
              </span>
              <button
                type="button"
                onClick={() => setJoinModalOpen(true)}
                className="font-typewriter inline-flex items-center gap-1.5 rounded-full bg-magenta px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(80,22,12,0.75)] transition hover:opacity-95 active:translate-y-0.5"
              >
                <span aria-hidden="true">🙋</span>
                <span>
                  {isShareCost
                    ? t("JoinMe.joinThisTrip")
                    : t("JoinMe.joinMeetupCta")}
                </span>
              </button>
            </div>
          )}

          {/* Owner quick actions */}
          {isOwner && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-dashed border-border py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={toggleStatus}
                  disabled={statusBusy}
                  className="font-typewriter rounded border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-ink hover:border-verde hover:text-verde disabled:opacity-50"
                >
                  {isOpen ? t("JoinMe.markClosed") : t("JoinMe.markOpen")}
                </button>
                <Link
                  href={`/join-me/${post.id}`}
                  className="font-typewriter rounded border border-border bg-surface-2 px-3 py-1 text-xs font-bold text-ink hover:border-magenta hover:text-magenta"
                >
                  {t("JoinMe.editPost")}
                </Link>
              </div>

              {confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    autoFocus
                    className="font-typewriter rounded border border-border px-2.5 py-1 text-xs font-bold text-ink-muted hover:bg-surface-2"
                  >
                    {t("Modal.keep")}
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="font-typewriter rounded border border-danger bg-danger px-2.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {deleting ? t("Modal.deleting") : t("Modal.delete")}
                  </button>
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

          {/* Inline Live Group Chat */}
          {loadingReplies ? (
            <p className="font-typewriter py-4 text-center text-xs text-ink-muted">
              …
            </p>
          ) : (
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
              compact
            />
          )}
        </div>
      </dialog>

      {/* Sibling Join Share Cost / Companion Meetup Dialog */}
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
            onPostUpdated?.(recalculatePostCounts(updatedPost, nextReplies));
            setJoinModalOpen(false);
          }}
          onMeetupCreated={(meetupPost) => {
            setJoinModalOpen(false);
            dialogRef.current?.close();
            router.push(`/join-me/${meetupPost.id}`);
          }}
        />
      )}
    </>
  );
}
