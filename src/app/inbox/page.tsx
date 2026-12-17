import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getLocale, getTranslations } from "next-intl/server";
import { fetchJoinMePosts } from "@/lib/joinMeQueries";
import { computePassportStamps } from "@/lib/stamps";
import { fetchInboxPayload, normalizeInboxTab } from "@/lib/inboxData";
import { MailNavIcon } from "@/components/FieldIcons";
import InboxView from "@/app/inbox/InboxView";

export const dynamic = "force-dynamic";

export default async function InboxPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; pinner?: string; compose?: string }>;
}) {
  const sp = searchParams ? await searchParams : undefined;
  const initialTab = normalizeInboxTab(sp?.tab);
  const initialPeerId = sp?.pinner?.trim() || undefined;
  const initialComposeRecipientId = sp?.compose?.trim() || undefined;

  const t = await getTranslations();
  const locale = await getLocale();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main className="mx-auto mb-gutter-xl flex w-full max-w-5xl flex-1 flex-col px-gutter-md pb-section pt-gutter-lg md:px-gutter-lg">
        <section className="relative overflow-hidden rounded-[8px] border border-outline bg-surface-card text-center shadow-xl">
          <div className="airmail-stripes h-2.5 w-full" />
          <div className="flex flex-col items-center px-gutter-lg py-section">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-primary/70 bg-surface-container-low text-primary">
              <MailNavIcon className="h-7 w-7" filled />
            </div>
            <h1 className="mt-gutter-md font-display text-headline-md uppercase tracking-tight text-on-surface">
              {t("Inbox.title")}
            </h1>
            <p className="mt-gutter-sm max-w-md font-body text-body-md text-on-surface-variant">
              {t("Inbox.signInPrompt")}
            </p>
            <Link
              href="/login?next=/inbox"
              className="mt-gutter-lg inline-flex items-center justify-center rounded-[6px] bg-primary px-gutter-lg py-gutter-sm font-label text-label-lg uppercase tracking-wider text-on-primary shadow-[0_3px_0_#680200] transition-opacity hover:opacity-95"
            >
              {t("Nav.logIn")}
            </Link>
          </div>
        </section>
      </main>
    );
  }

  const [payload, { posts: allJoinMe }, profileRes] = await Promise.all([
    fetchInboxPayload(supabase, user.id, t("Fallback.pinner"), locale),
    fetchJoinMePosts(supabase, t("Fallback.pinner")),
    supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  const userPins = payload.allPublicPins.filter((p) => p.owner_id === user.id);
  const userJoinMe = allJoinMe.filter((p) => p.owner_id === user.id);
  const stamps = computePassportStamps(userPins, userJoinMe);

  const metaName =
    typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name
      : "";
  const currentUserName =
    profileRes.data?.display_name?.trim() ||
    metaName.trim() ||
    user.email?.split("@")[0] ||
    t("Fallback.pinner");
  const currentUserAvatar = profileRes.data?.avatar_url?.trim() || "";

  return (
    <main className="mx-auto mb-gutter-xl flex w-full max-w-5xl flex-1 flex-col px-gutter-md pb-section pt-gutter-lg md:px-gutter-lg">
      <InboxView
        currentUserId={payload.currentUserId}
        currentUserName={currentUserName}
        currentUserAvatar={currentUserAvatar}
        initialDispatches={payload.dispatches}
        initialSavedNotes={payload.savedNotes}
        initialChatPeers={payload.chatPeers}
        allPublicPins={payload.allPublicPins}
        stamps={stamps}
        initialTab={initialTab}
        initialPeerId={initialPeerId}
        initialComposeRecipientId={initialComposeRecipientId}
        locale={locale}
      />
    </main>
  );
}
