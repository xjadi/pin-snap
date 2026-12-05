"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import {
  calculateCostPerPerson,
  calculateSpotsRemaining,
  formatCurrencyAmount,
  formatRelativeTimestamp,
  isPostFull,
  type JoinMePost,
  type JoinMeReply,
  type JoinMeReplyIntent,
  type JoinMeReplyKind,
} from "@/lib/joinMe";
import { insertJoinMeReply } from "@/lib/joinMeQueries";

export interface JoinMeThreadPanelProps {
  post: JoinMePost;
  replies: JoinMeReply[];
  locale?: string;
  onRepliesChange: (nextReplies: JoinMeReply[]) => void;
  compact?: boolean;
  onRequestJoin?: () => void;
  showPresenceBar?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function formatChatTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    try {
      return new Intl.DateTimeFormat(locale === "th" ? "th-TH" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(d);
    } catch {
      return iso.slice(11, 16);
    }
  }
  return formatRelativeTimestamp(iso, locale);
}

const AVATAR_TONES = [
  "bg-magenta text-white",
  "bg-kraft text-ink",
  "bg-verde text-white",
  "bg-navy text-white",
];

export function JoinMeThreadPanel({
  post,
  replies,
  locale = "en",
  onRepliesChange,
  compact = false,
  onRequestJoin,
  showPresenceBar = true,
}: JoinMeThreadPanelProps) {
  const t = useTranslations();
  const supabase = useMemo(() => createClient(), []);
  const { user, loading: authLoading } = useAuth();

  const isHost = Boolean(user && user.id === post.owner_id);
  const isOpen = post.status === "open";
  const isFull = isPostFull(post);
  const spotsRemaining = calculateSpotsRemaining(post);
  const perPerson = calculateCostPerPerson(post.total_cost, post.max_spots);

  const hasJoined = useMemo(
    () =>
      Boolean(
        user &&
          !isHost &&
          replies.some((r) => r.author_id === user.id && r.intent === "join"),
      ),
    [user, isHost, replies],
  );

  // Deduplicated travelers who joined (excluding host)
  const joiners = useMemo(() => {
    const map = new Map<
      string,
      {
        author_id: string;
        display_name: string;
        avatar_url: string;
        spots: number;
        latest_at: string;
      }
    >();
    for (const r of replies) {
      if (r.intent === "join" && r.author_id !== post.owner_id) {
        const existing = map.get(r.author_id);
        const spots = Math.max(1, r.spots_requested || 1);
        if (!existing) {
          map.set(r.author_id, {
            author_id: r.author_id,
            display_name: r.author_display_name,
            avatar_url: r.author_avatar_url,
            spots,
            latest_at: r.created_at,
          });
        } else {
          existing.spots = Math.max(existing.spots, spots);
          existing.latest_at = r.created_at;
        }
      }
    }
    return Array.from(map.values());
  }, [replies, post.owner_id]);

  const [intent, setIntent] = useState<JoinMeReplyIntent>(
    isHost || hasJoined ? "reply" : "join",
  );
  const [body, setBody] = useState("");
  const [showPhotoInput, setShowPhotoInput] = useState(false);
  const [photoUrl, setPhotoUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [quickBusy, setQuickBusy] = useState<JoinMeReplyKind | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function flashToast(msg: string) {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }

  const canReply = Boolean(user && (isOpen || isHost));
  const placeLabel =
    post.meeting_point ||
    [post.city, post.country].filter(Boolean).join(", ") ||
    post.title;

  async function sendReplyPayload(payload: {
    body: string;
    intent: JoinMeReplyIntent;
    spots_requested?: number;
    photo_url?: string;
    reply_kind?: JoinMeReplyKind;
  }): Promise<boolean> {
    if (!user) return false;
    setError(null);
    const { reply, error: insertError } = await insertJoinMeReply(
      supabase,
      post.id,
      user.id,
      payload,
      t("Fallback.pinner"),
    );

    if (insertError || !reply) {
      setError(t("JoinMe.errReplyFailed"));
      return false;
    }

    onRepliesChange([...replies, reply]);
    requestAnimationFrame(() => {
      listEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    const trimmedPhoto = photoUrl.trim();
    if ((!trimmed && !trimmedPhoto) || !user) return;

    const validPhoto =
      trimmedPhoto && isSafeHttpUrl(trimmedPhoto) ? trimmedPhoto : "";
    const chosenIntent: JoinMeReplyIntent = isHost ? "reply" : intent;
    const replyKind: JoinMeReplyKind = validPhoto
      ? "photo"
      : chosenIntent === "join"
        ? "join_request"
        : "message";

    setSubmitting(true);
    const ok = await sendReplyPayload({
      body: trimmed || t("JoinMe.landmarkPhoto"),
      intent: chosenIntent,
      spots_requested: chosenIntent === "join" ? 1 : 1,
      photo_url: validPhoto,
      reply_kind: replyKind,
    });
    setSubmitting(false);

    if (ok) {
      setBody("");
      setPhotoUrl("");
      setShowPhotoInput(false);
      if (chosenIntent === "join") {
        setIntent("reply");
      }
    }
  }

  async function handleQuickLocation() {
    if (!user || quickBusy || submitting) return;
    setQuickBusy("location");
    const ok = await sendReplyPayload({
      body: t("JoinMe.shareLocationBody", { place: placeLabel }),
      intent: "reply",
      reply_kind: "location",
    });
    setQuickBusy(null);
    if (ok) {
      flashToast(t("JoinMe.shareLocationBody", { place: placeLabel }));
    }
  }

  async function handleQuickSplitPoll() {
    if (!user || quickBusy || submitting || perPerson == null || post.total_cost == null || !post.max_spots) {
      return;
    }
    setQuickBusy("split_poll");
    const amount = formatCurrencyAmount(perPerson, post.currency, locale);
    const total = formatCurrencyAmount(post.total_cost, post.currency, locale);
    const msg = t("JoinMe.splitPollBody", {
      amount,
      total,
      spots: post.max_spots,
    });
    const ok = await sendReplyPayload({
      body: msg,
      intent: "reply",
      reply_kind: "split_poll",
    });
    setQuickBusy(null);
    if (ok) {
      flashToast(msg);
    }
  }

  async function handleCopyInvite() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/join-me/${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      flashToast(t("JoinMe.inviteCopied"));
    } catch {
      flashToast(url);
    }
  }

  async function handleDeleteReply(replyId: string) {
    setDeletingId(replyId);
    const { error: delError } = await supabase
      .from("join_me_replies")
      .delete()
      .eq("id", replyId);
    setDeletingId(null);
    if (!delError) {
      onRepliesChange(replies.filter((r) => r.id !== replyId));
    }
  }

  return (
    <section
      aria-label={t("JoinMe.threadHeading")}
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface"
    >
      {/* Live Travelers Presence Bar (Stitch Section 2) */}
      {showPresenceBar && (
        <div className="border-b border-border bg-surface-2/75 px-3.5 py-2.5 sm:px-5">
          <div className="flex items-center gap-3 overflow-x-auto pb-0.5">
            {/* Host presence pill */}
            <Link
              href={`/users/${post.owner_id}`}
              className="group flex shrink-0 items-center gap-2"
            >
              <div className="relative">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-surface bg-navy font-display text-xs font-bold text-white shadow-xs">
                  {post.owner_avatar_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={post.owner_avatar_url}
                      alt={post.owner_display_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(post.owner_display_name)
                  )}
                </span>
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-verde"
                  />
                )}
              </div>
              <div className="flex flex-col">
                <span className="font-display whitespace-nowrap text-xs font-bold text-ink group-hover:underline">
                  {post.owner_display_name} {t("JoinMe.hostRole")}
                </span>
                <span
                  className={`font-typewriter inline-flex items-center gap-0.5 whitespace-nowrap text-[10px] font-bold ${
                    post.is_live_now ? "text-magenta" : "text-ink-muted"
                  }`}
                >
                  {post.is_live_now ? (
                    <>
                      <span aria-hidden="true">📍</span>
                      <span>{t("JoinMe.atSpotStatus")}</span>
                    </>
                  ) : (
                    <span>{t("JoinMe.onlineStatus")}</span>
                  )}
                </span>
              </div>
            </Link>

            {/* Joined travelers */}
            {joiners.map((member, idx) => (
              <Link
                key={member.author_id}
                href={`/users/${member.author_id}`}
                className="group flex shrink-0 items-center gap-2"
              >
                <div className="relative">
                  <span
                    className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-surface font-display text-xs font-bold shadow-xs ${
                      AVATAR_TONES[idx % AVATAR_TONES.length]
                    }`}
                  >
                    {member.avatar_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={member.avatar_url}
                        alt={member.display_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      getInitials(member.display_name)
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-verde"
                  />
                </div>
                <div className="flex flex-col">
                  <span className="font-display whitespace-nowrap text-xs font-bold text-ink group-hover:underline">
                    {member.display_name}
                  </span>
                  <span className="font-typewriter whitespace-nowrap text-[10px] text-ink-muted">
                    {member.spots > 1
                      ? t("JoinMe.spotsRequestedBadge", { count: member.spots })
                      : t("JoinMe.onlineStatus")}
                  </span>
                </div>
              </Link>
            ))}

            {/* Open Spots Invite / Join Pill */}
            {isOpen && !isFull && (
              <button
                type="button"
                onClick={
                  !isHost && !hasJoined && onRequestJoin
                    ? onRequestJoin
                    : handleCopyInvite
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-dashed border-border bg-surface px-2.5 py-1 text-ink-muted transition hover:border-magenta hover:bg-surface-2 hover:text-ink"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-border text-magenta">
                  <svg
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
                  </svg>
                </span>
                <span className="font-typewriter whitespace-nowrap text-[10px] font-bold uppercase tracking-wider">
                  {spotsRemaining !== null
                    ? t("JoinMe.openSpotsInvite", { count: spotsRemaining })
                    : !isHost && !hasJoined && onRequestJoin
                      ? post.post_type === "share_cost"
                        ? t("JoinMe.joinThisTrip")
                        : t("JoinMe.joinMeetupCta")
                      : t("JoinMe.liveGroupLabel")}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Subtle Toast Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="border-b border-verde/30 bg-verde/12 px-4 py-2 text-center font-typewriter text-xs font-bold text-verde"
        >
          ✓ {toast}
        </div>
      )}

      {/* Live Chat Stream (Stitch Section 3) */}
      <div
        className={`flex flex-col gap-4 bg-paper/55 px-3.5 py-4 sm:px-5 sm:py-5 ${
          compact ? "max-h-72 overflow-y-auto" : "min-h-[240px]"
        }`}
      >
        {/* System Stamp Notice */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border bg-surface-2 px-3.5 py-1 text-center text-ink-muted">
            <span aria-hidden="true" className="text-xs text-magenta">
              ✦
            </span>
            <span className="font-typewriter text-[11px]">
              {t("JoinMe.systemJoinedNotice")}
            </span>
          </div>
        </div>

        {/* Empty State */}
        {replies.length === 0 ? (
          <div className="deckle-note mx-auto flex max-w-md flex-col items-center gap-3 rounded-lg px-5 py-6 text-center">
            <p className="font-typewriter text-xs text-ink-muted">
              {t("JoinMe.noRepliesYet")}
            </p>
            {!isHost && isOpen && !isFull && onRequestJoin && (
              <button
                type="button"
                onClick={onRequestJoin}
                className="font-typewriter inline-flex items-center gap-1.5 rounded-full bg-magenta px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(80,22,12,0.75)] transition hover:opacity-95 active:translate-y-0.5"
              >
                <span>
                  {post.post_type === "share_cost"
                    ? t("JoinMe.joinThisTrip")
                    : t("JoinMe.joinMeetupCta")}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {replies.map((reply, index) => {
              const replyIsHost = reply.author_id === post.owner_id;
              const replyIsMine = Boolean(user && user.id === reply.author_id);
              const hasPhoto = Boolean(reply.photo_url && isSafeHttpUrl(reply.photo_url));
              const isJoinReply = !replyIsHost && reply.intent === "join";
              const isLocation = reply.reply_kind === "location";
              const isSplitPoll = reply.reply_kind === "split_poll";
              const timeLabel = formatChatTime(reply.created_at, locale);

              if (replyIsMine) {
                return (
                  <article
                    key={reply.id}
                    className="flex max-w-[88%] flex-col items-end gap-1 self-end sm:max-w-xl"
                  >
                    {/* Self badges if join / special kind */}
                    {(isJoinReply || isLocation || isSplitPoll || hasPhoto) && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {isJoinReply && (
                          <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-verde/45 bg-verde/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-verde">
                            ✓ {t("JoinMe.badgeWantToJoin")}
                            {reply.spots_requested > 0 && (
                              <span>
                                · {t("JoinMe.spotsRequestedBadge", { count: reply.spots_requested })}
                              </span>
                            )}
                          </span>
                        )}
                        {hasPhoto && (
                          <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-dashed border-sun/70 bg-sun/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-ink">
                            📷 {t("JoinMe.landmarkPhoto")}
                          </span>
                        )}
                        {isLocation && (
                          <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-magenta/40 bg-magenta/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-magenta">
                            📍 {t("JoinMe.meetingPin")}
                          </span>
                        )}
                        {isSplitPoll && (
                          <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-navy/40 bg-navy/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-navy">
                            💰 {t("JoinMe.splitPoll")}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="overflow-hidden rounded-xl rounded-br-xs bg-magenta text-white shadow-xs">
                      {hasPhoto && (
                        <div className="border-b border-white/15 p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={reply.photo_url}
                            alt={t("JoinMe.landmarkPhoto")}
                            className="max-h-52 w-full rounded-sm object-cover"
                          />
                        </div>
                      )}
                      <p className="whitespace-pre-wrap px-3.5 py-2.5 text-sm leading-relaxed">
                        {reply.body}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-typewriter text-[10px] tabular-nums text-ink-muted">
                        {timeLabel} • {t("JoinMe.sentStatus")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteReply(reply.id)}
                        disabled={deletingId === reply.id}
                        className="font-typewriter text-[10px] font-bold uppercase tracking-wider text-danger/80 hover:text-danger hover:underline disabled:opacity-50"
                      >
                        {t("JoinMe.deleteReply")}
                      </button>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={reply.id}
                  className="flex max-w-[92%] items-end gap-2.5 sm:max-w-xl"
                >
                  <Link href={`/users/${reply.author_id}`} className="shrink-0">
                    <span
                      className={`flex h-8 w-8 items-center justify-center overflow-hidden rounded-full font-display text-[11px] font-bold shadow-xs ${
                        replyIsHost
                          ? "bg-navy text-white"
                          : AVATAR_TONES[index % AVATAR_TONES.length]
                      }`}
                    >
                      {reply.author_avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={reply.author_avatar_url}
                          alt={reply.author_display_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        getInitials(reply.author_display_name)
                      )}
                    </span>
                  </Link>

                  <div className="flex min-w-0 flex-col gap-1">
                    {/* Name + Vintage Stamp Badges */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/users/${reply.author_id}`}
                        className="font-display truncate text-xs font-bold text-ink hover:underline"
                      >
                        {reply.author_display_name}
                      </Link>

                      {replyIsHost && (
                        <span className="font-typewriter inline-flex items-center gap-0.5 rounded-xs border border-verde/40 bg-verde/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-verde">
                          <svg
                            className="h-2.5 w-2.5"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            aria-hidden="true"
                          >
                            <path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                          </svg>
                          <span>
                            {t("JoinMe.badgeHost")} · {t("JoinMe.verifiedHost")}
                          </span>
                        </span>
                      )}

                      {isJoinReply && (
                        <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-verde/45 bg-verde/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-verde">
                          🙋 {t("JoinMe.badgeWantToJoin")}
                          {reply.spots_requested > 0 && (
                            <span>
                              · {t("JoinMe.spotsRequestedBadge", { count: reply.spots_requested })}
                            </span>
                          )}
                        </span>
                      )}

                      {hasPhoto && (
                        <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-dashed border-sun/70 bg-sun/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-ink">
                          📷 {t("JoinMe.landmarkPhoto")}
                        </span>
                      )}

                      {isLocation && (
                        <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-magenta/40 bg-magenta/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-magenta">
                          📍 {t("JoinMe.meetingPin")}
                        </span>
                      )}

                      {isSplitPoll && (
                        <span className="font-typewriter inline-flex items-center gap-1 rounded-xs border border-navy/40 bg-navy/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-navy">
                          💰 {t("JoinMe.splitPoll")}
                        </span>
                      )}
                    </div>

                    {/* Message Card */}
                    <div
                      className={`overflow-hidden rounded-xl rounded-bl-xs border shadow-xs ${
                        isJoinReply
                          ? "border-verde/45 bg-verde/8"
                          : isSplitPoll
                            ? "border-navy/35 bg-navy/5"
                            : "border-border bg-surface"
                      }`}
                    >
                      {hasPhoto && (
                        <div className="border-b border-border/70 p-2">
                          <div className="overflow-hidden rounded-sm border border-border/60">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={reply.photo_url}
                              alt={t("JoinMe.landmarkPhoto")}
                              className="h-44 w-full object-cover sm:h-52"
                            />
                          </div>
                        </div>
                      )}
                      <p className="whitespace-pre-wrap px-3.5 py-2.5 text-sm leading-relaxed text-ink">
                        {reply.body}
                      </p>
                    </div>

                    <span className="font-typewriter text-[10px] tabular-nums text-ink-muted">
                      {timeLabel}
                    </span>
                  </div>
                </article>
              );
            })}
            <div ref={listEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Live-Action & Reply Bar (Stitch Section 4) */}
      <div className="border-t border-border bg-surface px-3.5 py-3 sm:px-5">
        {authLoading ? null : !user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-surface-2/60 p-3">
            <p className="font-typewriter text-xs text-ink-muted">
              {t("JoinMe.signInToReply")}
            </p>
            <Link
              href={`/login?next=${encodeURIComponent(`/join-me/${post.id}`)}`}
              className="font-typewriter rounded-full bg-magenta px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(80,22,12,0.75)] transition hover:opacity-95"
            >
              {t("Nav.logIn")}
            </Link>
          </div>
        ) : !canReply ? (
          <div className="rounded-lg border border-dashed border-border bg-surface-2/60 p-3 text-center">
            <p className="font-typewriter text-xs font-bold text-ink-muted">
              {t("JoinMe.closedNotice")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {/* Quick Travel Action Chips */}
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
              {!isHost && isOpen && !isFull && onRequestJoin && !hasJoined && (
                <button
                  type="button"
                  onClick={onRequestJoin}
                  className="font-typewriter inline-flex shrink-0 items-center gap-1 rounded-full border border-verde bg-verde px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs transition hover:opacity-95"
                >
                  <span aria-hidden="true">🙋</span>
                  <span>
                    {post.post_type === "share_cost"
                      ? t("JoinMe.joinThisTrip")
                      : t("JoinMe.joinMeetupCta")}
                  </span>
                </button>
              )}

              {!isHost && isOpen && (
                <button
                  type="button"
                  onClick={() =>
                    setIntent((prev) => (prev === "join" ? "reply" : "join"))
                  }
                  aria-pressed={intent === "join"}
                  className={`font-typewriter inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                    intent === "join"
                      ? "border-verde bg-verde/15 text-verde"
                      : "border-border bg-surface-2 text-ink-muted hover:text-ink"
                  }`}
                >
                  <span aria-hidden="true">{intent === "join" ? "✓" : "🙋"}</span>
                  <span>{t("JoinMe.intentJoin")}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleQuickLocation}
                disabled={quickBusy !== null || submitting}
                className="font-typewriter inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink transition hover:bg-kraft disabled:opacity-50"
              >
                <span aria-hidden="true" className="text-magenta">
                  📍
                </span>
                <span>{t("JoinMe.shareLiveLocation")}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowPhotoInput((v) => !v)}
                aria-pressed={showPhotoInput}
                className={`font-typewriter inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition ${
                  showPhotoInput
                    ? "border-sun bg-sun/20 text-ink"
                    : "border-border bg-surface-2 text-ink hover:bg-kraft"
                }`}
              >
                <span aria-hidden="true">📷</span>
                <span>{t("JoinMe.landmarkPhoto")}</span>
              </button>

              {perPerson !== null && post.total_cost !== null && post.max_spots && (
                <button
                  type="button"
                  onClick={handleQuickSplitPoll}
                  disabled={quickBusy !== null || submitting}
                  className="font-typewriter inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-ink transition hover:bg-kraft disabled:opacity-50"
                >
                  <span aria-hidden="true" className="text-navy">
                    💰
                  </span>
                  <span>{t("JoinMe.splitPoll")}</span>
                </button>
              )}
            </div>

            {/* Optional Landmark Photo URL Input Drawer */}
            {showPhotoInput && (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-sun/60 bg-sun/10 px-3 py-2">
                <span className="font-typewriter shrink-0 text-[10px] font-bold uppercase text-ink-muted">
                  📷 {t("JoinMe.attachPhotoPrompt")}
                </span>
                <input
                  type="url"
                  value={photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  placeholder={t("JoinMe.photoUrlPlaceholder")}
                  className="min-w-0 flex-1 rounded border border-border bg-surface px-2.5 py-1 text-xs text-ink outline-none focus:border-magenta"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoUrl("");
                    setShowPhotoInput(false);
                  }}
                  aria-label={t("JoinMe.cancel")}
                  className="font-typewriter text-xs font-bold text-ink-muted hover:text-ink"
                >
                  ✕
                </button>
              </div>
            )}

            {error && (
              <p className="font-typewriter rounded bg-danger/10 px-3 py-1.5 text-xs text-danger">
                {error}
              </p>
            )}

            {/* Text Input Row */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <div className="flex flex-1 items-center rounded-full border border-border bg-paper px-4 py-2 transition focus-within:border-magenta focus-within:ring-1 focus-within:ring-magenta">
                <input
                  type="text"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  aria-label={t("JoinMe.messageLiveGroupPlaceholder")}
                  placeholder={
                    !isHost && intent === "join"
                      ? t("JoinMe.replyPlaceholderJoin")
                      : t("JoinMe.messageLiveGroupPlaceholder")
                  }
                  className="w-full border-0 bg-transparent p-0 text-sm text-ink placeholder:text-ink-muted focus:outline-none focus:ring-0"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || (!body.trim() && !photoUrl.trim())}
                className="font-typewriter inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-[0_3px_0_rgba(80,22,12,0.75)] transition hover:opacity-95 active:translate-y-0.5 disabled:opacity-50"
              >
                <svg
                  className="h-3.5 w-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
                <span className="whitespace-nowrap">
                  {submitting
                    ? t("JoinMe.postingReply")
                    : !isHost && intent === "join"
                      ? t("JoinMe.postReplyJoin")
                      : t("JoinMe.send")}
                </span>
              </button>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
