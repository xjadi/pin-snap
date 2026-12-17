import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLocale, getTranslations } from "next-intl/server";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { computePassportStamps } from "@/lib/stamps";
import { StampsGrid } from "@/components/StampsGrid";
import { ArrowBackIcon } from "@/components/FieldIcons";

export const dynamic = "force-dynamic";

export default async function StampsPage() {
  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/stamps");

  const [{ pins }, { posts: allJoinMe }] = await Promise.all([
    fetchPins(supabase, {
      userId: user.id,
      isSignedIn: true,
      fallbackName: t("Fallback.pinner"),
    }),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
  ]);

  const userJoinMe = allJoinMe.filter((p) => p.owner_id === user.id);
  const stamps = computePassportStamps(pins, userJoinMe);
  const earnedCount = stamps.filter((s) => s.unlocked).length;

  return (
    <main className="mx-auto mb-gutter-xl flex w-full max-w-5xl flex-1 flex-col px-gutter-md pb-section pt-gutter-lg md:px-gutter-lg">
      <section className="relative overflow-visible rounded-[8px] border border-outline bg-surface-card shadow-xl">
        {/* Top Airmail Border */}
        <div className="airmail-stripes h-2.5 w-full rounded-t-[8px]" />

        {/* Pinned Top Paper Note */}
        <div className="relative z-20 mx-gutter-md mt-gutter-md inline-block -rotate-2 border border-outline bg-surface-container-low px-gutter-md py-gutter-xs font-label text-label-md text-on-surface-variant shadow-md md:absolute md:-top-3 md:left-6 md:mx-0 md:mt-0">
          • {t("Stamps.tape")}
        </div>

        <div className="flex flex-col gap-gutter-lg p-gutter-lg md:p-gutter-xl">
          {/* Back Link & Tilted Stamp Row */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-xs">
            <Link
              href="/inbox"
              className="inline-flex items-center gap-gutter-xs font-label text-label-md uppercase tracking-wider text-on-surface-variant transition-colors hover:text-primary"
            >
              <ArrowBackIcon className="h-4 w-4" />
              {t("Inbox.backToInbox")}
            </Link>

            <div className="rotate-2 rounded-[2px] border-2 border-primary/80 bg-surface-card px-gutter-sm py-gutter-xs">
              <div className="border border-primary/50 px-gutter-sm py-0.5 font-label text-label-sm uppercase tracking-widest text-primary">
                {t("Stamps.stamp")}
              </div>
            </div>
          </div>

          {/* Title & Collected Pill */}
          <div className="flex flex-wrap items-end justify-between gap-gutter-md">
            <div>
              <h1 className="font-display text-display-lg-mobile uppercase tracking-tight text-on-surface md:text-headline-lg">
                {t("Stamps.title")}
              </h1>
              <p className="mt-1 font-body text-body-md text-on-surface-variant">
                {t("Stamps.subtitle")}
              </p>
            </div>

            <span className="inline-flex items-center gap-gutter-sm rounded-full border border-outline bg-accent-badge px-gutter-md py-gutter-xs font-label text-label-md uppercase tracking-wider text-on-accent-badge">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
              {t("Stamps.collected", {
                earned: earnedCount,
                total: stamps.length,
              })}
            </span>
          </div>

          {/* 5 Manila Folder Tabs */}
          <nav
            aria-label="Inbox sections"
            className="flex items-end gap-gutter-xs overflow-x-auto border-b border-outline pt-gutter-xs"
          >
            <Link
              href="/inbox?tab=all"
              className="-mb-px whitespace-nowrap rounded-t-[6px] border border-outline bg-surface-container px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container-high"
            >
              {t("Inbox.tabAll")}
            </Link>
            <Link
              href="/inbox?tab=replies"
              className="-mb-px whitespace-nowrap rounded-t-[6px] border border-outline bg-surface-container px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container-high"
            >
              {t("Inbox.tabReplies")}
            </Link>
            <Link
              href="/inbox?tab=saved-notes"
              className="-mb-px whitespace-nowrap rounded-t-[6px] border border-outline bg-surface-container px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container-high"
            >
              {t("Inbox.tabSavedNotes")}
            </Link>
            <span
              aria-current="page"
              className="-mb-px whitespace-nowrap rounded-t-[6px] border border-b-0 border-outline bg-surface-card px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface"
            >
              {t("Inbox.tabStamps")}
            </span>
            <Link
              href="/inbox?tab=live-chat"
              className="-mb-px whitespace-nowrap rounded-t-[6px] border border-outline bg-surface-container px-gutter-md py-gutter-sm font-title text-title-sm text-on-surface transition-colors hover:bg-surface-container-high"
            >
              {t("Inbox.tabLiveChat")}
            </Link>
          </nav>

          {/* Stamps Grid */}
          <StampsGrid stamps={stamps} locale={locale} />
        </div>
      </section>
    </main>
  );
}
