import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLocale, getTranslations } from "next-intl/server";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { computePassportStamps } from "@/lib/stamps";
import { StampsGrid } from "@/components/StampsGrid";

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
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <div className="archival-sheet relative overflow-visible">
        <div className="font-typewriter absolute -top-3.5 left-5 z-20 -rotate-1 rounded-xs border border-border bg-surface-2 px-3 py-1 text-[11px] font-bold text-ink-muted shadow-xs">
          · {t("Stamps.tape")}
        </div>

        <div className="overflow-hidden rounded-xl">
          <div className="airmail-stripe" />

          <div className="p-5 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <Link
                  href="/inbox"
                  className="font-typewriter text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink hover:underline"
                >
                  {t("Stamps.backToInbox")}
                </Link>
                <h1 className="font-display mt-2 text-2xl font-bold uppercase tracking-tight text-ink sm:text-3xl">
                  {t("Stamps.title")}
                </h1>
                <p className="mt-1 text-sm text-ink-muted">
                  {t("Stamps.subtitle")}
                </p>
              </div>

              <div className="flex flex-col items-end gap-2">
                <span className="rubber-stamp rotate-1 text-[10px] text-magenta">
                  {t("Stamps.stamp")}
                </span>
                <span className="font-typewriter rounded-full bg-kraft px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-ink">
                  • {t("Stamps.collected", { earned: earnedCount, total: stamps.length })}
                </span>
              </div>
            </div>

            {/* Folder tabs matching passport-stamp.png */}
            <div className="mt-6 flex flex-wrap items-end gap-1.5 border-b border-border">
              <Link
                href="/inbox?tab=all"
                className="-mb-px rounded-t-lg border border-transparent bg-surface-2/90 px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                {t("Inbox.tabAll")}
              </Link>
              <Link
                href="/inbox?tab=replies"
                className="-mb-px rounded-t-lg border border-transparent bg-surface-2/90 px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                {t("Inbox.tabReplies")}
              </Link>
              <Link
                href="/inbox?tab=join-me"
                className="-mb-px rounded-t-lg border border-transparent bg-surface-2/90 px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink"
              >
                {t("Inbox.tabJoinMe")}
              </Link>
              <span className="-mb-px rounded-t-lg border border-border border-b-surface bg-surface px-4 py-2 text-xs font-semibold text-ink">
                {t("Inbox.tabStamps")}
              </span>
            </div>

            <div className="pt-6">
              <StampsGrid stamps={stamps} locale={locale} />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
