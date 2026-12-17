"use client";

import { useTranslations } from "next-intl";
import type { PassportStamp } from "@/lib/stamps";
import {
  ExploreIcon,
  FlightIcon,
  HandshakeIcon,
  LandscapeIcon,
  LockIcon,
  PushPinIcon,
  SailingIcon,
  TempleIcon,
  TransitIcon,
} from "@/components/FieldIcons";

function StampEmblemIcon({
  stampId,
  className = "h-7 w-7",
}: {
  stampId: string;
  className?: string;
}) {
  switch (stampId) {
    case "first-pin":
      return <PushPinIcon className={className} />;
    case "hidden-gem-hunter":
      return <TempleIcon className={className} />;
    case "join-me-host":
      return <HandshakeIcon className={className} />;
    case "city-hopper":
      return <TransitIcon className={className} />;
    case "border-crosser":
      return <FlightIcon className={className} />;
    case "gem-curator":
      return <LandscapeIcon className={className} />;
    case "island-hopper":
      return <SailingIcon className={className} />;
    default:
      return <ExploreIcon className={className} />;
  }
}

const EMBLEM_ROTATIONS = [
  "-rotate-3",
  "rotate-2",
  "-rotate-2",
  "rotate-3",
  "-rotate-1",
  "rotate-1",
];

export function StampsGrid({
  stamps,
  locale = "en",
}: {
  stamps: PassportStamp[];
  locale?: string;
}) {
  const t = useTranslations("Stamps");

  return (
    <div className="grid grid-cols-1 gap-gutter-lg sm:grid-cols-2 md:grid-cols-3">
      {stamps.map((stamp, idx) => {
        const rotation = EMBLEM_ROTATIONS[idx % EMBLEM_ROTATIONS.length];

        if (!stamp.unlocked) {
          return (
            <article
              key={stamp.id}
              className="flex flex-col items-center justify-between gap-gutter-md rounded-[2px] border-2 border-dashed border-outline bg-surface-container/60 p-gutter-md text-center"
            >
              <div className="flex flex-col items-center gap-gutter-md">
                <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 border-dashed border-outline bg-surface-card/70 text-on-surface-variant">
                  <LockIcon className="h-6 w-6" />
                  <span className="mt-1 font-label text-label-sm font-bold uppercase tracking-widest">
                    {stamp.code}
                  </span>
                </div>

                <div>
                  <h3 className="font-title text-title-md text-on-surface-variant">
                    {locale === "th" ? stamp.titleTh : stamp.titleEn}
                  </h3>
                  <p className="mt-1 font-body text-body-sm text-on-surface-variant">
                    {locale === "th"
                      ? stamp.descriptionTh
                      : stamp.descriptionEn}
                  </p>
                </div>
              </div>

              <p className="font-label text-label-sm font-bold uppercase tracking-widest text-on-surface-variant">
                {t("progress", { progress: stamp.progressText ?? "0 / 1" })}
              </p>
            </article>
          );
        }

        const emblemTone =
          stamp.tone === "navy"
            ? "border-secondary text-secondary"
            : stamp.tone === "verde"
              ? "border-verde text-verde"
              : stamp.tone === "gold"
                ? "border-sun text-sun"
                : "border-primary text-primary";

        const badgeTone =
          stamp.tone === "navy"
            ? "text-secondary"
            : stamp.tone === "verde"
              ? "text-verde"
              : stamp.tone === "gold"
                ? "text-sun"
                : "text-primary";

        return (
          <article
            key={stamp.id}
            className="flex flex-col items-center justify-between gap-gutter-md rounded-[2px] border-2 border-dashed border-outline bg-surface-container-low p-gutter-md text-center shadow-sm transition-colors hover:bg-surface-container/70"
          >
            <div className="flex flex-col items-center gap-gutter-md">
              <div
                className={`flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 bg-surface-card shadow-xs transition-transform duration-150 hover:rotate-0 ${rotation} ${emblemTone}`}
              >
                <StampEmblemIcon stampId={stamp.id} className="h-7 w-7" />
                <span className="mt-1 font-label text-label-sm font-bold uppercase tracking-widest">
                  {stamp.code}
                </span>
              </div>

              <div>
                <h3 className="font-title text-title-md text-on-surface">
                  {locale === "th" ? stamp.titleTh : stamp.titleEn}
                </h3>
                <p className="mt-1 font-body text-body-sm text-on-surface-variant">
                  {locale === "th" ? stamp.descriptionTh : stamp.descriptionEn}
                </p>
              </div>
            </div>

            <p
              className={`font-label text-label-sm font-bold uppercase tracking-widest ${badgeTone}`}
            >
              {t("earned", { date: stamp.earnedDate ?? "2026" })}
            </p>
          </article>
        );
      })}
    </div>
  );
}
