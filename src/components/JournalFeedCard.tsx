"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  formatCoordinates,
  formatGemTip,
  type MapPin,
} from "@/lib/pin";
import { GemIcon } from "@/components/GemTipsSelector";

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
  onClick,
}: {
  pin: MapPin;
  index: number;
  locale?: string;
  onClick: () => void;
}) {
  const t = useTranslations();
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);

  const location =
    [pin.city, pin.country].filter(Boolean).join(", ") ||
    t("Fallback.pinnedLocation");
  const isPolaroidStyle = index % 2 === 0;
  const dateStr = formatShortDate(pin.visited_at || pin.created_at);
  const coords = formatCoordinates(pin.lat, pin.lng);
  const initials =
    (pin.owner_display_name || "PS")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("") || "PS";

  return (
    <article className="group flex h-full flex-col rounded-xl border border-border bg-surface p-4 shadow-xs transition hover:border-kraft-line hover:shadow-md sm:p-5">
      {/* Photo area — alternates between taped tilted Polaroid and framed field photo like home.png */}
      <button
        type="button"
        onClick={onClick}
        className="block w-full text-left focus:outline-none"
      >
        {isPolaroidStyle ? (
          <div className="mx-auto mb-5 mt-2 max-w-[88%]">
            <div className="polaroid relative -rotate-1 transition duration-300 group-hover:rotate-0">
              <div
                aria-hidden
                className="scotch-tape absolute -top-3 left-1/2 z-10 h-5 w-16 -translate-x-1/2"
              />
              <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pin.photo_url}
                  alt={pin.title ?? location}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
                  }}
                />
                {pin.is_hidden_gem && (
                  <span className="font-typewriter absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                    <GemIcon className="h-3 w-3" />
                    GEM
                  </span>
                )}
              </div>
              <p className="font-display truncate pt-2 text-center text-xs font-bold text-ink">
                {pin.title || location}
              </p>
            </div>
          </div>
        ) : (
          <div className="relative mb-4 aspect-[4/3] w-full overflow-hidden rounded-lg border border-border bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pin.photo_url}
              alt={pin.title ?? location}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.opacity = "0.2";
              }}
            />
            {pin.is_hidden_gem && (
              <span className="font-typewriter absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-sun px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-xs">
                <GemIcon className="h-3 w-3" />
                HIDDEN GEM
              </span>
            )}
          </div>
        )}
      </button>

      {/* Author row + postmark wave stamp */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-surface-2 font-typewriter text-[11px] font-bold text-ink">
            {pin.owner_avatar_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={pin.owner_avatar_url}
                alt={pin.owner_display_name}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </span>
          <div className="min-w-0">
            <p className="font-display truncate text-sm font-bold leading-tight text-ink">
              {pin.owner_display_name || t("Fallback.pinner")}
            </p>
            <p className="font-typewriter text-[11px] text-ink-muted">
              {dateStr}
            </p>
          </div>
        </div>

        {/* Postmark wave icon */}
        <div className="flex shrink-0 items-center gap-1 text-magenta/85" aria-hidden="true">
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-full border text-xs ${
              pin.is_hidden_gem
                ? "border-sun bg-sun/10 text-sun"
                : "border-magenta/70 bg-magenta/5 text-magenta"
            }`}
          >
            {pin.is_hidden_gem ? <GemIcon className="h-3.5 w-3.5" /> : "✦"}
          </span>
          <svg className="h-4 w-7 text-ink-muted/65" viewBox="0 0 36 16" fill="none">
            <path d="M1 4c4-2 8 2 12 0s8 2 12 0 6 1 10 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M1 8c4-2 8 2 12 0s8 2 12 0 6 1 10 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M1 12c4-2 8 2 12 0s8 2 12 0 6 1 10 0" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {/* Bracket status & coordinates row */}
      <div className="mt-3 flex items-center justify-between gap-2 border-b border-dashed border-border pb-2 font-typewriter text-[11px]">
        <span
          className={`font-bold ${
            pin.is_hidden_gem ? "text-sun" : "text-ink"
          }`}
        >
          {pin.is_hidden_gem
            ? t("HomeTabs.hiddenGemBracket")
            : t("HomeTabs.visitedBracket")}
        </span>
        <span className="truncate text-ink-muted">{coords}</span>
      </div>

      {/* Title & Memo */}
      <button
        type="button"
        onClick={onClick}
        className="mt-2.5 flex-1 text-left focus:outline-none"
      >
        {pin.title && !isPolaroidStyle && (
          <h3 className="font-display text-sm font-bold text-ink group-hover:text-magenta">
            {pin.title}
          </h3>
        )}
        <p className="mt-1 line-clamp-3 font-typewriter text-xs leading-relaxed text-ink/90">
          {pin.notes || location}
        </p>

        {/* Hidden Gem know-before-you-go tags */}
        {pin.is_hidden_gem && pin.gem_tips?.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {pin.gem_tips.map((tip) => {
              const f = formatGemTip(tip, locale);
              return (
                <span
                  key={tip}
                  className="inline-flex items-center gap-1 rounded-full border border-sun/45 bg-sun/10 px-2.5 py-0.5 text-[11px] font-semibold text-ink"
                >
                  <span aria-hidden>{f.icon}</span>
                  <span>{f.label}</span>
                </span>
              );
            })}
          </div>
        )}
      </button>

      {/* Bottom postcard action footer */}
      <div className="mt-4 flex items-center justify-between border-t border-dashed border-border pt-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLiked((v) => !v)}
            aria-pressed={liked}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              liked
                ? "border-magenta bg-magenta text-white"
                : "border-magenta/40 bg-surface text-magenta hover:bg-magenta/10"
            }`}
          >
            <span aria-hidden>👍</span>
            <span className="font-typewriter">{liked ? 1 : 0}</span>
          </button>

          <button
            type="button"
            onClick={onClick}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-ink-muted transition hover:bg-surface-2 hover:text-ink"
            aria-label={location}
          >
            <span aria-hidden>📍</span>
            <span className="max-w-[140px] truncate font-typewriter text-[11px]">
              {location}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSaved((v) => !v)}
          aria-pressed={saved}
          aria-label="Bookmark"
          className={`flex h-7 w-7 items-center justify-center rounded border border-dashed transition ${
            saved
              ? "border-magenta bg-magenta text-white"
              : "border-kraft-line bg-surface-2 text-magenta hover:bg-kraft"
          }`}
        >
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill={saved ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      </div>
    </article>
  );
}
