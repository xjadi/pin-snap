"use client";

import { useTranslations } from "next-intl";
import type { PassportStamp } from "@/lib/stamps";

export function StampsGrid({
  stamps,
  locale = "en",
}: {
  stamps: PassportStamp[];
  locale?: string;
}) {
  const t = useTranslations("Stamps");

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {stamps.map((stamp) => {
        const ringTone = !stamp.unlocked
          ? "border-dashed border-ink-muted/60 text-ink-muted"
          : stamp.tone === "terracotta"
            ? "border-magenta text-magenta"
            : stamp.tone === "navy"
              ? "border-navy text-navy"
              : stamp.tone === "verde"
                ? "border-verde text-verde"
                : "border-sun text-sun";

        const badgeColor = !stamp.unlocked
          ? "text-ink-muted"
          : stamp.tone === "navy"
            ? "text-navy"
            : stamp.tone === "verde"
              ? "text-verde"
              : "text-magenta";

        return (
          <article
            key={stamp.id}
            className="flex flex-col items-center rounded-lg border border-dashed border-kraft-line bg-surface-2/55 px-5 py-6 text-center transition hover:bg-surface-2/80"
          >
            {/* Circular Stamp Emblem matching passport-stamp.png */}
            <div
              className={`flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 bg-surface ${ringTone}`}
            >
              <span className="text-xl" aria-hidden>
                {stamp.unlocked ? stamp.icon : "🔒"}
              </span>
              <span className="font-typewriter mt-1 text-[10px] font-bold uppercase tracking-widest">
                {stamp.code}
              </span>
            </div>

            <h3 className="font-display mt-4 text-base font-bold text-ink">
              {locale === "th" ? stamp.titleTh : stamp.titleEn}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              {locale === "th" ? stamp.descriptionTh : stamp.descriptionEn}
            </p>

            <p
              className={`font-typewriter mt-4 text-[10px] font-bold uppercase tracking-widest ${badgeColor}`}
            >
              {stamp.unlocked
                ? t("earned", { date: stamp.earnedDate ?? "2026" })
                : t("progress", { progress: stamp.progressText ?? "0 / 1" })}
            </p>
          </article>
        );
      })}
    </div>
  );
}
