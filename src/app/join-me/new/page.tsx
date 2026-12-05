import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { JoinMeComposer } from "@/app/join-me/JoinMeComposer";
import type { JoinMePostType } from "@/lib/joinMe";

export const dynamic = "force-dynamic";

export default async function NewJoinMePage({
  searchParams,
}: {
  searchParams?: Promise<{ mode?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const initialMode: JoinMePostType =
    sp?.mode === "meetup" ? "meetup" : "share_cost";

  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const nextPath =
      initialMode === "meetup"
        ? "/join-me/new?mode=meetup"
        : "/join-me/new?mode=share_cost";
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  const { posts, schemaMissing } = await fetchJoinMePosts(
    supabase,
    t("Fallback.pinner"),
  );

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:py-8">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/join-me"
          className="font-typewriter text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink hover:underline"
        >
          {t("JoinMe.backToBoard")}
        </Link>
        <Link
          href="/?tab=map&layer=join-me#community-map"
          className="font-typewriter text-xs font-bold uppercase tracking-wider text-verde hover:underline"
        >
          🗺️ {t("JoinMe.viewOnMap")}
        </Link>
      </div>

      {schemaMissing ? (
        <div className="deckle-note relative overflow-hidden rounded-xl p-8 text-center">
          <div className="airmail-stripe absolute inset-x-0 top-0" />
          <div className="mt-2 text-4xl">📋</div>
          <h1 className="font-display mt-3 text-2xl font-bold text-ink">
            {t("JoinMe.schemaNoticeTitle")}
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm text-ink-muted">
            {t("JoinMe.schemaNoticeBody")}
          </p>
        </div>
      ) : (
        <JoinMeComposer
          existingPosts={posts}
          initialMode={initialMode}
          locale={locale}
        />
      )}
    </main>
  );
}
