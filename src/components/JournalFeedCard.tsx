"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { formatGemTip, getPinPhotos, type MapPin } from "@/lib/pin";
import {
  computeTravelerRank,
  type PinnerConnectionStatus,
} from "@/lib/pinnerConnections";
import { GemIcon } from "@/components/GemTipsSelector";
import { RankIcon } from "@/components/RankStampEmblem";
import {
  BookmarkIcon,
  ChatBubbleIcon,
  CheckCircleIcon,
  CheckIcon,
  FavoriteIcon,
  HandshakeIcon,
  ThumbUpIcon,
} from "@/components/FieldIcons";

function formatShortDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw.slice(0, 10);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}.${mm}.${yy}`;
}

export function JournalFeedCard({
  pin,
  index,
  locale = "en",
  ownerPinCount,
  ownerCountryCount,
  connectionStatus = "none",
  isOwnPost = false,
  isRequestBusy = false,
  isSaved,
  isSaveBusy = false,
  onRequestPinner,
  onAcceptPinner,
  onToggleSave,
  onClick,
}: {
  pin: MapPin;
  index: number;
  locale?: string;
  ownerPinCount?: number;
  ownerCountryCount?: number;
  connectionStatus?: PinnerConnectionStatus;
  isOwnPost?: boolean;
  isRequestBusy?: boolean;
  isSaved?: boolean;
  isSaveBusy?: boolean;
  onRequestPinner?: (ownerId: string, ownerName: string) => void;
  onAcceptPinner?: (ownerId: string, ownerName: string) => void;
  onToggleSave?: (pin: MapPin) => void;
  onClick: () => void;
}) {
  const t = useTranslations();
  const [liked, setLiked] = useState(false);
  const [localSaved, setLocalSaved] = useState(false);
  const saved = typeof isSaved === "boolean" ? isSaved : localSaved;
  const photoCount = getPinPhotos(pin).length;

  const location =
    [pin.city, pin.country].filter(Boolean).join(", ") ||
    t("Fallback.pinnedLocation");
  const isPolaroidStyle = index % 2 === 0;
  const dateStr = formatShortDate(pin.visited_at || pin.created_at);
  const authorName = pin.owner_display_name || t("Fallback.pinner");
  const profileHref = pin.owner_id ? `/users/${pin.owner_id}` : null;
  const rank = computeTravelerRank(ownerPinCount ?? 1, ownerCountryCount);
  const rankLabel = t(`Pinners.${rank.labelKey}`);
  const initials =
    (pin.owner_display_name || "PS")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "PS";

  return (
    <article className="group flex h-full flex-col justify-between gap-gutter-md rounded-[8px] border border-outline bg-surface-card p-gutter-md text-on-surface shadow-sm transition-shadow duration-[120ms] hover:shadow-md md:p-gutter-lg">
      <div className="flex flex-col gap-gutter-md">
        {/* Photo area — alternates between Taped Tilted Polaroid and Full-Bleed Travel Photo */}
        <button
          type="button"
          onClick={onClick}
          className="block w-full rounded-[4px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {isPolaroidStyle ? (
            <div className="relative mx-auto w-full max-w-xs pt-gutter-sm">
              <div className="relative -rotate-2 border border-outline bg-surface-card p-gutter-sm pb-gutter-md shadow-md transition-transform duration-[240ms] ease-[cubic-bezier(0.2,0,0,1)] group-hover:rotate-0">
                {/* Masking Tape */}
                <div
                  className="masking-tape absolute -top-3 left-1/2 z-10 h-5 w-16 -translate-x-1/2 rotate-1 shadow-xs"
                  aria-hidden="true"
                />
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-container">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pin.photo_url}
                    alt={pin.title ?? location}
                    className="h-full w-full object-cover transition-transform duration-[240ms] group-hover:scale-[1.02]"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
                    }}
                  />
                  {pin.is_hidden_gem && (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 font-label text-label-sm uppercase text-white shadow-xs">
                      <GemIcon className="h-3 w-3" />
                      GEM
                    </span>
                  )}
                  {photoCount > 1 && (
                    <span className="font-typewriter absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-bold text-paper tabular-nums backdrop-blur-xs">
                      📷 {photoCount}
                    </span>
                  )}
                </div>
                <p className="mt-gutter-sm truncate text-center font-label text-label-md text-on-surface">
                  {pin.title || location}
                </p>
              </div>
            </div>
          ) : (
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[4px] border border-outline bg-surface-container">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pin.photo_url}
                alt={pin.title ?? location}
                className="h-full w-full object-cover transition-transform duration-[240ms] group-hover:scale-[1.02]"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
                }}
              />
              {pin.is_hidden_gem && (
                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-sun px-2.5 py-0.5 font-label text-label-sm uppercase text-white shadow-xs">
                  <GemIcon className="h-3 w-3" />
                  HIDDEN GEM
                </span>
              )}
              {photoCount > 1 && (
                <span className="font-typewriter absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-bold text-paper tabular-nums backdrop-blur-xs">
                  📷 {photoCount}
                </span>
              )}
            </div>
          )}
        </button>

        {/* Author Row + Postmark Stamp */}
        <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
          <div className="flex min-w-0 items-center gap-gutter-sm">
            {profileHref ? (
              <Link
                href={profileHref}
                aria-label={authorName}
                className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline bg-surface-container font-label text-label-sm text-on-surface transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {pin.owner_avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={pin.owner_avatar_url}
                    alt={authorName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </Link>
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-outline bg-surface-container font-label text-label-sm text-on-surface">
                {pin.owner_avatar_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={pin.owner_avatar_url}
                    alt={authorName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {profileHref ? (
                  <Link
                    href={profileHref}
                    className="max-w-full truncate font-title text-title-sm text-on-surface transition-colors hover:text-primary focus-visible:outline-none focus-visible:underline"
                  >
                    {authorName}
                  </Link>
                ) : (
                  <span className="max-w-full truncate font-title text-title-sm text-on-surface">
                    {authorName}
                  </span>
                )}
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-[3px] px-1.5 py-0.5 font-typewriter text-[10px] font-bold uppercase leading-none tracking-wider tabular-nums ${rank.badgeClass}`}
                >
                  <RankIcon tier={rank.tier} className="h-3 w-3 shrink-0" />
                  <span>
                    {rankLabel} • {rank.count}
                  </span>
                </span>
              </div>
              <span className="font-label text-label-sm tabular-nums text-on-surface-variant">
                {dateStr}
              </span>
            </div>
          </div>

          {/* Circular Stamp + Wavy Postmark */}
          <div
            className={`flex shrink-0 items-center gap-1 ${
              pin.is_hidden_gem ? "text-sun" : "text-primary"
            }`}
            aria-hidden="true"
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                pin.is_hidden_gem ? "border-sun" : "border-primary"
              }`}
            >
              {pin.is_hidden_gem ? (
                <GemIcon className="h-4 w-4" />
              ) : isPolaroidStyle ? (
                <ThumbUpIcon className="h-[15px] w-[15px]" />
              ) : (
                <FavoriteIcon filled className="h-[15px] w-[15px]" />
              )}
            </span>
            <svg
              className="h-5 w-8 text-on-surface-variant"
              viewBox="0 0 40 20"
              fill="none"
            >
              <path
                d="M2 4 Q12 1 22 4 T38 4"
                stroke="currentColor"
                strokeWidth="1"
              />
              <path
                d="M2 10 Q12 7 22 10 T38 10"
                stroke="currentColor"
                strokeWidth="1"
              />
              <path
                d="M2 16 Q12 13 22 16 T38 16"
                stroke="currentColor"
                strokeWidth="1"
              />
            </svg>
          </div>
        </div>

        {/* Bracketed Tag & Memo */}
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-outline pb-gutter-xs">
            <span
              className={`font-label text-label-md ${
                pin.is_hidden_gem ? "text-sun" : "text-on-surface"
              }`}
            >
              {pin.is_hidden_gem
                ? t("HomeTabs.hiddenGemBracket")
                : t("HomeTabs.visitedBracket")}
            </span>
            {!isPolaroidStyle && (
              <span className="truncate font-label text-label-sm text-on-surface-variant">
                {location}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClick}
            className="rounded-[2px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {pin.title && !isPolaroidStyle && (
              <h3 className="mb-1 font-title text-title-sm text-on-surface transition-colors group-hover:text-primary">
                {pin.title}
              </h3>
            )}
            <p className="line-clamp-3 text-pretty font-label text-label-md text-on-surface-variant">
              {pin.notes || location}
            </p>
          </button>

          {/* Hidden Gem know-before-you-go tags */}
          {pin.is_hidden_gem && pin.gem_tips?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {pin.gem_tips.map((tip) => {
                const f = formatGemTip(tip, locale);
                return (
                  <span
                    key={tip}
                    className="inline-flex items-center gap-1 rounded-full border border-sun/45 bg-sun/10 px-2.5 py-0.5 font-label text-label-sm text-on-surface"
                  >
                    <span aria-hidden="true">{f.icon}</span>
                    <span>{f.label}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Card Footer Actions */}
      <footer className="flex items-center justify-between gap-gutter-sm border-t border-dashed border-outline-variant pt-gutter-sm">
        <div className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            aria-pressed={liked}
            aria-label={`Like ${pin.title || location}`}
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              liked
                ? "border-primary bg-primary text-on-primary"
                : "border-primary/60 text-primary hover:bg-primary hover:text-on-primary"
            }`}
          >
            <ThumbUpIcon filled={liked} className="h-[14px] w-[14px]" />
          </button>

          <button
            type="button"
            onClick={onClick}
            aria-label={`View details for ${pin.title || location}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface transition-colors duration-[120ms] hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ChatBubbleIcon className="h-[17px] w-[17px]" />
          </button>
        </div>

        <div className="flex items-center gap-gutter-sm">
          {!isOwnPost && pin.owner_id && (
            <>
              {connectionStatus === "none" && onRequestPinner && (
                <button
                  type="button"
                  disabled={isRequestBusy}
                  onClick={() => onRequestPinner(pin.owner_id, authorName)}
                  aria-label={`${t("Pinners.request")} ${authorName}`}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-primary px-gutter-sm py-1.5 font-title text-title-sm text-on-primary transition-opacity duration-[120ms] hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <HandshakeIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isRequestBusy
                      ? t("Pinners.requesting")
                      : t("Pinners.request")}
                  </span>
                </button>
              )}

              {connectionStatus === "outgoing_pending" && (
                <button
                  type="button"
                  disabled
                  aria-label={`${t("Pinners.requested")} ${authorName}`}
                  className="inline-flex cursor-default items-center gap-1 rounded-[4px] border border-outline bg-surface-container px-gutter-sm py-1.5 font-title text-title-sm text-on-surface"
                >
                  <CheckCircleIcon className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>{t("Pinners.requested")}</span>
                </button>
              )}

              {connectionStatus === "incoming_pending" && onAcceptPinner && (
                <button
                  type="button"
                  disabled={isRequestBusy}
                  onClick={() => onAcceptPinner(pin.owner_id, authorName)}
                  aria-label={`${t("Pinners.accept")} ${authorName}`}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-secondary px-gutter-sm py-1.5 font-title text-title-sm text-on-secondary transition-opacity duration-[120ms] hover:opacity-95 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                >
                  <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {isRequestBusy
                      ? t("Pinners.requesting")
                      : t("Pinners.accept")}
                  </span>
                </button>
              )}

              {connectionStatus === "connected" && (
                <span className="inline-flex items-center gap-1 rounded-[4px] border border-outline bg-surface-container-low px-gutter-sm py-1.5 font-title text-title-sm text-secondary">
                  <CheckCircleIcon filled className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("Pinners.myPinnerBadge")}</span>
                </span>
              )}
            </>
          )}

          <button
            type="button"
            disabled={isSaveBusy}
            onClick={() => {
              if (onToggleSave) {
                onToggleSave(pin);
              } else {
                setLocalSaved((v) => !v);
              }
            }}
            aria-pressed={saved}
            aria-label={`Save postcard for ${pin.title || location}`}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border-2 border-dashed transition-colors duration-[120ms] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              saved
                ? "border-primary bg-primary text-on-primary"
                : "border-outline bg-surface-container text-primary hover:bg-surface-container-high"
            }`}
          >
            <BookmarkIcon filled={saved} className="h-[16px] w-[16px]" />
          </button>
        </div>
      </footer>
    </article>
  );
}
