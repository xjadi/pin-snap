import { createClient } from "@/lib/supabase/server";
import { getTranslations, getLocale } from "next-intl/server";
import { summarizePins } from "@/lib/pin";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import {
  fetchPinnerConnections,
  getConnectionStatusMap,
} from "@/lib/pinnerConnections";
import { fetchSavedPinIds } from "@/lib/inboxData";
import HomeMap, { type HomeTab, type MapLayer } from "@/app/HomeMap";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ layer?: string; tab?: string; q?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const rawLayer = sp?.layer;
  const initialLayer: MapLayer =
    rawLayer === "join-me" || rawLayer === "pins" || rawLayer === "hidden-gems"
      ? rawLayer
      : "all";

  const rawTab = sp?.tab;
  const initialTab: HomeTab =
    rawTab === "join-me" ||
    rawTab === "hidden-gems" ||
    rawTab === "map" ||
    rawTab === "explore"
      ? rawTab
      : rawLayer
        ? "map"
        : "explore";

  const initialQuery = (sp?.q ?? "").trim();

  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    { pins, error },
    { posts: joinMePosts },
    connectionsResult,
    savedPinsResult,
  ] = await Promise.all([
    fetchPins(supabase, {
      isSignedIn: Boolean(user),
      fallbackName: t("Fallback.pinner"),
    }),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
    user
      ? fetchPinnerConnections(supabase, user.id)
      : Promise.resolve({ rows: [], usedFallback: false }),
    user
      ? fetchSavedPinIds(supabase, user.id)
      : Promise.resolve({ pinIds: [], usedFallback: false }),
  ]);

  if (error || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return (
      <main className="mx-auto mb-gutter-xl flex w-full max-w-5xl flex-1 flex-col gap-gutter-lg px-gutter-md pb-section pt-gutter-md md:px-gutter-lg">
        <SetupNotice />
      </main>
    );
  }

  const summary = summarizePins(pins, locale);
  const initialConnections = user
    ? getConnectionStatusMap(connectionsResult.rows, user.id)
    : {};
  const pinCountByUser: Record<string, number> = {};
  const countriesByUser = new Map<string, Set<string>>();
  for (const pin of pins) {
    if (!pin.owner_id) continue;
    pinCountByUser[pin.owner_id] = (pinCountByUser[pin.owner_id] ?? 0) + 1;
    const cleanCountry = (pin.country ?? "").trim().toLowerCase();
    if (cleanCountry) {
      let set = countriesByUser.get(pin.owner_id);
      if (!set) {
        set = new Set<string>();
        countriesByUser.set(pin.owner_id, set);
      }
      set.add(cleanCountry);
    }
  }
  const countryCountByUser: Record<string, number> = {};
  for (const [uid, set] of countriesByUser.entries()) {
    countryCountByUser[uid] = set.size;
  }

  return (
    <main className="mx-auto mb-gutter-xl flex w-full max-w-5xl flex-1 flex-col gap-gutter-lg px-gutter-md pb-section pt-gutter-md md:px-gutter-lg">
      <HomeMap
        pins={pins}
        joinMePosts={joinMePosts}
        initialIsSignedIn={Boolean(user)}
        initialCurrentUserId={user?.id ?? null}
        initialConnections={initialConnections}
        initialSavedPinIds={savedPinsResult.pinIds}
        pinCountByUser={pinCountByUser}
        countryCountByUser={countryCountByUser}
        initialTab={initialTab}
        initialLayer={initialLayer}
        initialQuery={initialQuery}
        summary={summary}
        title={t("Summary.communityMap")}
        locale={locale}
      />
    </main>
  );
}

function SetupNotice() {
  return (
    <div className="archival-sheet relative overflow-hidden p-8 text-center">
      <div className="airmail-stripe absolute inset-x-0 top-0" />
      <div className="mt-2 text-4xl">🗺️</div>
      <h1 className="font-display mt-3 text-2xl font-bold">Almost there!</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
        This map needs a Supabase project to power it. Add your{" "}
        <code className="font-typewriter mx-1 rounded bg-surface-2 px-1.5 py-0.5 text-sm">
          NEXT_PUBLIC_SUPABASE_URL
        </code>
        and{" "}
        <code className="font-typewriter mx-1 rounded bg-surface-2 px-1.5 py-0.5 text-sm">
          NEXT_PUBLIC_SUPABASE_ANON_KEY
        </code>
        to{" "}
        <code className="font-typewriter rounded bg-surface-2 px-1.5 py-0.5 text-sm">
          .env.local
        </code>
        , then run the SQL in{" "}
        <code className="font-typewriter rounded bg-surface-2 px-1.5 py-0.5 text-sm">
          supabase/schema.sql
        </code>
        .
      </p>
    </div>
  );
}
