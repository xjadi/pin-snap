import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getLocale, getTranslations } from "next-intl/server";
import { fetchPins } from "@/lib/pinQueries";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { computePassportStamps } from "@/lib/stamps";
import InboxView, { type InboxMessage } from "@/app/inbox/InboxView";

export const dynamic = "force-dynamic";

export default async function InboxPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const rawTab = sp?.tab;
  const initialTab =
    rawTab === "replies" || rawTab === "join-me" || rawTab === "stamps"
      ? rawTab
      : "all";

  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="archival-sheet overflow-hidden text-center">
          <div className="airmail-stripe" />
          <div className="p-10">
            <div className="text-4xl">✉️</div>
            <h1 className="font-display mt-3 text-2xl font-bold text-ink">
              {t("Inbox.title")}
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">
              {t("Inbox.signInPrompt")}
            </p>
            <Link
              href="/login?next=/inbox"
              className="font-typewriter mt-5 inline-flex rounded-lg bg-magenta px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
            >
              {t("Nav.logIn")}
            </Link>
          </div>
        </div>
      </main>
    );
  }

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

  // Fetch recent replies on Join Me posts so the Inbox displays real dispatches.
  const postMap = new Map(allJoinMe.map((p) => [p.id, p]));
  const messages: InboxMessage[] = [];

  const repliesRes = await supabase
    .from("join_me_replies")
    .select(
      "id, post_id, user_id, body, intent, created_at, profiles!inner ( display_name, avatar_url )",
    )
    .order("created_at", { ascending: false })
    .limit(25);

  if (!repliesRes.error && repliesRes.data) {
    for (const r of repliesRes.data) {
      const post = postMap.get(r.post_id);
      if (!post) continue;
      const prof = (
        r as unknown as {
          profiles: { display_name: string; avatar_url: string } | null;
        }
      ).profiles;
      messages.push({
        id: `reply-${r.id}`,
        kind: "reply",
        senderName: prof?.display_name ?? t("Fallback.pinner"),
        senderAvatar: prof?.avatar_url ?? "",
        title: post.title,
        body: r.body,
        createdAt: r.created_at,
        postId: post.id,
        city: post.city,
        country: post.country,
        lat: post.lat,
        lng: post.lng,
        intent: r.intent === "join" ? "join" : "reply",
      });
    }
  }

  // Add open Join Me dispatches from fellow members
  for (const post of allJoinMe.filter((p) => p.status === "open").slice(0, 8)) {
    messages.push({
      id: `joinme-${post.id}`,
      kind: "join-me",
      senderName: post.owner_display_name,
      senderAvatar: post.owner_avatar_url,
      title: `${post.city}: ${post.title}`,
      body:
        post.details ||
        `${post.city}${post.country ? `, ${post.country}` : ""} (${post.start_date})`,
      createdAt: post.created_at,
      postId: post.id,
      city: post.city,
      country: post.country,
      lat: post.lat,
      lng: post.lng,
    });
  }

  // Sort newest first
  messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      <InboxView
        messages={messages}
        stamps={stamps}
        initialTab={initialTab}
        locale={locale}
      />
    </main>
  );
}
