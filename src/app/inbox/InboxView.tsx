"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { formatCoordinates } from "@/lib/pin";
import { formatRelativeTimestamp } from "@/lib/joinMe";
import type { PassportStamp } from "@/lib/stamps";
import { StampsGrid } from "@/components/StampsGrid";

export interface InboxMessage {
  id: string;
  kind: "reply" | "join-me" | "stamp";
  senderName: string;
  senderAvatar: string;
  title: string;
  body: string;
  createdAt: string;
  postId?: string;
  city?: string;
  country?: string;
  lat?: number;
  lng?: number;
  intent?: "join" | "reply";
}

type InboxTab = "all" | "replies" | "join-me" | "stamps";

export default function InboxView({
  messages,
  stamps,
  initialTab = "all",
  locale = "en",
}: {
  messages: InboxMessage[];
  stamps: PassportStamp[];
  initialTab?: InboxTab;
  locale?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const supabase = createClient();

  const [tab, setTab] = useState<InboxTab>(initialTab);
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(
    messages[0]?.id ?? null,
  );
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);

  const filteredMessages = useMemo(() => {
    if (tab === "replies") return messages.filter((m) => m.kind === "reply");
    if (tab === "join-me") return messages.filter((m) => m.kind === "join-me");
    return messages;
  }, [messages, tab]);

  const activeMessage = useMemo(() => {
    return (
      filteredMessages.find((m) => m.id === selectedId) ??
      filteredMessages[0] ??
      null
    );
  }, [filteredMessages, selectedId]);

  const earnedCount = stamps.filter((s) => s.unlocked).length;

  function markAllRead() {
    setReadIds(new Set(messages.map((m) => m.id)));
  }

  async function handleQuickReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMessage?.postId || !replyText.trim()) return;

    setSending(true);
    setReplyFeedback(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSending(false);
      return;
    }

    const { error } = await supabase.from("join_me_replies").insert({
      post_id: activeMessage.postId,
      user_id: user.id,
      body: replyText.trim(),
      intent: "reply",
    });

    setSending(false);
    if (error) {
      setReplyFeedback(t("JoinMe.errReplyFailed"));
      return;
    }

    setReplyText("");
    setReplyFeedback("✓ Sent!");
    router.refresh();
  }

  return (
    <div className="archival-sheet relative overflow-visible">
      {/* Top-left angled tape note matching inbox.png */}
      <div className="font-typewriter absolute -top-3.5 left-5 z-20 -rotate-1 rounded-xs border border-border bg-surface-2 px-3 py-1 text-[11px] font-bold text-ink-muted shadow-xs">
        · {t("Inbox.tape")}
      </div>

      <div className="overflow-hidden rounded-xl">
        <div className="airmail-stripe" />

        <div className="p-5 sm:p-8">
          {/* Header row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                {tab === "stamps" ? t("Stamps.title") : t("Inbox.title")}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                {tab === "stamps" ? t("Stamps.subtitle") : t("Inbox.subtitle")}
              </p>
            </div>

            <div className="flex flex-col items-end gap-2.5">
              <span className="rubber-stamp rotate-1 text-[10px] text-magenta">
                {tab === "stamps" ? t("Stamps.stamp") : t("Inbox.stamp")}
              </span>

              {tab === "stamps" ? (
                <span className="font-typewriter rounded-full bg-kraft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">
                  • {t("Stamps.collected", { earned: earnedCount, total: stamps.length })}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="font-typewriter rounded-md border border-border bg-surface-2 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-ink transition hover:border-magenta hover:text-magenta"
                >
                  ✓✓ {t("Inbox.markAllRead")}
                </button>
              )}
            </div>
          </div>

          {/* Folder Tabs matching inbox.png */}
          <div
            role="tablist"
            className="mt-6 flex flex-wrap items-end gap-1.5 border-b border-border"
          >
            {(
              [
                ["all", t("Inbox.tabAll")],
                ["replies", t("Inbox.tabReplies")],
                ["join-me", t("Inbox.tabJoinMe")],
                ["stamps", t("Inbox.tabStamps")],
              ] as Array<[InboxTab, string]>
            ).map(([key, label]) => {
              const selected = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setTab(key)}
                  className={`-mb-px rounded-t-lg border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                    selected
                      ? "border-border border-b-surface bg-surface text-ink"
                      : "border-transparent bg-surface-2/90 text-ink-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Content */}
          <div className="pt-6">
            {tab === "stamps" ? (
              <StampsGrid stamps={stamps} locale={locale} />
            ) : filteredMessages.length === 0 ? (
              <div className="deckle-note rounded-xl p-10 text-center">
                <p className="font-typewriter text-sm text-ink-muted">
                  {t("Inbox.empty")}
                </p>
                <Link
                  href="/join-me"
                  className="font-typewriter mt-4 inline-flex rounded-lg bg-verde px-4 py-2 text-xs font-bold text-white"
                >
                  {t("JoinMe.openBoard")}
                </Link>
              </div>
            ) : (
              <div className="grid gap-5 lg:grid-cols-[0.88fr_1.12fr]">
                {/* Left Dispatch List */}
                <ul className="space-y-2.5">
                  {filteredMessages.map((msg) => {
                    const isSelected = activeMessage?.id === msg.id;
                    const isUnread = !readIds.has(msg.id);
                    const initials =
                      msg.senderName
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((w) => w[0]?.toUpperCase() ?? "")
                        .join("") || "PS";
                    return (
                      <li key={msg.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(msg.id);
                            setReadIds((prev) => new Set(prev).add(msg.id));
                            setReplyFeedback(null);
                          }}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            isSelected
                              ? "border-2 border-magenta bg-surface-2/75 shadow-xs"
                              : "border-border bg-surface hover:bg-surface-2/40"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full font-typewriter text-[11px] font-bold text-white ${
                                  msg.kind === "join-me"
                                    ? "bg-verde"
                                    : msg.kind === "stamp"
                                      ? "bg-navy"
                                      : "bg-magenta"
                                }`}
                              >
                                {msg.senderAvatar ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    src={msg.senderAvatar}
                                    alt={msg.senderName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  initials
                                )}
                              </span>
                              <span className="font-display truncate text-sm font-bold text-ink">
                                {msg.senderName}
                              </span>
                            </div>
                            <span className="font-typewriter flex shrink-0 items-center gap-1.5 text-[10px] text-ink-muted">
                              {isUnread && (
                                <span className="h-2 w-2 rounded-full bg-magenta" />
                              )}
                              {formatRelativeTimestamp(msg.createdAt, locale)}
                            </span>
                          </div>

                          <p className="mt-2 truncate text-sm font-bold text-ink">
                            {msg.title}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-xs text-ink-muted">
                            {msg.body}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {/* Right Double-Bordered Airmail Letter Detail matching inbox.png */}
                {activeMessage && (
                  <div className="archival-double-frame rounded-xs p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-border pb-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-magenta font-typewriter text-xs font-bold text-white">
                          {activeMessage.senderAvatar ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={activeMessage.senderAvatar}
                              alt={activeMessage.senderName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            activeMessage.senderName.slice(0, 2).toUpperCase()
                          )}
                        </span>
                        <div>
                          <p className="font-display text-sm font-bold text-ink">
                            {activeMessage.senderName}
                          </p>
                          <p className="font-typewriter text-[11px] text-ink-muted">
                            {formatRelativeTimestamp(activeMessage.createdAt, locale)}
                          </p>
                        </div>
                      </div>

                      <span className="rubber-stamp -rotate-2 text-[10px] text-magenta">
                        PAR AVION · {activeMessage.city?.slice(0, 8) || "MAIL"}
                      </span>
                    </div>

                    <h2 className="font-display mt-4 text-lg font-bold text-ink">
                      {activeMessage.title}
                    </h2>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                      {activeMessage.body}
                    </p>

                    {/* Attached Postcard / Thread Strip */}
                    {activeMessage.postId && (
                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
                        <div className="min-w-0">
                          <p className="font-typewriter text-[10px] font-bold uppercase tracking-widest text-magenta">
                            {t("Inbox.attachedPostcard")}
                          </p>
                          {typeof activeMessage.lat === "number" &&
                            typeof activeMessage.lng === "number" && (
                              <p className="font-typewriter mt-0.5 text-xs font-bold text-ink">
                                {formatCoordinates(activeMessage.lat, activeMessage.lng)}
                              </p>
                            )}
                          <p className="truncate text-xs text-ink-muted">
                            {[activeMessage.city, activeMessage.country]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </div>

                        <Link
                          href={`/join-me/${activeMessage.postId}`}
                          className="font-typewriter shrink-0 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-ink transition hover:border-verde hover:text-verde"
                        >
                          {t("Inbox.openThread")}
                        </Link>
                      </div>
                    )}

                    {/* Quick Reply Ruled Form */}
                    {activeMessage.postId && (
                      <form onSubmit={handleQuickReply} className="mt-5 space-y-3">
                        <label className="font-typewriter block text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                          {t("Inbox.quickReplyLabel")}
                          <textarea
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            rows={3}
                            required
                            placeholder={t("Inbox.quickReplyPlaceholder")}
                            className="journal-lined mt-1.5 w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm text-ink outline-none focus:border-magenta focus:ring-2 focus:ring-magenta/15"
                          />
                        </label>

                        <div className="flex items-center justify-between gap-2">
                          <span className="font-typewriter text-xs text-verde">
                            {replyFeedback ?? ""}
                          </span>
                          <button
                            type="submit"
                            disabled={sending || !replyText.trim()}
                            className="font-typewriter inline-flex items-center gap-1.5 rounded-lg bg-magenta px-4 py-2 text-xs font-bold uppercase tracking-widest text-white shadow-xs transition hover:opacity-92 disabled:opacity-55"
                          >
                            ➤ {sending ? t("Inbox.sending") : t("Inbox.sendReply")}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
