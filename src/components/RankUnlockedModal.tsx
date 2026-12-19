"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TravelerRankTierDef } from "@/lib/travelerRanks";
import { ApprovalIcon, CheckCircleIcon, CloseIcon } from "@/components/FieldIcons";
import { RankCertificateEmblem } from "@/components/RankStampEmblem";

export interface RankUnlockedModalProps {
  rank: TravelerRankTierDef;
  nextRank: TravelerRankTierDef | null;
  pinCount: number;
  countryCount: number;
  alreadyStamped?: boolean;
  onStampPassport: () => void;
  onClose: () => void;
  onShareToFeed?: () => void;
}

export function RankUnlockedModal({
  rank,
  nextRank,
  pinCount,
  countryCount,
  alreadyStamped = false,
  onStampPassport,
  onClose,
  onShareToFeed,
}: RankUnlockedModalProps) {
  const t = useTranslations("Ranks");
  const [justStamped, setJustStamped] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const stampTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shareTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (stampTimerRef.current) clearTimeout(stampTimerRef.current);
      if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    };
  }, [onClose]);

  const rankTitle = t(rank.labelKey);
  const nextRankTitle = nextRank ? t(nextRank.labelKey) : null;
  const isStampedState = justStamped || alreadyStamped;

  function handleStampClick() {
    if (justStamped) return;
    if (alreadyStamped) {
      onStampPassport();
      onClose();
      return;
    }
    setJustStamped(true);
    stampTimerRef.current = setTimeout(() => {
      stampTimerRef.current = null;
      onStampPassport();
      onClose();
    }, 550);
  }

  async function handleShareClick() {
    if (onShareToFeed) {
      onShareToFeed();
    } else if (typeof navigator !== "undefined" && navigator.clipboard) {
      try {
        const message = `${t("rankUnlockedBanner", { rank: rankTitle.toUpperCase() })} — ${t("certifiedBadge", { level: rank.level })} (${t("reachedHeading", { pins: pinCount, countries: countryCount })})`;
        await navigator.clipboard.writeText(message);
      } catch {
        // Ignore clipboard errors in restricted contexts
      }
    }
    setShareCopied(true);
    if (shareTimerRef.current) clearTimeout(shareTimerRef.current);
    shareTimerRef.current = setTimeout(() => {
      setShareCopied(false);
      shareTimerRef.current = null;
    }, 2400);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rank-unlocked-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2b2118]/55 p-gutter-md backdrop-blur-[1px] dark:bg-black/70"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-md border-2 border-outline bg-surface-page shadow-[0_18px_40px_-12px_rgba(43,33,24,0.35)]">
        {/* Top Airmail Striped Border */}
        <div className="airmail-stripes h-3 w-full" aria-hidden="true" />

        {/* Certificate Guilloche Frame */}
        <div className="passport-guilloche flex flex-col items-center gap-gutter-md p-gutter-lg text-center">
          {/* Header Bar */}
          <div className="flex w-full items-center justify-between gap-gutter-sm border-b border-dashed border-outline pb-gutter-xs">
            <span className="font-mono text-label-sm font-bold uppercase tracking-widest text-secondary">
              {t("officialDispatch")}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("closeModal")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Tilted Double-Bordered Rubber Stamp Emblem */}
          <div className="py-gutter-xs">
            <div
              className={`-rotate-2 rounded-sm border-2 border-dashed p-gutter-sm shadow-xs ${rank.inkClass}`}
            >
              <div className="flex flex-col items-center gap-gutter-xs rounded-xs border-2 border-current bg-surface-card/70 px-gutter-lg py-gutter-md">
                <RankCertificateEmblem
                  tier={rank.id}
                  className="h-14 w-14 shrink-0"
                />
                <p className="font-headline text-title-lg font-extrabold uppercase tracking-wider">
                  {t("rankUnlockedBanner", { rank: rankTitle.toUpperCase() })}
                </p>
                <p className="font-mono text-label-sm font-bold uppercase tracking-widest opacity-90">
                  {t("certifiedBadge", { level: rank.level })}
                </p>
              </div>
            </div>
          </div>

          {/* Milestone Heading & Narrative */}
          <div className="flex flex-col gap-gutter-xs px-gutter-xs">
            <h2
              id="rank-unlocked-modal-title"
              className="font-headline text-headline-sm text-balance text-on-surface"
            >
              {t("reachedHeading", {
                pins: pinCount,
                countries: countryCount,
              })}
            </h2>
            <p className="font-body text-body-md text-pretty text-on-surface-variant">
              {nextRankTitle
                ? t("unlockedBodyNext", {
                    rank: rankTitle,
                    nextRank: nextRankTitle,
                  })
                : t("unlockedBodyMax", { rank: rankTitle })}
            </p>
          </div>

          {/* Primary Terracotta Stamp Action + Share Link */}
          <div className="flex w-full flex-col items-center gap-gutter-sm pt-gutter-xs">
            <button
              type="button"
              onClick={handleStampClick}
              disabled={justStamped}
              className="inline-flex w-full items-center justify-center gap-gutter-sm rounded-sm bg-primary px-gutter-lg py-3 font-title text-title-md uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-all duration-[120ms] hover:opacity-95 active:translate-y-[1px] disabled:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            >
              {isStampedState ? (
                <CheckCircleIcon filled className="h-5 w-5 shrink-0" />
              ) : (
                <ApprovalIcon className="h-5 w-5 shrink-0" />
              )}
              <span>
                {isStampedState
                  ? t("passportStamped")
                  : t("stampMyPassport")}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShareClick}
              className="font-title text-title-sm text-secondary underline underline-offset-4 transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary rounded-xs px-2 py-0.5"
            >
              {shareCopied ? t("shareCopied") : t("shareToFeed")}
            </button>
          </div>
        </div>

        {/* Bottom Airmail Striped Border */}
        <div className="airmail-stripes h-3 w-full" aria-hidden="true" />
      </div>
    </div>
  );
}

export default RankUnlockedModal;
